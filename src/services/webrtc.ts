import { saveLiveDoc, subscribeLiveDoc } from './firebase';
import type { CallSignalingState } from '../types';

export interface SpatialCallCallbacks {
  onStatus: (status: 'idle' | 'ringing' | 'connecting' | 'connected' | 'ended') => void;
  onLocalStream: (stream: MediaStream | null) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  onLevels: (local: number, remote: number) => void;
  onError: (msg: string) => void;
}

export interface SpatialCallController {
  setMuted: (muted: boolean) => void;
  setCameraOff: (off: boolean) => void;
  setSpatialEnabled: (enabled: boolean) => void;
  setSpatialAngle: (angleDeg: number) => void; // -90 (left) .. 0 (center) .. 90 (right)
  hangUp: () => Promise<void>;
}

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ];
  const turnUrls = ((import.meta.env.VITE_TURN_URLS as string | undefined) || '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  const turnUser = ((import.meta.env.VITE_TURN_USERNAME as string | undefined) || '').trim();
  const turnCred = ((import.meta.env.VITE_TURN_CREDENTIAL as string | undefined) || '').trim();
  if (turnUrls.length > 0 && turnUser && turnCred) {
    servers.push({ urls: turnUrls, username: turnUser, credential: turnCred });
  }
  return servers;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: buildIceServers()
};

/**
 * WebRTC Private Audio/Video Call with Spatial HRTF Whisper Mode (Wave-2 #1).
 * Uses Firestore spaces/{spaceId}/live/call strictly as signaling.
 */
export async function startOrJoinPrivateCall(opts: {
  spaceId: string;
  myUid: string;
  role: 'caller' | 'callee';
  mode: 'audio' | 'video';
  existingCall?: CallSignalingState | null;
  callbacks: SpatialCallCallbacks;
}): Promise<SpatialCallController> {
  const { spaceId, myUid, role, mode, existingCall, callbacks } = opts;

  let pc: RTCPeerConnection | null = null;
  let localStream: MediaStream | null = null;
  let remoteStream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let panner: PannerNode | null = null;
  let spatialOn = true;
  let spatialAngleDeg = -18;
  let meterRaf = 0;
  let stopped = false;
  let unsubSig: (() => void) | null = null;
  const addedRemoteCandidates = new Set<string>();
  const pendingRemoteCandidates: string[] = [];
  const myCandidates: string[] = [];
  const callId = existingCall?.id || `call_${Date.now().toString(36)}`;
  let currentDoc: CallSignalingState = existingCall || {
    id: callId,
    callerUid: myUid,
    mode,
    status: 'ringing',
    callerCandidates: [],
    calleeCandidates: [],
    updatedAt: Date.now()
  };

  const applyPannerPosition = () => {
    if (!panner) return;
    if (!spatialOn) {
      panner.positionX.value = 0;
      panner.positionY.value = 0;
      panner.positionZ.value = -0.3;
      return;
    }
    const rad = (spatialAngleDeg * Math.PI) / 180;
    const dist = 0.65;
    panner.positionX.value = Math.sin(rad) * dist;
    panner.positionY.value = 0.05;
    panner.positionZ.value = -Math.cos(rad) * dist;
  };

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(meterRaf);
    try {
      unsubSig?.();
    } catch {
      // ignore
    }
    try {
      pc?.close();
    } catch {
      // ignore
    }
    localStream?.getTracks().forEach((tr) => tr.stop());
    remoteStream?.getTracks().forEach((tr) => tr.stop());
    if (audioCtx) {
      void audioCtx.close().catch(() => undefined);
      audioCtx = null;
    }
    callbacks.onLocalStream(null);
    callbacks.onRemoteStream(null);
  };

  const persistCall = async (patch: Partial<CallSignalingState>) => {
    if (stopped) return;
    currentDoc = { ...currentDoc, ...patch, updatedAt: Date.now() };
    await saveLiveDoc(spaceId, 'call', currentDoc as unknown as Record<string, unknown>);
  };

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: mode === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false
    });
    callbacks.onLocalStream(localStream);
  } catch {
    callbacks.onError('Could not access microphone/camera permission.');
    cleanup();
    callbacks.onStatus('ended');
    return {
      setMuted: () => undefined,
      setCameraOff: () => undefined,
      setSpatialEnabled: () => undefined,
      setSpatialAngle: () => undefined,
      hangUp: async () => undefined
    };
  }

  pc = new RTCPeerConnection(RTC_CONFIG);
  remoteStream = new MediaStream();

  // Audio metering + HRTF Spatial Panner
  let localAnalyser: AnalyserNode | null = null;
  let remoteAnalyser: AnalyserNode | null = null;
  const localBins = new Uint8Array(32);
  const remoteBins = new Uint8Array(32);

  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AC();
    const localSrc = audioCtx.createMediaStreamSource(localStream);
    localAnalyser = audioCtx.createAnalyser();
    localAnalyser.fftSize = 64;
    localSrc.connect(localAnalyser);

    panner = audioCtx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 0.4;
    panner.maxDistance = 5;
    applyPannerPosition();

    remoteAnalyser = audioCtx.createAnalyser();
    remoteAnalyser.fftSize = 64;
    panner.connect(remoteAnalyser);
    remoteAnalyser.connect(audioCtx.destination);
  } catch {
    audioCtx = null;
  }

  const measureLevels = () => {
    if (stopped) return;
    let l = 0;
    let r = 0;
    if (localAnalyser) {
      localAnalyser.getByteFrequencyData(localBins);
      l = localBins.reduce((a, b) => a + b, 0) / (localBins.length * 255);
    }
    if (remoteAnalyser) {
      remoteAnalyser.getByteFrequencyData(remoteBins);
      r = remoteBins.reduce((a, b) => a + b, 0) / (remoteBins.length * 255);
    }
    callbacks.onLevels(Math.min(1, l * 2.1), Math.min(1, r * 2.1));
    meterRaf = requestAnimationFrame(measureLevels);
  };
  meterRaf = requestAnimationFrame(measureLevels);

  localStream.getTracks().forEach((track) => pc!.addTrack(track, localStream!));

  pc.ontrack = (ev) => {
    ev.streams[0]?.getTracks().forEach((track) => {
      remoteStream!.addTrack(track);
    });
    callbacks.onRemoteStream(remoteStream);
    if (audioCtx && panner && ev.track.kind === 'audio') {
      try {
        if (audioCtx.state === 'suspended') void audioCtx.resume();
        const remoteSrc = audioCtx.createMediaStreamSource(new MediaStream([ev.track]));
        remoteSrc.connect(panner);
      } catch {
        // fallback to <audio>/<video> element playback
      }
    }
  };

  pc.onconnectionstatechange = () => {
    if (!pc || stopped) return;
    if (pc.connectionState === 'connected') callbacks.onStatus('connected');
    else if (pc.connectionState === 'connecting') callbacks.onStatus('connecting');
    else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      cleanup();
      callbacks.onStatus('ended');
    }
  };

  pc.onicecandidate = (ev) => {
    if (!ev.candidate || stopped) return;
    const raw = JSON.stringify(ev.candidate.toJSON());
    if (myCandidates.length >= 38) return;
    myCandidates.push(raw);
    if (role === 'caller') {
      void persistCall({ callerCandidates: [...myCandidates] });
    } else {
      void persistCall({ calleeCandidates: [...myCandidates] });
    }
  };

  const flushPendingCandidates = async () => {
    if (!pc || !pc.remoteDescription || pendingRemoteCandidates.length === 0) return;
    const queue = pendingRemoteCandidates.splice(0, pendingRemoteCandidates.length);
    for (const raw of queue) {
      if (addedRemoteCandidates.has(raw)) continue;
      try {
        const init = JSON.parse(raw) as RTCIceCandidateInit;
        await pc.addIceCandidate(new RTCIceCandidate(init));
        addedRemoteCandidates.add(raw);
      } catch {
        // ignore stale candidate
      }
    }
  };

  const addRemoteCandidates = async (list?: string[]) => {
    if (!pc || !Array.isArray(list)) return;
    for (const raw of list) {
      if (addedRemoteCandidates.has(raw)) continue;
      if (!pc.remoteDescription) {
        if (!pendingRemoteCandidates.includes(raw)) pendingRemoteCandidates.push(raw);
        continue;
      }
      try {
        const init = JSON.parse(raw) as RTCIceCandidateInit;
        await pc.addIceCandidate(new RTCIceCandidate(init));
        addedRemoteCandidates.add(raw);
      } catch {
        // ignore stale candidate
      }
    }
  };

  if (role === 'caller') {
    callbacks.onStatus('ringing');
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await persistCall({
      id: callId,
      callerUid: myUid,
      mode,
      status: 'ringing',
      offer: JSON.stringify(offer),
      answer: undefined,
      callerCandidates: [],
      calleeCandidates: []
    });
  } else {
    callbacks.onStatus('connecting');
    if (existingCall?.offer) {
      await pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(existingCall.offer) as RTCSessionDescriptionInit));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await persistCall({
        status: 'active',
        answer: JSON.stringify(answer)
      });
      await flushPendingCandidates();
      await addRemoteCandidates(existingCall.callerCandidates);
    }
  }

  unsubSig = subscribeLiveDoc<CallSignalingState>(spaceId, 'call', (docData) => {
    if (!docData || stopped || !pc) return;
    if (docData.id !== callId && role === 'caller') return;
    if (docData.status === 'ended') {
      cleanup();
      callbacks.onStatus('ended');
      return;
    }
    if (role === 'caller' && docData.answer && !pc.remoteDescription) {
      void pc
        .setRemoteDescription(new RTCSessionDescription(JSON.parse(docData.answer) as RTCSessionDescriptionInit))
        .then(async () => {
          callbacks.onStatus('connecting');
          await flushPendingCandidates();
          return addRemoteCandidates(docData.calleeCandidates);
        })
        .catch(() => undefined);
    } else if (role === 'caller') {
      void addRemoteCandidates(docData.calleeCandidates);
    } else {
      void addRemoteCandidates(docData.callerCandidates);
    }
  });

  return {
    setMuted: (muted: boolean) => {
      localStream?.getAudioTracks().forEach((tr) => {
        tr.enabled = !muted;
      });
    },
    setCameraOff: (off: boolean) => {
      localStream?.getVideoTracks().forEach((tr) => {
        tr.enabled = !off;
      });
    },
    setSpatialEnabled: (enabled: boolean) => {
      spatialOn = enabled;
      applyPannerPosition();
    },
    setSpatialAngle: (angleDeg: number) => {
      spatialAngleDeg = Math.max(-90, Math.min(90, angleDeg));
      applyPannerPosition();
    },
    hangUp: async () => {
      try {
        await persistCall({ status: 'ended' });
      } catch {
        // ignore
      }
      cleanup();
      callbacks.onStatus('ended');
    }
  };
}

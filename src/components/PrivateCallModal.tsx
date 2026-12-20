import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  CameraOff,
  Headphones,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Sparkles,
  Video,
  X
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { subscribeLiveDoc } from '../services/firebase';
import { startOrJoinPrivateCall, type SpatialCallController } from '../services/webrtc';
import type { CallSignalingState } from '../types';
import { AvatarOrb } from './GlassUI';
import { SpringSheet } from './SpringSheet';

export const PrivateCallModal: React.FC = () => {
  const { user, partner, space, setActiveModal, showToast, lang } = useLove();
  const [status, setStatus] = useState<'idle' | 'ringing' | 'connecting' | 'connected' | 'ended'>('idle');
  const [mode, setMode] = useState<'audio' | 'video'>('audio');
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [spatialOn, setSpatialOn] = useState(true);
  const [spatialAngle, setSpatialAngle] = useState(-18);
  const [localLevel, setLocalLevel] = useState(0);
  const [remoteLevel, setRemoteLevel] = useState(0);
  const [incomingCall, setIncomingCall] = useState<CallSignalingState | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const controllerRef = useRef<SpatialCallController | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const isFa = lang === 'fa';

  useEffect(() => {
    if (!user?.spaceId) return;
    return subscribeLiveDoc<CallSignalingState>(user.spaceId, 'call', (docData) => {
      if (
        docData &&
        docData.status === 'ringing' &&
        docData.callerUid !== user.uid &&
        Date.now() - (docData.updatedAt || 0) < 90_000
      ) {
        setIncomingCall(docData);
      } else if (!docData || docData.status === 'ended') {
        setIncomingCall(null);
      }
    });
  }, [user?.spaceId, user?.uid]);

  useEffect(() => {
    return () => {
      void controllerRef.current?.hangUp();
      controllerRef.current = null;
    };
  }, []);

  if (!user || !space) return null;

  const launch = async (callMode: 'audio' | 'video', role: 'caller' | 'callee', existing?: CallSignalingState | null) => {
    setErrMsg(null);
    setMode(callMode);
    const ctrl = await startOrJoinPrivateCall({
      spaceId: user.spaceId!,
      myUid: user.uid,
      role,
      mode: callMode,
      existingCall: existing,
      callbacks: {
        onStatus: (st) => {
          setStatus(st);
          if (st === 'ended') controllerRef.current = null;
        },
        onLocalStream: (stream) => {
          if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        },
        onRemoteStream: (stream) => {
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = stream;
          if (remoteAudioRef.current) remoteAudioRef.current.srcObject = stream;
        },
        onLevels: (l, r) => {
          setLocalLevel(l);
          setRemoteLevel(r);
        },
        onError: (msg) => {
          setErrMsg(msg);
          showToast(msg);
        }
      }
    });
    controllerRef.current = ctrl;
  };

  const handleClose = async () => {
    if (controllerRef.current) {
      await controllerRef.current.hangUp();
      controllerRef.current = null;
    }
    setActiveModal(null);
  };

  const inCall = status === 'ringing' || status === 'connecting' || status === 'connected';
  const partnerName = partner?.displayName || 'Partner';

  return (
    <SpringSheet onClose={() => void handleClose()} className="max-w-lg p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-rosefx">
            <Sparkles className="h-3 w-3" />
            {isFa ? 'تماس خصوصی رمزگذاری‌شده · HRTF' : 'Private P2P Call · Spatial HRTF'}
          </p>
          <h2 className="mt-0.5 font-display text-2xl font-semibold text-ink">
            {isFa ? `تماس با ${partnerName}` : `Call with ${partnerName}`}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void handleClose()}
          aria-label="Close"
          className="surface-chip flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Video Stage */}
      {inCall && mode === 'video' && (
        <div className="relative mb-5 aspect-video w-full overflow-hidden rounded-3xl bg-black/70">
          <video ref={remoteVideoRef} autoPlay playsInline muted={spatialOn} className="h-full w-full object-cover" />
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="absolute bottom-3 end-3 h-24 w-20 rounded-2xl border border-white/25 object-cover shadow-elevated"
          />
        </div>
      )}

      {/* Hidden audio element fallback — muted while Web Audio HRTF Panner handles audio to prevent echo */}
      <audio ref={remoteAudioRef} autoPlay playsInline muted={spatialOn} className="hidden" />

      {/* Center Avatar & Live Audio Glow Ring */}
      {(!inCall || mode === 'audio') && (
        <div className="my-5 flex flex-col items-center">
          <motion.div
            animate={{
              scale: 1 + (status === 'connected' ? remoteLevel * 0.22 : status === 'ringing' ? 0.06 : 0)
            }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className="relative rounded-full p-2"
            style={{
              boxShadow: inCall
                ? `0 0 ${24 + remoteLevel * 48}px rgb(var(--c-rose) / ${0.28 + remoteLevel * 0.4})`
                : undefined
            }}
          >
            <AvatarOrb
              name={partnerName}
              photoUrl={partner?.photoUrl}
              gradient={partner?.avatarGradient}
              size="lg"
            />
          </motion.div>
          <p className="mt-3 text-sm font-semibold text-ink">{partnerName}</p>
          <p className="mt-0.5 text-xs text-muted">
            {status === 'idle' && (isFa ? 'آماده برقراری تماس مستقیم صوتی یا تصویری' : 'Ready for direct WebRTC audio or video')}
            {status === 'ringing' && (isFa ? 'در حال زنگ خوردن…' : 'Ringing…')}
            {status === 'connecting' && (isFa ? 'در حال اتصال امن…' : 'Connecting securely…')}
            {status === 'connected' && (isFa ? 'متصل شد · صدای فضایی فعال' : 'Connected · Spatial Whisper Live')}
            {status === 'ended' && (isFa ? 'تماس پایان یافت' : 'Call ended')}
          </p>
          {errMsg && <p className="mt-2 text-xs text-rosefx">{errMsg}</p>}
        </div>
      )}

      {/* Incoming Call Banner */}
      {!inCall && incomingCall && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-rosefx/40 bg-rosefx/10 p-3.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-rosefx">
              {isFa ? `تماس ورودی ${incomingCall.mode === 'video' ? 'تصویری' : 'صوتی'}` : `Incoming ${incomingCall.mode} call`}
            </p>
            <p className="truncate text-[11px] text-muted">{partnerName}</p>
          </div>
          <button
            type="button"
            onClick={() => void launch(incomingCall.mode, 'callee', incomingCall)}
            className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
          >
            <Phone className="h-3.5 w-3.5" />
            {isFa ? 'پاسخ' : 'Answer'}
          </button>
        </div>
      )}

      {/* Start Controls */}
      {!inCall ? (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            data-testid="start-audio-call"
            onClick={() => void launch('audio', 'caller')}
            className="btn-aurora inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold"
          >
            <Phone className="h-4 w-4" />
            {isFa ? 'تماس صوتی' : 'Audio Call'}
          </button>
          <button
            type="button"
            data-testid="start-video-call"
            onClick={() => void launch('video', 'caller')}
            className="surface-chip inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold text-ink hover:border-violetfx/45"
          >
            <Video className="h-4 w-4 text-violetfx" />
            {isFa ? 'تماس تصویری' : 'Video Call'}
          </button>
        </div>
      ) : (
        <>
          {/* Spatial HRTF Whisper Control */}
          <div className="surface-inset mb-4 rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Headphones className="h-3.5 w-3.5 text-violetfx" />
                {isFa ? 'حالت نجوای فضایی (هدفون HRTF)' : 'Spatial Whisper (HRTF 3D)'}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = !spatialOn;
                  setSpatialOn(next);
                  controllerRef.current?.setSpatialEnabled(next);
                }}
                className={`rounded-full px-3 py-1 text-[10px] font-semibold transition ${
                  spatialOn ? 'bg-violetfx/20 text-violetfx' : 'surface-chip text-muted'
                }`}
              >
                {spatialOn ? (isFa ? 'روشن' : 'ON') : isFa ? 'خاموش' : 'OFF'}
              </button>
            </div>
            {spatialOn && (
              <div className="mt-2.5 flex items-center gap-2 text-[10px] text-muted">
                <span>L</span>
                <input
                  type="range"
                  min={-90}
                  max={90}
                  value={spatialAngle}
                  onChange={(e) => {
                    const deg = Number(e.target.value);
                    setSpatialAngle(deg);
                    controllerRef.current?.setSpatialAngle(deg);
                  }}
                  className="h-1.5 flex-1 accent-rosefx"
                />
                <span>R</span>
              </div>
            )}
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rosefx to-violetfx transition-all duration-75"
                  style={{ width: `${Math.round(localLevel * 100)}%` }}
                />
              </div>
              <span className="text-[10px] text-muted">{isFa ? 'میکروفون' : 'Mic'}</span>
            </div>
          </div>

          {/* Active Call Actions */}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                controllerRef.current?.setMuted(next);
              }}
              aria-label="Toggle Mute"
              className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                muted ? 'bg-rosefx/20 text-rosefx' : 'surface-chip text-ink'
              }`}
            >
              {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            {mode === 'video' && (
              <button
                type="button"
                onClick={() => {
                  const next = !camOff;
                  setCamOff(next);
                  controllerRef.current?.setCameraOff(next);
                }}
                aria-label="Toggle Camera"
                className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                  camOff ? 'bg-rosefx/20 text-rosefx' : 'surface-chip text-ink'
                }`}
              >
                {camOff ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleClose()}
              aria-label="Hang up"
              className="flex h-12 w-16 items-center justify-center rounded-full bg-rose-600 text-white shadow-glow transition hover:bg-rose-500"
            >
              <PhoneOff className="h-5 w-5" />
            </button>
          </div>
        </>
      )}
    </SpringSheet>
  );
};

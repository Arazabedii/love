import { getActiveFirebaseApp } from './firebase';
import {
  askLoveCompanionAdvanced,
  transcribeAudioWithGemini,
  type CoupleFullContext
} from './gemini';
import type { Lang } from '../types';

export type LiveCallState = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'ended';
export type LiveCallEngine = 'gemini-live' | 'gemini-helium-voice';

export interface LiveCallCallbacks {
  onStateChange: (state: LiveCallState) => void;
  onEngineChange: (engine: LiveCallEngine) => void;
  onLevel: (level: number) => void;
  onTranscript: (role: 'user' | 'ai', text: string) => void;
  onError: (msg: string) => void;
}

export interface LiveCallController {
  toggleMute: () => boolean;
  interrupt: () => void;
  sendAudioTurn: () => void;
  stop: () => Promise<void>;
}

const LIVE_MODELS = [
  'gemini-4-live',
  'gemini-live-duplex-1',
  'gemini-live-1',
  'gemini-live-2.5-flash-preview'
] as const;

const SPEECH_LANG: Record<Lang, string> = {
  en: 'en-US',
  fa: 'fa-IR',
  it: 'it-IT',
  tr: 'tr-TR'
};

type SpeechRecLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognitionCtor(): (new () => SpeechRecLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike;
    webkitSpeechRecognition?: new () => SpeechRecLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function speakWithTts(
  text: string,
  lang: Lang,
  onStart: () => void,
  onEnd: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const clean = text.replace(/\*\*/g, '').replace(/[#_`]/g, '').trim();
    if (!clean) {
      onEnd();
      return;
    }
    const utter = new SpeechSynthesisUtterance(clean);
    const targetCode = SPEECH_LANG[lang] || 'en-US';
    utter.lang = targetCode;
    const voices = window.speechSynthesis.getVoices();
    const prefix = targetCode.split('-')[0].toLowerCase();
    const match =
      voices.find((v) => v.lang.toLowerCase() === targetCode.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (match) utter.voice = match;
    utter.rate = 1.02;
    utter.pitch = 1.0;
    utter.onstart = onStart;
    utter.onend = onEnd;
    utter.onerror = onEnd;
    window.speechSynthesis.speak(utter);
  } catch {
    onEnd();
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => {
        window.clearTimeout(id);
        resolve(v);
      },
      (e) => {
        window.clearTimeout(id);
        reject(e);
      }
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Dual-Engine Real-Time Voice Call Controller:
 * 1) Tries native bidirectional Gemini Live WebSocket via Firebase AI Logic.
 * 2) Seamlessly switches to Gemini Helium Duplex Voice (Mic + Web Audio VU + Speech/Audio + TTS)
 *    so users can always speak back and forth naturally in EN/FA/IT/TR.
 */
export async function startLoveLiveCall(
  context: CoupleFullContext,
  history: { role: 'user' | 'ai'; text: string }[],
  lang: Lang,
  cb: LiveCallCallbacks
): Promise<LiveCallController> {
  cb.onStateChange('connecting');

  const systemInstruction = [
    `You are LOVE AI, speaking live in a natural, warm, intimate voice call with ${context.myName} inside LOVE (a private couples app shared with ${context.partnerName}, ${context.daysTogether} days together).`,
    `Always respond warmly and concisely (1-3 natural spoken sentences) in language "${lang}".`,
    `Current city: ${context.city}. Mood: ${context.myMood}. Partner mood: ${context.partnerMood || 'unknown'}.`,
    context.weather ? `Weather: ${context.weather}.` : ''
  ]
    .filter(Boolean)
    .join(' ');

  let stopped = false;
  let muted = false;
  let nativeStop: (() => Promise<void>) | null = null;
  let audioStream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let meterRaf = 0;
  let recognition: SpeechRecLike | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let convoHistory = [...history.slice(-8)];

  const stopMeter = () => {
    if (meterRaf) {
      cancelAnimationFrame(meterRaf);
      meterRaf = 0;
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => undefined);
      audioCtx = null;
    }
  };

  // --- Engine 1: Try native bidirectional Gemini Live WebSocket via Firebase AI Logic ---
  const fbApp = getActiveFirebaseApp();
  if (fbApp) {
    try {
      const { getAI, getLiveGenerativeModel, GoogleAIBackend, ResponseModality, startAudioConversation } =
        await import('firebase/ai');
      const ai = getAI(fbApp, { backend: new GoogleAIBackend() });

      for (const modelName of LIVE_MODELS) {
        if (stopped) break;
        try {
          const liveModel = getLiveGenerativeModel(ai, {
            model: modelName,
            systemInstruction,
            generationConfig: {
              responseModalities: [ResponseModality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {}
            }
          });
          const session = await withTimeout(liveModel.connect(), 5000);
          const ctrl = await withTimeout(startAudioConversation(session), 5000);
          nativeStop = async () => {
            try {
              await ctrl.stop();
            } catch {
              // ignore
            }
            try {
              await session.close();
            } catch {
              // ignore
            }
          };
          cb.onEngineChange('gemini-live');
          cb.onStateChange('listening');
          cb.onLevel(0.45);
          return {
            toggleMute: () => {
              muted = !muted;
              cb.onStateChange(muted ? 'thinking' : 'listening');
              return muted;
            },
            interrupt: () => undefined,
            sendAudioTurn: () => undefined,
            stop: async () => {
              stopped = true;
              if (nativeStop) await nativeStop();
              cb.onLevel(0);
              cb.onStateChange('ended');
            }
          };
        } catch {
          // try next live model
        }
      }
    } catch {
      // fall through to Engine 2 (Gemini Helium Duplex Voice)
    }
  }

  // --- Engine 2: Gemini Helium Duplex Voice Call ---
  cb.onEngineChange('gemini-helium-voice');

  try {
    audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    cb.onError('mic');
    cb.onStateChange('ended');
    return {
      toggleMute: () => false,
      interrupt: () => undefined,
      sendAudioTurn: () => undefined,
      stop: async () => {
        stopped = true;
        cb.onStateChange('ended');
      }
    };
  }

  // Start real-time Web Audio microphone amplitude meter
  try {
    audioCtx = new AudioContext();
    const src = audioCtx.createMediaStreamSource(audioStream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      if (stopped) return;
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const level = muted ? 0 : Math.min(1, sum / (data.length * 72));
      cb.onLevel(level);
      meterRaf = requestAnimationFrame(tick);
    };
    meterRaf = requestAnimationFrame(tick);
  } catch {
    cb.onLevel(0.25);
  }

  let busyTurn = false;
  const runVoiceTurn = async (opts: { text?: string; audioDataUrl?: string }) => {
    if (stopped || busyTurn) return;
    busyTurn = true;
    cb.onStateChange('thinking');
    try {
      let userText = opts.text?.trim() || '';
      if (!userText && opts.audioDataUrl) {
        userText = (await transcribeAudioWithGemini(opts.audioDataUrl, lang)) || '';
      }
      if (!userText && !opts.audioDataUrl) {
        busyTurn = false;
        if (!stopped) cb.onStateChange('listening');
        return;
      }
      cb.onTranscript('user', userText || '🎤');
      convoHistory.push({ role: 'user', text: userText || 'Voice message' });

      const res = await askLoveCompanionAdvanced(
        convoHistory,
        userText || 'Reply naturally and briefly to this voice message in the same language.',
        context,
        lang,
        { mode: 'fast', useWebSearch: false, audioDataUrl: opts.audioDataUrl }
      );
      if (stopped) return;
      const reply = res.reply.trim();
      cb.onTranscript('ai', reply);
      convoHistory.push({ role: 'ai', text: reply });

      speakWithTts(
        reply,
        lang,
        () => {
          if (!stopped) cb.onStateChange('speaking');
        },
        () => {
          busyTurn = false;
          if (!stopped) {
            cb.onStateChange('listening');
            restartRecognitionIfIdle();
          }
        }
      );
    } catch {
      busyTurn = false;
      if (!stopped) cb.onStateChange('listening');
    }
  };

  const SpeechCtor = getSpeechRecognitionCtor();
  const restartRecognitionIfIdle = () => {
    if (!SpeechCtor || stopped || muted || busyTurn || !recognition) return;
    try {
      recognition.start();
    } catch {
      // already started
    }
  };

  if (SpeechCtor) {
    try {
      recognition = new SpeechCtor();
      recognition.lang = SPEECH_LANG[lang] || 'en-US';
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onresult = (ev) => {
        if (muted || busyTurn || stopped) return;
        const last = ev.results[ev.results.length - 1];
        const transcript = last?.[0]?.transcript?.trim();
        if (last?.isFinal && transcript) {
          void runVoiceTurn({ text: transcript });
        }
      };
      recognition.onerror = () => {
        // gracefully keep MediaRecorder manual turn button available
      };
      recognition.onend = () => {
        if (!stopped && !muted && !busyTurn) {
          window.setTimeout(restartRecognitionIfIdle, 260);
        }
      };
      recognition.start();
    } catch {
      recognition = null;
    }
  }

  const beginRecordingChunk = () => {
    if (!audioStream || stopped) return;
    try {
      chunks = [];
      const rec = new MediaRecorder(audioStream);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        if (stopped || chunks.length === 0) return;
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        chunks = [];
        try {
          const dataUrl = await blobToDataUrl(blob);
          void runVoiceTurn({ audioDataUrl: dataUrl });
        } catch {
          if (!stopped) cb.onStateChange('listening');
        }
      };
      rec.start();
      recorder = rec;
    } catch {
      recorder = null;
    }
  };

  if (!recognition) {
    beginRecordingChunk();
  }

  cb.onStateChange('listening');

  return {
    toggleMute: () => {
      muted = !muted;
      audioStream?.getAudioTracks().forEach((tr) => {
        tr.enabled = !muted;
      });
      if (muted) {
        try {
          recognition?.stop();
        } catch {
          // ignore
        }
      } else {
        restartRecognitionIfIdle();
      }
      return muted;
    },
    interrupt: () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      busyTurn = false;
      if (!stopped) {
        cb.onStateChange('listening');
        restartRecognitionIfIdle();
      }
    },
    sendAudioTurn: () => {
      if (recorder && recorder.state === 'recording') {
        recorder.stop();
        window.setTimeout(() => {
          if (!stopped && !recognition) beginRecordingChunk();
        }, 350);
      } else if (!recognition && !busyTurn) {
        beginRecordingChunk();
      } else if (recognition && !busyTurn) {
        restartRecognitionIfIdle();
      }
    },
    stop: async () => {
      stopped = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      try {
        recognition?.stop();
      } catch {
        // ignore
      }
      try {
        if (recorder && recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      stopMeter();
      audioStream?.getTracks().forEach((tr) => tr.stop());
      audioStream = null;
      cb.onLevel(0);
      cb.onStateChange('ended');
    }
  };
}

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Heart,
  Image as ImageIcon,
  KeyRound,
  MapPin,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  Type as TypeIcon,
  Wand2,
  X,
  Zap
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { loadAiMemoryNotes, saveAiMemoryNotes, savePrivateAiKey } from '../services/firebase';
import {
  askLoveCompanionAdvanced,
  getSavedAiModel,
  getSavedAiThinking,
  HELIUM_LEVELS,
  isGeminiLiveConfigured,
  NEON_LEVELS,
  saveAiModel,
  saveAiThinking,
  saveGeminiKey,
  transcribeAudioWithGemini,
  type AiModelChoice,
  type AiThinkingLevel,
  type CompanionAction,
  type CoupleFullContext,
  type GroundingSource
} from '../services/gemini';
import {
  startLoveLiveCall,
  type LiveCallController,
  type LiveCallEngine,
  type LiveCallState
} from '../services/geminiLive';
import { haversineKm } from '../services/location';
import { daysUntilNextBirthday, formatDateKey } from '../utils/dates';
import { compressImageToDataUrl } from '../utils/media';
import type { Lang } from '../types';
import { SPATIAL_EASE } from './GlassUI';
import { MotionSticker } from './MotionStickers';

interface CompanionMsg {
  id: string;
  role: 'user' | 'ai';
  text: string;
  imageUrl?: string;
  action?: CompanionAction;
  sources?: GroundingSource[];
  modelUsed?: string;
  thinkingUsed?: AiThinkingLevel;
  source?: 'gemini' | 'offline';
}

const QUICK_PROMPTS: Record<Lang, string[]> = {
  en: [
    'Best cozy café near my location right now',
    'Plan a meaningful 45-min date tonight',
    'Help me express my feelings softly',
    'Suggest a unique thoughtful gift idea'
  ],
  fa: [
    'بهترین کافه دنج نزدیک موقعیت من',
    'یک برنامه قرار خلاقانه برای امشب بچین',
    'کمکم کن احساسم رو خیلی گرم و صادقانه بگم',
    'یک ایده هدیه خاص و ماندگار پیشنهاد بده'
  ],
  it: [
    'Un caffè accogliente vicino a me',
    'Un’idea romantica per stasera',
    'Aiutami a esprimere i miei sentimenti',
    'Un piccolo regalo originale e speciale'
  ],
  tr: [
    'Konumuma yakın sakin bir kafe öner',
    'Bu akşam için anlamlı bir buluşma planla',
    'Hislerimi yumuşakça ifade etmeme yardım et',
    'Anlamlı ve özel bir hediye fikri ver'
  ]
};

/** Safe minimal Markdown renderer (bold, bullets, line breaks — zero dangerouslySetInnerHTML). */
const FormattedReply: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.split('\n');
  const renderBold = (line: string) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((seg, i) =>
      seg.startsWith('**') && seg.endsWith('**') ? (
        <strong key={i} className="font-semibold text-ink">
          {seg.slice(2, -2)}
        </strong>
      ) : (
        <React.Fragment key={i}>{seg}</React.Fragment>
      )
    );

  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (/^[-*•]\s+/.test(trimmed)) {
          return (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rosefx" />
              <span>{renderBold(trimmed.replace(/^[-*•]\s+/, ''))}</span>
            </div>
          );
        }
        return <p key={i}>{renderBold(trimmed)}</p>;
      })}
    </div>
  );
};

export const LoveAICompanionModal: React.FC = () => {
  const {
    lang,
    t,
    user,
    partner,
    space,
    weather,
    daysTogether,
    sendChatMessage,
    addMemory,
    addDateIdea,
    focusMapAt,
    setActiveModal,
    setActiveTab,
    showToast
  } = useLove();

  const [modelChoice, setModelChoice] = useState<AiModelChoice>(() => getSavedAiModel());
  const [thinkingLevel, setThinkingLevel] = useState<AiThinkingLevel>(() => {
    const savedModel = getSavedAiModel();
    const savedLevel = getSavedAiThinking();
    return savedModel === 'neon' && savedLevel === 'minimal' ? 'low' : savedLevel;
  });
  const [useWeb, setUseWeb] = useState(true);

  const handleSelectModel = (choice: AiModelChoice) => {
    setModelChoice(choice);
    saveAiModel(choice);
    if (choice === 'neon' && thinkingLevel === 'minimal') {
      setThinkingLevel('low');
      saveAiThinking('low');
    }
  };

  const handleSelectThinking = (level: AiThinkingLevel) => {
    setThinkingLevel(level);
    saveAiThinking(level);
  };

  const levelLabel = (lvl: AiThinkingLevel): string => {
    switch (lvl) {
      case 'minimal':
        return t.ai.levelMinimal;
      case 'low':
        return t.ai.levelLow;
      case 'medium':
        return t.ai.levelMedium;
      case 'high':
        return t.ai.levelHigh;
      case 'xhigh':
        return t.ai.levelXHigh;
    }
  };

  const availableLevels = modelChoice === 'neon' ? NEON_LEVELS : HELIUM_LEVELS;
  const [aiReady, setAiReady] = useState(isGeminiLiveConfigured());
  const [inlineKey, setInlineKey] = useState('');
  const [imagePreview, setImagePreview] = useState<string | undefined>();
  const [messages, setMessages] = useState<CompanionMsg[]>([
    {
      id: 'welcome',
      role: 'ai',
      text:
        lang === 'fa'
          ? `سلام ${user?.displayName || ''}! هر چی تو ذهنت هست بپرس — مکان‌های واقعی اطراف‌ت، برنامه‌ریزی، متن عاشقانه یا تحلیل عکس.`
          : lang === 'it'
          ? `Ciao ${user?.displayName || ''}! Chiedimi qualsiasi cosa: luoghi reali vicino a te, idee, messaggi o analisi foto.`
          : lang === 'tr'
          ? `Merhaba ${user?.displayName || ''}! Yakındaki gerçek mekanlar, planlar, notlar veya fotoğraf analizi için sor.`
          : `Hi ${user?.displayName || ''}! Ask anything — real places near you, date plans, heartfelt notes, or photo ideas.`
    }
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  // Voice recording (Voice-to-Text OR direct multimodal audio to Gemini Helium)
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [transcribing, setTranscribing] = useState(false);

  // Halo AI Long-Term Relationship Memory
  const [showMemory, setShowMemory] = useState(false);
  const [memoryNotes, setMemoryNotes] = useState<string[]>([]);
  const [memoryDraft, setMemoryDraft] = useState('');

  useEffect(() => {
    if (!space?.config.spaceId) return;
    let alive = true;
    void loadAiMemoryNotes(space.config.spaceId).then((notes) => {
      if (alive) setMemoryNotes(notes);
    });
    return () => {
      alive = false;
    };
  }, [space?.config.spaceId]);

  const handleAddMemoryNote = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = memoryDraft.trim();
    if (!clean || !space) return;
    const next = [clean, ...memoryNotes].slice(0, 30);
    setMemoryNotes(next);
    setMemoryDraft('');
    void saveAiMemoryNotes(space.config.spaceId, next);
  };

  const handleRemoveMemoryNote = (idx: number) => {
    if (!space) return;
    const next = memoryNotes.filter((_, i) => i !== idx);
    setMemoryNotes(next);
    void saveAiMemoryNotes(space.config.spaceId, next);
  };
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recActionRef = useRef<'text' | 'send' | 'cancel'>('cancel');

  // Real-time Live Voice Call state
  const [callActive, setCallActive] = useState(false);
  const [callState, setCallState] = useState<LiveCallState>('connecting');
  const [callEngine, setCallEngine] = useState<LiveCallEngine>('gemini-live');
  const [callMuted, setCallMuted] = useState(false);
  const [callLevel, setCallLevel] = useState(0);
  const [callCaptions, setCallCaptions] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([]);
  const callCtrlRef = useRef<LiveCallController | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  useEffect(() => {
    return () => {
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (callCtrlRef.current) {
        void callCtrlRef.current.stop();
        callCtrlRef.current = null;
      }
    };
  }, []);

  if (!user || !space) return null;

  const myPres = space.presence[user.uid];
  const partnerPres = partner ? space.presence[partner.uid] : undefined;
  const myCoords =
    typeof myPres?.lat === 'number' && typeof myPres?.lng === 'number'
      ? { lat: myPres.lat, lng: myPres.lng }
      : undefined;
  const partnerCoords =
    partnerPres?.shareLocation && typeof partnerPres.lat === 'number' && typeof partnerPres.lng === 'number'
      ? { lat: partnerPres.lat, lng: partnerPres.lng }
      : undefined;
  const distanceKm = myCoords && partnerCoords ? haversineKm(myCoords, partnerCoords) : null;
  const city = myPres?.locationLabel || space.config.weatherLocation.city || 'Istanbul';

  const buildContext = (): CoupleFullContext => ({
    myName: user.displayName,
    partnerName: partner?.displayName || 'Partner',
    myBio: user.bio,
    partnerBio: partner?.bio,
    myLoveLanguage: user.loveLanguage ? t.loveLanguages[user.loveLanguage] : undefined,
    partnerLoveLanguage: partner?.loveLanguage ? t.loveLanguages[partner.loveLanguage] : undefined,
    myMood: myPres?.mood || 'inLove',
    partnerMood: partnerPres?.mood,
    myEnergy: myPres?.energy,
    partnerEnergy: partnerPres?.energy,
    daysTogether,
    city,
    myCoords,
    partnerCoords,
    distanceKm,
    weather: weather ? `${weather.temperatureC}°C, ${weather.label} in ${weather.city}` : undefined,
    recentMemories: space.memories.slice(0, 5).map((m) => `${m.title}${m.place ? ` (${m.place})` : ''}`),
    recentMessages: space.messages.slice(-5).map((m) => m.refTitle || m.text),
    memoryNotes,
    myBirthdayDays: daysUntilNextBirthday(user.birthday),
    partnerBirthdayDays: daysUntilNextBirthday(partner?.birthday)
  });

  const handleStartLiveCall = async () => {
    setCallActive(true);
    setCallMuted(false);
    setCallState('connecting');
    setCallCaptions([]);
    try {
      const ctrl = await startLoveLiveCall(
        buildContext(),
        messages.map((m) => ({ role: m.role, text: m.text })),
        lang,
        {
          onStateChange: (st) => {
            setCallState(st);
            if (st === 'ended') {
              callCtrlRef.current = null;
            }
          },
          onEngineChange: setCallEngine,
          onLevel: setCallLevel,
          onTranscript: (role, txt) => {
            setCallCaptions((prev) => [...prev.slice(-4), { role, text: txt }]);
            setMessages((prev) => [
              ...prev,
              { id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, role, text: txt }
            ]);
          },
          onError: () => {
            showToast(t.ai.micError);
          }
        }
      );
      callCtrlRef.current = ctrl;
    } catch {
      showToast(t.ai.micError);
      setCallState('ended');
    }
  };

  const handleEndLiveCall = async () => {
    if (callCtrlRef.current) {
      await callCtrlRef.current.stop();
      callCtrlRef.current = null;
    }
    setCallActive(false);
    setCallLevel(0);
  };

  const startVoiceRecord = async () => {
    if (recording || busy) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      recChunksRef.current = [];
      recActionRef.current = 'cancel';
      setRecSec(0);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (recTimerRef.current) {
          window.clearInterval(recTimerRef.current);
          recTimerRef.current = null;
        }
        setRecording(false);
        const action = recActionRef.current;
        if (action === 'cancel' || recChunksRef.current.length === 0) return;

        const blob = new Blob(recChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });

        if (action === 'text') {
          setTranscribing(true);
          try {
            const transcript = await transcribeAudioWithGemini(dataUrl, lang);
            if (transcript) {
              setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
            } else {
              showToast(t.ai.micError);
            }
          } finally {
            setTranscribing(false);
          }
        } else if (action === 'send') {
          void sendPrompt(input.trim() || t.ai.voiceSent, dataUrl);
        }
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
      recTimerRef.current = window.setInterval(() => setRecSec((s) => s + 1), 1000);
    } catch {
      showToast(t.ai.micError);
    }
  };

  const finishVoiceRecord = (action: 'text' | 'send' | 'cancel') => {
    recActionRef.current = action;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      setRecording(false);
    }
  };

  const handleActivateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inlineKey.trim();
    if (!clean) return;
    saveGeminiKey(clean);
    await savePrivateAiKey(user.uid, user.spaceId, clean);
    setAiReady(true);
    setInlineKey('');
    showToast(t.modals.aiKeyActive);
  };

  const handlePickPhoto = async (file: File) => {
    try {
      const compressed = await compressImageToDataUrl(file, 768, 0.8);
      setImagePreview(compressed);
    } catch {
      showToast('Could not read photo');
    }
  };

  const sendPrompt = async (promptText: string, audioDataUrl?: string) => {
    const clean = promptText.trim();
    if ((!clean && !imagePreview && !audioDataUrl) || busy) return;
    const attached = imagePreview;
    const userMsg: CompanionMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text:
        clean ||
        (audioDataUrl
          ? `🎤 ${t.ai.voiceSent}`
          : lang === 'fa'
          ? 'این عکس را بررسی کن'
          : 'Look at this photo'),
      imageUrl: attached
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setImagePreview(undefined);
    setBusy(true);

    try {
      const res = await askLoveCompanionAdvanced(
        nextHistory.map((m) => ({ role: m.role, text: m.text })),
        audioDataUrl
          ? clean || 'Listen to this voice message carefully and reply naturally in the same language.'
          : userMsg.text,
        buildContext(),
        lang,
        { modelChoice, thinkingLevel, useWebSearch: useWeb, imageDataUrl: attached, audioDataUrl }
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'ai',
          text: res.reply,
          action: res.action,
          sources: res.sources,
          modelUsed: res.modelUsed,
          thinkingUsed: res.thinkingUsed,
          source: res.source
        }
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleSendToChat = (msg: string) => {
    sendChatMessage({ type: 'text', text: msg });
    showToast(t.ai.actionSendChat);
    setActiveModal(null);
    setActiveTab('chat');
  };

  const handlePinPlace = (place: NonNullable<CompanionAction['place']>) => {
    addMemory({
      title: place.title,
      place: place.place,
      story: place.story || place.title,
      dateIso: formatDateKey(),
      coords: { lat: place.lat, lng: place.lng },
      imageUrl: './photos/balcony-dusk.webp'
    });
    focusMapAt(place.lat, place.lng, place.title);
    setActiveModal(null);
    showToast(t.ai.actionPinMap);
  };

  const handleAddDate = (idea: NonNullable<CompanionAction['dateIdea']>) => {
    addDateIdea(idea);
    showToast(t.ai.actionAddDate);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => setActiveModal(null)}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-md sm:items-center sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.35, ease: SPATIAL_EASE }}
        onClick={(e) => e.stopPropagation()}
        className="glass-strong flex h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[32px] p-4 sm:h-[680px] sm:rounded-[32px] sm:p-5"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b theme-divider pb-3">
          <div className="flex items-center gap-2.5">
            <MotionSticker name="aiSpark" size={34} />
            <div>
              <h2 className="font-display text-lg font-semibold text-ink sm:text-xl">{t.ai.title}</h2>
              <p className="text-[10px] font-medium text-rosefx">
                {aiReady ? `✦ ${t.ai.onlineStatus}` : t.home.aiOffline} · {city}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUseWeb((v) => !v)}
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[10px] font-semibold transition ${
                useWeb ? 'bg-rosefx/20 text-rosefx border border-rosefx/40' : 'surface-chip text-muted'
              }`}
              title={t.ai.webSearch}
            >
              <Globe className="h-3 w-3" />
              <span className="hidden sm:inline">{t.ai.webSearch}</span>
            </button>

            <button
              type="button"
              data-testid="ai-memory-btn"
              onClick={() => setShowMemory((v) => !v)}
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[10px] font-semibold transition ${
                showMemory ? 'bg-violetfx/25 text-ink border border-violetfx/45' : 'surface-chip text-muted hover:text-ink'
              }`}
              title={t.halo.memoryTitle}
            >
              <Bookmark className="h-3 w-3 text-violetfx" />
              {memoryNotes.length > 0 && <span className="tabular-nums">{memoryNotes.length}</span>}
            </button>

            <button
              type="button"
              data-testid="ai-live-call-btn"
              onClick={() => void handleStartLiveCall()}
              className="btn-aurora inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[10px] font-semibold"
              title={t.ai.liveCall}
            >
              <PhoneCall className="h-3 w-3" />
              <span className="hidden sm:inline">{t.ai.liveCall}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (callActive) void handleEndLiveCall();
                setActiveModal(null);
              }}
              aria-label={t.common.close}
              className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {callActive ? (
          /* Real-Time Gemini Live Voice Call Stage */
          <div
            data-testid="ai-live-call-stage"
            className="flex flex-1 flex-col items-center justify-between py-6 text-center"
          >
            <div className="space-y-1">
              <span className="surface-chip inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-rosefx">
                <Sparkles className="h-3 w-3" />
                {callEngine === 'gemini-live' ? t.ai.liveEngineNative : t.ai.liveEngineHelium}
              </span>
              <p className="text-sm font-semibold text-ink">
                {callState === 'connecting'
                  ? t.ai.connecting
                  : callState === 'thinking'
                  ? t.ai.thinking
                  : callState === 'speaking'
                  ? t.ai.speaking
                  : callState === 'ended'
                  ? t.ai.micError
                  : t.ai.listening}
              </p>
            </div>

            {/* Audio-reactive glowing Velvet Voice Orb */}
            <div className="relative flex h-48 w-48 items-center justify-center">
              <motion.div
                animate={{
                  scale: 1 + callLevel * 0.42 + (callState === 'speaking' ? 0.14 : 0),
                  opacity: callState === 'ended' ? 0.25 : 0.45 + callLevel * 0.4
                }}
                transition={{ type: 'spring', stiffness: 180, damping: 18 }}
                className="absolute inset-0 rounded-full bg-gradient-to-br from-rosefx/45 via-violetfx/45 to-peachfx/35 blur-xl"
              />
              <motion.div
                animate={{
                  scale:
                    callState === 'thinking'
                      ? [1, 1.08, 1]
                      : 1 + callLevel * 0.26 + (callState === 'speaking' ? 0.08 : 0)
                }}
                transition={
                  callState === 'thinking'
                    ? { repeat: Infinity, duration: 1.4, ease: 'easeInOut' }
                    : { type: 'spring', stiffness: 220, damping: 20 }
                }
                className="relative flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-rosefx via-violetfx to-peachfx shadow-glow"
              >
                <MotionSticker name="aiSpark" size={58} />
              </motion.div>
            </div>

            {/* Live spoken captions */}
            <div className="w-full max-w-md space-y-1.5 px-2 text-xs">
              {callCaptions.slice(-2).map((c, idx) => (
                <p
                  key={idx}
                  className={`rounded-2xl px-3.5 py-2 ${
                    c.role === 'user' ? 'surface-inset text-muted' : 'bg-rosefx/10 text-ink font-medium'
                  }`}
                >
                  {c.text}
                </p>
              ))}
            </div>

            {/* Call Controls */}
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const next = callCtrlRef.current?.toggleMute() ?? false;
                  setCallMuted(next);
                }}
                aria-label={callMuted ? t.ai.unmute : t.ai.mute}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                  callMuted ? 'bg-rosefx/25 text-rosefx' : 'surface-chip text-ink'
                }`}
              >
                {callMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>

              {callState === 'speaking' ? (
                <button
                  type="button"
                  onClick={() => callCtrlRef.current?.interrupt()}
                  className="surface-chip rounded-full px-4 py-3 text-xs font-semibold text-ink"
                >
                  {t.ai.tapToSpeak}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => callCtrlRef.current?.sendAudioTurn()}
                  className="surface-chip rounded-full px-4 py-3 text-xs font-semibold text-ink"
                >
                  {t.ai.tapToSend}
                </button>
              )}

              <button
                type="button"
                data-testid="ai-end-call-btn"
                onClick={() => void handleEndLiveCall()}
                aria-label={t.ai.endCall}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500 text-white shadow-lg transition hover:bg-red-600"
              >
                <PhoneOff className="h-5 w-5" />
              </button>
            </div>
          </div>
        ) : (
          <>

        {/* Sleek Model (Helium / Neon) & Thinking Level Strip */}
        {!callActive && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pb-0.5">
            <div className="surface-inset inline-flex shrink-0 rounded-full p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                data-testid="ai-model-helium"
                onClick={() => handleSelectModel('helium')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                  modelChoice === 'helium' ? 'pill-active' : 'text-muted hover:text-ink'
                }`}
              >
                <Sparkles className="h-3 w-3 text-violetfx" />
                {t.ai.modelHelium}
              </button>
              <button
                type="button"
                data-testid="ai-model-neon"
                onClick={() => handleSelectModel('neon')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${
                  modelChoice === 'neon' ? 'pill-active' : 'text-muted hover:text-ink'
                }`}
              >
                <Zap className="h-3 w-3 text-peachfx" />
                {t.ai.modelNeon}
              </button>
            </div>

            <div className="no-scrollbar surface-inset inline-flex max-w-full items-center overflow-x-auto rounded-full p-0.5 text-[10px] font-semibold">
              {availableLevels.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  data-testid={`ai-level-${lvl}`}
                  onClick={() => handleSelectThinking(lvl)}
                  className={`shrink-0 rounded-full px-2 py-1 transition ${
                    thinkingLevel === lvl ? 'pill-active' : 'text-muted hover:text-ink'
                  }`}
                >
                  {levelLabel(lvl)}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Inline Halo AI Long-Term Memory Drawer */}
        {showMemory && !callActive && (
          <div className="surface-inset mt-2.5 rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-ink">
              <span className="flex items-center gap-1.5">
                <Bookmark className="h-3.5 w-3.5 text-violetfx" />
                {t.halo.memoryTitle}
              </span>
              <span className="text-[10px] text-muted">
                {t.halo.memoryCount.replace('{count}', String(memoryNotes.length))}
              </span>
            </div>
            <form onSubmit={handleAddMemoryNote} className="flex gap-1.5">
              <input
                data-testid="ai-memory-input"
                value={memoryDraft}
                onChange={(e) => setMemoryDraft(e.target.value)}
                placeholder={t.halo.memoryPlaceholder}
                className="glass-input flex-1 rounded-full px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={!memoryDraft.trim()}
                className="btn-aurora inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold disabled:opacity-40"
              >
                <Plus className="h-3 w-3" />
                <span>{t.halo.addMemory}</span>
              </button>
            </form>
            {memoryNotes.length > 0 && (
              <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto pt-0.5">
                {memoryNotes.map((note, idx) => (
                  <span
                    key={idx}
                    className="surface-chip inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] text-ink"
                  >
                    <span className="max-w-[190px] truncate">{note}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveMemoryNote(idx)}
                      aria-label={t.common.delete}
                      className="text-muted hover:text-rosefx"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Inline Key Activation Bar when not yet configured */}
        {!aiReady && (
          <form
            onSubmit={handleActivateKey}
            className="mt-2.5 flex items-center gap-2 rounded-2xl border border-rosefx/30 bg-rosefx/10 p-2.5"
          >
            <KeyRound className="h-4 w-4 shrink-0 text-rosefx" />
            <input
              type="password"
              dir="ltr"
              value={inlineKey}
              onChange={(e) => setInlineKey(e.target.value)}
              placeholder={t.ai.activateKeyHint}
              className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-muted"
            />
            <button
              type="submit"
              disabled={!inlineKey.trim()}
              className="btn-aurora shrink-0 rounded-full px-3 py-1 text-[10px] font-semibold"
            >
              {t.ai.activateKeyBtn}
            </button>
          </form>
        )}

        {/* Quick Context Chips */}
        <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
          {QUICK_PROMPTS[lang].map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void sendPrompt(q)}
              disabled={busy}
              className="surface-chip shrink-0 rounded-full px-3 py-1 text-[11px] font-medium text-ink disabled:opacity-40"
            >
              ✦ {q}
            </button>
          ))}
        </div>

        {/* Conversation */}
        <div className="mt-2.5 flex-1 space-y-3 overflow-y-auto pe-1">
          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] ${
                  m.role === 'user'
                    ? 'bg-gradient-to-br from-rosefx to-violetfx text-white'
                    : 'surface-inset text-ink'
                }`}
              >
                {m.imageUrl && (
                  <img
                    src={m.imageUrl}
                    alt=""
                    className="mb-2 max-h-40 rounded-xl object-cover"
                  />
                )}
                {m.role === 'ai' ? <FormattedReply text={m.text} /> : <p className="whitespace-pre-wrap">{m.text}</p>}
                {m.modelUsed && (
                  <p className="mt-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted">
                    ✦ {m.modelUsed}
                    {m.thinkingUsed ? ` · ${m.thinkingUsed}` : ''}
                  </p>
                )}
              </div>

              {/* Web Search Grounding Citations */}
              {m.sources && m.sources.length > 0 && (
                <div className="mt-1.5 flex max-w-[90%] flex-wrap gap-1.5">
                  {m.sources.map((src, i) => (
                    <a
                      key={i}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="surface-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium text-ink hover:border-rosefx/50"
                    >
                      <Globe className="h-2.5 w-2.5 text-rosefx" />
                      <span className="max-w-[140px] truncate">{src.title}</span>
                      <ExternalLink className="h-2.5 w-2.5 text-muted" />
                    </a>
                  ))}
                </div>
              )}

              {/* Actionable 1-Tap Cards */}
              {m.action?.sendableMessage && (
                <div className="mt-1.5 w-full max-w-[92%] rounded-2xl border border-rosefx/30 bg-rosefx/10 p-3">
                  <p className="text-xs text-ink">“{m.action.sendableMessage}”</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSendToChat(m.action!.sendableMessage!)}
                      className="btn-aurora inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-semibold"
                    >
                      <Send className="h-3 w-3 rtl:scale-x-[-1]" />
                      {t.ai.actionSendChat}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(m.action!.sendableMessage!);
                        setCopiedId(m.id);
                        setTimeout(() => setCopiedId(null), 1500);
                      }}
                      className="surface-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium text-ink"
                    >
                      {copiedId === m.id ? <Check className="h-3 w-3 text-mintfx" /> : <Copy className="h-3 w-3" />}
                      {copiedId === m.id ? t.common.copied : t.common.copy}
                    </button>
                  </div>
                </div>
              )}

              {m.action?.place && (
                <div className="mt-1.5 flex w-full max-w-[92%] items-center justify-between gap-2 rounded-2xl border border-violetfx/30 bg-violetfx/10 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink">{m.action.place.title}</p>
                    <p className="truncate text-[10px] text-muted">{m.action.place.place}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePinPlace(m.action!.place!)}
                    className="btn-aurora inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-semibold"
                  >
                    <MapPin className="h-3 w-3" />
                    {t.ai.actionPinMap}
                  </button>
                </div>
              )}

              {m.action?.dateIdea && (
                <div className="mt-1.5 flex w-full max-w-[92%] items-center justify-between gap-2 rounded-2xl border border-peachfx/35 bg-peachfx/10 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink">{m.action.dateIdea.title}</p>
                    <p className="truncate text-[10px] text-muted">{m.action.dateIdea.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddDate(m.action!.dateIdea!)}
                    className="surface-chip inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-semibold text-ink hover:border-rosefx/50"
                  >
                    <Heart className="h-3 w-3 text-rosefx" />
                    {t.ai.actionAddDate}
                  </button>
                </div>
              )}
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 text-xs text-muted">
              <Wand2 className="h-3.5 w-3.5 animate-pulse text-rosefx" />
              <span>{t.common.loading}</span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Photo Attachment Preview */}
        {imagePreview && (
          <div className="mt-2 flex items-center gap-2">
            <div className="relative">
              <img src={imagePreview} alt="" className="h-14 w-14 rounded-xl object-cover ring-1 ring-white/25" />
              <button
                type="button"
                onClick={() => setImagePreview(undefined)}
                aria-label={t.common.close}
                className="absolute -end-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/80 text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {/* Voice Recording Bar OR Normal Input */}
        {recording ? (
          <div className="mt-2.5 flex items-center gap-2 border-t theme-divider pt-2.5">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-red-500" />
            <span className="text-xs font-semibold tabular-nums text-ink">
              0:{String(recSec).padStart(2, '0')}
            </span>
            <span className="flex-1 truncate text-[11px] text-muted">{t.ai.listening}</span>
            <button
              type="button"
              onClick={() => finishVoiceRecord('text')}
              className="surface-chip inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold text-ink"
            >
              <TypeIcon className="h-3.5 w-3.5 text-violetfx" />
              <span>{t.ai.toText}</span>
            </button>
            <button
              type="button"
              onClick={() => finishVoiceRecord('send')}
              className="btn-aurora inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold"
            >
              <Send className="h-3.5 w-3.5 rtl:scale-x-[-1]" />
              <span>{t.ai.tapToSend}</span>
            </button>
            <button
              type="button"
              onClick={() => finishVoiceRecord('cancel')}
              aria-label={t.common.cancel}
              className="surface-chip flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:text-rosefx"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(input);
            }}
            className="mt-2.5 flex items-center gap-2 border-t theme-divider pt-2.5"
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handlePickPhoto(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label={t.ai.attachPhoto}
              className="glass-panel flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:text-rosefx"
            >
              <ImageIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              data-testid="ai-mic-btn"
              onClick={() => void startVoiceRecord()}
              disabled={busy || transcribing}
              aria-label={t.ai.tapToSpeak}
              title={t.ai.toText}
              className="glass-panel flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:text-rosefx disabled:opacity-40"
            >
              <Mic className={`h-4 w-4 ${transcribing ? 'animate-pulse text-rosefx' : ''}`} />
            </button>

            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={transcribing ? t.ai.transcribing : t.ai.placeholder}
              className="glass-input flex-1 rounded-full px-4 py-2.5 text-xs sm:text-sm"
            />

            <button
              type="submit"
              disabled={(!input.trim() && !imagePreview) || busy}
              aria-label={t.chat.send}
              className="btn-aurora flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            >
              <Send className="h-4 w-4 rtl:scale-x-[-1]" />
            </button>
          </form>
        )}
          </>
        )}
      </motion.div>
    </motion.div>
  );
};

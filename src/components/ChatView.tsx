import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  CheckCheck,
  Disc3,
  Gift,
  Heart,
  Image as ImageIcon,
  Languages,
  Lock,
  Mail,
  MapPin,
  Mic,
  Pencil,
  Phone,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Sparkles,
  Square,
  Timer,
  Trash2,
  X
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { getPreferredAudioMimeType } from '../services/audio';
import { uploadMediaAsset } from '../services/firebase';
import { decryptMessageText, isEncryptedText } from '../services/e2ee';
import {
  enhanceRomanticText,
  reframeGently,
  suggestChatReplies,
  transcribeAndTranslateAudioWithGemini,
  translateText
} from '../services/gemini';
import { formatDateKey, formatGregorianDate, formatGregorianTime } from '../utils/dates';
import type { ChatMessage } from '../types';
import { AvatarOrb, SPATIAL_EASE } from './GlassUI';
import { emitSpark } from './MotionPrimitives';
import { CHAT_STICKERS, MotionSticker, STICKER_KEYS, type StickerKey } from './MotionStickers';
import { partitionByRecent7Days, RecentArchiveBar } from './RecentArchiveBar';
import { VoiceWaveformPlayer } from './VoiceWaveformPlayer';

const QUICK_REACTIONS = ['❤️', '✨', '🥹', '🔥', '🫶'];

export const ChatView: React.FC = () => {
  const {
    lang,
    t,
    fmt,
    user,
    partner,
    space,
    sendChatMessage,
    editChatMessage,
    deleteChatMessage,
    markChatMessagesRead,
    loadOlderMessages,
    hasOlderMessages,
    toggleMessageReaction,
    saveMessageTranslation,
    setTyping,
    sendHeartbeatPulse,
    openComposer,
    setActiveTab,
    setActiveModal,
    setMomentsSubTab,
    setTogetherSubTab,
    setSelectedLetterId,
    updateMyLiveLocation,
    focusMapAt,
    locating,
    e2eeVersion,
    pendingChatDraft,
    consumePendingChatDraft,
    showToast
  } = useLove();

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [showAttach, setShowAttach] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [chatMode, setChatMode] = useState<'recent' | 'archive'>('recent');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editMsgDraft, setEditMsgDraft] = useState('');
  const [decryptedMap, setDecryptedMap] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [reactingId, setReactingId] = useState<string | null>(null);
  const [showTransIds, setShowTransIds] = useState<Record<string, boolean>>({});
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Voice recording
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);

  // Audio playback
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [voiceProgress, setVoiceProgress] = useState<Record<string, number>>({});
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [voiceTranscripts, setVoiceTranscripts] = useState<
    Record<string, { transcript: string; translated?: string }>
  >({});
  const [transcribingId, setTranscribingId] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  // Gemini Gentle Reframer + Smart Replies + Sweetener inline
  const [reframing, setReframing] = useState(false);
  const [reframeOpts, setReframeOpts] = useState<string[]>([]);
  const [suggesting, setSuggesting] = useState(false);
  const [smartReplies, setSmartReplies] = useState<string[]>([]);
  const [enhancing, setEnhancing] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [space?.messages.length]);

  // Mark partner messages as read automatically when Chat is open (drives real read receipts & clears App Badge)
  useEffect(() => {
    markChatMessagesRead();
  }, [space?.messages.length, markChatMessagesRead]);

  useEffect(() => {
    if (pendingChatDraft) {
      const draft = consumePendingChatDraft();
      if (draft) setText(draft);
    }
  }, [pendingChatDraft, consumePendingChatDraft]);

  useEffect(() => {
    const spaceId = space?.config.spaceId;
    if (!spaceId || !space?.messages) return;
    let alive = true;
    const encrypted = space.messages.filter((m) => isEncryptedText(m.text));
    if (encrypted.length === 0) return;
    void Promise.all(
      encrypted.map(async (m) => ({ id: m.id, res: await decryptMessageText(spaceId, m.text) }))
    ).then((pairs) => {
      if (!alive) return;
      const next: Record<string, { ok: boolean; text: string }> = {};
      pairs.forEach(({ id, res }) => {
        next[id] = res;
      });
      setDecryptedMap(next);
    });
    return () => {
      alive = false;
    };
  }, [space?.config.spaceId, space?.messages, e2eeVersion]);

  useEffect(() => {
    return () => {
      audioElRef.current?.pause();
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    };
  }, []);

  if (!user || !space) return null;

  const partnerPresence = partner ? space.presence[partner.uid] : undefined;

  const { recent: recentMsgs, archived: archivedMsgs } = partitionByRecent7Days(
    space.messages,
    (m) => m.createdAt
  );
  const messages = searchQ.trim()
    ? space.messages.filter((m) => {
        const plain = isEncryptedText(m.text) ? decryptedMap[m.id]?.text || '' : m.text;
        return `${plain} ${m.refTitle || ''}`.toLowerCase().includes(searchQ.toLowerCase());
      })
    : chatMode === 'recent'
    ? recentMsgs
    : archivedMsgs;

  const handleInputChange = (val: string) => {
    setText(val);
    setTyping(val.length > 0);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => setTyping(false), 1800);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    sendChatMessage({
      type: 'text',
      text: text.trim(),
      replyToId: replyTo?.id,
      replyToText: replyTo?.refTitle || replyTo?.text
    });
    setText('');
    setReplyTo(null);
    setReframeOpts([]);
    setTyping(false);
  };

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setShowAttach(false);
    const url = await uploadMediaAsset(space.config.spaceId, 'photos', file, file.name);
    sendChatMessage({
      type: 'photo',
      text: '',
      mediaUrl: url
    });
  };

  const toggleRecord = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = getPreferredAudioMimeType();
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      setRecSec(0);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/mp4' });
        stream.getTracks().forEach((tr) => tr.stop());
        const url = await uploadMediaAsset(space.config.spaceId, 'audio', blob, 'voice.m4a');
        sendChatMessage({
          type: 'voice',
          text: t.letters.voiceNote,
          mediaUrl: url,
          audioDurationSec: Math.max(1, recSec)
        });
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
      recTimerRef.current = window.setInterval(() => setRecSec((s) => s + 1), 1000);
    } catch {
      showToast('Microphone unavailable');
    }
  };

  const togglePlayVoice = (m: ChatMessage) => {
    if (playingMsgId === m.id) {
      audioElRef.current?.pause();
      setPlayingMsgId(null);
      return;
    }
    if (!m.mediaUrl) return;
    audioElRef.current?.pause();
    const audio = new Audio(m.mediaUrl);
    audioElRef.current = audio;
    audio.ontimeupdate = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setVoiceProgress((prev) => ({ ...prev, [m.id]: Math.min(1, audio.currentTime / audio.duration) }));
      }
    };
    audio.onended = () => {
      setPlayingMsgId(null);
      setVoiceProgress((prev) => ({ ...prev, [m.id]: 0 }));
    };
    setPlayingMsgId(m.id);
    void audio.play().catch(() => setPlayingMsgId(null));
  };

  const handleSeekVoice = (m: ChatMessage, ratio: number) => {
    setVoiceProgress((prev) => ({ ...prev, [m.id]: ratio }));
    if (playingMsgId === m.id && audioElRef.current && Number.isFinite(audioElRef.current.duration)) {
      audioElRef.current.currentTime = audioElRef.current.duration * ratio;
    } else if (m.mediaUrl) {
      audioElRef.current?.pause();
      const audio = new Audio(m.mediaUrl);
      audioElRef.current = audio;
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration)) audio.currentTime = audio.duration * ratio;
      };
      audio.ontimeupdate = () => {
        if (audio.duration && Number.isFinite(audio.duration)) {
          setVoiceProgress((prev) => ({ ...prev, [m.id]: Math.min(1, audio.currentTime / audio.duration) }));
        }
      };
      audio.onended = () => {
        setPlayingMsgId(null);
        setVoiceProgress((prev) => ({ ...prev, [m.id]: 0 }));
      };
      setPlayingMsgId(m.id);
      void audio.play().catch(() => setPlayingMsgId(null));
    }
  };

  const handleTranscribeVoice = async (m: ChatMessage) => {
    if (!m.mediaUrl || transcribingId === m.id) return;
    if (voiceTranscripts[m.id]) {
      setVoiceTranscripts((p) => {
        const next = { ...p };
        delete next[m.id];
        return next;
      });
      return;
    }
    setTranscribingId(m.id);
    try {
      let dataUrl = m.mediaUrl;
      if (!dataUrl.startsWith('data:')) {
        const blob = await fetch(dataUrl).then((r) => r.blob());
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }
      const res = await transcribeAndTranslateAudioWithGemini(dataUrl, lang);
      if (res) {
        setVoiceTranscripts((p) => ({ ...p, [m.id]: res }));
      } else {
        showToast(t.ai.micError);
      }
    } catch {
      showToast(t.ai.micError);
    } finally {
      setTranscribingId(null);
    }
  };

  const handleTranslate = async (m: ChatMessage) => {
    if (showTransIds[m.id]) {
      setShowTransIds((p) => ({ ...p, [m.id]: false }));
      return;
    }
    const cached = m.translations?.[lang];
    if (cached && cached.trim() !== m.text.trim()) {
      setShowTransIds((p) => ({ ...p, [m.id]: true }));
      return;
    }
    const res = await translateText(m.text, [lang], 'chat message');
    if (res[lang]) {
      saveMessageTranslation(m.id, lang, res[lang]!);
      setShowTransIds((p) => ({ ...p, [m.id]: true }));
    }
  };

  const isTenseDraft =
    text.trim().length > 6 &&
    /(always|never|tired of|fed up|shut up|why don'?t you|!{3,}|همیشه|هیچ‌?وقت|هیچوقت|خسته شدم|ولش کن|چرا هیچ)/i.test(
      text
    );

  const handleReframeDraft = async () => {
    if (!text.trim()) return;
    setReframing(true);
    try {
      const res = await reframeGently(text, lang);
      setReframeOpts(res.options);
    } finally {
      setReframing(false);
    }
  };

  const handleSuggestReplies = async () => {
    setSuggesting(true);
    try {
      const recent = space.messages.slice(-6).map((m) => ({
        from: m.senderUid === user.uid ? user.displayName : partner?.displayName || 'Partner',
        text: m.refTitle || m.text
      }));
      const res = await suggestChatReplies(
        recent,
        partner?.displayName || 'Partner',
        space.presence[user.uid]?.mood || 'inLove',
        lang
      );
      setSmartReplies(res.replies);
    } finally {
      setSuggesting(false);
    }
  };

  const handleEnhanceDraft = async (style: 'romantic' | 'poetic' | 'playful') => {
    if (!text.trim()) return;
    setEnhancing(true);
    try {
      const res = await enhanceRomanticText(text, style, lang);
      setText(res.rewritten);
    } finally {
      setEnhancing(false);
    }
  };

  const handleSendSticker = (key: StickerKey, label: string) => {
    sendChatMessage({
      type: 'pulse',
      refId: `sticker:${key}`,
      refTitle: label,
      text: label
    });
    emitSpark();
    setShowStickers(false);
  };

  const handleSendLocation = async () => {
    setShowAttach(false);
    const myPres = space.presence[user.uid];
    if (typeof myPres?.lat === 'number' && typeof myPres?.lng === 'number') {
      sendChatMessage({
        type: 'memory',
        text: myPres.locationLabel || space.config.weatherLocation.city,
        refTitle: myPres.locationLabel || space.config.weatherLocation.city,
        refSubtitle: `${myPres.lat.toFixed(5)},${myPres.lng.toFixed(5)}`,
        refId: 'loc'
      });
      showToast(t.location.locationSent);
      return;
    }
    const ok = await updateMyLiveLocation(true);
    if (ok) {
      showToast(t.location.locationSent);
    }
  };

  const openRichCard = (m: ChatMessage) => {
    if (m.type === 'memory' && m.refId === 'loc' && m.refSubtitle?.includes(',')) {
      const [la, lo] = m.refSubtitle.split(',').map(Number);
      if (Number.isFinite(la) && Number.isFinite(lo)) {
        focusMapAt(la, lo, m.refTitle || m.text);
        return;
      }
    }
    if (m.type === 'letter' || m.type === 'capsule') {
      if (m.refId) setSelectedLetterId(m.refId);
      setActiveTab('letters');
    } else if (m.type === 'memory') {
      setMomentsSubTab('gallery');
      setActiveTab('moments');
    } else if (m.type === 'coupon') {
      setTogetherSubTab('coupons');
      setActiveTab('together');
    } else if (m.type === 'song') {
      setTogetherSubTab('vinyl');
      setActiveTab('together');
    }
  };

  let lastDateKey = '';

  return (
    <main className="mx-auto flex h-[calc(100dvh-146px)] w-full max-w-4xl flex-col px-3 pt-2 sm:h-[calc(100dvh-160px)] sm:px-6 sm:pt-3 lg:h-[calc(100dvh-86px)] lg:pb-5">
      {/* Chat Header */}
      <div className="glass-panel relative z-30 mb-2.5 flex items-center justify-between gap-1.5 rounded-2xl px-3 py-2 sm:gap-2 sm:px-4 sm:py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <AvatarOrb
            name={partner?.displayName || 'Partner'}
            photoUrl={partner?.photoUrl}
            gradient={partner?.avatarGradient}
            size="sm"
            online={Boolean(partnerPresence?.online)}
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">
              {partner?.displayName || 'Partner'}
            </p>
            <p className="truncate text-[10px] text-muted sm:text-[11px]">
              <span dir="ltr">@{partner?.username}</span> ·{' '}
              {partnerPresence?.typing ? t.chat.typing : partnerPresence?.online ? t.chat.online : t.chat.offline}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            data-testid="open-private-call-btn"
            onClick={() => setActiveModal('privateCall')}
            aria-label="Private Call"
            title={lang === 'fa' ? 'تماس خصوصی صوتی/تصویری' : 'Private Audio/Video Call'}
            className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-violetfx"
          >
            <Phone className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleSendLocation()}
            disabled={locating}
            aria-label={t.location.sendLocation}
            title={t.location.sendLocation}
            className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-rosefx disabled:opacity-40"
          >
            <MapPin className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowSearch((s) => !s)}
            aria-label={t.chat.searchPlaceholder}
            className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={sendHeartbeatPulse}
            aria-label={t.home.sendPulse}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-rosefx/15 text-rosefx transition hover:bg-rosefx/25"
          >
            <Heart className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showSearch && (
        <div className="relative mb-2.5">
          <input
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder={t.chat.searchPlaceholder}
            className="glass-input w-full rounded-2xl pe-9 ps-4 py-2 text-xs"
          />
          {searchQ && (
            <button
              type="button"
              onClick={() => setSearchQ('')}
              aria-label="Clear search"
              className="absolute end-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Message Stream */}
      <div className="glass-panel relative z-10 flex-1 space-y-2.5 overflow-y-auto rounded-[28px] p-4">
        {!searchQ.trim() && (
          <RecentArchiveBar
            mode={chatMode}
            onChange={setChatMode}
            recentCount={recentMsgs.length}
            archivedCount={archivedMsgs.length}
            lang={lang}
            layoutId="chat-archive-pill"
          />
        )}
        {!searchQ.trim() && hasOlderMessages && space.messages.length >= 200 && (
          <div className="flex justify-center pb-1">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={async () => {
                setLoadingOlder(true);
                try {
                  const n = await loadOlderMessages();
                  if (n === 0) showToast(lang === 'fa' ? 'پیام قدیمی‌تری نیست' : 'No older messages');
                } finally {
                  setLoadingOlder(false);
                }
              }}
              className="surface-chip rounded-full px-3.5 py-1 text-[11px] font-semibold text-muted hover:text-ink disabled:opacity-50"
            >
              {loadingOlder
                ? '…'
                : lang === 'fa'
                ? 'بارگذاری پیام‌های قدیمی‌تر'
                : 'Load older messages'}
            </button>
          </div>
        )}
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <MotionSticker name="hug" size={76} />
            <p className="font-display text-lg font-semibold text-ink">{t.chat.today}</p>
          </div>
        )}

        {messages.map((m) => {
          const mine = m.senderUid === user.uid;
          const dateKey = formatDateKey(new Date(m.createdAt));
          const showDivider = dateKey !== lastDateKey;
          lastDateKey = dateKey;
          const enc = isEncryptedText(m.text);
          const decInfo = enc ? decryptedMap[m.id] : null;
          const plainMsgText = enc
            ? decInfo?.ok
              ? decInfo.text
              : lang === 'fa'
              ? '🔒 پیام رمزگذاری‌شده (عبارت رمز را در تنظیمات وارد کنید)'
              : '🔒 Encrypted message (enter passphrase in Settings)'
            : m.text;
          const displayText = showTransIds[m.id] && m.translations?.[lang] ? m.translations[lang]! : plainMsgText;
          const reactionValues = Object.values(m.reactions || {});

          return (
            <React.Fragment key={m.id}>
              {showDivider && (
                <div className="my-3 flex justify-center">
                  <span className="surface-chip rounded-full px-3 py-0.5 text-[10px] font-medium text-muted">
                    {formatGregorianDate(m.createdAt, lang, 'medium')}
                  </span>
                </div>
              )}

              {m.type === 'pulse' ? (
                m.refId?.startsWith('sticker:') &&
                STICKER_KEYS.includes(m.refId.slice(8) as StickerKey) ? (
                  <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'} py-1`}>
                    <motion.div
                      initial={{ scale: 0.65, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                      onDoubleClick={() => toggleMessageReaction(m.id, '❤️')}
                      className="flex flex-col items-center gap-1 rounded-3xl px-2 py-1"
                    >
                      <MotionSticker name={m.refId.slice(8) as StickerKey} size={84} />
                      <div className="surface-chip inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-medium text-muted">
                        <span className="text-ink">{m.refTitle || m.text}</span>
                        <span>· {formatGregorianTime(m.createdAt)}</span>
                      </div>
                    </motion.div>
                    {reactionValues.length > 0 && (
                      <div className={`mt-0.5 flex gap-1 ${mine ? 'justify-end' : 'justify-start'}`}>
                        {reactionValues.map((em, i) => (
                          <span key={i} className="surface-chip rounded-full px-1.5 py-0.5 text-xs shadow-sm">
                            {em}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex justify-center py-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rosefx/30 bg-rosefx/15 px-3.5 py-1 text-xs font-medium text-rosefx shadow-glow">
                      <MotionSticker name="inLove" size={22} />
                      <span>{m.text}</span>
                      <span className="text-[10px] opacity-75">{formatGregorianTime(m.createdAt)}</span>
                    </span>
                  </div>
                )
              ) : (
                <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                  <div className="group relative max-w-[85%] sm:max-w-[70%]">
                    {/* Bubble */}
                    <div
                      onDoubleClick={() => toggleMessageReaction(m.id, '❤️')}
                      className={`rounded-3xl px-4 py-2.5 text-sm shadow-card ${
                        mine
                          ? 'bg-gradient-to-br from-rosefx via-[#c45b9e] to-violetfx text-white rounded-ee-md'
                          : 'bubble-partner rounded-es-md backdrop-blur-xl'
                      }`}
                    >
                      {m.replyToText && (
                        <div className="mb-1.5 rounded-xl border-s-2 border-white/40 bg-black/15 px-2.5 py-1 text-[11px] opacity-85 line-clamp-1">
                          {m.replyToText}
                        </div>
                      )}

                      {m.type === 'photo' && m.mediaUrl && (
                        <img
                          src={m.mediaUrl}
                          alt="Shared photo"
                          onClick={() => setLightboxUrl(m.mediaUrl!)}
                          className="mb-1 max-h-64 cursor-pointer rounded-2xl object-cover"
                        />
                      )}

                      {m.type === 'voice' && (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <VoiceWaveformPlayer
                              id={m.id}
                              playing={playingMsgId === m.id}
                              progress={voiceProgress[m.id] || 0}
                              durationSec={m.audioDurationSec || 5}
                              mine={mine}
                              onTogglePlay={() => togglePlayVoice(m)}
                              onSeek={(r) => handleSeekVoice(m, r)}
                            />
                            <button
                              type="button"
                              onClick={() => void handleTranscribeVoice(m)}
                              disabled={transcribingId === m.id}
                              className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold transition hover:bg-white/25 disabled:opacity-50"
                            >
                              {transcribingId === m.id ? '…' : 'Aa'}
                            </button>
                          </div>
                          {voiceTranscripts[m.id] && (
                            <div className="space-y-1 rounded-xl bg-black/15 px-2.5 py-1.5 text-xs leading-relaxed">
                              <p>{voiceTranscripts[m.id].transcript}</p>
                              {voiceTranscripts[m.id].translated && (
                                <p className="border-t border-white/15 pt-1 text-[11px] italic opacity-90">
                                  {voiceTranscripts[m.id].translated}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {(m.type === 'letter' || m.type === 'capsule' || m.type === 'coupon' || m.type === 'memory' || m.type === 'song') && (
                        <button
                          type="button"
                          onClick={() => openRichCard(m)}
                          className="block w-full rounded-2xl border border-white/20 bg-black/15 p-3 text-start transition hover:bg-black/25"
                        >
                          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider opacity-85">
                            {m.type === 'letter' && <Mail className="h-3.5 w-3.5" />}
                            {m.type === 'capsule' && <Timer className="h-3.5 w-3.5" />}
                            {m.type === 'coupon' && <Gift className="h-3.5 w-3.5" />}
                            {m.type === 'memory' && <Camera className="h-3.5 w-3.5" />}
                            {m.type === 'song' && <Disc3 className="h-3.5 w-3.5" />}
                            <span>
                              {m.type === 'letter'
                                ? t.modals.kindLetter
                                : m.type === 'capsule'
                                ? t.modals.kindCapsule
                                : m.type === 'coupon'
                                ? t.modals.kindCoupon
                                : m.type === 'memory'
                                ? t.modals.kindMemory
                                : t.modals.kindSong}
                            </span>
                          </div>
                          {m.mediaUrl && m.type === 'memory' && (
                            <img src={m.mediaUrl} alt="" className="mt-2 h-28 w-full rounded-xl object-cover" />
                          )}
                          <p className="mt-1 font-display text-base font-semibold">{m.refTitle}</p>
                          {m.refSubtitle && <p className="text-[11px] opacity-80">{m.refSubtitle}</p>}
                          <span className="mt-2 inline-block text-[11px] underline underline-offset-4 opacity-90">
                            {t.chat.openItem}
                          </span>
                        </button>
                      )}

                      {m.type === 'text' && editingMsgId === m.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            value={editMsgDraft}
                            onChange={(e) => setEditMsgDraft(e.target.value)}
                            className="min-w-[140px] flex-1 rounded-xl bg-black/20 px-2.5 py-1 text-xs text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!editMsgDraft.trim()) return;
                              editChatMessage(m.id, editMsgDraft);
                              setEditingMsgId(null);
                            }}
                            className="rounded-full bg-white/20 p-1 hover:bg-white/30"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="rounded-full bg-white/10 p-1"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : m.type === 'text' ? (
                        <p className="whitespace-pre-wrap leading-relaxed break-words">
                          {enc && <Lock className="me-1 inline h-3 w-3 opacity-75" />}
                          {displayText}
                        </p>
                      ) : null}

                      <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] opacity-75">
                        <span>{formatGregorianTime(m.createdAt)}</span>
                        {mine &&
                          (partner && (m.readBy || []).includes(partner.uid) ? (
                            <CheckCheck className="h-3 w-3 text-sky-200" aria-label="Read" />
                          ) : (
                            <Check className="h-3 w-3" aria-label="Sent" />
                          ))}
                      </div>
                    </div>

                    {/* Reaction pills */}
                    {reactionValues.length > 0 && (
                      <div className={`mt-1 flex gap-1 ${mine ? 'justify-end' : 'justify-start'}`}>
                        {reactionValues.map((em, i) => (
                          <span key={i} className="surface-chip rounded-full px-1.5 py-0.5 text-xs shadow-sm">
                            {em}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Inline quick actions */}
                    <div
                      className={`mt-0.5 flex items-center gap-2 text-[10px] text-muted opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 ${
                        mine ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <button type="button" onClick={() => setReactingId(reactingId === m.id ? null : m.id)} className="hover:text-ink">
                        {t.chat.react}
                      </button>
                      <button type="button" onClick={() => setReplyTo(m)} className="inline-flex items-center gap-0.5 hover:text-ink">
                        <Reply className="h-2.5 w-2.5" />
                        {t.chat.reply}
                      </button>
                      {m.type === 'text' && !enc && (
                        <button type="button" onClick={() => void handleTranslate(m)} className="inline-flex items-center gap-0.5 hover:text-ink">
                          <Languages className="h-2.5 w-2.5" />
                          {showTransIds[m.id] ? t.chat.showOriginal : t.chat.translate}
                        </button>
                      )}
                      {mine && m.type === 'text' && (!enc || decInfo?.ok) && (
                        <button
                          type="button"
                          aria-label="Edit"
                          onClick={() => {
                            setEditingMsgId(m.id);
                            setEditMsgDraft(plainMsgText);
                          }}
                          className="inline-flex items-center gap-0.5 hover:text-ink"
                        >
                          <Pencil className="h-2.5 w-2.5" />
                        </button>
                      )}
                      {mine && (
                        <button
                          type="button"
                          aria-label="Delete"
                          onClick={() => deleteChatMessage(m.id)}
                          className="inline-flex items-center gap-0.5 hover:text-rosefx"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>

                    {reactingId === m.id && (
                      <div className="mt-1 inline-flex gap-1 rounded-full glass-strong p-1">
                        {QUICK_REACTIONS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              toggleMessageReaction(m.id, em);
                              setReactingId(null);
                            }}
                            className="rounded-full px-1.5 py-0.5 text-sm transition hover:scale-125"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </React.Fragment>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Inline AI Smart Replies */}
      {smartReplies.length > 0 && (
        <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {smartReplies.map((r, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setText(r);
                setSmartReplies([]);
              }}
              className="surface-chip shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium text-ink"
            >
              ✦ {r}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSmartReplies([])}
            aria-label={t.common.close}
            className="surface-chip flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Inline AI Draft Style Bar */}
      {text.trim().length > 4 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleReframeDraft()}
            disabled={reframing}
            className="surface-chip rounded-full px-2.5 py-1 text-[10px] font-semibold text-violetfx disabled:opacity-40"
          >
            {reframing ? '…' : `✦ ${t.chat.reframe}`}
          </button>
          {(['romantic', 'poetic', 'playful'] as const).map((style) => (
            <button
              key={style}
              type="button"
              onClick={() => void handleEnhanceDraft(style)}
              disabled={enhancing}
              className="surface-chip rounded-full px-2.5 py-1 text-[10px] font-medium text-rosefx disabled:opacity-40"
            >
              {enhancing
                ? '…'
                : style === 'romantic'
                ? t.chat.styleRomantic
                : style === 'poetic'
                ? t.chat.stylePoetic
                : t.chat.stylePlayful}
            </button>
          ))}
        </div>
      )}

      {/* Inline AI Gentle Reframer options */}
      {reframeOpts.length > 0 && (
        <div className="mt-2 glass-strong space-y-1.5 rounded-2xl p-3">
          <div className="flex items-center justify-between text-[11px] text-rosefx">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Sparkles className="h-3 w-3" /> {t.modals.reframerTitle}
            </span>
            <button type="button" onClick={() => setReframeOpts([])} className="text-muted">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {reframeOpts.map((opt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setText(opt);
                setReframeOpts([]);
              }}
              className="surface-chip block w-full rounded-xl px-3 py-2 text-start text-xs text-ink"
            >
              {opt}
            </button>
          ))}
        </div>
      )}

      {/* Animated Sticker Tray */}
      <AnimatePresence>
        {showStickers && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.2, ease: SPATIAL_EASE }}
            className="mt-2 grid grid-cols-4 gap-2 glass-strong rounded-2xl p-3 sm:grid-cols-6"
          >
            {CHAT_STICKERS.map((st) => (
              <motion.button
                key={st.key}
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => handleSendSticker(st.key, st.labels[lang])}
                className="surface-chip flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[10px] font-medium text-ink"
              >
                <MotionSticker name={st.key} size={38} />
                <span className="truncate max-w-full px-1">{st.labels[lang]}</span>
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rich Attachment Tray */}
      <AnimatePresence>
        {showAttach && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="mt-2 grid grid-cols-3 gap-2 glass-strong rounded-2xl p-3 sm:grid-cols-6"
          >
            <label className="surface-chip flex cursor-pointer flex-col items-center gap-1 rounded-xl p-2.5 text-[11px] font-medium text-ink">
              <ImageIcon className="h-4 w-4 text-rosefx" />
              <span>{t.chat.attachPhoto}</span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => void handlePhotoPick(e)} />
            </label>
            <button
              type="button"
              onClick={() => void handleSendLocation()}
              className="surface-chip flex flex-col items-center gap-1 rounded-xl p-2.5 text-[11px] font-medium text-ink"
            >
              <MapPin className="h-4 w-4 text-mintfx" />
              <span className="truncate max-w-full">{t.location.sendLocation}</span>
            </button>
            {[
              { kind: 'letter' as const, label: t.chat.attachLetter, icon: Mail },
              { kind: 'capsule' as const, label: t.chat.attachCapsule, icon: Timer },
              { kind: 'coupon' as const, label: t.chat.attachCoupon, icon: Gift },
              { kind: 'memory' as const, label: t.chat.attachMemory, icon: Camera },
              { kind: 'song' as const, label: t.chat.attachSong, icon: Disc3 }
            ].map(({ kind, label, icon: Icon }) => (
              <button
                key={kind}
                type="button"
                onClick={() => {
                  setShowAttach(false);
                  openComposer(kind);
                }}
                className="surface-chip flex flex-col items-center gap-1 rounded-xl p-2.5 text-[11px] font-medium text-ink"
              >
                <Icon className="h-4 w-4 text-violetfx" />
                <span className="truncate max-w-full">{label}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reply Bar */}
      {replyTo && (
        <div className="surface-inset mt-2 flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-xs text-muted">
          <span className="truncate">
            {t.chat.reply}: {replyTo.refTitle || replyTo.text}
          </span>
          <button type="button" onClick={() => setReplyTo(null)} aria-label={t.chat.cancelReply} className="text-muted hover:text-ink">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Composer Bar */}
      <form onSubmit={handleSendText} className="mt-2.5 flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => {
            setShowAttach((s) => !s);
            setShowStickers(false);
          }}
          aria-label={t.chat.attach}
          className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border transition ${
            showAttach
              ? 'border-rosefx bg-rosefx/20 text-rosefx'
              : 'glass-panel text-muted hover:text-ink'
          }`}
        >
          <Plus className={`h-5 w-5 transition-transform ${showAttach ? 'rotate-45' : ''}`} />
        </button>

        <button
          type="button"
          data-testid="chat-sticker-btn"
          onClick={() => {
            setShowStickers((s) => !s);
            setShowAttach(false);
          }}
          aria-label="Stickers"
          className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border transition ${
            showStickers
              ? 'border-rosefx bg-rosefx/20 text-rosefx'
              : 'glass-panel text-muted hover:text-rosefx'
          }`}
        >
          <Smile className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => void handleSuggestReplies()}
          disabled={suggesting}
          aria-label={t.chat.smartReplies}
          title={t.chat.smartReplies}
          className="glass-panel flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full text-rosefx transition hover:border-rosefx/50 disabled:opacity-50"
        >
          <Sparkles className={`h-4 w-4 ${suggesting ? 'animate-pulse' : ''}`} />
        </button>

        <div className="relative flex-1">
          <input
            value={text}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={fmt(t.chat.inputPlaceholder, { name: partner?.displayName || 'Partner' })}
            className="glass-input w-full rounded-full pe-10 ps-4 py-3 text-sm"
          />
          {text.trim().length > 6 && (
            <button
              type="button"
              onClick={() => void handleReframeDraft()}
              disabled={reframing}
              title={isTenseDraft ? t.halo.toneGuardHint : t.chat.reframe}
              className={`absolute end-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 transition ${
                isTenseDraft
                  ? 'bg-rosefx/20 text-rosefx ring-2 ring-rosefx/50'
                  : 'text-violetfx hover:bg-violetfx/15'
              }`}
            >
              <Sparkles className={`h-4 w-4 ${reframing || isTenseDraft ? 'animate-pulse' : ''}`} />
            </button>
          )}
        </div>

        {text.trim() ? (
          <button
            type="submit"
            aria-label={t.chat.send}
            className="btn-aurora flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
          >
            <Send className="h-4 w-4 rtl:scale-x-[-1]" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void toggleRecord()}
            aria-label={recording ? t.chat.stopVoice : t.chat.voice}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition ${
              recording
                ? 'bg-rosefx text-white shadow-glow animate-pulse'
                : 'glass-panel text-muted hover:text-ink'
            }`}
          >
            {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        )}
      </form>

      {/* Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label={t.common.close}
            className="absolute end-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img src={lightboxUrl} alt="Full view" className="max-h-[88dvh] max-w-full rounded-2xl object-contain" />
        </div>
      )}
    </main>
  );
};

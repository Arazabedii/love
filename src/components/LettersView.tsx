import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CalendarClock,
  CloudRain,
  Heart,
  Languages,
  Lock,
  Mail,
  MapPin,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  Sparkles,
  Sun,
  Trash2,
  X
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { generateLetterReplyIdea, translateText } from '../services/gemini';
import { playSoftChime } from '../services/audio';
import { decryptIfEncrypted, isEncryptedText } from '../services/e2ee';
import { haversineKm } from '../services/location';
import { formatGregorianDate } from '../utils/dates';
import type { Envelope } from '../types';
import { SPATIAL_EASE, TiltGlassCard } from './GlassUI';
import { emitSpark } from './MotionPrimitives';
import { MotionSticker } from './MotionStickers';
import { groupByGregorianDate, partitionByRecent7Days, RecentArchiveBar } from './RecentArchiveBar';

export const LettersView: React.FC = () => {
  const {
    lang,
    t,
    fmt,
    user,
    partner,
    space,
    weather,
    demoRainPreview,
    setDemoRainPreview,
    updateMyLiveLocation,
    markEnvelopeRead,
    editEnvelope,
    deleteEnvelope,
    selectedLetterId,
    setSelectedLetterId,
    openComposer,
    saveItemTranslations,
    sendChatMessage,
    setActiveTab,
    e2eeVersion,
    showToast
  } = useLove();

  const [scope, setScope] = useState<'received' | 'sent'>('received');
  const [listMode, setListMode] = useState<'recent' | 'archive'>('recent');
  const [editingLetterId, setEditingLetterId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editUnlockDate, setEditUnlockDate] = useState('');
  const [sealedOpenIds, setSealedOpenIds] = useState<Record<string, boolean>>({});
  const [decryptedBodies, setDecryptedBodies] = useState<Record<string, string>>({});
  const [showTrans, setShowTrans] = useState<Record<string, boolean>>({});
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [replyIdea, setReplyIdea] = useState<string | null>(null);
  const [replyBusy, setReplyBusy] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const spaceId = space?.config.spaceId;
    if (!spaceId || !space?.envelopes) return;
    const encrypted = space.envelopes.filter((e) => isEncryptedText(e.body));
    if (encrypted.length === 0) return;
    let alive = true;
    void Promise.all(
      encrypted.map(async (e) => [e.id, await decryptIfEncrypted(spaceId, e.body)] as const)
    ).then((pairs) => {
      if (!alive) return;
      const next: Record<string, string> = {};
      for (const [id, text] of pairs) next[id] = text;
      setDecryptedBodies(next);
    });
    return () => {
      alive = false;
    };
  }, [space?.config.spaceId, space?.envelopes, e2eeVersion]);

  if (!user || !space) return null;

  const isRaining = Boolean(weather?.isRainy || demoRainPreview);

  const list = useMemo(
    () =>
      space.envelopes.filter((e) =>
        scope === 'received' ? e.recipientUid === user.uid : e.authorUid === user.uid
      ),
    [space.envelopes, scope, user.uid]
  );

  const selected =
    list.find((e) => e.id === selectedLetterId) ||
    space.envelopes.find((e) => e.id === selectedLetterId) ||
    null;

  const myPresence = space.presence[user.uid];

  const lockInfo = (env: Envelope) => {
    if (env.authorUid === user.uid) return { locked: false, label: '', isPlace: false };
    if (env.unlockMood) {
      if (myPresence?.mood === env.unlockMood) {
        return {
          locked: false,
          label: t.halo.moodUnlocked.replace('{mood}', t.moods[env.unlockMood]),
          isPlace: false
        };
      }
      return {
        locked: true,
        label: t.halo.lockedMood.replace('{mood}', t.moods[env.unlockMood]),
        isPlace: false
      };
    }
    if (env.unlockPlace) {
      const radius = env.unlockPlace.radiusKm || 5;
      if (typeof myPresence?.lat === 'number' && typeof myPresence?.lng === 'number') {
        const km = haversineKm(
          { lat: myPresence.lat, lng: myPresence.lng },
          { lat: env.unlockPlace.lat, lng: env.unlockPlace.lng }
        );
        if (km <= radius) {
          return {
            locked: false,
            label: t.halo.placeUnlocked.replace('{place}', env.unlockPlace.label),
            isPlace: true
          };
        }
      }
      return {
        locked: true,
        label: t.halo.lockedPlace.replace('{place}', env.unlockPlace.label),
        isPlace: true
      };
    }
    if (env.unlockOnRain) {
      if (isRaining) {
        return {
          locked: false,
          label: fmt(t.letters.rainReady, { city: space.config.weatherLocation.city }),
          isPlace: false
        };
      }
      return { locked: true, label: t.letters.lockedRain, isPlace: false };
    }
    if (env.unlockDate) {
      const days = Math.ceil((new Date(env.unlockDate).getTime() - Date.now()) / 86_400_000);
      if (days > 0) {
        return {
          locked: true,
          label: fmt(t.letters.lockedDate, {
            date: formatGregorianDate(env.unlockDate, lang, 'medium'),
            days
          }),
          isPlace: false
        };
      }
    }
    return { locked: false, label: '', isPlace: false };
  };

  const handleOpen = (env: Envelope) => {
    if (lockInfo(env).locked) return;
    setSelectedLetterId(env.id);
  };

  const handleTranslate = async (env: Envelope) => {
    if (showTrans[env.id]) {
      setShowTrans((p) => ({ ...p, [env.id]: false }));
      return;
    }
    if (env.translations?.[lang]?.body) {
      setShowTrans((p) => ({ ...p, [env.id]: true }));
      return;
    }
    const [tTitle, tBody] = await Promise.all([
      translateText(env.title, [lang], 'letter title'),
      translateText(env.body, [lang], 'letter body')
    ]);
    saveItemTranslations('envelopes', env.id, {
      [lang]: { title: tTitle[lang] || env.title, body: tBody[lang] || env.body }
    });
    setShowTrans((p) => ({ ...p, [env.id]: true }));
  };

  const handleAiReply = async (env: Envelope) => {
    setReplyBusy(true);
    try {
      const senderName = env.authorUid === user.uid ? user.displayName : partner?.displayName || 'Partner';
      const res = await generateLetterReplyIdea(env.title, env.body, senderName, lang);
      setReplyIdea(res.reply);
    } finally {
      setReplyBusy(false);
    }
  };

  const toggleVoice = (env: Envelope) => {
    if (playingId === env.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    if (!env.audioUrl) return;
    audioRef.current?.pause();
    const a = new Audio(env.audioUrl);
    audioRef.current = a;
    a.onended = () => setPlayingId(null);
    setPlayingId(env.id);
    void a.play().catch(() => setPlayingId(null));
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-3.5 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <MotionSticker name="letter" size={34} />
            <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">{t.letters.title}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="glass-panel inline-flex rounded-full p-1 text-xs font-semibold">
            {(['received', 'sent'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setScope(s);
                  setSelectedLetterId(null);
                }}
                className={`rounded-full px-4 py-1.5 transition ${
                  scope === s ? 'bg-gradient-to-r from-rosefx to-violetfx text-white' : 'text-muted'
                }`}
              >
                {t.letters[s]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setDemoRainPreview(!demoRainPreview)}
            className="glass-panel inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs text-ink"
          >
            {demoRainPreview ? <Sun className="h-3.5 w-3.5 text-peachfx" /> : <CloudRain className="h-3.5 w-3.5 text-violetfx" />}
            <span>{demoRainPreview ? t.letters.liveSky : t.letters.previewRain}</span>
          </button>

          <button
            type="button"
            onClick={() => openComposer('letter')}
            className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.letters.newBtn}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`space-y-3 lg:col-span-5 ${selected ? 'hidden lg:block' : 'block'}`}>
          {list.length === 0 ? (
            <div className="glass-panel flex flex-col items-center gap-2 rounded-3xl p-8 text-center text-sm text-muted">
              <MotionSticker name="letter" size={56} />
            </div>
          ) : (() => {
            const { recent, archived } = partitionByRecent7Days(list, (e) => e.createdAt);
            const archivedGroups = groupByGregorianDate(archived, (e) => e.createdAt, lang);
            const renderItem = (env: Envelope) => {
              const lock = lockInfo(env);
              return (
                <TiltGlassCard
                  key={env.id}
                  intensity={3.5}
                  onClick={() => handleOpen(env)}
                  className={`glass-panel cursor-pointer rounded-3xl p-5 transition ${
                    selectedLetterId === env.id ? 'border-rosefx/55 shadow-glow' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rosefx/25 to-violetfx/25 text-rosefx">
                        {lock.locked ? (
                          <Lock className="h-5 w-5" />
                        ) : env.unlockMood ? (
                          <Heart className="h-5 w-5" />
                        ) : env.unlockPlace ? (
                          <MapPin className="h-5 w-5" />
                        ) : env.unlockOnRain ? (
                          <CloudRain className="h-5 w-5" />
                        ) : env.type === 'capsule' ? (
                          <CalendarClock className="h-5 w-5" />
                        ) : (
                          <Mail className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-lg font-semibold text-ink">
                          {env.title}
                        </h3>
                        <p className="truncate text-xs text-muted">
                          {lock.label || env.subtitle || formatGregorianDate(env.createdAt, lang, 'medium')}
                        </p>
                        {lock.locked && lock.isPlace && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void updateMyLiveLocation(true);
                            }}
                            className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-rosefx hover:underline"
                          >
                            <MapPin className="h-3 w-3" />
                            <span>{t.halo.checkPlace}</span>
                          </button>
                        )}
                      </div>
                    </div>
                    {scope === 'received' && !env.readAt && !lock.locked && (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-rosefx shadow-glow" />
                    )}
                  </div>
                </TiltGlassCard>
              );
            };
            return (
              <>
                <RecentArchiveBar
                  mode={listMode}
                  onChange={setListMode}
                  recentCount={recent.length}
                  archivedCount={archived.length}
                  lang={lang}
                  layoutId="letters-archive-pill"
                />
                {listMode === 'recent' ? (
                  recent.map(renderItem)
                ) : (
                  <div className="space-y-4">
                    {archivedGroups.map((g) => (
                      <div key={g.dateKey} className="space-y-2.5">
                        <p className="text-[11px] font-semibold text-muted">{g.label}</p>
                        {g.items.map(renderItem)}
                      </div>
                    ))}
                  </div>
                )}
              </>
            );
          })()}
        </div>

        <div className={`lg:col-span-7 ${selected ? 'block' : 'hidden lg:block'}`}>
          <AnimatePresence mode="wait">
            {selected ? (
              <motion.article
                key={selected.id}
                initial={{ opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.4, ease: SPATIAL_EASE }}
                className="glass-strong rounded-[32px] p-6 sm:p-8"
              >
                <div className="mb-5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedLetterId(null)}
                    className="surface-chip inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs text-ink lg:hidden"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:scale-x-[-1]" />
                    <span>{t.letters.back}</span>
                  </button>
                  <div className="ms-auto flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAiReply(selected)}
                      disabled={replyBusy}
                      className="inline-flex items-center gap-1 rounded-full border border-rosefx/35 bg-rosefx/15 px-3 py-1.5 text-xs font-semibold text-rosefx disabled:opacity-40"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{replyBusy ? '…' : t.letters.aiReply}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTranslate(selected)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-violetfx/35 bg-violetfx/15 px-3.5 py-1.5 text-xs font-medium text-ink"
                    >
                      <Languages className="h-3.5 w-3.5" />
                      <span>{showTrans[selected.id] ? t.letters.showOriginal : t.letters.translate}</span>
                    </button>
                    {selected.authorUid === user.uid && !selected.readAt && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingLetterId(selected.id);
                          setEditTitle(selected.title);
                          setEditBody(selected.body);
                          setEditUnlockDate(selected.unlockDate || '');
                        }}
                        aria-label="Edit"
                        className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {selected.authorUid === user.uid && (
                      <button
                        type="button"
                        onClick={() => deleteEnvelope(selected.id)}
                        aria-label={t.common.delete}
                        className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-rosefx"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {editingLetterId === selected.id ? (
                  <div className="space-y-3">
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="glass-input w-full rounded-xl px-3.5 py-2 font-display text-lg"
                    />
                    <textarea
                      rows={5}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                    {selected.type === 'capsule' && (
                      <input
                        type="date"
                        value={editUnlockDate}
                        onChange={(e) => setEditUnlockDate(e.target.value)}
                        dir="ltr"
                        className="glass-input rounded-xl px-3 py-2 text-xs"
                      />
                    )}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingLetterId(null)}
                        className="surface-chip inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs text-muted"
                      >
                        <X className="h-3.5 w-3.5" /> {t.common.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!editTitle.trim()) return;
                          editEnvelope(selected.id, {
                            title: editTitle.trim(),
                            body: editBody.trim(),
                            unlockDate: selected.type === 'capsule' ? editUnlockDate || undefined : undefined
                          });
                          setEditingLetterId(null);
                        }}
                        className="btn-aurora rounded-full px-4 py-1.5 text-xs font-semibold"
                      >
                        {t.common.save}
                      </button>
                    </div>
                  </div>
                ) : selected.recipientUid === user.uid && !selected.readAt && !sealedOpenIds[selected.id] ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="my-4 flex flex-col items-center justify-center rounded-3xl border border-rosefx/25 bg-[radial-gradient(circle_at_50%_30%,rgb(var(--c-rose)/0.14),transparent_70%)] px-6 py-12 text-center"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-rosefx">
                      {lang === 'fa' ? 'مهر مومی دست‌ساز' : 'Sealed for You'}
                    </p>
                    <h2 className="mt-2 font-display text-2xl font-semibold text-ink sm:text-3xl">
                      {selected.title}
                    </h2>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.09, rotate: 4 }}
                      whileTap={{ scale: 0.92 }}
                      onClick={(e) => {
                        emitSpark(e.clientX, e.clientY);
                        playSoftChime();
                        setSealedOpenIds((prev) => ({ ...prev, [selected.id]: true }));
                        markEnvelopeRead(selected.id);
                      }}
                      className="mt-7 flex h-24 w-24 items-center justify-center rounded-full border-2 border-amber-200/45 bg-gradient-to-br from-rosefx via-[#9d174d] to-[#581c87] text-amber-100 shadow-[0_12px_36px_rgb(var(--c-rose)/0.45)] ring-4 ring-rosefx/15"
                    >
                      <Heart className="h-9 w-9 fill-amber-100/90" />
                    </motion.button>
                    <p className="mt-4 text-xs text-muted">
                      {lang === 'fa' ? 'برای شکستن مهر مومی و خواندن نامه لمس کن' : 'Tap the wax seal to break & unfold'}
                    </p>
                  </motion.div>
                ) : (
                  <>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-rosefx">
                      {formatGregorianDate(selected.createdAt, lang, 'full')}
                    </p>
                    <h2 className="mt-2 font-display text-3xl font-semibold text-ink">
                      {(showTrans[selected.id] && selected.translations?.[lang]?.title) || selected.title}
                    </h2>
                    <div className="my-5 h-px bg-gradient-to-r from-rosefx/40 via-violetfx/30 to-transparent" />
                    <p className="whitespace-pre-line text-sm sm:text-base leading-relaxed text-ink/90">
                      {(showTrans[selected.id] && selected.translations?.[lang]?.body) ||
                        (isEncryptedText(selected.body)
                          ? decryptedBodies[selected.id] || '🔒 Encrypted letter'
                          : selected.body)}
                    </p>
                  </>
                )}

                {selected.audioUrl && (
                  <button
                    type="button"
                    onClick={() => toggleVoice(selected)}
                    className="mt-6 inline-flex items-center gap-3 rounded-2xl border border-rosefx/30 bg-rosefx/15 px-4 py-3 text-xs font-semibold text-ink"
                  >
                    {playingId === selected.id ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    <span>{t.letters.voiceNote} · 0:{String(selected.audioDurationSec || 5).padStart(2, '0')}</span>
                  </button>
                )}

                {replyIdea && (
                  <div className="mt-5 rounded-2xl border border-rosefx/30 bg-rosefx/10 p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-rosefx">✦ {t.letters.aiReply}</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink">“{replyIdea}”</p>
                    <button
                      type="button"
                      onClick={() => {
                        sendChatMessage({ type: 'text', text: replyIdea });
                        showToast(t.modals.saved);
                        setReplyIdea(null);
                        setActiveTab('chat');
                      }}
                      className="btn-aurora mt-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold"
                    >
                      <Send className="h-3 w-3 rtl:scale-x-[-1]" />
                      {t.letters.sendToChat}
                    </button>
                  </div>
                )}

                <p className="mt-8 border-t theme-divider pt-4 text-xs text-muted">
                  {fmt(t.letters.from, {
                    name: selected.authorUid === user.uid ? user.displayName : partner?.displayName || 'Partner'
                  })}
                </p>
              </motion.article>
            ) : (
              <div className="glass-panel flex min-h-[340px] flex-col items-center justify-center gap-3 rounded-[32px] p-8 text-center">
                <MotionSticker name="letter" size={72} />
                <p className="max-w-xs font-display text-lg text-muted">{t.letters.selectPrompt}</p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </main>
  );
};

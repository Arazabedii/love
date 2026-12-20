import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Camera,
  Check,
  Flame,
  Heart,
  Lock,
  MapPin,
  Pencil,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { generateAiDailyQuestion } from '../services/gemini';
import { formatDistance, haversineKm } from '../services/location';
import { formatGregorianDate, formatGregorianTime } from '../utils/dates';
import { compressImageToDataUrl } from '../utils/media';
import type { MoodKey } from '../types';
import { SpatialScene3D } from './SpatialScene3D';
import { LiveBridgeCard } from './LiveBridgeCard';
import { SPATIAL_EASE } from './GlassUI';
import { BlurFade, BorderBeam, MagneticButton, NumberTicker, SpotlightCard } from './MotionPrimitives';
import { MotionSticker } from './MotionStickers';
import { partitionByRecent7Days, RecentArchiveBar } from './RecentArchiveBar';

const MOOD_LIST: MoodKey[] = ['inLove', 'missingYou', 'cozy', 'playful', 'hug', 'calm'];

export const HomeView: React.FC = () => {
  const {
    lang,
    t,
    fmt,
    theme,
    sceneModel,
    weather,
    locating,
    updateMyLiveLocation,
    user,
    partner,
    space,
    daysTogether,
    pulseTick,
    sendHeartbeatPulse,
    updateMood,
    submitDailyAnswer,
    addDailyQuestion,
    deleteDailyQuestion,
    dropInstantPhoto,
    setActiveTab,
    setMomentsSubTab,
    setActiveModal,
    showToast
  } = useLove();

  const [draft, setDraft] = useState('');
  const [editingMyAns, setEditingMyAns] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [pastMode, setPastMode] = useState<'recent' | 'archive'>('recent');
  const [qAiBusy, setQAiBusy] = useState(false);
  const [dropBusy, setDropBusy] = useState(false);
  const [dropPreview, setDropPreview] = useState(false);
  const dropInputRef = useRef<HTMLInputElement | null>(null);

  if (!user || !space) return null;

  const myPresence = space.presence[user.uid];
  const partnerPresence = partner ? space.presence[partner.uid] : undefined;
  const activeMood: MoodKey = myPresence?.mood || 'inLove';
  const myEnergy = myPresence?.energy ?? 80;
  const bothHaveGps =
    typeof myPresence?.lat === 'number' &&
    typeof myPresence?.lng === 'number' &&
    partnerPresence?.shareLocation &&
    typeof partnerPresence.lat === 'number' &&
    typeof partnerPresence.lng === 'number';
  const distanceLabel = bothHaveGps
    ? formatDistance(
        haversineKm(
          { lat: myPresence!.lat!, lng: myPresence!.lng! },
          { lat: partnerPresence!.lat!, lng: partnerPresence!.lng! }
        ),
        lang
      )
    : null;

  const milestone = useMemo(() => {
    const targets = [30, 100, 200, 365, 500, 730, 900, 1000, 1500, 2000];
    const next = targets.find((n) => n > daysTogether) || Math.ceil((daysTogether + 1) / 365) * 365;
    return { target: next, daysLeft: next - daysTogether };
  }, [daysTogether]);

  const todayQ = space.dailyQuestions[0];
  const myAns = todayQ?.answers[user.uid];
  const partnerAns = partner ? todayQ?.answers[partner.uid] : undefined;
  const bothAnswered = Boolean(myAns && partnerAns);
  const recentMsgs = space.messages.slice(-3);
  const growthCount =
    space.memories.length +
    space.envelopes.length +
    space.dailyQuestions.filter((q) => Object.keys(q.answers).length > 0).length;
  const latestDrop = space.config.latestDrop || null;

  const handleInstantDropFile = async (file: File) => {
    setDropBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.8);
      await dropInstantPhoto(dataUrl, t.halo.instantDrop);
    } catch {
      showToast('Could not process photo');
    } finally {
      setDropBusy(false);
    }
  };

  const handleSubmitQ = (e: React.FormEvent) => {
    e.preventDefault();
    if (!todayQ || !draft.trim()) return;
    submitDailyAnswer(todayQ.id, draft.trim());
    setDraft('');
  };

  const handleAiQuestion = async () => {
    setQAiBusy(true);
    try {
      const res = await generateAiDailyQuestion(
        activeMood,
        space.dailyQuestions.map((q) => q.prompt.en),
        lang
      );
      addDailyQuestion(res.prompt);
      setShowPast(false);
    } finally {
      setQAiBusy(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-3.5 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12">
      {/* Main Spatial 3D Liquid-Glass Hero */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: SPATIAL_EASE }}
        className="border-beam-wrap mb-6 rounded-[32px]"
      >
        <BorderBeam />
        <SpotlightCard className="glass-strong grid grid-cols-1 items-center gap-3.5 rounded-[32px] p-4 sm:p-6 lg:grid-cols-12">
          <div className="order-2 min-w-0 lg:order-1 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="surface-chip inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold text-ink">
                <NumberTicker value={daysTogether} className="text-aurora font-display text-sm font-bold" />
                <span>
                  {daysTogether === 1
                    ? t.home.dayTogetherOne.replace(/^1\s*/, '')
                    : fmt(t.home.daysTogether, { days: '' }).trim()}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-rosefx/30 bg-rosefx/15 px-3 py-1 text-[11px] font-medium text-rosefx">
                <Sparkles className="h-3 w-3" />
                {fmt(t.home.nextMilestone, { days: milestone.daysLeft, target: milestone.target })}
              </span>
              <span className="surface-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-ink">
                <span className="text-peachfx">✦</span>
                <span>{fmt(t.halo.growthStars, { count: growthCount })}</span>
              </span>
              <span className="text-[11px] text-muted">
                {formatGregorianDate(new Date(), lang, 'medium')}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (myPresence?.lat !== undefined) {
                    setMomentsSubTab('atlas');
                    setActiveTab('moments');
                  } else {
                    void updateMyLiveLocation(true);
                  }
                }}
                disabled={locating}
                className="surface-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-ink hover:border-rosefx/45"
              >
                <MapPin className={`h-3 w-3 text-rosefx ${locating ? 'animate-pulse' : ''}`} />
                <span>
                  {locating
                    ? t.location.locating
                    : distanceLabel
                    ? `${weather ? `${weather.temperatureC}° · ` : ''}${distanceLabel}`
                    : weather
                    ? `${weather.temperatureC}° · ${myPresence?.locationLabel || weather.city}`
                    : myPresence?.locationLabel || t.location.locateMe}
                </span>
              </button>
            </div>

            <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
              {user.displayName} <span className="text-aurora">&amp;</span> {partner?.displayName || 'Love'}
            </h1>

            {partner && partnerPresence && (
              <div className="mt-2.5 flex items-center gap-2 text-sm text-muted">
                <MotionSticker name={partnerPresence.mood} size={26} />
                <span>
                  {fmt(t.home.partnerMood, {
                    name: partner.displayName,
                    mood: t.moods[partnerPresence.mood]
                  })}{' '}
                  · {partnerPresence.energy}%
                </span>
              </div>
            )}

            {/* Primary 3D Action Buttons */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <MagneticButton strength={5}>
                <button
                  type="button"
                  onClick={sendHeartbeatPulse}
                  className="btn-aurora inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold sm:text-sm"
                >
                  <Heart className="h-4 w-4" />
                  <span>{t.home.sendPulse}</span>
                </button>
              </MagneticButton>
              <MagneticButton strength={4}>
                <button
                  type="button"
                  data-testid="open-sky-lanterns-btn"
                  onClick={() => setActiveModal('skyLanterns')}
                  className="icon-glass inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-ink transition hover:border-peachfx/55 sm:text-sm"
                >
                  <Flame className="h-4 w-4 text-peachfx" />
                  <span>{t.home.holdHands}</span>
                </button>
              </MagneticButton>
              <input
                ref={dropInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleInstantDropFile(f);
                  e.target.value = '';
                }}
              />
              <MagneticButton strength={4}>
                <button
                  type="button"
                  data-testid="instant-drop-btn"
                  disabled={dropBusy}
                  onClick={() => dropInputRef.current?.click()}
                  className="icon-glass inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-ink transition hover:border-rosefx/45 disabled:opacity-50 sm:text-sm"
                >
                  <Camera className="h-4 w-4 text-peachfx" />
                  <span>{dropBusy ? '…' : t.halo.instantDrop}</span>
                </button>
              </MagneticButton>
              {latestDrop && (
                <motion.button
                  layoutId="halo-instant-drop"
                  type="button"
                  onClick={() => setDropPreview(true)}
                  className="group relative h-10 w-10 overflow-hidden rounded-2xl border-2 border-rosefx/50 shadow-glow transition hover:scale-105"
                  title={latestDrop.caption || t.halo.instantDrop}
                >
                  <img
                    src={latestDrop.imageUrl}
                    alt={latestDrop.caption || ''}
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </motion.button>
              )}
            </div>
          </div>

          {/* Live Three.js WebGL2 Growing Halo Sculpture */}
          <div className="order-1 lg:order-2 lg:col-span-5">
            <SpatialScene3D
              mood={activeMood}
              theme={theme}
              model={sceneModel}
              growthCount={growthCount}
              showSwitcher={false}
              pulseTick={pulseTick}
              height={235}
            />
          </div>
        </SpotlightCard>
      </motion.section>

      {dropPreview && latestDrop && (
        <div
          onClick={() => setDropPreview(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <motion.div
            layoutId="halo-instant-drop"
            onClick={(e) => e.stopPropagation()}
            className="glass-strong max-w-sm overflow-hidden rounded-[28px] p-3 text-center"
          >
            <img
              src={latestDrop.imageUrl}
              alt={latestDrop.caption || ''}
              className="max-h-[65dvh] w-full rounded-2xl object-cover"
            />
            {latestDrop.caption && (
              <p className="mt-2.5 text-sm font-medium text-ink">{latestDrop.caption}</p>
            )}
            <p className="mt-0.5 text-[11px] text-muted">
              {formatGregorianDate(latestDrop.createdAt, lang, 'medium')} · {formatGregorianTime(latestDrop.createdAt)}
            </p>
          </motion.div>
        </div>
      )}

      {/* Live 3D Bridge Card (dual cities, ticking times, weather & distance arc) */}
      <LiveBridgeCard />

      {/* Live Mood Switcher with Animated Stickers */}
      <BlurFade delay={0.05} className="mb-6 glass-panel rounded-[26px] p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
            {t.home.moodHeading}
          </p>
          <span className="text-xs font-semibold text-ink">
            {t.home.energy}: <NumberTicker value={myEnergy} className="text-aurora" />%
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {MOOD_LIST.map((m) => {
            const active = activeMood === m;
            return (
              <motion.button
                key={m}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => updateMood(m)}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-[11px] font-semibold transition ${
                  active
                    ? 'border-rosefx/55 bg-gradient-to-br from-rosefx/20 to-violetfx/20 text-ink shadow-glow'
                    : 'surface-chip text-muted hover:text-ink'
                }`}
              >
                <MotionSticker name={m} size={34} active={active} />
                <span className="truncate max-w-full">{t.moods[m]}</span>
              </motion.button>
            );
          })}
        </div>

        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={myEnergy}
          onChange={(e) => updateMood(activeMood, Number(e.target.value))}
          className="aurora-slider mt-4"
          aria-label={t.home.energy}
        />
      </BlurFade>

      {/* Quick Ritual Pills with Animated Stickers */}
      <BlurFade delay={0.08} className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {([
          { id: 'canvas', label: t.halo.canvasTitle, sticker: 'hugSend' as const, action: () => setActiveModal('canvas') },
          { id: 'dual', label: t.halo.dualTitle, sticker: 'inLove' as const, action: () => setActiveModal('dualMoment') },
          { id: 'day', label: t.halo.daySummaryTitle, sticker: 'cozy' as const, action: () => setActiveModal('daySummary') },
          { id: 'night', label: lang === 'fa' ? 'شب‌خواب' : 'Nightstand', sticker: 'missingYou' as const, action: () => setActiveModal('nightstand') },
          { id: 'soft', label: t.home.ritualSoftLanding, sticker: 'calm' as const, action: () => setActiveModal('softLanding') },
          { id: 'evening', label: t.home.ritualEvening, sticker: 'aiSpark' as const, action: () => setActiveModal('eveningCurator') },
          { id: 'jar', label: t.home.ritualJar, sticker: 'gift' as const, action: () => { setMomentsSubTab('jar'); setActiveTab('moments'); } }
        ]).map(({ id, label, sticker, action }) => (
          <motion.button
            key={id}
            data-testid={`ritual-${id}`}
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.96 }}
            onClick={action}
            className="glass-panel flex items-center justify-center gap-1.5 rounded-2xl px-2.5 py-3 text-xs font-semibold text-ink transition hover:border-rosefx/45"
          >
            <MotionSticker name={sticker} size={26} />
            <span className="truncate">{label}</span>
          </motion.button>
        ))}
      </BlurFade>

      {/* 2-Column Bento: Blind Daily Question + Latest Chat Stream */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SpotlightCard className="glass-panel h-full rounded-[28px] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-rosefx">
              <Lock className="h-3 w-3" />
              {t.home.dailyQuestion}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleAiQuestion()}
                disabled={qAiBusy}
                className="inline-flex items-center gap-1 rounded-full border border-rosefx/35 bg-rosefx/15 px-2.5 py-0.5 text-[10px] font-semibold text-rosefx hover:bg-rosefx/25 disabled:opacity-50"
              >
                <Sparkles className="h-2.5 w-2.5" />
                {qAiBusy ? '…' : t.home.aiQuestion}
              </button>
              {space.dailyQuestions.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowPast((s) => !s)}
                  className="surface-chip rounded-full px-2.5 py-0.5 text-[10px] font-medium text-muted hover:text-ink"
                >
                  {showPast ? t.home.today : t.home.past}
                </button>
              )}
              <span className="text-[11px] text-muted">
                {todayQ ? formatGregorianDate(todayQ.id, lang, 'short') : ''}
              </span>
            </div>
          </div>

          {!showPast && todayQ && (
            <>
              <h2 className="mt-3 font-display text-2xl font-semibold leading-snug text-ink">
                {todayQ.prompt[lang]}
              </h2>

              {!myAns || editingMyAns ? (
                <form
                  onSubmit={(e) => {
                    handleSubmitQ(e);
                    setEditingMyAns(false);
                  }}
                  className="mt-4 space-y-3"
                >
                  <textarea
                    rows={2}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={t.home.answerPlaceholder}
                    className="glass-input w-full resize-none rounded-2xl p-3.5 text-sm"
                  />
                  <div className="flex items-center gap-2">
                    <button type="submit" disabled={!draft.trim()} className="btn-aurora inline-flex items-center gap-1 rounded-full px-5 py-2 text-xs font-semibold">
                      <Check className="h-3.5 w-3.5" />
                      {t.home.submitAnswer}
                    </button>
                    {editingMyAns && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMyAns(false);
                          setDraft('');
                        }}
                        className="surface-chip inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs text-muted"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </form>
              ) : bothAnswered ? (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="surface-inset rounded-2xl p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{t.home.yourAnswer}</p>
                    <p className="mt-1 text-sm text-ink">{myAns}</p>
                  </div>
                  <div className="rounded-2xl border border-rosefx/30 bg-rosefx/10 p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-rosefx">
                      {partner?.displayName}
                    </p>
                    <p className="mt-1 text-sm text-ink">{partnerAns}</p>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-2.5">
                  <div className="surface-inset flex items-start justify-between gap-2 rounded-2xl p-3.5 text-sm text-ink">
                    <span>{myAns}</span>
                    <button
                      type="button"
                      aria-label="Edit answer"
                      onClick={() => {
                        setDraft(myAns);
                        setEditingMyAns(true);
                      }}
                      className="surface-chip flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-violetfx/15 px-3 py-1 text-xs font-medium text-violetfx">
                    <Lock className="h-3.5 w-3.5" />
                    {fmt(t.home.waitingPartner, { name: partner?.displayName || 'Partner' })}
                  </span>
                </div>
              )}
              {todayQ && !partnerAns && space.dailyQuestions.length > 1 && (
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => deleteDailyQuestion(todayQ.id)}
                    className="inline-flex items-center gap-1 text-[10px] text-muted hover:text-rosefx"
                  >
                    <Trash2 className="h-3 w-3" />
                    {lang === 'fa' ? 'حذف سؤال' : 'Delete question'}
                  </button>
                </div>
              )}
            </>
          )}
          {showPast && (() => {
            const pastList = space.dailyQuestions.slice(1);
            const { recent, archived } = partitionByRecent7Days(
              pastList,
              (pq) => pq.createdAt || Date.parse(pq.id.slice(0, 10)) || 0
            );
            const shown = pastMode === 'recent' ? recent : archived;
            return (
              <div className="mt-4 space-y-3">
                <RecentArchiveBar
                  mode={pastMode}
                  onChange={setPastMode}
                  recentCount={recent.length}
                  archivedCount={archived.length}
                  lang={lang}
                  layoutId="questions-archive-pill"
                />
                {shown.map((pq) => (
                  <div key={pq.id} className="surface-inset rounded-2xl p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] text-muted">{formatGregorianDate(pq.id.slice(0, 10), lang, 'medium')}</p>
                      {!pq.answers[partner?.uid || ''] && (
                        <button
                          type="button"
                          onClick={() => deleteDailyQuestion(pq.id)}
                          aria-label="Delete"
                          className="text-muted hover:text-rosefx"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <p className="mt-1 font-display text-base font-semibold text-ink">{pq.prompt[lang]}</p>
                    {pq.answers[user.uid] && <p className="mt-1.5 text-xs text-ink">{pq.answers[user.uid]}</p>}
                  </div>
                ))}
                {shown.length === 0 && (
                  <p className="py-3 text-center text-xs text-muted">
                    {lang === 'fa' ? 'سؤالی در این بازه نیست.' : 'No questions in this window.'}
                  </p>
                )}
              </div>
            );
          })()}
        </SpotlightCard>

        {/* Latest Chat Stream Preview */}
        <div className="glass-panel flex flex-col justify-between rounded-[28px] p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-ink">{t.home.recentMessages}</h3>
              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className="inline-flex items-center gap-1 text-xs font-medium text-rosefx hover:underline"
              >
                <span>{t.home.openChat}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:scale-x-[-1]" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {recentMsgs.map((m) => {
                const mine = m.senderUid === user.uid;
                return (
                  <div
                    key={m.id}
                    className={`rounded-2xl border px-3.5 py-2.5 text-xs ${
                      m.type === 'pulse'
                        ? 'border-rosefx/25 bg-rosefx/10 text-center text-rosefx'
                        : mine
                        ? 'border-violetfx/30 bg-violetfx/15 text-ink'
                        : 'surface-inset text-ink'
                    }`}
                  >
                    <p className="line-clamp-2 font-medium">{m.refTitle || m.text}</p>
                    <p className="mt-1 text-[10px] text-muted">{formatGregorianTime(m.createdAt)}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className="surface-chip mt-5 w-full rounded-2xl py-2.5 text-xs font-semibold text-ink"
          >
            {t.home.openChat}
          </button>
        </div>
      </div>
    </main>
  );
};

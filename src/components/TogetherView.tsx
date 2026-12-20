import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import {
  Check,
  Disc3,
  ExternalLink,
  Film,
  Gamepad2,
  Gift,
  Headphones,
  Heart,
  Pin,
  Plus,
  Sparkles
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { padEngine } from '../services/audio';
import { generateAiCoupon, generateAiDateIdeas, matchWatchTonight, suggestVinylTrack } from '../services/gemini';
import { formatGregorianDate } from '../utils/dates';
import type { Coupon, DateVote } from '../types';
import { SPATIAL_EASE, SpinningVinyl3D, TiltGlassCard } from './GlassUI';
import { MotionSticker } from './MotionStickers';

const SyncLoungePanel = lazy(() =>
  import('./SyncLoungePanel').then((m) => ({ default: m.SyncLoungePanel }))
);
const MicroGamesPanel = lazy(() =>
  import('./MicroGamesPanel').then((m) => ({ default: m.MicroGamesPanel }))
);

type SubTab = 'watch' | 'coupons' | 'dates' | 'vinyl' | 'lounge' | 'games';

const HolographicCoupon: React.FC<{
  coupon: Coupon;
  onScratched: () => void;
  onClaim: () => void;
}> = ({ coupon, onScratched, onClaim }) => {
  const { lang, t } = useLove();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const doneRef = useRef(coupon.scratched);
  const [revealed, setRevealed] = useState(coupon.scratched);

  useEffect(() => {
    setRevealed(coupon.scratched);
    doneRef.current = coupon.scratched;
  }, [coupon.scratched]);

  useEffect(() => {
    if (revealed) return;
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.clientWidth || 300;
    const h = c.clientHeight || 160;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = w * dpr;
    c.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f472b6');
    g.addColorStop(0.5, '#a855f7');
    g.addColorStop(1, '#6366f1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '600 13px "Plus Jakarta Sans", Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.together.scratchHint, w / 2, h / 2 + 4);
  }, [revealed, t.together.scratchHint]);

  const scratch = (x: number, y: number) => {
    const c = canvasRef.current;
    if (!c || doneRef.current) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const r = c.getBoundingClientRect();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x - r.left, y - r.top, 26, 0, Math.PI * 2);
    ctx.fill();
  };

  const checkAutoReveal = () => {
    const c = canvasRef.current;
    if (!c || doneRef.current) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let cleared = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 64) {
      total++;
      if (data[i] < 120) cleared++;
    }
    if (total > 0 && cleared / total > 0.36) {
      doneRef.current = true;
      setRevealed(true);
      onScratched();
    }
  };

  return (
    <TiltGlassCard intensity={3.5} className="glass-panel overflow-hidden rounded-3xl">
      <div className="relative flex min-h-[164px] flex-col justify-between p-5">
        <div>
          <h3 className="font-display text-xl font-semibold text-ink">{coupon.title}</h3>
          <p className="mt-1 text-xs text-muted">{coupon.subtitle}</p>
        </div>
        <div className="mt-4">
          {coupon.claimed ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-mintfx/40 bg-mintfx/15 px-3 py-1 text-xs font-semibold text-mintfx">
              <Check className="h-3.5 w-3.5" />
              {t.together.claimed} · {coupon.claimedAt ? formatGregorianDate(coupon.claimedAt, lang, 'short') : ''}
            </span>
          ) : (
            <button type="button" onClick={onClaim} className="btn-aurora rounded-full px-4 py-1.5 text-xs font-semibold">
              {t.together.claim}
            </button>
          )}
        </div>

        {!revealed && (
          <div className="absolute inset-0 z-10">
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drawing.current = true;
                scratch(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (drawing.current) scratch(e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                drawing.current = false;
                checkAutoReveal();
              }}
              style={{ touchAction: 'none' }}
              className="h-full w-full cursor-crosshair"
            />
            <button
              type="button"
              onClick={() => {
                setRevealed(true);
                onScratched();
              }}
              className="absolute bottom-2.5 end-2.5 rounded-full bg-black/50 px-3 py-1 text-[10px] font-semibold text-white backdrop-blur-md"
            >
              {t.together.tapReveal}
            </button>
          </div>
        )}
      </div>
    </TiltGlassCard>
  );
};

export const TogetherView: React.FC = () => {
  const {
    lang,
    t,
    user,
    partner,
    space,
    togetherSubTab: tab,
    setTogetherSubTab: setTab,
    addWatchItem,
    toggleWatchPriority,
    toggleWatchWatched,
    addCoupon,
    scratchCoupon,
    claimCoupon,
    voteDateIdea,
    resetDateVotes,
    addDateIdea,
    addMixtapeTrack,
    openComposer,
    showToast
  } = useLove();

  const [showAddWatch, setShowAddWatch] = useState(false);
  const [wTitle, setWTitle] = useState('');
  const [wUrl, setWUrl] = useState('');
  const [aiPick, setAiPick] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [showAddDate, setShowAddDate] = useState(false);
  const [dTitle, setDTitle] = useState('');
  const [dSub, setDSub] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => () => padEngine.stop(), []);

  if (!user || !space) return null;

  const unvotedDates = space.dateMatch.filter((d) => !d.votes[user.uid]);
  const activeCard = unvotedDates[0] || null;
  const mutualMatches = space.dateMatch.filter(
    (d) => partner && d.votes[user.uid] === 'yes' && d.votes[partner.uid] === 'yes'
  );

  const handleSwipe = (_: unknown, info: PanInfo) => {
    if (!activeCard) return;
    if (info.offset.x > 90) voteDateIdea(activeCard.id, 'yes');
    else if (info.offset.x < -90) voteDateIdea(activeCard.id, 'later');
    else if (info.offset.y < -70) voteDateIdea(activeCard.id, 'maybe');
  };

  const handleAiPick = async () => {
    const mood = space.presence[user.uid]?.mood || 'cozy';
    const res = await matchWatchTonight(space.watchList, mood, lang);
    setAiPick(res.reason);
  };

  const handleAiCoupon = async () => {
    setAiBusy('coupon');
    try {
      const mood = space.presence[user.uid]?.mood || 'cozy';
      const c = await generateAiCoupon(
        partner?.displayName || 'Partner',
        mood,
        lang,
        space.coupons.map((cp) => cp.title)
      );
      addCoupon({ title: c.title, subtitle: c.subtitle, iconKey: c.iconKey }, false);
      showToast(c.source === 'gemini' ? '✦ AI Coupon added' : 'Coupon added');
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiDates = async () => {
    setAiBusy('dates');
    try {
      const res = await generateAiDateIdeas(
        space.config.weatherLocation.city || 'Istanbul',
        space.dateMatch.map((d) => d.title),
        lang
      );
      res.ideas.forEach((idea) => addDateIdea(idea));
      showToast(res.source === 'gemini' ? '✦ 3 AI Date Ideas added' : '3 Date Ideas added');
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiSong = async () => {
    setAiBusy('song');
    try {
      const mood = space.presence[user.uid]?.mood || 'inLove';
      const tr = await suggestVinylTrack(
        mood,
        partner?.displayName || 'Partner',
        lang,
        space.mixtape.map((tk) => `${tk.title} - ${tk.artist}`)
      );
      addMixtapeTrack(
        {
          title: tr.title,
          artist: tr.artist,
          dedication: tr.dedication,
          url: tr.url,
          vinylColor: tr.vinylColor
        },
        false
      );
      showToast(tr.source === 'gemini' ? `✦ Added ${tr.title}` : `Added ${tr.title}`);
    } finally {
      setAiBusy(null);
    }
  };

  const toggleVinyl = (id: string) => {
    if (playingId === id) {
      setPlayingId(null);
      padEngine.stop();
    } else {
      setPlayingId(id);
      padEngine.start();
    }
  };

  const tabs: { id: SubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'coupons', label: t.together.coupons, icon: Gift },
    { id: 'watch', label: t.together.watch, icon: Film },
    { id: 'dates', label: t.together.dates, icon: Heart },
    { id: 'vinyl', label: t.together.vinyl, icon: Disc3 },
    { id: 'lounge', label: t.halo.loungeTab, icon: Headphones },
    { id: 'games', label: t.halo.gamesTab, icon: Gamepad2 }
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-3.5 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <MotionSticker name="gift" size={34} />
            <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">{t.together.title}</h1>
          </div>
        </div>

        <div className="glass-panel no-scrollbar inline-flex max-w-full overflow-x-auto rounded-full p-1 text-xs font-semibold">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              data-testid={`together-tab-${id}`}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 transition ${
                tab === id ? 'bg-gradient-to-r from-rosefx to-violetfx text-white' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {tab === 'coupons' && (
          <motion.section key="coupons" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleAiCoupon()}
                disabled={aiBusy === 'coupon'}
                className="glass-panel inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-rosefx disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {aiBusy === 'coupon' ? '…' : t.together.aiCoupon}
              </button>
              <button type="button" onClick={() => openComposer('coupon')} className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold">
                <Plus className="h-3.5 w-3.5" />
                {t.together.addCoupon}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {space.coupons.map((cp) => (
                <HolographicCoupon
                  key={cp.id}
                  coupon={cp}
                  onScratched={() => scratchCoupon(cp.id)}
                  onClaim={() => claimCoupon(cp.id)}
                />
              ))}
            </div>
          </motion.section>
        )}

        {tab === 'watch' && (
          <motion.section key="watch" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void handleAiPick()} className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold">
                <Sparkles className="h-3.5 w-3.5" />
                {t.together.aiPick}
              </button>
              <button type="button" onClick={() => setShowAddWatch((s) => !s)} className="glass-panel inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs text-ink">
                <Plus className="h-3.5 w-3.5" />
                {t.together.addWatch}
              </button>
            </div>
            {aiPick && (
              <div className="rounded-2xl border border-rosefx/30 bg-rosefx/10 p-4 text-sm text-ink">{aiPick}</div>
            )}
            {showAddWatch && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!wTitle.trim()) return;
                  addWatchItem({ title: wTitle.trim(), url: wUrl.trim() || undefined, category: 'shortClip', durationLabel: '10m', note: '' });
                  setWTitle('');
                  setWUrl('');
                  setShowAddWatch(false);
                }}
                className="glass-panel flex flex-wrap gap-2 rounded-2xl p-4"
              >
                <input value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder={t.modals.fieldTitle} className="glass-input flex-1 rounded-xl px-3 py-2 text-sm" />
                <input value={wUrl} onChange={(e) => setWUrl(e.target.value)} placeholder="URL (optional)" className="glass-input flex-1 rounded-xl px-3 py-2 text-sm" />
                <button type="submit" className="btn-aurora rounded-xl px-5 py-2 text-xs font-semibold">{t.common.add}</button>
              </form>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {space.watchList.map((item) => (
                <div key={item.id} className={`glass-panel rounded-2xl p-5 ${item.isPriority ? 'border-rosefx/50 shadow-glow' : ''}`}>
                  <h3 className={`font-display text-lg font-semibold ${item.watched ? 'text-muted line-through' : 'text-ink'}`}>
                    {item.title}
                  </h3>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleWatchPriority(item.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                        item.isPriority ? 'bg-rosefx text-white' : 'surface-chip text-muted'
                      }`}
                    >
                      <Pin className="h-3 w-3" />
                      {t.together.watchFirst}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWatchWatched(item.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium ${
                        item.watched ? 'bg-mintfx/20 text-mintfx border border-mintfx/35' : 'surface-chip text-ink'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                      {t.together.markWatched}
                    </button>
                    {item.url && (
                      <a href={item.url} target="_blank" rel="noreferrer" className="ms-auto text-rosefx">
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </motion.section>
        )}

        {tab === 'dates' && (
          <motion.section key="dates" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="flex flex-col items-center lg:col-span-7">
              <div className="relative h-[280px] w-full max-w-md perspective-1200">
                {activeCard ? (
                  <motion.div
                    key={activeCard.id}
                    drag
                    dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
                    onDragEnd={handleSwipe}
                    style={{ touchAction: 'none' }}
                    transition={{ duration: 0.3, ease: SPATIAL_EASE }}
                    className="glass-strong flex h-[250px] cursor-grab flex-col items-center justify-center rounded-[32px] p-7 text-center active:cursor-grabbing"
                  >
                    <span className="rounded-full bg-rosefx/15 px-3 py-1 text-[11px] font-medium text-rosefx">
                      {activeCard.tag}
                    </span>
                    <h3 className="mt-4 font-display text-2xl font-semibold text-ink">{activeCard.title}</h3>
                    <p className="mt-2 text-xs text-muted">{activeCard.subtitle}</p>
                  </motion.div>
                ) : (
                  <div className="glass-panel flex h-[240px] flex-col items-center justify-center rounded-[32px] p-7 text-center">
                    <Heart className="h-8 w-8 text-rosefx" />
                    <p className="mt-3 font-display text-xl text-ink">{t.together.noMoreDates}</p>
                    <button
                      type="button"
                      onClick={resetDateVotes}
                      className="surface-chip mt-4 rounded-full px-4 py-1.5 text-xs font-semibold text-ink"
                    >
                      {t.together.reviewAgain}
                    </button>
                  </div>
                )}
              </div>

              {activeCard && (
                <div className="flex items-center gap-3">
                  {(['later', 'maybe', 'yes'] as DateVote[]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => voteDateIdea(activeCard.id, v)}
                      className={`rounded-full px-5 py-2 text-xs font-semibold ${
                        v === 'yes' ? 'btn-aurora' : 'glass-panel text-ink'
                      }`}
                    >
                      {t.together[v]}
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleAiDates()}
                  disabled={aiBusy === 'dates'}
                  className="glass-panel inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-rosefx disabled:opacity-40"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {aiBusy === 'dates' ? '…' : t.together.ai3Ideas}
                </button>
                <button type="button" onClick={() => setShowAddDate((s) => !s)} className="text-xs text-rosefx hover:underline">
                  + {t.together.addDate}
                </button>
              </div>
              {showAddDate && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!dTitle.trim()) return;
                    addDateIdea({ title: dTitle.trim(), subtitle: dSub.trim(), tag: 'Together' });
                    setDTitle('');
                    setDSub('');
                    setShowAddDate(false);
                  }}
                  className="glass-panel mt-3 w-full max-w-md space-y-2 rounded-2xl p-4"
                >
                  <input value={dTitle} onChange={(e) => setDTitle(e.target.value)} placeholder={t.modals.fieldTitle} className="glass-input w-full rounded-xl px-3 py-2 text-sm" />
                  <input value={dSub} onChange={(e) => setDSub(e.target.value)} placeholder={t.modals.fieldSubtitle} className="glass-input w-full rounded-xl px-3 py-2 text-sm" />
                  <button type="submit" className="btn-aurora w-full rounded-xl py-2 text-xs font-semibold">{t.common.add}</button>
                </form>
              )}
            </div>

            <div className="glass-panel rounded-[28px] p-6 lg:col-span-5">
              <h3 className="font-display text-xl font-semibold text-ink">{t.together.mutualMatches}</h3>
              <div className="mt-4 space-y-2.5">
                {mutualMatches.map((m) => (
                  <div key={m.id} className="rounded-2xl border border-rosefx/30 bg-rosefx/10 p-3.5">
                    <p className="font-display text-base font-semibold text-ink">{m.title}</p>
                    <p className="text-xs text-muted">{m.subtitle}</p>
                  </div>
                ))}
                {mutualMatches.length === 0 && (
                  <p className="text-xs text-muted">{t.together.voteMatchHint}</p>
                )}
              </div>
            </div>
          </motion.section>
        )}

        {tab === 'vinyl' && (
          <motion.section key="vinyl" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleAiSong()}
                disabled={aiBusy === 'song'}
                className="glass-panel inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-rosefx disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {aiBusy === 'song' ? '…' : t.together.aiSong}
              </button>
              <button type="button" onClick={() => openComposer('song')} className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold">
                <Plus className="h-3.5 w-3.5" />
                {t.together.addTrack}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {space.mixtape.map((tr) => (
                <SpinningVinyl3D
                  key={tr.id}
                  title={tr.title}
                  artist={tr.artist}
                  dedication={tr.dedication}
                  addedByName={tr.addedByUid === user.uid ? user.displayName : partner?.displayName || 'Partner'}
                  vinylColor={tr.vinylColor}
                  playing={playingId === tr.id}
                  onToggle={() => toggleVinyl(tr.id)}
                  flipLabel={t.together.flipNote}
                  frontLabel={t.together.frontVinyl}
                  externalUrl={tr.url}
                  externalLabel={t.together.listenExternal}
                />
              ))}
              {space.mixtape.length === 0 && (
                <div className="glass-panel flex flex-col items-center gap-3 rounded-3xl p-8 text-center sm:col-span-2">
                  <MotionSticker name="vinyl" size={68} />
                  <p className="text-sm text-muted">{t.together.addTrack}</p>
                </div>
              )}
            </div>
          </motion.section>
        )}

        {tab === 'lounge' && (
          <motion.section key="lounge" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Suspense fallback={<div className="glass-panel h-64 animate-pulse rounded-[32px]" />}>
              <SyncLoungePanel />
            </Suspense>
          </motion.section>
        )}

        {tab === 'games' && (
          <motion.section key="games" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Suspense fallback={<div className="glass-panel h-64 animate-pulse rounded-[32px]" />}>
              <MicroGamesPanel />
            </Suspense>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
};

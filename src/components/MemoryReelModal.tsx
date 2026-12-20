import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Download, Pause, Play, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { padEngine } from '../services/audio';
import { compileMemoryReelNarration } from '../services/gemini';
import { formatGregorianDate } from '../utils/dates';

interface ReelSlide {
  kind: 'intro' | 'photo' | 'stats' | 'quote' | 'outro';
  title: string;
  subtitle?: string;
  imageUrl?: string;
}

export const MemoryReelModal: React.FC = () => {
  const { lang, t, user, partner, space, daysTogether, setActiveModal, showToast } = useLove();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [narration, setNarration] = useState<{
    openingLine: string;
    closingLine: string;
    captionLines: string[];
  } | null>(null);

  const monthLabel = formatGregorianDate(new Date(), lang, 'medium');
  const coupleTitle =
    space?.config.coupleTitle || `${user?.displayName || 'You'} & ${partner?.displayName || 'Love'}`;

  useEffect(() => {
    if (!space) return;
    let alive = true;
    setLoading(true);
    void compileMemoryReelNarration(
      monthLabel,
      coupleTitle,
      space.memories.slice(0, 6).map((m) => m.title),
      {
        days: daysTogether,
        memories: space.memories.length,
        letters: space.envelopes.length,
        messages: space.messages.length
      },
      lang
    )
      .then((res) => {
        if (alive) setNarration(res);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      padEngine.stop();
    };
  }, [space?.config.spaceId, monthLabel, coupleTitle, daysTogether, lang]);

  useEffect(() => {
    if (musicOn) padEngine.start();
    else padEngine.stop();
  }, [musicOn]);

  const topMemory = space?.memories.find((m) => m.imageUrl) || space?.memories[0];
  const slides: ReelSlide[] = [
    {
      kind: 'intro',
      title: coupleTitle,
      subtitle: narration?.openingLine || monthLabel
    },
    ...(topMemory
      ? [
          {
            kind: 'photo' as const,
            title: topMemory.title,
            subtitle: topMemory.place || formatGregorianDate(topMemory.dateIso, lang, 'medium'),
            imageUrl: topMemory.imageUrl
          }
        ]
      : []),
    {
      kind: 'stats',
      title: `${daysTogether}`,
      subtitle: t.home.daysTogether.replace('{days}', String(daysTogether))
    },
    {
      kind: 'quote',
      title: narration?.captionLines?.[0] || t.tagline,
      subtitle: narration?.captionLines?.[1] || ''
    },
    {
      kind: 'outro',
      title: narration?.closingLine || t.tagline,
      subtitle: `Halo · ${monthLabel}`
    }
  ];

  useEffect(() => {
    if (paused || loading) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [paused, loading, slides.length]);

  const active = slides[index] || slides[0];

  const handleDownloadCard = () => {
    const c = document.createElement('canvas');
    c.width = 720;
    c.height = 1080;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, '#0f0e1a');
    g.addColorStop(0.5, '#2b1838');
    g.addColorStop(1, '#18142b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = 'rgba(249,184,200,0.4)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(360, 260, 96, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f9b8c8';
    ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`HALO REEL · ${monthLabel}`, 360, 440);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 48px "Outfit", sans-serif';
    ctx.fillText(coupleTitle.slice(0, 28), 360, 540);

    ctx.fillStyle = '#e6b980';
    ctx.font = '700 72px "Outfit", sans-serif';
    ctx.fillText(`${daysTogether}`, 360, 680);

    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText((narration?.closingLine || t.tagline).slice(0, 44), 360, 760);

    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `halo-reel-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    showToast(t.dashboard.cardSaved);
  };

  if (!space) return null;

  return (
    <motion.div
      data-testid="memory-reel-modal"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-3 backdrop-blur-xl"
      onClick={() => setActiveModal(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-[86dvh] w-full max-w-[400px] flex-col justify-between overflow-hidden rounded-[36px] border border-white/15 bg-gradient-to-br from-[#120e1e] via-[#241633] to-[#111526] p-5 text-white shadow-2xl"
      >
        {/* Top Progress Bars + Controls */}
        <div className="relative z-10 space-y-3">
          <div className="flex gap-1">
            {slides.map((_, idx) => (
              <div key={idx} className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
                <div
                  className={`h-full rounded-full bg-white transition-all duration-300 ${
                    idx < index ? 'w-full' : idx === index ? 'w-full opacity-90' : 'w-0'
                  }`}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-rose-200">
              <Sparkles className="h-3.5 w-3.5" />
              {t.halo.reelTitle}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMusicOn((v) => !v)}
                aria-label="Toggle music"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                {musicOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label="Pause or play"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label={t.common.close}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Slide Stage */}
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.03, y: -12 }}
            transition={{ duration: 0.4 }}
            className="relative z-10 flex flex-1 flex-col items-center justify-center px-3 text-center"
          >
            {active.kind === 'photo' && active.imageUrl && (
              <motion.img
                src={active.imageUrl}
                alt={active.title}
                initial={{ scale: 1 }}
                animate={{ scale: 1.07 }}
                transition={{ duration: 4.5, ease: 'linear' }}
                className="mb-5 h-64 w-full rounded-3xl object-cover shadow-2xl ring-1 ring-white/20"
              />
            )}

            {active.kind === 'stats' && (
              <div className="mb-5 grid w-full grid-cols-3 gap-2">
                <div className="rounded-2xl bg-white/10 p-3 backdrop-blur-md">
                  <p className="font-display text-2xl font-bold text-rose-200">{space.memories.length}</p>
                  <p className="text-[10px] text-white/70">{t.dashboard.statMemories}</p>
                </div>
                <div className="rounded-2xl bg-white/10 p-3 backdrop-blur-md">
                  <p className="font-display text-2xl font-bold text-violet-200">{space.envelopes.length}</p>
                  <p className="text-[10px] text-white/70">{t.dashboard.statLetters}</p>
                </div>
                <div className="rounded-2xl bg-white/10 p-3 backdrop-blur-md">
                  <p className="font-display text-2xl font-bold text-amber-200">{space.messages.length}</p>
                  <p className="text-[10px] text-white/70">{t.dashboard.statMessages}</p>
                </div>
              </div>
            )}

            <h2 className="font-display text-3xl font-bold leading-tight text-white">
              {active.title}
            </h2>
            {active.subtitle && (
              <p className="mt-3 text-sm leading-relaxed text-white/80">{active.subtitle}</p>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Bottom Nav + Download */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIndex((i) => (i - 1 + slides.length) % slides.length)}
            aria-label={t.moments.prev}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={handleDownloadCard}
            className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.dashboard.downloadCard}</span>
          </button>

          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % slides.length)}
            aria-label={t.moments.next}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, Send, Sparkles, Trash2, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { playSoftChime, triggerGentleHaptic } from '../services/audio';
import { decryptIfEncrypted, encryptIfEnabled, isE2eeEnabled } from '../services/e2ee';
import { saveLiveDoc, subscribeLiveDoc } from '../services/firebase';
import { formatGregorianDate } from '../utils/dates';
import type { Lang, SkyLantern, SkyLanternsState } from '../types';
import { emitSpark } from './MotionPrimitives';
import { SpringSheet } from './SpringSheet';

type LanternColor = SkyLantern['color'];

const COLOR_PALETTE: Record<
  LanternColor,
  { core: string; mid: string; glow: string; swatch: string; label: Record<Lang, string> }
> = {
  rose: {
    core: '#ffe4ee',
    mid: '#f472a0',
    glow: 'rgba(244, 114, 160, 0.45)',
    swatch: 'linear-gradient(135deg, #ffd1e1, #e86a8d)',
    label: { en: 'Rose Gold', fa: 'رزگلد', it: 'Oro rosa', tr: 'Rose gold' }
  },
  violet: {
    core: '#f1e9ff',
    mid: '#9d7bf2',
    glow: 'rgba(157, 123, 242, 0.46)',
    swatch: 'linear-gradient(135deg, #e2d4ff, #8a6be8)',
    label: { en: 'Starlight', fa: 'مهتاب بنفش', it: 'Luce stellare', tr: 'Yıldız ışığı' }
  },
  amber: {
    core: '#fff4d4',
    mid: '#f0ab52',
    glow: 'rgba(240, 171, 82, 0.48)',
    swatch: 'linear-gradient(135deg, #ffe7a8, #e69d45)',
    label: { en: 'Honey Glow', fa: 'عسلی گرم', it: 'Ambra calda', tr: 'Bal ışığı' }
  },
  pearl: {
    core: '#ffffff',
    mid: '#d4e6f9',
    glow: 'rgba(212, 230, 249, 0.48)',
    swatch: 'linear-gradient(135deg, #ffffff, #c8dcf2)',
    label: { en: 'Moon Pearl', fa: 'مروارید ماه', it: 'Perla lunare', tr: 'Ay incisi' }
  }
};

const COPY: Record<
  Lang,
  {
    eyebrow: string;
    title: string;
    empty: string;
    placeholder: string;
    release: string;
    spark: string;
    deleteBtn: string;
    hint: string;
  }
> = {
  en: {
    eyebrow: 'Shared Twilight Sanctuary',
    title: 'Sky Lanterns',
    empty: 'Release our first wish lantern into the night sky',
    placeholder: 'Write a wish, promise, or midnight thought…',
    release: 'Release',
    spark: 'Send Spark',
    deleteBtn: 'Release away',
    hint: 'Tap any floating lantern to read & send a golden spark'
  },
  fa: {
    eyebrow: 'آسمان شب مشترک ما',
    title: 'فانوس‌های آرزو',
    empty: 'اولین فانوس آرزو را به آسمان شب بسپارید',
    placeholder: 'یک آرزو، قول یا حرف نیمه‌شب بنویس…',
    release: 'رها کردن',
    spark: 'ارسال جرقه',
    deleteBtn: 'حذف فانوس',
    hint: 'روی هر فانوس شناور بزن تا آرزو را بخوانی و جرقه بفرستی'
  },
  it: {
    eyebrow: 'Santuario del crepuscolo',
    title: 'Lanterne dei desideri',
    empty: 'Libera la nostra prima lanterna nel cielo notturno',
    placeholder: 'Scrivi un desiderio o un pensiero di mezzanotte…',
    release: 'Libera',
    spark: 'Invia scintilla',
    deleteBtn: 'Rimuovi',
    hint: 'Tocca una lanterna per leggerla e mandare una scintilla'
  },
  tr: {
    eyebrow: 'Ortak Gece Gökyüzümüz',
    title: 'Dilek Fenerleri',
    empty: 'İlk dilek fenerimizi gece gökyüzüne bırakalım',
    placeholder: 'Bir dilek, söz ya da gece düşüncesi yaz…',
    release: 'Bırak',
    spark: 'Kıvılcım gönder',
    deleteBtn: 'Kaldır',
    hint: 'Okumak ve altın kıvılcım göndermek için bir fenere dokun'
  }
};

function seededRand(seed: string, offset = 0): number {
  let h = 2166136261 + offset * 374761393;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

interface ProjectedLantern {
  id: string;
  x: number;
  y: number;
  r: number;
}

export const SkyLanternsModal: React.FC = () => {
  const { user, partner, space, lang, setActiveModal, showToast } = useLove();
  const c = COPY[lang] || COPY.en;
  const [lanterns, setLanterns] = useState<SkyLantern[]>([]);
  const [decryptedMap, setDecryptedMap] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState('');
  const [color, setColor] = useState<LanternColor>('amber');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lanternsRef = useRef<SkyLantern[]>([]);
  const hitboxesRef = useRef<ProjectedLantern[]>([]);
  const launchBoostRef = useRef<Record<string, number>>({});

  useEffect(() => {
    lanternsRef.current = lanterns;
  }, [lanterns]);

  useEffect(() => {
    if (!user?.spaceId) return;
    return subscribeLiveDoc<SkyLanternsState>(user.spaceId, 'lanterns', (docData) => {
      if (docData && Array.isArray(docData.lanterns)) {
        setLanterns(docData.lanterns.slice(0, 40));
      } else {
        setLanterns([]);
      }
    });
  }, [user?.spaceId]);

  useEffect(() => {
    const spaceId = user?.spaceId;
    if (!spaceId || lanterns.length === 0) return;
    let alive = true;
    void Promise.all(
      lanterns.map(async (l) => [l.id, await decryptIfEncrypted(spaceId, l.text)] as const)
    ).then((pairs) => {
      if (!alive) return;
      const next: Record<string, string> = {};
      for (const [id, text] of pairs) next[id] = text;
      setDecryptedMap(next);
    });
    return () => {
      alive = false;
    };
  }, [user?.spaceId, lanterns]);

  const stars = useMemo(
    () =>
      Array.from({ length: 72 }, (_, i) => ({
        x: seededRand(`sx${i}`),
        y: seededRand(`sy${i}`) * 0.85,
        r: 0.6 + seededRand(`sr${i}`) * 1.6,
        phase: seededRand(`sp${i}`) * Math.PI * 2,
        speed: 0.7 + seededRand(`ss${i}`) * 1.8
      })),
    []
  );

  // Interactive 60fps Starry Night & Drifting Silk Lanterns Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let disposed = false;
    const start = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth || 480;
      const h = parent.clientHeight || 360;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const draw = (now: number) => {
      if (disposed) return;
      const t = (now - start) * 0.001;
      const parent = canvas.parentElement;
      const w = parent?.clientWidth || 480;
      const h = parent?.clientHeight || 360;

      // Deep velvet twilight gradient sky
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#070815');
      sky.addColorStop(0.55, '#13122b');
      sky.addColorStop(1, '#261731');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Soft ambient horizon glow
      const horizon = ctx.createRadialGradient(w * 0.5, h * 1.05, 20, w * 0.5, h * 1.05, w * 0.7);
      horizon.addColorStop(0, 'rgba(232, 128, 152, 0.22)');
      horizon.addColorStop(0.5, 'rgba(138, 107, 232, 0.10)');
      horizon.addColorStop(1, 'transparent');
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 0, w, h);

      // Twinkling stars
      for (const s of stars) {
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
        ctx.fillStyle = `rgba(255, 248, 255, ${tw * 0.85})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Drifting silk sky lanterns
      const list = lanternsRef.current;
      const boxes: ProjectedLantern[] = [];

      list.forEach((l, idx) => {
        const pal = COLOR_PALETTE[l.color] || COLOR_PALETTE.amber;
        const seedX = seededRand(l.id, 1);
        const seedY = seededRand(l.id, 2);
        const speed = 0.012 + seededRand(l.id, 3) * 0.012;
        const swayAmp = 10 + seededRand(l.id, 4) * 14;
        const launchT = launchBoostRef.current[l.id];

        let ny: number;
        if (launchT) {
          const elapsed = (now - launchT) * 0.001;
          ny = 0.94 - elapsed * 0.18;
          if (ny < 0.16 + seedY * 0.56) {
            delete launchBoostRef.current[l.id];
          }
        } else {
          // Gentle continuous buoyant drift cycle wrapped cleanly inside the twilight sky
          const drift = (t * speed + seedY + idx * 0.13) % 1;
          ny = 0.84 - drift * 0.72;
        }

        const nx = 0.12 + seedX * 0.76;
        const lx = nx * w + Math.sin(t * 0.55 + idx * 1.9) * swayAmp;
        const ly = ny * h;
        const size = 20 + seededRand(l.id, 5) * 11;
        const isSelected = l.id === selectedId;

        // Warm outer halo glow
        const haloRadius = size * (2.6 + Math.min(l.sparks, 6) * 0.18);
        const halo = ctx.createRadialGradient(lx, ly, 2, lx, ly, haloRadius);
        halo.addColorStop(0, pal.core);
        halo.addColorStop(0.28, pal.glow);
        halo.addColorStop(1, 'transparent');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(lx, ly, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        // Silk lantern body
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(Math.sin(t * 0.7 + idx * 1.4) * 0.06);

        const bodyGrad = ctx.createRadialGradient(0, size * 0.25, 2, 0, 0, size * 0.95);
        bodyGrad.addColorStop(0, '#fffdf4');
        bodyGrad.addColorStop(0.55, pal.core);
        bodyGrad.addColorStop(1, pal.mid);

        const bw = size * 0.86;
        const bh = size * 1.06;
        ctx.beginPath();
        ctx.moveTo(-bw * 0.36, -bh * 0.5);
        ctx.quadraticCurveTo(0, -bh * 0.62, bw * 0.36, -bh * 0.5);
        ctx.quadraticCurveTo(bw * 0.66, 0, bw * 0.32, bh * 0.5);
        ctx.quadraticCurveTo(0, bh * 0.55, -bw * 0.32, bh * 0.5);
        ctx.quadraticCurveTo(-bw * 0.66, 0, -bw * 0.36, -bh * 0.5);
        ctx.closePath();
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        if (isSelected) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.stroke();
        } else {
          ctx.lineWidth = 0.8;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
          ctx.stroke();
        }

        // Tiny glowing flame inside base opening
        const flicker = 0.85 + 0.15 * Math.sin(t * 9 + idx * 3);
        ctx.fillStyle = `rgba(255, 232, 160, ${flicker})`;
        ctx.beginPath();
        ctx.ellipse(0, bh * 0.42, bw * 0.18, bh * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();

        // Trailing golden ember sparks
        for (let e = 0; e < 3; e++) {
          const ep = (t * 0.9 + idx * 0.4 + e * 0.33) % 1;
          ctx.fillStyle = `rgba(255, 224, 150, ${(1 - ep) * 0.7})`;
          ctx.beginPath();
          ctx.arc(Math.sin(t * 3 + e * 2 + idx) * 6, bh * 0.58 + ep * 18, 1.2 * (1 - ep * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
        boxes.push({ id: l.id, x: lx, y: ly, r: size * 1.15 });
      });

      hitboxesRef.current = boxes;
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [stars, selectedId]);

  if (!user || !space) return null;

  const selectedLantern = lanterns.find((l) => l.id === selectedId) || null;

  const persistLanterns = async (next: SkyLantern[]) => {
    setLanterns(next);
    await saveLiveDoc(user.spaceId!, 'lanterns', {
      lanterns: next.slice(0, 40),
      updatedAt: Date.now()
    });
  };

  const handleRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || busy || !user.spaceId) return;
    setBusy(true);
    try {
      const storedText = isE2eeEnabled(user.spaceId)
        ? await encryptIfEnabled(user.spaceId, clean)
        : clean;
      const newLantern: SkyLantern = {
        id: `ln-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        text: storedText,
        color,
        authorUid: user.uid,
        sparks: 0,
        createdAt: Date.now()
      };
      launchBoostRef.current[newLantern.id] = performance.now();
      setDecryptedMap((prev) => ({ ...prev, [newLantern.id]: clean }));
      await persistLanterns([newLantern, ...lanterns].slice(0, 40));
      setDraft('');
      playSoftChime();
      triggerGentleHaptic([14, 28, 18]);
      emitSpark();
    } catch {
      showToast('Encryption error — lantern was not sent unencrypted.');
    } finally {
      setBusy(false);
    }
  };

  const handleSpark = async (id: string) => {
    const next = lanterns.map((l) => (l.id === id ? { ...l, sparks: (l.sparks || 0) + 1 } : l));
    playSoftChime();
    triggerGentleHaptic(12);
    emitSpark();
    await persistLanterns(next);
  };

  const handleDelete = async (id: string) => {
    setSelectedId(null);
    await persistLanterns(lanterns.filter((l) => l.id !== id));
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let found: string | null = null;
    for (let i = hitboxesRef.current.length - 1; i >= 0; i--) {
      const b = hitboxesRef.current[i];
      if (Math.hypot(x - b.x, y - b.y) <= b.r) {
        found = b.id;
        break;
      }
    }
    setSelectedId(found);
  };

  return (
    <SpringSheet onClose={() => setActiveModal(null)} maxWidthClass="max-w-2xl" className="p-4 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-peachfx">
            <Flame className="h-3 w-3" />
            {c.eyebrow}
          </p>
          <h2 className="mt-0.5 font-display text-2xl font-semibold text-ink">{c.title}</h2>
        </div>
        <button
          type="button"
          onClick={() => setActiveModal(null)}
          aria-label="Close"
          className="icon-glass flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Interactive Twilight Sky Canvas */}
      <div className="relative h-[340px] w-full overflow-hidden rounded-[28px] border border-white/15 shadow-elevated sm:h-[380px]">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="h-full w-full cursor-pointer"
          aria-label={c.title}
        />

        {lanterns.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white/80">
            <Sparkles className="mb-2 h-8 w-8 text-amber-300" />
            <p className="max-w-xs text-xs font-medium">{c.empty}</p>
          </div>
        )}

        <p className="pointer-events-none absolute start-3 top-3 rounded-full bg-black/35 px-3 py-1 text-[10px] font-medium text-white/80 backdrop-blur-md">
          {c.hint}
        </p>

        {/* Wish Detail Glass Card */}
        <AnimatePresence>
          {selectedLantern && (
            <motion.div
              key={selectedLantern.id}
              initial={{ opacity: 0, y: 12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.94 }}
              className="absolute inset-x-3 bottom-3 rounded-2xl border border-white/25 bg-[#121224]/75 p-4 text-white shadow-elevated backdrop-blur-xl sm:inset-x-6"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/90">
                    {selectedLantern.authorUid === user.uid ? user.displayName : partner?.displayName || 'Partner'} ·{' '}
                    {formatGregorianDate(new Date(selectedLantern.createdAt), lang, 'medium')}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-white">
                    {decryptedMap[selectedLantern.id] || selectedLantern.text}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded-full bg-white/10 p-1 text-white/75 hover:bg-white/20"
                  aria-label="Close wish"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleSpark(selectedLantern.id)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400/90 to-rose-400/90 px-3.5 py-1.5 text-[11px] font-semibold text-slate-950 transition active:scale-95"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {c.spark} {selectedLantern.sparks > 0 ? `· ${selectedLantern.sparks}` : ''}
                  </span>
                </button>
                {selectedLantern.authorUid === user.uid && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(selectedLantern.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-medium text-white/80 hover:bg-rose-500/30"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{c.deleteBtn}</span>
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Color Picker + Release Wish Form */}
      <form onSubmit={(e) => void handleRelease(e)} className="mt-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(COLOR_PALETTE) as LanternColor[]).map((key) => {
            const active = color === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setColor(key)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  active ? 'pill-active' : 'surface-chip text-muted hover:text-ink'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full ring-1 ring-white/40"
                  style={{ background: COLOR_PALETTE[key].swatch }}
                />
                <span>{COLOR_PALETTE[key].label[lang]}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            maxLength={180}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={c.placeholder}
            className="glass-input flex-1 rounded-full px-4 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={!draft.trim() || busy}
            data-testid="release-lantern-btn"
            className="btn-aurora inline-flex shrink-0 items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{c.release}</span>
          </button>
        </div>
      </form>
    </SpringSheet>
  );
};

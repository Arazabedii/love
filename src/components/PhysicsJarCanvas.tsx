import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { getThemeMeta } from '../data/themes';
import { formatGregorianDate } from '../utils/dates';
import type { GratitudeNote } from '../types';

interface OrbBody {
  id: string;
  note: GratitudeNote;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
}

interface PhysicsJarCanvasProps {
  notes: GratitudeNote[];
}

/**
 * 2D Physics Memory Jar (Wave-2 #3):
 * Bouncing glass orbs with gravity, wall/orb collisions, drag-to-toss,
 * Phone Shake (devicemotion) + Shake Jar button, and tap-orb-to-read.
 */
export const PhysicsJarCanvas: React.FC<PhysicsJarCanvasProps> = ({ notes }) => {
  const { theme, lang, user, partner } = useLove();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const orbsRef = useRef<OrbBody[]>([]);
  const dragRef = useRef<{ id: string; lastX: number; lastY: number } | null>(null);
  const [selected, setSelected] = useState<GratitudeNote | null>(null);

  const tm = getThemeMeta(theme);
  const palette = [tm.accentPrimary, tm.accentSecondary, tm.gemA, tm.gemB];
  const isFa = lang === 'fa';

  const shakeJar = () => {
    orbsRef.current.forEach((o) => {
      o.vx += (Math.random() - 0.5) * 14;
      o.vy -= 8 + Math.random() * 10;
    });
  };

  useEffect(() => {
    const W = canvasRef.current?.clientWidth || 320;
    const existing = new Map(orbsRef.current.map((o) => [o.id, o]));
    orbsRef.current = notes.slice(0, 26).map((note, idx) => {
      const prev = existing.get(note.id);
      if (prev) return { ...prev, note, color: palette[idx % palette.length] };
      const r = 18 + (note.text.length % 7);
      return {
        id: note.id,
        note,
        x: 44 + ((idx * 53) % Math.max(80, W - 88)),
        y: 36 + (idx % 4) * 28,
        vx: (Math.random() - 0.5) * 2.5,
        vy: Math.random() * 2,
        r,
        color: palette[idx % palette.length]
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, theme]);

  useEffect(() => {
    let lastShake = 0;
    const onMotion = (ev: DeviceMotionEvent) => {
      const acc = ev.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);
      if (mag > 28 && Date.now() - lastShake > 700) {
        lastShake = Date.now();
        shakeJar();
      }
    };
    window.addEventListener('devicemotion', onMotion, { passive: true });
    return () => window.removeEventListener('devicemotion', onMotion);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const H = 220;
    let raf = 0;
    let disposed = false;
    let inView = true;

    const step = () => {
      if (disposed || !inView || document.hidden) {
        raf = 0;
        return;
      }
      const W = canvas.clientWidth || 320;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // Subtle glass jar silhouette
      const padX = 14;
      const padTop = 14;
      const padBot = 12;
      const jarL = padX;
      const jarR = W - padX;
      const jarB = H - padBot;

      ctx.strokeStyle = tm.isLight ? 'rgba(20,20,30,0.16)' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(jarL, padTop, jarR - jarL, jarB - padTop, [18, 18, 34, 34]);
      ctx.stroke();

      const orbs = orbsRef.current;
      // Gravity & walls
      for (const o of orbs) {
        if (dragRef.current?.id === o.id) continue;
        o.vy += 0.34;
        o.vx *= 0.992;
        o.vy *= 0.992;
        o.x += o.vx;
        o.y += o.vy;

        if (o.x - o.r < jarL + 4) {
          o.x = jarL + 4 + o.r;
          o.vx = Math.abs(o.vx) * 0.72;
        }
        if (o.x + o.r > jarR - 4) {
          o.x = jarR - 4 - o.r;
          o.vx = -Math.abs(o.vx) * 0.72;
        }
        if (o.y + o.r > jarB - 4) {
          o.y = jarB - 4 - o.r;
          o.vy = -Math.abs(o.vy) * 0.56;
          o.vx *= 0.95;
        }
        if (o.y - o.r < padTop + 4) {
          o.y = padTop + 4 + o.r;
          o.vy = Math.abs(o.vy) * 0.6;
        }
      }

      // Orb-to-orb collisions
      for (let i = 0; i < orbs.length; i++) {
        for (let j = i + 1; j < orbs.length; j++) {
          const a = orbs[i];
          const b = orbs[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const minDist = a.r + b.r + 1.5;
          if (dist < minDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const sep = rvx * nx + rvy * ny;
            if (sep < 0) {
              const imp = -sep * 0.65;
              a.vx -= imp * nx;
              a.vy -= imp * ny;
              b.vx += imp * nx;
              b.vy += imp * ny;
            }
          }
        }
      }

      // Render glossy glass orbs
      for (const o of orbs) {
        const g = ctx.createRadialGradient(o.x - o.r * 0.3, o.y - o.r * 0.35, 2, o.x, o.y, o.r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.28, o.color);
        g.addColorStop(1, tm.isLight ? 'rgba(255,255,255,0.45)' : 'rgba(15,15,24,0.55)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();

        // Crisp specular crescent
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.beginPath();
        ctx.ellipse(o.x - o.r * 0.28, o.y - o.r * 0.32, o.r * 0.28, o.r * 0.14, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(step);
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            inView = entries.some((e) => e.isIntersecting);
            if (inView && !raf && !disposed) raf = requestAnimationFrame(step);
          })
        : null;
    io?.observe(canvas);
    raf = requestAnimationFrame(step);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io?.disconnect();
    };
  }, [tm.isLight]);

  const hitTest = (clientX: number, clientY: number): OrbBody | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (let i = orbsRef.current.length - 1; i >= 0; i--) {
      const o = orbsRef.current[i];
      if (Math.hypot(x - o.x, y - o.y) <= o.r + 6) return o;
    }
    return null;
  };

  if (notes.length === 0) return null;

  return (
    <div className="glass-panel relative mb-5 overflow-hidden rounded-3xl p-4" data-testid="physics-jar-card">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
          <Sparkles className="h-3.5 w-3.5 text-rosefx" />
          {isFa ? 'شیشه تعاملی خاطرات (تکان بده یا ضربه بزن)' : 'Interactive Memory Jar (Shake or tap an orb)'}
        </span>
        <button
          type="button"
          onClick={shakeJar}
          className="surface-chip rounded-full px-3 py-1 text-[11px] font-semibold text-rosefx hover:border-rosefx/45"
        >
          {isFa ? 'تکان دادن ✨' : 'Shake Jar ✨'}
        </button>
      </div>

      <canvas
        ref={canvasRef}
        className="block h-[220px] w-full cursor-pointer touch-none"
        onPointerDown={(e) => {
          const hit = hitTest(e.clientX, e.clientY);
          if (!hit) return;
          dragRef.current = { id: hit.id, lastX: e.clientX, lastY: e.clientY };
          setSelected(hit.note);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current || !canvasRef.current) return;
          const rect = canvasRef.current.getBoundingClientRect();
          const orb = orbsRef.current.find((o) => o.id === dragRef.current!.id);
          if (!orb) return;
          orb.vx = (e.clientX - dragRef.current.lastX) * 0.9;
          orb.vy = (e.clientY - dragRef.current.lastY) * 0.9;
          orb.x = Math.max(orb.r + 18, Math.min(rect.width - orb.r - 18, e.clientX - rect.left));
          orb.y = Math.max(orb.r + 18, Math.min(204 - orb.r, e.clientY - rect.top));
          dragRef.current.lastX = e.clientX;
          dragRef.current.lastY = e.clientY;
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      />

      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            className="surface-inset mt-3 flex items-start justify-between gap-3 rounded-2xl p-3.5"
          >
            <div className="min-w-0">
              <p className="text-sm leading-relaxed text-ink">“{selected.text}”</p>
              <p className="mt-1 text-[10px] text-muted">
                {selected.authorUid === user?.uid ? user.displayName : partner?.displayName || 'Partner'} ·{' '}
                {formatGregorianDate(selected.createdAt, lang, 'short')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Close note"
              className="shrink-0 rounded-full p-1 text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

import React, { useEffect, useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { SPATIAL_EASE } from './GlassUI';

/* -------------------- 1. BorderBeam (Magic UI style pure GPU CSS) -------------------- */
export const BorderBeam: React.FC<{
  className?: string;
}> = ({ className = '' }) => (
  <div aria-hidden="true" className={`border-beam-ring ${className}`} />
);

/* -------------------- 2. SpotlightCard (Motion Primitives style) -------------------- */
export const SpotlightCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}> = ({ children, className = '', onClick }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const mx = useMotionValue(-300);
  const my = useMotionValue(-300);
  const glow = useTransform(
    [mx, my],
    ([x, y]: number[]) =>
      `radial-gradient(280px circle at ${x}px ${y}px, rgb(var(--c-rose) / 0.14), rgb(var(--c-violet) / 0.08) 45%, transparent 72%)`
  );

  return (
    <div
      ref={ref}
      onClick={onClick}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch') return;
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        mx.set(e.clientX - r.left);
        my.set(e.clientY - r.top);
      }}
      onPointerLeave={() => {
        mx.set(-300);
        my.set(-300);
      }}
      className={`relative overflow-hidden ${className}`}
    >
      {children}
      <motion.div
        aria-hidden="true"
        style={{ background: glow }}
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] transition-opacity duration-300"
      />
    </div>
  );
};

/* -------------------- 3. MagneticButton (Motion Primitives / React Bits) -------------------- */
export const MagneticButton: React.FC<{
  children: React.ReactNode;
  className?: string;
  strength?: number;
}> = ({ children, className = '', strength = 5 }) => {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 320, damping: 20 });
  const sy = useSpring(y, { stiffness: 320, damping: 20 });

  return (
    <motion.div
      style={{ x: sx, y: sy }}
      whileTap={{ scale: 0.96 }}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch') return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set(((e.clientX - (r.left + r.width / 2)) / Math.max(1, r.width / 2)) * strength);
        y.set(((e.clientY - (r.top + r.height / 2)) / Math.max(1, r.height / 2)) * strength);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
      className={`inline-block ${className}`}
    >
      {children}
    </motion.div>
  );
};

/* -------------------- 4. NumberTicker (Magic UI smooth spring counter) -------------------- */
export const NumberTicker: React.FC<{
  value: number;
  className?: string;
}> = ({ value, className = '' }) => {
  const mv = useMotionValue(Math.max(0, value - Math.min(value, 14)));
  const spring = useSpring(mv, { stiffness: 120, damping: 20 });
  const display = useTransform(spring, (v) => String(Math.round(v)));

  useEffect(() => {
    mv.set(value);
  }, [value, mv]);

  return (
    <motion.span className={`tabular-nums ${className}`}>
      {display}
    </motion.span>
  );
};

/* -------------------- 5. BlurFade (Magic UI spatial blur-to-sharp reveal) -------------------- */
export const BlurFade: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
}> = ({ children, delay = 0, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
    transition={{ duration: 0.45, delay, ease: SPATIAL_EASE }}
    className={className}
  >
    {children}
  </motion.div>
);

/* -------------------- 6. ClickSparkLayer (React Bits starlight burst) -------------------- */
interface Spark {
  x: number;
  y: number;
  angle: number;
  speed: number;
  life: number;
  maxLife: number;
  color: string;
}

export function emitSpark(x?: number, y?: number): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('love-spark', {
      detail: {
        x: x ?? window.innerWidth / 2,
        y: y ?? window.innerHeight / 2
      }
    })
  );
}

export const ClickSparkLayer: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let sparks: Spark[] = [];
    let raf = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const getPalette = () => {
      const s = getComputedStyle(document.documentElement);
      return [
        `rgb(${s.getPropertyValue('--c-rose').trim() || '232 106 141'})`,
        `rgb(${s.getPropertyValue('--c-violet').trim() || '138 107 232'})`,
        `rgb(${s.getPropertyValue('--c-peach').trim() || '230 185 128'})`
      ];
    };

    const spawn = (x: number, y: number, count = 11) => {
      const colors = getPalette();
      for (let i = 0; i < count; i++) {
        sparks.push({
          x,
          y,
          angle: (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35,
          speed: 2.2 + Math.random() * 2.8,
          life: 0,
          maxLife: 24 + Math.random() * 12,
          color: colors[i % colors.length]
        });
      }
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const next: Spark[] = [];
      for (const sp of sparks) {
        sp.life += 1;
        if (sp.life >= sp.maxLife) continue;
        const t = sp.life / sp.maxLife;
        const ease = 1 - Math.pow(1 - t, 3);
        const dist = ease * sp.speed * 18;
        const x1 = sp.x + Math.cos(sp.angle) * dist;
        const y1 = sp.y + Math.sin(sp.angle) * dist;
        const len = (1 - t) * 10;
        const x2 = sp.x + Math.cos(sp.angle) * (dist + len);
        const y2 = sp.y + Math.sin(sp.angle) * (dist + len);
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = 2 * (1 - t * 0.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        next.push(sp);
      }
      ctx.globalAlpha = 1;
      sparks = next;
      raf = sparks.length > 0 ? requestAnimationFrame(tick) : 0;
    };

    const onSpark = (ev: Event) => {
      const detail = (ev as CustomEvent<{ x?: number; y?: number }>).detail;
      spawn(detail?.x ?? window.innerWidth / 2, detail?.y ?? window.innerHeight / 2, 14);
    };

    const onPointerClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target?.closest('.btn-aurora')) {
        spawn(ev.clientX, ev.clientY, 10);
      }
    };

    window.addEventListener('love-spark', onSpark);
    document.addEventListener('click', onPointerClick);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('love-spark', onSpark);
      document.removeEventListener('click', onPointerClick);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[80]"
    />
  );
};

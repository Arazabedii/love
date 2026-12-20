import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { MapPin, RotateCcw } from 'lucide-react';

export const SPATIAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Bespoke luminous double-ring Halo brand mark */
export const HaloMark: React.FC<{ size?: number; className?: string }> = ({
  size = 36,
  className = ''
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <defs>
      <linearGradient id="haloMarkGrad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="rgb(var(--c-rose))" />
        <stop offset="52%" stopColor="rgb(var(--c-peach))" />
        <stop offset="100%" stopColor="rgb(var(--c-violet))" />
      </linearGradient>
    </defs>
    <circle cx="20" cy="20" r="14.5" stroke="url(#haloMarkGrad)" strokeWidth="3.2" opacity="0.95" />
    <circle cx="20" cy="20" r="8.5" stroke="url(#haloMarkGrad)" strokeWidth="1.4" opacity="0.52" />
    <path
      d="M 8.5 14 A 14.5 14.5 0 0 1 26 6.8"
      stroke="#FFFFFF"
      strokeOpacity="0.82"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
    <circle cx="30.2" cy="9.8" r="2.6" fill="url(#haloMarkGrad)" />
    <circle cx="30.2" cy="9.8" r="1.15" fill="#FFFFFF" opacity="0.92" />
  </svg>
);

/** Lightweight GPU-composited ambient aurora mesh backdrop */
export const AuroraBackdrop: React.FC = () => (
  <div className="aurora-bg" aria-hidden="true">
    <div className="aurora-blob aurora-blob-1" />
    <div className="aurora-blob aurora-blob-2" />
    <div className="aurora-blob aurora-blob-3" />
  </div>
);

/** 3D perspective Liquid-Glass Tilt Card with moving specular highlight */
export const TiltGlassCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  wrapperClassName?: string;
  intensity?: number;
  onClick?: () => void;
}> = ({ children, className = '', wrapperClassName = '', intensity = 6, onClick }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rotateX = useSpring(useTransform(my, [0, 1], [intensity, -intensity]), { stiffness: 210, damping: 24 });
  const rotateY = useSpring(useTransform(mx, [0, 1], [-intensity, intensity]), { stiffness: 210, damping: 24 });
  const glint = useTransform(
    [mx, my],
    ([x, y]: number[]) => `radial-gradient(circle at ${x * 100}% ${y * 100}%, var(--glint), transparent 58%)`
  );

  return (
    <div className={`perspective-1200 ${wrapperClassName}`}>
      <motion.div
        ref={ref}
        onClick={onClick}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch') return;
          const r = ref.current?.getBoundingClientRect();
          if (!r) return;
          mx.set((e.clientX - r.left) / r.width);
          my.set((e.clientY - r.top) / r.height);
        }}
        onPointerLeave={() => {
          mx.set(0.5);
          my.set(0.5);
        }}
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className={`relative overflow-hidden ${className}`}
      >
        {children}
        <motion.div
          aria-hidden="true"
          style={{ background: glint }}
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
        />
      </motion.div>
    </div>
  );
};

/** Luminous circular avatar orb */
export const AvatarOrb: React.FC<{
  name: string;
  photoUrl?: string;
  gradient?: string;
  size?: 'sm' | 'md' | 'lg';
  online?: boolean;
}> = ({ name, photoUrl, gradient, size = 'md', online }) => {
  const dims = size === 'lg' ? 'h-14 w-14 text-lg' : size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm';
  return (
    <div className={`relative shrink-0 ${dims}`}>
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={name}
          decoding="async"
          className={`${dims} rounded-full object-cover ring-2 ring-white/20 shadow-card`}
        />
      ) : (
        <div
          className={`${dims} flex items-center justify-center rounded-full font-display font-semibold text-white ring-2 ring-white/20 shadow-card`}
          style={{ background: gradient || 'linear-gradient(135deg, #f472b6, #8b5cf6)' }}
        >
          {(name || '?').charAt(0).toUpperCase()}
        </div>
      )}
      {online !== undefined && (
        <span
          className={`absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${
            online ? 'bg-mintfx shadow-[0_0_8px_#34d399]' : 'bg-muted/60'
          }`}
        />
      )}
    </div>
  );
};

/** 3D 180° Flippable Glass Photo Memory Card */
export const FlipPhotoCard3D: React.FC<{
  imageUrl?: string;
  title: string;
  dateText: string;
  place?: string;
  story: string;
  authorName: string;
  flipBackLabel: string;
  flipFrontLabel: string;
  onTranslate?: () => void;
  translateLabel?: string;
}> = ({
  imageUrl,
  title,
  dateText,
  place,
  story,
  authorName,
  flipBackLabel,
  flipFrontLabel,
  onTranslate,
  translateLabel
}) => {
  const [flipped, setFlipped] = useState(false);

  return (
    <div className="perspective-1200 w-full">
      <motion.div
        animate={{ rotateY: flipped ? 180 : 0 }}
        whileHover={!flipped ? { y: -4 } : undefined}
        transition={{ duration: 0.65, ease: SPATIAL_EASE }}
        style={{ transformStyle: 'preserve-3d' }}
        className="relative w-full"
      >
        {/* Front */}
        <div
          className="backface-hidden glass-panel overflow-hidden rounded-3xl p-2.5"
          style={{ backfaceVisibility: 'hidden' }}
        >
          <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-elevated">
            {imageUrl ? (
              <img src={imageUrl} alt={title} className="h-full w-full object-cover" loading="lazy" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-rosefx/20 to-violetfx/20 font-display text-lg text-ink">
                {dateText}
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 to-transparent" />
            <span className="absolute bottom-3 start-3 rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-md">
              {dateText}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 px-1.5 pb-1">
            <div className="min-w-0">
              <h4 className="truncate font-display text-base font-semibold text-ink">{title}</h4>
              {place && (
                <p className="flex items-center gap-1 truncate text-xs text-muted">
                  <MapPin className="h-3 w-3 shrink-0 text-rosefx" />
                  <span className="truncate">{place}</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className="surface-chip inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-ink"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{flipBackLabel}</span>
            </button>
          </div>
        </div>

        {/* Back */}
        <div
          className="backface-hidden glass-strong absolute inset-0 flex flex-col justify-between rounded-3xl p-5"
          style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-rosefx">{dateText}</p>
            <h4 className="mt-1 font-display text-xl font-semibold text-ink">{title}</h4>
            {place && <p className="mt-0.5 text-xs text-muted">{place}</p>}
            <p className="mt-4 text-sm leading-relaxed text-ink/90 break-words">{story}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t theme-divider pt-3">
            <span className="text-xs text-muted">{authorName}</span>
            <div className="flex items-center gap-1.5">
              {onTranslate && translateLabel && (
                <button
                  type="button"
                  onClick={onTranslate}
                  className="rounded-full border border-violetfx/35 bg-violetfx/15 px-2.5 py-1 text-[11px] font-medium text-ink"
                >
                  {translateLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => setFlipped(false)}
                className="surface-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-ink"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{flipFrontLabel}</span>
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

/** 3D Spinning Translucent Glass Vinyl Player */
export const SpinningVinyl3D: React.FC<{
  title: string;
  artist: string;
  dedication: string;
  addedByName: string;
  vinylColor: 'rose' | 'violet' | 'peach';
  playing: boolean;
  onToggle: () => void;
  flipLabel: string;
  frontLabel: string;
  externalUrl?: string;
  externalLabel?: string;
}> = ({
  title,
  artist,
  dedication,
  addedByName,
  vinylColor,
  playing,
  onToggle,
  flipLabel,
  frontLabel,
  externalUrl,
  externalLabel
}) => {
  const [flipped, setFlipped] = useState(false);
  const labelGrad =
    vinylColor === 'rose'
      ? 'from-pink-400 via-rose-500 to-purple-600'
      : vinylColor === 'peach'
      ? 'from-amber-300 via-orange-400 to-rose-500'
      : 'from-violet-400 via-indigo-500 to-sky-500';

  return (
    <div className="perspective-1200 w-full">
      <motion.div
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.65, ease: SPATIAL_EASE }}
        style={{ transformStyle: 'preserve-3d' }}
        className="relative w-full"
      >
        <div
          className="backface-hidden glass-panel rounded-3xl p-5"
          style={{ backfaceVisibility: 'hidden' }}
        >
          <div className="flex items-center gap-4">
            <div
              className={`relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border border-white/20 bg-gradient-to-br from-slate-900 via-slate-800 to-black shadow-[0_10px_30px_rgba(0,0,0,0.5)] ${
                playing ? 'animate-vinyl-spin' : ''
              }`}
            >
              <div className="absolute inset-2 rounded-full border border-white/10" />
              <div className="absolute inset-4 rounded-full border border-white/10" />
              <div className={`flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br ${labelGrad} shadow-inner`}>
                <div className="h-2.5 w-2.5 rounded-full bg-canvas" />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-semibold text-ink">{title}</p>
              <p className="truncate text-xs text-muted">{artist}</p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggle}
                  className="btn-aurora rounded-full px-4 py-1 text-xs font-semibold"
                >
                  {playing ? '❚❚' : '▶'}
                </button>
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className="surface-chip inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-ink"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{flipLabel}</span>
                </button>
                {externalUrl && externalLabel && (
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ms-auto inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-rosefx hover:underline"
                  >
                    <span>{externalLabel}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                )}
              </div>
              {playing && (
                <div className="mt-2.5 flex items-end gap-1 h-4" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((b) => (
                    <motion.span
                      key={b}
                      animate={{ height: ['22%', '95%', '42%', '78%'] }}
                      transition={{ repeat: Infinity, duration: 0.75 + b * 0.14, ease: 'easeInOut' }}
                      className="w-1 rounded-full bg-rosefx"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div
          className="backface-hidden glass-strong absolute inset-0 flex flex-col justify-between rounded-3xl p-5"
          style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
        >
          <p className="text-sm leading-relaxed text-ink/95">“{dedication}”</p>
          <div className="flex items-center justify-between border-t theme-divider pt-2.5">
            <span className="text-xs text-muted">— {addedByName}</span>
            <button
              type="button"
              onClick={() => setFlipped(false)}
              className="surface-chip rounded-full px-3 py-1 text-[11px] font-medium text-ink"
            >
              {frontLabel}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

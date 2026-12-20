import React, { Suspense, lazy, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Flower2, Gem, Globe, Heart, Infinity as InfinityIcon, Orbit, Trees } from 'lucide-react';
import type { SceneModelKey } from '../types';
import { emitSpark } from './MotionPrimitives';
import { ErrorBoundary } from './ErrorBoundary';
import type { SpatialScene3DProps } from './SpatialScene3DCanvas';

const SpatialScene3DCanvas = lazy(() => import('./SpatialScene3DCanvas'));

const MODEL_BUTTONS: { id: SceneModelKey; icon: React.ComponentType<{ className?: string }>; label: string }[] = [
  { id: 'crystal', icon: Gem, label: 'Crystal' },
  { id: 'heart', icon: Heart, label: 'Heart' },
  { id: 'galaxy', icon: Orbit, label: 'Galaxy' },
  { id: 'planet', icon: Globe, label: 'Saturn' },
  { id: 'lotus', icon: Flower2, label: 'Lotus' },
  { id: 'prism', icon: InfinityIcon, label: 'Infinity' },
  { id: 'sanctuary', icon: Trees, label: 'Sanctuary' }
];

export interface SpatialScene3DWrapperProps extends SpatialScene3DProps {
  showSwitcher?: boolean;
  onModelChange?: (m: SceneModelKey) => void;
}

const HaloPlaceholder: React.FC<{ height: number; className?: string }> = ({ height, className = '' }) => (
  <div
    style={{ height }}
    className={`flex w-full items-center justify-center ${className}`}
    aria-hidden="true"
  >
    <div className="relative flex h-40 w-40 items-center justify-center">
      <div className="absolute inset-0 animate-pulse rounded-full border-2 border-rosefx/35 bg-[radial-gradient(circle_at_35%_35%,rgba(255,255,255,0.45),rgb(var(--c-rose)/0.28)_45%,rgb(var(--c-violet)/0.16)_72%,transparent)]" />
      <div className="h-24 w-24 rounded-full border border-peachfx/35" />
    </div>
  </div>
);

/**
 * Ultra-fast zero-CLS wrapper: defers heavy Three.js WebGL initialization until
 * browser idle so First Contentful Paint and input responsiveness stay instantaneous.
 */
export const SpatialScene3D: React.FC<SpatialScene3DWrapperProps> = ({
  showSwitcher = false,
  onModelChange,
  model = 'crystal',
  ...props
}) => {
  const height = props.height ?? 290;
  const [mountCanvas, setMountCanvas] = useState(false);

  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => setMountCanvas(true), { timeout: 220 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => setMountCanvas(true), 120);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="w-full">
      {mountCanvas ? (
        <ErrorBoundary inline label="3D scene paused">
          <Suspense fallback={<HaloPlaceholder height={height} className={props.className} />}>
            <SpatialScene3DCanvas model={model} {...props} />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <HaloPlaceholder height={height} className={props.className} />
      )}

      {showSwitcher && onModelChange && (
        <div className="mt-1 flex justify-center">
          <div
            data-testid="scene-model-switcher"
            className="surface-inset inline-flex items-center gap-0.5 rounded-full p-1 backdrop-blur-md"
          >
            {MODEL_BUTTONS.map(({ id, icon: Icon, label }) => {
              const active = model === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`scene-opt-${id}`}
                  aria-label={label}
                  title={label}
                  onClick={(e) => {
                    onModelChange(id);
                    emitSpark(e.clientX, e.clientY);
                  }}
                  className={`relative flex h-7 w-7 items-center justify-center rounded-full transition ${
                    active ? 'text-white' : 'text-muted hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="active-3d-model-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="absolute inset-0 rounded-full bg-gradient-to-br from-rosefx to-violetfx shadow-glow"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { Suspense, lazy } from 'react';
import { motion } from 'framer-motion';
import { Flower2, Gem, Globe, Heart, Infinity as InfinityIcon, Orbit } from 'lucide-react';
import type { SceneModelKey } from '../types';
import { emitSpark } from './MotionPrimitives';
import type { SpatialScene3DProps } from './SpatialScene3DCanvas';

const SpatialScene3DCanvas = lazy(() => import('./SpatialScene3DCanvas'));

const MODEL_BUTTONS: { id: SceneModelKey; icon: React.ComponentType<{ className?: string }>; label: string }[] = [
  { id: 'crystal', icon: Gem, label: 'Crystal' },
  { id: 'heart', icon: Heart, label: 'Heart' },
  { id: 'galaxy', icon: Orbit, label: 'Galaxy' },
  { id: 'planet', icon: Globe, label: 'Saturn' },
  { id: 'lotus', icon: Flower2, label: 'Lotus' },
  { id: 'prism', icon: InfinityIcon, label: 'Infinity' }
];

export interface SpatialScene3DWrapperProps extends SpatialScene3DProps {
  showSwitcher?: boolean;
  onModelChange?: (m: SceneModelKey) => void;
}

/** Lightweight zero-CLS wrapper with optional 6-model 3D sculpture switcher pill. */
export const SpatialScene3D: React.FC<SpatialScene3DWrapperProps> = ({
  showSwitcher = false,
  onModelChange,
  model = 'crystal',
  ...props
}) => {
  const height = props.height ?? 290;
  return (
    <div className="w-full">
      <Suspense
        fallback={
          <div
            style={{ height }}
            className={`flex w-full items-center justify-center ${props.className || ''}`}
            aria-hidden="true"
          >
            <div className="h-36 w-36 animate-pulse rounded-full bg-[radial-gradient(circle_at_35%_35%,rgba(255,255,255,0.65),rgb(var(--c-rose)/0.45)_42%,rgb(var(--c-violet)/0.28)_72%,transparent)]" />
          </div>
        }
      >
        <SpatialScene3DCanvas model={model} {...props} />
      </Suspense>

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

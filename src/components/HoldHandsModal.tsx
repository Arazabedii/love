import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CloudRain, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { playHaloMergeChime, rainEngine, triggerGentleHaptic } from '../services/audio';
import { SpatialScene3D } from './SpatialScene3D';
import { SPATIAL_EASE } from './GlassUI';
import { BorderBeam, emitSpark } from './MotionPrimitives';
import { MotionSticker } from './MotionStickers';

export const HoldHandsModal: React.FC = () => {
  const {
    t,
    fmt,
    theme,
    sceneModel,
    user,
    partner,
    space,
    updatePresenceFields,
    rainAmbientActive,
    setRainAmbientActive,
    setActiveModal
  } = useLove();

  const [holding, setHolding] = useState(false);
  const [touchPos, setTouchPos] = useState<{ x: number; y: number } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const lastSyncRef = useRef(0);
  const chimePlayedRef = useRef(false);

  const partnerPres = partner && space ? space.presence[partner.uid] : undefined;
  const partnerFresh = Boolean(
    partnerPres?.holdingHand &&
      partnerPres.holdingHandUpdatedAt &&
      Date.now() - partnerPres.holdingHandUpdatedAt < 6500
  );
  const partnerTouch =
    partnerFresh && typeof partnerPres?.touchX === 'number' && typeof partnerPres?.touchY === 'number'
      ? { x: partnerPres.touchX, y: partnerPres.touchY }
      : null;
  const touchesNear = Boolean(
    touchPos &&
      partnerTouch &&
      Math.hypot(touchPos.x - partnerTouch.x, touchPos.y - partnerTouch.y) < 0.22
  );
  const merged = holding && partnerFresh;

  useEffect(() => {
    if (!holding) {
      updatePresenceFields({ holdingHand: false, touchX: null, touchY: null });
      return;
    }
    updatePresenceFields({
      holdingHand: true,
      holdingHandUpdatedAt: Date.now(),
      touchX: touchPos?.x ?? 0.5,
      touchY: touchPos?.y ?? 0.5
    });
    const iv = window.setInterval(() => {
      updatePresenceFields({ holdingHand: true, holdingHandUpdatedAt: Date.now() });
    }, 2500);
    return () => {
      window.clearInterval(iv);
      updatePresenceFields({ holdingHand: false, touchX: null, touchY: null });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding]);

  useEffect(() => {
    if (merged || touchesNear) {
      if (!chimePlayedRef.current) {
        chimePlayedRef.current = true;
        playHaloMergeChime();
        emitSpark();
        triggerGentleHaptic([24, 40, 24]);
      }
    } else {
      chimePlayedRef.current = false;
    }
  }, [merged, touchesNear]);

  useEffect(() => {
    if (!merged) return;
    const iv = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(iv);
  }, [merged]);

  const syncPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Number(Math.max(0.05, Math.min(0.95, (e.clientX - r.left) / Math.max(1, r.width))).toFixed(3));
    const y = Number(Math.max(0.05, Math.min(0.95, (e.clientY - r.top) / Math.max(1, r.height))).toFixed(3));
    setTouchPos({ x, y });
    const now = Date.now();
    if (now - lastSyncRef.current > 120) {
      lastSyncRef.current = now;
      updatePresenceFields({
        holdingHand: true,
        holdingHandUpdatedAt: now,
        touchX: x,
        touchY: y
      });
    }
  };

  const toggleRain = () => {
    if (rainEngine.isRunning()) {
      rainEngine.stop();
      setRainAmbientActive(false);
    } else {
      rainEngine.start();
      setRainAmbientActive(true);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => setActiveModal(null)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
    >
      <div className="border-beam-wrap w-full max-w-md rounded-[32px]">
        <BorderBeam />
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.35, ease: SPATIAL_EASE }}
          onClick={(e) => e.stopPropagation()}
          className="glass-strong relative w-full rounded-[32px] p-6 text-center"
        >
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label={t.common.close}
            className="surface-chip absolute end-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center justify-center gap-2">
            <MotionSticker name="hugSend" size={34} />
            <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">{t.modals.holdTitle}</h2>
          </div>

        <div
          role="button"
          tabIndex={0}
          data-testid="live-touch-pad"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setHolding(true);
            syncPointer(e);
            triggerGentleHaptic(16);
          }}
          onPointerMove={(e) => {
            if (holding) syncPointer(e);
          }}
          onPointerUp={() => {
            setHolding(false);
            setTouchPos(null);
          }}
          onPointerCancel={() => {
            setHolding(false);
            setTouchPos(null);
          }}
          style={{ touchAction: 'none' }}
          className="surface-inset relative my-4 cursor-pointer overflow-hidden rounded-3xl p-2"
        >
          {/* Live Touch Ripples (Your Aura + Partner's Real-Time Aura) */}
          {touchPos && (
            <motion.span
              aria-hidden="true"
              initial={{ scale: 0.6, opacity: 0.8 }}
              animate={{ scale: touchesNear ? 1.55 : 1.15, opacity: 0.88 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
              style={{ left: `${touchPos.x * 100}%`, top: `${touchPos.y * 100}%` }}
              className="pointer-events-none absolute z-20 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(232,106,141,0.72),rgba(138,107,232,0.28)_52%,transparent_75%)]"
            />
          )}
          {partnerTouch && (
            <motion.span
              aria-hidden="true"
              animate={{
                left: `${partnerTouch.x * 100}%`,
                top: `${partnerTouch.y * 100}%`,
                scale: touchesNear ? 1.55 : 1.15
              }}
              transition={{ type: 'spring', stiffness: 180, damping: 22 }}
              className="pointer-events-none absolute z-20 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(245,193,108,0.78),rgba(138,107,232,0.34)_52%,transparent_75%)]"
            />
          )}
          <SpatialScene3D
            mood={user && space?.presence[user.uid]?.mood ? space.presence[user.uid].mood : 'inLove'}
            theme={theme}
            model={sceneModel}
            merged={merged ? 1 : holding ? 0.5 : 0}
            interactive={false}
            height={250}
          />
          <p className="relative z-10 pb-2 text-xs font-medium text-ink">
            {touchesNear
              ? t.halo.halosConnected
              : merged
              ? t.modals.bothHere
              : fmt(t.halo.liveTouchHint, { name: partner?.displayName || 'Partner' })}
          </p>
        </div>

        <p className="font-display text-4xl font-semibold tracking-wider text-aurora tabular-nums">
          {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
        </p>

        <button
          type="button"
          onClick={toggleRain}
          className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-semibold transition ${
            rainAmbientActive ? 'btn-aurora' : 'glass-panel text-ink'
          }`}
        >
          <CloudRain className="h-4 w-4" />
          <span>{t.modals.rainSound}</span>
        </button>
      </motion.div>
      </div>
    </motion.div>
  );
};

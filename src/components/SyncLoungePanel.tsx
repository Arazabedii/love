import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CloudRain, Coffee, Flame, Moon, Pause, Play, Waves } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { loungeAudioEngine } from '../services/audio';
import { saveLiveDoc, subscribeLiveDoc } from '../services/firebase';
import type { SyncLoungeScene, SyncLoungeState } from '../types';
import { AvatarOrb } from './GlassUI';

const SCENES: Array<{
  id: Exclude<SyncLoungeScene, 'off'>;
  icon: React.ComponentType<{ className?: string }>;
  glow: string;
}> = [
  { id: 'rain', icon: CloudRain, glow: 'from-sky-500/25 to-indigo-500/20' },
  { id: 'fireplace', icon: Flame, glow: 'from-amber-500/25 to-rose-500/20' },
  { id: 'ocean', icon: Waves, glow: 'from-cyan-500/25 to-blue-500/20' },
  { id: 'cafe', icon: Coffee, glow: 'from-orange-400/25 to-amber-600/20' },
  { id: 'night', icon: Moon, glow: 'from-violet-500/25 to-fuchsia-500/20' }
];

const REACTIONS = ['❤️', '✨', '🌧️', '🫂', '🌙'];

export const SyncLoungePanel: React.FC = () => {
  const { t, user, partner, space } = useLove();
  const [lounge, setLounge] = useState<SyncLoungeState>({
    scene: 'rain',
    playing: false,
    startedBy: '',
    activeUids: [],
    lastReaction: null,
    updatedAt: 0
  });
  const [floating, setFloating] = useState<Array<{ id: number; emoji: string }>>([]);

  useEffect(() => {
    if (!space) return;
    return subscribeLiveDoc<SyncLoungeState>(space.config.spaceId, 'lounge', (remote) => {
      if (!remote) return;
      setLounge(remote);
      if (remote.lastReaction?.emoji && Date.now() - remote.lastReaction.at < 4000) {
        setFloating((prev) => [...prev.slice(-5), { id: remote.lastReaction!.at, emoji: remote.lastReaction!.emoji }]);
      }
    });
  }, [space?.config.spaceId]);

  useEffect(() => {
    if (lounge.playing && lounge.scene !== 'off') {
      loungeAudioEngine.play(lounge.scene);
    } else {
      loungeAudioEngine.stop();
    }
  }, [lounge.playing, lounge.scene]);

  useEffect(() => () => loungeAudioEngine.stop(), []);

  if (!user || !space) return null;

  const pushState = async (patch: Partial<SyncLoungeState>) => {
    const next: SyncLoungeState = {
      ...lounge,
      ...patch,
      startedBy: user.uid,
      activeUids: Array.from(new Set([...(lounge.activeUids || []), user.uid])).slice(0, 2),
      updatedAt: Date.now()
    };
    setLounge(next);
    await saveLiveDoc(space.config.spaceId, 'lounge', next as unknown as Record<string, unknown>);
  };

  const sceneLabel = (id: Exclude<SyncLoungeScene, 'off'>) => {
    const map: Record<Exclude<SyncLoungeScene, 'off'>, string> = {
      rain: t.halo.loungeRain,
      fireplace: t.halo.loungeFire,
      ocean: t.halo.loungeOcean,
      cafe: t.halo.loungeCafe,
      night: t.halo.loungeNight
    };
    return map[id];
  };

  const activeMeta = SCENES.find((s) => s.id === lounge.scene) || SCENES[0];

  return (
    <div className={`glass-strong relative overflow-hidden rounded-[32px] p-6 bg-gradient-to-br ${activeMeta.glow}`}>
      {/* Floating live reactions */}
      <div className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center overflow-hidden">
        <AnimatePresence>
          {floating.map((f) => (
            <motion.span
              key={f.id}
              initial={{ opacity: 0, y: 24, scale: 0.6 }}
              animate={{ opacity: 1, y: -90, scale: 1.35 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.4 }}
              className="mx-2 text-2xl"
            >
              {f.emoji}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      <div className="flex flex-col items-center text-center">
        <h3 className="font-display text-2xl font-semibold text-ink">{t.halo.loungeTitle}</h3>
        <p className="mt-1 text-xs text-muted">{t.halo.loungeSub}</p>

        {/* Synced Partner Halo Avatars */}
        <div className="mt-6 flex items-center justify-center gap-6">
          <motion.div
            animate={lounge.playing ? { scale: [1, 1.09, 1] } : { scale: 1 }}
            transition={lounge.playing ? { repeat: Infinity, duration: 2.8, ease: 'easeInOut' } : undefined}
            className="rounded-full p-1 ring-2 ring-rosefx/50"
          >
            <AvatarOrb name={user.displayName} photoUrl={user.photoUrl} gradient={user.avatarGradient} size="lg" online />
          </motion.div>

          <button
            type="button"
            data-testid="lounge-toggle-btn"
            onClick={() => void pushState({ playing: !lounge.playing, scene: lounge.scene === 'off' ? 'rain' : lounge.scene })}
            className="btn-aurora flex h-14 w-14 items-center justify-center rounded-full shadow-glow"
            aria-label={lounge.playing ? 'Pause' : 'Play'}
          >
            {lounge.playing ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6 ms-0.5" />}
          </button>

          <motion.div
            animate={lounge.playing ? { scale: [1, 1.09, 1] } : { scale: 1 }}
            transition={lounge.playing ? { repeat: Infinity, duration: 2.8, delay: 0.4, ease: 'easeInOut' } : undefined}
            className="rounded-full p-1 ring-2 ring-violetfx/50"
          >
            <AvatarOrb
              name={partner?.displayName || 'Partner'}
              photoUrl={partner?.photoUrl}
              gradient={partner?.avatarGradient}
              size="lg"
              online={Boolean(partner && space.presence[partner.uid]?.online)}
            />
          </motion.div>
        </div>

        {/* 5 Scene Pills */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
          {SCENES.map(({ id, icon: Icon }) => {
            const active = lounge.scene === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`lounge-scene-${id}`}
                onClick={() => void pushState({ scene: id, playing: true })}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  active ? 'btn-aurora' : 'glass-panel text-ink hover:border-rosefx/45'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{sceneLabel(id)}</span>
              </button>
            );
          })}
        </div>

        {/* Live Glowing Reactions */}
        <div className="mt-5 flex items-center justify-center gap-2">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() =>
                void pushState({
                  lastReaction: { emoji, byUid: user.uid, at: Date.now() }
                })
              }
              className="surface-chip flex h-10 w-10 items-center justify-center rounded-full text-lg transition hover:scale-110"
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

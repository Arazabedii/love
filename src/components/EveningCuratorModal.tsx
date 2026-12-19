import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Music, Sparkles, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { curateEvening } from '../services/gemini';
import type { EveningRitualResult } from '../types';
import { SPATIAL_EASE } from './GlassUI';
import { MotionSticker } from './MotionStickers';

export const EveningCuratorModal: React.FC = () => {
  const { lang, t, sendChatMessage, setActiveModal } = useLove();
  const [mood, setMood] = useState('cozy');
  const [duration, setDuration] = useState('1 hour');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<EveningRitualResult | null>(null);

  const handleCurate = async () => {
    setLoading(true);
    try {
      setResult(await curateEvening(mood, duration, lang));
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => setActiveModal(null)}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-md sm:items-center sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.35, ease: SPATIAL_EASE }}
        onClick={(e) => e.stopPropagation()}
        className="glass-strong w-full max-w-md rounded-t-[32px] p-6 sm:rounded-[32px]"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <MotionSticker name="aiSpark" size={32} />
            <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">{t.modals.eveningTitle}</h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label={t.common.close}
            className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {([
            { id: 'cozy', label: t.modals.moodCozy },
            { id: 'playful', label: t.modals.moodPlayful },
            { id: 'tired', label: t.modals.moodTired },
            { id: 'romantic', label: t.modals.moodRomantic }
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMood(m.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                mood === m.id ? 'btn-aurora' : 'glass-panel text-muted'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {([
            { id: '20 min', label: t.modals.dur20 },
            { id: '1 hour', label: t.modals.dur60 },
            { id: 'All evening', label: t.modals.durAll }
          ] as const).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDuration(d.id)}
              className={`rounded-full py-1.5 text-xs font-medium ${
                duration === d.id ? 'border border-rosefx/50 bg-rosefx/15 text-ink' : 'glass-panel text-muted'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void handleCurate()}
          disabled={loading}
          className="btn-aurora mt-5 flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold"
        >
          <Sparkles className="h-4 w-4" />
          <span>{loading ? t.common.loading : t.modals.curateBtn}</span>
        </button>

        {result && (
          <div className="mt-5 rounded-2xl border border-violetfx/30 bg-violetfx/10 p-4">
            <span className="inline-block rounded-full bg-rosefx/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-rosefx">
              {result.source === 'gemini' ? `✦ ${t.home.aiLive}` : t.home.aiOffline}
            </span>
            <h3 className="mt-1.5 font-display text-xl font-semibold text-ink">{result.ritualTitle}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-ink/90">{result.description}</p>
            <p className="mt-2.5 text-xs text-rosefx">{result.gentlePrompt}</p>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
              <Music className="h-3.5 w-3.5" />
              {result.musicVibe}
            </p>
            <button
              type="button"
              onClick={() => {
                sendChatMessage({
                  type: 'text',
                  text: `✨ ${result.ritualTitle}\n${result.description}\n${result.gentlePrompt}`
                });
                setActiveModal(null);
              }}
              className="btn-aurora mt-4 w-full rounded-full py-2 text-xs font-semibold"
            >
              {t.modals.shareToChat}
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};

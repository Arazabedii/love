import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Feather, Sparkles, Wind, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { reframeGently } from '../services/gemini';
import { SPATIAL_EASE } from './GlassUI';
import { MotionSticker } from './MotionStickers';

export const SoftLandingModal: React.FC = () => {
  const { lang, t, sendSoftLanding, setActiveModal } = useLove();
  const [selected, setSelected] = useState(t.modals.branches[0]);
  const [draft, setDraft] = useState('');
  const [options, setOptions] = useState<string[]>([]);
  const [aiSource, setAiSource] = useState<'gemini' | 'offline' | null>(null);
  const [reframing, setReframing] = useState(false);
  const [breathing, setBreathing] = useState(false);
  const [phase, setPhase] = useState<'inhale' | 'hold' | 'exhale'>('inhale');

  useEffect(() => {
    if (!breathing) return;
    let i = 0;
    const tick = () => {
      const m = i % 3;
      setPhase(m === 0 ? 'inhale' : m === 1 ? 'hold' : 'exhale');
      i++;
    };
    tick();
    const iv = window.setInterval(tick, 3200);
    const end = window.setTimeout(() => setBreathing(false), 20000);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(end);
    };
  }, [breathing]);

  const handleReframe = async () => {
    if (!draft.trim()) return;
    setReframing(true);
    try {
      const res = await reframeGently(draft, lang);
      setOptions(res.options);
      setAiSource(res.source);
    } finally {
      setReframing(false);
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
        className="glass-strong max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[32px] p-6 sm:rounded-[32px]"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <MotionSticker name="calm" size={32} />
            <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">{t.modals.softTitle}</h2>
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

        {/* Breathing Reset */}
        <div className="surface-inset mt-4 flex items-center justify-between rounded-2xl p-3.5">
          <div className="flex items-center gap-3">
            <motion.div
              animate={breathing ? { scale: phase === 'exhale' ? 0.85 : 1.25 } : { scale: 1 }}
              transition={{ duration: 3, ease: 'easeInOut' }}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-rosefx to-violetfx text-white shadow-glow"
            >
              <Wind className="h-4 w-4" />
            </motion.div>
            <span className="text-xs font-semibold text-ink">
              {breathing ? t.modals[phase] : t.modals.breathe}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBreathing((b) => !b)}
            className="surface-chip rounded-full px-3 py-1 text-xs font-medium text-ink"
          >
            {breathing ? 'Stop' : 'Start'}
          </button>
        </div>

        <div className="mt-4 space-y-2">
          {t.modals.branches.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setSelected(b)}
              className={`flex w-full items-center gap-2.5 rounded-2xl border px-4 py-3 text-start text-sm transition ${
                selected === b
                  ? 'border-rosefx/50 bg-rosefx/15 text-ink'
                  : 'surface-chip text-muted hover:text-ink'
              }`}
            >
              <Feather className="h-4 w-4 shrink-0 text-rosefx" />
              <span>{b}</span>
            </button>
          ))}
        </div>

        <div className="surface-inset mt-5 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink">{t.modals.reframerTitle}</p>
            {aiSource && (
              <span className="rounded-full bg-rosefx/15 px-2 py-0.5 text-[9px] font-semibold text-rosefx">
                {aiSource === 'gemini' ? `✦ ${t.home.aiLive}` : t.home.aiOffline}
              </span>
            )}
          </div>
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t.modals.reframerPlaceholder}
            className="glass-input mt-2 w-full resize-none rounded-xl p-3 text-sm"
          />
          <button
            type="button"
            onClick={() => void handleReframe()}
            disabled={reframing || !draft.trim()}
            className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-violetfx/40 bg-violetfx/15 px-3.5 py-1.5 text-xs font-semibold text-ink"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {t.modals.reframeBtn}
          </button>
          {options.map((opt, idx) => (
            <div key={idx} className="surface-chip mt-2 rounded-xl p-3 text-xs text-ink">
              <p>{opt}</p>
              <button
                type="button"
                onClick={() => setSelected(opt)}
                className="mt-1.5 text-[11px] font-semibold text-rosefx underline"
              >
                {t.modals.useRewrite}
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            sendSoftLanding(selected, options.includes(selected));
            setActiveModal(null);
          }}
          className="btn-aurora mt-5 w-full rounded-full py-3 text-sm font-semibold"
        >
          {t.modals.sendBranch}
        </button>
      </motion.div>
    </motion.div>
  );
};

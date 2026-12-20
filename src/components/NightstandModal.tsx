import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlarmClock, Moon, Sparkles, Sun, Volume2, VolumeX, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { padEngine, rainEngine } from '../services/audio';
import { saveLiveDoc, subscribeLiveDoc } from '../services/firebase';
import { formatGregorianDate } from '../utils/dates';
import type { NightstandState } from '../types';

export const NightstandModal: React.FC = () => {
  const { user, partner, setActiveModal, showToast, lang } = useLove();
  const [state, setState] = useState<NightstandState>({ members: {}, updatedAt: 0 });
  const [now, setNow] = useState(() => new Date());
  const [noteDraft, setNoteDraft] = useState('');
  const [wakeAt, setWakeAt] = useState('07:30');
  const [soundMode, setSoundMode] = useState<'off' | 'rain' | 'night'>('off');
  const isFa = lang === 'fa';

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!user?.spaceId) return;
    return subscribeLiveDoc<NightstandState>(user.spaceId, 'nightstand', (docData) => {
      if (docData?.members) setState(docData);
    });
  }, [user?.spaceId]);

  useEffect(() => {
    rainEngine.stop();
    padEngine.stop();
    if (soundMode === 'rain') {
      rainEngine.start();
    } else if (soundMode === 'night') {
      padEngine.start();
    }
    return () => {
      rainEngine.stop();
      padEngine.stop();
    };
  }, [soundMode]);

  if (!user) return null;

  const myState = state.members[user.uid];
  const partnerState = partner ? state.members[partner.uid] : undefined;
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');

  const saveMyState = async (patch: { sleeping?: boolean; morningNote?: string; wakeAt?: string }) => {
    const next: NightstandState = {
      members: {
        ...state.members,
        [user.uid]: {
          sleeping: patch.sleeping ?? myState?.sleeping ?? true,
          morningNote: patch.morningNote !== undefined ? patch.morningNote : myState?.morningNote,
          wakeAt: patch.wakeAt !== undefined ? patch.wakeAt : wakeAt,
          updatedAt: Date.now()
        }
      },
      updatedAt: Date.now()
    };
    setState(next);
    await saveLiveDoc(user.spaceId!, 'nightstand', next as unknown as Record<string, unknown>);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] flex flex-col items-center justify-between bg-[#050508] px-6 py-8 text-white"
      data-testid="nightstand-modal"
    >
      {/* Subtle Breathing Partner Glow */}
      <motion.div
        animate={{
          scale: partnerState?.sleeping ? [1, 1.18, 1] : [1, 1.06, 1],
          opacity: partnerState?.sleeping ? [0.22, 0.42, 0.22] : [0.1, 0.18, 0.1]
        }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute top-1/3 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(232,106,141,0.35),rgba(138,107,232,0.18)_55%,transparent_72%)] blur-2xl"
      />

      <div className="relative z-10 flex w-full max-w-md items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/60">
          <Moon className="h-3.5 w-3.5 text-violet-300" />
          {partnerState?.sleeping
            ? isFa
              ? `${partner?.displayName || 'پارتنر'} هم در حالت خواب است`
              : `${partner?.displayName || 'Partner'} is sleeping nearby`
            : isFa
            ? 'حالت شب‌خواب Halo'
            : 'Halo Nightstand'}
        </span>
        <button
          type="button"
          onClick={() => setActiveModal(null)}
          aria-label="Close"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/75 hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Giant OLED Minimal Clock */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <p dir="ltr" className="font-display text-7xl font-light tracking-tight tabular-nums text-white/95 sm:text-8xl">
          {hh}:{mm}
        </p>
        <p className="mt-2 text-xs uppercase tracking-[0.2em] text-white/45">
          {formatGregorianDate(now, lang, 'full')}
        </p>

        {/* Partner Morning Wake-Up Note */}
        {partnerState?.morningNote && (
          <div className="mt-7 max-w-sm rounded-3xl border border-rose-300/20 bg-white/[0.04] px-5 py-4 backdrop-blur-md">
            <p className="mb-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-widest text-amber-200/80">
              <Sun className="h-3 w-3" />
              {isFa ? `یادداشت صبح‌بخیر ${partner?.displayName || ''}` : `Morning Note from ${partner?.displayName || 'Partner'}`}
            </p>
            <p className="text-sm leading-relaxed text-white/85">“{partnerState.morningNote}”</p>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="relative z-10 w-full max-w-md space-y-3">
        {/* Ambient Sound Pills */}
        <div className="flex items-center justify-center gap-2">
          {(
            [
              { id: 'off', label: isFa ? 'بی‌صدا' : 'Quiet', icon: VolumeX },
              { id: 'rain', label: isFa ? 'باران' : 'Rain', icon: Volume2 },
              { id: 'night', label: isFa ? 'نسیم شب' : 'Night', icon: Moon }
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSoundMode(id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                soundMode === id
                  ? 'bg-rose-400/25 text-rose-100 ring-1 ring-rose-300/40'
                  : 'border border-white/10 bg-white/5 text-white/55 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Wake-Up Note Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!noteDraft.trim()) return;
            void saveMyState({ morningNote: noteDraft.trim(), wakeAt, sleeping: true });
            setNoteDraft('');
            showToast(isFa ? 'یادداشت صبح‌بخیر ذخیره شد 🌙' : 'Morning wake-up note saved 🌙');
          }}
          className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-2"
        >
          <input
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder={isFa ? 'یادداشت صبح‌بخیر برای بیدار شدنش…' : 'Leave a morning wake-up note…'}
            className="min-w-0 flex-1 bg-transparent px-2 text-xs text-white placeholder-white/40 outline-none"
          />
          <input
            type="time"
            value={wakeAt}
            onChange={(e) => setWakeAt(e.target.value)}
            dir="ltr"
            className="w-20 rounded-xl border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-white/80 outline-none"
          />
          <button
            type="submit"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-rose-400/25 px-3 text-xs font-semibold text-rose-100 hover:bg-rose-400/35"
          >
            <Sparkles className="h-3 w-3" />
            {isFa ? 'ذخیره' : 'Save'}
          </button>
        </form>

        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void saveMyState({ sleeping: !(myState?.sleeping ?? false), wakeAt })}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-white/80 hover:bg-white/10"
          >
            <AlarmClock className="h-3.5 w-3.5 text-amber-200" />
            {myState?.sleeping
              ? isFa
                ? 'بیدار شدم ☀️'
                : 'I’m Awake ☀️'
              : isFa
              ? 'شروع خواب دونفره 🌙'
              : 'Sleep Together 🌙'}
          </button>
        </div>
      </div>
    </motion.div>
  );
};

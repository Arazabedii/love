import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AtSign, Check, LogOut, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { checkUsernameAvailable, claimUsername, isValidUsername, normalizeUsername } from '../services/firebase';
import { AvatarOrb, SPATIAL_EASE } from './GlassUI';
import { BorderBeam, MagneticButton } from './MotionPrimitives';
import { MotionSticker } from './MotionStickers';
import { ThemeLangControls } from './ThemeLangControls';

export const UsernameSetupView: React.FC = () => {
  const { t, user, setUser, signOut } = useLove();
  const [name, setName] = useState(user?.displayName || '');
  const [handle, setHandle] = useState('');
  const [status, setStatus] = useState<'idle' | 'invalid' | 'checking' | 'available' | 'taken'>('idle');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const clean = normalizeUsername(handle);
    if (!clean) {
      setStatus('idle');
      return;
    }
    if (!isValidUsername(clean)) {
      setStatus('invalid');
      return;
    }
    setStatus('checking');
    let alive = true;
    const timer = window.setTimeout(async () => {
      const ok = await checkUsernameAvailable(clean);
      if (alive) setStatus(ok ? 'available' : 'taken');
    }, 280);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [handle]);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== 'available' && status !== 'idle') return;
    setBusy(true);
    try {
      const res = await claimUsername(user, handle, name);
      if (res.profile) {
        setUser(res.profile);
      } else if (res.error === 'checkTaken') {
        setStatus('taken');
      } else {
        setStatus('invalid');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-center px-4 py-8 pt-safe pb-safe">
      <div className="fixed end-4 top-4 z-30 pt-safe">
        <ThemeLangControls compact align="end" />
      </div>
      <div className="border-beam-wrap w-full max-w-md rounded-[28px]">
        <BorderBeam />
        <motion.form
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: SPATIAL_EASE }}
          onSubmit={handleSave}
          className="glass-strong w-full rounded-[28px] p-7"
        >
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <AvatarOrb name={name || user.displayName} photoUrl={user.photoUrl} gradient={user.avatarGradient} size="lg" />
              <MotionSticker name="aiSpark" size={26} className="absolute -bottom-1 -end-1" />
            </div>
            <h1 className="mt-4 font-display text-3xl font-semibold text-ink">{t.username.title}</h1>
          </div>

        <div className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">{t.username.nameLabel}</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted">{t.username.label}</label>
            <div className="relative">
              <AtSign className="absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                required
                dir="ltr"
                value={handle}
                onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/^@+/, ''))}
                placeholder={t.username.placeholder}
                autoCapitalize="none"
                autoCorrect="off"
                className="glass-input w-full rounded-2xl pe-10 ps-10 py-2.5 text-sm"
              />
              {status === 'available' && (
                <Check className="absolute end-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mintfx" />
              )}
              {(status === 'taken' || status === 'invalid') && (
                <X className="absolute end-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-rosefx" />
              )}
            </div>
            {status !== 'idle' && status !== 'checking' && (
              <p
                className={`mt-1.5 text-xs ${
                  status === 'available' ? 'text-mintfx' : 'text-rosefx'
                }`}
              >
                {status === 'available'
                  ? t.username.checkAvailable
                  : status === 'taken'
                  ? t.username.checkTaken
                  : t.username.checkInvalid}
              </p>
            )}
          </div>

          <MagneticButton className="w-full" strength={4}>
            <button
              type="submit"
              disabled={busy || status !== 'available'}
              className="btn-aurora w-full rounded-2xl py-3 text-sm font-semibold"
            >
              {t.username.saveBtn}
            </button>
          </MagneticButton>

          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs text-muted hover:text-ink"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{t.modals.signOut}</span>
          </button>
        </div>
      </motion.form>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { signInWithEmail, signInWithGoogle, signUpWithEmail } from '../services/firebase';
import { SpatialScene3D } from './SpatialScene3D';
import { HaloMark, SPATIAL_EASE } from './GlassUI';
import { BlurFade, BorderBeam, MagneticButton, SpotlightCard } from './MotionPrimitives';
import { MotionSticker } from './MotionStickers';
import { ThemeLangControls } from './ThemeLangControls';

export const AuthView: React.FC = () => {
  const { lang, t, theme, sceneModel, setUser, showToast } = useLove();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await signInWithGoogle();
      if (res.error) {
        if (res.error === 'googleLocalHint') {
          showToast(t.auth.googleLocalHint);
        } else {
          setError(t.auth[res.error as keyof typeof t.auth] || t.auth.errGoogle);
        }
      } else if (res.user) {
        setUser(res.user);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res =
        mode === 'signup'
          ? await signUpWithEmail(email, password, displayName, lang)
          : await signInWithEmail(email, password);
      if (res.error) {
        setError(t.auth[res.error as keyof typeof t.auth] || t.auth.errInvalid);
      } else if (res.user) {
        setUser(res.user);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative z-10 flex min-h-[100dvh] flex-col px-4 py-5 pt-safe pb-safe sm:px-8">
      {/* Minimal Top Bar */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <HaloMark size={34} />
          <span className="font-display text-xl font-semibold tracking-[0.14em] text-ink">
            {t.appName}
          </span>
        </div>

        <ThemeLangControls compact align="end" />
      </header>

      {/* Ultra-Clean Split Spatial Showcase */}
      <main className="mx-auto my-auto grid w-full max-w-6xl grid-cols-1 items-center gap-6 py-6 lg:grid-cols-12 lg:gap-10">
        {/* Left — Iconic 3D Crystal + Editorial Wordmark + 3 Animated Stickers (Zero Filler Prose) */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: SPATIAL_EASE }}
          className="flex flex-col items-center text-center lg:col-span-6"
        >
          <div className="relative w-full max-w-sm sm:max-w-md">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(closest-side,rgb(var(--c-rose)/0.22),rgb(var(--c-violet)/0.1)_55%,transparent_100%)] blur-2xl"
            />
            <SpatialScene3D
              mood="inLove"
              theme={theme}
              model={sceneModel}
              showSwitcher={false}
              height={295}
            />
          </div>

          <h1 className="mt-1 font-display text-5xl font-bold tracking-[0.16em] text-aurora sm:text-6xl">
            {t.appName}
          </h1>
          <p className="mt-1.5 text-xs font-medium tracking-wide text-muted sm:text-sm">
            {t.tagline}
          </p>

          {/* Floating Animated Sticker Trio */}
          <BlurFade delay={0.14} className="mt-5 flex items-center justify-center gap-3">
            {([
              { name: 'inLove' as const, label: t.nav.home },
              { name: 'letter' as const, label: t.nav.letters },
              { name: 'aiSpark' as const, label: 'AI' }
            ]).map((item, idx) => (
              <motion.div
                key={item.name}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16 + idx * 0.08, type: 'spring', stiffness: 320, damping: 22 }}
                whileHover={{ y: -4 }}
                className="glass-panel flex items-center gap-2 rounded-full px-3.5 py-2 shadow-card"
              >
                <MotionSticker name={item.name} size={28} />
                <span className="text-[11px] font-semibold text-ink">{item.label}</span>
              </motion.div>
            ))}
          </BlurFade>
        </motion.section>

        {/* Right — Sleek BorderBeam Glass Auth Card */}
        <BlurFade delay={0.08} className="mx-auto w-full max-w-md lg:col-span-6 lg:ms-auto lg:me-0">
          <div className="border-beam-wrap rounded-[30px]">
            <BorderBeam />
            <SpotlightCard className="glass-strong rounded-[30px] p-6 sm:p-8">
              <MagneticButton className="w-full" strength={4}>
                <button
                  type="button"
                  onClick={() => void handleGoogle()}
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-card transition hover:bg-slate-50 disabled:opacity-50"
                >
                  <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.1A12 12 0 0 0 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.26a12 12 0 0 0 0 10.78l4.01-3.1z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.26 6.61l4.01 3.1C6.22 6.86 8.87 4.75 12 4.75z"
                    />
                  </svg>
                  <span>{t.auth.googleBtn}</span>
                </button>
              </MagneticButton>

              <div className="my-5 flex items-center gap-3 text-[11px] text-muted">
                <span className="h-px flex-1 border-t theme-divider" />
                <span>{t.auth.orEmail}</span>
                <span className="h-px flex-1 border-t theme-divider" />
              </div>

              <div className="surface-inset mb-5 grid grid-cols-2 gap-1 rounded-2xl p-1 text-xs font-semibold">
                {(['signin', 'signup'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setMode(tab);
                      setError(null);
                    }}
                    className={`rounded-xl py-2 transition ${
                      mode === tab ? 'pill-active' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {tab === 'signin' ? t.auth.signInTab : t.auth.signUpTab}
                  </button>
                ))}
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                {mode === 'signup' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">{t.auth.displayName}</label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">{t.auth.email}</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoCapitalize="none"
                    className="glass-input w-full rounded-2xl px-4 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">{t.auth.password}</label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="glass-input w-full rounded-2xl pe-11 ps-4 py-2.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((s) => !s)}
                      aria-label="Toggle password"
                      className="absolute inset-y-0 end-0 flex items-center px-3.5 text-muted hover:text-ink"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p className="rounded-xl border border-rosefx/35 bg-rosefx/10 px-3 py-2 text-xs text-rosefx">
                    {error}
                  </p>
                )}

                <MagneticButton className="w-full" strength={4}>
                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-aurora w-full rounded-2xl py-3 text-sm font-semibold"
                  >
                    {mode === 'signin' ? t.auth.signInBtn : t.auth.signUpBtn}
                  </button>
                </MagneticButton>
              </form>
            </SpotlightCard>
          </div>
        </BlurFade>
      </main>
    </div>
  );
};

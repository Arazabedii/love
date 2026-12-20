import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Delete, Fingerprint } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { playCrystalTap } from '../services/audio';
import { hasBiometricEnabled, verifyBiometricUnlock } from '../services/biometrics';
import { HaloMark } from './GlassUI';

export const PIN_HASH_KEY = 'halo_privacy_pin_hash';
export const PRIVACY_BLUR_KEY = 'halo_privacy_blur';

export async function hashPin(pin: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`halo-pin:${pin}`));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `fb:${pin}`;
}

export function hasPrivacyPin(): boolean {
  try {
    return Boolean(localStorage.getItem(PIN_HASH_KEY));
  } catch {
    return false;
  }
}

export function isPrivacyBlurEnabled(): boolean {
  try {
    return localStorage.getItem(PRIVACY_BLUR_KEY) === '1';
  } catch {
    return false;
  }
}

export const PrivacyLockOverlay: React.FC = () => {
  const { t, user } = useLove();
  const [locked, setLocked] = useState<boolean>(() => hasPrivacyPin() || hasBiometricEnabled());
  const [bioReady, setBioReady] = useState<boolean>(() => hasBiometricEnabled());
  const [shielded, setShielded] = useState(false);
  const [pin, setPin] = useState('');
  const [wrong, setWrong] = useState(false);

  // Sync lock state when PIN or Biometrics is added/removed
  useEffect(() => {
    const onChange = () => {
      setBioReady(hasBiometricEnabled());
      if (!hasPrivacyPin() && !hasBiometricEnabled()) setLocked(false);
    };
    window.addEventListener('halo-privacy-changed', onChange);
    return () => window.removeEventListener('halo-privacy-changed', onChange);
  }, []);

  const handleBiometric = async () => {
    const ok = await verifyBiometricUnlock();
    if (ok) {
      playCrystalTap();
      setLocked(false);
    }
  };

  // Optional Tab-Switch Privacy Shield blur
  useEffect(() => {
    const updateShield = () => {
      const enabled = isPrivacyBlurEnabled();
      setShielded(enabled && document.hidden);
    };
    const onBlur = () => {
      if (isPrivacyBlurEnabled()) setShielded(true);
    };
    const onFocus = () => setShielded(false);
    document.addEventListener('visibilitychange', updateShield);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', updateShield);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const verify = async (candidate: string) => {
    const stored = localStorage.getItem(PIN_HASH_KEY);
    if (!stored) {
      setLocked(false);
      return;
    }
    const hashed = await hashPin(candidate);
    if (hashed === stored) {
      playCrystalTap();
      setPin('');
      setWrong(false);
      setLocked(false);
    } else {
      setWrong(true);
      setPin('');
      window.setTimeout(() => setWrong(false), 600);
    }
  };

  const pressDigit = (d: string) => {
    if (pin.length >= 4) return;
    playCrystalTap();
    const next = pin + d;
    setPin(next);
    if (next.length === 4) {
      void verify(next);
    }
  };

  if (!user) return null;

  if (locked) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-canvas/95 p-6 backdrop-blur-xl">
        <HaloMark size={48} />
        <h2 className="mt-4 font-display text-2xl font-semibold text-ink">
          {t.halo.pinUnlockTitle}
        </h2>

        <motion.div
          animate={wrong ? { x: [-8, 8, -6, 6, 0] } : { x: 0 }}
          transition={{ duration: 0.3 }}
          className="mt-6 flex items-center gap-3.5"
        >
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-3.5 w-3.5 rounded-full transition ${
                i < pin.length
                  ? 'bg-gradient-to-br from-rosefx to-violetfx shadow-glow scale-110'
                  : 'border border-muted/50 bg-transparent'
              }`}
            />
          ))}
        </motion.div>

        {wrong && <p className="mt-3 text-xs font-medium text-rosefx">{t.halo.pinWrong}</p>}

        <div dir="ltr" className="mt-8 grid grid-cols-3 gap-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((key, idx) =>
            key === '' ? (
              <div key={idx} />
            ) : key === 'del' ? (
              <button
                key={idx}
                type="button"
                onClick={() => setPin((p) => p.slice(0, -1))}
                aria-label="Delete"
                className="surface-chip flex h-16 w-16 items-center justify-center rounded-full text-ink"
              >
                <Delete className="h-5 w-5" />
              </button>
            ) : (
              <button
                key={idx}
                type="button"
                onClick={() => pressDigit(key)}
                className="glass-panel flex h-16 w-16 items-center justify-center rounded-full font-display text-2xl font-semibold text-ink transition active:scale-95 hover:border-rosefx/50"
              >
                {key}
              </button>
            )
          )}
        </div>

        {bioReady && (
          <button
            type="button"
            onClick={() => void handleBiometric()}
            className="btn-aurora mt-6 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-semibold"
          >
            <Fingerprint className="h-4 w-4" />
            <span>{t.halo.bioUnlockBtn}</span>
          </button>
        )}
      </div>
    );
  }

  if (shielded) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[95] flex flex-col items-center justify-center bg-canvas/85 backdrop-blur-2xl"
      >
        <HaloMark size={48} />
        <p className="mt-3 font-display text-xl font-semibold tracking-[0.14em] text-ink">
          {t.appName}
        </p>
      </div>
    );
  }

  return null;
};

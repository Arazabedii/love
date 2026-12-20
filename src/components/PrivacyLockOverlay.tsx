import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Delete, Fingerprint, LogOut } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { playCrystalTap } from '../services/audio';
import { hasBiometricEnabled, verifyBiometricUnlock } from '../services/biometrics';
import { HaloMark } from './GlassUI';

export const PIN_HASH_KEY = 'halo_privacy_pin_hash';
export const PIN_SALT_KEY = 'halo_privacy_pin_salt';
export const PRIVACY_BLUR_KEY = 'halo_privacy_blur';

const PIN_PBKDF2_PREFIX = 'PBKDF2:';
const PIN_PBKDF2_ITERS = 150_000;
const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getOrCreatePinSalt(): string {
  try {
    const existing = localStorage.getItem(PIN_SALT_KEY);
    if (existing && existing.length >= 16) return existing;
    const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
    localStorage.setItem(PIN_SALT_KEY, salt);
    return salt;
  } catch {
    return '';
  }
}

/**
 * Hardened PIN hashing via PBKDF2-SHA256 (150k iterations + per-device random salt).
 * Throws if Web Crypto is unavailable (no weak plaintext fallback).
 */
export async function hashPin(pin: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Secure Web Crypto API is required for Privacy PIN.');
  }
  const salt = getOrCreatePinSalt();
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(`halo-pin-v2:${salt}`),
      iterations: PIN_PBKDF2_ITERS,
      hash: 'SHA-256'
    },
    baseKey,
    256
  );
  return `${PIN_PBKDF2_PREFIX}${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyLegacySha256(pin: string, storedHex: string): Promise<boolean> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return false;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`halo-pin:${pin}`));
  return bytesToHex(new Uint8Array(buf)) === storedHex;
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
  const { t, user, signOut } = useLove();
  const [locked, setLocked] = useState<boolean>(() => hasPrivacyPin() || hasBiometricEnabled());
  const [bioReady, setBioReady] = useState<boolean>(() => hasBiometricEnabled());
  const [shielded, setShielded] = useState(false);
  const [pin, setPin] = useState('');
  const [wrong, setWrong] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    const onChange = () => {
      setBioReady(hasBiometricEnabled());
      if (!hasPrivacyPin() && !hasBiometricEnabled()) setLocked(false);
    };
    window.addEventListener('halo-privacy-changed', onChange);
    return () => window.removeEventListener('halo-privacy-changed', onChange);
  }, []);

  useEffect(() => {
    if (!lockoutUntil) {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
      setRemainingSec(rem);
      if (rem === 0) {
        setLockoutUntil(0);
        setAttempts(0);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [lockoutUntil]);

  const handleBiometric = async () => {
    if (remainingSec > 0) return;
    const ok = await verifyBiometricUnlock();
    if (ok) {
      playCrystalTap();
      setAttempts(0);
      setLocked(false);
    }
  };

  useEffect(() => {
    const updateShield = () => {
      setShielded(isPrivacyBlurEnabled() && document.hidden);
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
    if (remainingSec > 0) return;
    const stored = localStorage.getItem(PIN_HASH_KEY);
    if (!stored) {
      setLocked(false);
      return;
    }

    let ok = false;
    try {
      if (stored.startsWith(PIN_PBKDF2_PREFIX)) {
        ok = (await hashPin(candidate)) === stored;
      } else {
        // Transparently upgrade legacy SHA-256 hash to salted PBKDF2 on successful unlock
        ok = await verifyLegacySha256(candidate, stored);
        if (ok) {
          const upgraded = await hashPin(candidate);
          localStorage.setItem(PIN_HASH_KEY, upgraded);
        }
      }
    } catch {
      ok = false;
    }

    if (ok) {
      playCrystalTap();
      setPin('');
      setWrong(false);
      setAttempts(0);
      setLocked(false);
    } else {
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      setWrong(true);
      setPin('');
      if (nextAttempts >= MAX_PIN_ATTEMPTS) {
        setLockoutUntil(Date.now() + LOCKOUT_MS);
      }
      window.setTimeout(() => setWrong(false), 600);
    }
  };

  const pressDigit = (d: string) => {
    if (pin.length >= 4 || remainingSec > 0) return;
    playCrystalTap();
    const next = pin + d;
    setPin(next);
    if (next.length === 4) {
      void verify(next);
    }
  };

  const handleForgotPin = async () => {
    try {
      localStorage.removeItem(PIN_HASH_KEY);
      localStorage.removeItem(PIN_SALT_KEY);
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event('halo-privacy-changed'));
    setLocked(false);
    await signOut();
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

        {remainingSec > 0 ? (
          <p className="mt-3 text-xs font-medium text-rosefx">
            Too many attempts · try again in {remainingSec}s
          </p>
        ) : wrong ? (
          <p className="mt-3 text-xs font-medium text-rosefx">
            {t.halo.pinWrong} ({Math.max(0, MAX_PIN_ATTEMPTS - attempts)} left)
          </p>
        ) : null}

        <div dir="ltr" className="mt-8 grid grid-cols-3 gap-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((key, idx) =>
            key === '' ? (
              <div key={idx} />
            ) : key === 'del' ? (
              <button
                key={idx}
                type="button"
                disabled={remainingSec > 0}
                onClick={() => setPin((p) => p.slice(0, -1))}
                aria-label="Delete"
                className="surface-chip flex h-16 w-16 items-center justify-center rounded-full text-ink disabled:opacity-40"
              >
                <Delete className="h-5 w-5" />
              </button>
            ) : (
              <button
                key={idx}
                type="button"
                disabled={remainingSec > 0}
                onClick={() => pressDigit(key)}
                className="glass-panel flex h-16 w-16 items-center justify-center rounded-full font-display text-2xl font-semibold text-ink transition active:scale-95 hover:border-rosefx/50 disabled:opacity-40"
              >
                {key}
              </button>
            )
          )}
        </div>

        {bioReady && (
          <button
            type="button"
            disabled={remainingSec > 0}
            onClick={() => void handleBiometric()}
            className="btn-aurora mt-6 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-semibold disabled:opacity-40"
          >
            <Fingerprint className="h-4 w-4" />
            <span>{t.halo.bioUnlockBtn}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleForgotPin()}
          className="mt-5 inline-flex items-center gap-1.5 text-[11px] font-medium text-muted hover:text-rosefx transition"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Forgot PIN? Sign out</span>
        </button>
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

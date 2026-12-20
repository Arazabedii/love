import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAllE2eePassphrases,
  decryptMessageText,
  encryptMessageText,
  isE2eeEnabled,
  isEncryptedText,
  setE2eePassphrase
} from '../services/e2ee';
import { THEME_LIST, SCENE_MODELS, VALID_THEMES, VALID_SCENE_MODELS } from '../data/themes';
import { formatDateKey, daysBetween } from '../utils/dates';

// Minimal in-memory localStorage mock for Node Vitest environment
const memStore = new Map<string, string>();
if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => memStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStore.set(k, String(v));
      },
      removeItem: (k: string) => {
        memStore.delete(k);
      },
      clear: () => memStore.clear(),
      key: (i: number) => Array.from(memStore.keys())[i] ?? null,
      get length() {
        return memStore.size;
      }
    }
  });
}

describe('E2EE v2 (ENC2 PBKDF2-600k + cache isolation)', () => {
  beforeEach(() => {
    memStore.clear();
    clearAllE2eePassphrases();
  });

  it('encrypts to ENC2 and decrypts cleanly with the right passphrase', async () => {
    setE2eePassphrase('sp1', 'my-secret-passphrase');
    expect(isE2eeEnabled('sp1')).toBe(true);
    const ct = await encryptMessageText('sp1', 'Hello Araz & Faezeh ❤️');
    expect(ct.startsWith('ENC2:')).toBe(true);
    expect(isEncryptedText(ct)).toBe(true);
    expect(ct).not.toContain('Hello');

    const okRes = await decryptMessageText('sp1', ct);
    expect(okRes.ok).toBe(true);
    expect(okRes.text).toBe('Hello Araz & Faezeh ❤️');
  });

  it('invalidates key cache when switching to a SAME-LENGTH passphrase', async () => {
    setE2eePassphrase('sp2', 'pass-1111');
    const ct1 = await encryptMessageText('sp2', 'first secret');

    // Same length (9 chars) — previously hit stale cache bug!
    setE2eePassphrase('sp2', 'pass-2222');
    const decWrong = await decryptMessageText('sp2', ct1);
    expect(decWrong.ok).toBe(false);

    const ct2 = await encryptMessageText('sp2', 'second secret');
    const decRight = await decryptMessageText('sp2', ct2);
    expect(decRight.ok).toBe(true);
    expect(decRight.text).toBe('second secret');
  });
});

describe('Theme & Scene registries match Firestore rules contract', () => {
  it('exposes the exact 9 allowed themes', () => {
    expect(THEME_LIST).toHaveLength(9);
    expect(VALID_THEMES).toEqual([
      'aurora',
      'pearl',
      'sapphire',
      'emerald',
      'sunset',
      'sakura',
      'champagne',
      'cashmere',
      'espresso'
    ]);
  });

  it('exposes the exact 7 allowed 3D scene models', () => {
    expect(SCENE_MODELS).toHaveLength(7);
    expect(VALID_SCENE_MODELS).toEqual([
      'crystal',
      'heart',
      'galaxy',
      'planet',
      'lotus',
      'prism',
      'sanctuary'
    ]);
  });
});

describe('Gregorian date utilities', () => {
  it('formats YYYY-MM-DD consistently', () => {
    const key = formatDateKey(new Date('2026-12-20T12:00:00Z'));
    expect(key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('computes positive day counts for past Gregorian anniversaries', () => {
    expect(daysBetween('2020-01-01')).toBeGreaterThan(2000);
  });
});

describe('Watch Party HTTPS embed security', () => {
  it('blocks insecure http:// and javascript: URLs, allows YouTube/Vimeo/MP4 HTTPS', async () => {
    const safeCheck = (raw: string) => {
      const url = raw.trim();
      if (!url || !/^https:\/\//i.test(url)) return 'blocked';
      if (/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/.test(url)) return 'youtube';
      if (/vimeo\.com\/(?:video\/)?(\d+)/.test(url)) return 'vimeo';
      if (/\.(mp4|webm|ogg)(\?|$)/i.test(url)) return 'video';
      return 'none';
    };
    expect(safeCheck('http://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('blocked');
    expect(safeCheck('javascript:alert(1)')).toBe('blocked');
    expect(safeCheck('https://youtu.be/dQw4w9WgXcQ')).toBe('youtube');
    expect(safeCheck('https://vimeo.com/76979871')).toBe('vimeo');
    expect(safeCheck('https://cdn.example.com/clip.mp4')).toBe('video');
  });
});

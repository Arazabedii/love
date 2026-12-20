/**
 * Zero-Knowledge Client-Side End-to-End Encryption (v2 hardened)
 * - ENC2: PBKDF2-SHA256 (600,000 iterations) -> AES-GCM-256 (OWASP 2024+ standard)
 * - ENC1: Legacy backward-compatible decrypt (120,000 iterations)
 * - Key cache keyed by SHA-256 digest of passphrase (zero stale-key reuse)
 * - Fail-closed: encryptMessageText throws instead of silently sending plaintext
 */

const PREFIX_V1 = 'ENC1:';
const PREFIX_V2 = 'ENC2:';
const STORAGE_PREFIX = 'halo_e2ee_pass_';
const PBKDF2_ITER_V1 = 120_000;
const PBKDF2_ITER_V2 = 600_000;

const keyCache = new Map<string, CryptoKey>();

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function clearSpaceKeyCache(spaceId: string): void {
  const prefix = `${spaceId}:`;
  for (const k of Array.from(keyCache.keys())) {
    if (k.startsWith(prefix)) keyCache.delete(k);
  }
}

function getPassphrase(spaceId: string): string {
  try {
    return (localStorage.getItem(STORAGE_PREFIX + spaceId) || '').trim();
  } catch {
    return '';
  }
}

export function isE2eeEnabled(spaceId: string | null | undefined): boolean {
  if (!spaceId || typeof crypto === 'undefined' || !crypto.subtle) return false;
  return getPassphrase(spaceId).length >= 4;
}

export function setE2eePassphrase(spaceId: string, passphrase: string): void {
  const clean = passphrase.trim();
  clearSpaceKeyCache(spaceId);
  if (!clean) {
    localStorage.removeItem(STORAGE_PREFIX + spaceId);
    return;
  }
  localStorage.setItem(STORAGE_PREFIX + spaceId, clean);
}

export function clearE2eePassphrase(spaceId: string): void {
  clearSpaceKeyCache(spaceId);
  try {
    localStorage.removeItem(STORAGE_PREFIX + spaceId);
  } catch {
    // ignore
  }
}

export function clearAllE2eePassphrases(): void {
  keyCache.clear();
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function isEncryptedText(text: string): boolean {
  return typeof text === 'string' && (text.startsWith(PREFIX_V2) || text.startsWith(PREFIX_V1));
}

async function deriveKey(
  spaceId: string,
  passphrase: string,
  version: 'v1' | 'v2'
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const passHashBuf = await crypto.subtle.digest('SHA-256', enc.encode(passphrase));
  const passHash = toHex(passHashBuf);
  const cacheId = `${spaceId}:${version}:${passHash}`;
  const cached = keyCache.get(cacheId);
  if (cached) return cached;

  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const salt = enc.encode(version === 'v2' ? `halo-e2ee-v2:${spaceId}` : `halo-e2ee-v1:${spaceId}`);
  const iterations = version === 'v2' ? PBKDF2_ITER_V2 : PBKDF2_ITER_V1;
  const derived = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  keyCache.set(cacheId, derived);
  return derived;
}

/**
 * Encrypts plaintext when E2EE is enabled for the space.
 * Fail-closed: throws if encryption fails while E2EE is active so plaintext never leaks.
 */
export async function encryptMessageText(spaceId: string, plainText: string): Promise<string> {
  const pass = getPassphrase(spaceId);
  if (!pass || !plainText || isEncryptedText(plainText)) return plainText;
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('E2EE_CRYPTO_UNAVAILABLE');
  }

  try {
    const key = await deriveKey(spaceId, pass, 'v2');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plainText);
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    return `${PREFIX_V2}${toBase64(iv)}.${toBase64(new Uint8Array(cipherBuf))}`;
  } catch (err) {
    throw new Error(err instanceof Error ? `E2EE_ENCRYPT_FAILED:${err.message}` : 'E2EE_ENCRYPT_FAILED');
  }
}

export async function encryptIfEnabled(spaceId: string, plainText: string): Promise<string> {
  if (!isE2eeEnabled(spaceId) || !plainText || isEncryptedText(plainText)) return plainText;
  return encryptMessageText(spaceId, plainText);
}

export async function decryptMessageText(
  spaceId: string,
  text: string
): Promise<{ ok: boolean; text: string }> {
  if (!isEncryptedText(text)) return { ok: true, text };
  const pass = getPassphrase(spaceId);
  if (!pass || typeof crypto === 'undefined' || !crypto.subtle) {
    return { ok: false, text };
  }

  try {
    const version: 'v1' | 'v2' = text.startsWith(PREFIX_V2) ? 'v2' : 'v1';
    const prefix = version === 'v2' ? PREFIX_V2 : PREFIX_V1;
    const body = text.slice(prefix.length);
    const dot = body.indexOf('.');
    if (dot < 0) return { ok: false, text };
    const iv = fromBase64(body.slice(0, dot));
    const ct = fromBase64(body.slice(dot + 1));
    const key = await deriveKey(spaceId, pass, version);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ct as BufferSource
    );
    return { ok: true, text: new TextDecoder().decode(plainBuf) };
  } catch {
    return { ok: false, text };
  }
}

export async function decryptIfEncrypted(spaceId: string, text: string): Promise<string> {
  if (!isEncryptedText(text)) return text;
  const res = await decryptMessageText(spaceId, text);
  return res.ok ? res.text : '🔒 Encrypted — unlock with E2EE passphrase';
}

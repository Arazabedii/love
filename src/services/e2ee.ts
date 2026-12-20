/**
 * Zero-Knowledge Client-Side End-to-End Encryption (Wave-2 #9)
 * PBKDF2-SHA256 (120k iterations) -> AES-GCM-256.
 * The shared passphrase stays strictly in browser localStorage and is never sent to Firestore.
 */

const PREFIX = 'ENC1:';
const STORAGE_PREFIX = 'halo_e2ee_pass_';
const PBKDF2_ITERATIONS = 120_000;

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
  keyCache.delete(spaceId);
  if (!clean) {
    localStorage.removeItem(STORAGE_PREFIX + spaceId);
    return;
  }
  localStorage.setItem(STORAGE_PREFIX + spaceId, clean);
}

export function clearE2eePassphrase(spaceId: string): void {
  keyCache.delete(spaceId);
  try {
    localStorage.removeItem(STORAGE_PREFIX + spaceId);
  } catch {
    // ignore
  }
}

export function isEncryptedText(text: string): boolean {
  return typeof text === 'string' && text.startsWith(PREFIX);
}

async function deriveKey(spaceId: string, passphrase: string): Promise<CryptoKey> {
  const cacheId = `${spaceId}:${passphrase.length}`;
  const cached = keyCache.get(cacheId);
  if (cached) return cached;

  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const salt = enc.encode(`halo-e2ee-v1:${spaceId}`);
  const derived = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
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

export async function encryptMessageText(spaceId: string, plainText: string): Promise<string> {
  const pass = getPassphrase(spaceId);
  if (!pass || !plainText || isEncryptedText(plainText)) return plainText;
  if (typeof crypto === 'undefined' || !crypto.subtle) return plainText;

  try {
    const key = await deriveKey(spaceId, pass);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plainText);
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    return `${PREFIX}${toBase64(iv)}.${toBase64(new Uint8Array(cipherBuf))}`;
  } catch {
    return plainText;
  }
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
    const body = text.slice(PREFIX.length);
    const dot = body.indexOf('.');
    if (dot < 0) return { ok: false, text };
    const iv = fromBase64(body.slice(0, dot));
    const ct = fromBase64(body.slice(dot + 1));
    const key = await deriveKey(spaceId, pass);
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

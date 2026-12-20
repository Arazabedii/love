/**
 * WebAuthn Platform Authenticator helper (FaceID / TouchID / Fingerprint / Windows Hello).
 * Works strictly on HTTPS / localhost with zero backend keys required for local unlock.
 */

const BIO_CRED_KEY = 'halo_bio_cred_id';

export function isBiometricSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get)
  );
}

export function hasBiometricEnabled(): boolean {
  try {
    return Boolean(localStorage.getItem(BIO_CRED_KEY));
  } catch {
    return false;
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64.length / 4) * 4, '=');
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function enableBiometricLock(userId: string, displayName: string): Promise<boolean> {
  if (!isBiometricSupported()) return false;
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userBytes = new TextEncoder().encode(userId.slice(0, 48));
    const rpId = typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : undefined;
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: rpId ? { name: 'Halo — Where we stay close.', id: rpId } : { name: 'Halo — Where we stay close.' },
        user: {
          id: userBytes,
          name: displayName || 'halo-user',
          displayName: displayName || 'Halo User'
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 } // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred'
        },
        timeout: 45000
      }
    })) as PublicKeyCredential | null;
    if (!cred) return false;
    localStorage.setItem(BIO_CRED_KEY, bytesToBase64Url(new Uint8Array(cred.rawId)));
    window.dispatchEvent(new Event('halo-privacy-changed'));
    return true;
  } catch {
    return false;
  }
}

export async function verifyBiometricUnlock(): Promise<boolean> {
  if (!isBiometricSupported()) return false;
  const rawId = localStorage.getItem(BIO_CRED_KEY);
  if (!rawId) return false;
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const idBytes = base64UrlToBytes(rawId);
    const idBuf = idBytes.buffer.slice(idBytes.byteOffset, idBytes.byteOffset + idBytes.byteLength) as ArrayBuffer;
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ type: 'public-key', id: idBuf }],
        userVerification: 'required',
        timeout: 45000
      }
    });
    return Boolean(assertion);
  } catch {
    return false;
  }
}

export function disableBiometricLock(): void {
  try {
    localStorage.removeItem(BIO_CRED_KEY);
    window.dispatchEvent(new Event('halo-privacy-changed'));
  } catch {
    // ignore
  }
}

import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  updateProfile,
  type Auth,
  type User as FirebaseUser
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  onSnapshot,
  writeBatch,
  type Firestore
} from 'firebase/firestore';
import { AVATAR_GRADIENTS, createInitialSpaceData } from '../data/defaults';
import { compressImageToDataUrl } from '../utils/media';
import type {
  CanvasStroke,
  ChatMessage,
  ConnectionRequest,
  FirebaseRuntimeConfig,
  Lang,
  LoveSpaceData,
  PublicUserCard,
  UserProfile
} from '../types';

const RUNTIME_FIREBASE_KEY = 'love_v2_runtime_firebase_cfg';
const LOCAL_ACCOUNTS_KEY = 'love_v2_local_accounts';
const LOCAL_USERNAMES_KEY = 'love_v2_local_usernames';
const LOCAL_REQUESTS_KEY = 'love_v2_local_requests';
const LOCAL_SESSION_UID_KEY = 'love_v2_local_session_uid';
const LOCAL_SPACE_PREFIX = 'love_v2_space_';

export function getEnvFirebaseConfig(): FirebaseRuntimeConfig | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim();
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim();
  if (!apiKey || !projectId || !authDomain) return null;
  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim() || `${projectId}.appspot.com`,
    messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined)?.trim() || '',
    appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim() || ''
  };
}

export function getSavedRuntimeFirebaseConfig(): FirebaseRuntimeConfig | null {
  try {
    const raw = localStorage.getItem(RUNTIME_FIREBASE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseRuntimeConfig>;
    if (parsed.apiKey && parsed.projectId && parsed.authDomain) {
      return {
        apiKey: parsed.apiKey.trim(),
        authDomain: parsed.authDomain.trim(),
        projectId: parsed.projectId.trim(),
        storageBucket: (parsed.storageBucket || `${parsed.projectId}.appspot.com`).trim(),
        messagingSenderId: (parsed.messagingSenderId || '').trim(),
        appId: (parsed.appId || '').trim()
      };
    }
  } catch {
    // ignore malformed json
  }
  return null;
}

export function saveRuntimeFirebaseConfig(cfg: FirebaseRuntimeConfig): void {
  localStorage.setItem(RUNTIME_FIREBASE_KEY, JSON.stringify(cfg));
}

export function clearRuntimeFirebaseConfig(): void {
  localStorage.removeItem(RUNTIME_FIREBASE_KEY);
}

/** Public Firebase Web App config for LOVE (`love-space-araz`). Safe to ship in client bundles. */
export const DEFAULT_FIREBASE_CONFIG: FirebaseRuntimeConfig = {
  apiKey: 'AIzaSyCZVKownlwwttJz-fW6jLJZkENOWEY6ORA',
  authDomain: 'love-space-araz.firebaseapp.com',
  projectId: 'love-space-araz',
  storageBucket: 'love-space-araz.firebasestorage.app',
  messagingSenderId: '544469594584',
  appId: '1:544469594584:web:7910927198eca7538802ad'
};

let activeConfig: FirebaseRuntimeConfig | null =
  getSavedRuntimeFirebaseConfig() || getEnvFirebaseConfig() || DEFAULT_FIREBASE_CONFIG;
let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return value;
}

const RECAPTCHA_V3_SITE_KEY =
  ((import.meta.env.VITE_RECAPTCHA_V3_SITE_KEY as string | undefined) || '').trim();

function initFirebaseIfNeeded(): void {
  if (!activeConfig) return;
  try {
    if (!app) {
      const existing = getApps()[0];
      app = existing || initializeApp(activeConfig);
      if (typeof window !== 'undefined' && RECAPTCHA_V3_SITE_KEY) {
        void import('firebase/app-check')
          .then(({ initializeAppCheck, ReCaptchaV3Provider }) => {
            if (!app) return;
            try {
              initializeAppCheck(app, {
                provider: new ReCaptchaV3Provider(RECAPTCHA_V3_SITE_KEY),
                isTokenAutoRefreshEnabled: true
              });
            } catch {
              // already initialized
            }
          })
          .catch(() => undefined);
      }
      auth = getAuth(app);
      try {
        db = initializeFirestore(app, {
          ignoreUndefinedProperties: true,
          localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
        });
      } catch {
        try {
          db = initializeFirestore(app, { ignoreUndefinedProperties: true });
        } catch {
          db = getFirestore(app);
        }
      }
    }
  } catch {
    app = null;
    auth = null;
    db = null;
  }
}

initFirebaseIfNeeded();

export function isFirebaseReady(): boolean {
  return Boolean(app && auth && db);
}

export function getActiveFirebaseProjectId(): string | null {
  return activeConfig?.projectId || null;
}

export function getActiveFirebaseApp(): FirebaseApp | null {
  return app;
}

export async function reloadFirebaseWithConfig(cfg: FirebaseRuntimeConfig | null): Promise<void> {
  if (app) {
    try {
      await deleteApp(app);
    } catch {
      // ignore
    }
  }
  app = null;
  auth = null;
  db = null;
  activeConfig = cfg || getEnvFirebaseConfig() || DEFAULT_FIREBASE_CONFIG;
  if (cfg) saveRuntimeFirebaseConfig(cfg);
  else clearRuntimeFirebaseConfig();
  initFirebaseIfNeeded();
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9._]/g, '');
}

export function isValidUsername(raw: string): boolean {
  const clean = normalizeUsername(raw);
  return /^[a-z0-9][a-z0-9._]{1,22}[a-z0-9]$/.test(clean) && clean.length >= 3;
}

export function buildDeterministicSpaceId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

function randomGradient(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) sum += seed.charCodeAt(i);
  return AVATAR_GRADIENTS[sum % AVATAR_GRADIENTS.length];
}

/* -------------------- Local Private Account Storage (fallback) -------------------- */
interface LocalAuthRecord {
  uid: string;
  email: string;
  passwordHash: string;
  salt: string;
  profile: UserProfile;
}

async function sha256(str: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function readLocalAccounts(): Record<string, LocalAuthRecord> {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_ACCOUNTS_KEY) || '{}') as Record<string, LocalAuthRecord>;
  } catch {
    return {};
  }
}

function writeLocalAccounts(map: Record<string, LocalAuthRecord>): void {
  localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(map));
}

function readLocalUsernames(): Record<string, PublicUserCard> {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_USERNAMES_KEY) || '{}') as Record<string, PublicUserCard>;
  } catch {
    return {};
  }
}

function writeLocalUsernames(map: Record<string, PublicUserCard>): void {
  localStorage.setItem(LOCAL_USERNAMES_KEY, JSON.stringify(map));
}

function readLocalRequests(): ConnectionRequest[] {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_REQUESTS_KEY) || '[]') as ConnectionRequest[];
  } catch {
    return [];
  }
}

function writeLocalRequests(reqs: ConnectionRequest[]): void {
  localStorage.setItem(LOCAL_REQUESTS_KEY, JSON.stringify(reqs));
  window.dispatchEvent(new Event('love-local-requests'));
}

function readLocalSpace(spaceId: string): LoveSpaceData | null {
  try {
    const raw = localStorage.getItem(LOCAL_SPACE_PREFIX + spaceId);
    return raw ? (JSON.parse(raw) as LoveSpaceData) : null;
  } catch {
    return null;
  }
}

function writeLocalSpace(spaceId: string, data: LoveSpaceData): void {
  localStorage.setItem(LOCAL_SPACE_PREFIX + spaceId, JSON.stringify(data));
}

/* -------------------- Authentication -------------------- */
export async function checkRedirectAuthResult(): Promise<FirebaseUser | null> {
  if (!auth) return null;
  try {
    const res = await getRedirectResult(auth);
    return res?.user || null;
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<{ user?: UserProfile; needsUsername?: boolean; error?: string }> {
  if (!isFirebaseReady() || !auth || !db) {
    return { error: 'googleLocalHint' };
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    const profile = await fetchOrCreateCloudUserStub(cred.user);
    return { user: profile, needsUsername: !profile.username };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return {};
    }
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      try {
        await signInWithRedirect(auth, provider);
        return {};
      } catch (redirErr: unknown) {
        const redirCode = (redirErr as { code?: string })?.code || '';
        console.warn('[Halo Auth]', redirCode || redirErr);
        return { error: 'errGoogle' };
      }
    }
    console.warn('[Halo Auth]', code || err);
    return { error: 'errGoogle' };
  }
}

export function getConnectedAuthProvider(): 'google' | 'email' | null {
  const u = auth?.currentUser;
  if (!u) return null;
  if (u.providerData?.some((p) => p.providerId === 'google.com')) return 'google';
  return 'email';
}

export function getFirebaseAuthIdentity(): {
  displayName: string | null;
  email: string | null;
  photoUrl: string | null;
  isGoogle: boolean;
} | null {
  const u = auth?.currentUser;
  if (!u) return null;
  const gProvider = u.providerData?.find((p) => p.providerId === 'google.com');
  return {
    displayName: gProvider?.displayName || u.displayName || null,
    email: gProvider?.email || u.email || null,
    photoUrl: gProvider?.photoURL || u.photoURL || null,
    isGoogle: Boolean(gProvider)
  };
}

export async function syncGoogleAccountProfile(profile: UserProfile): Promise<UserProfile | null> {
  if (!isFirebaseReady() || !auth?.currentUser || !db) return null;
  try {
    await auth.currentUser.reload();
  } catch {
    // ignore reload failure if offline
  }
  const identity = getFirebaseAuthIdentity();
  if (!identity) return null;

  const patch: Partial<UserProfile> = {};
  if (identity.displayName?.trim()) patch.displayName = identity.displayName.trim();
  if (identity.email?.trim()) patch.email = identity.email.trim();
  if (identity.photoUrl?.trim()) patch.photoUrl = identity.photoUrl.trim();
  if (Object.keys(patch).length === 0) return profile;

  await updateUserProfileDetails(profile.uid, profile.username, profile.spaceId, patch);
  return { ...profile, ...patch };
}

async function fetchOrCreateCloudUserStub(fbUser: FirebaseUser): Promise<UserProfile> {
  const userRef = doc(db!, 'users', fbUser.uid);
  const snap = await getDoc(userRef);
  const gProvider = fbUser.providerData?.find((p) => p.providerId === 'google.com');
  const authEmail = gProvider?.email || fbUser.email || undefined;
  const authPhoto = gProvider?.photoURL || fbUser.photoURL || undefined;
  const authName = gProvider?.displayName || fbUser.displayName || authEmail?.split('@')[0] || 'User';

  if (snap.exists()) {
    const existing = snap.data() as UserProfile;
    const backfill: Partial<UserProfile> = {};
    if (!existing.email && authEmail) backfill.email = authEmail;
    if (!existing.photoUrl && authPhoto) backfill.photoUrl = authPhoto;
    if ((!existing.displayName || existing.displayName === 'User') && authName && authName !== 'User') {
      backfill.displayName = authName;
    }
    if (Object.keys(backfill).length > 0) {
      await updateUserProfileDetails(existing.uid, existing.username, existing.spaceId, backfill);
      return { ...existing, ...backfill };
    }
    return existing;
  }
  const stub: UserProfile = {
    uid: fbUser.uid,
    username: '',
    displayName: authName,
    email: authEmail,
    photoUrl: authPhoto,
    avatarGradient: randomGradient(fbUser.uid),
    spaceId: null,
    partnerUid: null,
    preferredLang: 'en',
    createdAt: Date.now()
  };
  await setDoc(userRef, stripUndefined(stub));
  return stub;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string,
  preferredLang: Lang
): Promise<{ user?: UserProfile; needsUsername?: boolean; error?: string }> {
  const e = email.trim().toLowerCase();
  const name = displayName.trim();
  if (!e || !password || !name) return { error: 'errFields' };
  if (password.length < 6) return { error: 'errPassword' };

  if (isFirebaseReady() && auth && db) {
    try {
      const cred = await createUserWithEmailAndPassword(auth, e, password);
      await updateProfile(cred.user, { displayName: name });
      const stub: UserProfile = {
        uid: cred.user.uid,
        username: '',
        displayName: name,
        email: e,
        avatarGradient: randomGradient(cred.user.uid),
        spaceId: null,
        partnerUid: null,
        preferredLang,
        createdAt: Date.now()
      };
      await setDoc(doc(db, 'users', cred.user.uid), stripUndefined(stub));
      return { user: stub, needsUsername: true };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code.includes('email-already-in-use')) return { error: 'errExists' };
      return { error: 'errInvalid' };
    }
  }

  // Strictly private local fallback account
  const accounts = readLocalAccounts();
  if (accounts[e]) return { error: 'errExists' };
  const salt = Math.random().toString(36).slice(2, 12);
  const passwordHash = await sha256(`${salt}:${password}`);
  const uid = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const profile: UserProfile = {
    uid,
    username: '',
    displayName: name,
    email: e,
    avatarGradient: randomGradient(uid),
    spaceId: null,
    partnerUid: null,
    preferredLang,
    createdAt: Date.now()
  };
  accounts[e] = { uid, email: e, passwordHash, salt, profile };
  writeLocalAccounts(accounts);
  localStorage.setItem(LOCAL_SESSION_UID_KEY, uid);
  return { user: profile, needsUsername: true };
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user?: UserProfile; needsUsername?: boolean; error?: string }> {
  const e = email.trim().toLowerCase();
  if (!e || !password) return { error: 'errFields' };

  if (isFirebaseReady() && auth && db) {
    try {
      const cred = await signInWithEmailAndPassword(auth, e, password);
      const profile = await fetchOrCreateCloudUserStub(cred.user);
      return { user: profile, needsUsername: !profile.username };
    } catch {
      return { error: 'errInvalid' };
    }
  }

  const accounts = readLocalAccounts();
  const record = accounts[e];
  if (!record) return { error: 'errInvalid' };
  const hash = await sha256(`${record.salt}:${password}`);
  if (hash !== record.passwordHash) return { error: 'errInvalid' };
  localStorage.setItem(LOCAL_SESSION_UID_KEY, record.uid);
  return { user: record.profile, needsUsername: !record.profile.username };
}

export async function signOutCurrent(): Promise<void> {
  if (isFirebaseReady() && auth) {
    try {
      await firebaseSignOut(auth);
    } catch {
      // ignore
    }
  }
  localStorage.removeItem(LOCAL_SESSION_UID_KEY);
}

export function observeAuthSession(
  onUser: (profile: UserProfile | null) => void
): () => void {
  if (isFirebaseReady() && auth && db) {
    void getRedirectResult(auth).catch((err: unknown) => {
      const code = (err as { code?: string })?.code || '';
      if (code) console.warn('[Halo Auth Redirect]', code);
    });
    return onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        onUser(null);
        return;
      }
      try {
        const profile = await fetchOrCreateCloudUserStub(fbUser);
        onUser(profile);
      } catch (err: unknown) {
        console.warn('[Halo Auth Stub]', err);
        const gProvider = fbUser.providerData?.find((p) => p.providerId === 'google.com');
        const authEmail = gProvider?.email || fbUser.email || undefined;
        const authPhoto = gProvider?.photoURL || fbUser.photoURL || undefined;
        const authName = gProvider?.displayName || fbUser.displayName || authEmail?.split('@')[0] || 'User';
        onUser({
          uid: fbUser.uid,
          username: '',
          displayName: authName,
          email: authEmail,
          photoUrl: authPhoto,
          avatarGradient: randomGradient(fbUser.uid),
          spaceId: null,
          partnerUid: null,
          preferredLang: 'en',
          createdAt: Date.now()
        });
      }
    });
  }

  // Local fallback session check
  const savedUid = localStorage.getItem(LOCAL_SESSION_UID_KEY);
  if (savedUid) {
    const accounts = readLocalAccounts();
    const match = Object.values(accounts).find((a) => a.uid === savedUid);
    onUser(match ? match.profile : null);
  } else {
    onUser(null);
  }
  return () => undefined;
}

export function subscribeMyProfile(
  uid: string,
  onUpdate: (profile: UserProfile) => void
): () => void {
  if (isFirebaseReady() && db) {
    return onSnapshot(doc(db, 'users', uid), (snap) => {
      if (snap.exists()) onUpdate(snap.data() as UserProfile);
    });
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_ACCOUNTS_KEY) {
      const match = Object.values(readLocalAccounts()).find((a) => a.uid === uid);
      if (match) onUpdate(match.profile);
    }
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

/* -------------------- @username Claim & Search -------------------- */
export async function checkUsernameAvailable(raw: string): Promise<boolean> {
  const uname = normalizeUsername(raw);
  if (!isValidUsername(uname)) return false;

  if (isFirebaseReady() && db) {
    const snap = await getDoc(doc(db, 'usernames', uname));
    return !snap.exists();
  }
  const map = readLocalUsernames();
  return !map[uname];
}

export async function claimUsername(
  profile: UserProfile,
  rawUsername: string,
  displayName: string
): Promise<{ profile?: UserProfile; error?: string }> {
  const uname = normalizeUsername(rawUsername);
  const name = displayName.trim() || profile.displayName;
  if (!isValidUsername(uname)) return { error: 'checkInvalid' };

  const available = await checkUsernameAvailable(uname);
  if (!available) return { error: 'checkTaken' };

  const now = Date.now();
  const publicCard: PublicUserCard = {
    uid: profile.uid,
    username: uname,
    displayName: name,
    photoUrl: profile.photoUrl,
    avatarGradient: profile.avatarGradient,
    createdAt: now
  };
  const updated: UserProfile = {
    ...profile,
    username: uname,
    displayName: name
  };

  if (isFirebaseReady() && db) {
    const batch = writeBatch(db);
    // Strictly public-safe directory doc (NO email/PII!)
    batch.set(doc(db, 'usernames', uname), stripUndefined(publicCard));
    batch.update(doc(db, 'users', profile.uid), {
      username: uname,
      displayName: name
    });
    await batch.commit();
    return { profile: updated };
  }

  const uMap = readLocalUsernames();
  uMap[uname] = publicCard;
  writeLocalUsernames(uMap);

  const accounts = readLocalAccounts();
  for (const key of Object.keys(accounts)) {
    if (accounts[key].uid === profile.uid) {
      accounts[key].profile = updated;
      break;
    }
  }
  writeLocalAccounts(accounts);
  return { profile: updated };
}

export async function searchUsersByUsername(
  rawQuery: string,
  myUid: string
): Promise<PublicUserCard[]> {
  const q = normalizeUsername(rawQuery);
  if (!q) return [];

  if (isFirebaseReady() && db) {
    const colRef = collection(db, 'usernames');
    const firestoreQ = query(
      colRef,
      where('username', '>=', q),
      where('username', '<=', `${q}\uf8ff`),
      orderBy('username'),
      limit(10)
    );
    const snap = await getDocs(firestoreQ);
    return snap.docs
      .map((d) => d.data() as PublicUserCard)
      .filter((u) => u.uid !== myUid);
  }

  const map = readLocalUsernames();
  return Object.values(map)
    .filter((u) => u.uid !== myUid && u.username.includes(q))
    .slice(0, 10);
}

/* -------------------- Connection Requests -------------------- */
export async function sendConnectionRequest(
  fromProfile: UserProfile,
  toCard: PublicUserCard,
  note = ''
): Promise<{ req?: ConnectionRequest; error?: string }> {
  const id = `${fromProfile.uid}_${toCard.uid}`;
  const now = Date.now();
  const req: ConnectionRequest = {
    id,
    fromUid: fromProfile.uid,
    fromUsername: fromProfile.username,
    fromDisplayName: fromProfile.displayName,
    fromPhotoUrl: fromProfile.photoUrl,
    fromGradient: fromProfile.avatarGradient,
    toUid: toCard.uid,
    toUsername: toCard.username,
    toDisplayName: toCard.displayName,
    note: note.trim() || undefined,
    status: 'pending',
    createdAt: now,
    updatedAt: now
  };

  if (isFirebaseReady() && db) {
    const refDoc = doc(db, 'connectionRequests', id);
    const existing = await getDoc(refDoc);
    if (existing.exists()) {
      const st = existing.data()?.status;
      if (st === 'pending') return { error: 'alreadyRequested' };
      if (st === 'declined') {
        await updateDoc(refDoc, { status: 'pending', updatedAt: now });
        return { req: { ...(existing.data() as ConnectionRequest), status: 'pending', updatedAt: now } };
      }
    }
    await setDoc(refDoc, stripUndefined(req));
    return { req };
  }

  const all = readLocalRequests();
  if (all.some((r) => r.id === id && r.status === 'pending')) {
    return { error: 'alreadyRequested' };
  }
  const next = [req, ...all.filter((r) => r.id !== id)];
  writeLocalRequests(next);
  return { req };
}

export function subscribeConnectionRequests(
  myUid: string,
  onUpdate: (incoming: ConnectionRequest[], outgoing: ConnectionRequest[]) => void
): () => void {
  if (isFirebaseReady() && db) {
    let inc: ConnectionRequest[] = [];
    let out: ConnectionRequest[] = [];
    const emit = () => onUpdate(inc, out);

    const u1 = onSnapshot(
      query(collection(db, 'connectionRequests'), where('toUid', '==', myUid)),
      (snap) => {
        inc = snap.docs.map((d) => d.data() as ConnectionRequest);
        emit();
      },
      () => undefined
    );
    const u2 = onSnapshot(
      query(collection(db, 'connectionRequests'), where('fromUid', '==', myUid)),
      (snap) => {
        out = snap.docs.map((d) => d.data() as ConnectionRequest);
        emit();
      },
      () => undefined
    );
    return () => {
      u1();
      u2();
    };
  }

  const load = () => {
    const all = readLocalRequests();
    onUpdate(
      all.filter((r) => r.toUid === myUid),
      all.filter((r) => r.fromUid === myUid)
    );
  };
  load();
  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_REQUESTS_KEY) load();
  };
  const onLocal = () => load();
  window.addEventListener('storage', onStorage);
  window.addEventListener('love-local-requests', onLocal);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('love-local-requests', onLocal);
  };
}

export async function respondConnectionRequest(
  req: ConnectionRequest,
  myProfile: UserProfile,
  accept: boolean
): Promise<{ spaceId?: string }> {
  const now = Date.now();

  if (!accept) {
    if (isFirebaseReady() && db) {
      await updateDoc(doc(db, 'connectionRequests', req.id), {
        status: 'declined',
        updatedAt: now
      });
    } else {
      const next = readLocalRequests().map((r) =>
        r.id === req.id ? { ...r, status: 'declined' as const, updatedAt: now } : r
      );
      writeLocalRequests(next);
    }
    return {};
  }

  const spaceId = buildDeterministicSpaceId(req.fromUid, req.toUid);
  const memberA: PublicUserCard = {
    uid: req.fromUid,
    username: req.fromUsername,
    displayName: req.fromDisplayName,
    photoUrl: req.fromPhotoUrl,
    avatarGradient: req.fromGradient,
    createdAt: req.createdAt
  };
  const memberB: PublicUserCard = {
    uid: myProfile.uid,
    username: myProfile.username,
    displayName: myProfile.displayName,
    photoUrl: myProfile.photoUrl,
    avatarGradient: myProfile.avatarGradient,
    createdAt: myProfile.createdAt
  };
  const initialSpace = createInitialSpaceData(spaceId, memberA, memberB);

  if (isFirebaseReady() && db) {
    const batch = writeBatch(db);
    batch.set(doc(db, 'spaces', spaceId), stripUndefined(initialSpace.config), { merge: true });
    batch.update(doc(db, 'connectionRequests', req.id), { status: 'accepted', updatedAt: now });
    batch.update(doc(db, 'users', req.fromUid), { spaceId, partnerUid: myProfile.uid });
    batch.update(doc(db, 'users', myProfile.uid), { spaceId, partnerUid: req.fromUid });
    batch.set(doc(db, 'spaces', spaceId, 'messages', initialSpace.messages[0].id), stripUndefined(initialSpace.messages[0]));
    initialSpace.dailyQuestions.forEach((q) => {
      batch.set(doc(db!, 'spaces', spaceId, 'dailyQuestions', q.id), stripUndefined(q));
    });
    initialSpace.coupons.forEach((c) => {
      batch.set(doc(db!, 'spaces', spaceId, 'coupons', c.id), stripUndefined(c));
    });
    initialSpace.dateMatch.forEach((d) => {
      batch.set(doc(db!, 'spaces', spaceId, 'dateMatch', d.id), stripUndefined(d));
    });
    batch.set(doc(db, 'spaces', spaceId, 'presence', 'state'), stripUndefined(initialSpace.presence));
    await batch.commit();
    return { spaceId };
  }

  // Local private cross-tab pairing
  writeLocalSpace(spaceId, initialSpace);
  const nextReqs = readLocalRequests().map((r) =>
    r.id === req.id ? { ...r, status: 'accepted' as const, updatedAt: now } : r
  );
  writeLocalRequests(nextReqs);

  const accounts = readLocalAccounts();
  for (const key of Object.keys(accounts)) {
    const u = accounts[key].profile;
    if (u.uid === req.fromUid) {
      accounts[key].profile = { ...u, spaceId, partnerUid: myProfile.uid };
    } else if (u.uid === myProfile.uid) {
      accounts[key].profile = { ...u, spaceId, partnerUid: req.fromUid };
    }
  }
  writeLocalAccounts(accounts);
  return { spaceId };
}

/* -------------------- Real-Time Space Sync -------------------- */
export function loadLocalSpaceFallback(spaceId: string, myCard: PublicUserCard, partnerCard?: PublicUserCard): LoveSpaceData {
  const existing = readLocalSpace(spaceId);
  if (existing) return existing;
  const fallbackPartner: PublicUserCard = partnerCard || {
    uid: 'partner',
    username: 'partner',
    displayName: 'Partner',
    avatarGradient: AVATAR_GRADIENTS[1],
    createdAt: Date.now()
  };
  const created = createInitialSpaceData(spaceId, myCard, fallbackPartner);
  writeLocalSpace(spaceId, created);
  return created;
}

export function persistLocalSpace(spaceId: string, data: LoveSpaceData): void {
  writeLocalSpace(spaceId, data);
}

export async function syncCloudDoc(
  spaceId: string,
  subcollection: string | null,
  docId: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (!isFirebaseReady() || !db) return;
  try {
    const target = subcollection
      ? doc(db, 'spaces', spaceId, subcollection, docId)
      : doc(db, 'spaces', spaceId);
    await setDoc(target, stripUndefined(payload), { merge: true });
  } catch {
    // keep optimistic local update
  }
}

export function subscribeSpaceData(
  spaceId: string,
  onPatch: (patch: Partial<LoveSpaceData>) => void
): () => void {
  if (isFirebaseReady() && db) {
    let subUnsubs: (() => void)[] = [];
    let subsAttached = false;

    const attachSubs = () => {
      if (subsAttached || !db) return;
      subsAttached = true;

      subUnsubs.push(
        onSnapshot(
          query(collection(db, 'spaces', spaceId, 'messages'), orderBy('createdAt', 'asc')),
          (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChatMessage);
            onPatch({ messages: rows });
          },
          () => undefined
        )
      );

      const cols = [
        'dailyQuestions',
        'envelopes',
        'watchList',
        'coupons',
        'dateMatch',
        'mixtape',
        'memories',
        'gratitudeJar',
        'softLandings',
        'issues'
      ] as const;

      cols.forEach((colName) => {
        subUnsubs.push(
          onSnapshot(
            collection(db!, 'spaces', spaceId, colName),
            (snap) => {
              const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Array<{
                id: string;
                createdAt?: number;
              }>;
              if (colName === 'dailyQuestions') {
                rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || b.id.localeCompare(a.id));
              } else if (colName !== 'dateMatch') {
                rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
              }
              onPatch({ [colName]: rows } as Partial<LoveSpaceData>);
            },
            () => undefined
          )
        );
      });

      subUnsubs.push(
        onSnapshot(
          doc(db, 'spaces', spaceId, 'presence', 'state'),
          (snap) => {
            if (snap.exists()) onPatch({ presence: snap.data() as LoveSpaceData['presence'] });
          },
          () => undefined
        )
      );
    };

    const spaceUnsub = onSnapshot(
      doc(db, 'spaces', spaceId),
      (snap) => {
        if (snap.exists()) {
          onPatch({ config: snap.data() as LoveSpaceData['config'] });
          attachSubs();
        }
      },
      () => undefined
    );

    return () => {
      spaceUnsub();
      subUnsubs.forEach((u) => u());
      subUnsubs = [];
    };
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_SPACE_PREFIX + spaceId && e.newValue) {
      try {
        onPatch(JSON.parse(e.newValue) as LoveSpaceData);
      } catch {
        // ignore
      }
    }
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

export async function cancelConnectionRequest(reqId: string): Promise<void> {
  if (isFirebaseReady() && db) {
    try {
      await deleteDoc(doc(db, 'connectionRequests', reqId));
    } catch {
      // ignore
    }
    return;
  }
  const next = readLocalRequests().filter((r) => r.id !== reqId);
  writeLocalRequests(next);
}

export async function deleteCloudDoc(spaceId: string, subcollection: string, docId: string): Promise<void> {
  if (!isFirebaseReady() || !db) return;
  try {
    await deleteDoc(doc(db, 'spaces', spaceId, subcollection, docId));
  } catch {
    // ignore
  }
}

export async function unpairUserSpace(myUid: string, partnerUid?: string | null): Promise<void> {
  if (isFirebaseReady() && db) {
    try {
      await updateDoc(doc(db, 'users', myUid), { spaceId: null, partnerUid: null });
      if (partnerUid) {
        await updateDoc(doc(db, 'users', partnerUid), { spaceId: null, partnerUid: null });
      }
    } catch {
      // ignore
    }
    return;
  }
  const accounts = readLocalAccounts();
  for (const key of Object.keys(accounts)) {
    const u = accounts[key].profile;
    if (u.uid === myUid || (partnerUid && u.uid === partnerUid)) {
      accounts[key].profile = { ...u, spaceId: null, partnerUid: null };
    }
  }
  writeLocalAccounts(accounts);
}

export async function updateUserProfileDetails(
  uid: string,
  username: string,
  spaceId: string | null,
  patch: Partial<UserProfile>
): Promise<void> {
  const cleanPatch = stripUndefined({
    ...patch,
    updatedAt: Date.now()
  });
  // Ensure required displayName isn't wiped to empty string
  if (typeof cleanPatch.displayName === 'string' && !cleanPatch.displayName.trim()) {
    delete cleanPatch.displayName;
  }

  if (isFirebaseReady() && db) {
    try {
      await updateDoc(doc(db, 'users', uid), cleanPatch as Record<string, unknown>);
    } catch {
      // ignore
    }

    if (username && ('displayName' in cleanPatch || 'photoUrl' in cleanPatch)) {
      const publicPatch: Record<string, unknown> = {};
      if (cleanPatch.displayName) publicPatch.displayName = cleanPatch.displayName;
      if (cleanPatch.photoUrl !== undefined) publicPatch.photoUrl = cleanPatch.photoUrl;
      if (Object.keys(publicPatch).length > 0) {
        try {
          await updateDoc(doc(db, 'usernames', username), publicPatch);
        } catch {
          // ignore
        }
      }
    }

    if (spaceId) {
      try {
        const spaceRef = doc(db, 'spaces', spaceId);
        const snap = await getDoc(spaceRef);
        if (snap.exists()) {
          const data = snap.data() as LoveSpaceData['config'];
          const existingCard = data.memberProfiles?.[uid] || {
            uid,
            username,
            displayName: (cleanPatch.displayName as string) || username || 'User',
            avatarGradient: AVATAR_GRADIENTS[0],
            createdAt: Date.now()
          };
          const {
            email: _e,
            spaceId: _s,
            partnerUid: _p,
            preferredLang: _l,
            updatedAt: _u,
            ...cardFields
          } = cleanPatch as Partial<UserProfile> & { updatedAt?: number };
          void _e;
          void _s;
          void _p;
          void _l;
          void _u;
          const nextCard: PublicUserCard = stripUndefined({
            ...existingCard,
            ...cardFields
          });
          const nextProfiles = { ...(data.memberProfiles || {}), [uid]: nextCard };
          await updateDoc(spaceRef, {
            memberProfiles: nextProfiles,
            updatedAt: Date.now()
          });
        }
      } catch {
        // ignore
      }
    }
    return;
  }

  // Local fallback
  const accounts = readLocalAccounts();
  let updatedProfile: UserProfile | null = null;
  for (const key of Object.keys(accounts)) {
    if (accounts[key].uid === uid) {
      updatedProfile = stripUndefined({ ...accounts[key].profile, ...cleanPatch });
      accounts[key].profile = updatedProfile;
      break;
    }
  }
  writeLocalAccounts(accounts);

  if (username && updatedProfile) {
    const uMap = readLocalUsernames();
    if (uMap[username]) {
      uMap[username] = stripUndefined({
        ...uMap[username],
        displayName: updatedProfile.displayName,
        photoUrl: updatedProfile.photoUrl
      });
      writeLocalUsernames(uMap);
    }
  }

  if (spaceId && updatedProfile) {
    const sp = readLocalSpace(spaceId);
    if (sp) {
      const existingCard = sp.config.memberProfiles[uid];
      if (existingCard) {
        sp.config.memberProfiles[uid] = stripUndefined({
          ...existingCard,
          displayName: updatedProfile.displayName,
          photoUrl: updatedProfile.photoUrl,
          bio: updatedProfile.bio,
          birthday: updatedProfile.birthday,
          city: updatedProfile.city,
          loveLanguage: updatedProfile.loveLanguage,
          favoriteSong: updatedProfile.favoriteSong,
          favoriteDrink: updatedProfile.favoriteDrink,
          favoriteFlower: updatedProfile.favoriteFlower,
          statusQuote: updatedProfile.statusQuote,
          theme: updatedProfile.theme
        });
        writeLocalSpace(spaceId, sp);
      }
    }
  }
}

export async function savePrivateAiKey(
  uid: string,
  spaceId: string | null,
  key: string
): Promise<void> {
  if (!isFirebaseReady() || !db) return;
  const clean = key.trim();
  const payload = clean ? { geminiKey: clean, updatedAt: Date.now() } : null;

  try {
    const userAiRef = doc(db, 'users', uid, 'private', 'ai');
    if (payload) await setDoc(userAiRef, payload);
    else await deleteDoc(userAiRef);
  } catch {
    // ignore
  }

  if (spaceId) {
    try {
      const spaceAiRef = doc(db, 'spaces', spaceId, 'private', 'ai');
      if (payload) await setDoc(spaceAiRef, payload, { merge: true });
      else await setDoc(spaceAiRef, { geminiKey: null, updatedAt: Date.now() }, { merge: true });
    } catch {
      // ignore
    }
  }
}

const LOCAL_MEMORY_PREFIX = 'halo_ai_memory_';

export async function loadAiMemoryNotes(spaceId: string | null): Promise<string[]> {
  if (!spaceId) return [];
  let local: string[] = [];
  try {
    local = JSON.parse(localStorage.getItem(LOCAL_MEMORY_PREFIX + spaceId) || '[]') as string[];
    if (!Array.isArray(local)) local = [];
  } catch {
    local = [];
  }
  if (!isFirebaseReady() || !db) return local;
  try {
    const snap = await getDoc(doc(db, 'spaces', spaceId, 'private', 'ai'));
    if (snap.exists() && Array.isArray(snap.data()?.memoryNotes)) {
      const remote = (snap.data()!.memoryNotes as unknown[])
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .slice(0, 30);
      localStorage.setItem(LOCAL_MEMORY_PREFIX + spaceId, JSON.stringify(remote));
      return remote;
    }
  } catch {
    // ignore
  }
  return local;
}

export async function saveAiMemoryNotes(spaceId: string | null, notes: string[]): Promise<void> {
  if (!spaceId) return;
  const clean = notes.map((n) => n.trim()).filter(Boolean).slice(0, 30);
  try {
    localStorage.setItem(LOCAL_MEMORY_PREFIX + spaceId, JSON.stringify(clean));
  } catch {
    // ignore
  }
  if (!isFirebaseReady() || !db) return;
  try {
    await setDoc(
      doc(db, 'spaces', spaceId, 'private', 'ai'),
      { memoryNotes: clean, updatedAt: Date.now() },
      { merge: true }
    );
  } catch {
    // ignore
  }
}

export function subscribeLiveCanvas(
  spaceId: string,
  onStrokes: (strokes: CanvasStroke[]) => void
): () => void {
  if (!isFirebaseReady() || !db) return () => undefined;
  return onSnapshot(
    doc(db, 'spaces', spaceId, 'live', 'canvas'),
    (snap) => {
      if (!snap.exists()) {
        onStrokes([]);
        return;
      }
      const data = snap.data();
      if (Array.isArray(data?.strokes)) {
        onStrokes(data.strokes as CanvasStroke[]);
      }
    },
    () => undefined
  );
}

export async function saveLiveCanvas(
  spaceId: string,
  uid: string,
  strokes: CanvasStroke[]
): Promise<void> {
  if (!isFirebaseReady() || !db) return;
  try {
    await setDoc(doc(db, 'spaces', spaceId, 'live', 'canvas'), {
      strokes: strokes.slice(-120),
      updatedBy: uid,
      updatedAt: Date.now()
    });
  } catch {
    // ignore
  }
}

export type LiveDocId = 'dualMoment' | 'lounge' | 'quiz';

const LOCAL_LIVE_PREFIX = 'halo_live_doc_';

export function subscribeLiveDoc<T>(
  spaceId: string,
  docId: LiveDocId,
  onUpdate: (data: T | null) => void
): () => void {
  const lsKey = `${LOCAL_LIVE_PREFIX}${spaceId}_${docId}`;
  try {
    const raw = localStorage.getItem(lsKey);
    if (raw) onUpdate(JSON.parse(raw) as T);
  } catch {
    // ignore
  }
  if (!isFirebaseReady() || !db) return () => undefined;
  return onSnapshot(
    doc(db, 'spaces', spaceId, 'live', docId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const data = snap.data() as T;
      try {
        localStorage.setItem(lsKey, JSON.stringify(data));
      } catch {
        // ignore quota errors
      }
      onUpdate(data);
    },
    () => undefined
  );
}

export async function saveLiveDoc<T extends Record<string, unknown>>(
  spaceId: string,
  docId: LiveDocId,
  data: T
): Promise<void> {
  const clean = stripUndefined(data);
  const lsKey = `${LOCAL_LIVE_PREFIX}${spaceId}_${docId}`;
  try {
    localStorage.setItem(lsKey, JSON.stringify(clean));
  } catch {
    // ignore
  }
  if (!isFirebaseReady() || !db) return;
  try {
    await setDoc(doc(db, 'spaces', spaceId, 'live', docId), clean);
  } catch {
    // ignore
  }
}

export async function loadPrivateAiKey(
  uid: string,
  spaceId: string | null
): Promise<string | null> {
  if (!isFirebaseReady() || !db) return null;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid, 'private', 'ai'));
    if (userSnap.exists()) {
      const k = (userSnap.data()?.geminiKey as string | undefined)?.trim();
      if (k) return k;
    }
  } catch {
    // ignore
  }
  if (spaceId) {
    try {
      const spaceSnap = await getDoc(doc(db, 'spaces', spaceId, 'private', 'ai'));
      if (spaceSnap.exists()) {
        const k = (spaceSnap.data()?.geminiKey as string | undefined)?.trim();
        if (k) return k;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function uploadMediaAsset(
  spaceId: string,
  folder: 'photos' | 'audio',
  blob: Blob,
  filename: string
): Promise<string> {
  let optimizedDataUrl: string | null = null;
  if (folder === 'photos') {
    try {
      optimizedDataUrl = await compressImageToDataUrl(blob, 720, 0.82);
    } catch {
      optimizedDataUrl = null;
    }
  }

  if (isFirebaseReady() && app) {
    try {
      const { getStorage, ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
      const storage = getStorage(app);
      const storageRef = ref(storage, `spaces/${spaceId}/${folder}/${Date.now()}-${filename}`);
      await uploadBytes(storageRef, blob);
      return await getDownloadURL(storageRef);
    } catch {
      if (optimizedDataUrl) return optimizedDataUrl;
    }
  }
  if (optimizedDataUrl) return optimizedDataUrl;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

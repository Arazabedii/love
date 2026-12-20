import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { fmt as formatTemplate, LANG_META, LOCALES } from '../locales';
import type { LocaleDict } from '../locales/en';
import {
  cancelConnectionRequest,
  deleteCloudDoc,
  isFirebaseReady,
  loadLocalSpaceFallback,
  loadOlderSpaceMessages,
  loadPrivateAiKey,
  observeAuthSession,
  persistLocalSpace,
  respondConnectionRequest,
  signOutCurrent,
  subscribeConnectionRequests,
  subscribeMyProfile,
  subscribeSpaceData,
  syncCloudDoc,
  syncGoogleAccountProfile,
  unpairUserSpace,
  updateUserProfileDetails
} from '../services/firebase';
import { getSavedGeminiKey, saveGeminiKey } from '../services/gemini';
import { clearAllE2eePassphrases, encryptIfEnabled, encryptMessageText, isE2eeEnabled } from '../services/e2ee';
import type { ToastItem } from '../components/ToastStack';
import { getThemeMeta, VALID_SCENE_MODELS, VALID_THEMES } from '../data/themes';
import { requestBrowserLocation } from '../services/location';
import { emitSpark } from '../components/MotionPrimitives';
import { playDropShutter, playSoftChime, triggerGentleHaptic } from '../services/audio';
import { dispatchHaloNotification } from '../services/notifications';
import { fetchWeatherSnapshot } from '../services/weather';
import { daysBetween, formatDateKey } from '../utils/dates';
import type {
  ActiveModal,
  ChatMessage,
  ComposerKind,
  ConnectionRequest,
  Coupon,
  DailyQuestion,
  DateIdea,
  DateVote,
  Envelope,
  GratitudeNote,
  Lang,
  LocalizedText,
  LoveIssue,
  LoveSpaceData,
  Memory,
  MixtapeTrack,
  MoodKey,
  NavTab,
  PassportStamp,
  PublicUserCard,
  RhythmEvent,
  SceneModelKey,
  SoftLandingMessage,
  ThemeMode,
  UserProfile,
  WatchItem,
  WeatherLocation,
  WeatherSnapshot
} from '../types';

const LANG_KEY = 'love_v2_lang';
const THEME_KEY = 'love_v2_theme';
const SCENE_KEY = 'love_v2_scene_model';

interface LoveContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  dir: 'ltr' | 'rtl';
  t: LocaleDict;
  fmt: (tpl: string, vars: Record<string, string | number>) => string;
  theme: ThemeMode;
  setTheme: (m: ThemeMode) => void;
  toggleTheme: () => void;
  sceneModel: SceneModelKey;
  setSceneModel: (m: SceneModelKey) => void;
  locating: boolean;
  updateMyLiveLocation: (shareWithPartner?: boolean) => Promise<boolean>;
  stopSharingLocation: () => void;
  focusedMapCoords: { lat: number; lng: number; label?: string } | null;
  focusMapAt: (lat: number, lng: number, label?: string) => void;
  clearFocusedMapCoords: () => void;

  authReady: boolean;
  user: UserProfile | null;
  setUser: (u: UserProfile | null) => void;
  partner: PublicUserCard | null;
  space: LoveSpaceData | null;
  incomingRequests: ConnectionRequest[];
  outgoingRequests: ConnectionRequest[];
  acceptOrDeclineRequest: (req: ConnectionRequest, accept: boolean) => Promise<void>;
  signOut: () => Promise<void>;

  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  momentsSubTab: 'gallery' | 'atlas' | 'magazine' | 'jar' | 'passport';
  setMomentsSubTab: (s: 'gallery' | 'atlas' | 'magazine' | 'jar' | 'passport') => void;
  togetherSubTab: 'coupons' | 'watch' | 'dates' | 'vinyl' | 'lounge' | 'games';
  setTogetherSubTab: (s: 'coupons' | 'watch' | 'dates' | 'vinyl' | 'lounge' | 'games') => void;
  watchPartyTarget: { itemId?: string; title: string; url: string } | null;
  openWatchParty: (target?: { itemId?: string; title: string; url: string } | null) => void;
  e2eeVersion: number;
  bumpE2eeVersion: () => void;
  pendingChatDraft: string | null;
  consumePendingChatDraft: () => string | null;
  selectedLetterId: string | null;
  setSelectedLetterId: (id: string | null) => void;
  activeModal: ActiveModal;
  setActiveModal: (m: ActiveModal) => void;
  settingsInitialTab: 'account' | 'prefs';
  openSettings: (tab?: 'account' | 'prefs') => void;
  composerKind: ComposerKind;
  openComposer: (kind?: ComposerKind) => void;
  cancelOutgoingRequest: (reqId: string) => Promise<void>;
  unpairPartner: () => Promise<void>;
  deleteEnvelope: (id: string) => void;
  editEnvelope: (id: string, patch: Partial<Pick<Envelope, 'title' | 'subtitle' | 'body' | 'unlockDate'>>) => void;
  editChatMessage: (id: string, text: string) => void;
  deleteChatMessage: (id: string) => void;
  editMemory: (id: string, patch: Partial<Pick<Memory, 'title' | 'story' | 'place' | 'dateIso'>>) => void;
  deleteMemory: (id: string) => void;
  editGratitudeNote: (id: string, text: string) => void;
  deleteGratitudeNote: (id: string) => void;
  editWatchItem: (id: string, patch: Partial<Pick<WatchItem, 'title' | 'url' | 'durationLabel' | 'note' | 'category'>>) => void;
  deleteWatchItem: (id: string) => void;
  editCoupon: (id: string, patch: Partial<Pick<Coupon, 'title' | 'subtitle' | 'iconKey'>>) => void;
  deleteCoupon: (id: string) => void;
  editDateIdea: (id: string, patch: Partial<Pick<DateIdea, 'title' | 'subtitle' | 'tag'>>) => void;
  deleteDateIdea: (id: string) => void;
  editMixtapeTrack: (id: string, patch: Partial<Pick<MixtapeTrack, 'title' | 'artist' | 'url' | 'dedication'>>) => void;
  deleteMixtapeTrack: (id: string) => void;
  deleteDailyQuestion: (id: string) => void;
  addPassportStamp: (stamp: Omit<PassportStamp, 'id' | 'authorUid' | 'createdAt'>) => void;
  editPassportStamp: (id: string, patch: Partial<Pick<PassportStamp, 'city' | 'country' | 'dateIso' | 'status' | 'note'>>) => void;
  deletePassportStamp: (id: string) => void;
  addRhythmEvent: (ev: Omit<RhythmEvent, 'id' | 'authorUid' | 'createdAt'>) => void;
  editRhythmEvent: (id: string, patch: Partial<Pick<RhythmEvent, 'title' | 'dateIso' | 'category' | 'note'>>) => void;
  deleteRhythmEvent: (id: string) => void;
  resetDateVotes: () => void;

  daysTogether: number;
  pulseTick: number;
  weather: WeatherSnapshot | null;
  demoRainPreview: boolean;
  setDemoRainPreview: (v: boolean) => void;
  rainAmbientActive: boolean;
  setRainAmbientActive: (v: boolean) => void;
  toast: string | null;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  showToast: (msg: string) => void;
  markChatMessagesRead: () => void;
  loadOlderMessages: () => Promise<number>;
  hasOlderMessages: boolean;

  // Live actions
  sendChatMessage: (payload: Omit<ChatMessage, 'id' | 'senderUid' | 'reactions' | 'readBy' | 'createdAt'>) => void;
  toggleMessageReaction: (msgId: string, emoji: string) => void;
  saveMessageTranslation: (msgId: string, lang: Lang, text: string) => void;
  setTyping: (typing: boolean) => void;
  updateMood: (mood: MoodKey, energy?: number) => void;
  updatePresenceFields: (patch: Partial<LoveSpaceData['presence'][string]>) => void;
  sendHeartbeatPulse: () => void;
  submitDailyAnswer: (questionId: string, answer: string) => void;
  addDailyQuestion: (prompt: LocalizedText) => void;
  addEnvelope: (env: Omit<Envelope, 'id' | 'authorUid' | 'recipientUid' | 'createdAt'>, shareInChat?: boolean) => void;
  markEnvelopeRead: (id: string) => void;
  addMemory: (mem: Omit<Memory, 'id' | 'authorUid' | 'createdAt'>, shareInChat?: boolean) => void;
  addWatchItem: (item: Omit<WatchItem, 'id' | 'addedByUid' | 'isPriority' | 'watched' | 'createdAt'>) => void;
  toggleWatchPriority: (id: string) => void;
  toggleWatchWatched: (id: string) => void;
  addCoupon: (coupon: Omit<Coupon, 'id' | 'createdByUid' | 'scratched' | 'claimed' | 'createdAt'>, shareInChat?: boolean) => void;
  scratchCoupon: (id: string) => void;
  claimCoupon: (id: string) => void;
  voteDateIdea: (id: string, vote: DateVote) => void;
  addDateIdea: (idea: Omit<DateIdea, 'id' | 'votes' | 'createdAt'>) => void;
  addMixtapeTrack: (track: Omit<MixtapeTrack, 'id' | 'addedByUid' | 'createdAt'>, shareInChat?: boolean) => void;
  addGratitudeNote: (text: string) => void;
  sendSoftLanding: (message: string, isReframed?: boolean) => void;
  acknowledgeSoftLanding: (id: string) => void;
  addMonthlyIssue: (issue: LoveIssue) => void;
  saveItemTranslations: (
    col: 'envelopes' | 'memories',
    id: string,
    translations: Record<string, Record<string, string>>
  ) => void;
  updateMyProfile: (patch: Partial<UserProfile>) => Promise<void>;
  syncFromGoogleAccount: () => Promise<boolean>;
  dropInstantPhoto: (imageUrl: string, caption?: string) => Promise<void>;
  updateSpaceSettings: (patch: {
    anniversaryDate?: string;
    weatherLocation?: WeatherLocation;
    coupleTitle?: string;
    coupleMotto?: string;
    coverPhotoUrl?: string;
  }) => void;
  cloudReady: boolean;
}

const LoveContext = createContext<LoveContextValue | null>(null);

export const LoveProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY) as Lang | null;
      if (saved && saved in LOCALES) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY) as ThemeMode | null;
      if (saved && VALID_THEMES.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'aurora';
  });

  const [sceneModel, setSceneModelState] = useState<SceneModelKey>(() => {
    try {
      const saved = localStorage.getItem(SCENE_KEY) as SceneModelKey | null;
      if (saved && VALID_SCENE_MODELS.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'crystal';
  });

  const [locating, setLocating] = useState(false);
  const [focusedMapCoords, setFocusedMapCoords] = useState<{
    lat: number;
    lng: number;
    label?: string;
  } | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [space, setSpace] = useState<LoveSpaceData | null>(null);
  const [incomingRequests, setIncomingRequests] = useState<ConnectionRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<ConnectionRequest[]>([]);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [momentsSubTab, setMomentsSubTab] = useState<'gallery' | 'atlas' | 'magazine' | 'jar' | 'passport'>('gallery');
  const [togetherSubTab, setTogetherSubTab] = useState<'coupons' | 'watch' | 'dates' | 'vinyl' | 'lounge' | 'games'>('coupons');
  const [watchPartyTarget, setWatchPartyTarget] = useState<{ itemId?: string; title: string; url: string } | null>(null);
  const [e2eeVersion, setE2eeVersion] = useState(0);
  const [pendingChatDraft, setPendingChatDraft] = useState<string | null>(null);
  const [selectedLetterId, setSelectedLetterId] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'account' | 'prefs'>('account');
  const [composerKind, setComposerKind] = useState<ComposerKind>('letter');
  const [pulseTick, setPulseTick] = useState(0);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [demoRainPreview, setDemoRainPreview] = useState(false);
  const [rainAmbientActive, setRainAmbientActive] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [hasOlderMessages, setHasOlderMessages] = useState(true);
  const toastTimers = useRef<Record<string, number>>({});

  const dir = LANG_META[lang].dir;
  const t = LOCALES[lang];

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
    if (toastTimers.current[id]) {
      window.clearTimeout(toastTimers.current[id]);
      delete toastTimers.current[id];
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    const id = `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message: msg }]);
    toastTimers.current[id] = window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
      delete toastTimers.current[id];
    }, 3400);
  }, []);

  const toast = toasts.length > 0 ? toasts[toasts.length - 1].message : null;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang, dir]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getThemeMeta(theme).metaColor);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeModal) setActiveModal(null);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveModal((prev) => (prev === 'commandPalette' ? null : 'commandPalette'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal]);

  // Observe auth state
  useEffect(() => {
    const unsub = observeAuthSession((profile) => {
      setUser(profile);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Subscribe to own profile changes (e.g. when partner accepts request)
  useEffect(() => {
    if (!user?.uid) return;
    return subscribeMyProfile(user.uid, (updated) => {
      setUser(updated);
    });
  }, [user?.uid]);

  // Silently hydrate private Gemini AI key from Firestore private/ai if browser storage is empty
  useEffect(() => {
    if (!user?.uid) return;
    if (getSavedGeminiKey()) return;
    let alive = true;
    void loadPrivateAiKey(user.uid, user.spaceId).then((key) => {
      if (alive && key) {
        saveGeminiKey(key);
      }
    });
    return () => {
      alive = false;
    };
  }, [user?.uid, user?.spaceId]);

  // Subscribe to connection requests when signed in & username claimed
  useEffect(() => {
    if (!user?.uid || !user.username) {
      setIncomingRequests([]);
      setOutgoingRequests([]);
      return;
    }
    return subscribeConnectionRequests(user.uid, (inc, out) => {
      setIncomingRequests(inc);
      setOutgoingRequests(out);
    });
  }, [user?.uid, user?.username]);

  // Subscribe to shared paired space
  useEffect(() => {
    if (!user?.spaceId) {
      setSpace(null);
      return;
    }
    const myCard: PublicUserCard = {
      uid: user.uid,
      username: user.username,
      displayName: user.displayName,
      photoUrl: user.photoUrl,
      avatarGradient: user.avatarGradient,
      createdAt: user.createdAt
    };
    setSpace(loadLocalSpaceFallback(user.spaceId, myCard));

    const unsub = subscribeSpaceData(user.spaceId, (patch) => {
      setSpace((prev) => {
        const base = prev || loadLocalSpaceFallback(user.spaceId!, myCard);
        const next = { ...base, ...patch };
        persistLocalSpace(user.spaceId!, next);
        return next;
      });
    });
    return unsub;
  }, [user?.spaceId, user?.uid]);

  // Fetch Open-Meteo weather snapshot after initial render settles
  useEffect(() => {
    const loc = space?.config.weatherLocation;
    if (!loc) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      void fetchWeatherSnapshot(loc).then((snap) => {
        if (alive && snap) setWeather(snap);
      });
    }, 1200);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [space?.config.weatherLocation.city]);

  // Publish local timezone & weather into own presence so Dual-Sky & Live Bridge stay synced
  const syncedTzRef = useRef(false);
  useEffect(() => {
    if (!user?.spaceId || !space || syncedTzRef.current) return;
    if (!weather && !space.presence[user.uid]) return;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const patch: Partial<LoveSpaceData['presence'][string]> = { timezone: tz };
    if (weather) {
      patch.temperatureC = weather.temperatureC;
      patch.weatherCode = weather.weatherCode;
    }
    const existing = space.presence[user.uid];
    if (
      existing?.timezone !== patch.timezone ||
      (weather && existing?.temperatureC !== weather.temperatureC)
    ) {
      syncedTzRef.current = true;
      const merged = {
        ...(existing || {
          online: true,
          typing: false,
          holdingHand: false,
          mood: 'inLove' as MoodKey,
          energy: 80,
          lastSeen: Date.now()
        }),
        ...patch
      };
      void syncCloudDoc(user.spaceId, 'presence', user.uid, merged as unknown as Record<string, unknown>);
    }
  }, [user?.spaceId, user?.uid, weather?.temperatureC, weather?.weatherCode]);

  // Handle PWA Home Screen Shortcut query params (?tab=chat, ?action=pulse|ai|dualMoment)
  useEffect(() => {
    if (!user || !space) return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const actionParam = params.get('action');
    if (!tabParam && !actionParam) return;
    if (tabParam === 'chat' || tabParam === 'letters' || tabParam === 'moments' || tabParam === 'together' || tabParam === 'dashboard') {
      setActiveTab(tabParam);
    }
    if (actionParam === 'ai') setActiveModal('aiCompanion');
    else if (actionParam === 'dualMoment') setActiveModal('dualMoment');
    else if (actionParam === 'pulse') {
      setPulseTick((n) => n + 1);
      playSoftChime();
    }
    window.history.replaceState({}, '', window.location.pathname);
  }, [Boolean(user), Boolean(space)]);

  // Background PWA Notification alerts for new partner messages & Instant Drops
  const lastSeenMsgRef = useRef<string | null>(null);
  const lastSeenDropRef = useRef<number | null>(null);
  useEffect(() => {
    if (!user || !space) return;
    const latestMsg = space.messages[space.messages.length - 1];
    if (latestMsg && lastSeenMsgRef.current && latestMsg.id !== lastSeenMsgRef.current && latestMsg.senderUid !== user.uid) {
      void dispatchHaloNotification(
        space.config.memberProfiles[latestMsg.senderUid]?.displayName || 'Halo',
        latestMsg.refTitle || latestMsg.text,
        'halo-msg'
      );
    }
    if (latestMsg) lastSeenMsgRef.current = latestMsg.id;

    const drop = space.config.latestDrop;
    if (drop && lastSeenDropRef.current && drop.createdAt !== lastSeenDropRef.current && drop.authorUid !== user.uid) {
      void dispatchHaloNotification(
        'Halo · Instant Drop',
        drop.caption || 'New live moment waiting for you',
        'halo-drop'
      );
    }
    if (drop) lastSeenDropRef.current = drop.createdAt;
  }, [space?.messages.length, space?.config.latestDrop?.createdAt, user?.uid]);

  const partner = useMemo<PublicUserCard | null>(() => {
    if (!space || !user) return null;
    const otherUid = space.config.members.find((id) => id !== user.uid) || user.partnerUid;
    if (!otherUid) return null;
    return space.config.memberProfiles[otherUid] || null;
  }, [space, user]);

  const daysTogether = useMemo(() => {
    if (!space?.config.anniversaryDate) return 1;
    return daysBetween(space.config.anniversaryDate);
  }, [space?.config.anniversaryDate]);

  const commitSpace = useCallback(
    (updater: (prev: LoveSpaceData) => LoveSpaceData) => {
      setSpace((prev) => {
        if (!prev || !user?.spaceId) return prev;
        const next = updater(prev);
        persistLocalSpace(user.spaceId, next);
        return next;
      });
    },
    [user?.spaceId]
  );

  const acceptOrDeclineRequest = useCallback(
    async (req: ConnectionRequest, accept: boolean) => {
      if (!user) return;
      const res = await respondConnectionRequest(req, user, accept);
      if (accept && res.spaceId) {
        setUser({ ...user, spaceId: res.spaceId, partnerUid: req.fromUid });
        playSoftChime();
        showToast(t.connect.requestAccepted);
      }
    },
    [user, showToast, t.connect.requestAccepted]
  );

  const cancelOutgoingRequest = useCallback(async (reqId: string) => {
    await cancelConnectionRequest(reqId);
    setOutgoingRequests((prev) => prev.filter((r) => r.id !== reqId));
    showToast('Request cancelled');
  }, [showToast]);

  const unpairPartner = useCallback(async () => {
    if (!user) return;
    await unpairUserSpace(user.uid, partner?.uid || user.partnerUid);
    setUser({ ...user, spaceId: null, partnerUid: null });
    setSpace(null);
    setActiveModal(null);
    setActiveTab('home');
    showToast('Disconnected from space');
  }, [user, partner, showToast]);

  const deleteEnvelope = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        envelopes: prev.envelopes.filter((e) => e.id !== id)
      }));
      void deleteCloudDoc(user.spaceId, 'envelopes', id);
      if (selectedLetterId === id) setSelectedLetterId(null);
    },
    [user, commitSpace, selectedLetterId]
  );

  const resetDateVotes = useCallback(() => {
    if (!user?.spaceId) return;
    commitSpace((prev) => ({
      ...prev,
      dateMatch: prev.dateMatch.map((d) => {
        const nextVotes = { ...d.votes };
        delete nextVotes[user.uid];
        const updated = { ...d, votes: nextVotes };
        void syncCloudDoc(user.spaceId!, 'dateMatch', d.id, updated as unknown as Record<string, unknown>);
        return updated;
      })
    }));
  }, [user, commitSpace]);

  const signOut = useCallback(async () => {
    clearAllE2eePassphrases();
    try {
      const sensitivePrefixes = [
        'halo_e2ee_pass_',
        'halo_live_doc_',
        'halo_ai_memory_',
        'love_v2_space_',
        'love_v2_gemini_api_key',
        'halo_privacy_pin_hash',
        'halo_privacy_pin_salt',
        'halo_bio_cred_id'
      ];
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && sensitivePrefixes.some((p) => k.startsWith(p))) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event('halo-privacy-changed'));
    await signOutCurrent();
    setUser(null);
    setSpace(null);
    setActiveModal(null);
    setActiveTab('home');
  }, []);

  const openComposer = useCallback((kind: ComposerKind = 'letter') => {
    setComposerKind(kind);
    setActiveModal('composer');
  }, []);

  const openWatchParty = useCallback((target: { itemId?: string; title: string; url: string } | null = null) => {
    setWatchPartyTarget(target);
    setActiveModal('watchParty');
  }, []);

  const bumpE2eeVersion = useCallback(() => setE2eeVersion((n) => n + 1), []);
  const consumePendingChatDraft = useCallback(() => {
    const val = pendingChatDraft;
    setPendingChatDraft(null);
    return val;
  }, [pendingChatDraft]);

  // Wave-2 #5: PWA App Badging API (unread messages + unread unlocked letters)
  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (!user || !space || typeof nav.setAppBadge !== 'function') return;
    const unreadMsgs = space.messages.filter(
      (m) => m.senderUid !== user.uid && !(m.readBy || []).includes(user.uid)
    ).length;
    const unreadLetters = space.envelopes.filter(
      (e) => e.recipientUid === user.uid && !e.readAt && !e.unlockDate && !e.unlockOnRain && !e.unlockMood && !e.unlockPlace
    ).length;
    const total = unreadMsgs + unreadLetters;
    if (total > 0) void nav.setAppBadge(total).catch(() => undefined);
    else void nav.clearAppBadge?.().catch(() => undefined);
  }, [user, space]);

  const shareHandledRef = useRef(false);
  // Wave-2 #5: PWA Share Target & Shortcut query routing
  useEffect(() => {
    if (!user?.spaceId || !space || shareHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const actionParam = params.get('action');
    const shareTitle = params.get('shareTitle') || '';
    const shareText = params.get('shareText') || '';
    const shareUrl = params.get('shareUrl') || '';
    if (!tabParam && !actionParam && !shareTitle && !shareText && !shareUrl) return;
    shareHandledRef.current = true;
    window.history.replaceState({}, '', window.location.pathname);

    if (tabParam === 'chat' || tabParam === 'letters' || tabParam === 'moments' || tabParam === 'together' || tabParam === 'dashboard') {
      setActiveTab(tabParam);
    }
    if (actionParam === 'ai') setActiveModal('aiCompanion');
    else if (actionParam === 'dualMoment') setActiveModal('dualMoment');
    else if (actionParam === 'nightstand') setActiveModal('nightstand');

    const combinedUrl = shareUrl || (shareText.match(/https?:\/\/\S+/)?.[0] || '');
    if (combinedUrl && /(youtube\.com|youtu\.be|vimeo\.com|\.mp4|\.webm)/i.test(combinedUrl)) {
      openWatchParty({ title: shareTitle || 'Shared Video', url: combinedUrl });
    } else if (shareTitle || shareText || shareUrl) {
      setPendingChatDraft([shareTitle, shareText, shareUrl].filter(Boolean).join(' — '));
      setActiveTab('chat');
      showToast('✨ Shared into Halo');
    }
  }, [user?.spaceId, space, openWatchParty, showToast]);

  const sendChatMessage = useCallback(
    (payload: Omit<ChatMessage, 'id' | 'senderUid' | 'reactions' | 'readBy' | 'createdAt'>) => {
      if (!user?.spaceId) return;
      const spaceId = user.spaceId;
      const msgId = `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const createdAt = Date.now();
      const shouldEncrypt = payload.type === 'text' && isE2eeEnabled(spaceId);

      const finalize = (finalText: string) => {
        const msg: ChatMessage = {
          ...payload,
          text: finalText,
          id: msgId,
          senderUid: user.uid,
          reactions: {},
          readBy: [user.uid],
          createdAt
        };
        commitSpace((prev) => ({ ...prev, messages: [...prev.messages, msg] }));
        void syncCloudDoc(spaceId, 'messages', msg.id, msg as unknown as Record<string, unknown>);
        triggerGentleHaptic(10);
      };

      if (shouldEncrypt) {
        void encryptMessageText(spaceId, payload.text)
          .then(finalize)
          .catch(() => showToast('🔐 Encryption failed — message was NOT sent unencrypted.'));
      } else {
        finalize(payload.text);
      }
    },
    [user, commitSpace, showToast]
  );

  const editChatMessage = useCallback(
    (id: string, text: string) => {
      if (!user?.spaceId || !text.trim()) return;
      const spaceId = user.spaceId;
      const apply = (finalText: string) => {
        commitSpace((prev) => ({
          ...prev,
          messages: prev.messages.map((m) => {
            if (m.id !== id) return m;
            const updated = { ...m, text: finalText, updatedAt: Date.now() };
            void syncCloudDoc(spaceId, 'messages', id, updated as unknown as Record<string, unknown>);
            return updated;
          })
        }));
      };
      if (isE2eeEnabled(spaceId)) {
        void encryptMessageText(spaceId, text.trim())
          .then(apply)
          .catch(() => showToast('🔐 Encryption failed — edit was NOT saved unencrypted.'));
      } else apply(text.trim());
    },
    [user, commitSpace, showToast]
  );

  const markChatMessagesRead = useCallback(() => {
    if (!user?.spaceId || !space) return;
    const unread = space.messages.filter(
      (m) => m.senderUid !== user.uid && !(m.readBy || []).includes(user.uid)
    );
    if (unread.length === 0) return;
    const unreadIds = new Set(unread.map((m) => m.id));
    commitSpace((prev) => ({
      ...prev,
      messages: prev.messages.map((m) => {
        if (!unreadIds.has(m.id)) return m;
        const nextReadBy = Array.from(new Set([...(m.readBy || []), user.uid])).slice(0, 2);
        const updated = { ...m, readBy: nextReadBy, updatedAt: Date.now() };
        void syncCloudDoc(user.spaceId!, 'messages', m.id, { readBy: nextReadBy, updatedAt: updated.updatedAt });
        return updated;
      })
    }));
  }, [user, space, commitSpace]);

  const loadOlderMessages = useCallback(async (): Promise<number> => {
    if (!user?.spaceId || !space || space.messages.length === 0) return 0;
    const oldestTs = Math.min(...space.messages.map((m) => m.createdAt || Date.now()));
    const older = await loadOlderSpaceMessages(user.spaceId, oldestTs, 100);
    if (older.length < 100) setHasOlderMessages(false);
    if (older.length === 0) return 0;
    commitSpace((prev) => {
      const seen = new Set(prev.messages.map((m) => m.id));
      const uniqueOlder = older.filter((m) => !seen.has(m.id));
      return { ...prev, messages: [...uniqueOlder, ...prev.messages] };
    });
    return older.length;
  }, [user?.spaceId, space, commitSpace]);

  const deleteChatMessage = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, messages: prev.messages.filter((m) => m.id !== id) }));
      void deleteCloudDoc(user.spaceId, 'messages', id);
    },
    [user, commitSpace]
  );

  const toggleMessageReaction = useCallback(
    (msgId: string, emoji: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        messages: prev.messages.map((m) => {
          if (m.id !== msgId) return m;
          const nextReactions = { ...(m.reactions || {}) };
          if (nextReactions[user.uid] === emoji) delete nextReactions[user.uid];
          else nextReactions[user.uid] = emoji;
          const updated = { ...m, reactions: nextReactions };
          void syncCloudDoc(user.spaceId!, 'messages', msgId, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
    },
    [user, commitSpace]
  );

  const saveMessageTranslation = useCallback(
    (msgId: string, targetLang: Lang, text: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        messages: prev.messages.map((m) => {
          if (m.id !== msgId) return m;
          const updated = { ...m, translations: { ...(m.translations || {}), [targetLang]: text } };
          void syncCloudDoc(user.spaceId!, 'messages', msgId, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
    },
    [user, commitSpace]
  );

  const updatePresenceFields = useCallback(
    (patch: Partial<LoveSpaceData['presence'][string]>) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => {
        const current = prev.presence[user.uid] || {
          online: true,
          typing: false,
          holdingHand: false,
          mood: 'inLove' as MoodKey,
          energy: 80,
          lastSeen: Date.now()
        };
        const nextPresence = {
          ...prev.presence,
          [user.uid]: { ...current, ...patch, online: true, lastSeen: Date.now() }
        };
        void syncCloudDoc(user.spaceId!, 'presence', 'state', nextPresence);
        return { ...prev, presence: nextPresence };
      });
    },
    [user, commitSpace]
  );

  const setTyping = useCallback(
    (typing: boolean) => updatePresenceFields({ typing }),
    [updatePresenceFields]
  );

  const updateMood = useCallback(
    (mood: MoodKey, energy?: number) => {
      updatePresenceFields(energy !== undefined ? { mood, energy } : { mood });
    },
    [updatePresenceFields]
  );

  const sendHeartbeatPulse = useCallback(() => {
    setPulseTick((n) => n + 1);
    emitSpark();
    updatePresenceFields({ pulseAt: Date.now() });
    sendChatMessage({ type: 'pulse', text: t.chat.pulseBubble });
    playSoftChime();
    triggerGentleHaptic([18, 40, 22]);
    showToast(formatTemplate(t.home.pulseSent, { name: partner?.displayName || 'Partner' }));
  }, [updatePresenceFields, sendChatMessage, t.chat.pulseBubble, t.home.pulseSent, partner, showToast]);

  const submitDailyAnswer = useCallback(
    (questionId: string, answer: string) => {
      if (!user?.spaceId || !answer.trim()) return;
      commitSpace((prev) => ({
        ...prev,
        dailyQuestions: prev.dailyQuestions.map((q) => {
          if (q.id !== questionId) return q;
          const nextAnswers = { ...q.answers, [user.uid]: answer.trim() };
          const unlocked = Object.keys(nextAnswers).length >= 2;
          const updated = { ...q, answers: nextAnswers, unlocked };
          void syncCloudDoc(user.spaceId!, 'dailyQuestions', questionId, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
      playSoftChime();
    },
    [user, commitSpace]
  );

  const addDailyQuestion = useCallback(
    (prompt: LocalizedText) => {
      if (!user?.spaceId) return;
      const item: DailyQuestion = {
        id: `${formatDateKey()}-${Date.now().toString(36).slice(-4)}`,
        prompt,
        answers: {},
        unlocked: false,
        createdAt: Date.now()
      };
      commitSpace((prev) => ({
        ...prev,
        dailyQuestions: [item, ...prev.dailyQuestions]
      }));
      void syncCloudDoc(user.spaceId, 'dailyQuestions', item.id, item as unknown as Record<string, unknown>);
      playSoftChime();
    },
    [user, commitSpace]
  );

  const addEnvelope = useCallback(
    (env: Omit<Envelope, 'id' | 'authorUid' | 'recipientUid' | 'createdAt'>, shareInChat = true) => {
      if (!user?.spaceId || !partner) return;
      const spaceId = user.spaceId;
      const finalize = (safeBody: string) => {
        const item: Envelope = {
          ...env,
          body: safeBody,
          id: `env-${Date.now().toString(36)}`,
          authorUid: user.uid,
          recipientUid: partner.uid,
          createdAt: Date.now()
        };
        commitSpace((prev) => ({ ...prev, envelopes: [item, ...prev.envelopes] }));
        void syncCloudDoc(spaceId, 'envelopes', item.id, item as unknown as Record<string, unknown>);
        if (shareInChat) {
          sendChatMessage({
            type: item.type === 'capsule' ? 'capsule' : 'letter',
            text: env.body.slice(0, 140),
            refId: item.id,
            refTitle: item.title,
            refSubtitle: item.subtitle || (item.unlockOnRain ? t.letters.lockedRain : item.unlockDate)
          });
        }
        playSoftChime();
      };
      if (isE2eeEnabled(spaceId)) {
        void encryptIfEnabled(spaceId, env.body)
          .then(finalize)
          .catch(() => showToast('🔐 Encryption failed — letter not saved unencrypted.'));
      } else finalize(env.body);
    },
    [user, partner, commitSpace, sendChatMessage, t.letters.lockedRain, showToast]
  );

  const markEnvelopeRead = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        envelopes: prev.envelopes.map((e) => {
          if (e.id !== id || e.readAt) return e;
          const updated = { ...e, readAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'envelopes', id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
    },
    [user, commitSpace]
  );

  const addMemory = useCallback(
    (mem: Omit<Memory, 'id' | 'authorUid' | 'createdAt'>, shareInChat = true) => {
      if (!user?.spaceId) return;
      const spaceId = user.spaceId;
      const finalize = (safeStory: string) => {
        const item: Memory = {
          ...mem,
          story: safeStory,
          id: `mem-${Date.now().toString(36)}`,
          authorUid: user.uid,
          createdAt: Date.now()
        };
        commitSpace((prev) => ({ ...prev, memories: [item, ...prev.memories] }));
        void syncCloudDoc(spaceId, 'memories', item.id, item as unknown as Record<string, unknown>);
        if (shareInChat) {
          sendChatMessage({
            type: 'memory',
            text: mem.story,
            mediaUrl: item.imageUrl,
            refId: item.id,
            refTitle: item.title,
            refSubtitle: item.place || item.dateIso
          });
        }
        playSoftChime();
      };
      if (isE2eeEnabled(spaceId)) {
        void encryptIfEnabled(spaceId, mem.story)
          .then(finalize)
          .catch(() => showToast('🔐 Encryption failed — memory not saved unencrypted.'));
      } else finalize(mem.story);
    },
    [user, commitSpace, sendChatMessage, showToast]
  );

  const addWatchItem = useCallback(
    (item: Omit<WatchItem, 'id' | 'addedByUid' | 'isPriority' | 'watched' | 'createdAt'>) => {
      if (!user?.spaceId) return;
      const entry: WatchItem = {
        ...item,
        id: `w-${Date.now().toString(36)}`,
        addedByUid: user.uid,
        isPriority: false,
        watched: false,
        createdAt: Date.now()
      };
      commitSpace((prev) => ({ ...prev, watchList: [entry, ...prev.watchList] }));
      void syncCloudDoc(user.spaceId, 'watchList', entry.id, entry as unknown as Record<string, unknown>);
    },
    [user, commitSpace]
  );

  const toggleWatchPriority = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        watchList: prev.watchList.map((w) => {
          const next = w.id === id ? { ...w, isPriority: !w.isPriority } : { ...w, isPriority: false };
          void syncCloudDoc(user.spaceId!, 'watchList', next.id, next as unknown as Record<string, unknown>);
          return next;
        })
      }));
    },
    [user, commitSpace]
  );

  const toggleWatchWatched = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        watchList: prev.watchList.map((w) => {
          if (w.id !== id) return w;
          const next = { ...w, watched: !w.watched };
          void syncCloudDoc(user.spaceId!, 'watchList', id, next as unknown as Record<string, unknown>);
          return next;
        })
      }));
    },
    [user, commitSpace]
  );

  const addCoupon = useCallback(
    (coupon: Omit<Coupon, 'id' | 'createdByUid' | 'scratched' | 'claimed' | 'createdAt'>, shareInChat = true) => {
      if (!user?.spaceId) return;
      const entry: Coupon = {
        ...coupon,
        id: `cp-${Date.now().toString(36)}`,
        createdByUid: user.uid,
        scratched: false,
        claimed: false,
        createdAt: Date.now()
      };
      commitSpace((prev) => ({ ...prev, coupons: [entry, ...prev.coupons] }));
      void syncCloudDoc(user.spaceId, 'coupons', entry.id, entry as unknown as Record<string, unknown>);
      if (shareInChat) {
        sendChatMessage({
          type: 'coupon',
          text: entry.subtitle,
          refId: entry.id,
          refTitle: entry.title
        });
      }
    },
    [user, commitSpace, sendChatMessage]
  );

  const scratchCoupon = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        coupons: prev.coupons.map((c) => {
          if (c.id !== id || c.scratched) return c;
          const next = { ...c, scratched: true };
          void syncCloudDoc(user.spaceId!, 'coupons', id, next as unknown as Record<string, unknown>);
          return next;
        })
      }));
    },
    [user, commitSpace]
  );

  const claimCoupon = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        coupons: prev.coupons.map((c) => {
          if (c.id !== id) return c;
          const next = { ...c, scratched: true, claimed: true, claimedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'coupons', id, next as unknown as Record<string, unknown>);
          return next;
        })
      }));
      playSoftChime();
    },
    [user, commitSpace]
  );

  const voteDateIdea = useCallback(
    (id: string, vote: DateVote) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        dateMatch: prev.dateMatch.map((d) => {
          if (d.id !== id) return d;
          const next = { ...d, votes: { ...d.votes, [user.uid]: vote } };
          void syncCloudDoc(user.spaceId!, 'dateMatch', id, next as unknown as Record<string, unknown>);
          return next;
        })
      }));
    },
    [user, commitSpace]
  );

  const addDateIdea = useCallback(
    (idea: Omit<DateIdea, 'id' | 'votes' | 'createdAt'>) => {
      if (!user?.spaceId) return;
      const entry: DateIdea = {
        ...idea,
        id: `dt-${Date.now().toString(36)}`,
        votes: { [user.uid]: 'yes' },
        createdAt: Date.now()
      };
      commitSpace((prev) => ({ ...prev, dateMatch: [entry, ...prev.dateMatch] }));
      void syncCloudDoc(user.spaceId, 'dateMatch', entry.id, entry as unknown as Record<string, unknown>);
    },
    [user, commitSpace]
  );

  const addMixtapeTrack = useCallback(
    (track: Omit<MixtapeTrack, 'id' | 'addedByUid' | 'createdAt'>, shareInChat = true) => {
      if (!user?.spaceId) return;
      const entry: MixtapeTrack = {
        ...track,
        id: `tr-${Date.now().toString(36)}`,
        addedByUid: user.uid,
        createdAt: Date.now()
      };
      commitSpace((prev) => ({ ...prev, mixtape: [entry, ...prev.mixtape] }));
      void syncCloudDoc(user.spaceId, 'mixtape', entry.id, entry as unknown as Record<string, unknown>);
      if (shareInChat) {
        sendChatMessage({
          type: 'song',
          text: entry.dedication,
          refId: entry.id,
          refTitle: entry.title,
          refSubtitle: entry.artist
        });
      }
      playSoftChime();
    },
    [user, commitSpace, sendChatMessage]
  );

  const addGratitudeNote = useCallback(
    (text: string) => {
      if (!user?.spaceId || !text.trim()) return;
      const spaceId = user.spaceId;
      const finalize = (safeText: string) => {
        const note: GratitudeNote = {
          id: `gr-${Date.now().toString(36)}`,
          authorUid: user.uid,
          text: safeText,
          openedCount: 0,
          createdAt: Date.now()
        };
        commitSpace((prev) => ({ ...prev, gratitudeJar: [note, ...prev.gratitudeJar] }));
        void syncCloudDoc(spaceId, 'gratitudeJar', note.id, note as unknown as Record<string, unknown>);
        playSoftChime();
      };
      if (isE2eeEnabled(spaceId)) {
        void encryptIfEnabled(spaceId, text.trim())
          .then(finalize)
          .catch(() => showToast('🔐 Encryption failed — note not saved unencrypted.'));
      } else finalize(text.trim());
    },
    [user, commitSpace, showToast]
  );

  const sendSoftLanding = useCallback(
    (message: string, isReframed = false) => {
      if (!user?.spaceId || !partner || !message.trim()) return;
      const spaceId = user.spaceId;
      const finalize = (safeMsg: string) => {
        const item: SoftLandingMessage = {
          id: `sl-${Date.now().toString(36)}`,
          fromUid: user.uid,
          toUid: partner.uid,
          message: safeMsg,
          isReframed,
          createdAt: Date.now()
        };
        commitSpace((prev) => ({ ...prev, softLandings: [item, ...prev.softLandings] }));
        void syncCloudDoc(spaceId, 'softLandings', item.id, item as unknown as Record<string, unknown>);
        sendChatMessage({ type: 'text', text: message.trim() });
        playSoftChime();
      };
      if (isE2eeEnabled(spaceId)) {
        void encryptIfEnabled(spaceId, message.trim())
          .then(finalize)
          .catch(() => showToast('🔐 Encryption failed — message not sent unencrypted.'));
      } else finalize(message.trim());
    },
    [user, partner, commitSpace, sendChatMessage, showToast]
  );

  const acknowledgeSoftLanding = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        softLandings: prev.softLandings.map((s) => {
          if (s.id !== id) return s;
          const next = { ...s, acknowledgedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'softLandings', id, next as unknown as Record<string, unknown>);
          return next;
        })
      }));
    },
    [user, commitSpace]
  );

  const addMonthlyIssue = useCallback(
    (issue: LoveIssue) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, issues: [issue, ...prev.issues] }));
      void syncCloudDoc(user.spaceId, 'issues', issue.id, issue as unknown as Record<string, unknown>);
    },
    [user, commitSpace]
  );

  const saveItemTranslations = useCallback(
    (col: 'envelopes' | 'memories', id: string, translations: Record<string, Record<string, string>>) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => {
        const list = prev[col] as Array<{ id: string; translations?: Record<string, Record<string, string>> }>;
        const nextList = list.map((item) => {
          if (item.id !== id) return item;
          const updated = { ...item, translations: { ...(item.translations || {}), ...translations } };
          void syncCloudDoc(user.spaceId!, col, id, updated as unknown as Record<string, unknown>);
          return updated;
        });
        return { ...prev, [col]: nextList };
      });
    },
    [user, commitSpace]
  );

  const setLang = useCallback(
    (nextLang: Lang) => {
      setLangState(nextLang);
      if (user?.uid) {
        setUser((prev) => (prev ? { ...prev, preferredLang: nextLang } : prev));
        void updateUserProfileDetails(user.uid, user.username, user.spaceId, {
          preferredLang: nextLang
        });
      }
    },
    [user?.uid, user?.username, user?.spaceId]
  );

  const setTheme = useCallback(
    (nextTheme: ThemeMode) => {
      const root = document.documentElement;
      const apply = () => {
        root.classList.add('theme-switching');
        root.setAttribute('data-theme', nextTheme);
        void root.offsetHeight;
        setThemeState(nextTheme);
      };
      const finish = () => {
        window.requestAnimationFrame(() => root.classList.remove('theme-switching'));
      };
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const docWithVt = document as Document & {
        startViewTransition?: (cb: () => void) => { finished?: Promise<void> };
      };
      if (!prefersReduced && typeof docWithVt.startViewTransition === 'function') {
        try {
          const vt = docWithVt.startViewTransition(apply);
          if (vt?.finished) {
            void vt.finished.finally(finish);
          } else {
            window.setTimeout(finish, 480);
          }
        } catch {
          apply();
          finish();
        }
      } else {
        apply();
        finish();
      }
      if (user?.uid) {
        setUser((prev) => (prev ? { ...prev, theme: nextTheme } : prev));
        void updateUserProfileDetails(user.uid, user.username, user.spaceId, {
          theme: nextTheme
        });
      }
    },
    [user?.uid, user?.username, user?.spaceId]
  );

  const setSceneModel = useCallback(
    (nextModel: SceneModelKey) => {
      setSceneModelState(nextModel);
      try {
        localStorage.setItem(SCENE_KEY, nextModel);
      } catch {
        // ignore
      }
      if (user?.uid) {
        setUser((prev) => (prev ? { ...prev, sceneModel: nextModel } : prev));
        void updateUserProfileDetails(user.uid, user.username, user.spaceId, {
          sceneModel: nextModel
        });
      }
    },
    [user?.uid, user?.username, user?.spaceId]
  );

  const focusMapAt = useCallback((lat: number, lng: number, label?: string) => {
    setFocusedMapCoords({ lat, lng, label });
    setMomentsSubTab('atlas');
    setActiveTab('moments');
  }, []);

  const clearFocusedMapCoords = useCallback(() => setFocusedMapCoords(null), []);

  const updateMyLiveLocation = useCallback(
    async (shareWithPartner = true): Promise<boolean> => {
      if (locating) return false;
      setLocating(true);
      try {
        const loc = await requestBrowserLocation(lang);
        if (user?.spaceId) {
          updatePresenceFields({
            lat: loc.lat,
            lng: loc.lng,
            locationLabel: loc.label,
            locationUpdatedAt: Date.now(),
            shareLocation: shareWithPartner
          });
          commitSpace((prev) => {
            const nextConfig = {
              ...prev.config,
              weatherLocation: { city: loc.city, lat: loc.lat, lng: loc.lng }
            };
            void syncCloudDoc(user.spaceId!, null, user.spaceId!, nextConfig as unknown as Record<string, unknown>);
            return { ...prev, config: nextConfig };
          });
        }
        showToast(`📍 ${loc.label}`);
        return true;
      } catch {
        showToast(t.location.gpsDenied);
        return false;
      } finally {
        setLocating(false);
      }
    },
    [locating, lang, user?.spaceId, updatePresenceFields, commitSpace, showToast, t.location.gpsDenied]
  );

  const stopSharingLocation = useCallback(() => {
    updatePresenceFields({ shareLocation: false });
    showToast(t.location.shareOff);
  }, [updatePresenceFields, showToast, t.location.shareOff]);

  const toggleTheme = useCallback(() => {
    const idx = VALID_THEMES.indexOf(theme);
    const next = VALID_THEMES[(idx + 1) % VALID_THEMES.length];
    setTheme(next);
  }, [theme, setTheme]);

  const syncFromGoogleAccount = useCallback(async (): Promise<boolean> => {
    if (!user) return false;
    try {
      const updated = await syncGoogleAccountProfile(user);
      if (!updated) {
        showToast(t.dashboard.syncFailed);
        return false;
      }
      setUser(updated);
      if (updated.spaceId) {
        commitSpace((prev) => {
          const existing = prev.config.memberProfiles[updated.uid];
          if (!existing) return prev;
          return {
            ...prev,
            config: {
              ...prev.config,
              memberProfiles: {
                ...prev.config.memberProfiles,
                [updated.uid]: {
                  ...existing,
                  displayName: updated.displayName,
                  photoUrl: updated.photoUrl
                }
              }
            }
          };
        });
      }
      showToast(t.dashboard.syncedGoogle);
      return true;
    } catch {
      showToast(t.dashboard.syncFailed);
      return false;
    }
  }, [user, commitSpace, showToast, t.dashboard.syncedGoogle, t.dashboard.syncFailed]);

  const updateMyProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!user?.uid) return;
      const cleanPatch = { ...patch };
      if (typeof cleanPatch.displayName === 'string' && !cleanPatch.displayName.trim()) {
        delete cleanPatch.displayName;
      }
      setUser((prev) => (prev ? { ...prev, ...cleanPatch } : prev));
      if (user.spaceId) {
        commitSpace((prev) => {
          const existing = prev.config.memberProfiles[user.uid];
          if (!existing) return prev;
          const nextCard: PublicUserCard = {
            ...existing,
            displayName: cleanPatch.displayName || existing.displayName,
            photoUrl: cleanPatch.photoUrl !== undefined ? cleanPatch.photoUrl : existing.photoUrl,
            bio: cleanPatch.bio !== undefined ? cleanPatch.bio : existing.bio,
            birthday: cleanPatch.birthday !== undefined ? cleanPatch.birthday : existing.birthday,
            city: cleanPatch.city !== undefined ? cleanPatch.city : existing.city,
            loveLanguage: cleanPatch.loveLanguage !== undefined ? cleanPatch.loveLanguage : existing.loveLanguage,
            favoriteSong: cleanPatch.favoriteSong !== undefined ? cleanPatch.favoriteSong : existing.favoriteSong,
            favoriteDrink: cleanPatch.favoriteDrink !== undefined ? cleanPatch.favoriteDrink : existing.favoriteDrink,
            favoriteFlower: cleanPatch.favoriteFlower !== undefined ? cleanPatch.favoriteFlower : existing.favoriteFlower,
            statusQuote: cleanPatch.statusQuote !== undefined ? cleanPatch.statusQuote : existing.statusQuote,
            theme: cleanPatch.theme !== undefined ? cleanPatch.theme : existing.theme
          };
          return {
            ...prev,
            config: {
              ...prev.config,
              memberProfiles: {
                ...prev.config.memberProfiles,
                [user.uid]: nextCard
              }
            }
          };
        });
      }
      await updateUserProfileDetails(user.uid, user.username, user.spaceId, cleanPatch);
    },
    [user?.uid, user?.username, user?.spaceId, commitSpace]
  );

  const dropInstantPhoto = useCallback(
    async (imageUrl: string, caption?: string) => {
      if (!user?.spaceId) return;
      const latestDrop = {
        imageUrl,
        caption: caption?.trim() || undefined,
        authorUid: user.uid,
        createdAt: Date.now()
      };
      commitSpace((prev) => ({
        ...prev,
        config: { ...prev.config, latestDrop }
      }));
      await syncCloudDoc(user.spaceId, null, user.spaceId, {
        latestDrop,
        updatedAt: Date.now()
      });
      playDropShutter();
      showToast(t.halo.droppedToast);
    },
    [user, commitSpace, showToast, t.halo.droppedToast]
  );

  const updateSpaceSettings = useCallback(
    (patch: {
      anniversaryDate?: string;
      weatherLocation?: WeatherLocation;
      coupleTitle?: string;
      coupleMotto?: string;
      coverPhotoUrl?: string;
    }) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => {
        const nextConfig = { ...prev.config, ...patch };
        void syncCloudDoc(user.spaceId!, null, user.spaceId!, nextConfig as unknown as Record<string, unknown>);
        return { ...prev, config: nextConfig };
      });
      showToast(t.modals.saved);
    },
    [user, commitSpace, showToast, t.modals.saved]
  );

  // Universal Wave-2 Edit / Delete CRUD Helpers
  const editEnvelope = useCallback(
    (id: string, patch: Partial<Pick<Envelope, 'title' | 'subtitle' | 'body' | 'unlockDate'>>) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        envelopes: prev.envelopes.map((e) => {
          if (e.id !== id) return e;
          const updated = { ...e, ...patch, updatedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'envelopes', id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
      showToast(t.modals.saved);
    },
    [user, commitSpace, showToast, t.modals.saved]
  );

  const editMemory = useCallback(
    (id: string, patch: Partial<Pick<Memory, 'title' | 'story' | 'place' | 'dateIso'>>) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        memories: prev.memories.map((m) => {
          if (m.id !== id) return m;
          const updated = { ...m, ...patch, updatedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'memories', id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
      showToast(t.modals.saved);
    },
    [user, commitSpace, showToast, t.modals.saved]
  );

  const deleteMemory = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, memories: prev.memories.filter((m) => m.id !== id) }));
      void deleteCloudDoc(user.spaceId, 'memories', id);
    },
    [user, commitSpace]
  );

  const editGratitudeNote = useCallback(
    (id: string, text: string) => {
      if (!user?.spaceId || !text.trim()) return;
      commitSpace((prev) => ({
        ...prev,
        gratitudeJar: prev.gratitudeJar.map((g) => {
          if (g.id !== id) return g;
          const updated = { ...g, text: text.trim(), updatedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'gratitudeJar', id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
      showToast(t.modals.saved);
    },
    [user, commitSpace, showToast, t.modals.saved]
  );

  const deleteGratitudeNote = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, gratitudeJar: prev.gratitudeJar.filter((g) => g.id !== id) }));
      void deleteCloudDoc(user.spaceId, 'gratitudeJar', id);
    },
    [user, commitSpace]
  );

  const editWatchItem = useCallback(
    (id: string, patch: Partial<Pick<WatchItem, 'title' | 'url' | 'durationLabel' | 'note' | 'category'>>) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        watchList: prev.watchList.map((w) => {
          if (w.id !== id) return w;
          const updated = { ...w, ...patch, updatedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'watchList', id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
      showToast(t.modals.saved);
    },
    [user, commitSpace, showToast, t.modals.saved]
  );

  const deleteWatchItem = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, watchList: prev.watchList.filter((w) => w.id !== id) }));
      void deleteCloudDoc(user.spaceId, 'watchList', id);
    },
    [user, commitSpace]
  );

  const editCoupon = useCallback(
    (id: string, patch: Partial<Pick<Coupon, 'title' | 'subtitle' | 'iconKey'>>) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        coupons: prev.coupons.map((c) => {
          if (c.id !== id) return c;
          const updated = { ...c, ...patch, updatedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'coupons', id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
      showToast(t.modals.saved);
    },
    [user, commitSpace, showToast, t.modals.saved]
  );

  const deleteCoupon = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, coupons: prev.coupons.filter((c) => c.id !== id) }));
      void deleteCloudDoc(user.spaceId, 'coupons', id);
    },
    [user, commitSpace]
  );

  const editDateIdea = useCallback(
    (id: string, patch: Partial<Pick<DateIdea, 'title' | 'subtitle' | 'tag'>>) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        dateMatch: prev.dateMatch.map((d) => {
          if (d.id !== id) return d;
          const updated = { ...d, ...patch, updatedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'dateMatch', id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
      showToast(t.modals.saved);
    },
    [user, commitSpace, showToast, t.modals.saved]
  );

  const deleteDateIdea = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, dateMatch: prev.dateMatch.filter((d) => d.id !== id) }));
      void deleteCloudDoc(user.spaceId, 'dateMatch', id);
    },
    [user, commitSpace]
  );

  const editMixtapeTrack = useCallback(
    (id: string, patch: Partial<Pick<MixtapeTrack, 'title' | 'artist' | 'url' | 'dedication'>>) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        mixtape: prev.mixtape.map((tr) => {
          if (tr.id !== id) return tr;
          const updated = { ...tr, ...patch, updatedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'mixtape', id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
      showToast(t.modals.saved);
    },
    [user, commitSpace, showToast, t.modals.saved]
  );

  const deleteMixtapeTrack = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, mixtape: prev.mixtape.filter((tr) => tr.id !== id) }));
      void deleteCloudDoc(user.spaceId, 'mixtape', id);
    },
    [user, commitSpace]
  );

  const deleteDailyQuestion = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, dailyQuestions: prev.dailyQuestions.filter((q) => q.id !== id) }));
      void deleteCloudDoc(user.spaceId, 'dailyQuestions', id);
    },
    [user, commitSpace]
  );

  const addPassportStamp = useCallback(
    (stamp: Omit<PassportStamp, 'id' | 'authorUid' | 'createdAt'>) => {
      if (!user?.spaceId) return;
      const entry: PassportStamp = {
        ...stamp,
        id: `ps-${Date.now().toString(36)}`,
        authorUid: user.uid,
        createdAt: Date.now()
      };
      commitSpace((prev) => ({ ...prev, passportStamps: [entry, ...(prev.passportStamps || [])] }));
      void syncCloudDoc(user.spaceId, 'passportStamps', entry.id, entry as unknown as Record<string, unknown>);
      playSoftChime();
    },
    [user, commitSpace]
  );

  const editPassportStamp = useCallback(
    (id: string, patch: Partial<Pick<PassportStamp, 'city' | 'country' | 'dateIso' | 'status' | 'note'>>) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        passportStamps: (prev.passportStamps || []).map((ps) => {
          if (ps.id !== id) return ps;
          const updated = { ...ps, ...patch, updatedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'passportStamps', id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
      showToast(t.modals.saved);
    },
    [user, commitSpace, showToast, t.modals.saved]
  );

  const deletePassportStamp = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, passportStamps: (prev.passportStamps || []).filter((ps) => ps.id !== id) }));
      void deleteCloudDoc(user.spaceId, 'passportStamps', id);
    },
    [user, commitSpace]
  );

  const addRhythmEvent = useCallback(
    (ev: Omit<RhythmEvent, 'id' | 'authorUid' | 'createdAt'>) => {
      if (!user?.spaceId) return;
      const entry: RhythmEvent = {
        ...ev,
        id: `rh-${Date.now().toString(36)}`,
        authorUid: user.uid,
        createdAt: Date.now()
      };
      commitSpace((prev) => ({ ...prev, rhythmEvents: [entry, ...(prev.rhythmEvents || [])] }));
      void syncCloudDoc(user.spaceId, 'rhythmEvents', entry.id, entry as unknown as Record<string, unknown>);
      playSoftChime();
    },
    [user, commitSpace]
  );

  const editRhythmEvent = useCallback(
    (id: string, patch: Partial<Pick<RhythmEvent, 'title' | 'dateIso' | 'category' | 'note'>>) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({
        ...prev,
        rhythmEvents: (prev.rhythmEvents || []).map((ev) => {
          if (ev.id !== id) return ev;
          const updated = { ...ev, ...patch, updatedAt: Date.now() };
          void syncCloudDoc(user.spaceId!, 'rhythmEvents', id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      }));
      showToast(t.modals.saved);
    },
    [user, commitSpace, showToast, t.modals.saved]
  );

  const deleteRhythmEvent = useCallback(
    (id: string) => {
      if (!user?.spaceId) return;
      commitSpace((prev) => ({ ...prev, rhythmEvents: (prev.rhythmEvents || []).filter((ev) => ev.id !== id) }));
      void deleteCloudDoc(user.spaceId, 'rhythmEvents', id);
    },
    [user, commitSpace]
  );

  const openSettings = useCallback((tab: 'account' | 'prefs' = 'account') => {
    setSettingsInitialTab(tab);
    setActiveModal('settings');
  }, []);

  useEffect(() => {
    if (activeModal === null) setSettingsInitialTab('account');
  }, [activeModal]);

  const value: LoveContextValue = {
    lang,
    setLang,
    dir,
    t,
    fmt: formatTemplate,
    theme,
    setTheme,
    toggleTheme,
    sceneModel,
    setSceneModel,
    locating,
    updateMyLiveLocation,
    stopSharingLocation,
    focusedMapCoords,
    focusMapAt,
    clearFocusedMapCoords,
    authReady,
    user,
    setUser,
    partner,
    space,
    incomingRequests,
    outgoingRequests,
    acceptOrDeclineRequest,
    signOut,
    activeTab,
    setActiveTab,
    momentsSubTab,
    setMomentsSubTab,
    togetherSubTab,
    setTogetherSubTab,
    watchPartyTarget,
    openWatchParty,
    e2eeVersion,
    bumpE2eeVersion,
    pendingChatDraft,
    consumePendingChatDraft,
    selectedLetterId,
    setSelectedLetterId,
    activeModal,
    setActiveModal,
    settingsInitialTab,
    openSettings,
    composerKind,
    openComposer,
    cancelOutgoingRequest,
    unpairPartner,
    deleteEnvelope,
    editEnvelope,
    editChatMessage,
    deleteChatMessage,
    editMemory,
    deleteMemory,
    editGratitudeNote,
    deleteGratitudeNote,
    editWatchItem,
    deleteWatchItem,
    editCoupon,
    deleteCoupon,
    editDateIdea,
    deleteDateIdea,
    editMixtapeTrack,
    deleteMixtapeTrack,
    deleteDailyQuestion,
    addPassportStamp,
    editPassportStamp,
    deletePassportStamp,
    addRhythmEvent,
    editRhythmEvent,
    deleteRhythmEvent,
    resetDateVotes,
    daysTogether,
    pulseTick,
    weather,
    demoRainPreview,
    setDemoRainPreview,
    rainAmbientActive,
    setRainAmbientActive,
    toast,
    toasts,
    dismissToast,
    showToast,
    markChatMessagesRead,
    loadOlderMessages,
    hasOlderMessages,
    sendChatMessage,
    toggleMessageReaction,
    saveMessageTranslation,
    setTyping,
    updateMood,
    updatePresenceFields,
    sendHeartbeatPulse,
    submitDailyAnswer,
    addDailyQuestion,
    addEnvelope,
    markEnvelopeRead,
    addMemory,
    addWatchItem,
    toggleWatchPriority,
    toggleWatchWatched,
    addCoupon,
    scratchCoupon,
    claimCoupon,
    voteDateIdea,
    addDateIdea,
    addMixtapeTrack,
    addGratitudeNote,
    sendSoftLanding,
    acknowledgeSoftLanding,
    addMonthlyIssue,
    saveItemTranslations,
    updateMyProfile,
    syncFromGoogleAccount,
    dropInstantPhoto,
    updateSpaceSettings,
    cloudReady: isFirebaseReady()
  };

  return <LoveContext.Provider value={value}>{children}</LoveContext.Provider>;
};

export function useLove(): LoveContextValue {
  const ctx = useContext(LoveContext);
  if (!ctx) throw new Error('useLove must be used inside LoveProvider');
  return ctx;
}

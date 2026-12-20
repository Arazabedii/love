export type Lang = 'en' | 'fa' | 'it' | 'tr';

export type ThemeMode =
  | 'aurora'
  | 'pearl'
  | 'sapphire'
  | 'emerald'
  | 'sunset'
  | 'sakura'
  | 'champagne'
  | 'cashmere'
  | 'espresso';

export type SceneModelKey = 'crystal' | 'heart' | 'galaxy' | 'planet' | 'lotus' | 'prism' | 'sanctuary';

export type NavTab = 'home' | 'chat' | 'letters' | 'moments' | 'together' | 'dashboard';

export type MoodKey = 'inLove' | 'missingYou' | 'cozy' | 'playful' | 'hug' | 'calm';

export type LoveLanguageKey = 'words' | 'time' | 'touch' | 'acts' | 'gifts';

export type LocalizedText = Record<Lang, string>;

export type TranslationCache = Partial<Record<Lang, Record<string, string>>>;

export interface PersonalDetails {
  bio?: string;
  birthday?: string; // YYYY-MM-DD (Gregorian)
  city?: string;
  loveLanguage?: LoveLanguageKey;
  favoriteSong?: string;
  favoriteDrink?: string;
  favoriteFlower?: string;
  statusQuote?: string;
  theme?: ThemeMode;
  sceneModel?: SceneModelKey;
}

export interface UserProfile extends PersonalDetails {
  uid: string;
  username: string;
  displayName: string;
  email?: string;
  photoUrl?: string;
  avatarGradient: string;
  spaceId: string | null;
  partnerUid: string | null;
  preferredLang: Lang;
  createdAt: number;
}

/** Public-safe directory doc inside usernames/{username} — strictly NO email/PII */
export interface PublicUserCard extends PersonalDetails {
  uid: string;
  username: string;
  displayName: string;
  photoUrl?: string;
  avatarGradient: string;
  createdAt: number;
}

export interface ConnectionRequest {
  id: string; // `${fromUid}_${toUid}`
  fromUid: string;
  fromUsername: string;
  fromDisplayName: string;
  fromPhotoUrl?: string;
  fromGradient: string;
  toUid: string;
  toUsername: string;
  toDisplayName: string;
  note?: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
  updatedAt: number;
}

export interface WeatherLocation {
  city: string;
  lat: number;
  lng: number;
}

export interface LatestDrop {
  imageUrl: string;
  caption?: string;
  authorUid: string;
  createdAt: number;
}

export interface CanvasStroke {
  color: string;
  width: number;
  points: number[]; // flat normalized [x0, y0, x1, y1, ...] in 0..1
}

export interface SpaceConfig {
  spaceId: string;
  members: string[]; // [uidA, uidB]
  memberProfiles: Record<string, PublicUserCard>;
  anniversaryDate: string; // YYYY-MM-DD (Gregorian)
  weatherLocation: WeatherLocation;
  coupleTitle?: string;
  coupleMotto?: string;
  coverPhotoUrl?: string;
  latestDrop?: LatestDrop | null;
  createdAt: number;
}

export type ChatMessageType =
  | 'text'
  | 'photo'
  | 'voice'
  | 'letter'
  | 'capsule'
  | 'coupon'
  | 'memory'
  | 'song'
  | 'pulse';

export interface ChatMessage {
  id: string;
  senderUid: string;
  type: ChatMessageType;
  text: string;
  mediaUrl?: string;
  audioDurationSec?: number;
  refId?: string;
  refTitle?: string;
  refSubtitle?: string;
  replyToId?: string;
  replyToText?: string;
  reactions: Record<string, string>; // { [uid]: emoji }
  readBy: string[];
  translations?: Partial<Record<Lang, string>>;
  createdAt: number;
}

export interface DailyQuestion {
  id: string; // YYYY-MM-DD (Gregorian)
  prompt: LocalizedText;
  answers: Record<string, string>; // keyed by uid
  unlocked: boolean;
  createdAt?: number;
}

export interface EnvelopePlaceLock {
  label: string;
  lat: number;
  lng: number;
  radiusKm?: number;
}

export interface Envelope {
  id: string;
  authorUid: string;
  recipientUid: string;
  type: 'openWhen' | 'capsule';
  unlockDate?: string; // YYYY-MM-DD (Gregorian)
  unlockOnRain?: boolean;
  unlockMood?: MoodKey;
  unlockPlace?: EnvelopePlaceLock;
  title: string;
  subtitle?: string;
  body: string;
  translations?: TranslationCache;
  audioUrl?: string;
  audioDurationSec?: number;
  readAt?: number;
  createdAt: number;
}

export interface WatchItem {
  id: string;
  title: string;
  url?: string;
  category: 'shortClip' | 'movie' | 'documentary' | 'animation' | 'reel';
  durationLabel: string;
  note: string;
  addedByUid: string;
  isPriority: boolean;
  watched: boolean;
  reaction?: 'loved' | 'cozy' | 'laugh';
  translations?: TranslationCache;
  createdAt: number;
}

export interface Coupon {
  id: string;
  createdByUid: string;
  title: string;
  subtitle: string;
  scratched: boolean;
  claimed: boolean;
  claimedAt?: number;
  iconKey: 'tea' | 'dinner' | 'coffee' | 'peace' | 'walk' | 'star';
  translations?: TranslationCache;
  createdAt: number;
}

export type DateVote = 'yes' | 'maybe' | 'later';

export interface DateIdea {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  votes: Record<string, DateVote>; // keyed by uid
  translations?: TranslationCache;
  createdAt: number;
}

export interface MixtapeTrack {
  id: string;
  title: string;
  artist: string;
  url?: string;
  dedication: string;
  addedByUid: string;
  vinylColor: 'rose' | 'violet' | 'peach';
  translations?: TranslationCache;
  createdAt: number;
}

export interface Memory {
  id: string;
  authorUid: string;
  dateIso: string; // YYYY-MM-DD (Gregorian)
  place?: string;
  coords?: { lat: number; lng: number };
  imageUrl?: string;
  title: string;
  story: string;
  translations?: TranslationCache;
  createdAt: number;
}

export interface GratitudeNote {
  id: string;
  authorUid: string;
  text: string;
  translations?: TranslationCache;
  openedCount: number;
  createdAt: number;
}

export interface SoftLandingMessage {
  id: string;
  fromUid: string;
  toUid: string;
  message: string;
  isReframed?: boolean;
  acknowledgedAt?: number;
  createdAt: number;
}

export interface LoveIssue {
  id: string;
  issueNumber: number;
  monthLabel: string; // Gregorian
  lang: Lang;
  editorialTitle: string;
  editorialSummary: string;
  highlights: string[];
  stats: {
    memoriesCount: number;
    lettersCount: number;
    messagesCount: number;
    questionsCount: number;
  };
  coverPhoto?: string;
  createdAt: number;
}

export interface MemberPresence {
  online: boolean;
  typing: boolean;
  holdingHand: boolean;
  holdingHandUpdatedAt?: number;
  touchX?: number | null;
  touchY?: number | null;
  mood: MoodKey;
  energy: number; // 0..100
  statusText?: string;
  pulseAt?: number;
  lat?: number;
  lng?: number;
  locationLabel?: string;
  locationUpdatedAt?: number;
  shareLocation?: boolean;
  timezone?: string;
  temperatureC?: number;
  weatherCode?: number;
  lastSeen: number;
}

export interface DualMomentPhoto {
  imageUrl: string;
  caption?: string;
  takenAt: number;
}

export interface DualMomentState {
  id: string;
  prompt: string;
  requestedBy: string;
  requestedAt: number;
  expiresAt: number;
  photos: Record<string, DualMomentPhoto>;
  savedToMemories?: boolean;
  updatedAt: number;
}

export type SyncLoungeScene = 'off' | 'rain' | 'fireplace' | 'ocean' | 'cafe' | 'night';

export interface SyncLoungeState {
  scene: SyncLoungeScene;
  playing: boolean;
  startedBy: string;
  activeUids: string[];
  lastReaction?: { emoji: string; byUid: string; at: number } | null;
  updatedAt: number;
}

export interface MicroGameState {
  id: string;
  mode: 'trivia' | 'sketch';
  question: string;
  options?: string[];
  secretWord?: string;
  correctIndex?: number | null;
  creatorUid: string;
  answers: Record<string, string | number>;
  scores: Record<string, number>;
  updatedAt: number;
}

export interface EveningRitualResult {
  ritualTitle: string;
  description: string;
  gentlePrompt: string;
  musicVibe: string;
  source: 'gemini' | 'offline';
}

export interface WeatherSnapshot {
  temperatureC: number;
  weatherCode: number;
  isRainy: boolean;
  label: string;
  city: string;
  fetchedAt: number;
}

export interface PassportStamp {
  id: string;
  city: string;
  country: string;
  dateIso?: string; // YYYY-MM-DD (Gregorian)
  status: 'visited' | 'dream';
  note?: string;
  authorUid: string;
  createdAt: number;
  updatedAt?: number;
}

export type RhythmCategory = 'reunion' | 'trip' | 'milestone' | 'date' | 'life';

export interface RhythmEvent {
  id: string;
  title: string;
  dateIso: string; // YYYY-MM-DD (Gregorian)
  category: RhythmCategory;
  note?: string;
  authorUid: string;
  createdAt: number;
  updatedAt?: number;
}

export interface CallSignalingState {
  id: string;
  callerUid: string;
  mode: 'audio' | 'video';
  status: 'ringing' | 'active' | 'ended';
  offer?: string;
  answer?: string;
  callerCandidates?: string[];
  calleeCandidates?: string[];
  updatedAt: number;
}

export interface WatchPartyState {
  itemId?: string;
  title: string;
  url: string;
  playing: boolean;
  currentTimeSec: number;
  updatedBy: string;
  lastReaction?: { emoji: string; byUid: string; at: number } | null;
  updatedAt: number;
}

export interface NightstandMemberState {
  sleeping: boolean;
  morningNote?: string;
  wakeAt?: string;
  updatedAt: number;
}

export interface NightstandState {
  members: Record<string, NightstandMemberState>;
  updatedAt: number;
}

export interface LoveSpaceData {
  config: SpaceConfig;
  messages: ChatMessage[];
  dailyQuestions: DailyQuestion[];
  envelopes: Envelope[];
  watchList: WatchItem[];
  coupons: Coupon[];
  dateMatch: DateIdea[];
  mixtape: MixtapeTrack[];
  memories: Memory[];
  gratitudeJar: GratitudeNote[];
  softLandings: SoftLandingMessage[];
  issues: LoveIssue[];
  passportStamps: PassportStamp[];
  rhythmEvents: RhythmEvent[];
  presence: Record<string, MemberPresence>; // keyed by real uid
}

export interface FirebaseRuntimeConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface SkyLantern {
  id: string;
  text: string;
  color: 'rose' | 'violet' | 'amber' | 'pearl';
  authorUid: string;
  sparks: number;
  createdAt: number;
}

export interface SkyLanternsState {
  lanterns: SkyLantern[];
  updatedAt: number;
}

export type ActiveModal =
  | null
  | 'skyLanterns'
  | 'canvas'
  | 'dualMoment'
  | 'memoryReel'
  | 'daySummary'
  | 'softLanding'
  | 'eveningCurator'
  | 'aiCompanion'
  | 'composer'
  | 'settings'
  | 'commandPalette'
  | 'privateCall'
  | 'watchParty'
  | 'nightstand';

export type ComposerKind = 'letter' | 'capsule' | 'memory' | 'coupon' | 'song';

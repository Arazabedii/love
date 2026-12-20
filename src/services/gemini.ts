import { getActiveFirebaseApp } from './firebase';
import type {
  ComposerKind,
  Coupon,
  EveningRitualResult,
  Lang,
  LocalizedText,
  WatchItem
} from '../types';

const RUNTIME_GEMINI_KEY_STORAGE = 'love_v2_gemini_api_key';

export function getSavedGeminiKey(): string {
  try {
    return (localStorage.getItem(RUNTIME_GEMINI_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function saveGeminiKey(key: string): void {
  const clean = key.trim();
  if (clean) localStorage.setItem(RUNTIME_GEMINI_KEY_STORAGE, clean);
  else localStorage.removeItem(RUNTIME_GEMINI_KEY_STORAGE);
}

function getEffectiveClientKey(): string {
  return getSavedGeminiKey() || ((import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() || '');
}

export type AiModelChoice = 'helium' | 'neon';
export type AiThinkingLevel = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';

export const HELIUM_LEVELS: readonly AiThinkingLevel[] = ['minimal', 'low', 'medium', 'high', 'xhigh'];
export const NEON_LEVELS: readonly AiThinkingLevel[] = ['low', 'medium', 'high', 'xhigh'];

const AI_MODEL_STORAGE = 'halo_ai_model';
const AI_THINKING_STORAGE = 'halo_ai_thinking';

export function getSavedAiModel(): AiModelChoice {
  try {
    const val = localStorage.getItem(AI_MODEL_STORAGE);
    return val === 'neon' ? 'neon' : 'helium';
  } catch {
    return 'helium';
  }
}

export function saveAiModel(choice: AiModelChoice): void {
  try {
    localStorage.setItem(AI_MODEL_STORAGE, choice);
  } catch {
    // ignore storage errors
  }
}

export function getSavedAiThinking(): AiThinkingLevel {
  try {
    const val = localStorage.getItem(AI_THINKING_STORAGE);
    if (val === 'minimal' || val === 'low' || val === 'medium' || val === 'high' || val === 'xhigh') {
      return val;
    }
    return 'medium';
  } catch {
    return 'medium';
  }
}

export function saveAiThinking(level: AiThinkingLevel): void {
  try {
    localStorage.setItem(AI_THINKING_STORAGE, level);
  } catch {
    // ignore storage errors
  }
}

export function clampThinkingForModel(model: string, level: AiThinkingLevel): AiThinkingLevel {
  if (model === 'gemini-4-neon' && level === 'minimal') return 'low';
  return level;
}

function maxOutputTokensForLevel(level: AiThinkingLevel): number {
  switch (level) {
    case 'xhigh':
      return 32768;
    case 'high':
      return 16384;
    case 'medium':
      return 8192;
    case 'low':
    case 'minimal':
    default:
      return 4096;
  }
}

const HELIUM_CASCADE = ['gemini-helium', 'gemini-4-neon'] as const;

const NEON_CASCADE = ['gemini-4-neon', 'gemini-helium'] as const;

function getPreferredModels(): readonly string[] {
  return getSavedAiModel() === 'neon' ? NEON_CASCADE : HELIUM_CASCADE;
}

function buildThinkingConfig(
  model: string,
  level: AiThinkingLevel
): Record<string, unknown> {
  if (/^gemini-(helium|4-)/.test(model)) {
    const safeLevel = clampThinkingForModel(model, level);
    return { thinkingConfig: { thinkingLevel: safeLevel.toUpperCase() } };
  }
  return {};
}

let cachedDirectModel: string | null = null;
let cachedFirebaseModel: string | null = null;

function orderModels(models: readonly string[], cached: string | null): string[] {
  if (!cached || !models.includes(cached)) return [...models];
  return [cached, ...models.filter((m) => m !== cached)];
}

function pickRotatingFallback<T>(pool: T[], avoid: string[] = [], getKey?: (item: T) => string): T {
  const avoidLower = new Set(avoid.map((a) => a.trim().toLowerCase()));
  const fresh = getKey ? pool.filter((item) => !avoidLower.has(getKey(item).trim().toLowerCase())) : pool;
  const list = fresh.length > 0 ? fresh : pool;
  return list[Math.floor(Math.random() * list.length)];
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface CompanionAction {
  sendableMessage?: string;
  place?: { title: string; place: string; story: string; lat: number; lng: number };
  dateIdea?: { title: string; subtitle: string; tag: string };
}

export interface CoupleFullContext {
  myName: string;
  partnerName: string;
  myBio?: string;
  partnerBio?: string;
  myLoveLanguage?: string;
  partnerLoveLanguage?: string;
  myMood: string;
  partnerMood?: string;
  myEnergy?: number;
  partnerEnergy?: number;
  daysTogether: number;
  city: string;
  myCoords?: { lat: number; lng: number };
  partnerCoords?: { lat: number; lng: number };
  distanceKm?: number | null;
  weather?: string;
  recentMemories?: string[];
  recentMessages?: string[];
  memoryNotes?: string[];
  myBirthdayDays?: number | null;
  partnerBirthdayDays?: number | null;
}

export function hasPersonalGeminiKey(): boolean {
  return getEffectiveClientKey().length > 0;
}

export function isGeminiLiveConfigured(): boolean {
  return getEffectiveClientKey().length > 0 || Boolean(getActiveFirebaseApp());
}

export async function testLiveGemini(): Promise<{ ok: boolean; model?: string; error?: string }> {
  const key = getEffectiveClientKey();
  if (!key) return { ok: false, error: 'Missing API key' };
  for (const model of orderModels(getPreferredModels(), cachedDirectModel)) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Return ONLY JSON: {"ok":true}' }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        }
      );
      if (res.ok) {
        cachedDirectModel = model;
        return { ok: true, model };
      }
    } catch {
      // try next model
    }
  }
  return { ok: false, error: 'Could not reach Gemini API with this key' };
}

function parseInlineMedia(
  dataUrl?: string,
  prefix: 'image/' | 'audio/' = 'image/'
): { mimeType: string; data: string } | null {
  if (!dataUrl || !dataUrl.startsWith(`data:${prefix}`)) return null;
  const escaped = prefix.replace('/', '\\/');
  const match = dataUrl.match(new RegExp(`^data:(${escaped}[a-zA-Z0-9.+_-]+)(?:;[^,]*)?;base64,(.+)$`));
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function parseInlineImage(dataUrl?: string): { mimeType: string; data: string } | null {
  return parseInlineMedia(dataUrl, 'image/');
}

function parseInlineAudio(dataUrl?: string): { mimeType: string; data: string } | null {
  return parseInlineMedia(dataUrl, 'audio/');
}

function cleanJsonText(raw: string): string {
  return raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
}

async function generateJsonWithFirebaseAI<T>(
  prompt: string,
  inlineMediaDataUrl?: string,
  temperature = 0.85
): Promise<T | null> {
  const fbApp = getActiveFirebaseApp();
  if (!fbApp) return null;
  try {
    const { getAI, getGenerativeModel, GoogleAIBackend } = await import('firebase/ai');
    const ai = getAI(fbApp, { backend: new GoogleAIBackend() });
    const media = parseInlineImage(inlineMediaDataUrl) || parseInlineAudio(inlineMediaDataUrl);
    for (const modelName of orderModels(getPreferredModels(), cachedFirebaseModel)) {
      try {
        const model = getGenerativeModel(ai, {
          model: modelName,
          generationConfig: {
            responseMimeType: 'application/json',
            temperature,
            maxOutputTokens: 2048,
            ...buildThinkingConfig(modelName, clampThinkingForModel(modelName, getSavedAiThinking()))
          }
        });
        const result = media
          ? await model.generateContent([
              { type: 'text', text: prompt },
              { type: 'inlineData', inlineData: media }
            ])
          : await model.generateContent(prompt);
        const raw = result.response.text();
        if (!raw) continue;
        cachedFirebaseModel = modelName;
        return JSON.parse(cleanJsonText(raw)) as T;
      } catch {
        // try next model in frontier cascade
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function generateJsonWithDirectKey<T>(
  prompt: string,
  inlineMediaDataUrl?: string,
  temperature = 0.85
): Promise<T | null> {
  const key = getEffectiveClientKey();
  if (!key) return null;
  const media = parseInlineImage(inlineMediaDataUrl) || parseInlineAudio(inlineMediaDataUrl);
  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (media) {
    parts.push({ inlineData: { mimeType: media.mimeType, data: media.data } });
  }
  for (const model of orderModels(getPreferredModels(), cachedDirectModel)) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature,
              maxOutputTokens: 2048,
              ...buildThinkingConfig(model, clampThinkingForModel(model, getSavedAiThinking()))
            }
          })
        }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;
      cachedDirectModel = model;
      return JSON.parse(cleanJsonText(raw)) as T;
    } catch {
      // try next model
    }
  }
  return null;
}

async function callProxy<T>(payload: Record<string, unknown>): Promise<T | null> {
  if (getEffectiveClientKey() || getActiveFirebaseApp()) return null;
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('.github.io') ||
      window.location.hostname.endsWith('.web.app') ||
      window.location.hostname.endsWith('.firebaseapp.com') ||
      (import.meta.env.DEV &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')))
  ) {
    return null;
  }
  try {
    const res = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function callGeminiJson<T>(
  prompt: string,
  inlineImageDataUrl?: string,
  temperature = 0.85
): Promise<T | null> {
  const direct = await generateJsonWithDirectKey<T>(prompt, inlineImageDataUrl, temperature);
  if (direct) return direct;
  return generateJsonWithFirebaseAI<T>(prompt, inlineImageDataUrl, temperature);
}

const SYSTEM_RULE =
  'You are LOVE AI, a warm, modern, understated relationship assistant inside LOVE, a private couples web app. Never impersonate either partner. Write naturally, concisely, and thoughtfully without clichés. Always use Gregorian dates only (never Jalali).';

/* -------------------- 1. Translation -------------------- */
export async function translateText(
  text: string,
  targetLangs: Lang[] = ['en', 'fa', 'it', 'tr'],
  context = 'private couple message'
): Promise<Partial<Record<Lang, string>>> {
  const trimmed = text.trim();
  if (!trimmed) return {};

  const proxyResult = await callProxy<Partial<Record<Lang, string>>>({
    action: 'translate',
    text: trimmed,
    targetLangs,
    context
  });
  if (proxyResult && Object.keys(proxyResult).length > 0) return proxyResult;

  const aiRes = await callGeminiJson<Partial<Record<Lang, string>>>(
    `${SYSTEM_RULE}\nReturn ONLY a JSON object with keys ${targetLangs.map((l) => `"${l}"`).join(', ')}.\nTranslate faithfully preserving warmth and idioms into: ${targetLangs.join(', ')}.\nContext: ${context}\nText:\n${trimmed}`
  );
  if (aiRes && Object.keys(aiRes).length > 0) return aiRes;

  const out: Partial<Record<Lang, string>> = {};
  targetLangs.forEach((l) => {
    out[l] = trimmed;
  });
  return out;
}

/* -------------------- 2. Gentle Reframer -------------------- */
export async function reframeGently(
  draft: string,
  lang: Lang
): Promise<{ options: string[]; source: 'gemini' | 'offline' }> {
  const trimmed = draft.trim();
  const proxy = await callProxy<{ options: string[] }>({ action: 'reframe', draft: trimmed, lang });
  if (proxy?.options?.length) return { options: proxy.options.slice(0, 2), source: 'gemini' };

  const aiRes = await callGeminiJson<{ options: string[] }>(
    `${SYSTEM_RULE}\nReturn ONLY JSON: {"options":["...","..."]}.\nRespond in language "${lang}". Rewrite this tense or emotional draft into 2 warm, honest, non-defensive alternatives preserving the sender's true feeling:\n${trimmed}`
  );
  if (aiRes?.options?.length) return { options: aiRes.options.slice(0, 2), source: 'gemini' };

  const fallback: Record<Lang, string[]> = {
    en: [
      `I care about us a lot and right now I’m feeling sensitive about this. Could we talk it through calmly when you have a quiet minute?`,
      'I don’t want distance between us. Let’s pause, breathe, and listen to each other softly.'
    ],
    fa: [
      'برام خیلی مهمی و نمی‌خوام بین‌مون فاصله بیفته. میشه یکم آروم و با حوصله درباره‌اش حرف بزنیم؟',
      'الان کمی دلگیرم ولی قصدم بحث نیست. بیا یک مکث آروم کنیم و حرف‌های هم رو با آرامش بشنویم.'
    ],
    it: [
      'Tengo davvero a noi. Possiamo parlarne con calma appena hai un momento libero?',
      'Non voglio distanza tra noi. Fermiamoci un attimo e ascoltiamoci con dolcezza.'
    ],
    tr: [
      'Biz benim için çok değerlisin. Müsait olduğunda sakince konuşabilir miyiz?',
      'Araya mesafe girsin istemiyorum. Kısa bir nefes alıp birbirimizi yumuşakça dinleyelim.'
    ]
  };
  return { options: fallback[lang] || fallback.en, source: 'offline' };
}

/* -------------------- 3. Evening AI Curator -------------------- */
export async function curateEvening(
  mood: string,
  duration: string,
  lang: Lang
): Promise<EveningRitualResult> {
  const proxy = await callProxy<Omit<EveningRitualResult, 'source'>>({
    action: 'eveningCurator',
    mood,
    duration,
    lang
  });
  if (proxy?.ritualTitle) return { ...proxy, source: 'gemini' };

  const aiRes = await callGeminiJson<Omit<EveningRitualResult, 'source'>>(
    `${SYSTEM_RULE}\nReturn ONLY JSON with keys: "ritualTitle", "description", "gentlePrompt", "musicVibe".\nRespond in "${lang}". Suggest one calm, creative real-world evening ritual for a couple. Mood: ${mood}. Time: ${duration}.`
  );
  if (aiRes?.ritualTitle) return { ...aiRes, source: 'gemini' };

  const preset: Record<Lang, EveningRitualResult> = {
    en: {
      ritualTitle: 'Low Lights & Shared Playlist',
      description: 'Dim the room, pick three songs each, and sit side by side with phones flipped down for thirty quiet minutes.',
      gentlePrompt: 'What small win or laugh did I miss from your day?',
      musicVibe: 'Dreamy ambient synth & mellow acoustic',
      source: 'offline'
    },
    fa: {
      ritualTitle: 'نور ملایم و پلی‌لیست مشترک',
      description: 'نور اتاق را کم کنید، هر کدام سه آهنگ انتخاب کنید و نیم ساعت گوشی‌ها را کنار بگذارید.',
      gentlePrompt: 'چه لحظه کوچک یا خنده‌ای از امروزت بود که هنوز نشنیده‌ام؟',
      musicVibe: 'آمبینت آرام و آکوستیک شبانه',
      source: 'offline'
    },
    it: {
      ritualTitle: 'Luci basse e playlist condivisa',
      description: 'Abbassate le luci, scegliete tre brani a testa e godetevi mezz’ora senza telefoni.',
      gentlePrompt: 'Quale piccolo momento della tua giornata non ti ho ancora chiesto?',
      musicVibe: 'Ambient notturno e acustica calda',
      source: 'offline'
    },
    tr: {
      ritualTitle: 'Loş Işık ve Ortak Çalma Listesi',
      description: 'Işıkları kısın, üçer şarkı seçin ve yarım saat telefonları ters çevirip yan yana oturun.',
      gentlePrompt: 'Bugününden henüz duymadığım küçük güzel bir an neydi?',
      musicVibe: 'Yumuşak ambient ve sakin akustik',
      source: 'offline'
    }
  };
  return preset[lang] || preset.en;
}

/* -------------------- 4. Watch Queue AI Matcher -------------------- */
export async function matchWatchTonight(
  items: WatchItem[],
  vibe: string,
  lang: Lang
): Promise<{ pickedId: string; reason: string; fallbackIdeas: string[]; source: 'gemini' | 'offline' }> {
  const unwatched = items.filter((i) => !i.watched);
  const compact = unwatched.map((i) => ({ id: i.id, title: i.title, category: i.category, note: i.note }));
  const proxy = await callProxy<{ pickedId: string; reason: string; fallbackIdeas: string[] }>({
    action: 'watchMatcher',
    vibe,
    lang,
    items: compact
  });
  if (proxy?.reason) return { ...proxy, source: 'gemini' };

  const aiRes = await callGeminiJson<{ pickedId: string; reason: string; fallbackIdeas: string[] }>(
    `${SYSTEM_RULE}\nReturn ONLY JSON with keys: "pickedId" (string), "reason" (string), "fallbackIdeas" (array of strings).\nRespond in "${lang}". Tonight's vibe: ${vibe}. Watch queue: ${JSON.stringify(compact)}. Pick the best item id and write 1 warm reason, or empty pickedId and 2 ideas.`
  );
  if (aiRes?.reason) return { ...aiRes, source: 'gemini' };

  const pick = unwatched.find((i) => i.isPriority) || unwatched[0];
  if (pick) {
    return {
      pickedId: pick.id,
      reason: lang === 'fa' ? `«${pick.title}» بهترین گزینه امشب است.` : `"${pick.title}" matches tonight’s mood best.`,
      fallbackIdeas: [],
      source: 'offline'
    };
  }
  return {
    pickedId: '',
    reason: lang === 'fa' ? 'صف تماشا خالی است؛ این دو ایده را امتحان کنید:' : 'Queue is empty — try one of these:',
    fallbackIdeas:
      lang === 'fa'
        ? ['یک فیلم کوتاه آرام و سینمایی', 'مرور کلیپ‌های کوتاه قدیمی گوشی با هم']
        : ['A cozy animated short film', 'Rewatching favorite clips from your camera roll together'],
    source: 'offline'
  };
}

/* -------------------- 5. Monthly Keepsake Magazine AI -------------------- */
export async function compileMonthlyIssue(
  monthLabel: string,
  memories: string[],
  answers: string[],
  messagesSample: string[],
  lang: Lang
): Promise<{ editorialTitle: string; editorialSummary: string; highlights: string[]; source: 'gemini' | 'offline' }> {
  const proxy = await callProxy<{ editorialTitle: string; editorialSummary: string; highlights: string[] }>({
    action: 'monthlyIssue',
    lang,
    monthLabel,
    memories,
    answers,
    watched: messagesSample
  });
  if (proxy?.editorialTitle) return { ...proxy, source: 'gemini' };

  const aiRes = await callGeminiJson<{ editorialTitle: string; editorialSummary: string; highlights: string[] }>(
    `${SYSTEM_RULE}\nReturn ONLY JSON with keys: "editorialTitle" (string), "editorialSummary" (string), "highlights" (array of 3 strings).\nRespond in "${lang}". Create a modern editorial keepsake magazine summary for ${monthLabel} (Gregorian).\nMemories: ${memories.join(' | ')}\nAnswers: ${answers.join(' | ')}\nChat highlights: ${messagesSample.join(' | ')}`
  );
  if (aiRes?.editorialTitle) return { ...aiRes, source: 'gemini' };

  return {
    editorialTitle: lang === 'fa' ? `خلاصه ${monthLabel}` : `${monthLabel} — Highlights`,
    editorialSummary:
      lang === 'fa'
        ? `مجموعه‌ای از گفت‌وگوها، عکس‌ها و لحظه‌هایی که در ${monthLabel} برای هم ساختید.`
        : `A curated snapshot of conversations, memories, and quiet rituals saved during ${monthLabel}.`,
    highlights: [
      memories[0] || (lang === 'fa' ? 'خاطره‌های تازه ثبت‌شده' : 'New moments saved in your gallery'),
      answers[0] || (lang === 'fa' ? 'پاسخ‌های صادقانه به سؤال روزانه' : 'Honest daily question reflections'),
      messagesSample[0] || (lang === 'fa' ? 'پیام‌ها و ضربان‌های ارسالی در چت' : 'Live pulses and messages shared in chat')
    ],
    source: 'offline'
  };
}

/* -------------------- 6. LOVE AI Companion (Multi-turn) -------------------- */
export async function askLoveCompanion(
  history: { role: 'user' | 'ai'; text: string }[],
  message: string,
  context: {
    myName: string;
    partnerName: string;
    myMood: string;
    partnerMood?: string;
    daysTogether: number;
    city: string;
  },
  lang: Lang
): Promise<{ reply: string; sendableMessage?: string; source: 'gemini' | 'offline' }> {
  const transcript = history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? context.myName : 'LOVE AI'}: ${h.text}`)
    .join('\n');

  const aiRes = await callGeminiJson<{ reply: string; sendableMessage?: string }>(
    `${SYSTEM_RULE}\nRespond in "${lang}".\nContext: ${context.myName} & ${context.partnerName}, ${context.daysTogether} days together, city: ${context.city}, ${context.myName}'s mood: ${context.myMood}, ${context.partnerName}'s mood: ${context.partnerMood || 'unknown'}.\nRecent conversation:\n${transcript}\nUser message: ${message}\nReturn ONLY JSON: {"reply":"helpful concise answer in ${lang}","sendableMessage":"optional short warm ready-to-send message to ${context.partnerName} in ${lang}, or empty string"}.`
  );
  if (aiRes?.reply) {
    return {
      reply: aiRes.reply,
      sendableMessage: aiRes.sendableMessage?.trim() || undefined,
      source: 'gemini'
    };
  }

  return {
    reply:
      lang === 'fa'
        ? `الان اتصال مستقیم Gemini آماده نیست؛ برای ${context.partnerName} می‌توانی یک پیام ساده و گرم بفرستی یا قرار آرام امشب را از همین پایین بچینی.`
        : `Live Gemini isn’t reachable right now — here’s a warm note you can send straight to ${context.partnerName}.`,
    sendableMessage:
      lang === 'fa'
        ? `داشتم بهت فکر می‌کردم ${context.partnerName}، امشب چطوره یکم با هم آرامش بگیریم؟`
        : `Just thinking about you, ${context.partnerName}. Want to steal a quiet moment together tonight?`,
    source: 'offline'
  };
}

/* -------------------- 7. AI Daily Spark (Pulse) -------------------- */
export async function generateDailySpark(
  myMood: string,
  partnerMood: string,
  daysTogether: number,
  partnerName: string,
  lang: Lang
): Promise<{ headline: string; insight: string; miniRitual: string; source: 'gemini' | 'offline' }> {
  const aiRes = await callGeminiJson<{ headline: string; insight: string; miniRitual: string }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Couple has been together ${daysTogether} days. Moods: you=${myMood}, ${partnerName}=${partnerMood}.\nReturn ONLY JSON: {"headline":"short poetic title (max 6 words)","insight":"1-2 warm sentences reading the emotional weather","miniRitual":"1 tiny 2-minute action to do right now"}.`
  );
  if (aiRes?.headline) return { ...aiRes, source: 'gemini' };

  return {
    headline: lang === 'fa' ? 'نزدیکی آرام امروز' : 'Quiet Warmth Today',
    insight:
      lang === 'fa'
        ? `در روز ${daysTogether} همراهی، یک پیام کوتاه بدون دلیل می‌تواند کل حال‌وهوای ${partnerName} را روشن‌تر کند.`
        : `On day ${daysTogether} together, one unhurried check-in can shift ${partnerName}’s whole evening.`,
    miniRitual:
      lang === 'fa'
        ? 'یک ویس ۱۰ ثانیه‌ای یا یک قلب زنده بفرست و بگو بهترین لحظه امروزت چه بوده.'
        : 'Send a 10-second voice note sharing the single best moment of your day so far.',
    source: 'offline'
  };
}

/* -------------------- 8. AI Daily Question (4 languages) -------------------- */
export async function generateAiDailyQuestion(
  mood: string,
  existingPrompts: string[],
  lang: Lang
): Promise<{ prompt: LocalizedText; source: 'gemini' | 'offline' }> {
  const seed = Math.floor(Math.random() * 99999);
  const aiRes = await callGeminiJson<{ prompt: LocalizedText }>(
    `${SYSTEM_RULE}\nCreative seed #${seed}. Generate ONE completely fresh, intimate, non-cliché daily question for a couple whose mood is "${mood}". NEVER repeat or closely paraphrase any of these existing questions: ${existingPrompts.slice(0, 18).join(' | ')}.\nReturn ONLY JSON: {"prompt":{"en":"...","fa":"...","it":"...","tr":"..."}} with natural, idiomatic translations in all 4 languages.`,
    undefined,
    0.95
  );
  if (aiRes?.prompt?.en && aiRes?.prompt?.fa) {
    return {
      prompt: {
        en: aiRes.prompt.en,
        fa: aiRes.prompt.fa,
        it: aiRes.prompt.it || aiRes.prompt.en,
        tr: aiRes.prompt.tr || aiRes.prompt.en
      },
      source: 'gemini'
    };
  }
  const pool: LocalizedText[] = [
    {
      en: 'Which ordinary habit of mine quietly makes you smile?',
      fa: 'کدام عادت ساده من بی‌سروصدا لبخند روی لبت می‌آورد؟',
      it: 'Quale mia piccola abitudine ti fa sorridere in silenzio?',
      tr: 'Hangi sıradan alışkanlığım seni sessizce gülümsetiyor?'
    },
    {
      en: 'If we could replay one random ten minutes from our story, which would you pick?',
      fa: 'اگر می‌توانستیم فقط ۱۰ دقیقه تصادفی از داستانمان را دوباره زندگی کنیم، کدام را انتخاب می‌کردی؟',
      it: 'Se potessimo rivivere dieci minuti a caso della nostra storia, quali sceglieresti?',
      tr: 'Hikayemizden rastgele on dakikayı yeniden yaşasak hangisini seçerdin?'
    },
    {
      en: 'What small sensory detail (a scent, sound, or light) instantly reminds you of me?',
      fa: 'چه جزئیات حسی کوچکی (یک بو، صدا یا نور) فوری تو را یاد من می‌اندازد؟',
      it: 'Quale piccolo dettaglio sensoriale ti ricorda subito me?',
      tr: 'Hangi küçük duyusal detay (koku, ses ya da ışık) sana anında beni hatırlatıyor?'
    },
    {
      en: 'What dream for the next six months excites you most to build together?',
      fa: 'کدام رؤیا برای شش ماه آینده بیشتر از همه برای ساختنش با هم هیجان‌زده‌ات می‌کند؟',
      it: 'Quale progetto per i prossimi sei mesi ti entusiasma di più costruire insieme?',
      tr: 'Önümüzdeki altı ay için birlikte kurmak istediğimiz hangi hayal seni en çok heyecanlandırıyor?'
    }
  ];
  return {
    prompt: pickRotatingFallback(pool, existingPrompts, (p) => p[lang] || p.en),
    source: 'offline'
  };
}

/* -------------------- 9. Chat Smart Replies -------------------- */
export async function suggestChatReplies(
  recentMessages: { from: string; text: string }[],
  partnerName: string,
  myMood: string,
  lang: Lang
): Promise<{ replies: string[]; source: 'gemini' | 'offline' }> {
  const snippet = recentMessages
    .slice(-6)
    .map((m) => `${m.from}: ${m.text}`)
    .join('\n');
  const aiRes = await callGeminiJson<{ replies: string[] }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Suggest 3 short, natural, affectionate replies (under 14 words each) for talking to ${partnerName} (mood: ${myMood}). Recent chat:\n${snippet}\nReturn ONLY JSON: {"replies":["...","...","..."]}.`
  );
  if (aiRes?.replies?.length) return { replies: aiRes.replies.slice(0, 3), source: 'gemini' };

  const fallback: Record<Lang, string[]> = {
    en: [
      `Miss you too, ${partnerName} — tell me how your day went.`,
      'Sending you the biggest hug right now.',
      'Let’s catch up slowly tonight, just us two.'
    ],
    fa: [
      `منم دلم برات تنگ شده ${partnerName}، امروزت چطور گذشت؟`,
      'الان یه بغل گرم از همینجا برات می‌فرستم.',
      'امشب یکم با آرامش فقط برای خودمون حرف بزنیم؟'
    ],
    it: [
      `Mi manchi anche tu, ${partnerName}. Com’è andata la tua giornata?`,
      'Ti mando un abbraccio enorme adesso.',
      'Sentiamoci con calma stasera, solo noi due.'
    ],
    tr: [
      `Ben de seni özledim ${partnerName}, günün nasıl geçti?`,
      'Şu an sana kocaman bir sarılma gönderiyorum.',
      'Bu akşam sakince konuşalım mı, sadece ikimiz?'
    ]
  };
  return { replies: fallback[lang] || fallback.en, source: 'offline' };
}

/* -------------------- 10. Enhance / Sweeten Text -------------------- */
export async function enhanceRomanticText(
  draft: string,
  style: 'romantic' | 'poetic' | 'playful',
  lang: Lang
): Promise<{ rewritten: string; source: 'gemini' | 'offline' }> {
  const aiRes = await callGeminiJson<{ rewritten: string }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Rewrite this message to sound more ${style}, authentic, and emotionally warm while keeping its exact meaning:\n${draft}\nReturn ONLY JSON: {"rewritten":"..."}.`
  );
  if (aiRes?.rewritten) return { rewritten: aiRes.rewritten, source: 'gemini' };
  return {
    rewritten:
      lang === 'fa' ? `${draft.trim()} — همیشه کنارتم.` : `${draft.trim()} — always glad it’s you.`,
    source: 'offline'
  };
}

/* -------------------- 11. Draft Rich Content (Multimodal Photo Vision!) -------------------- */
export async function draftRichContent(
  kind: ComposerKind,
  topic: string,
  partnerName: string,
  place: string,
  lang: Lang,
  imageDataUrl?: string
): Promise<{ title: string; subtitle: string; body: string; source: 'gemini' | 'offline' }> {
  const photoHint = imageDataUrl ? ' (A photo is attached — observe its mood, light, and details naturally!)' : '';
  const aiRes = await callGeminiJson<{ title: string; subtitle: string; body: string }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Draft a keepsake "${kind}" for ${partnerName}. Topic: "${topic || 'a quiet affectionate moment'}". Place: "${place}".${photoHint}\nReturn ONLY JSON: {"title":"short title","subtitle":"brief subtitle","body":"warm heartfelt text (3-5 sentences for letter/capsule, 2-3 for memory, 1-2 for coupon/song dedication)"}.`,
    imageDataUrl
  );
  if (aiRes?.title && aiRes?.body) return { ...aiRes, source: 'gemini' };

  return {
    title: topic.trim() || (lang === 'fa' ? 'یادداشتی برای تو' : 'A Note for You'),
    subtitle: lang === 'fa' ? `برای ${partnerName}` : `For ${partnerName}`,
    body:
      lang === 'fa'
        ? `این لحظه را نگه داشتم تا هر وقت دلت خواست برگردی و بدانی چقدر برایم ارزشمند است.`
        : `I kept this here so whenever you open it, you’ll feel how deeply I appreciate us.`,
    source: 'offline'
  };
}

/* -------------------- 12. Letter Reply Idea -------------------- */
export async function generateLetterReplyIdea(
  title: string,
  body: string,
  senderName: string,
  lang: Lang
): Promise<{ reply: string; source: 'gemini' | 'offline' }> {
  const aiRes = await callGeminiJson<{ reply: string }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". ${senderName} wrote this private letter titled "${title}":\n${body.slice(0, 1200)}\nSuggest one deeply warm, personal 2-3 sentence reply message to send in chat. Return ONLY JSON: {"reply":"..."}.`
  );
  if (aiRes?.reply) return { reply: aiRes.reply, source: 'gemini' };
  return {
    reply:
      lang === 'fa'
        ? `نامه‌ات («${title}») خیلی به دلم نشست ${senderName}. مرسی که این‌قدر قشنگ می‌نویسی.`
        : `Reading “${title}” meant so much, ${senderName}. Thank you for writing that.`,
    source: 'offline'
  };
}

/* -------------------- 13. Atlas AI Spot Suggestion -------------------- */
export async function suggestAtlasSpot(
  city: string,
  existingPlaces: string[],
  lang: Lang
): Promise<{ title: string; place: string; story: string; lat: number; lng: number; source: 'gemini' | 'offline' }> {
  const aiRes = await callGeminiJson<{
    title: string;
    place: string;
    story: string;
    lat: number;
    lng: number;
  }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Suggest one real, atmospheric romantic spot (viewpoint, café, walk, park, or museum) in or near ${city}. Avoid: ${existingPlaces.join(', ')}.\nReturn ONLY JSON: {"title":"short romantic memory title","place":"neighborhood/place name","story":"1-2 sentences why it is special for two","lat":number,"lng":number}.`
  );
  if (aiRes?.title && typeof aiRes.lat === 'number' && typeof aiRes.lng === 'number') {
    return { ...aiRes, source: 'gemini' };
  }
  return {
    title: lang === 'fa' ? `قدم‌زدن غروب در ${city}` : `Sunset Walk in ${city}`,
    place: city,
    story:
      lang === 'fa'
        ? 'جایی آرام برای دو فنجان قهوه و تماشای نور غروب.'
        : 'A quiet corner saved for two coffees at golden hour.',
    lat: 41.0082,
    lng: 28.9784,
    source: 'offline'
  };
}

/* -------------------- 14. Jar Gratitude Inspiration -------------------- */
export async function inspireGratitudeNote(
  partnerName: string,
  recentMemories: string[],
  lang: Lang
): Promise<{ note: string; source: 'gemini' | 'offline' }> {
  const aiRes = await callGeminiJson<{ note: string }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Write ONE short, sincere gratitude note (1 sentence) for a couple's memory jar appreciating ${partnerName}. Memories hint: ${recentMemories.slice(0, 4).join(' | ')}.\nReturn ONLY JSON: {"note":"..."}.`
  );
  if (aiRes?.note) return { note: aiRes.note, source: 'gemini' };
  return {
    note:
      lang === 'fa'
        ? `ممنونم که حتی توی شلوغ‌ترین روزها هم حواست به آرامش من هست، ${partnerName}.`
        : `Thank you for making ordinary days feel calmer just by being here, ${partnerName}.`,
    source: 'offline'
  };
}

/* -------------------- 15. Date Deck AI Ideas -------------------- */
export async function generateAiDateIdeas(
  city: string,
  existingTitles: string[],
  lang: Lang
): Promise<{ ideas: { title: string; subtitle: string; tag: string }[]; source: 'gemini' | 'offline' }> {
  const aiRes = await callGeminiJson<{ ideas: { title: string; subtitle: string; tag: string }[] }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Create 3 creative, modern date ideas suited to ${city}. Avoid: ${existingTitles.slice(0, 8).join(' | ')}.\nReturn ONLY JSON: {"ideas":[{"title":"...","subtitle":"...","tag":"Cozy|Outdoors|Food|Art|Night"}]}.`
  );
  if (aiRes?.ideas?.length) return { ideas: aiRes.ideas.slice(0, 3), source: 'gemini' };
  return {
    ideas:
      lang === 'fa'
        ? [
            { title: 'عکاسی شبانه با گوشی', subtitle: 'سه‌تا قاب قشنگ از شهر پیدا کنیم', tag: 'Night' },
            { title: 'صبحانه دیرهنگام مشترک', subtitle: 'یک کافه تازه در گوشه‌ای دنج', tag: 'Food' },
            { title: 'پلی‌لیست سفر بعدی', subtitle: '۵ آهنگ برای جاده‌ای که هنوز نرفتیم', tag: 'Cozy' }
          ]
        : [
            { title: 'Night Walk Photo Challenge', subtitle: 'Find three cinematic frames around the block', tag: 'Night' },
            { title: 'Slow Bookstore & Coffee', subtitle: 'Pick one surprise chapter for each other', tag: 'Art' },
            { title: 'Future Trip Playlist', subtitle: 'Build 6 songs for a road we haven’t taken', tag: 'Cozy' }
          ],
    source: 'offline'
  };
}

/* -------------------- 16. Scratch Coupon AI -------------------- */
export async function generateAiCoupon(
  partnerName: string,
  mood: string,
  lang: Lang,
  existingTitles: string[] = []
): Promise<{ title: string; subtitle: string; iconKey: Coupon['iconKey']; source: 'gemini' | 'offline' }> {
  const seed = Math.floor(Math.random() * 99999);
  const aiRes = await callGeminiJson<{
    title: string;
    subtitle: string;
    iconKey: Coupon['iconKey'];
  }>(
    `${SYSTEM_RULE}\nCreative seed #${seed}. Respond in "${lang}". Create ONE completely original, thoughtful, redeem-anytime gift coupon for ${partnerName} (mood: ${mood}). NEVER repeat or closely paraphrase any existing coupon: ${existingTitles.slice(0, 20).join(' | ')}.\nReturn ONLY JSON: {"title":"short title","subtitle":"brief promise","iconKey":"tea|dinner|coffee|peace|walk|star"}.`,
    undefined,
    0.95
  );
  if (aiRes?.title) {
    const valid: Coupon['iconKey'][] = ['tea', 'dinner', 'coffee', 'peace', 'walk', 'star'];
    const iconKey = valid.includes(aiRes.iconKey) ? aiRes.iconKey : 'star';
    return { title: aiRes.title, subtitle: aiRes.subtitle || '', iconKey, source: 'gemini' };
  }
  const pool: Array<{ title: string; subtitle: string; iconKey: Coupon['iconKey'] }> =
    lang === 'fa'
      ? [
          { title: 'شام دلخواه به انتخاب تو', subtitle: 'سفارش یا پختن دقیقاً همون چیزی که هوس کردی', iconKey: 'dinner' },
          { title: 'پیاده‌روی بی‌مقصد غروب', subtitle: 'بدون گوشی، فقط موسیقی و هوای تازه', iconKey: 'walk' },
          { title: 'صبحانه در تخت', subtitle: 'قهوه تازه و شروع آرام روز تعطیل', iconKey: 'coffee' },
          { title: 'یک شب فیلم به انتخاب کامل تو', subtitle: 'بدون هیچ اعتراضی، با خوراکی کامل', iconKey: 'star' }
        ]
      : [
          { title: 'Your Pick Dinner Night', subtitle: 'Cooked or ordered, zero debate, your favorite spot', iconKey: 'dinner' },
          { title: 'Sunset Unplugged Walk', subtitle: 'No phones, just slow steps and fresh air', iconKey: 'walk' },
          { title: 'Slow Morning Coffee in Bed', subtitle: 'Freshly brewed, breakfast tray included', iconKey: 'coffee' },
          { title: 'No-Veto Movie Night', subtitle: 'You hold the remote, snacks fully covered', iconKey: 'star' }
        ];
  return { ...pickRotatingFallback(pool, existingTitles, (c) => c.title), source: 'offline' };
}

/* -------------------- 17. Vinyl AI Song -------------------- */
export async function suggestVinylTrack(
  mood: string,
  partnerName: string,
  lang: Lang,
  existingTracks: string[] = []
): Promise<{
  title: string;
  artist: string;
  dedication: string;
  url: string;
  vinylColor: 'rose' | 'violet' | 'peach';
  source: 'gemini' | 'offline';
}> {
  const seed = Math.floor(Math.random() * 99999);
  const aiRes = await callGeminiJson<{
    title: string;
    artist: string;
    dedication: string;
    vinylColor: 'rose' | 'violet' | 'peach';
  }>(
    `${SYSTEM_RULE}\nCreative seed #${seed}. Recommend ONE real, soulful, atmospheric song matching mood "${mood}" for a couple (${partnerName}). Write dedication in "${lang}". NEVER repeat any of these songs: ${existingTracks.slice(0, 20).join(' | ')}.\nReturn ONLY JSON: {"title":"song title","artist":"artist name","dedication":"1 warm sentence why this song fits","vinylColor":"rose|violet|peach"}.`,
    undefined,
    0.95
  );
  if (aiRes?.title && aiRes?.artist) {
    const colors: ('rose' | 'violet' | 'peach')[] = ['rose', 'violet', 'peach'];
    const query = encodeURIComponent(`${aiRes.title} ${aiRes.artist}`);
    return {
      title: aiRes.title,
      artist: aiRes.artist,
      dedication: aiRes.dedication || '',
      url: `https://open.spotify.com/search/${query}`,
      vinylColor: colors.includes(aiRes.vinylColor) ? aiRes.vinylColor : 'violet',
      source: 'gemini'
    };
  }
  const pool: Array<{ title: string; artist: string; vinylColor: 'rose' | 'violet' | 'peach' }> = [
    { title: 'Space Song', artist: 'Beach House', vinylColor: 'violet' },
    { title: 'Fade Into You', artist: 'Mazzy Star', vinylColor: 'rose' },
    { title: 'Lover, You Should’ve Come Over', artist: 'Jeff Buckley', vinylColor: 'peach' },
    { title: 'Pink + White', artist: 'Frank Ocean', vinylColor: 'peach' },
    { title: 'La Vie En Rose', artist: 'Édith Piaf', vinylColor: 'rose' }
  ];
  const pick = pickRotatingFallback(pool, existingTracks, (s) => `${s.title} - ${s.artist}`);
  const query = encodeURIComponent(`${pick.title} ${pick.artist}`);
  return {
    title: pick.title,
    artist: pick.artist,
    dedication:
      lang === 'fa'
        ? `برای لحظه‌های آرام و نزدیک کنار ${partnerName}.`
        : `For quiet golden hours close to ${partnerName}.`,
    url: `https://open.spotify.com/search/${query}`,
    vinylColor: pick.vinylColor,
    source: 'offline'
  };
}

/* -------------------- 18. AI Relationship Story (Dashboard) -------------------- */
export async function generateCoupleStory(
  me: { name: string; bio?: string; loveLanguage?: string; favoriteSong?: string; city?: string },
  partner: { name: string; bio?: string; loveLanguage?: string; favoriteSong?: string; city?: string },
  daysTogether: number,
  coupleMotto: string,
  lang: Lang
): Promise<{ title: string; story: string; loveTips: string[]; source: 'gemini' | 'offline' }> {
  const aiRes = await callGeminiJson<{ title: string; story: string; loveTips: string[] }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Write a short, warm, modern editorial portrait of this couple (${me.name} & ${partner.name}, ${daysTogether} days together, motto: "${coupleMotto || 'quiet closeness'}"). Partner details: ${me.name} (city: ${me.city || ''}, love language: ${me.loveLanguage || ''}, song: ${me.favoriteSong || ''}, bio: ${me.bio || ''}); ${partner.name} (city: ${partner.city || ''}, love language: ${partner.loveLanguage || ''}, song: ${partner.favoriteSong || ''}, bio: ${partner.bio || ''}).\nReturn ONLY JSON: {"title":"poetic short title (max 6 words)","story":"3 warm understated sentences capturing their dynamic","loveTips":["2 tiny personalized ideas to delight each other this week"]}.`
  );
  if (aiRes?.title && aiRes?.story) {
    return {
      title: aiRes.title,
      story: aiRes.story,
      loveTips: Array.isArray(aiRes.loveTips) ? aiRes.loveTips.slice(0, 3) : [],
      source: 'gemini'
    };
  }
  return {
    title: lang === 'fa' ? `${me.name} و ${partner.name} · روز ${daysTogether}` : `${me.name} & ${partner.name} · Day ${daysTogether}`,
    story:
      lang === 'fa'
        ? `در طول این ${daysTogether} روز، فضای اختصاصی شما تبدیل به گوشه‌ای آرام برای گفت‌وگوهای صادقانه، یادداشت‌های کوچک و خاطراتی شده که فقط مال خودتان است.`
        : `Across ${daysTogether} days together, your private corner has grown into a calm rhythm of honest conversations, small gestures, and memories kept strictly between you two.`,
    loveTips:
      lang === 'fa'
        ? [
            `یک پیام کوتاه بدون مناسبت برای ${partner.name} بفرست و بگو چه چیز کوچکی از او دوست داری.`,
            'یک قرار ساده ۲۰ دقیقه‌ای بدون گوشی برای امشب برنامه‌ریزی کنید.'
          ]
        : [
            `Send ${partner.name} one unhurried note mentioning a small habit you adore.`,
            'Set aside 20 quiet minutes tonight with phones face down and one shared song.'
          ],
    source: 'offline'
  };
}

/* -------------------- 19. Supercharged Grounded Multi-Turn LOVE AI -------------------- */
function extractCompanionAction(rawText: string): { cleanReply: string; action: CompanionAction } {
  const match = rawText.match(/<<<ACTION>>>([\s\S]*?)<<<END_ACTION>>>/);
  if (!match) return { cleanReply: rawText.trim(), action: {} };
  const cleanReply = rawText.replace(match[0], '').trim();
  try {
    const parsed = JSON.parse(cleanJsonText(match[1])) as CompanionAction;
    const action: CompanionAction = {};
    if (typeof parsed.sendableMessage === 'string' && parsed.sendableMessage.trim()) {
      action.sendableMessage = parsed.sendableMessage.trim();
    }
    if (
      parsed.place &&
      typeof parsed.place.title === 'string' &&
      typeof parsed.place.lat === 'number' &&
      typeof parsed.place.lng === 'number'
    ) {
      action.place = {
        title: parsed.place.title.trim(),
        place: String(parsed.place.place || parsed.place.title).trim(),
        story: String(parsed.place.story || '').trim(),
        lat: parsed.place.lat,
        lng: parsed.place.lng
      };
    }
    if (parsed.dateIdea && typeof parsed.dateIdea.title === 'string' && parsed.dateIdea.title.trim()) {
      action.dateIdea = {
        title: parsed.dateIdea.title.trim(),
        subtitle: String(parsed.dateIdea.subtitle || '').trim(),
        tag: String(parsed.dateIdea.tag || 'Together').trim()
      };
    }
    return { cleanReply, action };
  } catch {
    return { cleanReply, action: {} };
  }
}

/* -------------------- Audio Transcription (Voice-to-Text via Gemini) -------------------- */
export async function transcribeAudioWithGemini(
  audioDataUrl: string,
  lang: Lang
): Promise<string | null> {
  if (!parseInlineAudio(audioDataUrl)) return null;
  const res = await callGeminiJson<{ transcript: string }>(
    `Transcribe the attached spoken audio verbatim in its original spoken language (hint: "${lang}" — Persian if "fa", Italian if "it", Turkish if "tr", English if "en"). Preserve punctuation and natural tone. Return ONLY JSON: {"transcript":"..."}.`,
    audioDataUrl,
    0.15
  );
  const text = res?.transcript?.trim();
  return text && text.length > 0 ? text : null;
}

/* -------------------- Audio Transcription + Auto-Translate (Voice -> Text + Lang) -------------------- */
export async function transcribeAndTranslateAudioWithGemini(
  audioDataUrl: string,
  targetLang: Lang
): Promise<{ transcript: string; translated?: string } | null> {
  if (!parseInlineAudio(audioDataUrl)) return null;
  const res = await callGeminiJson<{ transcript: string; translated?: string }>(
    `Listen to the attached spoken audio. 1) Transcribe it verbatim in its original spoken language. 2) If it is NOT already in "${targetLang}" (en=English, fa=Persian, it=Italian, tr=Turkish), translate it naturally into "${targetLang}" in "translated"; otherwise leave "translated" empty. Return ONLY JSON: {"transcript":"...","translated":"..."}.`,
    audioDataUrl,
    0.15
  );
  const transcript = res?.transcript?.trim();
  if (!transcript) return null;
  const translated = res?.translated?.trim();
  return {
    transcript,
    translated: translated && translated !== transcript ? translated : undefined
  };
}

export async function askLoveCompanionAdvanced(
  history: { role: 'user' | 'ai'; text: string }[],
  message: string,
  context: CoupleFullContext,
  lang: Lang,
  options: {
    mode?: 'deep' | 'fast';
    modelChoice?: AiModelChoice;
    thinkingLevel?: AiThinkingLevel;
    useWebSearch?: boolean;
    imageDataUrl?: string;
    audioDataUrl?: string;
  } = {}
): Promise<{
  reply: string;
  action: CompanionAction;
  sources: GroundingSource[];
  modelUsed?: string;
  thinkingUsed?: AiThinkingLevel;
  source: 'gemini' | 'offline';
}> {
  const key = getEffectiveClientKey();
  const mode = options.mode || 'deep';
  const requestedLevel: AiThinkingLevel =
    options.thinkingLevel || (mode === 'fast' ? 'minimal' : 'medium');
  const models: readonly string[] = options.modelChoice
    ? options.modelChoice === 'neon'
      ? NEON_CASCADE
      : HELIUM_CASCADE
    : orderModels(getPreferredModels(), cachedDirectModel);
  const img = parseInlineImage(options.imageDataUrl);
  const audio = parseInlineAudio(options.audioDataUrl);

  const systemText = [
    'You are LOVE AI, an extraordinarily perceptive, emotionally intelligent, deeply knowledgeable relationship companion & real-world concierge inside the private couples app LOVE.',
    'Always understand the user’s real intent and nuance before answering. Give concrete, practical, genuinely thoughtful answers — never generic filler or clichés.',
    `Always respond naturally in language "${lang}" (Persian if "fa", Italian if "it", Turkish if "tr", English if "en"). Always use Gregorian dates only (never Jalali).`,
    'Format cleanly with short paragraphs or concise bullets (no bloated walls of text).',
    `Couple Context:`,
    `- Partners: ${context.myName} & ${context.partnerName} (${context.daysTogether} days together)`,
    `- Moods: ${context.myName}=${context.myMood} (${context.myEnergy ?? 80}%), ${context.partnerName}=${context.partnerMood || 'unknown'} (${context.partnerEnergy ?? 75}%)`,
    context.myLoveLanguage ? `- ${context.myName}'s love language: ${context.myLoveLanguage}` : '',
    context.partnerLoveLanguage ? `- ${context.partnerName}'s love language: ${context.partnerLoveLanguage}` : '',
    context.myBio ? `- ${context.myName} bio: ${context.myBio}` : '',
    context.partnerBio ? `- ${context.partnerName} bio: ${context.partnerBio}` : '',
    `- Location / City: ${context.city}${context.myCoords ? ` (GPS: ${context.myCoords.lat.toFixed(4)}, ${context.myCoords.lng.toFixed(4)})` : ''}`,
    context.partnerCoords ? `- ${context.partnerName}'s GPS: ${context.partnerCoords.lat.toFixed(4)}, ${context.partnerCoords.lng.toFixed(4)}` : '',
    typeof context.distanceKm === 'number' ? `- Distance between partners: ${context.distanceKm.toFixed(1)} km` : '',
    context.weather ? `- Live weather: ${context.weather}` : '',
    typeof context.myBirthdayDays === 'number' ? `- ${context.myName}'s birthday in ${context.myBirthdayDays} days` : '',
    typeof context.partnerBirthdayDays === 'number' ? `- ${context.partnerName}'s birthday in ${context.partnerBirthdayDays} days` : '',
    context.recentMemories?.length ? `- Recent saved memories: ${context.recentMemories.slice(0, 5).join(' | ')}` : '',
    context.recentMessages?.length ? `- Recent chat snippet: ${context.recentMessages.slice(-5).join(' | ')}` : '',
    context.memoryNotes?.length ? `- Long-term relationship memory (always honor this): ${context.memoryNotes.slice(0, 20).join(' | ')}` : '',
    'When your answer suggests a concrete message to send, a real physical place (with accurate approximate lat/lng coordinates), or a date idea, append at the VERY END of your response ONLY this exact machine-readable block (omit unused keys):',
    '<<<ACTION>>>{"sendableMessage":"short warm message","place":{"title":"Spot Name","place":"Neighborhood, City","story":"Why it is special","lat":41.0082,"lng":28.9784},"dateIdea":{"title":"Idea title","subtitle":"Short vibe","tag":"Cozy|Outdoors|Food|Art|Night"}}<<<END_ACTION>>>'
  ]
    .filter(Boolean)
    .join('\n');

  const contents = [
    ...history.slice(-10).map((h) => ({
      role: h.role === 'user' ? 'user' : 'model',
      parts: [{ text: h.text }]
    })),
    {
      role: 'user',
      parts: [
        { text: message },
        ...(img ? [{ inlineData: { mimeType: img.mimeType, data: img.data } }] : []),
        ...(audio ? [{ inlineData: { mimeType: audio.mimeType, data: audio.data } }] : [])
      ]
    }
  ];

  if (key) {
    const attempts: Array<{ withSearch: boolean }> = options.useWebSearch
      ? [{ withSearch: true }, { withSearch: false }]
      : [{ withSearch: false }];
    const directModels = options.modelChoice ? models : orderModels(models, cachedDirectModel);

    for (const attempt of attempts) {
      for (const model of directModels) {
        const clamped = clampThinkingForModel(model, requestedLevel);
        const levelsToTry: AiThinkingLevel[] = clamped === 'xhigh' ? ['xhigh', 'high'] : [clamped];
        for (const effectiveLevel of levelsToTry) {
          try {
            const payload: Record<string, unknown> = {
              systemInstruction: { parts: [{ text: systemText }] },
              contents,
              generationConfig: {
                temperature: effectiveLevel === 'minimal' || effectiveLevel === 'low' ? 0.68 : 0.78,
                maxOutputTokens: maxOutputTokensForLevel(effectiveLevel),
                ...buildThinkingConfig(model, effectiveLevel)
              }
            };
            if (attempt.withSearch) {
              payload.tools = [{ google_search: {} }];
            }
            const res = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
              }
            );
            if (!res.ok) continue;
            const data = (await res.json()) as {
              candidates?: Array<{
                content?: { parts?: Array<{ text?: string }> };
                groundingMetadata?: {
                  groundingChunks?: Array<{ web?: { title?: string; uri?: string } }>;
                };
              }>;
            };
            const cand = data.candidates?.[0];
            const textParts = cand?.content?.parts?.map((p) => p.text || '').join('\n').trim() || '';
            if (!textParts) continue;

            cachedDirectModel = model;
            const { cleanReply, action } = extractCompanionAction(textParts);
            const sources: GroundingSource[] = [];
            const seen = new Set<string>();
            cand?.groundingMetadata?.groundingChunks?.forEach((chunk) => {
              const uri = chunk.web?.uri;
              if (uri && !seen.has(uri)) {
                seen.add(uri);
                sources.push({
                  title: chunk.web?.title || new URL(uri).hostname.replace(/^www\./, ''),
                  uri
                });
              }
            });

            return {
              reply: cleanReply || textParts,
              action,
              sources: sources.slice(0, 5),
              modelUsed: model,
              thinkingUsed: effectiveLevel,
              source: 'gemini'
            };
          } catch {
            // try fallback level or next model
          }
        }
      }
    }
  }

  // Live Firebase AI Logic (GoogleAIBackend) — works out-of-the-box with NO manual API key!
  const fbApp = getActiveFirebaseApp();
  if (fbApp) {
    try {
      const { getAI, getGenerativeModel, GoogleAIBackend } = await import('firebase/ai');
      const ai = getAI(fbApp, { backend: new GoogleAIBackend() });
      const fbAttempts: Array<{ withSearch: boolean }> = options.useWebSearch
        ? [{ withSearch: true }, { withSearch: false }]
        : [{ withSearch: false }];
      const fbHistory = history.slice(-10).map((h) => ({
        role: h.role === 'user' ? ('user' as const) : ('model' as const),
        parts: [{ type: 'text' as const, text: h.text }]
      }));
      const fbModels: readonly string[] = options.modelChoice
        ? options.modelChoice === 'neon'
          ? NEON_CASCADE
          : HELIUM_CASCADE
        : orderModels(getPreferredModels(), cachedFirebaseModel);

      for (const attempt of fbAttempts) {
        for (const modelName of fbModels) {
          const clamped = clampThinkingForModel(modelName, requestedLevel);
          const levelsToTry: AiThinkingLevel[] = clamped === 'xhigh' ? ['xhigh', 'high'] : [clamped];
          for (const effectiveLevel of levelsToTry) {
            try {
              const model = getGenerativeModel(ai, {
                model: modelName,
                systemInstruction: systemText,
                ...(attempt.withSearch ? { tools: [{ googleSearch: {} }] } : {}),
                generationConfig: {
                  temperature: effectiveLevel === 'minimal' || effectiveLevel === 'low' ? 0.68 : 0.78,
                  maxOutputTokens: maxOutputTokensForLevel(effectiveLevel),
                  ...buildThinkingConfig(modelName, effectiveLevel)
                }
              });
              const userParts: Array<
                | { type: 'text'; text: string }
                | { type: 'inlineData'; inlineData: { mimeType: string; data: string } }
              > = [{ type: 'text', text: message }];
              if (img) userParts.push({ type: 'inlineData', inlineData: img });
              if (audio) userParts.push({ type: 'inlineData', inlineData: audio });

              const reqContents = [
                ...fbHistory,
                {
                  role: 'user' as const,
                  parts: userParts
                }
              ];
              const result = await model.generateContent({ contents: reqContents });
              const rawText = result.response.text()?.trim() || '';
              if (!rawText) continue;

              cachedFirebaseModel = modelName;
              const { cleanReply, action } = extractCompanionAction(rawText);
              const sources: GroundingSource[] = [];
              const seen = new Set<string>();
              const gm = (
                result.response.candidates?.[0] as
                  | { groundingMetadata?: { groundingChunks?: Array<{ web?: { title?: string; uri?: string } }> } }
                  | undefined
              )?.groundingMetadata;
              gm?.groundingChunks?.forEach((chunk) => {
                const uri = chunk.web?.uri;
                if (uri && !seen.has(uri)) {
                  seen.add(uri);
                  try {
                    sources.push({
                      title: chunk.web?.title || new URL(uri).hostname.replace(/^www\./, ''),
                      uri
                    });
                  } catch {
                    // skip malformed URL
                  }
                }
              });

              return {
                reply: cleanReply || rawText,
                action,
                sources: sources.slice(0, 5),
                modelUsed: modelName,
                thinkingUsed: effectiveLevel,
                source: 'gemini'
              };
            } catch {
              // try fallback level or next model in cascade
            }
          }
        }
      }
    } catch {
      // fall through to offline fallback
    }
  }

  // Fallback helper only when genuinely unreachable
  const fallback = await askLoveCompanion(
    history,
    message,
    {
      myName: context.myName,
      partnerName: context.partnerName,
      myMood: context.myMood,
      partnerMood: context.partnerMood,
      daysTogether: context.daysTogether,
      city: context.city
    },
    lang
  );
  return {
    reply: fallback.reply,
    action: fallback.sendableMessage ? { sendableMessage: fallback.sendableMessage } : {},
    sources: [],
    source: fallback.source
  };
}

/* -------------------- 20. AI Couple Micro-Game Quiz -------------------- */
export async function generateCoupleQuizQuestion(
  me: { name: string; bio?: string; loveLanguage?: string; favoriteSong?: string; favoriteDrink?: string; city?: string },
  partner: { name: string; bio?: string; loveLanguage?: string; favoriteSong?: string; favoriteDrink?: string; city?: string },
  recentMemories: string[],
  lang: Lang
): Promise<{
  question: string;
  options: string[];
  correctIndex: number;
  source: 'gemini' | 'offline';
}> {
  const seed = Math.floor(Math.random() * 99999);
  const aiRes = await callGeminiJson<{
    question: string;
    options: string[];
    correctIndex: number;
  }>(
    `${SYSTEM_RULE}\nCreative seed #${seed}. Respond in "${lang}". Create ONE fun, warm, playful multiple-choice "How well do we know each other?" quiz question with exactly 4 short options about this couple.\nContext: ${me.name} (city:${me.city || ''}, drink:${me.favoriteDrink || ''}, song:${me.favoriteSong || ''}, love:${me.loveLanguage || ''}, bio:${me.bio || ''}); ${partner.name} (city:${partner.city || ''}, drink:${partner.favoriteDrink || ''}, song:${partner.favoriteSong || ''}, love:${partner.loveLanguage || ''}, bio:${partner.bio || ''}); memories: ${recentMemories.slice(0, 5).join(' | ')}.\nReturn ONLY JSON: {"question":"...","options":["...","...","...","..."],"correctIndex":0}.`,
    undefined,
    0.92
  );
  if (aiRes?.question && Array.isArray(aiRes.options) && aiRes.options.length === 4) {
    const idx = Math.max(0, Math.min(3, Math.floor(Number(aiRes.correctIndex) || 0)));
    return { question: aiRes.question, options: aiRes.options.map(String), correctIndex: idx, source: 'gemini' };
  }
  const pool: Record<Lang, Array<{ question: string; options: string[]; correctIndex: number }>> = {
    en: [
      {
        question: `What is ${partner.name}'s instant comfort ritual on a rainy evening?`,
        options: ['Warm tea & music', 'Late-night walk', 'Cozy movie marathon', 'Deep phone call'],
        correctIndex: 0
      },
      {
        question: 'Which tiny gesture makes us feel closest across any distance?',
        options: ['A surprise voice note', 'Sharing a sunset photo', 'Sending a heartbeat pulse', 'An old inside joke'],
        correctIndex: 2
      },
      {
        question: 'If we teleported right now for 2 hours, where would we go?',
        options: ['Seaside café at dusk', 'Quiet mountain cabin', 'Night street-food market', 'Bookstore & espresso'],
        correctIndex: 0
      }
    ],
    fa: [
      {
        question: `آرامش‌بخش‌ترین برنامه ${partner.name} توی یک عصر بارانی چیه؟`,
        options: ['چای گرم و موسیقی', 'قدم‌زدن شبانه', 'فیلم دنج دونفره', 'تماس طولانی'],
        correctIndex: 0
      },
      {
        question: 'کدام حرکت کوچک از دور هم فوری ما را نزدیک‌تر می‌کند؟',
        options: ['یک ویس غافلگیرکننده', 'ارسال عکس غروب', 'فرستادن ضربان قلب', 'یک شوخی قدیمی'],
        correctIndex: 2
      },
      {
        question: 'اگر الان ۲ ساعت به هر جایی تلپورت می‌کردیم کجا می‌رفتیم؟',
        options: ['کافه کنار دریا در غروب', 'کلبه آرام کوهستان', 'خیابان پر از کافه و نور', 'کتاب‌فروشی و قهوه'],
        correctIndex: 0
      }
    ],
    it: [
      {
        question: `Qual è il rituale preferito di ${partner.name} in una sera di pioggia?`,
        options: ['Tè caldo e musica', 'Passeggiata notturna', 'Film sul divano', 'Chiamata lunga'],
        correctIndex: 0
      },
      {
        question: 'Quale piccolo gesto ci avvicina subito anche a distanza?',
        options: ['Un vocale a sorpresa', 'Una foto del tramonto', 'Un battito live', 'Una battuta segreta'],
        correctIndex: 2
      }
    ],
    tr: [
      {
        question: `${partner.name} yağmurlu bir akşamda en çok neyi sever?`,
        options: ['Sıcak çay ve müzik', 'Gece yürüyüşü', 'Rahat film maratonu', 'Uzun telefon sohbeti'],
        correctIndex: 0
      },
      {
        question: 'Mesafeyi anında kapatan en küçük jest hangisi?',
        options: ['Sürpriz sesli not', 'Gün batımı fotoğrafı', 'Canlı kalp atışı', 'Eski bir şakamız'],
        correctIndex: 2
      }
    ]
  };
  return { ...pickRotatingFallback(pool[lang] || pool.en), source: 'offline' };
}

/* -------------------- 21. AI Daily Summary Voice Card -------------------- */
export async function generateDailySummaryCard(
  inputText: string,
  audioDataUrl: string | undefined,
  myName: string,
  partnerName: string,
  mood: string,
  lang: Lang
): Promise<{
  headline: string;
  emoji: string;
  summary: string;
  sweetQuestion: string;
  source: 'gemini' | 'offline';
}> {
  const hint = audioDataUrl
    ? 'Listen closely to the attached voice reflection about the user’s day (if provided) plus any text note.'
    : '';
  const aiRes = await callGeminiJson<{
    headline: string;
    emoji: string;
    summary: string;
    sweetQuestion: string;
  }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Turn ${myName}'s quick reflection into a poetic, intimate "My Day Card" for ${partnerName}. Current mood: ${mood}. ${hint}\nNote: "${inputText || '(voice attached)'}"\nReturn ONLY JSON: {"headline":"max 6 words poetic title","emoji":"1 fitting emoji","summary":"2 warm understated sentences capturing their day","sweetQuestion":"1 short gentle question for ${partnerName}"}.`,
    audioDataUrl,
    0.85
  );
  if (aiRes?.headline && aiRes?.summary) {
    return {
      headline: aiRes.headline,
      emoji: aiRes.emoji || '✨',
      summary: aiRes.summary,
      sweetQuestion: aiRes.sweetQuestion || '',
      source: 'gemini'
    };
  }
  return {
    headline: lang === 'fa' ? `خلاصه آرام امروز ${myName}` : `${myName}’s Day in Soft Focus`,
    emoji: '🌙',
    summary:
      inputText.trim() ||
      (lang === 'fa'
        ? 'روزی که با فکر به تو گذشت و حالا دنبال یک لحظه آرام کنار هم هستم.'
        : 'A full day of small moments, carrying a quiet thought of you through every hour.'),
    sweetQuestion:
      lang === 'fa'
        ? `بهترین لحظه امروزت چی بود، ${partnerName}؟`
        : `What was the brightest minute of your day, ${partnerName}?`,
    source: 'offline'
  };
}

/* -------------------- 22. AI Memory Reel Narration -------------------- */
export async function compileMemoryReelNarration(
  monthLabel: string,
  coupleTitle: string,
  memories: string[],
  stats: { days: number; memories: number; letters: number; messages: number },
  lang: Lang
): Promise<{
  openingLine: string;
  closingLine: string;
  captionLines: string[];
  source: 'gemini' | 'offline';
}> {
  const aiRes = await callGeminiJson<{
    openingLine: string;
    closingLine: string;
    captionLines: string[];
  }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Write cinematic, minimalist story captions (like Spotify Wrapped for a couple) for "${coupleTitle}" in ${monthLabel} (Gregorian).\nStats: ${stats.days} days, ${stats.memories} memories, ${stats.letters} letters, ${stats.messages} messages.\nMemories: ${memories.slice(0, 6).join(' | ')}.\nReturn ONLY JSON: {"openingLine":"short poetic opening (max 10 words)","closingLine":"short warm closing (max 10 words)","captionLines":["3 short evocative lines (max 12 words each)"]}.`,
    undefined,
    0.9
  );
  if (aiRes?.openingLine && aiRes?.closingLine) {
    return {
      openingLine: aiRes.openingLine,
      closingLine: aiRes.closingLine,
      captionLines: Array.isArray(aiRes.captionLines) ? aiRes.captionLines.slice(0, 3) : [],
      source: 'gemini'
    };
  }
  return {
    openingLine:
      lang === 'fa'
        ? `داستان ${coupleTitle} در ${monthLabel}`
        : `${coupleTitle} — ${monthLabel} in light`,
    closingLine:
      lang === 'fa'
        ? 'و هنوز بهترین فصل‌ها پیش روی ماست.'
        : 'And every quiet day still writes the best part.',
    captionLines:
      lang === 'fa'
        ? [
            `${stats.days} روز کنار هم، نزدیک‌تر از همیشه`,
            `${stats.messages} پیام و ضربان زنده میان دو قلب`,
            `${stats.memories} خاطره ماندگار در قاب زمان`
          ]
        : [
            `${stats.days} days close across every mile`,
            `${stats.messages} messages & pulses keeping us near`,
            `${stats.memories} luminous memories kept forever`
          ],
    source: 'offline'
  };
}

/* -------------------- 23. AI Couple 3-Day Trip Itinerary (Passport) -------------------- */
export async function generateTripItinerary(
  city: string,
  country: string,
  coupleNames: string,
  lang: Lang
): Promise<{
  headline: string;
  days: Array<{ day: string; plan: string }>;
  foodTip: string;
  source: 'gemini' | 'offline';
}> {
  const aiRes = await callGeminiJson<{
    headline: string;
    days: Array<{ day: string; plan: string }>;
    foodTip: string;
  }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Build a curated, romantic 3-day travel itinerary for ${coupleNames} visiting ${city}${country ? `, ${country}` : ''}. Keep each day plan concise (2 warm, specific sentences mentioning real neighborhoods, golden-hour spots, and slow rituals).\nReturn ONLY JSON: {"headline":"short title","days":[{"day":"Day 1","plan":"..."},{"day":"Day 2","plan":"..."},{"day":"Day 3","plan":"..."}],"foodTip":"1 memorable dining recommendation"}.`
  );
  if (aiRes?.headline && Array.isArray(aiRes.days) && aiRes.days.length > 0) {
    return {
      headline: aiRes.headline,
      days: aiRes.days.slice(0, 3),
      foodTip: aiRes.foodTip || '',
      source: 'gemini'
    };
  }
  return {
    headline: lang === 'fa' ? `سفر سه‌روزه آرام به ${city}` : `3 Slow Days in ${city}`,
    days:
      lang === 'fa'
        ? [
            { day: 'روز ۱', plan: `شروع آرام در محله‌های قدیمی ${city}، دو قهوه محلی و تماشای غروب.` },
            { day: 'روز ۲', plan: 'بازدید از یک گالری یا موزه دنج، ناهار بدون عجله و پیاده‌روی شبانه.' },
            { day: 'روز ۳', plan: 'خرید یک یادگاری کوچک، عکاسی دونفره و خداحافظی با شهر کنار یک میز آرام.' }
          ]
        : [
            { day: 'Day 1', plan: `Arrive gently, explore the historic heart of ${city}, and share coffee at golden hour.` },
            { day: 'Day 2', plan: 'Visit a quiet museum or viewpoint, linger over lunch, and take an unhurried evening walk.' },
            { day: 'Day 3', plan: 'Pick one small keepsake together, capture a final portrait, and toast the trip over dinner.' }
          ],
    foodTip:
      lang === 'fa'
        ? `یک رستوران محلی دنج با نور ملایم در ${city} انتخاب کنید.`
        : `Reserve a candlelit local bistro tucked off the main square in ${city}.`,
    source: 'offline'
  };
}

/* -------------------- 24. AI Rhythm Event Surprise Ideas -------------------- */
export async function suggestEventSurprise(
  eventTitle: string,
  category: string,
  daysLeft: number,
  partnerName: string,
  lang: Lang
): Promise<{
  ideas: string[];
  noteTemplate: string;
  source: 'gemini' | 'offline';
}> {
  const aiRes = await callGeminiJson<{
    ideas: string[];
    noteTemplate: string;
  }>(
    `${SYSTEM_RULE}\nRespond in "${lang}". Upcoming couple event: "${eventTitle}" (category: ${category}, ${daysLeft} days away, Gregorian calendar). Suggest 3 thoughtful, personal surprise ideas for ${partnerName} and 1 short heartfelt message template.\nReturn ONLY JSON: {"ideas":["...","...","..."],"noteTemplate":"..."}.`
  );
  if (aiRes?.ideas?.length) {
    return {
      ideas: aiRes.ideas.slice(0, 3),
      noteTemplate: aiRes.noteTemplate || '',
      source: 'gemini'
    };
  }
  return {
    ideas:
      lang === 'fa'
        ? [
            `نوشتن یک نامه کوتاه قفل‌شده تا دقیقاً در روز «${eventTitle}» باز شود.`,
            'ساختن پلی‌لیست مشترک مخصوص همین مناسبت.',
            `ثبت یک کوپن هدیه شخصی برای ${partnerName}.`
          ]
        : [
            `Seal a short letter unlocked right on "${eventTitle}".`,
            'Build a 5-song vinyl soundtrack just for this milestone.',
            `Create a custom surprise coupon for ${partnerName}.`
          ],
    noteTemplate:
      lang === 'fa'
        ? `فقط ${daysLeft} روز تا «${eventTitle}» مونده ${partnerName} — بی‌صبرانه منتظرم.`
        : `Only ${daysLeft} days until "${eventTitle}", ${partnerName} — counting down quietly.`,
    source: 'offline'
  };
}

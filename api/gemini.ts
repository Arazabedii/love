import { GoogleGenAI, Type } from '@google/genai';

type GeminiRequestBody =
  | { action: 'translate'; text: string; targetLangs: string[]; context?: string }
  | { action: 'eveningCurator'; mood: string; duration: string; lang: string }
  | { action: 'reframe'; draft: string; lang: string }
  | {
      action: 'watchMatcher';
      vibe: string;
      lang: string;
      items: { id: string; title: string; category: string; note: string }[];
    }
  | {
      action: 'monthlyIssue';
      lang: string;
      monthLabel: string;
      memories: string[];
      answers: string[];
      watched: string[];
    };

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: 'GEMINI_API_KEY not configured on server' });
    return;
  }

  try {
    const body: GeminiRequestBody = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const ai = new GoogleGenAI({ apiKey });
    const systemRule =
      'You are a quiet, thoughtful writing helper inside a private handcrafted couples journal named Love (for Araz and Faezeh). Never pretend to be Araz or Faezeh. Keep tone sincere, warm, grounded, understated, and never cliché.';

    if (body.action === 'translate') {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `${systemRule}\nTranslate the following personal note faithfully while preserving emotional warmth and natural idioms into these languages: ${body.targetLangs.join(', ')}.\nContext: ${body.context ?? 'couples journal entry'}\nText:\n${body.text}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              en: { type: Type.STRING },
              fa: { type: Type.STRING },
              it: { type: Type.STRING },
              tr: { type: Type.STRING }
            }
          }
        }
      });
      res.status(200).json(JSON.parse(response.text || '{}'));
      return;
    }

    if (body.action === 'eveningCurator') {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `${systemRule}\nRespond in language code "${body.lang}". Suggest one calm, real-world evening ritual for a couple. Mood: ${body.mood}. Available time: ${body.duration}. Keep description max 2 sentences.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ritualTitle: { type: Type.STRING },
              description: { type: Type.STRING },
              gentlePrompt: { type: Type.STRING },
              musicVibe: { type: Type.STRING }
            },
            required: ['ritualTitle', 'description', 'gentlePrompt', 'musicVibe']
          }
        }
      });
      res.status(200).json(JSON.parse(response.text || '{}'));
      return;
    }

    if (body.action === 'reframe') {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `${systemRule}\nRespond in language code "${body.lang}". Rewrite this hurt or tense message into 2 distinct warm, honest, non-defensive alternatives that preserve the writer's real feeling without blame.\nDraft:\n${body.draft}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: ['options']
          }
        }
      });
      res.status(200).json(JSON.parse(response.text || '{}'));
      return;
    }

    if (body.action === 'watchMatcher') {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `${systemRule}\nRespond in language code "${body.lang}". Tonight's vibe: ${body.vibe}. Watch queue:\n${JSON.stringify(body.items)}\nPick the best matching item id and give one warm concise reason, or if the list is empty return empty pickedId and 2 cozy viewing ideas.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pickedId: { type: Type.STRING },
              reason: { type: Type.STRING },
              fallbackIdeas: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: ['pickedId', 'reason', 'fallbackIdeas']
          }
        }
      });
      res.status(200).json(JSON.parse(response.text || '{}'));
      return;
    }

    if (body.action === 'monthlyIssue') {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `${systemRule}\nRespond in language code "${body.lang}". Compile an understated editorial keepsake issue for ${body.monthLabel} from these real moments:\nMemories: ${body.memories.join(' | ')}\nDaily Answers: ${body.answers.join(' | ')}\nWatched: ${body.watched.join(' | ')}\nReturn a poetic yet grounded editorialTitle, a short editorialSummary (2-3 sentences), and exactly 3 concise highlights.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              editorialTitle: { type: Type.STRING },
              editorialSummary: { type: Type.STRING },
              highlights: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: ['editorialTitle', 'editorialSummary', 'highlights']
          }
        }
      });
      res.status(200).json(JSON.parse(response.text || '{}'));
      return;
    }

    res.status(400).json({ error: 'Unknown action' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Gemini request failed' });
  }
}

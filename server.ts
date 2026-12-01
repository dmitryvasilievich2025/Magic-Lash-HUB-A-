import { createHash } from 'node:crypto';
import express, { type Request, type Response } from 'express';
import http, { type IncomingMessage } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, Type, type FunctionDeclaration, type LiveServerMessage } from '@google/genai';
import {
  firestoreGetAiSettings,
  firestoreGetKnowledgeEntry,
  firestoreListKnowledgeEntries,
  firestoreSaveAiSettings,
  firestoreSaveKnowledgeEntry,
  resolveCallerFromRequest,
  resolveCallerFromToken,
} from './server/kb/auth.ts';
import { type ExtractDeps, extractFromBuffer, extractMaterial } from './server/kb/extract.ts';
import { RateLimitError, guestGuard, spend } from './server/kb/limits.ts';
import { LocalKbStore } from './server/kb/localStore.ts';
import { PolicyError, type Role } from './server/kb/policy.ts';
import { Retriever } from './server/kb/retriever.ts';
import {
  type Caller,
  type KbDeps,
  answerGap,
  askGrounded,
  createOrBumpGap,
  dismissGap,
  makeEmbedder,
  rememberFact,
  reindexAll,
  retrieveForVoice,
  reviewModeration,
  runSandbox,
  syncEntry,
} from './server/kb/service.ts';
import { type AriSettings, sanitizeAriSettings } from './server/kb/settings.ts';
import type { GenAI } from './server/kb/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const GROUND_MODEL = process.env.GROUND_MODEL || 'gemini-4-hydrogen';
const EMBED_MODEL = process.env.EMBED_MODEL || 'gemini-embedding-2';
const KB_MIN_SCORE = parseFloat(process.env.KB_MIN_SCORE || '0.55') || 0.55;
const KB_STRONG_SCORE = parseFloat(process.env.KB_STRONG_SCORE || '0.68') || 0.68;

const kbStore = new LocalKbStore(path.resolve(__dirname, '.kb-data/kb-store.json'));
const kbRetriever = new Retriever(kbStore);

function getServerGeminiKey(): string {
  const key = (
    process.env.GEMINI_API_KEY_HeroWay ||
    process.env.GEMINI_API_KEY ||
    process.env.API_KEY ||
    ''
  ).trim();
  if (!key) {
    throw new Error('GEMINI_API_KEY_HeroWay / GEMINI_API_KEY is not configured on the server (Settings > Secrets).');
  }
  return key;
}

function getAI(apiVersion?: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getServerGeminiKey(),
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getBetaAI(): GoogleGenAI {
  return getAI('v1beta');
}

const FALLBACK_TEXT_MODEL = 'gemini-3.1-flash-lite';

function shouldFallbackModelError(err: unknown): boolean {
  const { status, message } = getSafeErrorMessage(err);
  const lower = message.toLowerCase();
  return (
    status === 429 ||
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 404 ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('unavailable') ||
    lower.includes('resource_exhausted')
  );
}

async function withModelFallback<T>(
  primaryModel: string,
  fn: (model: string) => Promise<T>,
  fallbackModel = FALLBACK_TEXT_MODEL
): Promise<T> {
  try {
    return await withGeminiRetry(() => fn(primaryModel), 2);
  } catch (err) {
    if (primaryModel !== fallbackModel && shouldFallbackModelError(err)) {
      console.warn(`[Gemini fallback] ${primaryModel} -> ${fallbackModel}: ${getSafeErrorMessage(err).message}`);
      return await withGeminiRetry(() => fn(fallbackModel), 2);
    }
    throw err;
  }
}

function makeKbGenAI(): GenAI {
  const client = getAI();
  return {
    models: {
      generateContent: (params: any) =>
        withModelFallback(String(params?.model || GROUND_MODEL), (model) =>
          client.models.generateContent({ ...params, model })
        ),
      embedContent: (params: any) => withGeminiRetry(() => client.models.embedContent(params), 2),
    },
    async uploadFile(data: Buffer, mimeType: string) {
      const file = await client.files.upload({
        file: new Blob([new Uint8Array(data)], { type: mimeType }),
        config: { mimeType },
      });
      let f = file;
      for (let i = 0; i < 60 && f.state !== 'ACTIVE' && f.name; i++) {
        if (f.state === 'FAILED') throw new Error('Gemini не зміг обробити файл');
        await new Promise((r) => setTimeout(r, 5000));
        f = await client.files.get({ name: f.name });
      }
      if (!f.uri) throw new Error('Файл не отримав адресу');
      return { uri: f.uri, mimeType: f.mimeType || mimeType };
    },
  };
}

function getKbDeps(settings: AriSettings): KbDeps {
  const ai = makeKbGenAI();
  return {
    ai,
    store: kbStore,
    embedder: makeEmbedder(ai, EMBED_MODEL),
    retriever: kbRetriever,
    models: { ground: GROUND_MODEL, vision: GROUND_MODEL },
    thresholds: {
      minScore: settings.accuracy.minScore || KB_MIN_SCORE,
      strongScore: settings.accuracy.strongScore || KB_STRONG_SCORE,
    },
    settings,
    logQuestion: (entry, retentionDays) => kbStore.appendQuestionLog(entry, retentionDays),
  };
}

function ipHashOf(req: Request): string {
  const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  const ip = fwd || req.ip || req.socket.remoteAddress || 'unknown';
  return createHash('sha256').update(ip).digest('hex').slice(0, 24);
}

function customDailyMax(settings: AriSettings, role: Role, kind: 'ask' | 'retrieve' | 'extract'): number | undefined {
  if (role === 'student' && (kind === 'ask' || kind === 'retrieve')) {
    return settings.limits.daily.student[kind];
  }
  if (role === 'specialist' && (kind === 'ask' || kind === 'extract')) {
    return settings.limits.daily.specialist[kind];
  }
  if (role === 'admin' && (kind === 'ask' || kind === 'extract')) {
    return settings.limits.daily.admin[kind];
  }
  return undefined;
}

async function kbCaller(
  req: Request,
  kind: 'ask' | 'retrieve',
  settings: AriSettings
): Promise<{ uid: string | null; role: Role; idToken: string | null }> {
  if (settings.limits.aiPaused) {
    throw new PolicyError('permission-denied', 'Роботу ШІ тимчасово призупинено адміністратором.');
  }
  const resolved = await resolveCallerFromRequest(req);
  if (!resolved.uid || resolved.role === 'guest') {
    await guestGuard(kbStore, ipHashOf(req), settings.limits.guest);
    return { uid: null, role: 'guest', idToken: null };
  }
  await spend(kbStore, { uid: resolved.uid, role: resolved.role }, kind, customDailyMax(settings, resolved.role, kind));
  return resolved;
}

async function staffOnly(
  req: Request,
  kind?: 'extract',
  settings?: AriSettings
): Promise<{ uid: string; role: Role; idToken: string; email?: string }> {
  const resolved = await resolveCallerFromRequest(req);
  if (!resolved.uid || !resolved.idToken) {
    throw new PolicyError('unauthenticated', 'Потрібна авторизація.');
  }
  if (resolved.role !== 'admin' && resolved.role !== 'specialist') {
    throw new PolicyError('permission-denied', 'Доступно лише викладачам і адміну.');
  }
  if (kind) {
    const cur = settings ?? (await kbStore.getSettings());
    if (cur.limits.aiPaused) {
      throw new PolicyError('permission-denied', 'Роботу ШІ тимчасово призупинено адміністратором.');
    }
    await spend(kbStore, { uid: resolved.uid, role: resolved.role }, kind, customDailyMax(cur, resolved.role, kind));
  }
  return { uid: resolved.uid, role: resolved.role, idToken: resolved.idToken, email: resolved.email };
}

async function adminOnly(req: Request): Promise<{ uid: string; role: 'admin'; idToken: string; email?: string }> {
  const resolved = await resolveCallerFromRequest(req);
  if (!resolved.uid || !resolved.idToken) {
    throw new PolicyError('unauthenticated', 'Потрібна авторизація.');
  }
  if (resolved.role !== 'admin') {
    throw new PolicyError('permission-denied', 'Налаштування ARI доступні лише адміністратору.');
  }
  return { uid: resolved.uid, role: 'admin', idToken: resolved.idToken, email: resolved.email };
}

function handleKbError(res: Response, err: unknown, label: string) {
  if (err instanceof PolicyError) {
    const status = err.code === 'unauthenticated' ? 401 : err.code === 'permission-denied' ? 403 : 400;
    res.status(status).json({ error: err.message });
    return;
  }
  if (err instanceof RateLimitError) {
    res.status(429).json({ error: err.message });
    return;
  }
  const { status, message } = getSafeErrorMessage(err);
  console.error(`[API ${label}]`, message);
  res.status(status).json({ error: message });
}

function getSafeErrorMessage(err: unknown): { status: number; message: string } {
  let raw = '';
  if (err instanceof Error) {
    raw = err.message;
  } else if (err && typeof err === 'object') {
    const anyErr = err as Record<string, any>;
    raw =
      (typeof anyErr.message === 'string' && anyErr.message) ||
      (typeof anyErr.reason === 'string' && anyErr.reason) ||
      (typeof anyErr.error?.message === 'string' && anyErr.error.message) ||
      (() => {
        try {
          return JSON.stringify(err);
        } catch {
          return String(err);
        }
      })();
  } else {
    raw = String(err || 'Server error');
  }

  for (let i = 0; i < 3; i++) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error?.message && typeof parsed.error.message === 'string') {
        raw = parsed.error.message;
        continue;
      }
      if (typeof parsed?.message === 'string') {
        raw = parsed.message;
        continue;
      }
    } catch {
      break;
    }
    break;
  }
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|502|503)\b/) ||
    (err instanceof Error ? err.message : '').match(/\b(400|401|403|404|429|500|502|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;
  return { status, message: raw.trim() || 'Server error' };
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const { status, message } = getSafeErrorMessage(err);
      const retryable =
        status === 429 ||
        status === 503 ||
        message.toLowerCase().includes('high demand') ||
        message.toLowerCase().includes('overloaded');
      if (retryable && attempt < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 450 * Math.pow(2, attempt)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // 1. Streaming Chat Proxy (used by ARIFloatingWidget & GuestChat)
  app.post('/api/gemini/chat/stream', async (req: Request, res: Response) => {
    const { message, history, systemInstruction } = req.body || {};

    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }
    if (message.length > 8000) {
      res.status(400).json({ error: 'Message is too long.' });
      return;
    }

    const sanitizedHistory = Array.isArray(history)
      ? history
          .filter(
            (item: unknown): item is { role: 'user' | 'assistant' | 'model'; content: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof (item as { content?: unknown }).content === 'string' &&
              ((item as { role?: unknown }).role === 'user' ||
                (item as { role?: unknown }).role === 'assistant' ||
                (item as { role?: unknown }).role === 'model')
          )
          .slice(-30)
          .map((item) => ({
            role: item.role === 'assistant' ? ('model' as const) : (item.role as 'user' | 'model'),
            parts: [{ text: item.content.slice(0, 8000) }],
          }))
      : [];

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    try {
      const settings = await kbStore.getSettings();
      if (settings.limits.aiPaused) {
        res.write(`data: ${JSON.stringify({ error: 'Роботу ШІ тимчасово призупинено адміністратором.' })}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }
      const ai = getAI();
      const sysInst =
        typeof systemInstruction === 'string' && systemInstruction.trim()
          ? systemInstruction.slice(0, 24000)
          : undefined;

      const streamFromModel = async (model: string): Promise<boolean> => {
        const chat = ai.chats.create({
          model,
          history: sanitizedHistory,
          config: {
            ...(sysInst ? { systemInstruction: sysInst } : {}),
          },
        });
        const stream = await chat.sendMessageStream({ message: message.trim() });
        let emittedAny = false;
        try {
          for await (const chunk of stream) {
            if (chunk.text) {
              emittedAny = true;
              res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
            }
          }
          return true;
        } catch (streamErr) {
          if (emittedAny) {
            throw streamErr;
          }
          throw streamErr;
        }
      };

      await withModelFallback('gemini-4-hydrogen', streamFromModel);
      res.write('data: [DONE]\n\n');
      res.end();
    } catch (err) {
      const { message: errMsg } = getSafeErrorMessage(err);
      console.error('[API /chat/stream]', errMsg);
      res.write(`data: ${JSON.stringify({ error: errMsg })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    }
  });

  // 1b. Speech Generation (TTS) via gemini-3.8-flash-lite-tts (returns audio/wav base64)
  app.post('/api/gemini/tts', async (req: Request, res: Response) => {
    const { text, voiceName, style } = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    try {
      const settings = await kbStore.getSettings();
      if (settings.limits.aiPaused) {
        res.status(403).json({ error: 'Роботу ШІ тимчасово призупинено адміністратором.' });
        return;
      }
      const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
      const chosenVoice =
        typeof voiceName === 'string' && allowedVoices.includes(voiceName)
          ? voiceName
          : allowedVoices.includes(settings.voice.voiceName)
            ? settings.voice.voiceName
            : 'Kore';

      const cleanText = text.replace(/\[ID:c[\w-]+\]/g, '').trim().slice(0, 2500);
      const ai = getBetaAI();
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style:
                      typeof style === 'string' && style.trim()
                        ? style.slice(0, 120)
                        : 'Warm, clear, supportive professional beauty mentor',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: chosenVoice },
              },
            },
          },
        })
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'TTS model returned no audio.' });
        return;
      }
      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const { status, message } = getSafeErrorMessage(err);
      console.error('[API /tts]', message);
      res.status(status).json({ error: message });
    }
  });

  // 1c. Speech-to-Text Transcription via gemini-3.5-transcribe
  app.post('/api/gemini/transcribe', async (req: Request, res: Response) => {
    const { audioBase64, mimeType, lang } = req.body || {};
    if (typeof audioBase64 !== 'string' || !audioBase64.trim() || audioBase64.length > 14_000_000) {
      res.status(400).json({ error: 'Valid audioBase64 payload is required.' });
      return;
    }

    try {
      const settings = await kbStore.getSettings();
      if (settings.limits.aiPaused) {
        res.status(403).json({ error: 'Роботу ШІ тимчасово призупинено адміністратором.' });
        return;
      }
      const cleanMime = typeof mimeType === 'string' && mimeType.startsWith('audio/')
        ? mimeType.split(';')[0].trim()
        : 'audio/webm';
      const ai = getBetaAI();
      const response = await withModelFallback(
        'gemini-3.5-transcribe',
        (model) =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType: cleanMime, data: audioBase64 } },
                {
                  text: `Transcribe the spoken audio verbatim${lang === 'en' ? ' (primarily English)' : ' (primarily Ukrainian/Russian)'}. Return ONLY the transcribed text without quotes or commentary.`,
                },
              ],
            },
          }),
        'gemini-3.1-flash-lite'
      );
      res.json({ text: (response.text || '').trim() });
    } catch (err) {
      const { status, message } = getSafeErrorMessage(err);
      console.error('[API /transcribe]', message);
      res.status(status).json({ error: message });
    }
  });

  // 2. Lash Work Technical Audit (Images + Structured JSON)
  app.post('/api/gemini/analyze-lash-work', async (req: Request, res: Response) => {
    const { images, prompt } = req.body || {};

    if (!Array.isArray(images) || images.length === 0 || images.length > 4) {
      res.status(400).json({ error: 'Provide 1 to 4 base64 images for analysis.' });
      return;
    }
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Analysis prompt is required.' });
      return;
    }

    const validImages = images.filter(
      (img: unknown): img is string => typeof img === 'string' && img.length > 0 && img.length < 10_000_000
    );
    if (validImages.length === 0) {
      res.status(400).json({ error: 'Invalid image payload.' });
      return;
    }

    try {
      const ai = getAI();
      const parts = validImages.map((img) => ({
        inlineData: { data: img, mimeType: 'image/jpeg' },
      }));

      const response = await withModelFallback('gemini-4-hydrogen', (model) =>
        ai.models.generateContent({
          model,
          contents: {
            parts: [...parts, { text: prompt.slice(0, 12000) }],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                overallScore: { type: Type.NUMBER, description: 'Загальний бал від 1 до 10, може бути десятковим.' },
                scoreBreakdown: {
                  type: Type.OBJECT,
                  properties: {
                    symmetry: { type: Type.NUMBER, description: 'Оцінка симетрії від 1 до 10.' },
                    direction: { type: Type.NUMBER, description: 'Оцінка напрямку від 1 до 10.' },
                    cleanliness: { type: Type.NUMBER, description: 'Оцінка чистоти склейок від 1 до 10.' },
                  },
                  required: ['symmetry', 'direction', 'cleanliness'],
                },
                strengths: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Масив з 2-3 речень, що описують сильні сторони роботи.',
                },
                improvements: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Масив з 2-3 речень, що описують зони для покращення.',
                },
                advice: { type: Type.STRING, description: "Детальна порада рівня 'Master-Level' для покращення техніки." },
              },
              required: ['overallScore', 'scoreBreakdown', 'strengths', 'improvements', 'advice'],
            },
          },
        })
      );

      if (!response.text) {
        res.status(502).json({ error: 'AI response is empty.' });
        return;
      }
      res.json(JSON.parse(response.text));
    } catch (err) {
      const { status, message } = getSafeErrorMessage(err);
      console.error('[API /analyze-lash-work]', message);
      res.status(status).json({ error: message });
    }
  });

  // 3. Generate Course Structure
  app.post('/api/gemini/course-structure', async (req: Request, res: Response) => {
    const { rawText } = req.body || {};
    if (typeof rawText !== 'string' || !rawText.trim()) {
      res.status(400).json({ error: 'rawText is required.' });
      return;
    }

    try {
      const ai = getAI();
      const response = await withModelFallback('gemini-4-hydrogen', (model) =>
        ai.models.generateContent({
          model,
          contents: `
          Analyze the following unstructured text.
          Organize it into a structured array of SECTIONS -> LESSONS -> STEPS for a learning platform.

          RULES:
          1. Group content into logical Sections (Modules).
          2. Inside Sections, create Lessons.
          3. Inside Lessons, create Steps.
          4. Steps can be 'lecture', 'quiz', or 'interaction'.
          5. Extract URLs for media if present.
          6. Provide descriptions for everything.

          TEXT TO ANALYZE:
          ${rawText.slice(0, 20000)}
        `,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  lessons: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        description: { type: Type.STRING },
                        steps: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              title: { type: Type.STRING },
                              description: { type: Type.STRING },
                              type: { type: Type.STRING, enum: ['lecture', 'quiz', 'interaction'] },
                              media: { type: Type.STRING },
                              aiPrompt: { type: Type.STRING },
                              ragQuery: { type: Type.STRING },
                              question: { type: Type.STRING },
                              correctAnswer: { type: Type.STRING },
                              quizQuestions: {
                                type: Type.ARRAY,
                                items: {
                                  type: Type.OBJECT,
                                  properties: {
                                    question: { type: Type.STRING },
                                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                                    correctOptionIndex: { type: Type.NUMBER },
                                  },
                                },
                              },
                            },
                            required: ['title', 'type'],
                          },
                        },
                      },
                      required: ['title', 'steps'],
                    },
                  },
                },
                required: ['title', 'lessons'],
              },
            },
          },
        })
      );

      if (!response.text) {
        res.status(502).json({ error: 'Failed to generate course structure.' });
        return;
      }

      const data = JSON.parse(response.text);
      const now = Date.now();
      const normalized = Array.isArray(data)
        ? data.map((sec: any, sIdx: number) => ({
            id: `sec-${now}-${sIdx}`,
            title: sec.title,
            description: sec.description || '',
            lessons: (sec.lessons || []).map((les: any, lIdx: number) => ({
              id: `l-${now}-${sIdx}-${lIdx}`,
              title: les.title,
              description: les.description || '',
              steps: (les.steps || []).map((step: any, stIdx: number) => ({
                id: (sIdx + 1) * 1000 + (lIdx + 1) * 100 + stIdx,
                ...step,
                quizQuestions: step.quizQuestions?.map((q: any, qIdx: number) => ({
                  id: `q-${now}-${qIdx}`,
                  ...q,
                })),
              })),
            })),
          }))
        : [];

      res.json({ sections: normalized });
    } catch (err) {
      const { status, message } = getSafeErrorMessage(err);
      console.error('[API /course-structure]', message);
      res.status(status).json({ error: message });
    }
  });

  // 4. Generate Course Summary
  app.post('/api/gemini/course-summary', async (req: Request, res: Response) => {
    const { title, sections } = req.body || {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Course title is required.' });
      return;
    }

    const structure = Array.isArray(sections)
      ? sections
          .map(
            (s: any) =>
              `Section: ${s?.title || ''}\n` +
              (Array.isArray(s?.lessons)
                ? s.lessons
                    .map(
                      (l: any) =>
                        `  Lesson: ${l?.title || ''}\n` +
                        (Array.isArray(l?.steps)
                          ? l.steps.map((step: any) => `    - ${step?.title || ''}`).join('\n')
                          : '')
                    )
                    .join('\n')
                : '')
          )
          .join('\n\n')
      : '';

    try {
      const ai = getAI();
      const response = await withModelFallback('gemini-4-hydrogen', (model) =>
        ai.models.generateContent({
          model,
          contents: `
          Act as a professional educational copywriter for the Beauty Industry (Lash & Brow).
          Write a compelling, structured course description (summary).

          Course Title: ${title.slice(0, 300)}

          Curriculum Structure:
          ${structure.slice(0, 12000)}

          Generate ONLY the description text.
        `,
        })
      );

      res.json({ summary: response.text?.trim() || '' });
    } catch (err) {
      const { status, message } = getSafeErrorMessage(err);
      console.error('[API /course-summary]', message);
      res.status(status).json({ error: message });
    }
  });

  // 5. Generate Smart Content
  app.post('/api/gemini/smart-content', async (req: Request, res: Response) => {
    const { context, targetField } = req.body || {};
    const allowedFields = ['aiPrompt', 'videoPrompt', 'interactionPrompt'] as const;

    if (!allowedFields.includes(targetField)) {
      res.status(400).json({ error: 'Invalid targetField.' });
      return;
    }
    if (!context || typeof context.courseTitle !== 'string' || typeof context.lessonTitle !== 'string') {
      res.status(400).json({ error: 'Valid context with courseTitle and lessonTitle is required.' });
      return;
    }

    let systemPrompt = '';
    if (targetField === 'aiPrompt') {
      systemPrompt =
        'You are an educational content creator. Generate a detailed summary/description for a lesson step. Focus on theory, key concepts, and what the student will learn.';
    } else if (targetField === 'videoPrompt') {
      systemPrompt =
        'You are a director for educational videos. Create a detailed visual script for a 1-minute video generation. Describe the scene, camera angles (macro/close-up), lighting (studio/soft), and action. The subject is Beauty/Lash industry.';
    } else {
      systemPrompt =
        'You are configuring an AI Tutor persona (ARI). Write instructions for the AI on how to teach this specific step. Define what questions to ask the student, what to explain, and tone of voice (professional, encouraging).';
    }

    try {
      const ai = getAI();
      const response = await withModelFallback('gemini-4-hydrogen', (model) =>
        ai.models.generateContent({
          model,
          contents: `
          ${systemPrompt}

          CONTEXT:
          Course: ${context.courseTitle.slice(0, 300)}
          Lesson: ${context.lessonTitle.slice(0, 300)}
          Step: ${typeof context.stepTitle === 'string' ? context.stepTitle.slice(0, 300) : 'Intro'}
          Additional Info: ${typeof context.existingContent === 'string' ? context.existingContent.slice(0, 3000) : 'N/A'}

          Generate the content for the '${targetField}' field. Output ONLY the generated text, no markdown or labels.
        `,
        })
      );

      res.json({ text: response.text?.trim() || '' });
    } catch (err) {
      const { status, message } = getSafeErrorMessage(err);
      console.error('[API /smart-content]', message);
      res.status(status).json({ error: message });
    }
  });

  // 6. Generate Educational Video (Server-Side Proxy)
  app.post('/api/gemini/generate-video', async (req: Request, res: Response) => {
    const { prompt, imageBase64 } = req.body || {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Video prompt is required.' });
      return;
    }

    try {
      const ai = getAI();
      let operation = await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: prompt.slice(0, 2000),
        ...(typeof imageBase64 === 'string' && imageBase64.length > 0
          ? {
              image: {
                imageBytes: imageBase64,
                mimeType: 'image/png',
              },
            }
          : {}),
        config: {
          numberOfVideos: 1,
          aspectRatio: '16:9',
          resolution: '1080p',
        },
      });

      while (!operation.done) {
        await new Promise((resolve) => setTimeout(resolve, 10000));
        operation = await ai.operations.getVideosOperation({ operation });
      }

      const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
      if (!downloadLink) {
        res.status(502).json({ error: 'Video generation failed: No download link provided.' });
        return;
      }

      const parsed = new URL(downloadLink);
      if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('googleapis.com')) {
        res.status(502).json({ error: 'Invalid upstream video URI.' });
        return;
      }

      const videoRes = await fetch(downloadLink, {
        headers: { 'x-goog-api-key': getServerGeminiKey() },
      });
      if (!videoRes.ok) {
        res.status(videoRes.status).json({ error: 'Failed to download generated video.' });
        return;
      }

      const arrayBuf = await videoRes.arrayBuffer();
      res.setHeader('Content-Type', 'video/mp4');
      res.send(Buffer.from(arrayBuf));
    } catch (err) {
      const { status, message } = getSafeErrorMessage(err);
      console.error('[API /generate-video]', message);
      res.status(status).json({ error: message });
    }
  });

  // 7. 3D Spatial HUB ARI Guide with Function Calling
  const HUB_ZONE_META = {
    welcome_hall: {
      title: 'Центральний хол Magic Lash HUB',
      subtitle: 'Знайомство з простором та навігація з ARI',
      allowedRoles: ['guest', 'student', 'instructor', 'admin'],
    },
    magic_lash_zone: {
      title: 'Зона Magic Lash',
      subtitle: 'Техніки та матеріали для нарощування вій',
      allowedRoles: ['guest', 'student', 'instructor', 'admin'],
    },
    inlei_zone: {
      title: 'Зона InLei',
      subtitle: 'Ламінування вій та брів на італійській системі InLei',
      allowedRoles: ['guest', 'student', 'instructor', 'admin'],
    },
    instructor_lab: {
      title: 'Методична зона викладача',
      subtitle: 'Сценарії практики, розбір робіт та шаблони',
      allowedRoles: ['instructor', 'admin'],
    },
    admin_control: {
      title: 'Диспетчерська Magic Lash HUB',
      subtitle: 'Ліди, статуси учасників та операційний контроль',
      allowedRoles: ['admin'],
    },
  } as const;

  type HubZoneKey = keyof typeof HUB_ZONE_META;
  type HubRoleKey = 'guest' | 'student' | 'instructor' | 'admin';

  const HUB_ROLE_INSTRUCTIONS: Record<HubRoleKey, string> = {
    guest:
      'Користувач — гість (потенційний лід). Будь теплою та уважною, без тиску покажи цінність напрямків Magic Lash (нарощування вій) та InLei (ламінування вій і брів), м’яко підкажи, як отримати консультацію чи пробний урок.',
    student:
      'Користувач — зареєстрований студент. Підтримуй, пояснюй кроки практично та зрозуміло, допомагай розібратися з техніками Magic Lash і протоколами InLei.',
    instructor:
      'Користувач — викладач Magic Lash HUB (методичний рівень Маргарити Гуліної). Спілкуйся як уважний асистент: допомагай структурувати пояснення, розбирати типові помилки та підбирати акценти для занять.',
    admin:
      'Користувач — адміністратор Magic Lash HUB. Давай лаконічні, структуровані відповіді щодо навігації по зонах, лідів, учасників та операційних процесів.',
  };

  app.post('/api/gemini/hub3d-ari', async (req: Request, res: Response) => {
    const { prompt, role, activeZone, history } = req.body || {};

    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt text is required.' });
      return;
    }

    const safeRole: HubRoleKey =
      role === 'student' || role === 'instructor' || role === 'admin' ? role : 'guest';
    const safeZone: HubZoneKey =
      typeof activeZone === 'string' && activeZone in HUB_ZONE_META
        ? (activeZone as HubZoneKey)
        : 'welcome_hall';

    const allowedZones = (Object.keys(HUB_ZONE_META) as HubZoneKey[]).filter((id) =>
      (HUB_ZONE_META[id].allowedRoles as readonly string[]).includes(safeRole)
    );

    const sanitizedHistory = Array.isArray(history)
      ? history
          .filter(
            (t: unknown): t is { sender: 'user' | 'ari'; text: string } =>
              Boolean(t) &&
              typeof t === 'object' &&
              typeof (t as { text?: unknown }).text === 'string' &&
              ((t as { sender?: unknown }).sender === 'user' ||
                (t as { sender?: unknown }).sender === 'ari')
          )
          .slice(-6)
          .map((turn) => ({
            role: turn.sender === 'user' ? ('user' as const) : ('model' as const),
            parts: [{ text: turn.text.slice(0, 4000) }],
          }))
      : [];

    const zoneInfo = HUB_ZONE_META[safeZone];
    const systemInstruction = [
      'Ти — ARI, добра, уважна та тепла чорна кішка — ШІ-провідник простору Magic Lash HUB.',
      'Говори українською мовою, природно, доброзичливо й по суті (до 2–3 коротких речень).',
      'Завжди використовуй назву Magic Lash HUB для простору та занять. Розрізняй Magic Lash (нарощування вій) та InLei (ламінування вій і брів).',
      `Поточна роль користувача: ${safeRole}. ${HUB_ROLE_INSTRUCTIONS[safeRole]}`,
      `Поточна 3D-зона користувача: "${zoneInfo.title}" (${zoneInfo.subtitle}).`,
      'Якщо користувач просить перейти, показати чи відкрити іншу доступну зону — виклич функцію navigateToZone.',
    ].join('\n');

    const navigateToZoneDeclaration: FunctionDeclaration = {
      name: 'navigateToZone',
      description: 'Переміщує камеру та кішку ARI до вказаної зони Magic Lash HUB.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          zoneId: {
            type: Type.STRING,
            enum: allowedZones,
            description: 'Ідентифікатор цільової зони.',
          },
        },
        required: ['zoneId'],
      },
    };

    try {
      const ai = getAI();
      const response = await withModelFallback('gemini-4-hydrogen', (model) =>
        ai.models.generateContent({
          model,
          contents: [
            ...sanitizedHistory,
            { role: 'user', parts: [{ text: prompt.trim().slice(0, 4000) }] },
          ],
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: [navigateToZoneDeclaration] }],
          },
        })
      );

      let targetZone: HubZoneKey | undefined;
      for (const call of response.functionCalls ?? []) {
        if (call.name === 'navigateToZone') {
          const requestedZone = call.args?.zoneId;
          if (typeof requestedZone === 'string' && (allowedZones as string[]).includes(requestedZone)) {
            targetZone = requestedZone as HubZoneKey;
          }
        }
      }

      const rawText = (response.text || '').trim();
      const replyText =
        rawText ||
        (targetZone
          ? `Ходімо до зони «${HUB_ZONE_META[targetZone].title}» — я вже покажу дорогу!`
          : 'Я поруч і уважно слухаю тебе у Magic Lash HUB.');

      res.json({
        replyText,
        targetZone,
        mood: targetZone ? 'guiding' : 'happy',
      });
    } catch (err) {
      const { status, message } = getSafeErrorMessage(err);
      console.error('[API /hub3d-ari]', message);
      res.status(status).json({ error: message });
    }
  });

  // 8. Suggest Tags for Knowledge Base Entries
  app.post('/api/gemini/suggest-tags', async (req: Request, res: Response) => {
    const { content } = req.body || {};
    if (typeof content !== 'string' || !content.trim()) {
      res.status(400).json({ error: 'Content is required.' });
      return;
    }
    try {
      await staffOnly(req);
      const ai = getAI();
      const response = await withModelFallback(GROUND_MODEL, (model) =>
        ai.models.generateContent({
          model,
          contents: `Analyze this text about lash & brow artistry and suggest 3-5 relevant short tags in Ukrainian. Output ONLY comma-separated tags without numbering.\n\n${content.slice(0, 4000)}`,
        })
      );
      const tags = (response.text || '')
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean)
        .slice(0, 5);
      res.json({ tags });
    } catch (err) {
      handleKbError(res, err, '/gemini/suggest-tags');
    }
  });

  // 9. Grounded Knowledge Base API (/api/kb/*)
  app.post('/api/kb/ask', async (req: Request, res: Response) => {
    try {
      const settings = await kbStore.getSettings();
      const caller = await kbCaller(req, 'ask', settings);
      const result = await askGrounded(getKbDeps(settings), { uid: caller.uid, role: caller.role }, req.body || {});
      res.json(result);
    } catch (err) {
      handleKbError(res, err, '/kb/ask');
    }
  });

  app.post('/api/kb/retrieve', async (req: Request, res: Response) => {
    try {
      const settings = await kbStore.getSettings();
      const caller = await kbCaller(req, 'retrieve', settings);
      const result = await retrieveForVoice(getKbDeps(settings), { uid: caller.uid, role: caller.role }, req.body?.query);
      res.json(result);
    } catch (err) {
      handleKbError(res, err, '/kb/retrieve');
    }
  });

  app.post('/api/kb/gap-create', async (req: Request, res: Response) => {
    try {
      const settings = await kbStore.getSettings();
      if (!settings.features.gapEscalation) {
        throw new PolicyError('permission-denied', 'Передачу питань у чергу вимкнено адміністратором.');
      }
      const caller = await kbCaller(req, 'ask', settings);
      const kind = req.body?.kind === 'suggestion' ? 'suggestion' : 'question';
      const gapId = await createOrBumpGap(getKbDeps(settings), { uid: caller.uid, role: caller.role }, {
        question: String(req.body?.question ?? ''),
        context: req.body?.context,
        lang: req.body?.lang,
        kind,
      });
      res.json({ gapId });
    } catch (err) {
      handleKbError(res, err, '/kb/gap-create');
    }
  });

  app.get('/api/kb/gaps', async (req: Request, res: Response) => {
    try {
      await staffOnly(req);
      const rawStatus = String(req.query.status || 'open');
      const status =
        rawStatus === 'answered' || rawStatus === 'dismissed' || rawStatus === 'open'
          ? rawStatus
          : 'open';
      const gaps = await kbStore.listGaps(status, 100);
      res.json({ gaps });
    } catch (err) {
      handleKbError(res, err, '/kb/gaps');
    }
  });

  app.get('/api/kb/my-gaps', async (req: Request, res: Response) => {
    try {
      const resolved = await resolveCallerFromRequest(req);
      if (!resolved.uid) {
        res.json({ gaps: [] });
        return;
      }
      const gaps = await kbStore.listMyGaps(resolved.uid, 50);
      res.json({ gaps });
    } catch (err) {
      handleKbError(res, err, '/kb/my-gaps');
    }
  });

  app.get('/api/kb/stats', async (req: Request, res: Response) => {
    try {
      await staffOnly(req);
      const days = Math.min(30, Math.max(1, Number(req.query.days) || 7));
      const stats = await kbStore.listStats(days);
      res.json({ stats });
    } catch (err) {
      handleKbError(res, err, '/kb/stats');
    }
  });

  app.post('/api/kb/gap-answer', async (req: Request, res: Response) => {
    try {
      const staff = await staffOnly(req);
      const settings = await kbStore.getSettings();
      const { gapId, answer, category, visibility } = req.body || {};
      const out = await answerGap(
        getKbDeps(settings),
        { uid: staff.uid, role: staff.role },
        String(gapId ?? ''),
        answer,
        { category, visibility }
      );
      const saved = await kbStore.getEntry(out.entryId);
      if (saved) {
        await firestoreSaveKnowledgeEntry(out.entryId, saved, staff.idToken).catch(() => false);
      }
      res.json(out);
    } catch (err) {
      handleKbError(res, err, '/kb/gap-answer');
    }
  });

  app.post('/api/kb/gap-dismiss', async (req: Request, res: Response) => {
    try {
      const staff = await staffOnly(req);
      const settings = await kbStore.getSettings();
      await dismissGap(getKbDeps(settings), { uid: staff.uid, role: staff.role }, String(req.body?.gapId ?? ''));
      res.json({ ok: true });
    } catch (err) {
      handleKbError(res, err, '/kb/gap-dismiss');
    }
  });

  app.post('/api/kb/remember', async (req: Request, res: Response) => {
    try {
      const staff = await staffOnly(req);
      const settings = await kbStore.getSettings();
      const out = await rememberFact(getKbDeps(settings), { uid: staff.uid, role: staff.role }, req.body || {});
      if (out.status === 'approved') {
        const saved = await kbStore.getEntry(out.entryId);
        if (saved) {
          await firestoreSaveKnowledgeEntry(out.entryId, saved, staff.idToken).catch(() => false);
        }
      }
      res.json(out);
    } catch (err) {
      handleKbError(res, err, '/kb/remember');
    }
  });

  app.post('/api/kb/sync', async (req: Request, res: Response) => {
    try {
      const staff = await staffOnly(req);
      const settings = await kbStore.getSettings();
      const id = String(req.body?.entryId ?? '');
      if (!/^[\w-]{1,100}$/.test(id)) {
        throw new PolicyError('invalid-argument', 'Некоректний id');
      }
      const fsEntry = await firestoreGetKnowledgeEntry(id, staff.idToken);
      if (fsEntry) {
        await kbStore.saveEntry(id, fsEntry);
        const out = await syncEntry(getKbDeps(settings), id);
        res.json(out);
        return;
      }
      // Check if deleted from Firestore: if it existed locally, remove from index
      const localEntry = await kbStore.getEntry(id);
      if (localEntry) {
        await kbStore.deleteEntry(id);
        res.json({ chunks: 0 });
        return;
      }
      res.json({ chunks: 0 });
    } catch (err) {
      handleKbError(res, err, '/kb/sync');
    }
  });

  app.post('/api/kb/reindex', async (req: Request, res: Response) => {
    try {
      const admin = await adminOnly(req);
      const settings = await kbStore.getSettings();
      const fsEntries = await firestoreListKnowledgeEntries(admin.idToken, 300);
      for (const item of fsEntries) {
        await kbStore.saveEntry(item.id, item.entry);
      }
      const out = await reindexAll(getKbDeps(settings));
      res.json(out);
    } catch (err) {
      handleKbError(res, err, '/kb/reindex');
    }
  });

  app.post('/api/kb/extract', async (req: Request, res: Response) => {
    try {
      const settings = await kbStore.getSettings();
      const staff = await staffOnly(req, 'extract', settings);
      const kind = String(req.body?.kind ?? '');
      if (
        (kind === 'url' && !settings.features.importSources.url) ||
        (kind === 'youtube' && !settings.features.importSources.youtube) ||
        (kind === 'chat' && !settings.features.importSources.chat)
      ) {
        throw new PolicyError('permission-denied', `Джерело імпорту «${kind}» вимкнено адміністратором.`);
      }
      const d: ExtractDeps = {
        ai: makeKbGenAI(),
        model: GROUND_MODEL,
        blobs: {
          async read() {
            throw new PolicyError(
              'invalid-argument',
              'Для завантажених файлів використовуйте пряме надсилання файлу.'
            );
          },
        },
      };
      const out = await extractMaterial(d, { uid: staff.uid, role: staff.role }, req.body || {});
      res.json(out);
    } catch (err) {
      handleKbError(res, err, '/kb/extract');
    }
  });

  app.post(
    '/api/kb/extract-file',
    express.raw({ type: '*/*', limit: '205mb' }),
    async (req: Request, res: Response) => {
      try {
        const settings = await kbStore.getSettings();
        const staff = await staffOnly(req, 'extract', settings);
        const mimeType = String(req.headers['x-file-mime'] || req.headers['content-type'] || '').toLowerCase();
        if (
          (mimeType === 'application/pdf' && !settings.features.importSources.pdf) ||
          (mimeType.startsWith('image/') && !settings.features.importSources.image) ||
          ((mimeType.startsWith('audio/') || mimeType.startsWith('video/')) && !settings.features.importSources.media)
        ) {
          throw new PolicyError('permission-denied', 'Цей тип файлу вимкнено в налаштуваннях імпорту ARI.');
        }
        const rawNameHeader = req.headers['x-file-name'];
        const fileName =
          typeof rawNameHeader === 'string'
            ? decodeURIComponent(rawNameHeader)
            : undefined;
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
        const maxBytes = settings.features.maxImportMb * 1024 * 1024;
        if (buf.length > maxBytes) {
          throw new PolicyError(
            'invalid-argument',
            `Файл перевищує ліміт ${settings.features.maxImportMb} МБ (налаштування ARI).`
          );
        }
        const d: ExtractDeps = {
          ai: makeKbGenAI(),
          model: GROUND_MODEL,
          blobs: {
            async read() {
              return { data: buf, contentType: mimeType };
            },
          },
        };
        const out = await extractFromBuffer(
          d,
          { uid: staff.uid, role: staff.role },
          buf,
          mimeType,
          fileName
        );
        res.json(out);
      } catch (err) {
        handleKbError(res, err, '/kb/extract-file');
      }
    }
  );

  // 9b. Admin-only ARI Settings, History, Rollback, Moderation, Question Log & Sandbox
  app.get('/api/kb/settings', async (req: Request, res: Response) => {
    try {
      const admin = await adminOnly(req);
      const [fsRaw, localSettings, history, pending] = await Promise.all([
        firestoreGetAiSettings(admin.idToken).catch(() => null),
        kbStore.getSettings(),
        kbStore.listSettingsHistory(30),
        kbStore.listEntriesByStatus('pending', 100),
      ]);
      const settings = fsRaw ? sanitizeAriSettings(fsRaw) : localSettings;
      if (fsRaw && JSON.stringify(settings) !== JSON.stringify(localSettings)) {
        await kbStore.updateSettings(settings, { uid: admin.uid, email: admin.email }).catch(() => null);
      }
      res.json({ settings, history, pendingModerationCount: pending.length });
    } catch (err) {
      handleKbError(res, err, '/kb/settings GET');
    }
  });

  app.put('/api/kb/settings', async (req: Request, res: Response) => {
    try {
      const admin = await adminOnly(req);
      const out = await kbStore.updateSettings(req.body, { uid: admin.uid, email: admin.email });
      await firestoreSaveAiSettings(out.settings, {
        uid: admin.uid,
        email: admin.email,
        idToken: admin.idToken,
      }).catch(() => false);
      res.json(out);
    } catch (err) {
      handleKbError(res, err, '/kb/settings PUT');
    }
  });

  app.post('/api/kb/settings/rollback', async (req: Request, res: Response) => {
    try {
      const admin = await adminOnly(req);
      const historyId = String(req.body?.historyId ?? '');
      if (!historyId) {
        throw new PolicyError('invalid-argument', 'Вкажіть версію для відкату');
      }
      const out = await kbStore.rollbackSettings(historyId, { uid: admin.uid, email: admin.email });
      await firestoreSaveAiSettings(out.settings, {
        uid: admin.uid,
        email: admin.email,
        idToken: admin.idToken,
      }).catch(() => false);
      res.json(out);
    } catch (err) {
      handleKbError(res, err, '/kb/settings/rollback');
    }
  });

  app.get('/api/kb/question-log', async (req: Request, res: Response) => {
    try {
      await adminOnly(req);
      const logs = await kbStore.listQuestionLog(120);
      res.json({ logs });
    } catch (err) {
      handleKbError(res, err, '/kb/question-log');
    }
  });

  app.get('/api/kb/moderation', async (req: Request, res: Response) => {
    try {
      await adminOnly(req);
      const rows = await kbStore.listEntriesByStatus('pending', 100);
      const items = rows.map(({ id, entry }) => ({
        id,
        title: entry.title,
        content: entry.content,
        category: entry.category || 'faq',
        visibility: entry.visibility,
        authorUid: entry.authorUid,
        origin: entry.origin,
        createdAt: entry.metadata?.uploadDate ? String(entry.metadata.uploadDate) : undefined,
      }));
      res.json({ items });
    } catch (err) {
      handleKbError(res, err, '/kb/moderation');
    }
  });

  app.post('/api/kb/moderation-review', async (req: Request, res: Response) => {
    try {
      const admin = await adminOnly(req);
      const settings = await kbStore.getSettings();
      const entryId = String(req.body?.entryId ?? '');
      const decision = req.body?.decision === 'reject' ? 'reject' : 'approve';
      const out = await reviewModeration(getKbDeps(settings), { uid: admin.uid, role: admin.role }, entryId, decision);
      if (out.status === 'approved') {
        const saved = await kbStore.getEntry(entryId);
        if (saved) {
          await firestoreSaveKnowledgeEntry(entryId, saved, admin.idToken).catch(() => false);
        }
      }
      res.json(out);
    } catch (err) {
      handleKbError(res, err, '/kb/moderation-review');
    }
  });

  app.post('/api/kb/sandbox', async (req: Request, res: Response) => {
    try {
      const admin = await adminOnly(req);
      const settings = await kbStore.getSettings();
      const out = await runSandbox(getKbDeps(settings), { uid: admin.uid, role: admin.role }, req.body || {});
      res.json(out);
    } catch (err) {
      handleKbError(res, err, '/kb/sandbox');
    }
  });

  // Frontend middleware (Vite in dev, static dist in prod)
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // 10. WebSocket Bridge for Gemini Live Voice API (/api/gemini/live)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request: IncomingMessage, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath === '/api/gemini/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  const liveKbTools: FunctionDeclaration[] = [
    {
      name: 'search_knowledge',
      description: 'Search the Academy knowledge base. Returns passages and coverage (full|partial|none).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'The student question, self-contained' },
        },
        required: ['query'],
      },
    },
    {
      name: 'ask_teacher',
      description: 'Pass a question the knowledge base cannot answer to the teacher/administrator.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING, description: 'The question to pass on' },
        },
        required: ['question'],
      },
    },
  ];

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: any = null;
    let isClosing = false;
    let wsCaller: Caller = { uid: null, role: 'guest' };
    let courseContext = '';
    let sessionLang = 'uk';

    const closeAll = () => {
      if (isClosing) return;
      isClosing = true;
      try {
        liveSession?.close?.();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close();
      }
    };

    clientWs.on('message', async (raw) => {
      let parsed: any;
      try {
        parsed = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (parsed?.type === 'start' && !liveSession) {
        try {
          const settings = await kbStore.getSettings();
          if (settings.limits.aiPaused) {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'error', message: 'Роботу ШІ тимчасово призупинено адміністратором.' }));
            }
            closeAll();
            return;
          }
          const ai = getBetaAI();
          const allowedLiveVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
          const rawVoice =
            typeof parsed.voiceName === 'string' && parsed.voiceName
              ? parsed.voiceName
              : settings.voice.voiceName;
          const voiceName = allowedLiveVoices.includes(rawVoice) ? rawVoice : 'Kore';
          const systemInstruction =
            typeof parsed.systemInstruction === 'string' ? parsed.systemInstruction.slice(0, 12000) : '';
          const enableKbTools = Boolean(parsed.enableKbTools) && settings.features.voiceTools;
          courseContext = typeof parsed.courseContext === 'string' ? parsed.courseContext.slice(0, 400) : '';
          sessionLang = typeof parsed.lang === 'string' ? parsed.lang : settings.voice.defaultLang;

          if (typeof parsed.idToken === 'string' && parsed.idToken.trim()) {
            const resolved = await resolveCallerFromToken(parsed.idToken);
            wsCaller = { uid: resolved.uid, role: resolved.role };
          }

          liveSession = await ai.live.connect({
            model: 'gemini-3.8-live',
            config: {
              responseModalities: [Modality.AUDIO],
              systemInstruction,
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
              outputAudioTranscription: {},
              inputAudioTranscription: {},
              ...(enableKbTools ? { tools: [{ functionDeclarations: liveKbTools }] } : {}),
            },
            callbacks: {
              onmessage: async (message: LiveServerMessage) => {
                if (clientWs.readyState !== WebSocket.OPEN) return;

                const calls = message.toolCall?.functionCalls;
                if (calls && calls.length > 0 && liveSession) {
                  const liveSettings = await kbStore.getSettings();
                  const functionResponses = await Promise.all(
                    calls.map(async (fc: any) => {
                      try {
                        if (fc.name === 'search_knowledge') {
                          const output = await retrieveForVoice(
                            getKbDeps(liveSettings),
                            wsCaller,
                            String(fc.args?.query ?? '')
                          );
                          return { id: fc.id, name: fc.name, response: { output } };
                        }
                        if (fc.name === 'ask_teacher') {
                          if (!liveSettings.features.gapEscalation) {
                            return {
                              id: fc.id,
                              name: fc.name,
                              response: { output: { ok: false, note: 'Escalation is disabled.' } },
                            };
                          }
                          await createOrBumpGap(getKbDeps(liveSettings), wsCaller, {
                            question: String(fc.args?.question ?? ''),
                            context: courseContext,
                            lang: sessionLang,
                          });
                          return {
                            id: fc.id,
                            name: fc.name,
                            response: {
                              output: {
                                ok: true,
                                note: 'Question passed to the teacher. Tell the student the answer will appear in the chat when the teacher replies.',
                              },
                            },
                          };
                        }
                        return { id: fc.id, name: fc.name, response: { error: 'unknown tool' } };
                      } catch (e: any) {
                        return {
                          id: fc.id,
                          name: fc.name,
                          response: { error: String(e?.message || 'tool failed') },
                        };
                      }
                    })
                  );
                  try {
                    liveSession.sendToolResponse({ functionResponses });
                  } catch (err) {
                    console.error('[WS /api/gemini/live sendToolResponse]', err);
                  }
                }

                if (message.serverContent?.inputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'input_transcript',
                      text: message.serverContent.inputTranscription.text,
                    })
                  );
                }

                if (message.serverContent?.outputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'transcript',
                      text: message.serverContent.outputTranscription.text,
                    })
                  );
                }

                for (const part of message.serverContent?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    clientWs.send(JSON.stringify({ type: 'audio', data: part.inlineData.data }));
                  }
                }

                if (message.serverContent?.interrupted) {
                  clientWs.send(JSON.stringify({ type: 'interrupted' }));
                }
              },
              onerror: (err: unknown) => {
                const { message } = getSafeErrorMessage(err);
                console.error('[WS /api/gemini/live onerror]', err);
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(JSON.stringify({ type: 'error', message: message || 'Live session error.' }));
                }
                closeAll();
              },
              onclose: (ev: any) => {
                console.log('[WS /api/gemini/live onclose]', ev?.code, ev?.reason);
                if (!isClosing && ev?.code && ev.code !== 1000 && clientWs.readyState === WebSocket.OPEN) {
                  const reasonText = typeof ev.reason === 'string' && ev.reason.trim()
                    ? ev.reason.trim()
                    : `Live session closed (${ev.code})`;
                  clientWs.send(JSON.stringify({ type: 'error', message: reasonText }));
                }
                closeAll();
              },
            },
          });

          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'ready' }));
          }
        } catch (err) {
          const { message } = getSafeErrorMessage(err);
          console.error('[WS /api/gemini/live connect]', message);
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'error', message }));
          }
          closeAll();
        }
        return;
      }

      if (parsed?.type === 'audio' && typeof parsed.data === 'string' && liveSession) {
        try {
          liveSession.sendRealtimeInput({
            audio: { data: parsed.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch (err) {
          console.error('[WS /api/gemini/live audio]', err);
        }
      }

      if (parsed?.type === 'text' && typeof parsed.text === 'string' && parsed.text.trim() && liveSession) {
        try {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: parsed.text.trim().slice(0, 4000) }] }],
            turnComplete: true,
          });
        } catch (err) {
          console.error('[WS /api/gemini/live text]', err);
        }
      }
    });

    clientWs.on('close', closeAll);
    clientWs.on('error', closeAll);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Magic Lash HUB server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

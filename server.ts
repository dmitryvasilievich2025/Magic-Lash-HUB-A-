import express, { type Request, type Response } from 'express';
import http, { type IncomingMessage } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, Type, type FunctionDeclaration, type LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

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

function getAI(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getServerGeminiKey(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getSafeErrorMessage(err: unknown): { status: number; message: string } {
  let raw = err instanceof Error ? err.message : String(err || 'Server error');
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
      const { status } = getSafeErrorMessage(err);
      if ((status === 429 || status === 503) && attempt < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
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
      const ai = getAI();
      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        history: sanitizedHistory,
        config: {
          ...(typeof systemInstruction === 'string' && systemInstruction.trim()
            ? { systemInstruction: systemInstruction.slice(0, 24000) }
            : {}),
        },
      });

      const stream = await chat.sendMessageStream({ message: message.trim() });
      for await (const chunk of stream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
        }
      }
      res.write('data: [DONE]\n\n');
      res.end();
    } catch (err) {
      const { message: errMsg } = getSafeErrorMessage(err);
      console.error('[API /chat/stream]', errMsg);
      res.write(`data: ${JSON.stringify({ error: errMsg })}\n\n`);
      res.end();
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

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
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
      });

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
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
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
      });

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
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `
          Act as a professional educational copywriter for the Beauty Industry (Lash & Brow).
          Write a compelling, structured course description (summary).

          Course Title: ${title.slice(0, 300)}

          Curriculum Structure:
          ${structure.slice(0, 12000)}

          Generate ONLY the description text.
        `,
      });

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
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `
          ${systemPrompt}

          CONTEXT:
          Course: ${context.courseTitle.slice(0, 300)}
          Lesson: ${context.lessonTitle.slice(0, 300)}
          Step: ${typeof context.stepTitle === 'string' ? context.stepTitle.slice(0, 300) : 'Intro'}
          Additional Info: ${typeof context.existingContent === 'string' ? context.existingContent.slice(0, 3000) : 'N/A'}

          Generate the content for the '${targetField}' field. Output ONLY the generated text, no markdown or labels.
        `,
      });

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
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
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

  // Frontend middleware (Vite in dev, static dist in prod)
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  // 7. WebSocket Bridge for Gemini Live Voice API (/api/gemini/live)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request: IncomingMessage, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath === '/api/gemini/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (IS_PROD) {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: any = null;
    let isClosing = false;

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
          const ai = getAI();
          const voiceName = typeof parsed.voiceName === 'string' ? parsed.voiceName : 'Kore';
          const systemInstruction =
            typeof parsed.systemInstruction === 'string' ? parsed.systemInstruction.slice(0, 12000) : '';

          liveSession = await ai.live.connect({
            model: 'gemini-3.8-live',
            config: {
              responseModalities: [Modality.AUDIO],
              systemInstruction,
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
              outputAudioTranscription: {},
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (clientWs.readyState !== WebSocket.OPEN) return;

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
                console.error('[WS /api/gemini/live]', err);
                if (clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(JSON.stringify({ type: 'error', message: 'Live session error.' }));
                }
                closeAll();
              },
              onclose: () => {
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

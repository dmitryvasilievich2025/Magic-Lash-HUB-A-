import { AuditResult, Course, Section } from '../types';

export interface ChatHistoryMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
}

export interface StreamGeminiChatParams {
  message: string;
  history?: ChatHistoryMessage[];
  systemInstruction?: string;
  onChunk: (chunkText: string) => void;
  signal?: AbortSignal;
}

async function parseErrorResponse(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return `${fallback} (HTTP ${res.status})`;
}

// Функції для роботи з аудіо (Base64 <-> Uint8Array)
export function decodeBase64(base64: string) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export function encodeBase64(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

/**
 * Стрімінг чату через серверний проксі (/api/gemini/chat/stream)
 */
export const streamGeminiChat = async ({
  message,
  history = [],
  systemInstruction,
  onChunk,
  signal,
}: StreamGeminiChatParams): Promise<string> => {
  const res = await fetch('/api/gemini/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history, systemInstruction }),
    signal,
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res, 'Не вдалося підключитися до AI-чату'));
  }

  if (!res.body) {
    throw new Error('Сервер не повернув потік відповіді.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  const processEventBlock = (block: string): boolean => {
    const lines = block.split('\n');
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      if (payload === '[DONE]') return true;

      let parsed: { text?: string; error?: string };
      try {
        parsed = JSON.parse(payload);
      } catch {
        continue;
      }

      if (parsed.error) {
        throw new Error(parsed.error);
      }
      if (parsed.text) {
        fullText += parsed.text;
        onChunk(parsed.text);
      }
    }
    return false;
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      if (processEventBlock(part)) {
        return fullText;
      }
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    processEventBlock(buffer);
  }

  return fullText;
};

/**
 * Аналіз одного або декількох зображень у режимі JSON через серверний проксі
 */
export const analyzeLashWork = async (images: string[], prompt: string): Promise<AuditResult> => {
  const res = await fetch('/api/gemini/analyze-lash-work', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ images, prompt }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res, 'Помилка аналізу роботи'));
  }

  return await res.json();
};

/**
 * Генерація структури курсу з тексту через серверний проксі
 */
export const generateCourseStructure = async (rawText: string): Promise<Section[]> => {
  const res = await fetch('/api/gemini/course-structure', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawText }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res, 'Не вдалося згенерувати структуру курсу'));
  }

  const data = await res.json();
  return Array.isArray(data?.sections) ? data.sections : [];
};

/**
 * Генерація маркетингового опису курсу на основі програми через серверний проксі
 */
export const generateCourseSummary = async (course: Course): Promise<string> => {
  const res = await fetch('/api/gemini/course-summary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: course.title,
      sections: course.sections || [],
    }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res, 'Не вдалося згенерувати опис курсу'));
  }

  const data = await res.json();
  return typeof data?.summary === 'string' ? data.summary : '';
};

/**
 * Генерація розумного контенту для полів курсу (Smart Autofill) через серверний проксі
 */
export const generateSmartContent = async (
  context: {
    courseTitle: string;
    lessonTitle: string;
    stepTitle?: string;
    existingContent?: string;
  },
  targetField: 'aiPrompt' | 'videoPrompt' | 'interactionPrompt'
): Promise<string> => {
  const res = await fetch('/api/gemini/smart-content', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context, targetField }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res, 'Помилка генерації контенту'));
  }

  const data = await res.json();
  return typeof data?.text === 'string' ? data.text : '';
};

/**
 * Генерація відео через серверний проксі
 */
export const generateEducationalVideo = async (prompt: string, imageBase64?: string): Promise<Blob> => {
  const res = await fetch('/api/gemini/generate-video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, imageBase64 }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res, 'Помилка генерації відео'));
  }

  return await res.blob();
};

/**
 * Пропозиція тегів для статті бази знань через серверний проксі
 */
export const suggestTags = async (content: string): Promise<string[]> => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const { auth } = await import('./firebase');
    const token = await auth.currentUser?.getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // ignore
  }
  const res = await fetch('/api/gemini/suggest-tags', {
    method: 'POST',
    headers,
    body: JSON.stringify({ content }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorResponse(res, 'Не вдалося згенерувати теги'));
  }
  const data = await res.json();
  return Array.isArray(data?.tags) ? data.tags : [];
};

/**
 * Озвучення тексту через серверний проксі (/api/gemini/tts -> WAV base64)
 */
export const synthesizeSpeech = async (
  text: string,
  options: { voiceName?: string; style?: string; signal?: AbortSignal } = {}
): Promise<string> => {
  const res = await fetch('/api/gemini/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      voiceName: options.voiceName,
      style: options.style,
    }),
    signal: options.signal,
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res, 'Не вдалося озвучити текст'));
  }

  const data = await res.json();
  if (!data?.audioBase64) {
    throw new Error('Сервер не повернув аудіо.');
  }
  return `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
};

/**
 * Розпізнавання голосу через серверний проксі (/api/gemini/transcribe)
 */
export const transcribeAudio = async (audioBase64: string, mimeType: string, lang?: string): Promise<string> => {
  const res = await fetch('/api/gemini/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType, lang }),
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res, 'Не вдалося розпізнати голос'));
  }

  const data = await res.json();
  return typeof data?.text === 'string' ? data.text.trim() : '';
};



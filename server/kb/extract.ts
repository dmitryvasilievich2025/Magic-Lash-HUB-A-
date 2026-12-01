import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { PolicyError, extractText } from './policy.ts';
import type { Caller } from './service.ts';
import { cleanChatExport, htmlToText, redactPII } from './text.ts';
import { CATEGORIES, type GenAI } from './types.ts';

export interface BlobSource {
  read(path: string): Promise<{ data: Buffer; contentType?: string }>;
}

export interface ExtractDeps {
  ai: GenAI;
  model: string;
  blobs: BlobSource;
  fetchImpl?: typeof fetch;
  lookup?: (host: string) => Promise<{ address: string }[]>;
}

export interface ExtractInput {
  kind: 'url' | 'youtube' | 'text' | 'chat' | 'file';
  url?: string;
  text?: string;
  storagePath?: string;
  mimeType?: string;
  lang?: string;
}

export interface ExtractResult {
  text: string;
  title?: string;
  category?: string;
  tags?: string[];
  sourceUrl?: string;
  note?: string;
}

const MAX_TEXT = 60000;
const INLINE_LIMIT = 15 * 1024 * 1024;
const MAX_FILE = 200 * 1024 * 1024;

export const isPrivateIp = (ip: string): boolean => {
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a, b] = v4.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (isIP(ip) === 6) {
    const l = ip.toLowerCase();
    return (
      l === '::' ||
      l === '::1' ||
      l.startsWith('fc') ||
      l.startsWith('fd') ||
      /^fe[89ab]/.test(l)
    );
  }
  return true;
};

export const assertPublicUrl = async (
  raw: string,
  lookup: NonNullable<ExtractDeps['lookup']>
): Promise<URL> => {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new PolicyError('invalid-argument', 'Некоректне посилання');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    throw new PolicyError('invalid-argument', 'Дозволені лише http/https');
  }
  if (u.username || u.password) {
    throw new PolicyError('invalid-argument', 'Посилання з логіном заборонені');
  }
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new PolicyError('invalid-argument', 'Адреса недоступна');
  }
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host).catch(() => []);
  if (addrs.length === 0 || addrs.some((a) => isPrivateIp(a.address))) {
    throw new PolicyError('invalid-argument', 'Адреса недоступна');
  }
  return u;
};

const readLimited = async (res: Response, limit: number): Promise<Buffer> => {
  const reader = res.body?.getReader();
  if (!reader) return Buffer.from(await res.arrayBuffer());
  const chunks: Buffer[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new PolicyError('invalid-argument', 'Сторінка завелика');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
};

const gen = async (d: ExtractDeps, parts: any[], maxOutputTokens = 8192): Promise<string> => {
  const r = await d.ai.models.generateContent({
    model: d.model,
    contents: [{ role: 'user', parts }],
    config: { maxOutputTokens },
  });
  return extractText(r).trim();
};

const FILE_PROMPTS: Record<string, string> = {
  pdf: 'Витягни ВЕСЬ текст документа, зберігаючи заголовки, списки та таблиці (таблиці — рядками "колонка: значення"). Нічого не скорочуй і не додавай від себе. Мова — як в оригіналі.',
  image:
    'Перепиши весь текст на зображенні дослівно (якщо є). Потім точно опиши, що видно за темою процедур для вій і брів: інструменти, матеріали, етапи, відступи, кут, видимі дефекти. Лише те, що реально видно, без припущень.',
  audio:
    'Зроби повну транскрипцію мовлення з розбиттям на абзаци. Збережи терміни, числа, часи витримки, склади. Нічого не додавай від себе. Невиразні місця познач [нерозбірливо].',
  video:
    'Зроби повну транскрипцію мовлення та опиши ключові дії на відео по кроках із таймкодами (хто що робить, інструменти, матеріали, час витримки). Лише те, що є у відео, без припущень. Невиразні місця познач [нерозбірливо].',
};

const kindOfMime = (m: string): 'pdf' | 'image' | 'audio' | 'video' | null =>
  m === 'application/pdf'
    ? 'pdf'
    : m.startsWith('image/')
      ? 'image'
      : m.startsWith('audio/')
        ? 'audio'
        : m.startsWith('video/')
          ? 'video'
          : null;

const suggestMeta = async (d: ExtractDeps, text: string) => {
  try {
    const raw = await gen(
      d,
      [
        {
          text: `Запропонуй для запису бази знань JSON {"title": коротка назва до 80 символів, "category": одне з ${CATEGORIES.join('|')}, "tags": до 5 тегів}. Лише JSON.\n\nТЕКСТ:\n${text.slice(0, 3000)}`,
        },
      ],
      300
    );
    const j = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '').trim());
    return {
      ...(typeof j.title === 'string' ? { title: j.title.slice(0, 120) } : {}),
      ...(CATEGORIES.includes(j.category) ? { category: j.category } : {}),
      ...(Array.isArray(j.tags) ? { tags: j.tags.map(String).slice(0, 5) } : {}),
    };
  } catch {
    return {};
  }
};

const fromBytes = async (d: ExtractDeps, data: Buffer, mime: string): Promise<string> => {
  const kind = kindOfMime(mime);
  if (!kind) {
    throw new PolicyError(
      'invalid-argument',
      'Цей тип файлу не підтримується (PDF, зображення, аудіо, відео).'
    );
  }
  if (data.length > MAX_FILE) {
    throw new PolicyError('invalid-argument', 'Файл завеликий (макс. 200 МБ).');
  }
  const part =
    data.length <= INLINE_LIMIT
      ? { inlineData: { data: data.toString('base64'), mimeType: mime } }
      : {
          fileData: await d.ai
            .uploadFile(data, mime)
            .then((f) => ({ fileUri: f.uri, mimeType: f.mimeType })),
        };
  const out = await gen(d, [part, { text: FILE_PROMPTS[kind] }]);
  if (!out) throw new Error('Не вдалося розпізнати вміст файлу');
  return out;
};

export const youtubeId = (raw: string): string | null => {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com') {
      id =
        u.pathname === '/watch'
          ? u.searchParams.get('v')
          : (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1] ?? null);
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
};

export const extractFromBuffer = async (
  d: ExtractDeps,
  caller: Caller,
  data: Buffer,
  mimeType: string,
  fileName?: string
): Promise<ExtractResult> => {
  if (!caller.uid || (caller.role !== 'admin' && caller.role !== 'specialist')) {
    throw new PolicyError('permission-denied', 'Імпорт матеріалів доступний лише викладачам і адміну.');
  }
  const mime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  const text = (await fromBytes(d, data, mime)).trim().slice(0, MAX_TEXT);
  if (text.length < 5) throw new PolicyError('invalid-argument', 'Не вдалося отримати текст');
  const meta = await suggestMeta(d, text);
  const fallbackTitle = fileName ? fileName.replace(/\.[^/.]+$/, '').slice(0, 120) : undefined;
  return {
    text,
    ...(fallbackTitle && !meta.title ? { title: fallbackTitle } : {}),
    ...meta,
    note: 'Розпізнано автоматично (текст, мовлення або зображення). Перевірте числа та терміни перед збереженням.',
  };
};

export const extractMaterial = async (
  d: ExtractDeps,
  caller: Caller,
  input: ExtractInput
): Promise<ExtractResult> => {
  if (!caller.uid || (caller.role !== 'admin' && caller.role !== 'specialist')) {
    throw new PolicyError('permission-denied', 'Імпорт матеріалів доступний лише викладачам і адміну.');
  }
  const fetchImpl = d.fetchImpl ?? fetch;
  const lookup = d.lookup ?? ((h: string) => dnsLookup(h, { all: true }));
  let text = '';
  let title: string | undefined;
  let sourceUrl: string | undefined;
  let note: string | undefined;

  switch (input?.kind) {
    case 'text': {
      text = String(input.text ?? '').trim();
      break;
    }
    case 'chat': {
      const cleaned = redactPII(cleanChatExport(String(input.text ?? '')));
      if (cleaned.length < 20) {
        throw new PolicyError('invalid-argument', 'Переписка порожня або не розпізнана');
      }
      text = await gen(d, [
        {
          text: `Нижче — переписка (персональні дані вже прибрано). Витягни з неї ЛИШЕ корисні професійні знання про нарощування/ламінування вій і брів, послуги, ціни, умови, правила, часті питання та відповіді. Подай як список "Питання: … Відповідь: …" або короткі тези. Не додавай нічого від себе, не вигадуй, не включай особисті дані. Якщо корисного немає — напиши "НЕМАЄ".\n\nПЕРЕПИСКА:\n${cleaned.slice(0, 50000)}`,
        },
      ]);
      if (/^\s*НЕМАЄ\s*$/i.test(text)) {
        throw new PolicyError('invalid-argument', 'У переписці не знайдено корисних професійних знань');
      }
      note = 'Переписку оброблено: персональні дані прибрано, збережено лише знання. Перевірте текст перед збереженням.';
      break;
    }
    case 'youtube': {
      const id = youtubeId(String(input.url ?? ''));
      if (!id) throw new PolicyError('invalid-argument', 'Некоректне посилання на YouTube');
      sourceUrl = `https://www.youtube.com/watch?v=${id}`;
      text = await gen(d, [{ fileData: { fileUri: sourceUrl } }, { text: FILE_PROMPTS.video }]);
      note = 'Розпізнано автоматично з відео YouTube. Працює лише з публічними відео; перевірте числа та терміни.';
      break;
    }
    case 'url': {
      let u = await assertPublicUrl(String(input.url ?? ''), lookup);
      let res: Response | null = null;
      for (let hop = 0; hop < 4; hop++) {
        res = await fetchImpl(u.toString(), {
          redirect: 'manual',
          headers: {
            'user-agent': 'MagicLashHubBot/1.0',
            accept: 'text/html,text/plain,application/pdf',
          },
          signal: AbortSignal.timeout(15000),
        });
        if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
          u = await assertPublicUrl(new URL(res.headers.get('location')!, u).toString(), lookup);
          continue;
        }
        break;
      }
      if (!res || !res.ok) {
        throw new PolicyError('invalid-argument', `Сторінка недоступна (${res?.status ?? 'помилка'})`);
      }
      sourceUrl = u.toString();
      const ctype = (res.headers.get('content-type') ?? '').toLowerCase();
      const body = await readLimited(res, ctype.includes('pdf') ? INLINE_LIMIT : 2 * 1024 * 1024);
      if (ctype.includes('pdf')) {
        text = await fromBytes(d, body, 'application/pdf');
      } else if (ctype.includes('html') || ctype.includes('xml')) {
        const h = htmlToText(body.toString('utf8'));
        text = h.text;
        title = h.title || undefined;
      } else if (ctype.includes('text/plain')) {
        text = body.toString('utf8');
      } else {
        throw new PolicyError('invalid-argument', 'Тип вмісту посилання не підтримується');
      }
      if (text.length < 80) {
        note = 'Зі сторінки отримано мало тексту: можливо, вона потребує входу або завантажується скриптом.';
      }
      break;
    }
    case 'file': {
      const storagePath = String(input.storagePath ?? '');
      if (!/^knowledge\/[\w\-./]+$/.test(storagePath) || storagePath.includes('..')) {
        throw new PolicyError('invalid-argument', 'Некоректний шлях файлу');
      }
      const { data, contentType } = await d.blobs.read(storagePath);
      const mime = (input.mimeType || contentType || '').toLowerCase().split(';')[0];
      text = await fromBytes(d, data, mime);
      note = 'Розпізнано автоматично (текст, мовлення або зображення). Перевірте числа та терміни перед збереженням.';
      break;
    }
    default:
      throw new PolicyError('invalid-argument', 'Невідомий тип матеріалу');
  }

  text = text.trim().slice(0, MAX_TEXT);
  if (text.length < 5) throw new PolicyError('invalid-argument', 'Не вдалося отримати текст');
  const meta = await suggestMeta(d, text);
  return {
    text,
    ...(title && !meta.title ? { title } : {}),
    ...meta,
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(note ? { note } : {}),
  };
};

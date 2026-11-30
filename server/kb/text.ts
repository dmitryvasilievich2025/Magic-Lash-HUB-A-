import { createHash } from 'node:crypto';

export const chunkText = (text: string, size = 1000, overlap = 150, maxChunks = 400): string[] => {
  const clean = text.replace(/\r/g, '').trim();
  if (!clean) return [];
  const pieces: string[] = [];
  for (const para of clean.split(/\n{2,}/)) {
    const p = para.trim();
    if (!p) continue;
    if (p.length <= size) {
      pieces.push(p);
      continue;
    }
    let buf = '';
    for (const s of p.split(/(?<=[.!?…])\s+/)) {
      if (s.length > size) {
        if (buf) {
          pieces.push(buf);
          buf = '';
        }
        for (let i = 0; i < s.length; i += size) pieces.push(s.slice(i, i + size));
      } else if ((buf + ' ' + s).trim().length > size) {
        pieces.push(buf);
        buf = s;
      } else {
        buf = (buf + ' ' + s).trim();
      }
    }
    if (buf) pieces.push(buf);
  }
  const chunks: string[] = [];
  let cur = '';
  for (const piece of pieces) {
    if (cur && (cur + '\n\n' + piece).length > size) {
      chunks.push(cur);
      const tail = cur.slice(-overlap);
      const cut = tail.indexOf(' ');
      cur = (cut >= 0 ? tail.slice(cut + 1) : tail) + '\n\n' + piece;
    } else {
      cur = cur ? cur + '\n\n' + piece : piece;
    }
  }
  if (cur.trim()) chunks.push(cur);
  return chunks.slice(0, maxChunks);
};

export const normalizeQuestion = (q: string): string =>
  q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);

export const hashQuestion = (q: string): string =>
  createHash('sha256').update(normalizeQuestion(q)).digest('hex').slice(0, 24);

const SAFETY_RE = new RegExp(
  [
    'аллерг', 'алерг', 'противопоказ', 'протипоказ', 'ожог', 'ожёг', 'опік', 'раздраж', 'подразн', 'воспал', 'запал',
    'инфекц', 'інфекц', 'беременн', 'вагітн', 'химическ', 'хімічн', 'токсич', 'реакц', 'отек', 'набряк', 'глаз', 'очей',
    'allerg', 'contraindic', 'burn', 'irritat', 'infect', 'pregnan', 'chemical', 'toxic', 'swell',
    'alerji', 'kontrendik', 'yan etki', 'hamile', 'kimyasal', 'tahriş', 'enfeksiyon',
  ].join('|'),
  'i'
);

export const isSafetyTopic = (s: string, extraWords?: string[]): boolean => {
  if (SAFETY_RE.test(s)) return true;
  if (!Array.isArray(extraWords) || extraWords.length === 0) return false;
  const lower = s.toLowerCase();
  return extraWords.some((w) => {
    const clean = String(w ?? '').trim().toLowerCase();
    return clean.length >= 2 && lower.includes(clean);
  });
};

const UNIT =
  '(?:%|°|мин|хв|сек|с(?![\\p{L}])|час|год|дн|день|дні|мл|мг|мм|см|мкм|раз|min|sec|hour|day|ml|mg|mm|cm|dk|dakika|saniye|saat|gün)';
const numRe = /\d+(?:[.,]\d+)?/g;
const norm = (n: string) => n.replace(',', '.');

export const numbersSupported = (answer: string, passages: string): { ok: boolean; unsupported: string[] } => {
  const allowed = new Set((passages.match(numRe) ?? []).map(norm));
  const withUnit = new RegExp(`(\\d+(?:[.,]\\d+)?)(?:\\s?[-–—]\\s?(\\d+(?:[.,]\\d+)?))?\\s?${UNIT}`, 'giu');
  const bad = new Set<string>();
  for (const m of answer.matchAll(withUnit)) {
    for (const g of [m[1], m[2]]) if (g && !allowed.has(norm(g))) bad.add(norm(g));
  }
  return { ok: bad.size === 0, unsupported: [...bad] };
};

export const redactPII = (s: string): string =>
  s
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    .replace(/\b(?:\d[ -]?){13,19}\b/g, '[номер]')
    .replace(/\+?\d[\d\s().-]{8,}\d/g, '[телефон]')
    .replace(/(^|\s)@[\w.]{3,}/g, '$1[@нік]');

const WA_LINE =
  /^\[?\d{1,2}[./]\d{1,2}[./]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s?[APap][Mm])?\]?\s*[-–]?\s*([^:]{1,60}):\s?(.*)$/;
const WA_NOISE =
  /(<Media omitted>|<Медіа не включено>|<Без медиа>|end-to-end encrypted|зашифровані наскрізним|сквозным шифрованием|message was deleted|повідомлення видалено)/i;

export const cleanChatExport = (raw: string): string => {
  const t = raw.trim();
  if (t.startsWith('{')) {
    try {
      const j = JSON.parse(t);
      if (Array.isArray(j.messages)) {
        return j.messages
          .map((m: any) => {
            const txt = Array.isArray(m.text)
              ? m.text.map((x: any) => (typeof x === 'string' ? x : x?.text ?? '')).join('')
              : String(m.text ?? '');
            return txt.trim() ? `${m.from ?? 'Учасник'}: ${txt.trim()}` : '';
          })
          .filter(Boolean)
          .join('\n');
      }
    } catch {
      /* fallback to text mode */
    }
  }
  const out: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    if (WA_NOISE.test(line)) continue;
    const m = line.match(WA_LINE);
    if (m) out.push(`${m[1].trim()}: ${m[2]}`);
    else if (line.trim() && out.length) out[out.length - 1] += ' ' + line.trim();
    else if (line.trim()) out.push(line.trim());
  }
  return out.join('\n');
};

const ENT: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  laquo: '«',
  raquo: '»',
  ndash: '–',
  mdash: '—',
};

const decodeEntities = (s: string): string =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (_m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : ' ';
    }
    return ENT[e.toLowerCase()] ?? ' ';
  });

export const htmlToText = (html: string): { title: string; text: string } => {
  const title = decodeEntities((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim());
  const s = decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|template|iframe|nav|footer|header|head|form)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/article)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  );
  const text = s
    .split('\n')
    .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
  return { title, text };
};

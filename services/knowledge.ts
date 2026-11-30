// Клієнт серверної бази знань ARI: відповіді за джерелами, черга питань, навчання, імпорт.
import { auth } from './firebase';
import type {
  AriSettings,
  AriSettingsHistoryEntry,
  PendingKnowledgeEntry,
  QuestionLogEntry,
  SandboxResult,
} from '../types/ariSettings';

export type Coverage = 'full' | 'partial' | 'none';
export type Visibility = 'public' | 'students' | 'staff';

export interface KbSource {
  n: number;
  entryId: string;
  title: string;
  snippet: string;
}

export interface AskResult {
  coverage: Coverage;
  answer: string;
  sources: KbSource[];
  missing?: string;
  gapId?: string;
  topScore: number;
  flags: string[];
}

export interface AskParams {
  question: string;
  lang?: string;
  context?: string;
  persona?: string;
  facts?: string;
  history?: { role: 'user' | 'model'; text: string }[];
  imageBase64?: string;
  imageMime?: string;
}

export interface VoicePassage {
  n: number;
  entryId: string;
  title: string;
  text: string;
}

export interface RetrieveResult {
  coverage: Coverage;
  topScore: number;
  passages: VoicePassage[];
  instruction: string;
}

export interface KbGap {
  id: string;
  kind: 'question' | 'suggestion';
  question: string;
  askers: string[];
  context?: string;
  status: 'open' | 'answered' | 'dismissed';
  asks: number;
  createdAt: string;
  updatedAt: string;
  answer?: string;
}

export interface KbDayStats {
  day: string;
  full?: number;
  partial?: number;
  none?: number;
  safety?: number;
}

export type ExtractKind = 'url' | 'youtube' | 'text' | 'chat' | 'file';

export interface ExtractParams {
  kind: ExtractKind;
  url?: string;
  text?: string;
  storagePath?: string;
  mimeType?: string;
}

export interface ExtractResult {
  text: string;
  title?: string;
  category?: string;
  tags?: string[];
  sourceUrl?: string;
  note?: string;
}

type KbListener = () => void;
const listeners = new Set<KbListener>();

export const notifyKbChange = () => {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
};

async function getAuthHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...extra };
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // ignore token lookup error
  }
  return headers;
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
  } catch {
    // ignore non-json
  }
  return `${fallback} (HTTP ${res.status})`;
}

async function postKb<T>(path: string, body: unknown): Promise<T> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Помилка запиту до бази знань'));
  }
  return (await res.json()) as T;
}

async function getKb<T>(path: string): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(path, { method: 'GET', headers });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Помилка отримання даних бази знань'));
  }
  return (await res.json()) as T;
}

async function putKb<T>(path: string, body: unknown): Promise<T> {
  const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(path, {
    method: 'PUT',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Помилка оновлення налаштувань ARI'));
  }
  return (await res.json()) as T;
}

export const askGrounded = async (p: AskParams): Promise<AskResult> => {
  const out = await postKb<AskResult>('/api/kb/ask', p);
  notifyKbChange();
  return out;
};

export const retrieveKnowledge = (q: string): Promise<RetrieveResult> =>
  postKb<RetrieveResult>('/api/kb/retrieve', { query: q });

export const createGap = async (p: {
  question: string;
  context?: string;
  lang?: string;
  kind?: 'question' | 'suggestion';
}): Promise<{ gapId: string }> => {
  const out = await postKb<{ gapId: string }>('/api/kb/gap-create', p);
  notifyKbChange();
  return out;
};

export const answerGap = async (p: {
  gapId: string;
  answer: string;
  category?: string;
  visibility?: Visibility;
}): Promise<{ entryId: string }> => {
  const out = await postKb<{ entryId: string }>('/api/kb/gap-answer', p);
  notifyKbChange();
  return out;
};

export const dismissGap = async (gapId: string): Promise<{ ok: boolean }> => {
  const out = await postKb<{ ok: boolean }>('/api/kb/gap-dismiss', { gapId });
  notifyKbChange();
  return out;
};

export const rememberFact = async (p: {
  content: string;
  title?: string;
  category?: string;
  visibility?: Visibility;
  type?: string;
  sourceUrl?: string;
  tags?: string[];
  origin?: string;
}): Promise<{
  entryId: string;
  chunks: number;
  status?: 'approved' | 'pending';
  conflictTitle?: string;
  conflictScore?: number;
}> => {
  const out = await postKb<{
    entryId: string;
    chunks: number;
    status?: 'approved' | 'pending';
    conflictTitle?: string;
    conflictScore?: number;
  }>('/api/kb/remember', p);
  notifyKbChange();
  return out;
};

export const syncKnowledgeEntry = (entryId: string): Promise<{ chunks: number }> =>
  postKb<{ chunks: number }>('/api/kb/sync', { entryId });

export const reindexKnowledge = async (): Promise<{
  entries: number;
  chunks: number;
  failed: string[];
}> => {
  const out = await postKb<{ entries: number; chunks: number; failed: string[] }>('/api/kb/reindex', {});
  notifyKbChange();
  return out;
};

export const extractMaterial = (p: ExtractParams): Promise<ExtractResult> =>
  postKb<ExtractResult>('/api/kb/extract', p);

export const extractUploadedFile = async (file: File): Promise<ExtractResult> => {
  const headers = await getAuthHeaders({
    'Content-Type': 'application/octet-stream',
    'x-file-mime': file.type || 'application/octet-stream',
    'x-file-name': encodeURIComponent(file.name),
  });
  const res = await fetch('/api/kb/extract-file', {
    method: 'POST',
    headers,
    body: file,
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Не вдалося розпізнати файл'));
  }
  return (await res.json()) as ExtractResult;
};

// ─── Підписки через серверний API + миттєве оновлення після мутацій ────────
export const subscribeToGaps = (status: KbGap['status'], cb: (g: KbGap[]) => void): (() => void) => {
  let active = true;
  const load = async () => {
    try {
      const data = await getKb<{ gaps: KbGap[] }>(`/api/kb/gaps?status=${encodeURIComponent(status)}`);
      if (active) cb(Array.isArray(data?.gaps) ? data.gaps : []);
    } catch {
      if (active) cb([]);
    }
  };
  void load();
  const timer = setInterval(load, 8000);
  const onChange = () => void load();
  listeners.add(onChange);
  return () => {
    active = false;
    clearInterval(timer);
    listeners.delete(onChange);
  };
};

export const subscribeToMyGaps = (uid: string, cb: (g: KbGap[]) => void): (() => void) => {
  if (!uid) {
    cb([]);
    return () => {};
  }
  let active = true;
  const load = async () => {
    try {
      const data = await getKb<{ gaps: KbGap[] }>('/api/kb/my-gaps');
      if (active) cb(Array.isArray(data?.gaps) ? data.gaps : []);
    } catch {
      if (active) cb([]);
    }
  };
  void load();
  const timer = setInterval(load, 8000);
  const onChange = () => void load();
  listeners.add(onChange);
  return () => {
    active = false;
    clearInterval(timer);
    listeners.delete(onChange);
  };
};

export const subscribeToKbStats = (days: number, cb: (s: KbDayStats[]) => void): (() => void) => {
  let active = true;
  const load = async () => {
    try {
      const data = await getKb<{ stats: KbDayStats[] }>(`/api/kb/stats?days=${days}`);
      if (active) cb(Array.isArray(data?.stats) ? data.stats : []);
    } catch {
      if (active) cb([]);
    }
  };
  void load();
  const timer = setInterval(load, 8000);
  const onChange = () => void load();
  listeners.add(onChange);
  return () => {
    active = false;
    clearInterval(timer);
    listeners.delete(onChange);
  };
};

// Частка відповідей, побудованих на базі знань (повні + часткові) серед усіх
export const groundedShare = (stats: KbDayStats[]): { total: number; share: number } => {
  const full = stats.reduce((s, d) => s + (d.full ?? 0), 0);
  const partial = stats.reduce((s, d) => s + (d.partial ?? 0), 0);
  const none = stats.reduce((s, d) => s + (d.none ?? 0), 0);
  const total = full + partial + none;
  return { total, share: total === 0 ? 0 : Math.round(((full + partial) / total) * 100) };
};

// Чат на Вітрині: відповіді за базою знань і каталогом (без входу, ліміти за IP на сервері).
export const createGuestChat = (opts: { persona: string; facts: string; lang?: string }) => {
  const history: { role: 'user' | 'model'; text: string }[] = [];
  return {
    async *sendMessageStream({ message }: { message: string }) {
      const res = await askGrounded({
        question: message,
        lang: opts.lang,
        persona: opts.persona,
        facts: opts.facts,
        history: history.slice(-6),
      });
      history.push({ role: 'user', text: message }, { role: 'model', text: res.answer });
      yield { text: res.answer };
    },
  };
};

// ─── Налаштування ARI (лише адмін) ─────────────────────────────────────────
export const getAriSettings = (): Promise<{
  settings: AriSettings;
  history: AriSettingsHistoryEntry[];
  pendingModerationCount: number;
}> => getKb('/api/kb/settings');

export const saveAriSettings = async (
  settings: AriSettings
): Promise<{ settings: AriSettings; history: AriSettingsHistoryEntry[] }> => {
  const out = await putKb<{ settings: AriSettings; history: AriSettingsHistoryEntry[] }>(
    '/api/kb/settings',
    settings
  );
  notifyKbChange();
  return out;
};

export const rollbackAriSettings = async (
  historyId: string
): Promise<{ settings: AriSettings; history: AriSettingsHistoryEntry[] }> => {
  const out = await postKb<{ settings: AriSettings; history: AriSettingsHistoryEntry[] }>(
    '/api/kb/settings/rollback',
    { historyId }
  );
  notifyKbChange();
  return out;
};

export const getQuestionLog = async (): Promise<QuestionLogEntry[]> => {
  const data = await getKb<{ logs: QuestionLogEntry[] }>('/api/kb/question-log');
  return Array.isArray(data?.logs) ? data.logs : [];
};

export const getPendingModeration = async (): Promise<PendingKnowledgeEntry[]> => {
  const data = await getKb<{ items: PendingKnowledgeEntry[] }>('/api/kb/moderation');
  return Array.isArray(data?.items) ? data.items : [];
};

export const reviewModeration = async (
  entryId: string,
  decision: 'approve' | 'reject'
): Promise<{ ok: true; status: 'approved' | 'rejected'; chunks: number }> => {
  const out = await postKb<{ ok: true; status: 'approved' | 'rejected'; chunks: number }>(
    '/api/kb/moderation-review',
    { entryId, decision }
  );
  notifyKbChange();
  return out;
};

export const runAriSandbox = (p: {
  question: string;
  role: string;
  settingsOverride?: AriSettings;
}): Promise<SandboxResult> => postKb<SandboxResult>('/api/kb/sandbox', p);

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CounterStore } from './limits.ts';
import {
  type AriSettings,
  type AriSettingsHistoryEntry,
  DEFAULT_ARI_SETTINGS,
  type QuestionLogEntry,
  sanitizeAriSettings,
  summarizeSettingsDiff,
} from './settings.ts';
import type { Chunk, Coverage, Gap, KbDayStats, KbEntry, KbStore } from './types.ts';

interface PersistedState {
  version: number;
  seq: number;
  entries: Record<string, KbEntry>;
  chunks: Record<string, Chunk>;
  gaps: Record<string, Gap>;
  stats: Record<string, KbDayStats>;
  counters: Record<string, { count: number; expiresAt: number }>;
  settings?: AriSettings;
  settingsHistory: AriSettingsHistoryEntry[];
  questionLog: QuestionLogEntry[];
}

const DEFAULT_STATE = (): PersistedState => ({
  version: 0,
  seq: 0,
  entries: {},
  chunks: {},
  gaps: {},
  stats: {},
  counters: {},
  settings: DEFAULT_ARI_SETTINGS(),
  settingsHistory: [],
  questionLog: [],
});

export class LocalKbStore implements KbStore, CounterStore {
  private state: PersistedState = DEFAULT_STATE();
  private loaded = false;
  private writeChain: Promise<void> = Promise.resolve();
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      this.state = {
        version: typeof parsed.version === 'number' ? parsed.version : 0,
        seq: typeof parsed.seq === 'number' ? parsed.seq : 0,
        entries: parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {},
        chunks: parsed.chunks && typeof parsed.chunks === 'object' ? parsed.chunks : {},
        gaps: parsed.gaps && typeof parsed.gaps === 'object' ? parsed.gaps : {},
        stats: parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {},
        counters: parsed.counters && typeof parsed.counters === 'object' ? parsed.counters : {},
        settings: sanitizeAriSettings(parsed.settings),
        settingsHistory: Array.isArray(parsed.settingsHistory) ? parsed.settingsHistory.slice(0, 50) : [],
        questionLog: Array.isArray(parsed.questionLog) ? parsed.questionLog.slice(0, 500) : [],
      };
    } catch {
      this.state = DEFAULT_STATE();
    }
    this.loaded = true;
  }

  private persist(): Promise<void> {
    const run = async () => {
      await mkdir(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      await writeFile(tmp, JSON.stringify(this.state), 'utf8');
      await rename(tmp, this.filePath);
    };
    this.writeChain = this.writeChain.then(run, run);
    return this.writeChain;
  }

  async getEntry(id: string): Promise<KbEntry | null> {
    await this.ensureLoaded();
    return this.state.entries[id] ?? null;
  }

  async saveEntry(id: string | null, entry: KbEntry): Promise<string> {
    await this.ensureLoaded();
    const key = id ?? `kb_${Date.now().toString(36)}_${++this.state.seq}`;
    const now = new Date().toISOString();
    const prev = this.state.entries[key];
    this.state.entries[key] = {
      ...entry,
      metadata: {
        tags: [],
        ...prev?.metadata,
        ...entry.metadata,
        uploadDate: (prev?.metadata?.uploadDate as string) || (entry.metadata?.uploadDate as string) || now,
        lastUpdated: now,
      },
    };
    await this.persist();
    return key;
  }

  async deleteEntry(id: string): Promise<void> {
    await this.ensureLoaded();
    delete this.state.entries[id];
    await this.deleteChunks(id);
  }

  async listEntryIds(limit: number): Promise<string[]> {
    await this.ensureLoaded();
    return Object.keys(this.state.entries).slice(0, limit);
  }

  async replaceChunks(entryId: string, list: Chunk[]): Promise<void> {
    await this.ensureLoaded();
    for (const [k, c] of Object.entries(this.state.chunks)) {
      if (c.entryId === entryId) delete this.state.chunks[k];
    }
    for (const c of list) {
      this.state.chunks[c.id] = c;
    }
    this.state.version += 1;
    await this.persist();
  }

  async deleteChunks(entryId: string): Promise<void> {
    await this.ensureLoaded();
    let changed = false;
    for (const [k, c] of Object.entries(this.state.chunks)) {
      if (c.entryId === entryId) {
        delete this.state.chunks[k];
        changed = true;
      }
    }
    if (changed) {
      this.state.version += 1;
      await this.persist();
    }
  }

  async version(): Promise<number> {
    await this.ensureLoaded();
    return this.state.version;
  }

  async loadChunks(): Promise<{ version: number; chunks: Chunk[] }> {
    await this.ensureLoaded();
    return {
      version: this.state.version,
      chunks: Object.values(this.state.chunks),
    };
  }

  async findOpenGap(hash: string): Promise<Gap | null> {
    await this.ensureLoaded();
    return (
      Object.values(this.state.gaps).find((g) => g.hash === hash && g.status === 'open') ?? null
    );
  }

  async getGap(id: string): Promise<Gap | null> {
    await this.ensureLoaded();
    return this.state.gaps[id] ?? null;
  }

  async saveGap(gap: Gap): Promise<void> {
    await this.ensureLoaded();
    this.state.gaps[gap.id] = gap;
    await this.persist();
  }

  async listGaps(status?: Gap['status'], limit = 100): Promise<Gap[]> {
    await this.ensureLoaded();
    return Object.values(this.state.gaps)
      .filter((g) => !status || g.status === status)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, limit);
  }

  async listMyGaps(uid: string, limit = 50): Promise<Gap[]> {
    await this.ensureLoaded();
    return Object.values(this.state.gaps)
      .filter((g) => Array.isArray(g.askers) && g.askers.includes(uid))
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, limit);
  }

  async incStat(day: string, field: Coverage | 'safety'): Promise<void> {
    await this.ensureLoaded();
    const cur = this.state.stats[day] ?? { day };
    cur[field] = (cur[field] ?? 0) + 1;
    this.state.stats[day] = cur;
    await this.persist();
  }

  async listStats(days = 7): Promise<KbDayStats[]> {
    await this.ensureLoaded();
    return Object.values(this.state.stats)
      .sort((a, b) => b.day.localeCompare(a.day))
      .slice(0, days);
  }

  async increment(key: string, max: number, ttlHours: number): Promise<boolean> {
    await this.ensureLoaded();
    const now = Date.now();
    // Periodically prune expired counters
    for (const [k, v] of Object.entries(this.state.counters)) {
      if (v.expiresAt <= now) delete this.state.counters[k];
    }
    const cur = this.state.counters[key];
    if (!cur || cur.expiresAt <= now) {
      if (max < 1) return false;
      this.state.counters[key] = { count: 1, expiresAt: now + ttlHours * 3600_000 };
      await this.persist();
      return true;
    }
    if (cur.count >= max) return false;
    cur.count += 1;
    await this.persist();
    return true;
  }

  async getSettings(): Promise<AriSettings> {
    await this.ensureLoaded();
    return sanitizeAriSettings(this.state.settings);
  }

  async updateSettings(
    raw: unknown,
    actor: { uid: string; email?: string }
  ): Promise<{ settings: AriSettings; history: AriSettingsHistoryEntry[] }> {
    await this.ensureLoaded();
    const prev = sanitizeAriSettings(this.state.settings);
    const next = sanitizeAriSettings(raw, prev);
    const entry: AriSettingsHistoryEntry = {
      id: `set_${Date.now().toString(36)}_${++this.state.seq}`,
      timestamp: new Date().toISOString(),
      actorUid: actor.uid,
      ...(actor.email ? { actorEmail: actor.email } : {}),
      summary: summarizeSettingsDiff(prev, next),
      snapshot: prev,
    };
    this.state.settings = next;
    this.state.settingsHistory = [entry, ...this.state.settingsHistory].slice(0, 50);
    await this.persist();
    return { settings: next, history: this.state.settingsHistory };
  }

  async listSettingsHistory(limit = 30): Promise<AriSettingsHistoryEntry[]> {
    await this.ensureLoaded();
    return this.state.settingsHistory.slice(0, limit);
  }

  async rollbackSettings(
    historyId: string,
    actor: { uid: string; email?: string }
  ): Promise<{ settings: AriSettings; history: AriSettingsHistoryEntry[] }> {
    await this.ensureLoaded();
    const target = this.state.settingsHistory.find((h) => h.id === historyId);
    if (!target) {
      throw new Error('Версію налаштувань не знайдено');
    }
    const prev = sanitizeAriSettings(this.state.settings);
    const next = sanitizeAriSettings(target.snapshot);
    const entry: AriSettingsHistoryEntry = {
      id: `set_${Date.now().toString(36)}_${++this.state.seq}`,
      timestamp: new Date().toISOString(),
      actorUid: actor.uid,
      ...(actor.email ? { actorEmail: actor.email } : {}),
      summary: `Відкат до версії від ${new Date(target.timestamp).toLocaleString('uk-UA')}`,
      snapshot: prev,
    };
    this.state.settings = next;
    this.state.settingsHistory = [entry, ...this.state.settingsHistory].slice(0, 50);
    await this.persist();
    return { settings: next, history: this.state.settingsHistory };
  }

  async appendQuestionLog(entry: Omit<QuestionLogEntry, 'id'>, retentionDays = 30): Promise<void> {
    await this.ensureLoaded();
    const cutoff = Date.now() - Math.max(1, retentionDays) * 86_400_000;
    const item: QuestionLogEntry = {
      id: `qlog_${Date.now().toString(36)}_${++this.state.seq}`,
      ...entry,
    };
    this.state.questionLog = [item, ...this.state.questionLog]
      .filter((x) => {
        const ts = Date.parse(x.timestamp);
        return !Number.isFinite(ts) || ts >= cutoff;
      })
      .slice(0, 500);
    await this.persist();
  }

  async listQuestionLog(limit = 100): Promise<QuestionLogEntry[]> {
    await this.ensureLoaded();
    return this.state.questionLog.slice(0, limit);
  }

  async listEntriesByStatus(
    status: NonNullable<KbEntry['status']>,
    limit = 100
  ): Promise<Array<{ id: string; entry: KbEntry }>> {
    await this.ensureLoaded();
    return Object.entries(this.state.entries)
      .filter(([, entry]) => (entry.status ?? 'approved') === status)
      .sort((a, b) => {
        const ta = String(a[1].metadata?.uploadDate ?? '');
        const tb = String(b[1].metadata?.uploadDate ?? '');
        return tb.localeCompare(ta);
      })
      .slice(0, limit)
      .map(([id, entry]) => ({ id, entry }));
  }
}

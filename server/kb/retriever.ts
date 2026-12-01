import type { Audience, Chunk, KbStore } from './types.ts';

export const normalize = (v: number[]): number[] => {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / n);
};

export const dot = (a: number[], b: number[]): number => {
  if (a.length !== b.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

export interface Hit {
  chunk: Chunk;
  score: number;
}

export class Retriever {
  private cache: { version: number; chunks: Chunk[] } | null = null;
  private store: KbStore;
  constructor(store: KbStore) {
    this.store = store;
  }

  private async chunks(): Promise<Chunk[]> {
    const v = await this.store.version();
    if (!this.cache || this.cache.version !== v) {
      this.cache = await this.store.loadChunks();
    }
    return this.cache.chunks;
  }

  async search(query: number[], audiences: Audience[], k = 6, perEntry = 2): Promise<Hit[]> {
    const all = await this.chunks();
    const scored = all
      .filter((c) => audiences.includes(c.audience))
      .map((chunk) => ({ chunk, score: dot(query, chunk.embedding) }))
      .sort((a, b) => b.score - a.score);

    const used = new Map<string, number>();
    const out: Hit[] = [];
    for (const h of scored) {
      const n = used.get(h.chunk.entryId) ?? 0;
      if (n >= perEntry) continue;
      used.set(h.chunk.entryId, n + 1);
      out.push(h);
      if (out.length >= k) break;
    }
    return out;
  }
}

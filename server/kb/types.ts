import type { Role } from './policy.ts';

export type Audience = 'public' | 'students' | 'staff';
export type Coverage = 'full' | 'partial' | 'none';

export const CATEGORIES = [
  'company',
  'services',
  'products',
  'techniques',
  'brands',
  'faq',
  'prices',
  'clients',
  'students',
  'finance',
  'employees',
];

const STAFF_ONLY = ['clients', 'students', 'finance', 'employees'];
const PUBLIC = ['company', 'services', 'products', 'brands', 'faq', 'prices'];
export const AUDIENCES: Audience[] = ['public', 'students', 'staff'];

export const defaultAudience = (category?: string): Audience =>
  STAFF_ONLY.includes(String(category)) ? 'staff' : PUBLIC.includes(String(category)) ? 'public' : 'students';

export const audiencesFor = (role: Role): Audience[] =>
  role === 'admin' || role === 'specialist'
    ? ['public', 'students', 'staff']
    : role === 'student'
      ? ['public', 'students']
      : ['public'];

export interface KbEntry {
  type?: string;
  category?: string;
  title: string;
  content: string;
  visibility?: Audience;
  status?: 'approved' | 'pending' | 'archived' | 'rejected';
  origin?: 'upload' | 'teacher_command' | 'gap_answer' | 'import';
  authorUid?: string;
  sourceUrl?: string;
  metadata?: { tags?: string[]; sourceUrl?: string; [k: string]: unknown };
}

export interface Chunk {
  id: string;
  entryId: string;
  title: string;
  category: string;
  audience: Audience;
  text: string;
  embedding: number[];
  order: number;
}

export interface Gap {
  id: string;
  hash: string;
  kind: 'question' | 'suggestion';
  question: string;
  askers: string[];
  askerRoles: string[];
  context?: string;
  lang?: string;
  status: 'open' | 'answered' | 'dismissed';
  asks: number;
  createdAt: string;
  updatedAt: string;
  answer?: string;
  answeredBy?: string;
  entryId?: string;
}

export interface KbDayStats {
  day: string;
  full?: number;
  partial?: number;
  none?: number;
  safety?: number;
}

export interface KbStore {
  getEntry(id: string): Promise<KbEntry | null>;
  saveEntry(id: string | null, entry: KbEntry): Promise<string>;
  listEntryIds(limit: number): Promise<string[]>;
  replaceChunks(entryId: string, chunks: Chunk[]): Promise<void>;
  deleteChunks(entryId: string): Promise<void>;
  version(): Promise<number>;
  loadChunks(): Promise<{ version: number; chunks: Chunk[] }>;
  findOpenGap(hash: string): Promise<Gap | null>;
  getGap(id: string): Promise<Gap | null>;
  saveGap(gap: Gap): Promise<void>;
  incStat(day: string, field: Coverage | 'safety'): Promise<void>;
}

export interface GenAI {
  models: {
    generateContent(params: any): Promise<any>;
    embedContent(params: any): Promise<any>;
  };
  uploadFile(data: Buffer, mimeType: string): Promise<{ uri: string; mimeType: string }>;
}

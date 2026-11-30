export type KnowledgeType = 'text' | 'pdf' | 'audio' | 'video' | 'youtube' | 'database_link';

export type KnowledgeCategory =
  | 'company'
  | 'services'
  | 'products'
  | 'techniques'
  | 'brands'
  | 'faq'
  | 'prices'
  | 'clients'
  | 'students'
  | 'finance'
  | 'employees';

export type KnowledgeVisibility = 'public' | 'students' | 'staff';

export interface KnowledgeMetadata {
  sourceUrl?: string;
  fileName?: string;
  uploadDate: string;
  lastUpdated: string;
  tags: string[];
  embedding?: number[];
}

export interface DatabaseLink {
  collection: string;
  query?: Record<string, any>;
  syncEnabled: boolean;
}

export interface KnowledgeEntry {
  id: string;
  type: KnowledgeType;
  category: KnowledgeCategory;
  title: string;
  content: string;
  visibility?: KnowledgeVisibility;
  status?: 'approved' | 'archived';
  origin?: 'upload' | 'teacher_command' | 'gap_answer' | 'import';
  metadata: KnowledgeMetadata;
  rawData?: {
    audioUrl?: string;
    videoUrl?: string;
    pdfUrl?: string;
  };
  databaseLink?: DatabaseLink;
}

export interface PriceListEntry {
  id: string;
  serviceId: string;
  serviceName: string;
  basePrice: number;
  currency: string;
  discounts?: {
    type: 'student' | 'seasonal' | 'bulk';
    percentage: number;
    validUntil?: string;
  }[];
  lastUpdated: string;
}

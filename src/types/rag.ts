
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

export interface KnowledgeMetadata {
    sourceUrl?: string;
    fileName?: string;
    uploadDate: string;
    lastUpdated: string;
    tags: string[];
    embedding?: number[]; // For future semantic search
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
    content: string; // Transcribed/extracted text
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

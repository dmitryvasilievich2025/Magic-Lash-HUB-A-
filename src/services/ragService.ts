
import { db } from './firebase';
import {
    collection,
    doc,
    addDoc,
    getDoc,
    getDocs,
    updateDoc,
    deleteDoc,
    query,
    where,
    onSnapshot,
    orderBy,
    Timestamp,
} from 'firebase/firestore';
import { KnowledgeEntry, KnowledgeCategory } from '../types/rag';
import { generateEmbedding } from './gemini';

const KNOWLEDGE_COLLECTION = 'knowledgeBase';

/**
 * Add a new knowledge entry to the database
 */
export async function addKnowledgeEntry(
    entry: Omit<KnowledgeEntry, 'id'>
): Promise<string> {
    try {
        const now = new Date().toISOString();

        // Generate embedding if content exists
        let embedding: number[] | undefined;
        if (entry.content.trim()) {
            embedding = await generateEmbedding(entry.content);
        }

        const entryWithTimestamps = {
            ...entry,
            metadata: {
                ...entry.metadata,
                uploadDate: now,
                lastUpdated: now,
                embedding: embedding || entry.metadata.embedding,
            },
        };

        const docRef = await addDoc(
            collection(db, KNOWLEDGE_COLLECTION),
            entryWithTimestamps
        );
        return docRef.id;
    } catch (error) {
        console.error('Error adding knowledge entry:', error);
        throw error;
    }
}

/**
 * Get a single knowledge entry by ID
 */
export async function getKnowledgeEntry(
    id: string
): Promise<KnowledgeEntry | null> {
    try {
        const docRef = doc(db, KNOWLEDGE_COLLECTION, id);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            return { id: docSnap.id, ...docSnap.data() } as KnowledgeEntry;
        }
        return null;
    } catch (error) {
        console.error('Error getting knowledge entry:', error);
        throw error;
    }
}

/**
 * Get all knowledge entries with optional filtering
 */
export async function getAllKnowledge(filters?: {
    category?: KnowledgeCategory;
    tags?: string[];
}): Promise<KnowledgeEntry[]> {
    try {
        let q = query(
            collection(db, KNOWLEDGE_COLLECTION),
            orderBy('metadata.lastUpdated', 'desc')
        );

        if (filters?.category) {
            q = query(q, where('category', '==', filters.category));
        }

        const querySnapshot = await getDocs(q);
        const entries: KnowledgeEntry[] = [];

        querySnapshot.forEach((doc) => {
            const entry = { id: doc.id, ...doc.data() } as KnowledgeEntry;

            // Client-side tag filtering if needed
            if (filters?.tags && filters.tags.length > 0) {
                const hasMatchingTag = filters.tags.some(tag =>
                    entry.metadata.tags.includes(tag)
                );
                if (hasMatchingTag) {
                    entries.push(entry);
                }
            } else {
                entries.push(entry);
            }
        });

        return entries;
    } catch (error) {
        console.error('Error getting all knowledge:', error);
        throw error;
    }
}

/**
 * Update an existing knowledge entry
 */
export async function updateKnowledgeEntry(
    id: string,
    updates: Partial<Omit<KnowledgeEntry, 'id'>>
): Promise<void> {
    try {
        const docRef = doc(db, KNOWLEDGE_COLLECTION, id);
        const now = new Date().toISOString();

        // If content is being updated, regenerate embedding
        let newEmbedding: number[] | undefined;
        if (updates.content) {
            newEmbedding = await generateEmbedding(updates.content);
        }

        const updatesWithTimestamp = {
            ...updates,
            metadata: {
                ...updates.metadata,
                lastUpdated: now,
                ...(newEmbedding && { embedding: newEmbedding }),
            },
        };

        await updateDoc(docRef, updatesWithTimestamp);
    } catch (error) {
        console.error('Error updating knowledge entry:', error);
        throw error;
    }
}

/**
 * Delete a knowledge entry
 */
export async function deleteKnowledgeEntry(id: string): Promise<void> {
    try {
        const docRef = doc(db, KNOWLEDGE_COLLECTION, id);
        await deleteDoc(docRef);
    } catch (error) {
        console.error('Error deleting knowledge entry:', error);
        throw error;
    }
}

/**
 * Search knowledge entries by text query
 * Note: This is a simple client-side search. For production, consider using
 * Algolia, Elasticsearch, or Firestore's full-text search capabilities.
 */
export async function searchKnowledge(
    searchQuery: string,
    categories?: KnowledgeCategory[],
    useSemantic: boolean = false
): Promise<KnowledgeEntry[]> {
    try {
        const allEntries = await getAllKnowledge();
        const lowerQuery = searchQuery.toLowerCase();

        if (useSemantic && searchQuery.trim()) {
            return await searchKnowledgeSemantic(searchQuery, allEntries, categories);
        }

        return allEntries.filter((entry) => {
            // Category filter
            if (categories && categories.length > 0) {
                if (!categories.includes(entry.category)) {
                    return false;
                }
            }

            // Text search in title, content, and tags
            const matchesTitle = entry.title.toLowerCase().includes(lowerQuery);
            const matchesContent = entry.content.toLowerCase().includes(lowerQuery);
            const matchesTags = entry.metadata.tags.some((tag) =>
                tag.toLowerCase().includes(lowerQuery)
            );

            return matchesTitle || matchesContent || matchesTags;
        });
    } catch (error) {
        console.error('Error searching knowledge:', error);
        throw error;
    }
}

/**
 * Semantic search implementation using embeddings and cosine similarity
 */
async function searchKnowledgeSemantic(
    queryText: string,
    entries: KnowledgeEntry[],
    categories?: KnowledgeCategory[]
): Promise<KnowledgeEntry[]> {
    try {
        const queryEmbedding = await generateEmbedding(queryText);
        if (queryEmbedding.length === 0) return [];

        const filteredEntries = categories && categories.length > 0
            ? entries.filter(e => categories.includes(e.category))
            : entries;

        const scoredEntries = filteredEntries
            .filter(e => e.metadata.embedding && e.metadata.embedding.length > 0)
            .map(entry => ({
                entry,
                score: cosineSimilarity(queryEmbedding, entry.metadata.embedding!)
            }))
            .filter(item => item.score > 0.6) // Similarity threshold
            .sort((a, b) => b.score - a.score);

        return scoredEntries.map(item => item.entry);
    } catch (error) {
        console.error('Error in semantic search:', error);
        return [];
    }
}

/**
 * Helper to calculate cosine similarity between two vectors
 */
function cosineSimilarity(v1: number[], v2: number[]): number {
    if (v1.length !== v2.length) return 0;
    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;
    for (let i = 0; i < v1.length; i++) {
        dotProduct += v1[i] * v2[i];
        norm1 += v1[i] * v1[i];
        norm2 += v2[i] * v2[i];
    }
    const similarity = dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
    return isNaN(similarity) ? 0 : similarity;
}

/**
 * Subscribe to real-time updates of knowledge entries
 */
export function subscribeToKnowledge(
    callback: (entries: KnowledgeEntry[]) => void
): () => void {
    const q = query(
        collection(db, KNOWLEDGE_COLLECTION),
        orderBy('metadata.lastUpdated', 'desc')
    );

    const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
            const entries: KnowledgeEntry[] = [];
            snapshot.forEach((doc) => {
                entries.push({ id: doc.id, ...doc.data() } as KnowledgeEntry);
            });
            callback(entries);
        },
        (error) => {
            console.error('Error in knowledge subscription:', error);
        }
    );

    return unsubscribe;
}

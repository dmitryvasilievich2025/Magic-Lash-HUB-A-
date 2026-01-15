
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

const KNOWLEDGE_COLLECTION = 'knowledgeBase';

/**
 * Add a new knowledge entry to the database
 */
export async function addKnowledgeEntry(
    entry: Omit<KnowledgeEntry, 'id'>
): Promise<string> {
    try {
        const now = new Date().toISOString();
        const entryWithTimestamps = {
            ...entry,
            metadata: {
                ...entry.metadata,
                uploadDate: now,
                lastUpdated: now,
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

        const updatesWithTimestamp = {
            ...updates,
            metadata: {
                ...updates.metadata,
                lastUpdated: now,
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
    categories?: KnowledgeCategory[]
): Promise<KnowledgeEntry[]> {
    try {
        const allEntries = await getAllKnowledge();
        const lowerQuery = searchQuery.toLowerCase();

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

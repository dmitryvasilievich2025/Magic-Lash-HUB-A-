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
} from 'firebase/firestore';
import { KnowledgeEntry, KnowledgeCategory } from '../types/rag';
import { retrieveKnowledge, syncKnowledgeEntry } from './knowledge';

const KNOWLEDGE_COLLECTION = 'knowledgeBase';

export async function addKnowledgeEntry(entry: Omit<KnowledgeEntry, 'id'>): Promise<string> {
  const now = new Date().toISOString();
  const entryWithTimestamps = {
    ...entry,
    metadata: {
      ...entry.metadata,
      uploadDate: entry.metadata?.uploadDate || now,
      lastUpdated: now,
    },
  };

  const docRef = await addDoc(collection(db, KNOWLEDGE_COLLECTION), entryWithTimestamps);
  syncKnowledgeEntry(docRef.id).catch((e) =>
    console.warn('[KB] Не вдалося оновити індекс ARI:', e)
  );
  return docRef.id;
}

export async function getKnowledgeEntry(id: string): Promise<KnowledgeEntry | null> {
  const docRef = doc(db, KNOWLEDGE_COLLECTION, id);
  const docSnap = await getDoc(docRef);
  if (docSnap.exists()) {
    return { id: docSnap.id, ...docSnap.data() } as KnowledgeEntry;
  }
  return null;
}

export async function getAllKnowledge(filters?: {
  category?: KnowledgeCategory;
  tags?: string[];
}): Promise<KnowledgeEntry[]> {
  let q = query(collection(db, KNOWLEDGE_COLLECTION), orderBy('metadata.lastUpdated', 'desc'));
  if (filters?.category) {
    q = query(q, where('category', '==', filters.category));
  }
  const querySnapshot = await getDocs(q);
  const entries: KnowledgeEntry[] = [];

  querySnapshot.forEach((docSnap) => {
    const entry = { id: docSnap.id, ...docSnap.data() } as KnowledgeEntry;
    if (filters?.tags && filters.tags.length > 0) {
      const hasMatchingTag = filters.tags.some((tag) => entry.metadata?.tags?.includes(tag));
      if (hasMatchingTag) entries.push(entry);
    } else {
      entries.push(entry);
    }
  });

  return entries;
}

export async function updateKnowledgeEntry(
  id: string,
  updates: Partial<Omit<KnowledgeEntry, 'id'>>
): Promise<void> {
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
  syncKnowledgeEntry(id).catch((e) => console.warn('[KB] Не вдалося оновити індекс ARI:', e));
}

export async function deleteKnowledgeEntry(id: string): Promise<void> {
  const docRef = doc(db, KNOWLEDGE_COLLECTION, id);
  await deleteDoc(docRef);
  syncKnowledgeEntry(id).catch((e) => console.warn('[KB] Не вдалося оновити індекс ARI:', e));
}

export async function searchKnowledge(
  searchQuery: string,
  categories?: KnowledgeCategory[],
  useSemantic = false
): Promise<KnowledgeEntry[]> {
  const allEntries = await getAllKnowledge();
  const lowerQuery = searchQuery.toLowerCase();

  if (useSemantic && searchQuery.trim()) {
    try {
      const retrieved = await retrieveKnowledge(searchQuery.trim());
      if (retrieved.passages.length === 0) return [];
      const orderMap = new Map<string, number>();
      retrieved.passages.forEach((p, idx) => {
        if (!orderMap.has(p.entryId)) orderMap.set(p.entryId, idx);
      });
      return allEntries
        .filter((e) => orderMap.has(e.id))
        .filter((e) => !categories?.length || categories.includes(e.category))
        .sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999));
    } catch (e) {
      console.warn('[KB] Semantic search fallback to text:', e);
    }
  }

  return allEntries.filter((entry) => {
    if (categories && categories.length > 0 && !categories.includes(entry.category)) {
      return false;
    }
    const matchesTitle = entry.title.toLowerCase().includes(lowerQuery);
    const matchesContent = entry.content.toLowerCase().includes(lowerQuery);
    const matchesTags = (entry.metadata?.tags || []).some((tag) =>
      tag.toLowerCase().includes(lowerQuery)
    );
    return matchesTitle || matchesContent || matchesTags;
  });
}

export function subscribeToKnowledge(callback: (entries: KnowledgeEntry[]) => void): () => void {
  const q = query(collection(db, KNOWLEDGE_COLLECTION), orderBy('metadata.lastUpdated', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const entries: KnowledgeEntry[] = [];
      snapshot.forEach((docSnap) => {
        entries.push({ id: docSnap.id, ...docSnap.data() } as KnowledgeEntry);
      });
      callback(entries);
    },
    (error) => {
      console.error('Error in knowledge subscription:', error);
      callback([]);
    }
  );
}

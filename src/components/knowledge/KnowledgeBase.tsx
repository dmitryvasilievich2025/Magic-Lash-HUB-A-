
import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Database, Loader2 } from 'lucide-react';
import { KnowledgeEntry, KnowledgeCategory } from '../../types/rag';
import { Language } from '../../types';
import {
    subscribeToKnowledge,
    deleteKnowledgeEntry,
    addKnowledgeEntry,
    updateKnowledgeEntry,
    searchKnowledge,
} from '../../services/ragService';
import KnowledgeItem from './KnowledgeItem';
import KnowledgeEditor from './KnowledgeEditor';
import KnowledgeSearch from './KnowledgeSearch';
import KnowledgeViewer from './KnowledgeViewer';

interface Props {
    lang: Language;
}

const KnowledgeBase: React.FC<Props> = ({ lang }) => {
    const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [editingEntry, setEditingEntry] = useState<KnowledgeEntry | null>(null);
    const [viewingEntry, setViewingEntry] = useState<KnowledgeEntry | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategories, setSelectedCategories] = useState<KnowledgeCategory[]>([]);
    const [useSemantic, setUseSemantic] = useState(false);
    const [semanticResults, setSemanticResults] = useState<KnowledgeEntry[] | null>(null);
    const [isSearchingSemantic, setIsSearchingSemantic] = useState(false);

    useEffect(() => {
        const unsubscribe = subscribeToKnowledge((fetchedEntries) => {
            setEntries(fetchedEntries);
            setIsLoading(false);
        });

        return () => unsubscribe();
    }, []);

    useEffect(() => {
        if (useSemantic && searchQuery.trim()) {
            setIsSearchingSemantic(true);
            searchKnowledge(searchQuery, selectedCategories, true)
                .then(results => {
                    setSemanticResults(results);
                    setIsSearchingSemantic(false);
                })
                .catch(err => {
                    console.error("Semantic search error:", err);
                    setIsSearchingSemantic(false);
                    setSemanticResults(null);
                });
        } else {
            setSemanticResults(null);
        }
    }, [useSemantic, searchQuery, selectedCategories]);

    const filteredEntries = useMemo(() => {
        if (useSemantic && semanticResults !== null) {
            return semanticResults;
        }

        let filtered = entries;

        // Category filter
        if (selectedCategories.length > 0) {
            filtered = filtered.filter((entry) =>
                selectedCategories.includes(entry.category)
            );
        }

        // Search filter
        if (searchQuery.trim()) {
            const lowerQuery = searchQuery.toLowerCase();
            filtered = filtered.filter(
                (entry) =>
                    entry.title.toLowerCase().includes(lowerQuery) ||
                    entry.content.toLowerCase().includes(lowerQuery) ||
                    entry.metadata.tags.some((tag) =>
                        tag.toLowerCase().includes(lowerQuery)
                    )
            );
        }

        return filtered;
    }, [entries, selectedCategories, searchQuery, useSemantic, semanticResults]);

    const handleAddNew = () => {
        setEditingEntry(null);
        setIsEditorOpen(true);
    };

    const handleEdit = (entry: KnowledgeEntry) => {
        setEditingEntry(entry);
        setIsEditorOpen(true);
    };

    const handleDelete = async (id: string) => {
        if (window.confirm(lang === 'uk' ? 'Видалити цей запис?' : 'Delete this entry?')) {
            try {
                await deleteKnowledgeEntry(id);
            } catch (error) {
                console.error('Error deleting entry:', error);
                alert(lang === 'uk' ? 'Помилка видалення' : 'Error deleting entry');
            }
        }
    };

    const handleSave = async (entry: Omit<KnowledgeEntry, 'id'>) => {
        try {
            if (editingEntry) {
                await updateKnowledgeEntry(editingEntry.id, entry);
            } else {
                await addKnowledgeEntry(entry);
            }
            setIsEditorOpen(false);
            setEditingEntry(null);
        } catch (error) {
            console.error('Error saving entry:', error);
            alert(lang === 'uk' ? 'Помилка збереження' : 'Error saving entry');
        }
    };

    const t = {
        title: lang === 'uk' ? 'База Знань' : 'Knowledge Base',
        addNew: lang === 'uk' ? 'Додати Запис' : 'Add Entry',
        empty: lang === 'uk' ? 'База знань порожня' : 'Knowledge base is empty',
        emptyDesc: lang === 'uk' ? 'Додайте перший запис для початку' : 'Add your first entry to get started',
        loading: lang === 'uk' ? 'Завантаження...' : 'Loading...',
    };

    if (isLoading) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center bg-[#0A0C10]">
                <Loader2 className="animate-spin text-purple-500" size={40} />
                <p className="mt-4 text-[10px] font-black uppercase text-gray-500 tracking-widest">
                    {t.loading}
                </p>
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col bg-[#0A0C10] overflow-hidden">
            {/* Header */}
            <div className="flex-shrink-0 border-b border-[#1F232B] bg-[#12141C] px-8 py-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-purple-500/10 rounded-2xl flex items-center justify-center">
                            <Database className="text-purple-500" size={24} />
                        </div>
                        <div>
                            <h1 className="text-2xl font-black text-white uppercase tracking-tight">
                                {t.title}
                            </h1>
                            <p className="text-xs text-gray-500 font-bold uppercase tracking-widest mt-1">
                                {filteredEntries.length} {lang === 'uk' ? 'записів' : 'entries'}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={handleAddNew}
                        className="px-6 py-3 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-xl text-[10px] font-black uppercase text-white tracking-widest hover:opacity-90 transition-all flex items-center gap-2"
                    >
                        <Plus size={16} />
                        {t.addNew}
                    </button>
                </div>

                {/* Search and Filters */}
                <div className="mt-6">
                    <KnowledgeSearch
                        lang={lang}
                        searchQuery={searchQuery}
                        setSearchQuery={setSearchQuery}
                        selectedCategories={selectedCategories}
                        setSelectedCategories={setSelectedCategories}
                        useSemantic={useSemantic}
                        setUseSemantic={setUseSemantic}
                    />
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-8">
                {isSearchingSemantic ? (
                    <div className="flex flex-col items-center justify-center p-12 space-y-4">
                        <Loader2 className="animate-spin text-purple-500" size={32} />
                        <p className="text-[10px] font-black uppercase text-gray-500 tracking-widest italic">
                            {lang === 'uk' ? 'Шукаємо за змістом...' : 'Searching by meaning...'}
                        </p>
                    </div>
                ) : filteredEntries.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full space-y-6">
                        <div className="w-20 h-20 bg-purple-500/10 rounded-3xl flex items-center justify-center text-purple-500">
                            <Database size={40} />
                        </div>
                        <div className="text-center">
                            <p className="text-xl font-black text-white uppercase">{t.empty}</p>
                            <p className="text-gray-500 text-xs mt-1 uppercase font-bold tracking-widest">
                                {t.emptyDesc}
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredEntries.map((entry) => (
                            <KnowledgeItem
                                key={entry.id}
                                entry={entry}
                                lang={lang}
                                onEdit={handleEdit}
                                onDelete={handleDelete}
                                onView={setViewingEntry}
                            />
                        ))}
                    </div>
                )}
            </div>

            {/* Editor Modal */}
            {isEditorOpen && (
                <KnowledgeEditor
                    lang={lang}
                    entry={editingEntry}
                    onSave={handleSave}
                    onCancel={() => {
                        setIsEditorOpen(false);
                        setEditingEntry(null);
                    }}
                />
            )}
            {/* Viewer Modal */}
            {viewingEntry && (
                <KnowledgeViewer
                    lang={lang}
                    entry={viewingEntry}
                    onClose={() => setViewingEntry(null)}
                />
            )}
        </div>
    );
};

export default KnowledgeBase;

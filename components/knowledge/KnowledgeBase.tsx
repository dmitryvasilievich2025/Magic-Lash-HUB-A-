import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Database, Loader2, HelpCircle, Sparkles, RefreshCw, BookOpen } from 'lucide-react';
import { KnowledgeEntry, KnowledgeCategory } from '../../types/rag';
import { Language, UserRole } from '../../types';
import {
  subscribeToKnowledge,
  deleteKnowledgeEntry,
  addKnowledgeEntry,
  updateKnowledgeEntry,
  searchKnowledge,
} from '../../services/ragService';
import {
  KbDayStats,
  KbGap,
  groundedShare,
  reindexKnowledge,
  subscribeToGaps,
  subscribeToKbStats,
} from '../../services/knowledge';
import KnowledgeItem from './KnowledgeItem';
import KnowledgeEditor from './KnowledgeEditor';
import KnowledgeSearch from './KnowledgeSearch';
import KnowledgeViewer from './KnowledgeViewer';
import MaterialImporter from './MaterialImporter';
import GapsInbox from '../GapsInbox';

export type KnowledgeSubTab = 'entries' | 'gaps' | 'import';

interface Props {
  lang: Language;
  role?: UserRole;
  initialTab?: KnowledgeSubTab;
}

const KnowledgeBase: React.FC<Props> = ({ lang, role = 'specialist', initialTab = 'entries' }) => {
  const [subTab, setSubTab] = useState<KnowledgeSubTab>(initialTab);
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [openGaps, setOpenGaps] = useState<KbGap[]>([]);
  const [stats, setStats] = useState<KbDayStats[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<KnowledgeEntry | null>(null);
  const [viewingEntry, setViewingEntry] = useState<KnowledgeEntry | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<KnowledgeCategory[]>([]);
  const [useSemantic, setUseSemantic] = useState(false);
  const [semanticResults, setSemanticResults] = useState<KnowledgeEntry[] | null>(null);
  const [isSearchingSemantic, setIsSearchingSemantic] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [confirmReindex, setConfirmReindex] = useState(false);
  const [reindexing, setReindexing] = useState(false);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const unsubscribe = subscribeToKnowledge((fetchedEntries) => {
      setEntries(fetchedEntries);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => subscribeToGaps('open', setOpenGaps), []);
  useEffect(() => subscribeToKbStats(7, setStats), []);

  useEffect(() => {
    if (useSemantic && searchQuery.trim()) {
      setIsSearchingSemantic(true);
      searchKnowledge(searchQuery, selectedCategories, true)
        .then((results) => {
          setSemanticResults(results);
          setIsSearchingSemantic(false);
        })
        .catch(() => {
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
    if (selectedCategories.length > 0) {
      filtered = filtered.filter((entry) => selectedCategories.includes(entry.category));
    }

    if (searchQuery.trim()) {
      const lowerQuery = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (entry) =>
          entry.title.toLowerCase().includes(lowerQuery) ||
          entry.content.toLowerCase().includes(lowerQuery) ||
          (entry.metadata?.tags || []).some((tag) => tag.toLowerCase().includes(lowerQuery))
      );
    }

    return filtered;
  }, [entries, selectedCategories, searchQuery, useSemantic, semanticResults]);

  const { total: weeklyTotal, share: weeklyShare } = useMemo(() => groundedShare(stats), [stats]);

  const handleAddNew = () => {
    setEditingEntry(null);
    setStatusError('');
    setIsEditorOpen(true);
  };

  const handleEdit = (entry: KnowledgeEntry) => {
    setEditingEntry(entry);
    setStatusError('');
    setIsEditorOpen(true);
  };

  const handleDelete = async (id: string) => {
    setStatusError('');
    try {
      await deleteKnowledgeEntry(id);
    } catch (error: any) {
      setStatusError(
        error?.message || (lang === 'uk' ? 'Помилка видалення' : 'Error deleting entry')
      );
    }
  };

  const handleSave = async (entry: Omit<KnowledgeEntry, 'id'>) => {
    setStatusError('');
    try {
      if (editingEntry) {
        await updateKnowledgeEntry(editingEntry.id, entry);
      } else {
        await addKnowledgeEntry(entry);
      }
      setIsEditorOpen(false);
      setEditingEntry(null);
    } catch (error: any) {
      setStatusError(
        error?.message || (lang === 'uk' ? 'Помилка збереження' : 'Error saving entry')
      );
    }
  };

  const handleReindex = async () => {
    setReindexing(true);
    setStatusError('');
    setStatusNotice('');
    setConfirmReindex(false);
    try {
      const r = await reindexKnowledge();
      setStatusNotice(
        lang === 'en'
          ? `Reindexed: ${r.entries} entries, ${r.chunks} chunks${r.failed.length ? `, failed: ${r.failed.length}` : ''}.`
          : `Переіндексовано: записів ${r.entries}, фрагментів ${r.chunks}${r.failed.length ? `, не вдалося: ${r.failed.length}` : ''}.`
      );
    } catch (e: any) {
      setStatusError(
        e?.message || (lang === 'en' ? 'Reindex failed.' : 'Не вдалося переіндексувати базу знань.')
      );
    } finally {
      setReindexing(false);
    }
  };

  const isEn = lang === 'en';

  const t = {
    eyebrow: isEn ? 'ARI Knowledge & Questions' : 'База знань та навчання ARI',
    title: isEn ? 'Knowledge Base ARI' : 'База знань ARI',
    subtitle: isEn
      ? 'Verified materials, material import, and unanswered questions that become ARI knowledge.'
      : 'Перевірені матеріали, імпорт джерел і питання без відповіді, які одразу навчають ARI.',
    addNew: isEn ? 'Add Entry' : 'Додати запис',
    empty: isEn ? 'Knowledge base is empty' : 'База знань порожня',
    emptyDesc: isEn
      ? 'Add an entry, import materials, or answer pending ARI questions.'
      : 'Додайте запис вручну, імпортуйте матеріали або відповідайте на питання ARI.',
    loading: isEn ? 'Loading…' : 'Завантаження…',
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
    <div className="flex-1 min-h-0 flex flex-col bg-[#0A0C10] overflow-hidden">
      {/* Unified Header */}
      <div className="flex-shrink-0 border-b border-[#1F232B] bg-[#12141C] px-6 md:px-8 pt-6 pb-5 space-y-5">
        <div className="max-w-6xl mx-auto space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-12 h-12 bg-purple-500/10 border border-purple-500/20 rounded-2xl flex items-center justify-center shrink-0">
                <Database className="text-purple-400" size={22} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-purple-400">
                  {t.eyebrow}
                </p>
                <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight mt-0.5">
                  {t.title}
                </h1>
                <p className="text-xs text-gray-400 mt-1 max-w-2xl leading-relaxed">
                  {t.subtitle}
                </p>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-400 mt-2.5 tabular-nums">
                  <span>
                    <strong className="text-white">{entries.length}</strong>{' '}
                    {isEn ? 'entries' : 'записів'}
                  </span>
                  <span className="text-gray-600" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    <strong className={openGaps.length > 0 ? 'text-amber-300' : 'text-white'}>
                      {openGaps.length}
                    </strong>{' '}
                    {isEn ? 'pending questions' : 'питань без відповіді'}
                  </span>
                  <span className="text-gray-600" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    {isEn ? '7d grounding:' : 'опора за 7 дн.:'}{' '}
                    <strong className="text-emerald-400">
                      {weeklyTotal > 0 ? `${weeklyShare}%` : '—'}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {role === 'admin' &&
                (confirmReindex ? (
                  <div className="flex items-center gap-2 bg-[#0A0C10] border border-amber-500/30 rounded-xl px-3 py-2">
                    <span className="text-xs text-amber-200 whitespace-nowrap">
                      {isEn ? 'Reindex KB?' : 'Переіндексувати базу?'}
                    </span>
                    <button
                      type="button"
                      onClick={handleReindex}
                      disabled={reindexing}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 text-black text-[11px] font-bold whitespace-nowrap"
                    >
                      {isEn ? 'Yes' : 'Так'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReindex(false)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 text-gray-200 text-[11px] font-semibold whitespace-nowrap"
                    >
                      {isEn ? 'No' : 'Ні'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReindex(true)}
                    disabled={reindexing}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#1F232B] bg-[#0A0C10] text-gray-300 hover:text-white hover:border-white/20 text-xs font-bold uppercase tracking-wider disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {reindexing ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <RefreshCw size={14} />
                    )}
                    <span>{isEn ? 'Reindex' : 'Переіндексувати'}</span>
                  </button>
                ))}

              <button
                type="button"
                onClick={handleAddNew}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-purple-600 hover:bg-purple-500 rounded-xl text-xs font-bold uppercase text-white tracking-wider transition-colors whitespace-nowrap shrink-0 shadow-lg shadow-purple-600/20"
              >
                <Plus size={15} />
                <span>{t.addNew}</span>
              </button>
            </div>
          </div>

          {/* Unified Workspace Tabs */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSubTab('entries')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                subTab === 'entries'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-[#0A0C10] border border-[#1F232B] text-gray-300 hover:text-white'
              }`}
            >
              <BookOpen size={13} />
              <span>{isEn ? 'Knowledge Entries' : 'Матеріали бази'}</span>
              <span className="text-[11px] opacity-80 tabular-nums">({entries.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('gaps')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                subTab === 'gaps'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-[#0A0C10] border border-[#1F232B] text-gray-300 hover:text-white'
              }`}
            >
              <HelpCircle size={13} />
              <span>{isEn ? 'ARI Questions' : 'Питання ARI'}</span>
              {openGaps.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-black tabular-nums leading-none">
                  {openGaps.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSubTab('import')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                subTab === 'import'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-[#0A0C10] border border-[#1F232B] text-gray-300 hover:text-white'
              }`}
            >
              <Sparkles size={13} />
              <span>{isEn ? 'Import Materials' : 'Імпорт матеріалів'}</span>
            </button>
          </div>

          {subTab === 'entries' && (
            <KnowledgeSearch
              lang={lang}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              selectedCategories={selectedCategories}
              setSelectedCategories={setSelectedCategories}
              useSemantic={useSemantic}
              setUseSemantic={setUseSemantic}
            />
          )}
        </div>
      </div>

      {/* Notices / Errors */}
      {(statusNotice || statusError) && (
        <div className="px-6 md:px-8 pt-4">
          <div className="max-w-6xl mx-auto space-y-2">
            {statusNotice && (
              <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3">
                {statusNotice}
              </p>
            )}
            {statusError && (
              <p
                role="alert"
                className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3"
              >
                {statusError}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Main Content Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 md:px-8 py-6 md:py-8 custom-scrollbar">
        <div className="max-w-6xl mx-auto h-full">
          {subTab === 'entries' && (
            <>
              {isSearchingSemantic ? (
                <div className="flex flex-col items-center justify-center p-12 space-y-4">
                  <Loader2 className="animate-spin text-purple-500" size={32} />
                  <p className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                    {isEn ? 'Searching by meaning…' : 'Шукаємо за змістом…'}
                  </p>
                </div>
              ) : filteredEntries.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 space-y-5 text-center">
                  <div className="w-16 h-16 bg-purple-500/10 rounded-2xl flex items-center justify-center text-purple-400">
                    <Database size={32} />
                  </div>
                  <div>
                    <p className="text-lg font-black text-white uppercase">{t.empty}</p>
                    <p className="text-gray-400 text-xs mt-1 max-w-md">{t.emptyDesc}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleAddNew}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold uppercase tracking-wider"
                    >
                      {t.addNew}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubTab('import')}
                      className="px-4 py-2 rounded-xl border border-[#1F232B] bg-[#12141C] text-gray-200 hover:text-white text-xs font-bold uppercase tracking-wider"
                    >
                      {isEn ? 'Import Materials' : 'Імпорт матеріалів'}
                    </button>
                    {openGaps.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSubTab('gaps')}
                        className="px-4 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs font-bold uppercase tracking-wider"
                      >
                        {isEn ? `Answer Questions (${openGaps.length})` : `Відповісти на питання (${openGaps.length})`}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pb-8">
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
            </>
          )}

          {subTab === 'gaps' && (
            <GapsInbox
              role={role}
              lang={lang}
              embedded
              onAnswered={() =>
                setStatusNotice(
                  isEn
                    ? 'Answer added to Knowledge Base and sent to the student.'
                    : 'Відповідь додано до Бази знань і надіслано студенту.'
                )
              }
            />
          )}

          {subTab === 'import' && (
            <div className="max-w-4xl">
              <MaterialImporter
                lang={lang}
                embedded
                onSaved={() =>
                  setStatusNotice(
                    isEn
                      ? 'Material processed. You can inspect it in Knowledge Entries.'
                      : 'Матеріал збережено. Запис уже доступний у вкладці «Матеріали бази».'
                  )
                }
              />
            </div>
          )}
        </div>
      </div>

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
      {viewingEntry && (
        <KnowledgeViewer lang={lang} entry={viewingEntry} onClose={() => setViewingEntry(null)} />
      )}
    </div>
  );
};

export default KnowledgeBase;

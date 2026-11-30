import React, { useState } from 'react';
import { Edit2, Trash2, Calendar, Tag, FileText, Music, Video, Youtube, ExternalLink, Download } from 'lucide-react';
import { KnowledgeEntry, KnowledgeType } from '../../types/rag';
import { Language } from '../../types';

interface Props {
  entry: KnowledgeEntry;
  lang: Language;
  onEdit: (entry: KnowledgeEntry) => void;
  onDelete: (id: string) => void;
  onView: (entry: KnowledgeEntry) => void;
}

const categoryLabels: Record<string, { uk: string; en: string }> = {
  company: { uk: 'Компанія', en: 'Company' },
  services: { uk: 'Послуги', en: 'Services' },
  products: { uk: 'Продукти', en: 'Products' },
  techniques: { uk: 'Техніки', en: 'Techniques' },
  brands: { uk: 'Бренди', en: 'Brands' },
  faq: { uk: 'FAQ', en: 'FAQ' },
  prices: { uk: 'Ціни', en: 'Prices' },
  clients: { uk: 'Клієнти', en: 'Clients' },
  students: { uk: 'Студенти', en: 'Students' },
  finance: { uk: 'Фінанси', en: 'Finance' },
  employees: { uk: 'Співробітники', en: 'Employees' },
};

const KnowledgeItem: React.FC<Props> = ({ entry, lang, onEdit, onDelete, onView }) => {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString(lang === 'en' ? 'en-US' : 'uk-UA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const truncateContent = (text: string, maxLength = 150) => {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  };

  const renderTypeIcon = (type: KnowledgeType, size = 16) => {
    switch (type) {
      case 'pdf':
        return <FileText size={size} className="text-red-400" />;
      case 'audio':
        return <Music size={size} className="text-blue-400" />;
      case 'video':
        return <Video size={size} className="text-purple-400" />;
      case 'youtube':
        return <Youtube size={size} className="text-red-500" />;
      default:
        return <FileText size={size} className="text-gray-400" />;
    }
  };

  const getMediaUrl = () => {
    if (entry.type === 'youtube') return entry.metadata?.sourceUrl;
    return entry.rawData?.pdfUrl || entry.rawData?.audioUrl || entry.rawData?.videoUrl;
  };

  const mediaUrl = getMediaUrl();
  const catLabel = categoryLabels[entry.category]?.[lang] || entry.category;
  const tags = entry.metadata?.tags || [];

  return (
    <div
      onClick={() => onView(entry)}
      className="bg-[#12141C] border border-[#1F232B] rounded-2xl p-6 space-y-4 shadow-lg group hover:border-purple-500/30 transition-all cursor-pointer relative flex flex-col justify-between"
    >
      <div>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5 text-[10px] font-black uppercase text-gray-500 tracking-widest">
              {renderTypeIcon(entry.type)}
              <span>{entry.type}</span>
              <span>·</span>
              <span className="text-purple-400">{catLabel}</span>
              {entry.visibility && (
                <>
                  <span>·</span>
                  <span>{entry.visibility}</span>
                </>
              )}
            </div>
            <h3 className="text-lg font-black text-white uppercase tracking-tight truncate">
              {entry.title}
            </h3>
          </div>

          <div
            className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {confirmingDelete ? (
              <div className="flex items-center gap-1 bg-[#0A0C10] border border-red-500/30 rounded-xl px-2 py-1">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingDelete(false);
                    onDelete(entry.id);
                  }}
                  className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-black uppercase"
                >
                  {lang === 'uk' ? 'Так' : 'Yes'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="px-2 py-1 rounded-lg bg-white/10 text-gray-300 text-[10px] font-black uppercase"
                >
                  {lang === 'uk' ? 'Ні' : 'No'}
                </button>
              </div>
            ) : (
              <>
                {mediaUrl && (
                  <a
                    href={mediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 text-gray-500 hover:text-blue-400 hover:bg-blue-400/10 rounded-xl transition-all"
                    title={lang === 'uk' ? 'Переглянути оригінал' : 'View Original'}
                  >
                    {entry.type === 'youtube' ? <ExternalLink size={16} /> : <Download size={16} />}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onEdit(entry)}
                  className="p-2 text-gray-500 hover:text-purple-400 hover:bg-purple-500/10 rounded-xl transition-all"
                  title={lang === 'uk' ? 'Редагувати' : 'Edit'}
                  aria-label={lang === 'uk' ? 'Редагувати' : 'Edit'}
                >
                  <Edit2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="p-2 text-gray-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all"
                  title={lang === 'uk' ? 'Видалити' : 'Delete'}
                  aria-label={lang === 'uk' ? 'Видалити' : 'Delete'}
                >
                  <Trash2 size={16} />
                </button>
              </>
            )}
          </div>
        </div>

        <p className="text-sm text-gray-400 leading-relaxed mt-3">{truncateContent(entry.content)}</p>
      </div>

      <div className="space-y-3">
        {tags.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <Tag size={13} className="text-gray-600" />
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              {tags.slice(0, 4).join(' · ')}
              {tags.length > 4 ? ` · +${tags.length - 4}` : ''}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2 pt-2 border-t border-[#1F232B]">
          <Calendar size={12} className="text-gray-600" />
          <span className="text-[10px] font-bold text-gray-600 uppercase tracking-wider tabular-nums">
            {formatDate(entry.metadata?.lastUpdated || new Date().toISOString())}
          </span>
        </div>
      </div>
    </div>
  );
};

export default KnowledgeItem;

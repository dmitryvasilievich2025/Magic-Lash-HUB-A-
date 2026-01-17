
import React from 'react';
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

const categoryColors: Record<string, string> = {
    company: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    services: 'bg-green-500/20 text-green-400 border-green-500/30',
    products: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    techniques: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
    brands: 'bg-pink-500/20 text-pink-400 border-pink-500/30',
    faq: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
    prices: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    clients: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
    students: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30',
    finance: 'bg-red-500/20 text-red-400 border-red-500/30',
    employees: 'bg-violet-500/20 text-violet-400 border-violet-500/30',
};

const categoryLabels: Record<string, { uk: string; en: string; tr: string }> = {
    company: { uk: 'Компанія', en: 'Company', tr: 'Şirket' },
    services: { uk: 'Послуги', en: 'Services', tr: 'Hizmetler' },
    products: { uk: 'Продукти', en: 'Products', tr: 'Ürünler' },
    techniques: { uk: 'Техніки', en: 'Techniques', tr: 'Teknikler' },
    brands: { uk: 'Бренди', en: 'Brands', tr: 'Markalar' },
    faq: { uk: 'FAQ', en: 'FAQ', tr: 'SSS' },
    prices: { uk: 'Ціни', en: 'Prices', tr: 'Fiyatlar' },
    clients: { uk: 'Клієнти', en: 'Clients', tr: 'Müşteriler' },
    students: { uk: 'Студенти', en: 'Students', tr: 'Öğrenciler' },
    finance: { uk: 'Фінанси', en: 'Finance', tr: 'Finans' },
    employees: { uk: 'Співробітники', en: 'Employees', tr: 'Çalışanlar' },
};

const KnowledgeItem: React.FC<Props> = ({ entry, lang, onEdit, onDelete, onView }) => {
    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        let locale = 'uk-UA';
        if (lang === 'en') locale = 'en-US';
        if (lang === 'tr') locale = 'tr-TR';

        return date.toLocaleDateString(locale, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    };

    const truncateContent = (text: string, maxLength: number = 150) => {
        if (text.length <= maxLength) return text;
        return text.substring(0, maxLength) + '...';
    };

    const renderTypeIcon = (type: KnowledgeType, size = 16) => {
        switch (type) {
            case 'text': return <FileText size={size} />;
            case 'pdf': return <FileText size={size} className="text-red-400" />;
            case 'audio': return <Music size={size} className="text-blue-400" />;
            case 'video': return <Video size={size} className="text-purple-400" />;
            case 'youtube': return <Youtube size={size} className="text-red-500" />;
            default: return <FileText size={size} />;
        }
    };

    const getMediaUrl = () => {
        if (entry.type === 'youtube') return entry.metadata.sourceUrl;
        return entry.rawData?.pdfUrl || entry.rawData?.audioUrl || entry.rawData?.videoUrl;
    };

    const mediaUrl = getMediaUrl();

    return (
        <div
            onClick={() => onView(entry)}
            className="bg-[#12141C] border border-[#1F232B] rounded-3xl p-6 space-y-4 shadow-lg group hover:border-purple-500/20 transition-all cursor-pointer relative"
        >
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                        {renderTypeIcon(entry.type)}
                        <span className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                            {entry.type}
                        </span>
                    </div>
                    <h3 className="text-lg font-black text-white uppercase tracking-tight truncate">
                        {entry.title}
                    </h3>
                    <div className="flex items-center gap-2 mt-2">
                        <span
                            className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${categoryColors[entry.category] || 'bg-gray-500/20 text-gray-400 border-gray-500/30'
                                }`}
                        >
                            {categoryLabels[entry.category]?.[lang as keyof typeof categoryLabels[string]] || entry.category}
                        </span>
                    </div>
                </div>
                <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                    {mediaUrl && (
                        <a
                            href={mediaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 text-gray-600 hover:text-blue-400 hover:bg-blue-400/10 rounded-xl transition-all"
                            title={lang === 'uk' ? 'Переглянути оригінал' : 'View Original'}
                        >
                            {entry.type === 'youtube' ? <ExternalLink size={16} /> : <Download size={16} />}
                        </a>
                    )}
                    <button
                        onClick={() => onEdit(entry)}
                        className="p-2 text-gray-600 hover:text-purple-500 hover:bg-purple-500/10 rounded-xl transition-all"
                        title={lang === 'uk' ? 'Редагувати' : 'Edit'}
                        aria-label={lang === 'uk' ? 'Редагувати' : 'Edit'}
                    >
                        <Edit2 size={16} />
                    </button>
                    <button
                        onClick={() => onDelete(entry.id)}
                        className="p-2 text-gray-600 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all"
                        title={lang === 'uk' ? 'Видалити' : 'Delete'}
                        aria-label={lang === 'uk' ? 'Видалити' : 'Delete'}
                    >
                        <Trash2 size={16} />
                    </button>
                </div>
            </div>

            {/* Content Preview */}
            <p className="text-sm text-gray-400 leading-relaxed">
                {truncateContent(entry.content)}
            </p>

            {/* Tags */}
            {entry.metadata.tags.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                    <Tag size={14} className="text-gray-600" />
                    {entry.metadata.tags.slice(0, 3).map((tag, index) => (
                        <span
                            key={index}
                            className="px-2 py-1 bg-[#0A0C10] border border-[#1F232B] rounded-lg text-[9px] font-bold text-gray-500 uppercase tracking-wider"
                        >
                            {tag}
                        </span>
                    ))}
                    {entry.metadata.tags.length > 3 && (
                        <span className="text-[9px] font-bold text-gray-600 uppercase">
                            +{entry.metadata.tags.length - 3}
                        </span>
                    )}
                </div>
            )}

            {/* Footer */}
            <div className="flex items-center gap-2 pt-2 border-t border-[#1F232B]">
                <Calendar size={12} className="text-gray-600" />
                <span className="text-[9px] font-bold text-gray-600 uppercase tracking-wider">
                    {formatDate(entry.metadata.lastUpdated)}
                </span>
            </div>
        </div>
    );
};

export default KnowledgeItem;

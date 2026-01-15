
import React from 'react';
import { Edit2, Trash2, Calendar, Tag } from 'lucide-react';
import { KnowledgeEntry } from '../../types/rag';

interface Props {
    entry: KnowledgeEntry;
    lang: 'uk' | 'en';
    onEdit: (entry: KnowledgeEntry) => void;
    onDelete: (id: string) => void;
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

const KnowledgeItem: React.FC<Props> = ({ entry, lang, onEdit, onDelete }) => {
    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleDateString(lang === 'uk' ? 'uk-UA' : 'en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    };

    const truncateContent = (text: string, maxLength: number = 150) => {
        if (text.length <= maxLength) return text;
        return text.substring(0, maxLength) + '...';
    };

    return (
        <div className="bg-[#12141C] border border-[#1F232B] rounded-3xl p-6 space-y-4 shadow-lg group hover:border-purple-500/20 transition-all">
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-black text-white uppercase tracking-tight truncate">
                        {entry.title}
                    </h3>
                    <div className="flex items-center gap-2 mt-2">
                        <span
                            className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${categoryColors[entry.category] || 'bg-gray-500/20 text-gray-400 border-gray-500/30'
                                }`}
                        >
                            {categoryLabels[entry.category]?.[lang] || entry.category}
                        </span>
                    </div>
                </div>
                <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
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

import React, { useState, useEffect } from 'react';
import { Search, X, Filter, Sparkles } from 'lucide-react';
import { KnowledgeCategory } from '../../types/rag';
import { Language } from '../../types';

interface Props {
    lang: Language;
    searchQuery: string;
    setSearchQuery: (query: string) => void;
    selectedCategories: KnowledgeCategory[];
    setSelectedCategories: (categories: KnowledgeCategory[]) => void;
    useSemantic: boolean;
    setUseSemantic: (value: boolean) => void;
}

const categories: KnowledgeCategory[] = [
    'company',
    'services',
    'products',
    'techniques',
    'brands',
    'faq',
    'prices',
    'clients',
    'students',
    'finance',
    'employees',
];

const categoryLabels: Record<KnowledgeCategory, { uk: string; en: string; tr: string }> = {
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

const KnowledgeSearch: React.FC<Props> = ({
    lang,
    searchQuery,
    setSearchQuery,
    selectedCategories,
    setSelectedCategories,
    useSemantic,
    setUseSemantic,
}) => {
    const [debouncedQuery, setDebouncedQuery] = useState(searchQuery);
    const [showCategoryFilter, setShowCategoryFilter] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSearchQuery(debouncedQuery);
        }, 300);

        return () => clearTimeout(timer);
    }, [debouncedQuery, setSearchQuery]);

    const toggleCategory = (category: KnowledgeCategory) => {
        if (selectedCategories.includes(category)) {
            setSelectedCategories(selectedCategories.filter((c) => c !== category));
        } else {
            setSelectedCategories([...selectedCategories, category]);
        }
    };

    const clearAllFilters = () => {
        setDebouncedQuery('');
        setSearchQuery('');
        setSelectedCategories([]);
    };

    const t = {
        search: lang === 'uk' ? 'Пошук...' : lang === 'tr' ? 'Ara...' : 'Search...',
        filter: lang === 'uk' ? 'Фільтр' : lang === 'tr' ? 'Filtre' : 'Filter',
        clearAll: lang === 'uk' ? 'Очистити все' : lang === 'tr' ? 'Temizle' : 'Clear all',
        semanticSearch: lang === 'uk' ? 'AI Пошук' : lang === 'tr' ? 'AI Arama' : 'AI Search',
        semanticTooltip: lang === 'uk' ? 'Пошук за сенсом (AI)' : lang === 'tr' ? 'Anlamsal arama (AI)' : 'Semantic search (AI)',
    };

    return (
        <div className="space-y-4">
            {/* Search Bar */}
            <div className="flex items-center gap-4">
                <div className="flex-1 relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" size={18} />
                    <input
                        type="text"
                        value={debouncedQuery}
                        onChange={(e) => setDebouncedQuery(e.target.value)}
                        placeholder={t.search}
                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl pl-12 pr-4 py-3 text-sm font-bold text-white outline-none focus:border-purple-500/50 transition-all"
                    />
                    {debouncedQuery && (
                        <button
                            onClick={() => {
                                setDebouncedQuery('');
                                setSearchQuery('');
                            }}
                            className="absolute right-12 top-1/2 -translate-y-1/2 text-gray-600 hover:text-white transition-colors"
                            title={lang === 'uk' ? 'Очистити' : 'Clear'}
                            aria-label={lang === 'uk' ? 'Очистити пошук' : 'Clear search'}
                        >
                            <X size={18} />
                        </button>
                    )}
                    <button
                        onClick={() => setUseSemantic(!useSemantic)}
                        className={`absolute right-4 top-1/2 -translate-y-1/2 transition-all p-1.5 rounded-lg ${useSemantic
                            ? 'text-purple-400 bg-purple-500/20'
                            : 'text-gray-600 hover:text-gray-400'
                            }`}
                        title={t.semanticTooltip}
                    >
                        <Sparkles size={18} />
                    </button>
                </div>

                <button
                    onClick={() => setShowCategoryFilter(!showCategoryFilter)}
                    className={`px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${selectedCategories.length > 0
                        ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                        : 'bg-[#0A0C10] text-gray-400 border border-[#1F232B] hover:border-white/10'
                        }`}
                >
                    <Filter size={16} />
                    {t.filter}
                    {selectedCategories.length > 0 && (
                        <span className="ml-1 px-2 py-0.5 bg-purple-500 text-white rounded-full text-[8px]">
                            {selectedCategories.length}
                        </span>
                    )}
                </button>
            </div>

            {/* Category Filter Dropdown */}
            {showCategoryFilter && (
                <div className="bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2">
                        {categories.map((category) => (
                            <button
                                key={category}
                                onClick={() => toggleCategory(category)}
                                className={`px-3 py-2 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all ${selectedCategories.includes(category)
                                    ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                                    : 'bg-[#12141C] text-gray-500 border border-[#1F232B] hover:border-white/10'
                                    }`}
                            >
                                {categoryLabels[category][lang as keyof typeof categoryLabels[KnowledgeCategory]] || categoryLabels[category].uk}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Active Filters */}
            {(selectedCategories.length > 0 || searchQuery) && (
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[9px] font-black uppercase text-gray-600 tracking-widest">
                        {lang === 'uk' ? 'Активні фільтри:' : 'Active filters:'}
                    </span>
                    {selectedCategories.map((category) => (
                        <button
                            key={category}
                            onClick={() => toggleCategory(category)}
                            className="px-3 py-1 bg-purple-500/20 text-purple-400 border border-purple-500/30 rounded-lg text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 hover:bg-purple-500/30 transition-all"
                        >
                            {categoryLabels[category][lang]}
                            <X size={12} />
                        </button>
                    ))}
                    <button
                        onClick={clearAllFilters}
                        className="px-3 py-1 bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg text-[9px] font-bold uppercase tracking-wider hover:bg-red-500/30 transition-all"
                    >
                        {t.clearAll}
                    </button>
                </div>
            )}
        </div>
    );
};

export default KnowledgeSearch;

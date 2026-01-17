import React from 'react';
import { BrainCircuit, ChevronRight, ChevronDown, Globe, FileSearch, AlignLeft, Settings as SettingsIcon, ListTree, Loader2, Check, Save } from 'lucide-react';
import { Course } from '../../types';

interface EditorHeaderProps {
    course: Course;
    brandBg: string;
    brandAccent: string;
    activeTab: 'content' | 'settings';
    setActiveTab: (tab: 'content' | 'settings') => void;
    setShowStructureModal: (val: boolean) => void;
    handleFinalSave: () => void;
    isSaving: boolean;
    saveSuccess: boolean;
    onUpdateTitle: (title: string) => void;
    onUpdatePublished: (val: boolean) => void;
    courses: Course[];
    onSetActiveCourse?: (id: string | null) => void;
}

const EditorHeader: React.FC<EditorHeaderProps> = ({
    course, brandBg, brandAccent, activeTab, setActiveTab,
    setShowStructureModal, handleFinalSave, isSaving, saveSuccess,
    onUpdateTitle, onUpdatePublished, courses, onSetActiveCourse
}) => {
    const [showSelector, setShowSelector] = React.useState(false);
    const [timeFilter, setTimeFilter] = React.useState<'current' | 'past'>('current');

    const filteredCourses = courses.filter(c => {
        const today = new Date().toISOString().split('T')[0];
        const isPast = c.settings?.endDate && c.settings.endDate < today;
        return timeFilter === 'past' ? isPast : !isPast;
    });

    return (
        <header className="h-24 bg-[#12141C] border-b border-[#1F232B] flex items-center justify-between px-10 shrink-0 z-30 shadow-lg">
            <div className="flex items-center gap-6">
                <div className={`w-12 h-12 ${brandBg}/10 rounded-2xl flex items-center justify-center ${brandAccent} border border-current opacity-60`}>
                    <BrainCircuit size={24} />
                </div>
                <div className="text-left">
                    <div className="flex items-center gap-3 mb-1 opacity-40">
                        <span className="text-[10px] font-black uppercase tracking-[0.2em]">Програма</span>
                        <ChevronRight size={10} />
                        <div
                            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[8px] font-black uppercase tracking-tighter cursor-pointer ${course.isPublished ? 'bg-green-500/10 border-green-500/30 text-green-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}
                            onClick={() => onUpdatePublished(!course.isPublished)}
                        >
                            {course.isPublished ? <Globe size={8} /> : <FileSearch size={8} />}
                            {course.isPublished ? 'Live' : 'Draft'}
                        </div>
                    </div>

                    <div className="relative">
                        <div className="flex items-center gap-2">
                            <input
                                className="text-2xl font-black bg-transparent border-none focus:ring-0 p-0 text-white outline-none placeholder-gray-800 w-full max-w-[400px] hover:border-b hover:border-white/10 transition-all"
                                value={course.title}
                                onChange={(e) => onUpdateTitle(e.target.value)}
                                placeholder="Введіть назву програми..."
                            />
                            <button
                                onClick={() => setShowSelector(!showSelector)}
                                className="p-1 hover:bg-white/5 rounded-lg transition-all"
                                title="Вибрати іншу програму"
                            >
                                <ChevronDown size={20} className={`text-gray-500 transition-transform duration-300 ${showSelector ? 'rotate-180 text-purple-400' : ''}`} />
                            </button>
                        </div>

                        {showSelector && (
                            <div
                                className="absolute top-full left-0 mt-4 w-[320px] bg-[#12141C] border border-[#1F232B] rounded-3xl p-3 shadow-2xl z-50 animate-in fade-in zoom-in-95"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <div className="flex items-center justify-between mb-3 px-3">
                                    <p className="text-[8px] font-black uppercase text-gray-500 tracking-[0.2em]">Ваші програми</p>
                                    <div className="flex bg-[#0A0C10] p-1 rounded-xl border border-white/5">
                                        <button
                                            onClick={() => setTimeFilter('current')}
                                            className={`px-3 py-1.5 rounded-lg text-[7px] font-black uppercase transition-all ${timeFilter === 'current' ? 'bg-purple-500 text-white' : 'text-gray-500 hover:text-white'}`}
                                        >
                                            Поточні
                                        </button>
                                        <button
                                            onClick={() => setTimeFilter('past')}
                                            className={`px-3 py-1.5 rounded-lg text-[7px] font-black uppercase transition-all ${timeFilter === 'past' ? 'bg-purple-500 text-white' : 'text-gray-500 hover:text-white'}`}
                                        >
                                            Минулі
                                        </button>
                                    </div>
                                </div>
                                <div className="space-y-1 max-h-[400px] overflow-y-auto custom-scrollbar">
                                    {filteredCourses.length > 0 ? filteredCourses.map(c => (
                                        <button
                                            key={c.id}
                                            onClick={() => {
                                                if (onSetActiveCourse) onSetActiveCourse(c.id);
                                                setShowSelector(false);
                                            }}
                                            className={`w-full text-left p-4 rounded-2xl transition-all flex items-center gap-4 group ${c.id === course.id ? 'bg-white/5 border border-white/10' : 'hover:bg-white/5'}`}
                                        >
                                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black ${c.isExtensionCourse ? 'bg-purple-500/20 text-purple-400' : 'bg-yellow-500/20 text-yellow-400'}`}>
                                                {c.title.charAt(0)}
                                            </div>
                                            <div>
                                                <p className="text-[11px] font-black text-white group-hover:text-purple-400 transition-colors">{c.title}</p>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-[8px] font-black text-gray-500 uppercase tracking-widest">{c.sections?.length || 0} Модулів</p>
                                                    {c.settings?.startDate && (
                                                        <span className="text-[7px] font-bold text-gray-600 bg-white/5 px-1 rounded">
                                                            {c.settings.startDate.split('-').reverse().slice(0, 2).join('.')}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </button>
                                    )) : (
                                        <div className="py-8 text-center opacity-30">
                                            <FileSearch size={24} className="mx-auto mb-2" />
                                            <p className="text-[8px] font-black uppercase tracking-widest">Немає програм</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex gap-4">
                <div className="flex bg-[#0A0C10] p-1.5 rounded-2xl border border-[#1F232B] mr-2">
                    <button onClick={() => setActiveTab('content')} className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase transition-all flex items-center gap-2 ${activeTab === 'content' ? 'bg-white/5 text-white' : 'text-gray-500 hover:text-gray-300'}`}><AlignLeft size={14} /> Контент</button>
                    <button onClick={() => setActiveTab('settings')} className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase transition-all flex items-center gap-2 ${activeTab === 'settings' ? 'bg-white/5 text-white' : 'text-gray-500 hover:text-gray-300'}`}><SettingsIcon size={14} /> Налаштування</button>
                </div>
                <button onClick={() => setShowStructureModal(true)} className="px-5 py-3 bg-[#1F232B] border border-white/5 text-white rounded-2xl text-[10px] font-black uppercase flex items-center gap-2 hover:bg-white/10 transition-all shadow-md"><ListTree size={14} className="text-blue-400" /> Генератор структури</button>
                <button onClick={handleFinalSave} disabled={isSaving} className={`px-8 py-3 ${saveSuccess ? 'bg-green-600' : 'bg-[#EAB308]'} text-white rounded-2xl text-[10px] font-black uppercase flex items-center gap-2 shadow-lg transition-all min-w-[140px] justify-center`}>
                    {isSaving ? <Loader2 size={14} className="animate-spin" /> : saveSuccess ? <Check size={14} /> : <Save size={14} />}
                    {saveSuccess ? 'Збережено' : 'Зберегти'}
                </button>
            </div>
        </header>
    );
};

export default EditorHeader;

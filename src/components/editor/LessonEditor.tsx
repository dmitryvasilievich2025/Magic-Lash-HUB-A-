import React from 'react';
import { AlignJustify, Sparkles, ImageIcon, Link as LinkIcon, UploadCloud, Loader2, Layout, Plus, ChevronRight } from 'lucide-react';
import { Lesson } from '../../types';

interface LessonEditorProps {
    activeLesson: Lesson;
    brandAccent: string;
    brandBg: string;
    updateLessonField: (field: string, value: any) => void;
    handleSmartAutofill: (field: any, lessonId: string) => void;
    handleLessonMediaUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    isUploadingMedia: boolean;
    isVideo: (url?: string) => boolean;
    onAddStep: () => void;
    setActiveStepId: (id: number) => void;
}

const LessonEditor: React.FC<LessonEditorProps> = ({
    activeLesson, brandAccent, brandBg, updateLessonField,
    handleSmartAutofill, handleLessonMediaUpload, isUploadingMedia,
    isVideo, onAddStep, setActiveStepId
}) => {
    return (
        <div className="space-y-8 animate-in slide-in-from-top-2 duration-500">
            <div className="space-y-3">
                <label htmlFor="lesson-title" className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest">Назва уроку</label>
                <input
                    id="lesson-title"
                    className="w-full text-4xl font-black bg-transparent border-none focus:ring-0 p-2 text-white outline-none border-b border-transparent focus:border-purple-500/30 transition-all"
                    value={activeLesson.title}
                    onChange={(e) => updateLessonField('title', e.target.value)}
                    placeholder="Назва уроку"
                />
            </div>

            <div className="p-8 bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] space-y-5 shadow-inner">
                <div className="flex items-center justify-between px-2">
                    <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest flex items-center gap-2">
                        <AlignJustify size={14} className={brandAccent} /> Опис та теорія уроку
                    </label>
                    <button
                        onClick={() => handleSmartAutofill('description', activeLesson.id)}
                        className="text-[9px] font-black uppercase text-purple-400 hover:text-white transition-all flex items-center gap-2"
                    >
                        <Sparkles size={12} /> AI Fill
                    </button>
                </div>
                <textarea
                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-6 text-sm text-gray-300 outline-none h-40 resize-none focus:border-purple-500/30 transition-all leading-relaxed"
                    value={activeLesson.description || ''}
                    onChange={(e) => updateLessonField('description', e.target.value)}
                    placeholder="Введіть основну теоретичну базу уроку..."
                />
            </div>

            <div className="p-8 bg-[#12141C] border border-[#1F232B] rounded-[3.5rem] space-y-8 shadow-xl relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity pointer-events-none">
                    <ImageIcon size={80} className={brandAccent} />
                </div>

                <div className="flex items-center gap-3 relative z-10">
                    <div className={`w-12 h-12 bg-[#0A0C10] rounded-2xl flex items-center justify-center border border-white/5 ${brandAccent}`}>
                        <ImageIcon size={24} />
                    </div>
                    <div>
                        <h3 className="text-xl font-black text-white uppercase tracking-tight">Головний медіа-файл уроку</h3>
                        <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Обкладинка або вступне відео для всього уроку</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 relative z-10">
                    <div className="space-y-6">
                        <div className="space-y-3">
                            <label className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest">Пряме посилання (URL)</label>
                            <div className="relative">
                                <LinkIcon size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-700" />
                                <input
                                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl py-3 pl-10 pr-4 text-[11px] text-gray-300 outline-none focus:border-purple-500/50 transition-all"
                                    value={activeLesson.media || ''}
                                    onChange={(e) => updateLessonField('media', e.target.value)}
                                    placeholder="https://..."
                                />
                            </div>
                        </div>

                        <div className="space-y-3">
                            <label className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest">Або завантажити файл</label>
                            <label className={`w-full py-4 bg-white/5 border border-dashed border-white/10 rounded-2xl flex items-center justify-center gap-3 cursor-pointer hover:bg-white/10 transition-all ${isUploadingMedia ? 'opacity-50' : ''}`}>
                                {isUploadingMedia ? <Loader2 size={16} className="animate-spin text-purple-400" /> : <UploadCloud size={16} />}
                                <span className="text-[10px] font-black uppercase tracking-widest">{isUploadingMedia ? 'Завантаження...' : 'Вибрати файл'}</span>
                                <input type="file" hidden accept="image/*,video/*" onChange={handleLessonMediaUpload} disabled={isUploadingMedia} />
                            </label>
                        </div>
                    </div>

                    <div className="aspect-video bg-[#0A0C10] rounded-[2rem] border border-white/5 overflow-hidden flex flex-col items-center justify-center group relative shadow-inner">
                        {activeLesson.media ? (
                            isVideo(activeLesson.media) ? (
                                <video src={activeLesson.media} className="w-full h-full object-cover" controls />
                            ) : (
                                <img src={activeLesson.media} className="w-full h-full object-cover" alt="Lesson Preview" />
                            )
                        ) : (
                            <div className="text-center space-y-3 opacity-20">
                                <ImageIcon size={40} className="mx-auto" />
                                <p className="text-[10px] font-black uppercase tracking-widest">Медіа не вибрано</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="p-8 bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] space-y-6">
                <div className="flex items-center justify-between">
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-gray-500 flex items-center gap-2"><Layout size={16} /> Керування кроками</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeLesson.steps.map((step, idx) => (
                        <button key={step.id} onClick={() => setActiveStepId(step.id)} className="p-4 bg-[#0A0C10] border border-[#1F232B] rounded-2xl flex items-center justify-between group hover:border-purple-500/30 transition-all">
                            <div className="flex items-center gap-3">
                                <span className="text-[10px] font-black text-gray-700">{idx + 1}.</span>
                                <span className="text-xs font-bold text-gray-300 truncate">{step.title}</span>
                            </div>
                            <ChevronRight size={14} className="text-gray-700 group-hover:text-purple-500 transition-colors" />
                        </button>
                    ))}
                    <button
                        onClick={onAddStep}
                        className="p-4 border-2 border-dashed border-[#1F232B] rounded-2xl flex flex-col items-center justify-center gap-2 text-gray-600 hover:text-purple-400 hover:border-purple-500/30 transition-all"
                    >
                        <Plus size={18} />
                        <span className="text-[9px] font-black uppercase tracking-widest">Додати Крок</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default LessonEditor;

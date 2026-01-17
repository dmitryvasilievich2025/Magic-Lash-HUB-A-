
import React from 'react';
import { ChevronDown, Sparkles, Loader2, Film, Clapperboard, PlayCircle, Sparkle, Layout, Plus, ChevronRight, UploadCloud, Link as LinkIcon } from 'lucide-react';
import { Step } from '../../types';
import QuizEditor from './QuizEditor';

interface StepEditorProps {
    activeStep: Step;
    brandAccent: string;
    brandBg: string;
    updateCurrentEntity: (field: string, value: any) => void;
    handleSmartAutofill: (field: any) => void;
    handleGenerateVideo: () => void;
    isGeneratingVideo: boolean;
    videoLoadingMessage: string;
    isVideo: (url?: string) => boolean;
    handleStepMediaUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    handleStepGalleryUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    handleRemoveStepGalleryItem: (index: number) => void;
    isUploadingMedia: boolean;
    courseTitle: string;
    lessonTitle: string;
}

const StepEditor: React.FC<StepEditorProps> = ({
    activeStep, brandAccent, brandBg, updateCurrentEntity,
    handleSmartAutofill, handleGenerateVideo, isGeneratingVideo,
    videoLoadingMessage, isVideo, courseTitle, lessonTitle,
    handleStepMediaUpload, handleStepGalleryUpload, handleRemoveStepGalleryItem,
    isUploadingMedia
}) => {
    return (
        <div className="space-y-10">
            <div className="flex items-center justify-between">
                <div className="space-y-3 flex-1">
                    <label htmlFor="step-title" className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest">Назва кроку</label>
                    <input
                        id="step-title"
                        className="w-full text-4xl font-black bg-transparent border-none focus:ring-0 p-2 text-white outline-none border-b border-transparent focus:border-purple-500/30 transition-all"
                        value={activeStep.title}
                        onChange={(e) => updateCurrentEntity('title', e.target.value)}
                        placeholder="Назва кроку"
                    />
                </div>

                <div className="ml-10 space-y-3 min-w-[200px]">
                    <label htmlFor="step-type" className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest flex items-center gap-2">Тип Кроку</label>
                    <div className="relative">
                        <select
                            id="step-type"
                            className="w-full bg-[#12141C] border border-[#1F232B] rounded-2xl p-4 text-[11px] font-black uppercase text-white outline-none focus:border-purple-500/50 transition-all appearance-none cursor-pointer"
                            value={activeStep.type}
                            onChange={(e) => updateCurrentEntity('type', e.target.value)}
                            aria-label="Тип Кроку"
                        >
                            <option value="lecture">Лекція (Відео/Текст)</option>
                            <option value="quiz">Тестування (Quiz)</option>
                            <option value="interaction">ARI Взаємодія (Інтерактив)</option>
                        </select>
                        <ChevronDown size={14} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                    </div>
                </div>
            </div>

            {activeStep.type === 'quiz' ? (
                <QuizEditor
                    activeStep={activeStep}
                    updateCurrentEntity={updateCurrentEntity}
                    courseTitle={courseTitle}
                    lessonTitle={lessonTitle}
                />
            ) : (
                <div className="space-y-3 relative">
                    <div className="flex items-center justify-between px-2">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Опис кроку / Теорія</label>
                        <button onClick={() => handleSmartAutofill('description')} className="text-[9px] font-black uppercase text-purple-400 flex items-center gap-2"><Sparkles size={12} /> Smart Fill</button>
                    </div>
                    <textarea className="w-full bg-[#12141C] border border-[#1F232B] rounded-3xl p-8 text-sm text-gray-300 outline-none h-32 resize-none focus:border-purple-500/30 transition-all leading-relaxed" value={activeStep.description || ''} onChange={(e) => updateCurrentEntity('description', e.target.value)} placeholder="Введіть основний текст лекції або інструкцію..." />
                </div>
            )}

            {activeStep.type !== 'quiz' && (
                <div className="p-8 bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] space-y-10 shadow-xl relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity pointer-events-none">
                        <Film size={80} className={brandAccent} />
                    </div>

                    <div className="flex items-center justify-between relative z-10">
                        <div className="flex items-center gap-3">
                            <div className={`w-12 h-12 bg-[#0A0C10] rounded-2xl flex items-center justify-center border border-white/5 ${brandAccent}`}>
                                <Film size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-white uppercase tracking-tight">Медіа-файл кроку</h3>
                                <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Генерація ARI або ручне завантаження</p>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 relative z-10">
                        {/* Left Side: Manual & AI Controls */}
                        <div className="space-y-8">
                            {/* Manual Upload Section */}
                            <div className="space-y-4">
                                <label className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest">Ручне завантаження</label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-3">
                                        <div className="relative">
                                            <LinkIcon size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-700" />
                                            <input
                                                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl py-3 pl-10 pr-4 text-[11px] text-gray-300 outline-none focus:border-purple-500/50 transition-all font-medium"
                                                value={activeStep.media || ''}
                                                onChange={(e) => updateCurrentEntity('media', e.target.value)}
                                                placeholder="Вставте посилання (YouTube/URL)"
                                            />
                                        </div>
                                    </div>
                                    <label className={`w-full py-3 bg-white/5 border border-dashed border-white/10 rounded-xl flex items-center justify-center gap-3 cursor-pointer hover:bg-white/10 transition-all ${isUploadingMedia ? 'opacity-50' : ''}`}>
                                        {isUploadingMedia ? <Loader2 size={14} className="animate-spin text-purple-400" /> : <UploadCloud size={14} />}
                                        <span className="text-[10px] font-black uppercase tracking-widest">{isUploadingMedia ? '...' : 'З комп\'ютера'}</span>
                                        <input type="file" hidden accept="image/*,video/*" onChange={handleStepMediaUpload} disabled={isUploadingMedia} />
                                    </label>
                                </div>
                            </div>

                            <div className="h-px bg-[#1F232B] w-full" />

                            {/* AI Generation Section */}
                            <div className="space-y-6">
                                <h4 className="text-[10px] font-black uppercase text-purple-400 flex items-center gap-2">
                                    <Sparkles size={14} /> Генерація ARI (Veo 3.1)
                                </h4>
                                <div className="space-y-4 text-left">
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between px-2">
                                            <label className="text-[9px] font-black uppercase text-gray-500 tracking-widest">Візуальний Концепт (aiPrompt)</label>
                                            <button onClick={() => handleSmartAutofill('aiPrompt')} className="text-[8px] font-black text-purple-400 uppercase">Auto</button>
                                        </div>
                                        <textarea
                                            className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-xs text-gray-300 outline-none h-20 resize-none focus:border-purple-500/50 transition-all"
                                            value={activeStep.aiPrompt || ''}
                                            onChange={(e) => updateCurrentEntity('aiPrompt', e.target.value)}
                                            placeholder="Опишіть візуальний ряд..."
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between px-2">
                                            <label className="text-[9px] font-black uppercase text-gray-500 tracking-widest">Технічні деталі (ragQuery)</label>
                                            <button onClick={() => handleSmartAutofill('ragQuery')} className="text-[8px] font-black text-blue-400 uppercase">Auto</button>
                                        </div>
                                        <textarea
                                            className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-xs text-gray-300 outline-none h-20 resize-none focus:border-blue-500/50 transition-all"
                                            value={activeStep.ragQuery || ''}
                                            onChange={(e) => updateCurrentEntity('ragQuery', e.target.value)}
                                            placeholder="Вкажіть точні параметри..."
                                        />
                                    </div>
                                    <button
                                        onClick={handleGenerateVideo}
                                        disabled={isGeneratingVideo || !activeStep.aiPrompt}
                                        className={`w-full py-4 ${brandBg} text-white rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] shadow-xl transition-all flex items-center justify-center gap-3 disabled:opacity-20`}
                                    >
                                        {isGeneratingVideo ? <Loader2 size={16} className="animate-spin" /> : <Sparkle size={16} />}
                                        Згенерувати Відео ARI
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Right Side: Preview */}
                        <div className="space-y-6">
                            <label className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest">Прев'ю контенту</label>
                            <div className="aspect-video bg-[#0A0C10] rounded-[2rem] border border-white/5 overflow-hidden flex flex-col items-center justify-center group relative shadow-inner">
                                {activeStep.media ? (
                                    activeStep.media.includes('youtube.com') || activeStep.media.includes('youtu.be') ? (
                                        <iframe
                                            src={`https://www.youtube.com/embed/${activeStep.media.includes('v=') ? activeStep.media.split('v=')[1].split('&')[0] : activeStep.media.split('/').pop()}`}
                                            className="w-full h-full border-none"
                                            title="YouTube video player"
                                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                            allowFullScreen
                                        />
                                    ) : isVideo(activeStep.media) ? (
                                        <video src={activeStep.media} className="w-full h-full object-cover" controls key={activeStep.media} />
                                    ) : (
                                        <img src={activeStep.media} className="w-full h-full object-cover" alt="Step Media" />
                                    )
                                ) : (
                                    <div className="text-center space-y-3 opacity-20">
                                        <PlayCircle size={48} className="mx-auto" />
                                        <p className="text-[10px] font-black uppercase tracking-widest">Прев'ю відсутнє</p>
                                    </div>
                                )}
                                {(isGeneratingVideo || isUploadingMedia) && (
                                    <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center space-y-4">
                                        <Loader2 className={`w-12 h-12 animate-spin ${brandAccent}`} />
                                        <p className="text-[9px] font-black uppercase tracking-[0.2em]">
                                            {isUploadingMedia ? 'Завантаження на сервер...' : videoLoadingMessage}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activeStep.type !== 'quiz' && (
                <div className="p-8 bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] space-y-8 shadow-xl relative overflow-hidden group">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 bg-[#0A0C10] rounded-xl flex items-center justify-center border border-white/5 ${brandAccent}`}>
                                <Layout size={20} />
                            </div>
                            <div>
                                <h3 className="text-lg font-black text-white uppercase tracking-tight">Галерея та Додатки</h3>
                                <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Додаткові фото, схеми та скріншоти</p>
                            </div>
                        </div>
                        <label className={`px-6 py-3 bg-white/5 border border-dashed border-white/10 rounded-xl flex items-center justify-center gap-3 cursor-pointer hover:bg-white/10 transition-all ${isUploadingMedia ? 'opacity-50' : ''}`}>
                            {isUploadingMedia ? <Loader2 size={14} className="animate-spin text-purple-400" /> : <Plus size={14} />}
                            <span className="text-[10px] font-black uppercase tracking-widest">Додати фото/скрін</span>
                            <input type="file" hidden multiple accept="image/*" onChange={handleStepGalleryUpload} disabled={isUploadingMedia} />
                        </label>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                        {activeStep.gallery?.map((url, idx) => (
                            <div key={idx} className="aspect-square bg-[#0A0C10] rounded-2xl border border-white/5 overflow-hidden group/item relative shadow-inner">
                                <img src={url} className="w-full h-full object-cover transition-transform group-hover/item:scale-110" alt={`Gallery item ${idx}`} />
                                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover/item:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                    <button
                                        onClick={() => handleRemoveStepGalleryItem(idx)}
                                        className="p-2 bg-red-500/20 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all"
                                        title="Видалити"
                                    >
                                        <Plus size={16} className="rotate-45" />
                                    </button>
                                </div>
                            </div>
                        ))}
                        {(!activeStep.gallery || activeStep.gallery.length === 0) && (
                            <div className="col-span-full py-10 flex flex-col items-center justify-center border-2 border-dashed border-white/5 rounded-[2rem] opacity-20 space-y-3">
                                <UploadCloud size={32} />
                                <p className="text-[10px] font-black uppercase tracking-widest">Галерея порожня</p>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default StepEditor;

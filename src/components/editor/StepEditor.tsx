
import React from 'react';
import { ChevronDown, Sparkles, Loader2, Film, Clapperboard, PlayCircle, Sparkle, Layout, Plus, ChevronRight } from 'lucide-react';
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
    courseTitle: string;
    lessonTitle: string;
}

const StepEditor: React.FC<StepEditorProps> = ({
    activeStep, brandAccent, brandBg, updateCurrentEntity,
    handleSmartAutofill, handleGenerateVideo, isGeneratingVideo,
    videoLoadingMessage, isVideo, courseTitle, lessonTitle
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

                    <div className="flex items-center gap-3 relative z-10">
                        <div className={`w-12 h-12 bg-[#0A0C10] rounded-2xl flex items-center justify-center border border-white/5 ${brandAccent}`}>
                            <Film size={24} />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-white uppercase tracking-tight">Генерація Навчального Відео (Veo 3.1)</h3>
                            <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Автоматичне створення HD-контенту</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 relative z-10">
                        <div className="space-y-6">
                            <div className="space-y-3">
                                <div className="flex items-center justify-between px-2">
                                    <label className="text-[9px] font-black uppercase text-gray-500 tracking-widest">Візуальний Концепт (aiPrompt)</label>
                                    <button onClick={() => handleSmartAutofill('aiPrompt')} className="text-[8px] font-black text-purple-400 uppercase">Auto</button>
                                </div>
                                <textarea
                                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-xs text-gray-300 outline-none h-24 resize-none focus:border-purple-500/50 transition-all"
                                    value={activeStep.aiPrompt || ''}
                                    onChange={(e) => updateCurrentEntity('aiPrompt', e.target.value)}
                                    placeholder="Опишіть візуальний ряд (макро-зйомка, світло, кут камери)..."
                                />
                            </div>
                            <div className="space-y-3">
                                <div className="flex items-center justify-between px-2">
                                    <label className="text-[9px] font-black uppercase text-gray-500 tracking-widest">Технічні деталі (ragQuery)</label>
                                </div>
                                <textarea
                                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-xs text-gray-300 outline-none h-24 resize-none focus:border-blue-500/50 transition-all"
                                    value={activeStep.ragQuery || ''}
                                    onChange={(e) => updateCurrentEntity('ragQuery', e.target.value)}
                                    placeholder="Вкажіть точні параметри (тип вигину, час полімеризації тощо)..."
                                />
                            </div>
                        </div>

                        <div className="space-y-6">
                            <div className="aspect-video bg-[#0A0C10] rounded-[2rem] border border-white/5 overflow-hidden flex flex-col items-center justify-center group relative shadow-inner">
                                {activeStep.media && isVideo(activeStep.media) ? (
                                    <video src={activeStep.media} className="w-full h-full object-cover" controls />
                                ) : (
                                    <div className="text-center space-y-3 opacity-20">
                                        <PlayCircle size={48} className="mx-auto" />
                                        <p className="text-[10px] font-black uppercase tracking-widest">Прев'ю відсутнє</p>
                                    </div>
                                )}
                                {isGeneratingVideo && (
                                    <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center space-y-4">
                                        <Loader2 className={`w-12 h-12 animate-spin ${brandAccent}`} />
                                        <p className="text-[9px] font-black uppercase tracking-[0.2em]">{videoLoadingMessage}</p>
                                    </div>
                                )}
                            </div>
                            <button
                                onClick={handleGenerateVideo}
                                disabled={isGeneratingVideo || !activeStep.aiPrompt}
                                className={`w-full py-5 ${brandBg} text-white rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] shadow-xl transition-all flex items-center justify-center gap-3 disabled:opacity-20`}
                            >
                                {isGeneratingVideo ? <Loader2 size={16} className="animate-spin" /> : <Sparkle size={16} />}
                                Згенерувати Відео ARI
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StepEditor;


import React, { useState, useEffect, useRef } from 'react';
import { 
  Save, Wand2, Film, Loader2, Sparkles, RefreshCw, Mic, MicOff, 
  Video, Camera, Edit3, Layout, Plus, Link as LinkIcon, 
  ImageIcon, MessageSquare, Zap, Upload, FileVideo, 
  Key, Bot, FileText, UploadCloud, X, Trash2, Eye, EyeOff, 
  Settings as SettingsIcon, DollarSign, Folder, FolderOpen, 
  Book, ChevronRight, ChevronDown, AlignLeft, Users, Calendar, 
  Shield, PlayCircle, Clock, MoreHorizontal, Sparkle, GripVertical, Tags, Check, BrainCircuit, ListTree, Globe, Lock, AlertTriangle, Volume2, StopCircle, Clapperboard, HelpCircle, AlignJustify,
  Info, Database, Layers, ExternalLink, ShieldCheck, FileSearch
} from 'lucide-react';
import { Course, Step, Lesson, Section, Language } from '../types';
import { generateEducationalVideo, generateSmartContent, generateCourseStructure } from '../services/gemini';
import { uploadFile, deleteCourseFromDB } from '../services/firebase';

interface Props {
  course: Course;
  courses: Course[];
  onUpdate: (course: Course) => void;
  onSave?: (course: Course) => void;
  onSetActiveCourse?: (id: string | null) => void;
  lang: Language;
}

const generateId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;

const CourseEditor: React.FC<Props> = ({ course, courses, onUpdate, onSave, onSetActiveCourse, lang }) => {
  const isExtension = course?.isExtensionCourse || false;
  const brandAccent = isExtension ? 'text-purple-400' : 'text-yellow-500';
  const brandBg = isExtension ? 'bg-purple-600' : 'bg-yellow-600';

  const [activeTab, setActiveTab] = useState<'content' | 'settings'>('content');
  const [activeSectionId, setActiveSectionId] = useState<string | null>(course?.sections?.[0]?.id || null);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<number | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isGeneratingField, setIsGeneratingField] = useState<string | null>(null);
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [videoLoadingMessage, setVideoLoadingMessage] = useState('');
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [isUploadingStepMedia, setIsUploadingStepMedia] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showStructureModal, setShowStructureModal] = useState(false);
  const [structurePrompt, setStructurePrompt] = useState('');
  const [isGeneratingStructure, setIsGeneratingStructure] = useState(false);

  const activeSection = course?.sections?.find(s => String(s.id) === String(activeSectionId));
  const activeLesson = activeSection?.lessons?.find(l => String(l.id) === String(activeLessonId));
  const activeStep = activeLesson?.steps?.find(s => String(s.id) === String(activeStepId));
  const currentEntity = activeStep || activeLesson || activeSection;

  const handleSmartAutofill = async (field: 'description' | 'aiPrompt' | 'videoPrompt' | 'interactionPrompt' | 'ragQuery', targetLessonId?: string) => {
    const context = {
      courseTitle: course.title,
      lessonTitle: activeLesson?.title || '',
      stepTitle: activeStep?.title || '',
      existingContent: targetLessonId ? (activeLesson?.description || '') : ((currentEntity as any)[field] || '')
    };

    setIsGeneratingField(field);
    try {
      const apiField = field === 'ragQuery' ? 'aiPrompt' : field;
      const content = await generateSmartContent(context, apiField === 'description' ? 'aiPrompt' : apiField as any);
      if (targetLessonId) {
        updateLessonField('description', content);
      } else {
        updateCurrentEntity(field, content);
      }
    } catch (e) { console.error(e); } finally { setIsGeneratingField(null); }
  };

  const handleStepMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeStepId) return;
    setIsUploadingStepMedia(true);
    try {
      const url = await uploadFile(file, `courses/${course.id}/steps/${activeStepId}/media`);
      updateCurrentEntity('media', url);
    } catch (err) { console.error(err); } finally { setIsUploadingStepMedia(false); }
  };

  const updateCourseMeta = (field: string, value: any) => onUpdate({ ...course, [field]: value });
  
  const updateLessonField = (field: string, value: any) => {
    if (!activeLessonId) return;
    const updated = course.sections.map(s => s.id === activeSectionId ? { 
      ...s, lessons: s.lessons.map(l => l.id === activeLessonId ? { ...l, [field]: value } : l) 
    } : s);
    onUpdate({ ...course, sections: updated });
  };

  const updateCurrentEntity = (field: string, value: any) => {
    const updated = course.sections.map(s => {
      if (s.id === activeSectionId) {
        if (activeLessonId) {
          return { ...s, lessons: s.lessons.map(l => {
            if (l.id === activeLessonId) {
              if (activeStepId) return { ...l, steps: l.steps.map(st => st.id === activeStepId ? { ...st, [field]: value } : st) };
              return { ...l, [field]: value };
            }
            return l;
          }) };
        }
        return { ...s, [field]: value };
      }
      return s;
    });
    onUpdate({ ...course, sections: updated });
  };

  const handleFinalSave = async () => {
    if (!onSave || isSaving) return;
    setIsSaving(true);
    try { await onSave(course); setSaveSuccess(true); setTimeout(() => setSaveSuccess(false), 3000); } catch (e) { console.error(e); } finally { setIsSaving(false); }
  };

  const isVideo = (url?: string) => {
    if (!url) return false;
    return url.match(/\.(mp4|webm|ogg)$/) || url.includes('youtube') || url.includes('vimeo') || url.startsWith('blob:') || url.includes('firebasestorage.googleapis.com');
  };

  return (
    <div className="h-full flex flex-col bg-[#0A0C10] overflow-hidden text-left relative">
      <header className="h-24 bg-[#12141C] border-b border-[#1F232B] flex items-center justify-between px-10 shrink-0 z-30 shadow-lg">
         <div className="flex items-center gap-6">
           <div className={`w-12 h-12 ${brandBg}/10 rounded-2xl flex items-center justify-center ${brandAccent} border border-current opacity-60`}>
             <BrainCircuit size={24} />
           </div>
           <div className="text-left">
             <div className="flex items-center gap-3 mb-1 opacity-40"><span className="text-[10px] font-black uppercase tracking-[0.2em]">Програма</span><ChevronRight size={10} /></div>
             <input className="text-2xl font-black bg-transparent border-none focus:ring-0 p-0 text-white outline-none w-full max-w-[400px]" value={course.title} onChange={(e) => updateCourseMeta('title', e.target.value)} />
           </div>
         </div>
         <div className="flex gap-4">
           <div className="flex bg-[#0A0C10] p-1.5 rounded-2xl border border-[#1F232B] mr-2">
             <button onClick={() => setActiveTab('content')} className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase transition-all flex items-center gap-2 ${activeTab === 'content' ? 'bg-white/5 text-white' : 'text-gray-500 hover:text-gray-300'}`}><AlignLeft size={14} /> Контент</button>
             <button onClick={() => setActiveTab('settings')} className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase transition-all flex items-center gap-2 ${activeTab === 'settings' ? 'bg-white/5 text-white' : 'text-gray-500 hover:text-gray-300'}`}><SettingsIcon size={14} /> Налаштування</button>
           </div>
           <button onClick={handleFinalSave} disabled={isSaving} className={`px-8 py-3 ${saveSuccess ? 'bg-green-600' : 'bg-[#EAB308]'} text-white rounded-2xl text-[10px] font-black uppercase flex items-center gap-2 shadow-lg transition-all min-w-[140px] justify-center`}>
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : saveSuccess ? <Check size={14} /> : <Save size={14} />}
              {saveSuccess ? 'Збережено' : 'Зберегти'}
           </button>
         </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {activeTab === 'content' ? (
          <>
            <div className="w-80 border-r border-[#1F232B] bg-[#12141C]/50 p-6 flex flex-col h-full overflow-y-auto custom-scrollbar relative z-20">
              <div className="flex items-center justify-between mb-6 px-2 shrink-0">
                 <h3 className="text-[10px] font-black uppercase text-gray-500 tracking-widest">План Навчання</h3>
                 <button onClick={() => onUpdate({ ...course, sections: [...(course?.sections || []), { id: generateId('sec'), title: 'Новий Модуль', lessons: [] }] })} className="p-1.5 bg-white/5 hover:bg-white/10 rounded-lg text-gray-400 transition-colors"><Plus size={14} /></button>
              </div>
              <div className="space-y-4 pb-24">
                {course.sections?.map((section) => (
                  <div key={section.id} className="space-y-1">
                    <div onClick={() => { setActiveSectionId(section.id); setActiveLessonId(null); setActiveStepId(null); }} className={`group flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all border ${activeSectionId === section.id && !activeLessonId ? 'bg-[#1F232B] border-gray-600 text-white shadow-xl' : 'border-transparent hover:bg-white/5 text-gray-400'}`}>
                      <div className="flex items-center gap-3 overflow-hidden"><Folder size={16} className={activeSectionId === section.id ? brandAccent : 'text-gray-600'} /><span className="text-[11px] font-bold uppercase truncate">{section.title}</span></div>
                      <button onClick={(e) => { e.stopPropagation(); handleAddLesson(section.id); }} className="p-1 opacity-0 group-hover:opacity-100 hover:text-white transition-all"><Plus size={12} /></button>
                    </div>
                    {activeSectionId === section.id && (
                      <div className="pl-4 space-y-1 border-l border-[#1F232B] ml-3 my-1">
                        {section.lessons.map((lesson) => (
                          <div key={lesson.id} className="space-y-1">
                            <div onClick={() => { setActiveLessonId(lesson.id); setActiveStepId(null); }} className={`group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${activeLessonId === lesson.id && !activeStepId ? 'bg-white/5 text-white' : 'text-gray-500 hover:text-gray-300'}`}>
                               <div className="flex items-center gap-2 overflow-hidden"><Book size={14} /><span className="text-[10px] font-bold truncate">{lesson.title}</span></div>
                               <button onClick={(e) => { e.stopPropagation(); handleAddStep(section.id, lesson.id); }} className="p-1 opacity-0 group-hover:opacity-100 hover:text-white transition-all"><Plus size={10} /></button>
                            </div>
                            {activeLessonId === lesson.id && (
                              <div className="pl-4 space-y-1 border-l border-[#1F232B] ml-2">
                                 {lesson.steps.map((step) => (
                                   <div key={step.id} onClick={() => setActiveStepId(step.id)} className={`group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${activeStepId === step.id ? 'bg-white/10 text-white' : 'text-gray-600 hover:text-gray-400'}`}>
                                      <div className="flex items-center gap-2 overflow-hidden"><div className={`w-1 h-1 rounded-full ${step.type === 'quiz' ? 'bg-orange-500' : step.type === 'interaction' ? 'bg-indigo-500' : 'bg-blue-500'}`} /><span className="text-[9px] font-medium truncate">{step.title}</span></div>
                                   </div>
                                 ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            
            <div className="flex-1 p-12 overflow-y-auto custom-scrollbar relative z-0 bg-[#0A0C10]">
               {currentEntity ? (
                 <div className="max-w-4xl mx-auto space-y-10 pb-32 animate-in fade-in duration-500 text-left">
                    <div className="space-y-8">
                       <div className="flex items-center justify-between">
                          <div className="space-y-3 flex-1">
                             <label className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest">Назва елементу</label>
                             <input className="w-full text-4xl font-black bg-transparent border-none focus:ring-0 p-2 text-white outline-none border-b border-transparent focus:border-purple-500/30 transition-all" value={currentEntity.title} onChange={(e) => updateCurrentEntity('title', e.target.value)} />
                          </div>
                          {activeStep && (
                            <div className="ml-10 space-y-3 min-w-[200px]">
                               <label className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest flex items-center gap-2"><Layers size={12} /> Тип Кроку</label>
                               <div className="relative">
                                  <select className="w-full bg-[#12141C] border border-[#1F232B] rounded-2xl p-4 text-[11px] font-black uppercase text-white outline-none appearance-none cursor-pointer" value={activeStep.type} onChange={(e) => updateCurrentEntity('type', e.target.value)}>
                                    <option value="lecture">Лекція (Відео/Текст)</option>
                                    <option value="quiz">Тестування (Quiz)</option>
                                    <option value="interaction">ARI Взаємодія (Інтерактив)</option>
                                  </select>
                                  <ChevronDown size={14} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                               </div>
                            </div>
                          )}
                       </div>

                       {activeStep && (
                         <div className="space-y-12">
                            <div className="space-y-3 relative">
                               <div className="flex items-center justify-between px-2">
                                  <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Опис кроку / Теорія</label>
                                  <button onClick={() => handleSmartAutofill('description')} className="text-[9px] font-black uppercase text-purple-400 flex items-center gap-2"><Sparkles size={12} /> AI Fill</button>
                               </div>
                               <textarea className="w-full bg-[#12141C] border border-[#1F232B] rounded-3xl p-8 text-sm text-gray-300 outline-none h-48 resize-none focus:border-purple-500/30 transition-all custom-scrollbar" value={activeStep.description || ''} onChange={(e) => updateCurrentEntity('description', e.target.value)} />
                            </div>

                            {/* ARI INTERACTION STRATEGY - NEW FOR INTERACTION TYPE */}
                            {activeStep.type === 'interaction' && (
                              <div className="p-10 bg-indigo-900/10 border border-indigo-500/20 rounded-[3rem] space-y-8 shadow-2xl animate-in slide-in-from-right-4">
                                 <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                       <div className="w-14 h-14 bg-indigo-600/20 rounded-2xl flex items-center justify-center text-indigo-400 border border-indigo-500/20 shadow-xl">
                                          <Zap size={28} />
                                       </div>
                                       <div>
                                          <h4 className="text-xl font-black text-white uppercase tracking-tight">Стратегія взаємодії ARI</h4>
                                          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500">Налаштування поведінки ментора для цього кроку</p>
                                       </div>
                                    </div>
                                    <button onClick={() => handleSmartAutofill('interactionPrompt')} className="px-6 py-3 bg-[#0A0C10] border border-indigo-500/30 rounded-xl text-[9px] font-black uppercase text-indigo-400 flex items-center gap-2 hover:bg-indigo-500/10 transition-all">
                                       <Sparkle size={14} /> Smart Script
                                    </button>
                                 </div>

                                 <div className="space-y-4">
                                    <label className="text-[10px] font-black uppercase text-gray-400 tracking-widest ml-3">Сценарій та Тон розмови</label>
                                    <textarea 
                                      className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-6 text-sm text-gray-300 outline-none h-48 resize-none focus:border-indigo-500/50 transition-all custom-scrollbar leading-relaxed" 
                                      value={activeStep.interactionPrompt || ''} 
                                      onChange={(e) => updateCurrentEntity('interactionPrompt', e.target.value)} 
                                      placeholder="Опишіть тон ARI (напр. 'суворий'), ключові терміни, які треба перевірити, та запитання до студента..." 
                                    />
                                 </div>

                                 <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    {[
                                      { label: 'Тон', desc: 'Ввічливий, професійний, дружній...' },
                                      { label: 'Терміни', desc: 'Symmetry, Mapping, Retention...' },
                                      { label: 'Запитання', desc: 'Що ти бачиш на схемі?' }
                                    ].map((box, i) => (
                                      <div key={i} className="p-5 bg-black/40 border border-white/5 rounded-2xl space-y-2">
                                         <p className="text-[9px] font-black uppercase text-indigo-400 tracking-widest">{box.label}</p>
                                         <p className="text-[10px] text-gray-500 leading-tight italic">{box.desc}</p>
                                      </div>
                                    ))}
                                 </div>
                              </div>
                            )}

                            <div className="space-y-6">
                               <h3 className="text-[10px] font-black uppercase text-gray-500 tracking-[0.2em] px-2 flex items-center gap-2"><Bot size={14} /> База Знань кроку (ARI)</h3>
                               <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                  <div className="p-8 bg-purple-900/10 border border-purple-500/20 rounded-[2.5rem] space-y-4 shadow-xl">
                                     <div className="flex items-center justify-between px-2">
                                        <label className="text-[10px] font-black uppercase text-purple-400 tracking-widest flex items-center gap-2">AI Prompt</label>
                                        <button onClick={() => handleSmartAutofill('aiPrompt')} className="text-[9px] font-black uppercase text-purple-400 flex items-center gap-2"><RefreshCw size={12} /> Optimize</button>
                                     </div>
                                     <textarea className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-6 text-xs text-gray-400 outline-none h-32 resize-none custom-scrollbar font-mono" value={activeStep.aiPrompt || ''} onChange={(e) => updateCurrentEntity('aiPrompt', e.target.value)} placeholder="Інструкції для ментора..." />
                                  </div>
                                  <div className="p-8 bg-blue-900/10 border border-blue-500/20 rounded-[2.5rem] space-y-4 shadow-xl">
                                     <div className="flex items-center justify-between px-2">
                                        <label className="text-[10px] font-black uppercase text-blue-400 tracking-widest flex items-center gap-2"><Database size={12} /> RAG Query</label>
                                        <button onClick={() => handleSmartAutofill('ragQuery')} className="text-[9px] font-black uppercase text-blue-400 flex items-center gap-2"><RefreshCw size={12} /> AI Gen</button>
                                     </div>
                                     <textarea className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-6 text-xs text-gray-400 outline-none h-32 resize-none custom-scrollbar font-mono" value={activeStep.ragQuery || ''} onChange={(e) => updateCurrentEntity('ragQuery', e.target.value)} placeholder="Технічні факти..." />
                                  </div>
                               </div>
                            </div>
                            
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                               <div className="p-8 bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] space-y-6 shadow-xl">
                                  <div className="flex items-center gap-3"><ImageIcon size={20} className={brandAccent} /><h4 className="text-sm font-black text-white uppercase tracking-tight">Медіа кроку</h4></div>
                                  <div className="space-y-4">
                                     <input className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl py-3 px-4 text-[11px] text-gray-300 outline-none focus:border-purple-500/50 transition-all" value={activeStep.media || ''} onChange={(e) => updateCurrentEntity('media', e.target.value)} placeholder="URL..." />
                                     <label className="w-full py-4 bg-white/5 border border-dashed border-white/10 rounded-xl flex items-center justify-center gap-3 cursor-pointer hover:bg-white/10 transition-all">
                                        {isUploadingStepMedia ? <Loader2 size={14} className="animate-spin text-purple-400" /> : <UploadCloud size={14} />}
                                        <span className="text-[9px] font-black uppercase tracking-widest">Завантажити файл</span>
                                        <input type="file" hidden accept="image/*,video/*" onChange={handleStepMediaUpload} disabled={isUploadingStepMedia} />
                                     </label>
                                  </div>
                               </div>
                            </div>
                         </div>
                       )}
                    </div>
                 </div>
               ) : (
                 <div className="h-full flex flex-col items-center justify-center opacity-20 space-y-4"><Layout size={64} /><p className="text-xs font-black uppercase tracking-[0.3em]">Виберіть розділ</p></div>
               )}
            </div>
          </>
        ) : (
          <div className="flex-1 p-12 overflow-y-auto custom-scrollbar bg-[#0A0C10] text-left">
             <div className="max-w-4xl mx-auto space-y-12 animate-in slide-in-from-bottom-4">
               {/* Settings Tab Content */}
             </div>
          </div>
        )}
      </div>
    </div>
  );

  function handleAddLesson(secId: string) {
    const newId = generateId('l');
    const updated = course.sections.map(s => s.id === secId ? { ...s, lessons: [...s.lessons, { id: newId, title: 'Новий Урок', steps: [] }] } : s);
    onUpdate({ ...course, sections: updated });
    setActiveLessonId(newId);
  }

  function handleAddStep(secId: string, lId: string) {
    const newId = Date.now();
    const updated = course.sections.map(s => s.id === secId ? {
      ...s, lessons: s.lessons.map(l => l.id === lId ? { ...l, steps: [...l.steps, { id: newId, title: 'Новий Крок', type: 'lecture' }] } : l)
    } : s);
    onUpdate({ ...course, sections: updated as Section[] });
    setActiveStepId(newId);
  }
};

export default CourseEditor;

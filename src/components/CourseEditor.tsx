
import React, { useState, useEffect, useRef } from 'react';
import {
   Loader2, X, Trash2, Clapperboard
} from 'lucide-react';
import { Course, Step, Lesson, Section, Language, StaffMember } from '../types';
import { generateEducationalVideo, generateSmartContent, generateCourseStructure } from '../services/gemini';
import { uploadFile, deleteCourseFromDB } from '../services/firebase';
import { searchKnowledge } from '../services/ragService';

// New Modular Components
import EditorHeader from './editor/EditorHeader';
import EditorSidebar from './editor/EditorSidebar';
import StepEditor from './editor/StepEditor';
import LessonEditor from './editor/LessonEditor';
import CourseSettings from './editor/CourseSettings';

interface Props {
   course: Course;
   courses: Course[];
   onUpdate: (course: Course) => void;
   onSave?: (course: Course) => void;
   onSetActiveCourse?: (id: string | null) => void;
   lang: Language;
   staff?: StaffMember[];
}

const generateId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;

const reorder = (list: any[], index: number, direction: 'up' | 'down') => {
   const result = Array.from(list);
   const newIndex = direction === 'up' ? index - 1 : index + 1;
   if (newIndex < 0 || newIndex >= list.length) return list;
   const [removed] = result.splice(index, 1);
   result.splice(newIndex, 0, removed);
   return result;
};

const CourseEditor: React.FC<Props> = ({ course, courses, onUpdate, onSave, onSetActiveCourse, lang, staff = [] }) => {
   const isExtension = course?.isExtensionCourse || false;
   const brandAccent = isExtension ? 'text-purple-400' : 'text-yellow-500';
   const brandBg = isExtension ? 'bg-purple-600' : 'bg-yellow-600';

   const [activeTab, setActiveTab] = useState<'content' | 'settings'>('content');
   const [activeSectionId, setActiveSectionId] = useState<string | null>(course?.sections?.[0]?.id || null);
   const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
   const [activeStepId, setActiveStepId] = useState<number | null>(null);

   const [isSaving, setIsSaving] = useState(false);
   const [isDeleting, setIsDeleting] = useState(false);
   const [saveSuccess, setSaveSuccess] = useState(false);
   const [isGeneratingField, setIsGeneratingField] = useState<string | null>(null);
   const [isGeneratingStructure, setIsGeneratingStructure] = useState(false);
   const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
   const [videoLoadingMessage, setVideoLoadingMessage] = useState('');
   const [showStructureModal, setShowStructureModal] = useState(false);
   const [structurePrompt, setStructurePrompt] = useState('');
   const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
   const [isUploadingMedia, setIsUploadingMedia] = useState(false);
   const [isUploadingStepMedia, setIsUploadingStepMedia] = useState(false);
   const [isUploadingCover, setIsUploadingCover] = useState(false);

   // Audio Recording State (Legacy/Reserved)
   const [isRecording, setIsRecording] = useState(false);
   const mediaRecorderRef = useRef<MediaRecorder | null>(null);
   const audioChunksRef = useRef<Blob[]>([]);

   const activeSection = course?.sections?.find(s => String(s.id) === String(activeSectionId));
   const activeLesson = activeSection?.lessons?.find(l => String(l.id) === String(activeLessonId));
   const activeStep = activeLesson?.steps?.find(s => String(s.id) === String(activeStepId));
   const currentEntity = activeStep || activeLesson || activeSection;

   const loadingMessages = [
      "Ініціалізація Veo 3.1: Налаштування віртуальної студії...",
      "Аналіз теорії (AI Prompt) та технічних нюансів (RAG)...",
      "Рендеринг відео-потоку в HD якості...",
      "Майже готово! Отримуємо ваше навчальне відео...",
      "Завантаження у хмарне сховище Magic Lash..."
   ];

   useEffect(() => {
      let interval: number;
      if (isGeneratingVideo) {
         let index = 0;
         setVideoLoadingMessage(loadingMessages[0]);
         interval = window.setInterval(() => {
            index = (index + 1) % loadingMessages.length;
            setVideoLoadingMessage(loadingMessages[index]);
         }, 8000);
      }
      return () => clearInterval(interval);
   }, [isGeneratingVideo]);

   const handleSmartAutofill = async (field: 'description' | 'aiPrompt' | 'videoPrompt' | 'interactionPrompt', targetLessonId?: string) => {
      setIsGeneratingField(field);
      try {
         // Fetch RAG context
         let ragContext = '';
         const query = activeStep?.title || activeLesson?.title || course.title;
         try {
            const entries = await searchKnowledge(query, [], true);
            if (entries.length > 0) {
               ragContext = entries.slice(0, 3).map(e => `[${e.title}]: ${e.content}`).join('\n\n');
            }
         } catch (ragErr) {
            console.error("RAG search error:", ragErr);
         }

         const context = {
            courseTitle: course.title,
            lessonTitle: activeLesson?.title || '',
            stepTitle: activeStep?.title || '',
            existingContent: targetLessonId ? (activeLesson?.description || '') : ((currentEntity as any)[field] || ''),
            ragContext: ragContext,
            lang: lang
         };

         const content = await generateSmartContent(context, field === 'description' ? 'aiPrompt' : field as any);

         if (targetLessonId) {
            updateLessonField('description', content);
         } else {
            updateCurrentEntity(field, content);
         }
      } catch (e: any) {
         console.error("Smart Fill Error:", e);
         alert(`Помилка Smart Fill: ${e.message || 'Невідома помилка'}. Перевірте консоль розробника або API ліміти.`);
      } finally {
         setIsGeneratingField(null);
      }
   };

   const handleLessonMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !activeLessonId) return;

      setIsUploadingMedia(true);
      try {
         const extension = file.name.includes('.') ? file.name.substring(file.name.lastIndexOf('.')) : '';
         const path = `courses/${course.id}/lessons/${activeLessonId}/media${extension}`;
         const url = await uploadFile(file, path);
         updateLessonField('media', url);
      } catch (err) {
         console.error(err);
         alert("Помилка завантаження медіа.");
      } finally {
         setIsUploadingMedia(false);
      }
   };

   const handleStepMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !activeStepId) return;

      setIsUploadingStepMedia(true);
      try {
         const extension = file.name.includes('.') ? file.name.substring(file.name.lastIndexOf('.')) : '';
         const path = `courses/${course.id}/steps/${activeStepId}/media${extension}`;
         const url = await uploadFile(file, path);
         updateCurrentEntity('media', url);
      } catch (err) {
         console.error(err);
         alert("Помилка завантаження медіа кроку.");
      } finally {
         setIsUploadingStepMedia(false);
      }
   };

   const handleStepGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || files.length === 0 || !activeStepId) return;

      setIsUploadingStepMedia(true);
      try {
         const newUrls: string[] = [];
         for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const path = `courses/${course.id}/steps/${activeStepId}/gallery/${Date.now()}_${file.name}`;
            const url = await uploadFile(file, path);
            newUrls.push(url);
         }
         const currentGallery = activeStep?.gallery || [];
         updateCurrentEntity('gallery', [...currentGallery, ...newUrls]);
      } catch (err) {
         console.error(err);
         alert("Помилка завантаження до галереї.");
      } finally {
         setIsUploadingStepMedia(false);
      }
   };

   const handleRemoveStepGalleryItem = (index: number) => {
      if (!activeStep?.gallery) return;
      const updatedGallery = activeStep.gallery.filter((_, i) => i !== index);
      updateCurrentEntity('gallery', updatedGallery);
   };

   const startRecording = async () => {
      try {
         const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
         const mediaRecorder = new MediaRecorder(stream);
         mediaRecorderRef.current = mediaRecorder;
         audioChunksRef.current = [];

         mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) audioChunksRef.current.push(event.data);
         };

         mediaRecorder.onstop = async () => {
            const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
            const reader = new FileReader();
            reader.readAsDataURL(audioBlob);
            reader.onloadend = () => {
               const base64String = reader.result as string;
               updateCurrentEntity('media', base64String);
            };
            stream.getTracks().forEach(track => track.stop());
         };

         mediaRecorder.start();
         setIsRecording(true);
      } catch (err) {
         console.error("Microphone access denied:", err);
         alert("Доступ до мікрофону відхилено.");
      }
   };

   const stopRecording = () => {
      if (mediaRecorderRef.current && isRecording) {
         mediaRecorderRef.current.stop();
         setIsRecording(false);
      }
   };

   const handleGenerateVideo = async () => {
      if (!activeStep) return;

      if (typeof (window as any).aistudio !== 'undefined') {
         const hasKey = await (window as any).aistudio.hasSelectedApiKey();
         if (!hasKey) {
            await (window as any).aistudio.openSelectKey();
         }
      }

      setIsGeneratingVideo(true);
      try {
         // Формуємо промпт з aiPrompt та ragQuery
         const finalVideoPrompt = `
        TOPIC: ${activeStep.title}. 
        VISUAL CONCEPT: ${activeStep.aiPrompt || 'Professional cinematic educational content.'}.
        TECHNICAL FACTS TO INCLUDE: ${activeStep.ragQuery || 'General beauty industry procedure'}.
        STYLE: High-definition 4K, studio lighting, macro-photography style, educational tone.
      `.trim();

         // Генеруємо Blob відео
         const videoBlob = await generateEducationalVideo(finalVideoPrompt);

         // Завантажуємо в Firebase Storage для постійного доступу
         const fileName = `veo_${activeStep.id}_${Date.now()}.mp4`;
         const storagePath = `courses/${course.id}/steps/${activeStep.id}/videos/${fileName}`;
         const downloadUrl = await uploadFile(videoBlob, storagePath);

         updateCurrentEntity('media', downloadUrl);
         alert("Відео успішно згенеровано та збережено!");
      } catch (e: any) {
         console.error("Veo Generation Error:", e);
         alert("Не вдалося згенерувати відео. Спробуйте уточнити промпти або перевірити API ліміти.");
      } finally {
         setIsGeneratingVideo(false);
      }
   };

   const handleDeleteCourse = async () => {
      if (!course.id || isDeleting) return;
      setIsDeleting(true);
      try {
         await deleteCourseFromDB(course.id);
         if (onSetActiveCourse) onSetActiveCourse(null);
      } catch (e) { alert("Не вдалося видалити програму."); } finally { setIsDeleting(false); setShowDeleteConfirm(false); }
   };

   const updateCourseMeta = (field: string, value: any) => {
      onUpdate({ ...course, [field]: value });
   };

   const updateCourseSettings = (field: string, value: any) => {
      onUpdate({ ...course, settings: { ...(course.settings || {}), [field]: value } });
   };

   const updateLessonField = (field: string, value: any) => {
      if (!activeLessonId) return;
      const updated = course.sections.map(s => {
         if (s.id === activeSectionId) {
            return {
               ...s,
               lessons: s.lessons.map(l => l.id === activeLessonId ? { ...l, [field]: value } : l)
            };
         }
         return s;
      });
      onUpdate({ ...course, sections: updated });
   };

   const updateCurrentEntity = (field: string, value: any) => {
      const updated = course.sections.map(s => {
         if (s.id === activeSectionId) {
            if (activeLessonId) {
               return {
                  ...s, lessons: s.lessons.map(l => {
                     if (l.id === activeLessonId) {
                        if (activeStepId) return { ...l, steps: l.steps.map(st => st.id === activeStepId ? { ...st, [field]: value } : st) };
                        return { ...l, [field]: value };
                     }
                     return l;
                  })
               };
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
      setSaveSuccess(false);
      try {
         await onSave(course);
         setSaveSuccess(true);
         setTimeout(() => setSaveSuccess(false), 3000);
      } catch (e) { console.error(e); } finally { setIsSaving(false); }
   };

   const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setIsUploadingCover(true);
      try {
         const url = await uploadFile(file, `courses/${course.id}/cover`);
         updateCourseMeta('image', url);
      } catch (err) {
         console.error(err);
         alert("Помилка завантаження обкладинки.");
      } finally {
         setIsUploadingCover(false);
      }
   };

   const isVideo = (url?: string): boolean => {
      if (!url) return false;
      return /\.(mp4|webm|ogg)$/.test(url) || url.includes('youtube') || url.includes('vimeo') || url.startsWith('blob:') || url.includes('firebasestorage.googleapis.com');
   };

   return (
      <div className="h-full flex flex-col bg-[#0A0C10] overflow-hidden text-left relative">
         {/* Veo Loading Overlay */}
         {isGeneratingVideo && (
            <div className="fixed inset-0 z-[200] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-center p-10 animate-in fade-in duration-700">
               <div className="relative mb-12">
                  <div className="w-48 h-48 rounded-full border-4 border-white/5 flex items-center justify-center">
                     <Loader2 className={`w-24 h-24 animate-spin ${brandAccent}`} />
                  </div>
                  <div className="absolute inset-0 flex items-center justify-center">
                     <Clapperboard className="text-white opacity-20" size={40} />
                  </div>
               </div>
               <div className="text-center space-y-4 max-w-md">
                  <h3 className="text-2xl font-black text-white uppercase tracking-tight">{videoLoadingMessage}</h3>
                  <p className="text-gray-500 text-xs font-black uppercase tracking-[0.2em]">ARI створює контент наступного покоління (Veo 3.1)</p>
               </div>
               <div className="relative mt-12 w-full max-w-xs">
                  <progress
                     className="absolute inset-0 w-full h-full opacity-0 pointer-events-none"
                     value={40}
                     max={100}
                     aria-label="Прогрес генерації відео"
                  />
                  <div
                     className="w-full h-1 bg-white/5 rounded-full overflow-hidden"
                     aria-hidden="true"
                  >
                     <div className={`h-full ${brandBg} animate-progress-fast w-[40%]`} />
                  </div>
               </div>
            </div>
         )}

         <EditorHeader
            course={course}
            brandBg={brandBg}
            brandAccent={brandAccent}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            setShowStructureModal={setShowStructureModal}
            handleFinalSave={handleFinalSave}
            isSaving={isSaving}
            saveSuccess={saveSuccess}
            onUpdateTitle={(title) => updateCourseMeta('title', title)}
            onUpdatePublished={(val) => updateCourseMeta('isPublished', val)}
            courses={courses}
            onSetActiveCourse={onSetActiveCourse}
         />

         <div className="flex-1 flex overflow-hidden">
            {activeTab === 'content' ? (
               <>
                  <EditorSidebar
                     course={course}
                     activeSectionId={activeSectionId}
                     activeLessonId={activeLessonId}
                     activeStepId={activeStepId}
                     setActiveSectionId={setActiveSectionId}
                     setActiveLessonId={setActiveLessonId}
                     setActiveStepId={setActiveStepId}
                     brandAccent={brandAccent}
                     onAddSection={() => onUpdate({ ...course, sections: [...(course?.sections || []), { id: generateId('sec'), title: 'Новий Модуль', lessons: [] }] })}
                     onAddLesson={handleAddLesson}
                     onAddStep={handleAddStep}
                     onDeleteSection={handleDeleteSection}
                     onDeleteLesson={handleDeleteLesson}
                     onDeleteStep={handleDeleteStep}
                     onMoveSection={handleMoveSection}
                     onMoveLesson={handleMoveLesson}
                     onMoveStep={handleMoveStep}
                  />

                  <div className="flex-1 p-12 overflow-y-auto custom-scrollbar relative z-0">
                     {currentEntity ? (
                        <div className="max-w-4xl mx-auto space-y-10 pb-20 animate-in fade-in duration-500 text-left">
                           {activeStep ? (
                              <StepEditor
                                 activeStep={activeStep}
                                 brandAccent={brandAccent}
                                 brandBg={brandBg}
                                 updateCurrentEntity={updateCurrentEntity}
                                 handleSmartAutofill={handleSmartAutofill}
                                 handleGenerateVideo={handleGenerateVideo}
                                 isGeneratingVideo={isGeneratingVideo}
                                 videoLoadingMessage={videoLoadingMessage}
                                 isVideo={isVideo}
                                 handleStepMediaUpload={handleStepMediaUpload}
                                 handleStepGalleryUpload={handleStepGalleryUpload}
                                 handleRemoveStepGalleryItem={handleRemoveStepGalleryItem}
                                 isUploadingMedia={isUploadingStepMedia}
                                 courseTitle={course.title}
                                 lessonTitle={activeLesson?.title || ''}
                              />
                           ) : activeLesson ? (
                              <LessonEditor
                                 activeLesson={activeLesson}
                                 brandAccent={brandAccent}
                                 brandBg={brandBg}
                                 updateLessonField={updateLessonField}
                                 handleSmartAutofill={handleSmartAutofill}
                                 handleLessonMediaUpload={handleLessonMediaUpload}
                                 isUploadingMedia={isUploadingMedia}
                                 isVideo={isVideo}
                                 onAddStep={() => handleAddStep(activeSectionId!, activeLessonId!)}
                                 setActiveStepId={setActiveStepId}
                              />
                           ) : (
                              <div className="space-y-8">
                                 <div className="space-y-4">
                                    <label htmlFor="element-title" className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest">Назва програми / Модуля</label>
                                    <input
                                       id="element-title"
                                       className="w-full text-4xl font-black bg-transparent border-none focus:ring-0 p-2 text-white outline-none border-b border-transparent focus:border-purple-500/30 transition-all"
                                       value={currentEntity.title}
                                       onChange={(e) => updateCurrentEntity('title', e.target.value)}
                                       placeholder="Назва елементу"
                                       aria-label="Назва елементу"
                                    />
                                 </div>

                                 {!activeLessonId && activeSectionId && (
                                    <div className="p-8 bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] space-y-6">
                                       <div className="flex items-center justify-between">
                                          <h4 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500">Налаштування доступу</h4>
                                          {course.settings?.startDate && activeSection?.unlockDate && (
                                             <span className="px-3 py-1 bg-purple-500/10 text-purple-400 rounded-lg text-[10px] font-black uppercase tracking-widest">
                                                День марафону: {Math.ceil((new Date(activeSection.unlockDate).getTime() - new Date(course.settings.startDate).getTime()) / (1000 * 3600 * 24)) + 1}
                                             </span>
                                          )}
                                       </div>

                                       <div className="space-y-3">
                                          <label htmlFor="unlock-date" className="text-[10px] font-black uppercase text-gray-500 ml-2 tracking-widest">Дата відкриття модуля</label>
                                          <div className="relative">
                                             <input
                                                id="unlock-date"
                                                type="date"
                                                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 px-6 text-[11px] font-black text-white outline-none focus:border-purple-500/30 [color-scheme:dark]"
                                                value={activeSection?.unlockDate || ''}
                                                onChange={(e) => updateCurrentEntity('unlockDate', e.target.value)}
                                                aria-label="Дата відкриття модуля"
                                             />
                                          </div>
                                          <p className="text-[9px] font-medium text-gray-600 uppercase tracking-tight ml-2">
                                             Модуль стане доступним для студентів у вказаний день.
                                          </p>
                                       </div>
                                    </div>
                                 )}
                              </div>
                           )}
                        </div>
                     ) : (
                        <div className="h-full flex flex-col items-center justify-center opacity-20 space-y-4">
                           <Clapperboard size={64} />
                           <p className="text-xs font-black uppercase tracking-[0.3em]">Виберіть розділ для редагування</p>
                        </div>
                     )}
                  </div>
               </>
            ) : (
               <div className="flex-1 p-12 overflow-y-auto custom-scrollbar bg-[#0A0C10] text-left">
                  {activeTab === 'settings' && (
                     <CourseSettings
                        course={course}
                        allStaff={staff}
                        isUploadingCover={isUploadingCover}
                        handleCoverUpload={handleCoverUpload}
                        updateCourseMeta={updateCourseMeta}
                        updateCourseSettings={updateCourseSettings}
                        setShowDeleteConfirm={setShowDeleteConfirm}
                     />
                  )}
               </div>
            )}
         </div>

         {showDeleteConfirm && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-6 animate-in fade-in">
               <div className="bg-[#12141C] border border-red-500/30 w-full max-w-md rounded-[3rem] p-10 shadow-2xl space-y-8 text-center animate-in zoom-in-95">
                  <div className="w-20 h-20 bg-red-500/10 rounded-[2rem] flex items-center justify-center text-red-500 mx-auto border border-red-500/20"><Trash2 size={40} /></div>
                  <h3 className="text-2xl font-black text-white uppercase tracking-tight">Видалити програму?</h3>
                  <p className="text-xs text-gray-500 uppercase tracking-widest">Ви збираєтеся назавжди видалити "{course.title}"</p>
                  <div className="flex gap-4 pt-4">
                     <button onClick={() => setShowDeleteConfirm(false)} className="flex-1 py-5 bg-[#1F232B] text-gray-400 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:text-white transition-all">Назад</button>
                     <button onClick={handleDeleteCourse} disabled={isDeleting} className="flex-1 py-5 bg-red-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2">{isDeleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}Так, видалити</button>
                  </div>
               </div>
            </div>
         )}

         {showStructureModal && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-6 animate-in fade-in">
               <div className="bg-[#12141C] border border-[#1F232B] w-full max-w-2xl rounded-[3rem] p-10 shadow-2xl space-y-8 animate-in zoom-in-95">
                  <div className="flex items-center justify-between">
                     <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-500/20 rounded-xl flex items-center justify-center text-blue-400 border border-blue-500/30 text-left">
                           <Clapperboard size={22} />
                        </div>
                        <div>
                           <h3 className="text-xl font-black text-white uppercase text-left">Генератор Структури</h3>
                           <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest text-left">Створіть цілий курс за один крок</p>
                        </div>
                     </div>
                     <button
                        onClick={() => setShowStructureModal(false)}
                        className="p-2 text-gray-500 hover:text-white transition-colors"
                        title="Закрити"
                        aria-label="Закрити"
                     ><X size={24} /></button>
                  </div>
                  <div className="space-y-4">
                     <p className="text-xs text-gray-400 font-medium text-left">Опишіть тему або надайте план курсу:</p>
                     <textarea
                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-6 text-sm text-white outline-none h-40 focus:border-blue-500/50 transition-all resize-none text-left"
                        placeholder="Наприклад: Курс по нарощуванню вій для початківців..."
                        value={structurePrompt}
                        onChange={(e) => setStructurePrompt(e.target.value)}
                     />
                  </div>
                  <div className="flex gap-4">
                     <button onClick={() => setShowStructureModal(false)} className="flex-1 py-5 bg-[#1F232B] text-gray-400 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:text-white transition-all">Скасувати</button>
                     <button
                        onClick={handleGenerateCourseStructure}
                        disabled={isGeneratingStructure || !structurePrompt.trim()}
                        className="flex-[2] py-5 bg-blue-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl shadow-blue-900/20 flex items-center justify-center gap-3 disabled:opacity-30"
                     >
                        {isGeneratingStructure ? <Loader2 size={16} className="animate-spin" /> : <Clapperboard size={16} />}
                        {isGeneratingStructure ? 'Створюємо...' : 'Згенерувати'}
                     </button>
                  </div>
               </div>
            </div>
         )}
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

   async function handleGenerateCourseStructure() {
      if (!structurePrompt.trim()) return;
      setIsGeneratingStructure(true);
      try {
         const sections = await generateCourseStructure(structurePrompt);
         onUpdate({ ...course, sections });
         setShowStructureModal(false);
         setStructurePrompt('');
         if (sections.length > 0) {
            setActiveSectionId(sections[0].id);
            setActiveLessonId(null);
            setActiveStepId(null);
         }
      } catch (e) {
         console.error(e);
         alert("Не вдалося згенерувати структуру.");
      } finally {
         setIsGeneratingStructure(false);
      }
   }

   function handleDeleteSection(secId: string) {
      const updated = course.sections.filter(s => s.id !== secId);
      onUpdate({ ...course, sections: updated });
      if (activeSectionId === secId) {
         setActiveSectionId(updated[0]?.id || null);
         setActiveLessonId(null);
         setActiveStepId(null);
      }
   }

   function handleDeleteLesson(secId: string, lId: string) {
      const updated = course.sections.map(s => {
         if (s.id === secId) {
            return { ...s, lessons: s.lessons.filter(l => l.id !== lId) };
         }
         return s;
      });
      onUpdate({ ...course, sections: updated });
      if (activeLessonId === lId) {
         setActiveLessonId(null);
         setActiveStepId(null);
      }
   }

   function handleDeleteStep(secId: string, lId: string, stId: number) {
      const updated = course.sections.map(s => {
         if (s.id === secId) {
            return {
               ...s,
               lessons: s.lessons.map(l => {
                  if (l.id === lId) {
                     return { ...l, steps: l.steps.filter(st => st.id !== stId) };
                  }
                  return l;
               })
            };
         }
         return s;
      });
      onUpdate({ ...course, sections: updated });
      if (activeStepId === stId) {
         setActiveStepId(null);
      }
   }

   function handleMoveSection(secId: string, direction: 'up' | 'down') {
      const index = course.sections.findIndex(s => s.id === secId);
      const updated = reorder(course.sections, index, direction);
      onUpdate({ ...course, sections: updated });
   }

   function handleMoveLesson(secId: string, lId: string, direction: 'up' | 'down') {
      const updated = course.sections.map(s => {
         if (s.id === secId) {
            const index = s.lessons.findIndex(l => l.id === lId);
            const lessons = reorder(s.lessons, index, direction);
            return { ...s, lessons };
         }
         return s;
      });
      onUpdate({ ...course, sections: updated });
   }

   function handleMoveStep(secId: string, lId: string, stId: number, direction: 'up' | 'down') {
      const updated = course.sections.map(s => {
         if (s.id === secId) {
            return {
               ...s,
               lessons: s.lessons.map(l => {
                  if (l.id === lId) {
                     const index = l.steps.findIndex(st => st.id === stId);
                     const steps = reorder(l.steps, index, direction);
                     return { ...l, steps };
                  }
                  return l;
               })
            };
         }
         return s;
      });
      onUpdate({ ...course, sections: updated });
   }
};

export default CourseEditor;

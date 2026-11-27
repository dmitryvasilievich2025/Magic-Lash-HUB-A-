import React, { useState, useMemo } from 'react';
import {
  Save, Loader2, Sparkles, RefreshCw, Layout, Plus, ImageIcon, Zap, UploadCloud,
  X, Trash2, Eye, EyeOff, Settings as SettingsIcon, DollarSign, Folder, Book,
  ChevronRight, ChevronDown, AlignLeft, Users, Clock, Sparkle, Check, BrainCircuit,
  Globe, Lock, AlertTriangle, Bot, Database, Layers, Sliders, Video, Play
} from 'lucide-react';
import { Course, CourseMember, CourseSettings, Section, Language } from '../types';
import { generateSmartContent, generateCourseStructure, generateCourseSummary } from '../services/gemini';
import { uploadFile, deleteCourseFromDB } from '../services/firebase';

interface Props {
  course: Course;
  courses: Course[];
  onUpdate: (course: Course) => void;
  onSave?: (course: Course) => Promise<any> | any;
  onSetActiveCourse?: (id: string | null) => void;
  onCreateCourse?: () => Promise<any> | void;
  lang: Language;
}

const generateId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const CourseEditor: React.FC<Props> = ({ course, courses, onUpdate, onSave, onSetActiveCourse, onCreateCourse, lang }) => {
  const isExtension = course?.isExtensionCourse || false;
  const brandAccent = isExtension ? 'text-purple-400' : 'text-amber-400';
  const brandBg = isExtension ? 'bg-purple-600' : 'bg-amber-600';

  const [activeTab, setActiveTab] = useState<'content' | 'settings'>('content');
  const [activeSectionId, setActiveSectionId] = useState<string | null>(course?.sections?.[0]?.id || null);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<number | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [isGeneratingField, setIsGeneratingField] = useState<string | null>(null);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [isUploadingStepMedia, setIsUploadingStepMedia] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isUploadingPreviewVideo, setIsUploadingPreviewVideo] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showStructureModal, setShowStructureModal] = useState(false);
  const [structurePrompt, setStructurePrompt] = useState('');
  const [isGeneratingStructure, setIsGeneratingStructure] = useState(false);

  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamRole, setNewTeamRole] = useState<'instructor' | 'curator'>('instructor');
  const [newCustomKey, setNewCustomKey] = useState('');
  const [newCustomValue, setNewCustomValue] = useState('');

  const t = useMemo(() => ({
    uk: {
      programLabel: 'Програма',
      contentTab: 'Контент',
      settingsTab: 'Налаштування',
      save: 'Зберегти',
      saved: 'Збережено',
      newProgram: 'Нова програма',
      switchProgram: 'Активна програма',
      planTitle: 'План Навчання',
      aiStructure: 'AI Структура',
      selectSection: 'Виберіть розділ',
      settingsTitle: 'Налаштування програми',
      settingsSubtitle: 'Керуйте вітриною, ціною, обкладинкою, правилами проходження та власними параметрами.',
      generalSection: 'Основна інформація',
      titleLabel: 'Назва програми',
      categoryLabel: 'Категорія',
      categoryPlaceholder: 'Напр.: Ламінування / Нарощування / Бізнес',
      brandDirection: 'Напрямок бренду',
      laminationBrand: 'InLei® Lamination',
      extensionBrand: 'Magic Lash Extensions',
      descriptionLabel: 'Опис для вітрини',
      aiSummary: 'AI Опис',
      visibilityLabel: 'Видимість',
      visPublic: 'Публічна',
      visUnlisted: 'За посиланням',
      visPrivate: 'Приватна',
      publishedLabel: 'Статус на вітрині',
      publishedOn: 'Опубліковано',
      publishedOff: 'Чернетка',
      pricingSection: 'Ціна та ліміти',
      priceLabel: 'Вартість',
      currencyLabel: 'Валюта',
      timeLimitLabel: 'Обмеження доступу (днів)',
      timeLimitHint: '0 — безстроково',
      participationLimitLabel: 'Ліміт учасників',
      participationHint: '0 — без ліміту',
      mediaSection: 'Обкладинка та превʼю-відео',
      coverUrlLabel: 'URL обкладинки',
      uploadCover: 'Завантажити фото',
      previewVideoLabel: 'URL превʼю-відео (при наведенні)',
      uploadVideo: 'Завантажити відео',
      learningSection: 'Правила навчання',
      paceLabel: 'Темп проходження',
      paceSelf: 'У власному темпі',
      paceScheduled: 'За розкладом',
      accessModeLabel: 'Доступ до завдань',
      accessAny: 'У будь-якому порядку',
      accessLinear: 'Послідовно (крок за кроком)',
      requireVideo: 'Вимагати перегляд відео перед переходом',
      autoPlayNext: 'Автоматично відкривати наступний крок',
      teamSection: 'Викладачі та куратори програми',
      teamEmpty: 'Ще не додано жодного викладача або куратора.',
      memberNamePlaceholder: 'Імʼя викладача / куратора',
      roleInstructor: 'Інструктор',
      roleCurator: 'Куратор',
      addMember: 'Додати',
      customSection: 'Додаткові параметри (можна додавати свої)',
      customEmpty: 'Додайте власні параметри: формат, сертифікат, стартовий набір, бонуси тощо.',
      customKeyPlaceholder: 'Назва параметра (напр. Сертифікат)',
      customValPlaceholder: 'Значення (напр. Міжнародний InLei®)',
      addParam: 'Додати параметр',
      dangerSection: 'Небезпечна зона',
      dangerHint: 'Видалення програми повністю прибере її з вітрини та бази даних.',
      deleteProgram: 'Видалити програму',
      confirmDelete: 'Підтвердити видалення',
      cancel: 'Скасувати',
      structureModalTitle: 'AI-генератор структури програми',
      structureModalHint: 'Вставте конспект, тези чи програму курсу — ARI розібʼє її на модулі, уроки та кроки.',
      generateBtn: 'Згенерувати модулі',
    },
    en: {
      programLabel: 'Program',
      contentTab: 'Content',
      settingsTab: 'Settings',
      save: 'Save',
      saved: 'Saved',
      newProgram: 'New Program',
      switchProgram: 'Active Program',
      planTitle: 'Curriculum Plan',
      aiStructure: 'AI Structure',
      selectSection: 'Select a section',
      settingsTitle: 'Program Settings',
      settingsSubtitle: 'Configure showcase visibility, pricing, media covers, pacing rules, and custom attributes.',
      generalSection: 'General Information',
      titleLabel: 'Program Title',
      categoryLabel: 'Category',
      categoryPlaceholder: 'e.g. Lamination / Extensions / Business',
      brandDirection: 'Brand Direction',
      laminationBrand: 'InLei® Lamination',
      extensionBrand: 'Magic Lash Extensions',
      descriptionLabel: 'Showcase Description',
      aiSummary: 'AI Summary',
      visibilityLabel: 'Visibility',
      visPublic: 'Public',
      visUnlisted: 'Unlisted',
      visPrivate: 'Private',
      publishedLabel: 'Showcase Status',
      publishedOn: 'Published',
      publishedOff: 'Draft',
      pricingSection: 'Pricing & Limits',
      priceLabel: 'Price',
      currencyLabel: 'Currency',
      timeLimitLabel: 'Access Limit (days)',
      timeLimitHint: '0 — unlimited',
      participationLimitLabel: 'Participant Limit',
      participationHint: '0 — unlimited',
      mediaSection: 'Cover Image & Hover Video',
      coverUrlLabel: 'Cover Image URL',
      uploadCover: 'Upload Image',
      previewVideoLabel: 'Hover Preview Video URL',
      uploadVideo: 'Upload Video',
      learningSection: 'Learning Rules',
      paceLabel: 'Learning Pace',
      paceSelf: 'Self-paced',
      paceScheduled: 'Scheduled',
      accessModeLabel: 'Task Access Order',
      accessAny: 'Any order',
      accessLinear: 'Linear (step by step)',
      requireVideo: 'Require video watch before proceeding',
      autoPlayNext: 'Auto-advance to next step',
      teamSection: 'Program Instructors & Curators',
      teamEmpty: 'No instructors or curators added yet.',
      memberNamePlaceholder: 'Instructor or curator name',
      roleInstructor: 'Instructor',
      roleCurator: 'Curator',
      addMember: 'Add',
      customSection: 'Custom Parameters (add your own)',
      customEmpty: 'Add custom fields like Certificate, Format, Starter Kit, or Bonuses.',
      customKeyPlaceholder: 'Parameter name (e.g. Certificate)',
      customValPlaceholder: 'Value (e.g. International InLei®)',
      addParam: 'Add Parameter',
      dangerSection: 'Danger Zone',
      dangerHint: 'Deleting this program removes it permanently from Showcase and Firestore.',
      deleteProgram: 'Delete Program',
      confirmDelete: 'Confirm Delete',
      cancel: 'Cancel',
      structureModalTitle: 'AI Program Structure Generator',
      structureModalHint: 'Paste an outline or notes — ARI will organize it into modules, lessons, and steps.',
      generateBtn: 'Generate Modules',
    },
  }[lang]), [lang]);

  const activeSection = course?.sections?.find(s => String(s.id) === String(activeSectionId));
  const activeLesson = activeSection?.lessons?.find(l => String(l.id) === String(activeLessonId));
  const activeStep = activeLesson?.steps?.find(s => String(s.id) === String(activeStepId));
  const currentEntity = activeStep || activeLesson || activeSection;
  const settings: CourseSettings = course.settings || {};

  const updateCourseMeta = (field: keyof Course, value: any) => onUpdate({ ...course, [field]: value });

  const updateCourseSettings = (patch: Partial<CourseSettings>) => {
    onUpdate({
      ...course,
      settings: {
        ...(course.settings || {}),
        ...patch,
      },
    });
  };

  const handleSmartAutofill = async (field: 'description' | 'aiPrompt' | 'videoPrompt' | 'interactionPrompt' | 'ragQuery', targetLessonId?: string) => {
    const context = {
      courseTitle: course.title,
      lessonTitle: activeLesson?.title || '',
      stepTitle: activeStep?.title || '',
      existingContent: targetLessonId ? (activeLesson?.description || '') : ((currentEntity as any)?.[field] || ''),
    };

    setIsGeneratingField(field);
    try {
      const apiField = field === 'ragQuery' ? 'aiPrompt' : field;
      const content = await generateSmartContent(context, apiField === 'description' ? 'aiPrompt' : (apiField as any));
      if (targetLessonId) {
        updateLessonField('description', content);
      } else {
        updateCurrentEntity(field, content);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsGeneratingField(null);
    }
  };

  const handleGenerateCourseSummary = async () => {
    setIsGeneratingSummary(true);
    try {
      const summary = await generateCourseSummary(course);
      if (summary) updateCourseMeta('description', summary);
    } catch (e: any) {
      setSaveError(e?.message || 'AI error');
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const handleGenerateStructure = async () => {
    if (!structurePrompt.trim()) return;
    setIsGeneratingStructure(true);
    try {
      const sections = await generateCourseStructure(structurePrompt);
      onUpdate({ ...course, sections: [...(course.sections || []), ...sections] });
      if (sections[0]) setActiveSectionId(sections[0].id);
      setShowStructureModal(false);
      setStructurePrompt('');
    } catch (e: any) {
      setSaveError(e?.message || 'AI generation failed');
    } finally {
      setIsGeneratingStructure(false);
    }
  };

  const handleStepMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeStepId) return;
    setIsUploadingStepMedia(true);
    try {
      const url = await uploadFile(file, `courses/${course.id}/steps/${activeStepId}/media`);
      updateCurrentEntity('media', url);
    } catch (err: any) {
      setSaveError(err?.message || 'Upload failed');
    } finally {
      setIsUploadingStepMedia(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingCover(true);
    setSaveError('');
    try {
      const url = await uploadFile(file, `courses/${course.id}/cover-${Date.now()}`);
      updateCourseMeta('image', url);
    } catch (err: any) {
      setSaveError(err?.message || 'Upload failed');
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handlePreviewVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingPreviewVideo(true);
    setSaveError('');
    try {
      const url = await uploadFile(file, `courses/${course.id}/preview-${Date.now()}`);
      updateCourseMeta('previewVideo', url);
    } catch (err: any) {
      setSaveError(err?.message || 'Upload failed');
    } finally {
      setIsUploadingPreviewVideo(false);
    }
  };

  const updateLessonField = (field: string, value: any) => {
    if (!activeLessonId) return;
    const updated = course.sections.map(s =>
      s.id === activeSectionId
        ? { ...s, lessons: s.lessons.map(l => (l.id === activeLessonId ? { ...l, [field]: value } : l)) }
        : s
    );
    onUpdate({ ...course, sections: updated });
  };

  const updateCurrentEntity = (field: string, value: any) => {
    const updated = course.sections.map(s => {
      if (s.id === activeSectionId) {
        if (activeLessonId) {
          return {
            ...s,
            lessons: s.lessons.map(l => {
              if (l.id === activeLessonId) {
                if (activeStepId) return { ...l, steps: l.steps.map(st => (st.id === activeStepId ? { ...st, [field]: value } : st)) };
                return { ...l, [field]: value };
              }
              return l;
            }),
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
    setSaveError('');
    try {
      await Promise.resolve(onSave(course));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (e: any) {
      setSaveError(e?.message || 'Save failed');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCourse = async () => {
    setIsDeleting(true);
    setSaveError('');
    try {
      await deleteCourseFromDB(course.id);
      const remaining = courses.filter(c => c.id !== course.id);
      onSetActiveCourse?.(remaining[0]?.id || null);
      setShowDeleteConfirm(false);
    } catch (e: any) {
      setSaveError(e?.message || 'Delete failed');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAddTeamMember = () => {
    const trimmed = newTeamName.trim();
    if (!trimmed) return;
    const member: CourseMember = {
      id: generateId('tm'),
      name: trimmed,
      role: newTeamRole,
      joinedAt: new Date().toISOString().split('T')[0],
    };
    updateCourseMeta('team', [...(course.team || []), member]);
    setNewTeamName('');
  };

  const handleRemoveTeamMember = (memberId: string) => {
    updateCourseMeta('team', (course.team || []).filter(m => m.id !== memberId));
  };

  const handleAddCustomField = () => {
    const key = newCustomKey.trim();
    if (!key) return;
    const next = [...(settings.customFields || []), { id: generateId('cf'), key, value: newCustomValue.trim() }];
    updateCourseSettings({ customFields: next });
    setNewCustomKey('');
    setNewCustomValue('');
  };

  const handleUpdateCustomField = (id: string, patch: { key?: string; value?: string }) => {
    const next = (settings.customFields || []).map(f => (f.id === id ? { ...f, ...patch } : f));
    updateCourseSettings({ customFields: next });
  };

  const handleDeleteCustomField = (id: string) => {
    updateCourseSettings({ customFields: (settings.customFields || []).filter(f => f.id !== id) });
  };

  return (
    <div className="h-full flex flex-col bg-[#0A0C10] overflow-hidden text-left relative">
      <header className="min-h-20 py-4 bg-[#12141C] border-b border-[#1F232B] flex flex-wrap items-center justify-between gap-4 px-6 md:px-10 shrink-0 z-30">
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <div className={`w-11 h-11 ${brandBg}/15 rounded-2xl flex items-center justify-center ${brandAccent} border border-current/25 shrink-0`}>
            <BrainCircuit size={22} />
          </div>
          <div className="text-left min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-0.5 text-gray-500">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em]">{t.programLabel}</span>
              <ChevronRight size={10} />
              {courses.length > 1 && onSetActiveCourse && (
                <select
                  aria-label={t.switchProgram}
                  value={course.id}
                  onChange={e => onSetActiveCourse(e.target.value)}
                  className="bg-[#0A0C10] border border-[#1F232B] rounded-lg px-2 py-0.5 text-[11px] font-bold text-gray-300 focus:outline-none focus:border-purple-500 max-w-[200px]"
                >
                  {courses.map(c => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              )}
            </div>
            <input
              className="text-xl md:text-2xl font-black bg-transparent border-none focus:ring-0 p-0 text-white outline-none w-full max-w-[440px] truncate"
              value={course.title}
              onChange={(e) => updateCourseMeta('title', e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex bg-[#0A0C10] p-1 rounded-xl border border-[#1F232B]">
            <button
              type="button"
              onClick={() => setActiveTab('content')}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'content' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              <AlignLeft size={14} /> {t.contentTab}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'settings' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              <SettingsIcon size={14} /> {t.settingsTab}
            </button>
          </div>
          <button
            type="button"
            onClick={handleFinalSave}
            disabled={isSaving}
            className={`px-6 py-2.5 ${saveSuccess ? 'bg-emerald-600' : 'bg-amber-500 hover:bg-amber-400 text-black'} rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors whitespace-nowrap shrink-0`}
          >
            {isSaving ? <Loader2 size={14} className="animate-spin" /> : saveSuccess ? <Check size={14} /> : <Save size={14} />}
            <span>{saveSuccess ? t.saved : t.save}</span>
          </button>
        </div>
      </header>

      {saveError && (
        <div role="alert" className="mx-6 md:mx-10 mt-4 p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-center justify-between gap-3">
          <span className="flex items-center gap-2"><AlertTriangle size={15} /> {saveError}</span>
          <button type="button" onClick={() => setSaveError('')} className="p-1 hover:text-white"><X size={14} /></button>
        </div>
      )}

      <div className="flex-1 flex overflow-hidden min-h-0">
        {activeTab === 'content' ? (
          <>
            <div className="w-72 md:w-80 border-r border-[#1F232B] bg-[#12141C]/50 p-5 flex flex-col h-full overflow-y-auto custom-scrollbar relative z-20 shrink-0">
              <div className="flex items-center justify-between mb-5 px-1 shrink-0 gap-2">
                <h3 className="text-[11px] font-bold uppercase text-gray-400 tracking-widest">{t.planTitle}</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowStructureModal(true)}
                    title={t.aiStructure}
                    className="px-2.5 py-1.5 bg-purple-600/15 hover:bg-purple-600/25 border border-purple-500/30 rounded-lg text-[10px] font-bold text-purple-300 flex items-center gap-1 transition-colors whitespace-nowrap"
                  >
                    <Sparkles size={12} /> AI
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdate({ ...course, sections: [...(course?.sections || []), { id: generateId('sec'), title: 'Новий Модуль', lessons: [] }] })}
                    className="p-1.5 bg-white/5 hover:bg-white/10 rounded-lg text-gray-300 transition-colors"
                    aria-label="Додати модуль"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
              <div className="space-y-3 pb-24">
                {course.sections?.map((section) => (
                  <div key={section.id} className="space-y-1">
                    <div
                      onClick={() => { setActiveSectionId(section.id); setActiveLessonId(null); setActiveStepId(null); }}
                      className={`group flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all border ${activeSectionId === section.id && !activeLessonId ? 'bg-[#1F232B] border-gray-600 text-white' : 'border-transparent hover:bg-white/5 text-gray-400'}`}
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <Folder size={16} className={activeSectionId === section.id ? brandAccent : 'text-gray-600'} />
                        <span className="text-xs font-bold uppercase truncate">{section.title}</span>
                      </div>
                      <button type="button" onClick={(e) => { e.stopPropagation(); handleAddLesson(section.id); }} className="p-1 opacity-0 group-hover:opacity-100 hover:text-white transition-all"><Plus size={12} /></button>
                    </div>
                    {activeSectionId === section.id && (
                      <div className="pl-4 space-y-1 border-l border-[#1F232B] ml-3 my-1">
                        {section.lessons.map((lesson) => (
                          <div key={lesson.id} className="space-y-1">
                            <div
                              onClick={() => { setActiveLessonId(lesson.id); setActiveStepId(null); }}
                              className={`group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${activeLessonId === lesson.id && !activeStepId ? 'bg-white/5 text-white' : 'text-gray-400 hover:text-gray-200'}`}
                            >
                              <div className="flex items-center gap-2 overflow-hidden"><Book size={14} /><span className="text-xs font-semibold truncate">{lesson.title}</span></div>
                              <button type="button" onClick={(e) => { e.stopPropagation(); handleAddStep(section.id, lesson.id); }} className="p-1 opacity-0 group-hover:opacity-100 hover:text-white transition-all"><Plus size={10} /></button>
                            </div>
                            {activeLessonId === lesson.id && (
                              <div className="pl-4 space-y-1 border-l border-[#1F232B] ml-2">
                                {lesson.steps.map((step) => (
                                  <div
                                    key={step.id}
                                    onClick={() => setActiveStepId(step.id)}
                                    className={`group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${activeStepId === step.id ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'}`}
                                  >
                                    <div className="flex items-center gap-2 overflow-hidden">
                                      <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${step.type === 'quiz' ? 'bg-orange-500' : step.type === 'interaction' ? 'bg-indigo-500' : 'bg-blue-500'}`} />
                                      <span className="text-[11px] font-medium truncate">{step.title}</span>
                                    </div>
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

            <div className="flex-1 p-6 md:p-10 overflow-y-auto custom-scrollbar relative z-0 bg-[#0A0C10]">
              {currentEntity ? (
                <div className="max-w-4xl mx-auto space-y-10 pb-32 animate-in fade-in duration-500 text-left">
                  <div className="space-y-8">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="space-y-2 flex-1 min-w-[240px]">
                        <label className="text-[11px] font-bold uppercase text-gray-400 tracking-widest">Назва елементу</label>
                        <input
                          className="w-full text-2xl md:text-3xl font-black bg-transparent border-b border-white/10 focus:border-purple-500/50 py-2 text-white outline-none transition-colors"
                          value={currentEntity.title}
                          onChange={(e) => updateCurrentEntity('title', e.target.value)}
                        />
                      </div>
                      {activeStep && (
                        <div className="space-y-2 min-w-[210px]">
                          <label className="text-[11px] font-bold uppercase text-gray-400 tracking-widest flex items-center gap-2"><Layers size={12} /> Тип Кроку</label>
                          <div className="relative">
                            <select
                              className="w-full bg-[#12141C] border border-[#1F232B] rounded-xl px-4 py-3 text-xs font-bold text-white outline-none appearance-none cursor-pointer"
                              value={activeStep.type}
                              onChange={(e) => updateCurrentEntity('type', e.target.value)}
                            >
                              <option value="lecture">Лекція (Відео/Текст)</option>
                              <option value="quiz">Тестування (Quiz)</option>
                              <option value="interaction">ARI Взаємодія (Інтерактив)</option>
                            </select>
                            <ChevronDown size={14} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                          </div>
                        </div>
                      )}
                    </div>

                    {activeStep && (
                      <div className="space-y-10">
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold uppercase text-gray-400 tracking-widest">Опис кроку / Теорія</label>
                            <button
                              type="button"
                              onClick={() => handleSmartAutofill('description')}
                              disabled={isGeneratingField === 'description'}
                              className="text-xs font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1.5"
                            >
                              {isGeneratingField === 'description' ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} AI Fill
                            </button>
                          </div>
                          <textarea
                            className="w-full bg-[#12141C] border border-[#1F232B] rounded-2xl p-6 text-sm text-gray-200 outline-none h-44 resize-none focus:border-purple-500/40 transition-colors custom-scrollbar"
                            value={activeStep.description || ''}
                            onChange={(e) => updateCurrentEntity('description', e.target.value)}
                          />
                        </div>

                        {activeStep.type === 'interaction' && (
                          <div className="p-8 bg-indigo-900/10 border border-indigo-500/20 rounded-3xl space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-4">
                              <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-indigo-600/20 rounded-2xl flex items-center justify-center text-indigo-400 border border-indigo-500/20">
                                  <Zap size={24} />
                                </div>
                                <div>
                                  <h4 className="text-lg font-black text-white uppercase tracking-tight">Стратегія взаємодії ARI</h4>
                                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Налаштування поведінки ментора для цього кроку</p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleSmartAutofill('interactionPrompt')}
                                className="px-4 py-2.5 bg-[#0A0C10] border border-indigo-500/30 rounded-xl text-xs font-bold text-indigo-300 flex items-center gap-2 hover:bg-indigo-500/10 transition-colors"
                              >
                                <Sparkle size={14} /> Smart Script
                              </button>
                            </div>
                            <textarea
                              className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-5 text-sm text-gray-200 outline-none h-40 resize-none focus:border-indigo-500/50 transition-colors custom-scrollbar"
                              value={activeStep.interactionPrompt || ''}
                              onChange={(e) => updateCurrentEntity('interactionPrompt', e.target.value)}
                              placeholder="Опишіть тон ARI, ключові терміни, які треба перевірити, та запитання до студента..."
                            />
                          </div>
                        )}

                        <div className="space-y-4">
                          <h3 className="text-[11px] font-bold uppercase text-gray-400 tracking-widest flex items-center gap-2"><Bot size={14} /> База Знань кроку (ARI)</h3>
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            <div className="p-6 bg-purple-900/10 border border-purple-500/20 rounded-3xl space-y-3">
                              <div className="flex items-center justify-between">
                                <label className="text-[11px] font-bold uppercase text-purple-300 tracking-wider">AI Prompt</label>
                                <button type="button" onClick={() => handleSmartAutofill('aiPrompt')} className="text-xs font-bold text-purple-400 flex items-center gap-1.5"><RefreshCw size={12} /> Optimize</button>
                              </div>
                              <textarea className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl p-4 text-xs text-gray-300 outline-none h-28 resize-none custom-scrollbar font-mono" value={activeStep.aiPrompt || ''} onChange={(e) => updateCurrentEntity('aiPrompt', e.target.value)} placeholder="Інструкції для ментора..." />
                            </div>
                            <div className="p-6 bg-blue-900/10 border border-blue-500/20 rounded-3xl space-y-3">
                              <div className="flex items-center justify-between">
                                <label className="text-[11px] font-bold uppercase text-blue-300 tracking-wider flex items-center gap-1.5"><Database size={12} /> RAG Query</label>
                                <button type="button" onClick={() => handleSmartAutofill('ragQuery')} className="text-xs font-bold text-blue-400 flex items-center gap-1.5"><RefreshCw size={12} /> AI Gen</button>
                              </div>
                              <textarea className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl p-4 text-xs text-gray-300 outline-none h-28 resize-none custom-scrollbar font-mono" value={activeStep.ragQuery || ''} onChange={(e) => updateCurrentEntity('ragQuery', e.target.value)} placeholder="Технічні факти..." />
                            </div>
                          </div>
                        </div>

                        <div className="p-6 bg-[#12141C] border border-[#1F232B] rounded-3xl space-y-4">
                          <div className="flex items-center gap-3"><ImageIcon size={18} className={brandAccent} /><h4 className="text-sm font-black text-white uppercase tracking-tight">Медіа кроку</h4></div>
                          <input className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl py-3 px-4 text-xs text-gray-200 outline-none focus:border-purple-500/50" value={activeStep.media || ''} onChange={(e) => updateCurrentEntity('media', e.target.value)} placeholder="https://..." />
                          <label className="w-full py-3.5 bg-white/5 border border-dashed border-white/15 rounded-xl flex items-center justify-center gap-2.5 cursor-pointer hover:bg-white/10 transition-colors">
                            {isUploadingStepMedia ? <Loader2 size={14} className="animate-spin text-purple-400" /> : <UploadCloud size={15} />}
                            <span className="text-xs font-bold uppercase tracking-wider text-gray-300">Завантажити файл</span>
                            <input type="file" hidden accept="image/*,video/*" onChange={handleStepMediaUpload} disabled={isUploadingStepMedia} />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center opacity-30 space-y-4"><Layout size={56} /><p className="text-xs font-bold uppercase tracking-[0.25em]">{t.selectSection}</p></div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 p-6 md:p-10 overflow-y-auto custom-scrollbar bg-[#0A0C10] text-left">
            <div className="max-w-4xl mx-auto space-y-8 pb-24 animate-in fade-in duration-300">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F232B] pb-6">
                <div className="space-y-1">
                  <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight">{t.settingsTitle}</h2>
                  <p className="text-sm text-gray-400">{t.settingsSubtitle}</p>
                </div>
                {onCreateCourse && (
                  <button
                    type="button"
                    onClick={onCreateCourse}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Plus size={15} />
                    <span>{t.newProgram}</span>
                  </button>
                )}
              </div>

              {/* 1. Основна інформація та видимість */}
              <section className="rounded-3xl border border-[#1F232B] bg-[#12141C] p-6 md:p-8 space-y-6">
                <h3 className="text-xs font-bold uppercase tracking-widest text-purple-400 flex items-center gap-2">
                  <Sliders size={14} /> {t.generalSection}
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.titleLabel}</span>
                    <input
                      value={course.title}
                      onChange={e => updateCourseMeta('title', e.target.value)}
                      className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-sm font-semibold text-white focus:outline-none focus:border-purple-500"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.categoryLabel}</span>
                    <input
                      value={settings.category || ''}
                      onChange={e => updateCourseSettings({ category: e.target.value })}
                      placeholder={t.categoryPlaceholder}
                      className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-purple-500"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">{t.brandDirection}</span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateCourseMeta('isExtensionCourse', false)}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${!isExtension ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-[#0A0C10] border-[#1F232B] text-gray-400 hover:text-white'}`}
                      >
                        {t.laminationBrand}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCourseMeta('isExtensionCourse', true)}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${isExtension ? 'bg-purple-500/15 border-purple-500/40 text-purple-300' : 'bg-[#0A0C10] border-[#1F232B] text-gray-400 hover:text-white'}`}
                      >
                        {t.extensionBrand}
                      </button>
                    </div>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.visibilityLabel}</span>
                    <select
                      value={settings.visibility || 'public'}
                      onChange={e => updateCourseSettings({ visibility: e.target.value as CourseSettings['visibility'] })}
                      className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-purple-500"
                    >
                      <option value="public">{t.visPublic}</option>
                      <option value="unlisted">{t.visUnlisted}</option>
                      <option value="private">{t.visPrivate}</option>
                    </select>
                  </label>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">{t.publishedLabel}</span>
                    <button
                      type="button"
                      onClick={() => updateCourseMeta('isPublished', !course.isPublished)}
                      className={`w-full py-3 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                        course.isPublished ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-[#0A0C10] border-[#1F232B] text-gray-400 hover:text-white'
                      }`}
                    >
                      {course.isPublished ? <><Eye size={14} /> {t.publishedOn}</> : <><EyeOff size={14} /> {t.publishedOff}</>}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.descriptionLabel}</span>
                    <button
                      type="button"
                      onClick={handleGenerateCourseSummary}
                      disabled={isGeneratingSummary}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-400 hover:text-purple-300"
                    >
                      {isGeneratingSummary ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                      <span>{t.aiSummary}</span>
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={course.description || ''}
                    onChange={e => updateCourseMeta('description', e.target.value)}
                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-sm text-gray-200 focus:outline-none focus:border-purple-500 custom-scrollbar"
                  />
                </div>
              </section>

              {/* 2. Ціноутворення та ліміти */}
              <section className="rounded-3xl border border-[#1F232B] bg-[#12141C] p-6 md:p-8 space-y-6">
                <h3 className="text-xs font-bold uppercase tracking-widest text-amber-400 flex items-center gap-2">
                  <DollarSign size={14} /> {t.pricingSection}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.priceLabel}</span>
                    <input
                      type="number"
                      min={0}
                      value={course.price ?? 0}
                      onChange={e => updateCourseMeta('price', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-purple-500"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.currencyLabel}</span>
                    <select
                      value={course.currency || 'USD'}
                      onChange={e => updateCourseMeta('currency', e.target.value)}
                      className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none focus:border-purple-500"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="UAH">UAH (₴)</option>
                    </select>
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.timeLimitLabel}</span>
                    <input
                      type="number"
                      min={0}
                      placeholder={t.timeLimitHint}
                      value={settings.timeLimitDays ?? 0}
                      onChange={e => updateCourseSettings({ timeLimitDays: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-purple-500"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.participationLimitLabel}</span>
                    <input
                      type="number"
                      min={0}
                      placeholder={t.participationHint}
                      value={settings.participationLimit ?? 0}
                      onChange={e => updateCourseSettings({ participationLimit: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-purple-500"
                    />
                  </label>
                </div>
              </section>

              {/* 3. Обкладинка та прев'ю-відео */}
              <section className="rounded-3xl border border-[#1F232B] bg-[#12141C] p-6 md:p-8 space-y-6">
                <h3 className="text-xs font-bold uppercase tracking-widest text-blue-400 flex items-center gap-2">
                  <ImageIcon size={14} /> {t.mediaSection}
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <label className="block space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.coverUrlLabel}</span>
                      <input
                        value={course.image || ''}
                        onChange={e => updateCourseMeta('image', e.target.value)}
                        placeholder="https://..."
                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-xs font-mono text-gray-200 focus:outline-none focus:border-purple-500"
                      />
                    </label>
                    <label className="w-full py-3 bg-white/5 hover:bg-white/10 border border-dashed border-white/15 rounded-xl flex items-center justify-center gap-2 cursor-pointer text-xs font-bold text-gray-300 transition-colors">
                      {isUploadingCover ? <Loader2 size={14} className="animate-spin text-purple-400" /> : <UploadCloud size={14} />}
                      <span>{t.uploadCover}</span>
                      <input type="file" hidden accept="image/*" onChange={handleCoverUpload} disabled={isUploadingCover} />
                    </label>
                    {course.image && (
                      <div className="h-36 rounded-2xl overflow-hidden border border-[#1F232B] bg-[#0A0C10]">
                        <img src={course.image} alt={course.title} className="w-full h-full object-cover" />
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <label className="block space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5"><Video size={12} /> {t.previewVideoLabel}</span>
                      <input
                        value={course.previewVideo || ''}
                        onChange={e => updateCourseMeta('previewVideo', e.target.value)}
                        placeholder="https://..."
                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-xs font-mono text-gray-200 focus:outline-none focus:border-purple-500"
                      />
                    </label>
                    <label className="w-full py-3 bg-white/5 hover:bg-white/10 border border-dashed border-white/15 rounded-xl flex items-center justify-center gap-2 cursor-pointer text-xs font-bold text-gray-300 transition-colors">
                      {isUploadingPreviewVideo ? <Loader2 size={14} className="animate-spin text-purple-400" /> : <Play size={14} />}
                      <span>{t.uploadVideo}</span>
                      <input type="file" hidden accept="video/*" onChange={handlePreviewVideoUpload} disabled={isUploadingPreviewVideo} />
                    </label>
                  </div>
                </div>
              </section>

              {/* 4. Правила навчання */}
              <section className="rounded-3xl border border-[#1F232B] bg-[#12141C] p-6 md:p-8 space-y-6">
                <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-400 flex items-center gap-2">
                  <Clock size={14} /> {t.learningSection}
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.paceLabel}</span>
                    <select
                      value={settings.pace || 'self-paced'}
                      onChange={e => updateCourseSettings({ pace: e.target.value as CourseSettings['pace'] })}
                      className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-purple-500"
                    >
                      <option value="self-paced">{t.paceSelf}</option>
                      <option value="scheduled">{t.paceScheduled}</option>
                    </select>
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.accessModeLabel}</span>
                    <select
                      value={settings.accessMode || 'any_order'}
                      onChange={e => updateCourseSettings({ accessMode: e.target.value as CourseSettings['accessMode'] })}
                      className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-purple-500"
                    >
                      <option value="any_order">{t.accessAny}</option>
                      <option value="linear">{t.accessLinear}</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    { key: 'requireVideoWatch' as const, label: t.requireVideo, val: Boolean(settings.requireVideoWatch) },
                    { key: 'autoPlayNext' as const, label: t.autoPlayNext, val: Boolean(settings.autoPlayNext) },
                  ].map(item => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => updateCourseSettings({ [item.key]: !item.val })}
                      aria-pressed={item.val}
                      className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#0A0C10] border border-[#1F232B] hover:border-white/15 transition-colors text-left"
                    >
                      <span className="text-xs font-semibold text-gray-200">{item.label}</span>
                      <span className={`relative shrink-0 w-11 h-6 rounded-full transition-colors ${item.val ? 'bg-purple-600' : 'bg-[#1F232B]'}`}>
                        <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${item.val ? 'left-[22px]' : 'left-0.5'}`} />
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* 5. Команда програми */}
              <section className="rounded-3xl border border-[#1F232B] bg-[#12141C] p-6 md:p-8 space-y-5">
                <h3 className="text-xs font-bold uppercase tracking-widest text-indigo-400 flex items-center gap-2">
                  <Users size={14} /> {t.teamSection}
                </h3>

                <div className="flex flex-wrap gap-3">
                  <input
                    value={newTeamName}
                    onChange={e => setNewTeamName(e.target.value)}
                    placeholder={t.memberNamePlaceholder}
                    className="flex-1 min-w-[200px] bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                  />
                  <select
                    value={newTeamRole}
                    onChange={e => setNewTeamRole(e.target.value as 'instructor' | 'curator')}
                    className="bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="instructor">{t.roleInstructor}</option>
                    <option value="curator">{t.roleCurator}</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddTeamMember}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus size={14} /> {t.addMember}
                  </button>
                </div>

                {(course.team || []).length === 0 ? (
                  <p className="text-xs text-gray-500">{t.teamEmpty}</p>
                ) : (
                  <div className="divide-y divide-[#1F232B] rounded-2xl border border-[#1F232B] bg-[#0A0C10]">
                    {(course.team || []).map(member => (
                      <div key={member.id} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{member.name}</p>
                          <p className="text-[11px] text-gray-400 uppercase tracking-wider">{member.role === 'instructor' ? t.roleInstructor : t.roleCurator}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveTeamMember(member.id)}
                          aria-label="Видалити учасника"
                          className="p-2 text-gray-500 hover:text-red-400 rounded-lg transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 6. Власні параметри програми (динамічне додавання/редагування) */}
              <section className="rounded-3xl border border-[#1F232B] bg-[#12141C] p-6 md:p-8 space-y-5">
                <h3 className="text-xs font-bold uppercase tracking-widest text-purple-300 flex items-center gap-2">
                  <Globe size={14} /> {t.customSection}
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3">
                  <input
                    value={newCustomKey}
                    onChange={e => setNewCustomKey(e.target.value)}
                    placeholder={t.customKeyPlaceholder}
                    className="bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                  />
                  <input
                    value={newCustomValue}
                    onChange={e => setNewCustomValue(e.target.value)}
                    placeholder={t.customValPlaceholder}
                    className="bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomField}
                    className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus size={14} /> {t.addParam}
                  </button>
                </div>

                {(settings.customFields || []).length === 0 ? (
                  <p className="text-xs text-gray-500">{t.customEmpty}</p>
                ) : (
                  <div className="space-y-3">
                    {(settings.customFields || []).map(field => (
                      <div key={field.id} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-center">
                        <input
                          value={field.key}
                          onChange={e => handleUpdateCustomField(field.id, { key: e.target.value })}
                          className="bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-2.5 text-xs font-bold text-purple-300 focus:outline-none focus:border-purple-500"
                        />
                        <input
                          value={field.value}
                          onChange={e => handleUpdateCustomField(field.id, { value: e.target.value })}
                          className="bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-2.5 text-xs text-gray-200 focus:outline-none focus:border-purple-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomField(field.id)}
                          aria-label="Видалити параметр"
                          className="p-2.5 rounded-xl bg-white/5 hover:bg-red-500/15 text-gray-400 hover:text-red-300 transition-colors justify-self-end"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 7. Небезпечна зона */}
              <section className="rounded-3xl border border-red-500/20 bg-red-500/5 p-6 md:p-8 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-red-400 flex items-center gap-2">
                    <Lock size={14} /> {t.dangerSection}
                  </h3>
                  <p className="text-xs text-gray-400">{t.dangerHint}</p>
                </div>

                {showDeleteConfirm ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDeleteCourse}
                      disabled={isDeleting}
                      className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0"
                    >
                      {isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                      <span>{t.confirmDelete}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(false)}
                      className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      {t.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="px-4 py-2.5 rounded-xl border border-red-500/30 text-red-300 hover:bg-red-500/15 text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Trash2 size={14} />
                    <span>{t.deleteProgram}</span>
                  </button>
                )}
              </section>
            </div>
          </div>
        )}
      </div>

      {showStructureModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl rounded-3xl border border-[#1F232B] bg-[#12141C] p-6 md:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1F232B] pb-4">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Sparkles size={16} className="text-purple-400" /> {t.structureModalTitle}
              </h3>
              <button type="button" onClick={() => setShowStructureModal(false)} className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/5"><X size={16} /></button>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed">{t.structureModalHint}</p>
            <textarea
              rows={7}
              value={structurePrompt}
              onChange={e => setStructurePrompt(e.target.value)}
              placeholder="Модуль 1: Анатомія вій... Модуль 2: Підбір валиків..."
              className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-xs text-gray-200 focus:outline-none focus:border-purple-500 custom-scrollbar"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowStructureModal(false)} className="px-4 py-2.5 rounded-xl bg-white/5 text-gray-300 text-xs font-bold">{t.cancel}</button>
              <button
                type="button"
                onClick={handleGenerateStructure}
                disabled={isGeneratingStructure || !structurePrompt.trim()}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2"
              >
                {isGeneratingStructure ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                <span>{t.generateBtn}</span>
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
};

export default CourseEditor;

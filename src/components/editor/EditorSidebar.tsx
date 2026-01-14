import React from 'react';
import { Plus, Folder, Book, ChevronRight } from 'lucide-react';
import { Course } from '../../types';

interface EditorSidebarProps {
    course: Course;
    activeSectionId: string | null;
    activeLessonId: string | null;
    activeStepId: number | null;
    setActiveSectionId: (id: string | null) => void;
    setActiveLessonId: (id: string | null) => void;
    setActiveStepId: (id: number | null) => void;
    brandAccent: string;
    onAddSection: () => void;
    onAddLesson: (secId: string) => void;
    onAddStep: (secId: string, lId: string) => void;
}

const EditorSidebar: React.FC<EditorSidebarProps> = ({
    course, activeSectionId, activeLessonId, activeStepId,
    setActiveSectionId, setActiveLessonId, setActiveStepId,
    brandAccent, onAddSection, onAddLesson, onAddStep
}) => {
    return (
        <div className="w-80 border-r border-[#1F232B] bg-[#12141C]/50 p-6 overflow-y-auto custom-scrollbar text-left relative z-20">
            <div className="flex items-center justify-between mb-6 px-2">
                <h3 className="text-[10px] font-black uppercase text-gray-500 tracking-widest">План Навчання</h3>
                <button
                    onClick={onAddSection}
                    className="p-1.5 bg-white/5 hover:bg-white/10 rounded-lg text-gray-400 transition-colors"
                    title="Додати розділ"
                    aria-label="Додати розділ"
                ><Plus size={14} /></button>
            </div>
            <div className="space-y-4 pb-20">
                {course.sections?.map((section) => (
                    <div key={section.id} className="space-y-1">
                        <div onClick={() => { setActiveSectionId(section.id); setActiveLessonId(null); setActiveStepId(null); }} className={`group flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all border ${activeSectionId === section.id && !activeLessonId ? 'bg-[#1F232B] border-gray-600 text-white shadow-xl' : 'border-transparent hover:bg-white/5 text-gray-400'}`}>
                            <div className="flex items-center gap-3 overflow-hidden">
                                <Folder size={16} className={activeSectionId === section.id ? brandAccent : 'text-gray-600'} />
                                <span className="text-[11px] font-bold uppercase truncate">{section.title}</span>
                            </div>
                            <button
                                onClick={(e) => { e.stopPropagation(); onAddLesson(section.id); }}
                                className="p-1 opacity-0 group-hover:opacity-100 hover:text-white transition-all"
                                title="Додати урок"
                                aria-label="Додати урок"
                            ><Plus size={12} /></button>
                        </div>
                        {activeSectionId === section.id && (
                            <div className="pl-4 space-y-1 border-l border-[#1F232B] ml-3 my-1">
                                {section.lessons.map((lesson) => (
                                    <div key={lesson.id} className="space-y-1">
                                        <div onClick={() => { setActiveLessonId(lesson.id); setActiveStepId(null); }} className={`group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${activeLessonId === lesson.id && !activeStepId ? 'bg-white/5 text-white' : 'text-gray-500 hover:text-gray-300'}`}>
                                            <div className="flex items-center gap-2 overflow-hidden"><Book size={14} /><span className="text-[10px] font-bold truncate">{lesson.title}</span></div>
                                            <button
                                                onClick={(e) => { e.stopPropagation(); onAddStep(section.id, lesson.id); }}
                                                className="p-1 opacity-0 group-hover:opacity-100 hover:text-white transition-all"
                                                title="Додати крок"
                                                aria-label="Додати крок"
                                            ><Plus size={10} /></button>
                                        </div>
                                        {activeLessonId === lesson.id && (
                                            <div className="pl-4 space-y-1 border-l border-[#1F232B] ml-2">
                                                {lesson.steps.map((step) => (
                                                    <div key={step.id} onClick={() => setActiveStepId(step.id)} className={`group flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${activeStepId === step.id ? 'bg-white/10 text-white' : 'text-gray-600 hover:text-gray-400'}`}>
                                                        <div className="flex items-center gap-2 overflow-hidden"><div className={`w-1 h-1 rounded-full ${step.type === 'quiz' ? 'bg-orange-500' : step.type === 'interaction' ? 'bg-purple-500' : 'bg-blue-500'}`} /><span className="text-[9px] font-medium truncate">{step.title}</span></div>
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
    );
};

export default EditorSidebar;

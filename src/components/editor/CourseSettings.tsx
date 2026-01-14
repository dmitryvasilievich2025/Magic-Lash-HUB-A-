import React, { useState } from 'react';
import {
    Link as LinkIcon, Upload, Loader2, ShieldCheck, DollarSign,
    Globe, Lock, EyeOff, AlertTriangle, Plus, Check, Trash2,
    CreditCard, Banknote, Building2
} from 'lucide-react';
import { Course, StaffMember, CourseMember } from '../../types';

interface CourseSettingsProps {
    course: Course;
    allStaff: StaffMember[];
    isUploadingCover: boolean;
    handleCoverUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    updateCourseMeta: (field: string, value: any) => void;
    updateCourseSettings: (field: string, value: any) => void;
    setShowDeleteConfirm: (val: boolean) => void;
}

const CourseSettings: React.FC<CourseSettingsProps> = ({
    course, allStaff, isUploadingCover, handleCoverUpload, updateCourseMeta,
    updateCourseSettings, setShowDeleteConfirm
}) => {
    const [isStaffSelectorOpen, setIsStaffSelectorOpen] = useState(false);
    const settings = course.settings || {};

    const toggleInstructor = (staff: StaffMember) => {
        const team = [...(course.team || [])];
        const index = team.findIndex(m => m.id === staff.id);

        if (index >= 0) {
            team.splice(index, 1);
        } else {
            const newMember: CourseMember = {
                id: staff.id,
                name: staff.name,
                role: staff.role,
                avatar: staff.avatar,
                joinedAt: new Date().toISOString()
            };
            team.push(newMember);
        }
        updateCourseMeta('team', team);
    };

    const togglePaymentMethod = (method: 'card' | 'cash' | 'iban') => {
        const methods = [...(settings.paymentMethods || [])];
        const index = methods.indexOf(method);
        if (index >= 0) {
            methods.splice(index, 1);
        } else {
            methods.push(method);
        }
        updateCourseSettings('paymentMethods', methods);
    };

    return (
        <div className="max-w-4xl mx-auto space-y-12 animate-in slide-in-from-bottom-4 pb-20">
            {/* 1. Основна інформація */}
            <div className="space-y-6">
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 ml-4">Основна інформація</h3>
                <div className="bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] overflow-hidden">
                    <div className="p-8 space-y-8">
                        {/* Title & Description */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start border-b border-white/5 pb-8">
                            <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest mt-2">Назва та опис</label>
                            <div className="md:col-span-2 space-y-4">
                                <input
                                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl py-3 px-4 text-[13px] font-bold text-white outline-none focus:border-purple-500/50 transition-all"
                                    value={course.title}
                                    onChange={(e) => updateCourseMeta('title', e.target.value)}
                                    placeholder="Введіть назву програми..."
                                />
                                <textarea
                                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl py-3 px-4 text-[11px] text-gray-400 outline-none focus:border-purple-500/50 transition-all min-h-[100px] resize-none"
                                    value={course.description || ''}
                                    onChange={(e) => updateCourseMeta('description', e.target.value)}
                                    placeholder="Опис програми..."
                                />
                            </div>
                        </div>

                        {/* Category */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center border-b border-white/5 pb-8">
                            <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Категорії</label>
                            <div className="md:col-span-2">
                                <input
                                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl py-3 px-4 text-[11px] text-gray-300 outline-none focus:border-purple-500/50 transition-all"
                                    value={settings.category || ''}
                                    onChange={(e) => updateCourseSettings('category', e.target.value)}
                                    placeholder="Наприклад: Deneyimli Lashmaker"
                                />
                            </div>
                        </div>

                        {/* Image Upload Integration */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
                            <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest mt-2">Зображення Програми</label>
                            <div className="md:col-span-2 space-y-4">
                                <div className="flex gap-4">
                                    <div className="flex-1 relative">
                                        <LinkIcon size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-700" />
                                        <input
                                            className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl py-3 pl-10 pr-4 text-[11px] text-gray-400 outline-none focus:border-purple-500/50 transition-all"
                                            value={course.image || ''}
                                            onChange={(e) => updateCourseMeta('image', e.target.value)}
                                            placeholder="URL зображення..."
                                        />
                                    </div>
                                    <label className={`px-6 py-3 bg-white/5 border border-white/10 rounded-xl flex items-center gap-2 cursor-pointer hover:bg-white/10 transition-all ${isUploadingCover ? 'opacity-50' : ''}`}>
                                        {isUploadingCover ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                                        <input type="file" hidden accept="image/*" onChange={handleCoverUpload} disabled={isUploadingCover} />
                                    </label>
                                </div>
                                {course.image && (
                                    <div className="aspect-video w-full rounded-2xl overflow-hidden border border-white/5">
                                        <img
                                            src={course.image}
                                            className="w-full h-full object-cover"
                                            alt={`Обкладинка курсу ${course.title}`}
                                            title={`Попередній перегляд: ${course.title}`}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* 2. Розклад */}
            <div className="space-y-6">
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 ml-4">Розклад</h3>
                <div className="bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] overflow-hidden p-8 space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center border-b border-white/5 pb-8">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Темп</label>
                        <div className="md:col-span-2 flex bg-[#0A0C10] p-1 rounded-xl border border-white/5 w-fit">
                            <button
                                onClick={() => updateCourseSettings('pace', 'self-paced')}
                                className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${settings.pace === 'self-paced' || !settings.pace ? 'bg-purple-600 text-white' : 'text-gray-500 hover:text-white'}`}
                            >
                                В власному темпі
                            </button>
                            <button
                                onClick={() => updateCourseSettings('pace', 'scheduled')}
                                className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${settings.pace === 'scheduled' ? 'bg-purple-600 text-white' : 'text-gray-500 hover:text-white'}`}
                            >
                                За розкладом
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center border-b border-white/5 pb-8">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Обмеження часу</label>
                        <div className="md:col-span-2 flex items-center gap-4">
                            <input
                                id="course-time-limit"
                                type="number"
                                className="bg-[#0A0C10] border border-[#1F232B] rounded-xl py-2 px-4 text-[11px] font-black text-white w-24 outline-none focus:border-purple-500/50"
                                value={settings.timeLimitDays || 0}
                                onChange={(e) => updateCourseSettings('timeLimitDays', Number(e.target.value))}
                                aria-label="Обмеження часу в днях"
                                placeholder="0"
                            />
                            <span className="text-[10px] font-black uppercase text-gray-600 tracking-widest">днів</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* 3. Реєстрація та оплата */}
            <div className="space-y-6">
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 ml-4">Реєстрація та оплата</h3>
                <div className="bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] overflow-hidden p-8 space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center border-b border-white/5 pb-8">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Вартість програми</label>
                        <div className="md:col-span-2 flex items-center gap-4">
                            <div className="relative flex-1 max-w-[200px]">
                                <DollarSign size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" />
                                <input
                                    id="course-price-input"
                                    type="number"
                                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl py-3 pl-10 pr-4 text-[13px] font-black text-white outline-none focus:border-purple-500/50"
                                    value={course.price || 0}
                                    onChange={(e) => updateCourseMeta('price', Number(e.target.value))}
                                    aria-label="Вартість програми"
                                    placeholder="0"
                                />
                            </div>
                            <span className="text-[10px] font-black uppercase text-gray-600 tracking-widest">USD</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center border-b border-white/5 pb-8">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Способи оплати</label>
                        <div className="md:col-span-2 flex gap-2">
                            {[
                                { id: 'card', label: 'Картка', icon: CreditCard },
                                { id: 'cash', label: 'Кеш', icon: Banknote },
                                { id: 'iban', label: 'IBAN', icon: Building2 }
                            ].map(({ id, label, icon: Icon }) => {
                                const isSelected = settings.paymentMethods?.includes(id as any);
                                return (
                                    <button
                                        key={id}
                                        onClick={() => togglePaymentMethod(id as any)}
                                        className={`px-4 py-2 rounded-xl border text-[9px] font-black uppercase transition-all flex items-center gap-2 ${isSelected ? 'bg-purple-600/10 border-purple-500/50 text-white shadow-lg' : 'bg-transparent border-transparent text-gray-600 hover:text-gray-400'}`}
                                    >
                                        <Icon size={12} />
                                        {label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center border-b border-white/5 pb-8">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Видимість</label>
                        <div className="md:col-span-2 flex gap-2">
                            {['public', 'private', 'unlisted'].map(v => (
                                <button
                                    key={v}
                                    onClick={() => updateCourseSettings('visibility', v)}
                                    className={`px-4 py-2 rounded-xl border text-[9px] font-black uppercase transition-all flex items-center gap-2 ${settings.visibility === v ? 'bg-white/5 border-purple-500/50 text-white shadow-lg' : 'bg-transparent border-transparent text-gray-600 hover:text-gray-400'}`}
                                >
                                    {v === 'public' ? <Globe size={12} /> : v === 'private' ? <Lock size={12} /> : <EyeOff size={12} />}
                                    {v === 'public' ? 'Відкритий' : v === 'private' ? 'Приватний' : 'Прихований'}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center border-b border-white/5 pb-8">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Лимит участия</label>
                        <div className="md:col-span-2 flex items-center gap-4">
                            <input
                                id="course-participation-limit"
                                type="number"
                                className="bg-[#0A0C10] border border-[#1F232B] rounded-xl py-2 px-4 text-[11px] font-black text-white w-24 outline-none focus:border-purple-500/50"
                                value={settings.participationLimit || 0}
                                onChange={(e) => updateCourseSettings('participationLimit', Number(e.target.value))}
                                aria-label="Ліміт учасників"
                                placeholder="0"
                            />
                            <span className="text-[10px] font-black uppercase text-gray-600 tracking-widest">{settings.participationLimit ? 'осіб' : 'Без обмежень'}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* 4. Настройка контента */}
            <div className="space-y-6">
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 ml-4">Налаштування контенту</h3>
                <div className="bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] overflow-hidden p-8 space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center border-b border-white/5 pb-8">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Доступ до завдань</label>
                        <div className="md:col-span-2 flex bg-[#0A0C10] p-1 rounded-xl border border-white/5 w-fit">
                            <button
                                onClick={() => updateCourseSettings('accessMode', 'any_order')}
                                className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${settings.accessMode === 'any_order' || !settings.accessMode ? 'bg-purple-600 text-white' : 'text-gray-500 hover:text-white'}`}
                            >
                                В будь-якому порядку
                            </button>
                            <button
                                onClick={() => updateCourseSettings('accessMode', 'linear')}
                                className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${settings.accessMode === 'linear' ? 'bg-purple-600 text-white' : 'text-gray-500 hover:text-white'}`}
                            >
                                Лінійно
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center border-b border-white/5 pb-8">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Вимога перегляду відео</label>
                        <div className="md:col-span-2 flex items-center gap-3">
                            <button
                                onClick={() => updateCourseSettings('requireVideoWatch', !settings.requireVideoWatch)}
                                className={`w-10 h-6 rounded-full transition-all relative ${settings.requireVideoWatch ? 'bg-purple-600' : 'bg-gray-800'}`}
                                aria-label="Перемикач вимоги перегляду відео"
                                title={settings.requireVideoWatch ? 'Вимкнути вимогу' : 'Увімкнути вимогу'}
                            >
                                <div className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-all ${settings.requireVideoWatch ? 'translate-x-4' : ''}`} />
                            </button>
                            <span className="text-[10px] font-black uppercase text-gray-600 tracking-widest">{settings.requireVideoWatch ? 'Увімкнено' : 'Вимкнено'}</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center border-b border-white/5 pb-8">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Автозапуск наступного відео</label>
                        <div className="md:col-span-2 flex items-center gap-3">
                            <button
                                onClick={() => updateCourseSettings('autoPlayNext', !settings.autoPlayNext)}
                                className={`w-10 h-6 rounded-full transition-all relative ${settings.autoPlayNext ? 'bg-purple-600' : 'bg-gray-800'}`}
                                aria-label="Перемикач автозапуску відео"
                                title={settings.autoPlayNext ? 'Вимкнути автозапуск' : 'Увімкнути автозапуск'}
                            >
                                <div className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-all ${settings.autoPlayNext ? 'translate-x-4' : ''}`} />
                            </button>
                            <span className="text-[10px] font-black uppercase text-gray-600 tracking-widest">{settings.autoPlayNext ? 'Увімкнено' : 'Вимкнено'}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* 5. Інструктори */}
            <div className="space-y-6">
                <div className="flex items-center justify-between px-4">
                    <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500">Інструктори</h3>
                    <button
                        onClick={() => setIsStaffSelectorOpen(!isStaffSelectorOpen)}
                        className="flex items-center gap-2 text-[9px] font-black uppercase text-purple-400 hover:text-purple-300 transition-colors"
                    >
                        <Plus size={12} /> {isStaffSelectorOpen ? 'Закрити вибір' : 'Вибрати зі списку'}
                    </button>
                </div>

                <div className="bg-[#12141C] border border-[#1F232B] rounded-[2.5rem] overflow-hidden p-8 space-y-6 relative">
                    {isStaffSelectorOpen && (
                        <div className="absolute inset-x-0 top-0 z-10 bg-[#12141C]/95 backdrop-blur-xl border-b border-white/5 p-6 animate-in slide-in-from-top duration-300 max-h-[300px] overflow-y-auto custom-scrollbar shadow-2xl">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {allStaff.map(s => {
                                    const isSelected = course.team?.some(m => m.id === s.id);
                                    return (
                                        <button
                                            key={s.id}
                                            onClick={() => toggleInstructor(s)}
                                            className={`flex items-center justify-between p-3 rounded-xl border transition-all ${isSelected ? 'bg-purple-600/10 border-purple-500/50 text-white' : 'bg-[#0A0C10] border-white/5 text-gray-400 hover:border-white/10'}`}
                                        >
                                            <div className="flex items-center gap-3 text-left">
                                                <div className="w-8 h-8 rounded-full bg-white/5 overflow-hidden flex items-center justify-center text-[10px]">
                                                    {s.avatar ? <img src={s.avatar} className="w-full h-full object-cover" alt="" /> : s.name.charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-bold truncate max-w-[120px]">{s.name}</p>
                                                    <p className="text-[7px] font-black uppercase tracking-widest opacity-50">{s.role}</p>
                                                </div>
                                            </div>
                                            {isSelected && <Check size={14} className="text-purple-400" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <p className="text-[11px] text-gray-500 font-medium">Призначте інструкторів на марафон та відредагуйте їх профілі.</p>
                    <div className="space-y-3">
                        {course.team?.map(member => (
                            <div key={member.id} className="flex items-center justify-between p-4 bg-[#0A0C10] border border-white/5 rounded-2xl group">
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-full bg-purple-500/20 flex items-center justify-center text-purple-400 font-black text-xs overflow-hidden">
                                        {member.avatar ? (
                                            <img
                                                src={member.avatar}
                                                className="w-full h-full object-cover"
                                                alt={`Аватар ${member.name}`}
                                                title={member.name}
                                            />
                                        ) : member.name.charAt(0)}
                                    </div>
                                    <div>
                                        <p className="text-[11px] font-black text-white">{member.name}</p>
                                        <p className="text-[8px] font-black text-gray-600 uppercase tracking-widest">{member.role}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-green-500/50" />
                                    <button
                                        onClick={() => toggleInstructor(member as any)}
                                        className="p-2 text-gray-600 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                                        title="Видалити з курсу"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        ))}
                        {!course.team?.length && (
                            <div className="p-8 border-2 border-dashed border-white/5 rounded-2xl text-center opacity-30">
                                <p className="text-[10px] font-black uppercase tracking-widest">Немає призначених інструкторів</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Danger Zone */}
            <div className="pt-12 border-t border-[#1F232B] mt-12 flex items-center justify-between">
                <div className="space-y-1">
                    <h3 className="text-[11px] font-black uppercase tracking-widest text-red-500 flex items-center gap-2">
                        <AlertTriangle size={14} /> Небезпечна зона
                    </h3>
                    <p className="text-[10px] font-medium text-gray-600 uppercase tracking-tighter">Видалення програми є незворотним процесом.</p>
                </div>
                <button
                    onClick={() => setShowDeleteConfirm(true)}
                    className="px-10 py-5 bg-red-600/10 border border-red-500/20 text-red-500 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] hover:bg-red-600 hover:text-white transition-all shadow-xl shadow-red-900/10"
                >
                    Видалити програму
                </button>
            </div>
        </div>
    );
};

export default CourseSettings;

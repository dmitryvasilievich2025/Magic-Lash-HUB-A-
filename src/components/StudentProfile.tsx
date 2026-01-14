
import React, { useState } from 'react';
import {
    User, Mail, Phone, Target, MessageSquare, Camera,
    ShieldCheck, Calendar, Save, X, Loader2
} from 'lucide-react';
import { Student, Language } from '../types';

interface Props {
    student: Student;
    lang: Language;
    onSave: (updated: Student) => Promise<void>;
    onUploadAvatar: (file: File) => Promise<string>;
}

const StudentProfile: React.FC<Props> = ({ student, lang, onSave, onUploadAvatar }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [formData, setFormData] = useState<Student>(student);

    const t = {
        uk: {
            profile: 'Мій Профіль',
            personalInfo: 'Особиста інформація',
            name: "Прізвище та Ім'я",
            email: 'Електронна пошта',
            phone: 'Номер телефону',
            source: 'Джерело інформації',
            messenger: 'Месенджер',
            bio: 'Про себе',
            save: 'Зберегти зміни',
            cancel: 'Скасувати',
            edit: 'Редагувати профіль',
            joined: 'Приєднався',
            status: 'Статус аккаунта'
        },
        en: {
            profile: 'My Profile',
            personalInfo: 'Personal Information',
            name: 'Full Name',
            email: 'Email Address',
            phone: 'Phone Number',
            source: 'How we found you',
            messenger: 'Messenger',
            bio: 'About Me',
            save: 'Save Changes',
            cancel: 'Cancel',
            edit: 'Edit Profile',
            joined: 'Joined',
            status: 'Account Status'
        }
    }[lang];

    const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploading(true);
        try {
            const url = await onUploadAvatar(file);
            const updated = { ...formData, avatar: url };
            setFormData(updated);
            await onSave(updated);
        } catch (error) {
            alert('Помилка завантаження фото');
        } finally {
            setIsUploading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await onSave(formData);
            setIsEditing(false);
        } catch (error) {
            alert('Помилка збереження');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="bg-[#12141C] border border-white/5 rounded-[3.5rem] p-10 shadow-2xl relative overflow-hidden group text-left">
            <div className="absolute top-0 right-0 w-64 h-64 bg-purple-600/5 blur-[80px] rounded-full -translate-y-1/2 translate-x-1/2 pointer-events-none" />

            <div className="flex items-center justify-between mb-12">
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 flex items-center gap-3">
                    <User size={16} className="text-purple-400" /> {t.profile}
                </h3>
                {!isEditing && (
                    <button
                        onClick={() => setIsEditing(true)}
                        className="px-6 py-3 bg-[#0A0C10] border border-white/5 rounded-2xl text-[9px] font-black uppercase tracking-widest text-gray-400 hover:text-white hover:border-purple-500/30 transition-all"
                    >
                        {t.edit}
                    </button>
                )}
            </div>

            <div className="flex flex-col md:flex-row gap-12">
                <div className="flex flex-col items-center gap-6">
                    <div className="relative group/avatar">
                        <div className="w-48 h-48 bg-[#0A0C10] border-4 border-purple-500/10 rounded-[3rem] flex items-center justify-center p-2 overflow-hidden">
                            {isUploading ? (
                                <Loader2 className="animate-spin text-purple-500" size={40} />
                            ) : (
                                <img
                                    src={formData.avatar || 'https://via.placeholder.com/200'}
                                    className="w-full h-full object-cover rounded-[2.5rem]"
                                    alt="Avatar"
                                />
                            )}
                        </div>
                        <label className="absolute -bottom-2 -right-2 w-12 h-12 bg-purple-600 border-4 border-[#12141C] rounded-2xl flex items-center justify-center text-white shadow-xl cursor-pointer hover:scale-110 transition-all group-hover/avatar:bg-purple-500">
                            <Camera size={20} />
                            <input type="file" className="hidden" accept="image/*" onChange={handleAvatarChange} disabled={isUploading} />
                        </label>
                    </div>

                    <div className="space-y-3 text-center">
                        <div className="px-4 py-2 bg-green-500/10 border border-green-500/20 rounded-xl inline-flex items-center gap-2">
                            <ShieldCheck size={12} className="text-green-500" />
                            <span className="text-[8px] font-black uppercase text-green-500 tracking-widest">{student.status}</span>
                        </div>
                        <p className="text-[9px] font-black text-gray-600 uppercase tracking-widest flex items-center justify-center gap-2">
                            <Calendar size={12} /> {t.joined}: {new Date(student.joinedAt).toLocaleDateString()}
                        </p>
                    </div>
                </div>

                <div className="flex-1">
                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest ml-4">{t.name}</label>
                                <div className="relative">
                                    <User className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" size={14} />
                                    <input
                                        disabled={!isEditing}
                                        title={t.name}
                                        aria-label={t.name}
                                        className="w-full bg-[#0A0C10] border border-white/5 rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/30 disabled:opacity-50 transition-all"
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest ml-4">{t.email}</label>
                                <div className="relative">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" size={14} />
                                    <input
                                        disabled={!isEditing}
                                        title={t.email}
                                        aria-label={t.email}
                                        className="w-full bg-[#0A0C10] border border-white/5 rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/30 disabled:opacity-50 transition-all"
                                        value={formData.email}
                                        onChange={e => setFormData({ ...formData, email: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest ml-4">{t.phone}</label>
                                <div className="relative">
                                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" size={14} />
                                    <input
                                        disabled={!isEditing}
                                        title={t.phone}
                                        aria-label={t.phone}
                                        className="w-full bg-[#0A0C10] border border-white/5 rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/30 disabled:opacity-50 transition-all"
                                        value={formData.phone}
                                        onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest ml-4">{t.source}</label>
                                <div className="relative">
                                    <Target className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" size={14} />
                                    <input
                                        disabled={!isEditing}
                                        title={t.source}
                                        aria-label={t.source}
                                        className="w-full bg-[#0A0C10] border border-white/5 rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/30 disabled:opacity-50 transition-all"
                                        value={formData.source}
                                        onChange={e => setFormData({ ...formData, source: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest ml-4">{t.messenger}</label>
                                <div className="relative">
                                    <MessageSquare className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" size={14} />
                                    <input
                                        disabled={!isEditing}
                                        title={t.messenger}
                                        aria-label={t.messenger}
                                        className="w-full bg-[#0A0C10] border border-white/5 rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/30 disabled:opacity-50 transition-all"
                                        value={formData.messenger}
                                        onChange={e => setFormData({ ...formData, messenger: e.target.value })}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest ml-4">{t.bio}</label>
                            <textarea
                                disabled={!isEditing}
                                rows={4}
                                title={t.bio}
                                aria-label={t.bio}
                                className="w-full bg-[#0A0C10] border border-white/5 rounded-[2rem] p-6 text-xs font-bold text-white outline-none focus:border-purple-500/30 disabled:opacity-50 transition-all resize-none"
                                value={formData.bio}
                                onChange={e => setFormData({ ...formData, bio: e.target.value })}
                            />
                        </div>

                        {isEditing && (
                            <div className="flex gap-4 pt-4">
                                <button
                                    type="button"
                                    onClick={() => { setIsEditing(false); setFormData(student); }}
                                    className="flex-1 py-5 bg-[#0A0C10] border border-white/5 text-gray-500 hover:text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2"
                                >
                                    <X size={16} /> {t.cancel}
                                </button>
                                <button
                                    type="submit"
                                    className="flex-1 py-5 bg-purple-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl shadow-purple-900/20 hover:bg-purple-700 transition-all flex items-center justify-center gap-2"
                                >
                                    {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {t.save}
                                </button>
                            </div>
                        )}
                    </form>
                </div>
            </div>
        </div>
    );
};

export default StudentProfile;

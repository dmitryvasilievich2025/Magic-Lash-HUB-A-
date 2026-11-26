
import React, { useState, useMemo } from 'react';
import {
    Users, UserPlus, Search, Mail, Phone, MoreHorizontal,
    Trash2, Edit2, Shield, Star, Briefcase, Plus, X, Camera, Loader2, Globe, Award, User, ChevronDown
} from 'lucide-react';
import { StaffMember, Language } from '../types';

interface Props {
    lang: Language;
    staff: StaffMember[];
    onSave: (staff: StaffMember) => Promise<boolean>;
    onDelete: (id: string) => Promise<boolean>;
    onUploadAvatar: (file: File) => Promise<string>;
}

const StaffManagement: React.FC<Props> = ({ lang, staff, onSave, onDelete, onUploadAvatar }) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [editingStaff, setEditingStaff] = useState<Partial<StaffMember> | null>(null);
    const [uploading, setUploading] = useState(false);

    const t = useMemo(() => {
        const translations = {
            uk: {
                title: 'Команда Magic Lash HUB',
                subtitle: 'Керуйте викладачами, кураторами та адміністраторами вашої освітньої платформи.',
                addMember: 'Додати спеціаліста',
                searchPlaceholder: 'Пошук за ім\'ям або поштою...',
                roles: {
                    instructor: 'Викладач',
                    curator: 'Куратор',
                    manager: 'Менеджер'
                },
                fields: {
                    name: 'Повне ім\'я',
                    email: 'Email адреса',
                    phone: 'Номер телефону',
                    role: 'Роля в системі',
                    specialization: 'Спеціалізація / Посада',
                    bio: 'Про спеціаліста (біографія)',
                    avatar: 'Завантажити фото'
                },
                actions: {
                    edit: 'Редагувати',
                    delete: 'Видалити',
                    save: 'Зберегти зміни',
                    cancel: 'Скасувати'
                },
                empty: 'Команда порожня. Додайте першого спеціаліста.',
                confirmDelete: 'Ви впевнені, що хочете видалити цього співробітника?',
                stats: {
                    total: 'Всього в команді',
                    instructors: 'Викладачів',
                    courses: 'Курсів закріплено'
                }
            }
        };
        return translations['uk'];
    }, []);

    const filteredStaff = useMemo(() => {
        return staff.filter(s =>
            s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (s.email && s.email.toLowerCase().includes(searchQuery.toLowerCase()))
        );
    }, [staff, searchQuery]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingStaff?.name || !editingStaff?.role) return;

        setIsSaving(true);
        try {
            const staffToSave: StaffMember = {
                id: editingStaff.id || `staff-${Date.now()}`,
                name: editingStaff.name,
                role: editingStaff.role as any,
                email: editingStaff.email,
                phone: editingStaff.phone,
                specialization: editingStaff.specialization,
                bio: editingStaff.bio,
                avatar: editingStaff.avatar,
                joinedAt: editingStaff.joinedAt || new Date().toISOString(),
                courseCount: editingStaff.courseCount || 0,
                rating: editingStaff.rating || 5.0
            };
            await onSave(staffToSave);
            setIsModalOpen(false);
            setEditingStaff(null);
        } catch (error) {
            console.error(error);
        } finally {
            setIsSaving(false);
        }
    };

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploading(true);
        try {
            const url = await onUploadAvatar(file);
            setEditingStaff(prev => ({ ...prev, avatar: url }));
        } catch (error) {
            console.error(error);
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm(t.confirmDelete)) return;
        setIsDeleting(id);
        try {
            await onDelete(id);
        } catch (error) {
            console.error(error);
        } finally {
            setIsDeleting(null);
        }
    };

    return (
        <div className="flex-1 flex flex-col h-full bg-transparent overflow-hidden">
            <div className="flex-1 overflow-y-auto p-10 custom-scrollbar animate-in fade-in duration-500">
                <div className="max-w-7xl mx-auto space-y-12 pb-20 text-left">

                    {/* Header */}
                    <div className="flex flex-col md:flex-row items-center justify-between gap-8">
                        <div className="space-y-4">
                            <div className="inline-flex items-center gap-2 px-4 py-2 bg-purple-500/10 text-purple-400 rounded-full text-[10px] font-black uppercase tracking-widest border border-purple-500/20">
                                <Shield size={12} /> {t.stats.total}: {staff.length}
                            </div>
                            <h1 className="text-5xl md:text-6xl font-black text-gray-100 tracking-tighter uppercase">{t.title}</h1>
                            <p className="text-gray-400 max-w-2xl font-medium leading-relaxed">{t.subtitle}</p>
                        </div>
                        <button
                            onClick={() => { setEditingStaff({ role: 'instructor' }); setIsModalOpen(true); }}
                            className="px-10 py-6 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-[2rem] font-black uppercase text-xs tracking-[0.2em] shadow-2xl hover:scale-105 transition-all flex items-center gap-4 shrink-0"
                            aria-label={t.addMember}
                        >
                            <UserPlus size={20} /> {t.addMember}
                        </button>
                    </div>

                    {/* Filters & Search */}
                    <div className="flex flex-col md:flex-row items-center gap-6 bg-[#12141C] p-6 rounded-[2.5rem] border border-[#1F232B] shadow-xl">
                        <div className="relative flex-1 group">
                            <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-500 transition-colors" size={20} />
                            <input
                                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-5 pl-16 pr-6 text-sm font-bold text-white outline-none focus:border-purple-500/50 transition-all placeholder:text-gray-700"
                                placeholder={t.searchPlaceholder}
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                aria-label={t.searchPlaceholder}
                            />
                        </div>
                        <div className="flex gap-3">
                            {['total', 'instructors'].map((key) => (
                                <div key={key} className="px-6 py-4 bg-[#0A0C10] border border-[#1F232B] rounded-2xl flex flex-col items-center min-w-[120px]">
                                    <span className="text-[8px] font-black text-gray-600 uppercase tracking-widest mb-1">{(t.stats as any)[key]}</span>
                                    <span className="text-lg font-black text-white">{key === 'total' ? staff.length : staff.filter(s => s.role === 'instructor').length}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Staff Grid */}
                    {filteredStaff.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                            {filteredStaff.map((member) => (
                                <div key={member.id} className="group relative bg-[#12141C] rounded-[3.5rem] border border-[#1F232B] p-8 hover:border-purple-500/30 transition-all shadow-xl hover:shadow-purple-500/5 overflow-hidden">
                                    <div className="absolute top-0 right-0 p-6 flex gap-2 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all">
                                        <button
                                            onClick={() => { setEditingStaff(member); setIsModalOpen(true); }}
                                            className="p-3 bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white rounded-2xl border border-white/5 transition-all text-left"
                                            title={t.actions.edit}
                                            aria-label={`${t.actions.edit} ${member.name}`}
                                        >
                                            <Edit2 size={16} />
                                        </button>
                                        <button
                                            onClick={() => handleDelete(member.id)}
                                            className="p-3 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white rounded-2xl border border-red-500/20 transition-all text-left"
                                            title={t.actions.delete}
                                            aria-label={`${t.actions.delete} ${member.name}`}
                                            disabled={isDeleting === member.id}
                                        >
                                            {isDeleting === member.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                                        </button>
                                    </div>

                                    <div className="flex flex-col items-center text-center space-y-6">
                                        <div className="relative">
                                            <div className="w-32 h-32 rounded-[2.5rem] bg-gradient-to-br from-purple-600/20 to-indigo-600/20 border-2 border-white/5 overflow-hidden p-1">
                                                {member.avatar ? (
                                                    <img src={member.avatar} className="w-full h-full object-cover rounded-[2.2rem]" alt={member.name} />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-4xl font-black text-purple-400/50 uppercase">
                                                        {member.name.charAt(0)}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="absolute -bottom-2 -right-2 px-3 py-1 bg-purple-600 text-white text-[8px] font-black uppercase tracking-widest rounded-lg shadow-xl border border-white/10">
                                                {(t.roles as any)[member.role]}
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <h3 className="text-xl font-black text-white uppercase tracking-tight group-hover:text-purple-400 transition-colors">{member.name}</h3>
                                            <p className="text-[10px] font-black text-gray-600 uppercase tracking-widest">{member.specialization || 'Спеціаліст марафону'}</p>
                                        </div>

                                        <div className="grid grid-cols-2 w-full gap-4 pb-4">
                                            <div className="bg-[#0A0C10]/50 p-4 rounded-3xl border border-white/5">
                                                <div className="flex items-center justify-center gap-1.5 text-orange-400 mb-1">
                                                    <Star size={12} fill="currentColor" />
                                                    <span className="text-xs font-black">{member.rating || '5.0'}</span>
                                                </div>
                                                <p className="text-[7px] font-black text-gray-600 uppercase tracking-widest">Рейтинг</p>
                                            </div>
                                            <div className="bg-[#0A0C10]/50 p-4 rounded-3xl border border-white/5">
                                                <div className="flex items-center justify-center gap-1.5 text-purple-400 mb-1">
                                                    <Briefcase size={12} />
                                                    <span className="text-xs font-black">{member.courseCount || 0}</span>
                                                </div>
                                                <p className="text-[7px] font-black text-gray-600 uppercase tracking-widest">{t.stats.courses}</p>
                                            </div>
                                        </div>

                                        <div className="w-full space-y-3 pt-4 border-t border-white/5 text-left">
                                            <a href={`mailto:${member.email}`} className="flex items-center gap-4 text-gray-500 hover:text-white transition-colors group/link overflow-hidden">
                                                <div className="w-8 h-8 rounded-xl bg-white/5 flex items-center justify-center group-hover/link:bg-purple-600 group-hover/link:text-white transition-all shrink-0"><Mail size={14} /></div>
                                                <span className="text-xs font-medium truncate">{member.email || '-'}</span>
                                            </a>
                                            <a href={`tel:${member.phone}`} className="flex items-center gap-4 text-gray-500 hover:text-white transition-colors group/link overflow-hidden">
                                                <div className="w-8 h-8 rounded-xl bg-white/5 flex items-center justify-center group-hover/link:bg-indigo-600 group-hover/link:text-white transition-all shrink-0"><Phone size={14} /></div>
                                                <span className="text-xs font-medium truncate">{member.phone || '-'}</span>
                                            </a>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-40 space-y-8 animate-in zoom-in-95 duration-500">
                            <div className="w-24 h-24 bg-[#12141C] rounded-[2.5rem] border border-[#1F232B] flex items-center justify-center text-gray-800 shadow-2xl">
                                <Users size={48} />
                            </div>
                            <div className="text-center space-y-2">
                                <p className="text-2xl font-black text-white uppercase tracking-tight">{searchQuery ? 'Нікого не знайдено' : t.empty}</p>
                                <p className="text-gray-600 text-xs font-bold uppercase tracking-widest">{searchQuery ? 'Спробуйте змінити фільтри пошуку' : 'Почніть будувати свою освітню імперію'}</p>
                            </div>
                            {!searchQuery && (
                                <button
                                    onClick={() => { setEditingStaff({ role: 'instructor' }); setIsModalOpen(true); }}
                                    className="px-8 py-4 bg-purple-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl hover:bg-purple-700 transition-all flex items-center gap-3"
                                >
                                    <Plus size={16} /> Додати першого спеціаліста
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 sm:p-12 animate-in fade-in duration-300">
                    <div className="absolute inset-0 bg-black/80 backdrop-blur-xl" onClick={() => setIsModalOpen(false)} />

                    <div className="relative w-full max-w-4xl bg-[#12141C] border border-white/10 rounded-[3.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-5 duration-500 text-left">
                        <div className="absolute top-8 right-8 z-10">
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="p-3 bg-white/5 hover:bg-white/10 rounded-2xl text-gray-500 hover:text-white transition-all"
                                aria-label="Закрити"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <form onSubmit={handleSave} className="flex flex-col h-[85vh] md:h-auto max-h-[90vh]">
                            <div className="p-12 pb-0">
                                <h2 className="text-4xl font-black text-white uppercase tracking-tighter mb-2">
                                    {editingStaff?.id ? t.actions.edit : t.addMember}
                                </h2>
                                <p className="text-gray-500 font-bold text-[10px] uppercase tracking-[0.2em]">Детальна інформація про спеціаліста</p>
                            </div>

                            <div className="flex-1 overflow-y-auto p-12 space-y-10 custom-scrollbar">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-12">

                                    {/* Avatar Column */}
                                    <div className="space-y-6 flex flex-col items-center">
                                        <div className="relative group cursor-pointer">
                                            <div className="w-48 h-48 rounded-[3.5rem] bg-black/40 border-2 border-dashed border-white/10 flex items-center justify-center overflow-hidden transition-all group-hover:border-purple-500/50">
                                                {editingStaff?.avatar ? (
                                                    <img src={editingStaff.avatar} className="w-full h-full object-cover rounded-[3.2rem]" alt="Avatar" />
                                                ) : (
                                                    <div className="flex flex-col items-center gap-2 text-gray-600 group-hover:text-purple-400">
                                                        {uploading ? <Loader2 className="animate-spin" size={32} /> : <Camera size={40} />}
                                                        <span className="text-[8px] font-black uppercase tracking-[0.2em]">{t.fields.avatar}</span>
                                                    </div>
                                                )}
                                            </div>
                                            <input type="file" className="absolute inset-0 opacity-0 cursor-pointer" onChange={handleAvatarUpload} accept="image/*" aria-label="Avatar Link" />
                                            {editingStaff?.avatar && !uploading && (
                                                <div className="absolute inset-0 bg-black/60 rounded-[3.2rem] opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all">
                                                    <Camera className="text-white" size={32} />
                                                </div>
                                            )}
                                        </div>
                                        <div className="w-full space-y-4">
                                            <div className="p-4 bg-purple-500/5 border border-purple-500/10 rounded-2xl text-center">
                                                <div className="text-[8px] font-black text-purple-400 uppercase tracking-widest mb-1">Рівень доступу</div>
                                                <div className="text-xs font-black text-white uppercase tracking-tight">{(t.roles as any)[editingStaff?.role || 'instructor']}</div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Fields Column */}
                                    <div className="md:col-span-2 space-y-8">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div className="space-y-3">
                                                <label className="text-[10px] font-black uppercase text-gray-500 ml-4 tracking-widest">{t.fields.name}</label>
                                                <div className="relative group">
                                                    <User className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-400 transition-colors" size={18} />
                                                    <input
                                                        required
                                                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-14 pr-6 text-sm font-black text-white outline-none focus:border-purple-500/50 transition-all"
                                                        value={editingStaff?.name || ''}
                                                        onChange={e => setEditingStaff(prev => ({ ...prev, name: e.target.value }))}
                                                        placeholder="Дмитро Васильович"
                                                        aria-label={t.fields.name}
                                                    />
                                                </div>
                                            </div>
                                            <div className="space-y-3">
                                                <label className="text-[10px] font-black uppercase text-gray-500 ml-4 tracking-widest">{t.fields.role}</label>
                                                <div className="relative group">
                                                    <Shield className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-400 transition-colors" size={18} />
                                                    <select
                                                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-14 pr-10 text-sm font-black text-white outline-none focus:border-purple-500/50 transition-all appearance-none cursor-pointer"
                                                        value={editingStaff?.role || 'instructor'}
                                                        onChange={e => setEditingStaff(prev => ({ ...prev, role: e.target.value as any }))}
                                                        aria-label={t.fields.role}
                                                    >
                                                        <option value="instructor">{t.roles.instructor}</option>
                                                        <option value="curator">{t.roles.curator}</option>
                                                        <option value="manager">{t.roles.manager}</option>
                                                    </select>
                                                    <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" size={18} />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <div className="space-y-3">
                                                <label className="text-[10px] font-black uppercase text-gray-500 ml-4 tracking-widest">{t.fields.email}</label>
                                                <div className="relative group">
                                                    <Mail className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-400 transition-colors" size={18} />
                                                    <input
                                                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-14 pr-6 text-sm font-black text-white outline-none focus:border-purple-500/50 transition-all"
                                                        value={editingStaff?.email || ''}
                                                        onChange={e => setEditingStaff(prev => ({ ...prev, email: e.target.value }))}
                                                        placeholder="example@mail.com"
                                                        type="email"
                                                        aria-label={t.fields.email}
                                                    />
                                                </div>
                                            </div>
                                            <div className="space-y-3">
                                                <label className="text-[10px] font-black uppercase text-gray-500 ml-4 tracking-widest">{t.fields.phone}</label>
                                                <div className="relative group">
                                                    <Phone className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-400 transition-colors" size={18} />
                                                    <input
                                                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-14 pr-6 text-sm font-black text-white outline-none focus:border-purple-500/50 transition-all"
                                                        value={editingStaff?.phone || ''}
                                                        onChange={e => setEditingStaff(prev => ({ ...prev, phone: e.target.value }))}
                                                        placeholder="+380..."
                                                        aria-label={t.fields.phone}
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            <label className="text-[10px] font-black uppercase text-gray-500 ml-4 tracking-widest">{t.fields.specialization}</label>
                                            <div className="relative group">
                                                <Award className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-400 transition-colors" size={18} />
                                                <input
                                                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-14 pr-6 text-sm font-black text-white outline-none focus:border-purple-500/50 transition-all"
                                                    value={editingStaff?.specialization || ''}
                                                    onChange={e => setEditingStaff(prev => ({ ...prev, specialization: e.target.value }))}
                                                    placeholder="Lash Artist Expert / Senior Curator"
                                                    aria-label={t.fields.specialization}
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            <label className="text-[10px] font-black uppercase text-gray-500 ml-4 tracking-widest">{t.fields.bio}</label>
                                            <textarea
                                                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-5 px-6 text-sm font-medium text-white outline-none focus:border-purple-500/50 transition-all min-h-[120px] resize-none"
                                                value={editingStaff?.bio || ''}
                                                onChange={e => setEditingStaff(prev => ({ ...prev, bio: e.target.value }))}
                                                placeholder="Розкажіть про досягнення та досвід..."
                                                aria-label={t.fields.bio}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="p-12 pt-0 flex gap-4">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="flex-1 py-5 bg-[#1F232B] text-gray-400 hover:text-white rounded-2xl font-black uppercase text-[10px] tracking-widest transition-all"
                                >
                                    {t.actions.cancel}
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSaving}
                                    className="flex-[2] py-5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-2xl hover:scale-[1.02] transition-all flex items-center justify-center gap-3"
                                >
                                    {isSaving ? <Loader2 className="animate-spin" size={18} /> : t.actions.save}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StaffManagement;

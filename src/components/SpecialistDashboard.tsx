
import React, { useState, useMemo, useEffect } from 'react';
import {
  Users, TrendingUp, AlertCircle, ArrowRight,
  Layers, DollarSign, Star, ShieldCheck, Zap,
  X, UserPlus, Mail, Phone, Target, Instagram, Award, MessageSquare, Briefcase, User,
  Search, ChevronDown, Calculator, Check, Plus, BookOpen, Image as ImageIcon, Loader2, Hash, Link, HelpCircle,
  Trash2, Edit, CreditCard, Banknote, Building2, Globe, Smartphone,
} from 'lucide-react';
import { TabType, Course, UserRole, Invoice, Language, StaffMember, Student } from '../types';
import { saveCourseToDB, saveStudent, deleteStudent, saveInvoiceToDB } from '../services/firebase';

interface Props {
  courses: Course[];
  invoices: Invoice[];
  students: Student[];
  lang: Language;
  isLoading?: boolean;
  onNavigate: (tab: TabType) => void;
  onSetActiveCourse: (id: string | null) => void;
  onAddInvoice: (inv: Invoice) => void;
}

const SpecialistDashboard: React.FC<Props> = ({ courses, invoices, students, lang, isLoading = false, onNavigate, onSetActiveCourse, onAddInvoice }) => {
  const [isAddStudentModalOpen, setIsAddStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  const [newStudent, setNewStudent] = useState<Partial<Student>>({
    name: '',
    email: '',
    phone: '',
    source: '',
    messenger: '',
    status: 'active'
  });

  const [enrollment, setEnrollment] = useState({
    courseId: '',
    amount: '',
    method: 'card' as 'card' | 'cash' | 'iban',
    isPaid: false
  });

  const [filters, setFilters] = useState({
    search: '',
    status: 'all'
  });

  const t = useMemo(() => {
    const translations: Record<Language, any> = {
      uk: {
        badge: 'Професійний HUB Управління',
        title: 'МАЙСТЕРНЯ РОЗВИТКУ',
        subtitle: 'Управляйте своїми напрямками та контролюйте фінансові потоки в реальному часі.',
        addStudent: 'Додати учня',
        addCourse: 'Створити Програму',
        stats: { revenue: 'Каса (Місяць)', students: 'Активні Студенти', debt: 'Заборгованість', rating: 'Рейтинг HUB' },
        registry: { title: 'Реєстр Студентів', filters: { searchPlaceholder: 'Пошук за ім\'ям...', allCourses: 'Всі напрямки' }, table: { student: 'Студент', contacts: 'Контакти', course: 'Напрямок', status: 'Статус' } },
        coursesTitle: 'Активні Напрямки',
        edit: 'Керувати'
      },
      en: {
        badge: 'Professional HUB Control',
        title: 'GROWTH WORKSHOP',
        subtitle: 'Manage your directions and control financial flows in real time.',
        addStudent: 'Add Student',
        addCourse: 'Create Program',
        stats: { revenue: 'Revenue (Month)', students: 'Active Students', debt: 'Debt', rating: 'HUB Rating' },
        registry: { title: 'Students Registry', filters: { searchPlaceholder: 'Search by name...', allCourses: 'All directions' }, table: { student: 'Student', contacts: 'Contacts', course: 'Direction', status: 'Status' } },
        coursesTitle: 'Active Directions',
        edit: 'Manage'
      }
    };
    return translations[lang] || translations.uk;
  }, [lang]);

  const statsSummary = useMemo(() => {
    const revenue = invoices.reduce((a, b) => a + (b.paid || 0), 0);
    const debt = invoices.reduce((a, b) => a + ((b.total || 0) - (b.paid || 0)), 0);
    const totalStudents = students.length;
    return { revenue, debt, totalStudents };
  }, [invoices, students]);

  const handleEditClick = (student: Student) => {
    setEditingStudent(student);
    setNewStudent(student);
    setIsAddStudentModalOpen(true);
  };

  const handleDeleteClick = async (id: string) => {
    if (window.confirm('Ви впевнені, що хочете видалити цього студента? Це незворотна дія.')) {
      await deleteStudent(id);
    }
  };

  const resetForm = () => {
    setIsAddStudentModalOpen(false);
    setEditingStudent(null);
    setNewStudent({ name: '', email: '', phone: '', source: '', messenger: '', status: 'active' });
    setEnrollment({ courseId: '', amount: '', method: 'card', isPaid: false });
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudent.name) return;

    const studentId = editingStudent ? editingStudent.id : `s-${Date.now()}`;

    // Prepare enrollment data
    let updatedEnrolledCourses = editingStudent ? [...(editingStudent.enrolledCourses || [])] : [];
    let additionalPaid = 0;
    let additionalDue = 0;

    if (enrollment.courseId && enrollment.amount) {
      const course = courses.find(c => c.id === enrollment.courseId);
      if (course) {
        if (!updatedEnrolledCourses.includes(course.id)) {
          updatedEnrolledCourses.push(course.id);
        }

        const paidAmount = parseFloat(enrollment.amount);
        const totalAmount = course.price || 0;
        additionalPaid = paidAmount;
        additionalDue = Math.max(0, totalAmount - paidAmount);

        // Create Invoice
        const newInvoice: Partial<Invoice> = {
          student: newStudent.name,
          studentId: studentId,
          studentEmail: newStudent.email,
          studentPhone: newStudent.phone,
          studentSource: newStudent.source,
          studentMessenger: newStudent.messenger,
          course: course.title,
          total: totalAmount,
          paid: paidAmount,
          status: paidAmount >= totalAmount ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid',
          dueDate: new Date().toISOString().split('T')[0],
          payments: paidAmount > 0 ? [{
            id: `p-${Date.now()}`,
            amount: paidAmount,
            date: new Date().toISOString().split('T')[0],
            note: `Initial enrollment via CRM (${enrollment.method})`
          }] : []
        };
        await saveInvoiceToDB(newInvoice);
      }
    }

    const student: Student = {
      id: studentId,
      name: newStudent.name || '',
      email: newStudent.email || '',
      phone: newStudent.phone || '',
      source: newStudent.source || '',
      messenger: newStudent.messenger || '',
      enrolledCourses: updatedEnrolledCourses,
      totalPaid: (editingStudent?.totalPaid || 0) + additionalPaid,
      totalDue: (editingStudent?.totalDue || 0) + additionalDue,
      status: newStudent.status as any || 'active',
      joinedAt: editingStudent?.joinedAt || new Date().toISOString()
    };

    try {
      await saveStudent(student);
      resetForm();
    } catch (error) {
      alert("Не вдалося зберегти студента");
    }
  };

  const handleCreateProgram = async () => {
    const newCourse: Course = {
      id: `c-${Date.now()}`,
      title: 'Lash Mastery Course',
      description: 'Learn advanced lash techniques from the best.',
      sections: [],
      price: 500,
      currency: 'USD',
      image: 'https://images.unsplash.com/photo-1558704161-05002f70a220?auto=format&fit=crop&q=80&w=1000',
      isPublished: false,
      studentCount: 0
    };
    await saveCourseToDB(newCourse);
    onSetActiveCourse(newCourse.id);
    onNavigate('courses-admin');
  };

  const filteredStudentsList = useMemo(() => {
    return students.filter(s => {
      const nameMatch = (s.name || '').toLowerCase().includes(filters.search.toLowerCase());
      const statusMatch = filters.status === 'all' || s.status === filters.status;
      return nameMatch && statusMatch;
    });
  }, [students, filters]);

  return (
    <div className="flex-1 flex flex-col h-full bg-transparent overflow-hidden text-left">
      <div className="flex-1 overflow-y-auto p-10 custom-scrollbar animate-in fade-in duration-700">
        <div className="max-w-7xl mx-auto space-y-12 pb-20">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8 mb-10">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500/10 text-orange-400 rounded-full text-[10px] font-black uppercase tracking-widest border border-orange-500/20"><Layers size={12} /> {t.badge}</div>
              <h1 className="text-5xl md:text-7xl font-black text-gray-100 tracking-tighter uppercase">{t.title}</h1>
              <p className="text-gray-400 max-w-xl font-medium">{t.subtitle}</p>
            </div>
            <div className="flex gap-4">
              <button onClick={handleCreateProgram} className="px-10 py-6 bg-white/5 border border-white/10 text-white rounded-[2rem] font-black uppercase text-xs tracking-[0.2em] shadow-xl hover:bg-white/10 transition-all flex items-center gap-4"><Plus size={20} /> {t.addCourse}</button>
              <button onClick={() => setIsAddStudentModalOpen(true)} className="px-10 py-6 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-[2rem] font-black uppercase text-xs tracking-[0.2em] shadow-2xl hover:scale-105 transition-all flex items-center gap-4"><UserPlus size={20} /> {t.addStudent}</button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              { icon: TrendingUp, label: t.stats.revenue, value: `$${statsSummary.revenue.toLocaleString()}`, color: 'text-green-500' },
              { icon: Users, label: t.stats.students, value: statsSummary.totalStudents, color: 'text-blue-500' },
              { icon: AlertCircle, label: t.stats.debt, value: `$${statsSummary.debt.toLocaleString()}`, color: 'text-red-500' },
              { icon: Star, label: t.stats.rating, value: '4.98', color: 'text-yellow-500' }
            ].map((stat, i) => (
              <div key={i} className="bg-[#12141C] p-8 rounded-[2.5rem] border border-[#1F232B] space-y-4 shadow-xl">
                <stat.icon className={stat.color} size={24} />
                <p className="text-[10px] font-black uppercase text-gray-500 tracking-widest">{stat.label}</p>
                <h4 className="text-4xl font-black text-gray-100 tracking-tight">{isLoading ? '...' : stat.value}</h4>
              </div>
            ))}
          </div>

          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 flex items-center gap-2"><Users size={16} /> {t.registry.title}</h3>
              <div className="relative w-64">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" size={16} />
                <input className="w-full bg-[#12141C] border border-[#1F232B] rounded-xl py-3 pl-12 pr-4 text-xs font-bold text-white outline-none" placeholder={t.registry.filters.searchPlaceholder} value={filters.search} onChange={e => setFilters({ ...filters, search: e.target.value })} />
              </div>
            </div>
            <div className="bg-[#12141C] rounded-[2.5rem] border border-[#1F232B] overflow-hidden shadow-xl min-h-[300px]">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#0A0C10]"><tr className="text-[9px] font-black uppercase text-gray-500 tracking-widest border-b border-[#1F232B]"><th className="px-8 py-5">{t.registry.table.student}</th><th className="px-8 py-5">{t.registry.table.contacts}</th><th className="px-8 py-5">{t.registry.table.course}</th><th className="px-8 py-5 text-center">{t.registry.table.status}</th><th className="px-8 py-5 text-right">Дії</th></tr></thead>
                <tbody className="divide-y divide-[#1F232B]">
                  {isLoading ? (
                    <tr><td colSpan={4} className="px-8 py-20 text-center"><Loader2 className="animate-spin text-purple-500 mx-auto" /></td></tr>
                  ) : filteredStudentsList.length > 0 ? filteredStudentsList.map((student) => (
                    <tr key={student.id} className="hover:bg-white/5 transition-all group">
                      <td className="px-8 py-5"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-purple-600/20 flex items-center justify-center text-purple-400 border border-white/5">{student.avatar ? <img src={student.avatar} className="w-full h-full object-cover rounded-xl" alt="" /> : <User size={16} />}</div><div><p className="text-xs font-black text-gray-200">{student.name}</p></div></div></td>
                      <td className="px-8 py-5 text-[10px] text-gray-400">
                        <div><Mail size={10} className="inline mr-2" /> {student.email || '-'}</div>
                        <div className="flex gap-4 mt-1">
                          {student.phone && <div><Phone size={10} className="inline mr-2" /> {student.phone}</div>}
                          {student.messenger && <div className="text-purple-400"><MessageSquare size={10} className="inline mr-2" /> {student.messenger}</div>}
                        </div>
                        {student.source && <div className="mt-1 opacity-60 flex items-center gap-2"><Target size={10} /> <span className="uppercase text-[8px] font-black">{student.source}</span></div>}
                      </td>
                      <td className="px-8 py-5">
                        <div className="space-y-3">
                          {student.enrolledCourses && student.enrolledCourses.length > 0 ? (
                            student.enrolledCourses.map(courseId => {
                              const course = courses.find(c => c.id === courseId);
                              if (!course) return null;
                              const instructors = course.team?.filter(m => m.role === 'instructor') || [];
                              return (
                                <div key={courseId} className="flex flex-col">
                                  <span className="text-[10px] font-black uppercase text-white tracking-wide">{course.title}</span>
                                  <div className="flex items-center gap-1.5 text-[9px] text-gray-500 font-bold uppercase tracking-wider mt-0.5">
                                    <User size={10} className="text-purple-500" />
                                    {instructors.length > 0 ? instructors.map(i => i.name).join(', ') : 'Інструктора не призначено'}
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <span className="text-[10px] font-black uppercase text-gray-600 tracking-widest">-</span>
                          )}
                        </div>
                      </td>
                      <td className="px-8 py-5 text-center"><span className={`inline-block w-2.5 h-2.5 rounded-full ${student.status === 'active' ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-gray-500'}`} /></td>
                      <td className="px-8 py-5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => handleEditClick(student)} title="Редагувати" aria-label="Редагувати студента" className="p-2 hover:bg-white/10 rounded-lg text-gray-500 hover:text-white transition-colors"><Edit size={14} /></button>
                          <button onClick={() => handleDeleteClick(student.id)} title="Видалити" aria-label="Видалити студента" className="p-2 hover:bg-red-500/10 rounded-lg text-gray-500 hover:text-red-500 transition-colors"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  )) : <tr><td colSpan={4} className="px-8 py-20 text-center opacity-30 text-xs font-black uppercase tracking-widest">Студентів не знайдено</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between mt-12 mb-6"><h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 flex items-center gap-2"><Briefcase size={16} /> {t.coursesTitle}</h3></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {courses.map(course => (
              <div key={course.id} className="bg-[#12141C] rounded-[3.5rem] border border-[#1F232B] overflow-hidden group flex hover:border-white/10 transition-all shadow-xl text-left">
                <div className="w-48 h-full bg-black shrink-0"><img src={course.image} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-all" alt="" /></div>
                <div className="p-8 flex-1 flex flex-col justify-between text-left relative z-10">
                  <div><h4 className="text-xl font-black text-white uppercase mb-2 group-hover:text-orange-400 transition-colors">{course.title}</h4><p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">{course.studentCount || 0} учнів</p></div>
                  <button
                    title={t.edit}
                    onClick={() => { onSetActiveCourse(course.id); onNavigate('courses-admin'); }}
                    className="mt-6 flex items-center justify-between w-full p-4 bg-[#0A0C10] rounded-2xl border border-[#1F232B] text-[10px] font-black uppercase text-gray-400 group-hover:text-white group-hover:border-purple-500/30 transition-all"
                  >
                    {t.edit} <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {isAddStudentModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-6 animate-in fade-in">
          <div className="bg-[#12141C] border border-[#1F232B] w-full max-w-lg rounded-[3rem] p-10 shadow-2xl space-y-8 animate-in zoom-in-95">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-purple-500/10 rounded-2xl flex items-center justify-center text-purple-500 border border-purple-500/20"><UserPlus size={24} /></div>
                <div><h3 className="text-xl font-black text-white uppercase tracking-tight">{editingStudent ? 'Редагування' : 'Додати учня'}</h3><p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{editingStudent ? 'Оновлення даних' : 'Новий запис в базі даних'}</p></div>
              </div>
              <button onClick={resetForm} className="p-3 bg-white/5 rounded-2xl text-gray-500 hover:text-white transition-all"><X size={20} /></button>
            </div>

            <form onSubmit={handleCreateStudent} className="space-y-6">
              <div className="space-y-4">
                <div className="relative group">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-500 transition-all" size={16} />
                  <input required className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/50 transition-all" placeholder="Прізвище та Ім'я" value={newStudent.name} onChange={e => setNewStudent({ ...newStudent, name: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="relative group">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-500 transition-all" size={16} />
                    <input className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/50 transition-all" placeholder="Email" type="email" value={newStudent.email} onChange={e => setNewStudent({ ...newStudent, email: e.target.value })} />
                  </div>
                  <div className="relative group">
                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-500 transition-all" size={16} />
                    <input className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/50 transition-all" placeholder="Телефон" value={newStudent.phone} onChange={e => setNewStudent({ ...newStudent, phone: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="relative group">
                    <Target className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-500 transition-all" size={16} />
                    <select aria-label="Джерело інформації" className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/50 appearance-none cursor-pointer" value={newStudent.source} onChange={e => setNewStudent({ ...newStudent, source: e.target.value })}>
                      <option value="">Джерело...</option>
                      <option value="Instagram">Instagram</option>
                      <option value="Reclam">Reclam/Ads</option>
                      <option value="Facebook">Facebook</option>
                      <option value="TikTok">TikTok</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Web">Web</option>
                      <option value="Referral">Рекомендація</option>
                      <option value="Other">Інше</option>
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" size={12} />
                  </div>
                  <div className="relative group">
                    <MessageSquare className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-500 transition-all" size={16} />
                    <select aria-label="Месенджер" className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/50 appearance-none cursor-pointer" value={newStudent.messenger} onChange={e => setNewStudent({ ...newStudent, messenger: e.target.value })}>
                      <option value="">Месенджер...</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Telegram">Telegram</option>
                      <option value="Viber">Viber</option>
                      <option value="Instagram">Instagram Direct</option>
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" size={12} />
                  </div>
                </div>

                {/* Enrollment Section */}
                <div className="pt-6 border-t border-[#1F232B]">
                  <h4 className="text-[10px] font-black uppercase text-gray-500 tracking-widest mb-4">Швидкий запис на курс</h4>
                  <div className="space-y-4">
                    <div className="relative group">
                      <BookOpen className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-500 transition-all" size={16} />
                      <select aria-label="Вибір курсу для запису" className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/50 appearance-none cursor-pointer"
                        value={enrollment.courseId}
                        onChange={e => {
                          const course = courses.find(c => c.id === e.target.value);
                          setEnrollment({ ...enrollment, courseId: e.target.value, amount: course?.price?.toString() || '' });
                        }}
                      >
                        <option value="">Оберіть курс...</option>
                        {courses.map(c => <option key={c.id} value={c.id}>{c.title} (${c.price})</option>)}
                      </select>
                      <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" size={12} />
                    </div>

                    {enrollment.courseId && (
                      <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2">
                        <div className="relative group">
                          <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 group-focus-within:text-purple-500 transition-all" size={16} />
                          <input type="number" className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 pl-12 pr-4 text-xs font-bold text-white outline-none focus:border-purple-500/50 transition-all" placeholder="Оплата" value={enrollment.amount} onChange={e => setEnrollment({ ...enrollment, amount: e.target.value })} />
                        </div>
                        <div className="flex bg-[#0A0C10] rounded-2xl border border-[#1F232B] p-1">
                          {[
                            { id: 'card', icon: CreditCard },
                            { id: 'cash', icon: Banknote },
                            { id: 'iban', icon: Building2 }
                          ].map((m) => (
                            <button type="button" key={m.id} onClick={() => setEnrollment({ ...enrollment, method: m.id as any })} className={`flex-1 flex items-center justify-center rounded-xl transition-all ${enrollment.method === m.id ? 'bg-[#1F232B] text-white shadow-lg' : 'text-gray-600 hover:text-gray-400'}`}>
                              <m.icon size={16} />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              </div>
              <button type="submit" className="w-full py-5 bg-purple-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl shadow-purple-900/20 hover:bg-purple-700 hover:scale-[1.02] active:scale-[0.98] transition-all">
                {editingStudent ? 'Зберегти зміни' : 'Створити профіль студента'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SpecialistDashboard;

import React, { useMemo, useEffect } from 'react';
import {
   Play, CheckCircle2, Clock, Award, BookOpen,
   ArrowRight, Zap, GraduationCap, Star, Trophy,
   Target, Sparkles, ShieldCheck, ChevronRight,
   DollarSign, History, CreditCard, AlertCircle, User as UserIcon, Book, Settings
} from 'lucide-react';
import { Course, Invoice, Language, Student } from '../types';
import StudentProfile from './StudentProfile';

interface Props {
   student: Student | null;
   activeCourse?: Course;
   courses: Course[];
   invoices: Invoice[];
   lang: Language;
   onSetActiveCourse: (id: string) => void;
   onSaveProfile: (updated: Student) => Promise<void>;
   onUploadAvatar: (file: File) => Promise<string>;
   onStartCourse?: () => void;
}

const StudentDashboard: React.FC<Props> = ({ student, activeCourse, courses, invoices, lang, onSetActiveCourse, onSaveProfile, onUploadAvatar, onStartCourse }) => {
   const [activeTab, setActiveTab] = React.useState<'learning' | 'profile' | 'payments'>('learning');
   const isExtension = activeCourse?.isExtensionCourse || false;

   const enrolledCourses = useMemo(() => {
      const myCourseTitles = new Set(invoices.map(i => i.course));
      return courses.filter(c => myCourseTitles.has(c.title));
   }, [courses, invoices]);

   useEffect(() => {
      if (enrolledCourses.length > 0) {
         const isEnrolledInActive = enrolledCourses.find(c => c.id === activeCourse?.id);
         if (!isEnrolledInActive) {
            onSetActiveCourse(enrolledCourses[0].id);
         }
      }
   }, [enrolledCourses, activeCourse, onSetActiveCourse]);

   const t = useMemo(() => {
      const dict = {
         uk: {
            welcome: 'Привіт!',
            subtitle: 'Твій шлях до майстерності в Magic Lash HUB',
            stats: {
               mastery: 'Рівень Майстерності',
               rank: 'Silver Specialist',
               hours: 'Годин практики',
               certificates: 'Сертифікати'
            },
            activeTitle: 'Твій поточний фокус',
            enrolledTitle: 'Мої напрямки',
            noCourses: 'Ти ще не приєднався до жодного напрямку.',
            explore: 'Перейти до Вітрини',
            continue: 'Продовжити практику',
            nextStep: 'Наступний крок',
            featured: 'Рекомендовано для твого росту',
            achievements: 'Твої досягнення',
            viewAll: 'Дивитись всі',
            tabs: { learning: 'Навчання', profile: 'Профіль', payments: 'Оплати' },
            finance: {
               title: 'Фінансовий розвиток',
               total: 'Загальна вартість',
               paid: 'Інвестовано',
               debt: 'Залишок до сплати',
               history: 'Історія транзакцій',
               noPayments: 'Транзакцій ще не було',
               status: 'Статус рахунку'
            }
         },
         en: {
            welcome: 'Hello!',
            subtitle: 'Your path to mastery in Magic Lash HUB',
            stats: {
               mastery: 'Mastery Level',
               rank: 'Silver Specialist',
               hours: 'Practice Hours',
               certificates: 'Certificates'
            },
            activeTitle: 'Your Current Focus',
            enrolledTitle: 'My Enrolled Programs',
            noCourses: 'You are not enrolled in any programs yet.',
            explore: 'Go to Showcase',
            continue: 'Continue Practice',
            nextStep: 'Next Step',
            featured: 'Featured for Your Growth',
            achievements: 'Your Achievements',
            viewAll: 'View All',
            tabs: { learning: 'Learning', profile: 'Profile', payments: 'Payments' },
            finance: {
               title: 'Financial Growth',
               total: 'Total Value',
               paid: 'Invested',
               debt: 'Remaining Balance',
               history: 'Transaction History',
               noPayments: 'No transactions yet',
               status: 'Account Status'
            }
         }
      };
      return dict[lang as keyof typeof dict] || dict.uk;
   }, [lang]);

   const financeSummary = useMemo(() => {
      const total = invoices.reduce((a, b: any) => a + b.total, 0);
      const paid = invoices.reduce((a, b: any) => a + b.paid, 0);
      const debt = total - paid;
      const allPayments = invoices.flatMap(inv =>
         inv.payments.map((p: any) => ({ ...p, course: inv.course }))
      ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      return { total, paid, debt, allPayments };
   }, [invoices]);

   const recommendations = [
      { id: 'f1', title: 'Advanced Chemistry 2.0', icon: Zap, level: 'Expert', color: 'text-blue-400', bg: 'bg-blue-500/10' },
      { id: 'f2', title: 'Speed Lash Technique', icon: Clock, level: 'Pro', color: 'text-purple-400', bg: 'bg-purple-500/10' },
      { id: 'f3', title: 'Business for Lashmakers', icon: Target, level: 'Master', color: 'text-green-400', bg: 'bg-green-500/10' }
   ];

   return (
      <div className="flex-1 overflow-y-auto bg-[#0A0C10] p-10 custom-scrollbar animate-in fade-in duration-700">
         <div className="max-w-7xl mx-auto space-y-12 text-left pb-20">

            {/* Navigation Tabs */}
            <div className="flex gap-4 mb-8">
               {[
                  { id: 'learning', icon: Book, label: t.tabs.learning },
                  { id: 'profile', icon: UserIcon, label: t.tabs.profile },
                  { id: 'payments', icon: CreditCard, label: t.tabs.payments }
               ].map(tab => (
                  <button
                     key={tab.id}
                     onClick={() => setActiveTab(tab.id as any)}
                     className={`px-8 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-3 transition-all ${activeTab === tab.id
                        ? 'bg-purple-600 text-white shadow-xl shadow-purple-900/20'
                        : 'bg-white/5 text-gray-400 hover:text-white hover:bg-white/10'
                        }`}
                  >
                     <tab.icon size={14} />
                     {tab.label}
                  </button>
               ))}
            </div>

            {activeTab === 'profile' && (
               student ? (
                  <StudentProfile
                     student={student}
                     lang={lang}
                     onSave={onSaveProfile}
                     onUploadAvatar={onUploadAvatar}
                  />
               ) : (
                  <div className="py-20 text-center space-y-6 bg-[#12141C] rounded-[3.5rem] border border-white/5">
                     <div className="w-20 h-20 bg-purple-500/10 rounded-3xl flex items-center justify-center text-purple-500 mx-auto">
                        <UserIcon size={32} />
                     </div>
                     <div className="space-y-2">
                        <h3 className="text-2xl font-black text-white uppercase">Профіль не знайдено</h3>
                        <p className="text-gray-500 text-sm">Здається, ваш навчальний профіль ще не активовано. Спробуйте оновити сторінку або зверніться до підтримки.</p>
                     </div>
                  </div>
               )
            )}

            {activeTab === 'learning' && (
               <>
                  {/* Header Section */}
                  <div className="relative p-12 rounded-[4rem] bg-gradient-to-br from-[#12141C] to-[#0A0C10] border border-white/5 shadow-2xl overflow-hidden group">
                     <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-purple-600/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2 pointer-events-none" />

                     <div className="relative z-10 flex flex-col md:flex-row items-center gap-10">
                        <div className="relative">
                           <div className="w-40 h-40 bg-[#0A0C10] border-4 border-purple-500/20 rounded-[3rem] flex items-center justify-center p-2 shadow-2xl">
                              <img
                                 src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200"
                                 className="w-full h-full object-cover rounded-[2.5rem] grayscale-[0.2] group-hover:grayscale-0 transition-all duration-700"
                                 alt="Avatar"
                              />
                           </div>
                           <div className="absolute -bottom-4 -right-4 w-12 h-12 bg-purple-600 border-4 border-[#12141C] rounded-2xl flex items-center justify-center text-white shadow-xl shadow-purple-600/40">
                              <Trophy size={20} />
                           </div>
                        </div>

                        <div className="flex-1 space-y-4">
                           <div className="space-y-1">
                              <h2 className="text-4xl font-black text-white tracking-tight uppercase">{t.welcome}</h2>
                              <p className="text-gray-500 font-bold text-sm tracking-wide">{t.subtitle}</p>
                           </div>
                           <div className="flex flex-wrap gap-4">
                              <div className="px-5 py-2.5 bg-white/5 border border-white/10 rounded-2xl flex items-center gap-3">
                                 <div className="w-2 h-2 rounded-full bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.5)]" />
                                 <span className="text-[10px] font-black uppercase text-gray-300 tracking-widest">{t.stats.rank}</span>
                              </div>
                              <div className="px-5 py-2.5 bg-white/5 border border-white/10 rounded-2xl flex items-center gap-3">
                                 <ShieldCheck size={14} className="text-green-400" />
                                 <span className="text-[10px] font-black uppercase text-gray-300 tracking-widest">Certified Specialist</span>
                              </div>
                           </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                           <div className="bg-[#0A0C10] p-6 rounded-3xl border border-white/5 text-center min-w-[140px]">
                              <p className="text-[9px] font-black text-gray-600 uppercase mb-1 tracking-widest">{t.stats.hours}</p>
                              <p className="text-2xl font-black text-white tracking-tighter">128</p>
                           </div>
                           <div className="bg-[#0A0C10] p-6 rounded-3xl border border-white/5 text-center min-w-[140px]">
                              <p className="text-[9px] font-black text-gray-600 uppercase mb-1 tracking-widest">{t.stats.certificates}</p>
                              <p className="text-2xl font-black text-purple-400 tracking-tighter">04</p>
                           </div>
                        </div>
                     </div>
                  </div>

                  {/* Financial Section & Achievements Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                     <div className="lg:col-span-8 space-y-6">
                        <div className="flex items-center justify-between px-4">
                           <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500">{t.finance.title}</h3>
                           <div className="flex items-center gap-2">
                              <div className={`w-2 h-2 rounded-full ${financeSummary.debt > 0 ? 'bg-yellow-500 animate-pulse' : 'bg-green-500'}`} />
                              <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t.finance.status}</span>
                           </div>
                        </div>

                        <div className="bg-[#12141C] border border-white/5 rounded-[3.5rem] p-10 shadow-xl space-y-10 relative overflow-hidden group">
                           <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                              <div className="bg-[#0A0C10] p-6 rounded-3xl border border-white/5 relative overflow-hidden">
                                 <div className="absolute -right-4 -top-4 opacity-5 rotate-12"><DollarSign size={80} /></div>
                                 <p className="text-[9px] font-black text-gray-600 uppercase mb-2 tracking-widest">{t.finance.total}</p>
                                 <p className="text-2xl font-black text-white tracking-tighter">${financeSummary.total}</p>
                              </div>
                              <div className="bg-[#0A0C10] p-6 rounded-3xl border border-green-500/10 relative overflow-hidden">
                                 <div className="absolute -right-4 -top-4 opacity-5 rotate-12 text-green-500"><Zap size={80} /></div>
                                 <p className="text-[9px] font-black text-green-600 uppercase mb-2 tracking-widest">{t.finance.paid}</p>
                                 <p className="text-2xl font-black text-green-400 tracking-tighter">${financeSummary.paid}</p>
                              </div>
                              <div className={`p-6 rounded-3xl border relative overflow-hidden ${financeSummary.debt > 0 ? 'bg-red-500/5 border-red-500/10' : 'bg-gray-500/5 border-white/5'}`}>
                                 <div className="absolute -right-4 -top-4 opacity-5 rotate-12 text-red-500"><AlertCircle size={80} /></div>
                                 <p className="text-[9px] font-black text-red-600 uppercase mb-2 tracking-widest">{t.finance.debt}</p>
                                 <p className="text-2xl font-black text-red-400 tracking-tighter">${financeSummary.debt}</p>
                              </div>
                           </div>

                           <div className="space-y-6">
                              <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-[0.25em] flex items-center gap-3">
                                 <History size={16} className="text-purple-400" /> {t.finance.history}
                              </h4>
                              <div className="space-y-3 max-h-64 overflow-y-auto pr-4 custom-scrollbar">
                                 {financeSummary.allPayments.length > 0 ? financeSummary.allPayments.map((payment, i) => (
                                    <div key={i} className="flex items-center justify-between bg-[#0A0C10] p-5 rounded-2xl border border-white/5 group/pay transition-all hover:border-purple-500/20">
                                       <div className="flex items-center gap-5 text-left">
                                          <div className="w-12 h-12 bg-white/5 rounded-xl flex items-center justify-center text-purple-400 border border-white/5">
                                             <CreditCard size={20} />
                                          </div>
                                          <div>
                                             <p className="text-[11px] font-black text-gray-200 uppercase tracking-widest">{payment.course}</p>
                                             <p className="text-[9px] font-bold text-gray-600 uppercase mt-1">{payment.note || 'Інвестиція в навчання'}</p>
                                          </div>
                                       </div>
                                       <div className="text-right">
                                          <p className="text-sm font-black text-white">+${payment.amount}</p>
                                          <p className="text-[8px] font-black text-gray-700 uppercase mt-1">{payment.date}</p>
                                       </div>
                                    </div>
                                 )) : (
                                    <div className="py-10 text-center opacity-20">
                                       <History size={40} className="mx-auto mb-3" />
                                       <p className="text-[10px] font-black uppercase tracking-widest">{t.finance.noPayments}</p>
                                    </div>
                                 )}
                              </div>
                           </div>
                        </div>
                     </div>

                     <div className="lg:col-span-4 space-y-6">
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 px-4">{t.achievements}</h3>
                        <div className="bg-[#12141C] border border-white/5 rounded-[3.5rem] p-10 h-full flex flex-col justify-between shadow-xl">
                           <div className="space-y-6">
                              {[
                                 { title: 'Fast Learner', date: '2 days ago', icon: Zap, color: 'text-yellow-400' },
                                 { title: 'Perfect Quiz', date: 'Last week', icon: CheckCircle2, color: 'text-green-400' },
                                 { title: 'InLei® Expert', date: 'Feb 2025', icon: Award, color: 'text-purple-400' }
                              ].map((ach, i) => (
                                 <div key={i} className="flex items-center gap-5 group/item">
                                    <div className={`w-14 h-14 bg-[#0A0C10] border border-white/5 rounded-2xl flex items-center justify-center ${ach.color} shadow-lg group-hover/item:scale-110 transition-transform`}>
                                       <ach.icon size={24} />
                                    </div>
                                    <div>
                                       <p className="text-[11px] font-black text-gray-100 uppercase tracking-widest text-left">{ach.title}</p>
                                       <p className="text-[9px] font-bold text-gray-600 uppercase mt-1 text-left">{ach.date}</p>
                                    </div>
                                 </div>
                              ))}
                           </div>
                           <div className="pt-8 border-t border-white/5 text-center mt-10">
                              <div className="inline-flex items-center gap-2 px-6 py-3 bg-[#0A0C10] rounded-2xl border border-white/5 text-[9px] font-black text-gray-500 uppercase tracking-widest cursor-pointer hover:text-white hover:border-purple-500/30 transition-all">
                                 <Star size={12} className="text-yellow-500" /> Mastery Journey Info
                              </div>
                           </div>
                        </div>
                     </div>
                  </div>

                  {/* My Enrolled Courses List */}
                  {enrolledCourses.length > 0 && (
                     <div className="space-y-6">
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 px-4">{t.enrolledTitle}</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                           {enrolledCourses.map(course => (
                              <div
                                 key={course.id}
                                 onClick={() => onSetActiveCourse(course.id)}
                                 className={`bg-[#12141C] border ${activeCourse?.id === course.id ? (course.isExtensionCourse ? 'border-purple-500' : 'border-yellow-500') : 'border-white/5'} rounded-[2.5rem] p-6 flex items-center gap-6 cursor-pointer hover:bg-white/5 transition-all group`}
                              >
                                 <div className="w-24 h-24 rounded-2xl overflow-hidden bg-black shrink-0 border border-white/10">
                                    <img src={course.image} className="w-full h-full object-cover group-hover:scale-110 transition-transform" alt="" />
                                 </div>
                                 <div className="flex-1">
                                    <h4 className="text-lg font-black text-white uppercase leading-tight mb-2">{course.title}</h4>
                                    <div className="flex items-center gap-2 text-[9px] font-bold text-gray-500 uppercase">
                                       <CheckCircle2 size={12} className={course.isExtensionCourse ? 'text-purple-400' : 'text-yellow-500'} />
                                       {course.isExtensionCourse ? 'Extension Course' : 'Lamination Course'}
                                    </div>
                                 </div>
                                 {activeCourse?.id === course.id && (
                                    <div className={`p-3 rounded-full ${course.isExtensionCourse ? 'bg-purple-500 text-white' : 'bg-yellow-500 text-white'}`}>
                                       <Play size={16} fill="currentColor" />
                                    </div>
                                 )}
                              </div>
                           ))}
                        </div>
                     </div>
                  )}

                  {/* Active Program Card (Only if enrolled) */}
                  {enrolledCourses.length > 0 ? (
                     <div className="space-y-6">
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500 px-4">{t.activeTitle}</h3>
                        <div className="bg-[#12141C] border border-white/5 rounded-[3.5rem] p-10 flex flex-col md:flex-row gap-10 shadow-xl relative overflow-hidden group cursor-pointer hover:border-purple-500/20 transition-all duration-500 text-left">
                           <div className="absolute top-0 left-0 w-2 h-full bg-purple-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                           <div className="w-full md:w-64 h-48 bg-[#0A0C10] rounded-[2.5rem] overflow-hidden border border-white/5 shadow-inner">
                              <img
                                 src={activeCourse?.image}
                                 className="w-full h-full object-cover opacity-60 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700"
                                 alt="Current Course"
                              />
                           </div>
                           <div className="flex-1 space-y-6 flex flex-col justify-center">
                              <div className="space-y-2">
                                 <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-purple-400">
                                    <Star size={12} /> {isExtension ? 'Extension Masterclass' : 'Lamination Protocol'}
                                 </div>
                                 <h4 className="text-3xl font-black text-white uppercase tracking-tight leading-none">{activeCourse?.title || 'Magic Lash Practice'}</h4>
                              </div>

                              <div className="space-y-3">
                                 <div className="flex justify-between text-[10px] font-black uppercase text-gray-500 tracking-widest">
                                    <span>Training Progress</span>
                                    <span className="text-purple-400">68%</span>
                                 </div>
                                 <div className="w-full h-2 bg-[#0A0C10] rounded-full overflow-hidden border border-white/5">
                                    <div className="h-full bg-gradient-to-r from-purple-600 to-indigo-500 rounded-full shadow-[0_0_12px_rgba(168,85,247,0.4)] transition-all duration-1000 w-[68%]" />
                                 </div>
                              </div>

                              <div className="flex items-center gap-6 pt-2">
                                 <button
                                    onClick={onStartCourse}
                                    className="px-8 py-4 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl shadow-purple-600/20 transition-all flex items-center gap-3 active:scale-95"
                                 >
                                    <Play size={14} fill="currentColor" /> {t.continue}
                                 </button>
                                 <div className="text-left">
                                    <p className="text-[9px] font-black text-gray-600 uppercase">{t.nextStep}</p>
                                    <p className="text-[11px] font-bold text-gray-300 uppercase">Chemical Balance Analysis</p>
                                 </div>
                              </div>
                           </div>
                        </div>
                     </div>
                  ) : (
                     <div className="py-20 text-center space-y-6 bg-[#12141C] rounded-[3.5rem] border border-white/5">
                        <div className="w-20 h-20 bg-purple-500/10 rounded-3xl flex items-center justify-center text-purple-500 mx-auto">
                           <BookOpen size={32} />
                        </div>
                        <div className="space-y-2">
                           <h3 className="text-2xl font-black text-white uppercase">{t.noCourses}</h3>
                           <p className="text-gray-500 text-sm">Придбайте курс у Вітрині, щоб розпочати навчання.</p>
                        </div>
                        <button className="px-8 py-4 bg-white/5 hover:bg-white/10 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all">
                           {t.explore}
                        </button>
                     </div>
                  )}

                  {/* Featured Discovery */}
                  <div className="space-y-8">
                     <div className="flex items-center gap-4 px-4">
                        <Sparkles size={20} className="text-purple-400" />
                        <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-100">{t.featured}</h3>
                     </div>
                     <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        {recommendations.map(item => (
                           <div key={item.id} className="bg-[#12141C] border border-white/5 rounded-[3rem] p-8 shadow-xl hover:-translate-y-2 transition-all duration-500 group relative overflow-hidden text-left">
                              <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-20 transition-opacity">
                                 <item.icon size={80} />
                              </div>
                              <div className="relative z-10 space-y-6">
                                 <div className={`w-14 h-14 ${item.bg} ${item.color} rounded-2xl flex items-center justify-center shadow-lg`}>
                                    <item.icon size={28} />
                                 </div>
                                 <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                       <span className="text-[9px] font-black text-gray-600 uppercase tracking-widest">{item.level} Program</span>
                                    </div>
                                    <h4 className="text-xl font-black text-white uppercase tracking-tight">{item.title}</h4>
                                 </div>
                                 <button className="w-full py-4 bg-[#0A0C10] border border-white/5 hover:border-purple-500/30 text-gray-400 hover:text-white rounded-2xl text-[9px] font-black uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2">
                                    Details <ArrowRight size={14} />
                                 </button>
                              </div>
                           </div>
                        ))}
                     </div>
                  </div>
               </>
            )}

            {activeTab === 'payments' && (
               <div className="lg:col-span-8 space-y-6 animate-in slide-in-from-bottom-5">
                  <div className="flex items-center justify-between px-4">
                     <h3 className="text-xs font-black uppercase tracking-[0.2em] text-gray-500">{t.finance.title}</h3>
                     <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${financeSummary.debt > 0 ? 'bg-yellow-500 animate-pulse' : 'bg-green-500'}`} />
                        <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t.finance.status}</span>
                     </div>
                  </div>

                  <div className="bg-[#12141C] border border-white/5 rounded-[3.5rem] p-10 shadow-xl space-y-10 relative overflow-hidden group">
                     <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="bg-[#0A0C10] p-6 rounded-3xl border border-white/5 relative overflow-hidden">
                           <div className="absolute -right-4 -top-4 opacity-5 rotate-12"><DollarSign size={80} /></div>
                           <p className="text-[9px] font-black text-gray-600 uppercase mb-2 tracking-widest">{t.finance.total}</p>
                           <p className="text-2xl font-black text-white tracking-tighter">${financeSummary.total}</p>
                        </div>
                        <div className="bg-[#0A0C10] p-6 rounded-3xl border border-green-500/10 relative overflow-hidden">
                           <div className="absolute -right-4 -top-4 opacity-5 rotate-12 text-green-500"><Zap size={80} /></div>
                           <p className="text-[9px] font-black text-green-600 uppercase mb-2 tracking-widest">{t.finance.paid}</p>
                           <p className="text-2xl font-black text-green-400 tracking-tighter">${financeSummary.paid}</p>
                        </div>
                        <div className={`p-6 rounded-3xl border relative overflow-hidden ${financeSummary.debt > 0 ? 'bg-red-500/5 border-red-500/10' : 'bg-gray-500/5 border-white/5'}`}>
                           <div className="absolute -right-4 -top-4 opacity-5 rotate-12 text-red-500"><AlertCircle size={80} /></div>
                           <p className="text-[9px] font-black text-red-600 uppercase mb-2 tracking-widest">{t.finance.debt}</p>
                           <p className="text-2xl font-black text-red-400 tracking-tighter">${financeSummary.debt}</p>
                        </div>
                     </div>

                     <div className="space-y-6">
                        <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-[0.25em] flex items-center gap-3">
                           <History size={16} className="text-purple-400" /> {t.finance.history}
                        </h4>
                        <div className="space-y-3 max-h-96 overflow-y-auto pr-4 custom-scrollbar">
                           {financeSummary.allPayments.length > 0 ? financeSummary.allPayments.map((payment, i) => (
                              <div key={i} className="flex items-center justify-between bg-[#0A0C10] p-5 rounded-2xl border border-white/5 group/pay transition-all hover:border-purple-500/20">
                                 <div className="flex items-center gap-5 text-left">
                                    <div className="w-12 h-12 bg-white/5 rounded-xl flex items-center justify-center text-purple-400 border border-white/5">
                                       <CreditCard size={20} />
                                    </div>
                                    <div>
                                       <p className="text-[11px] font-black text-gray-200 uppercase tracking-widest">{payment.course}</p>
                                       <p className="text-[9px] font-bold text-gray-600 uppercase mt-1">{payment.note || 'Інвестиція в навчання'}</p>
                                    </div>
                                 </div>
                                 <div className="text-right">
                                    <p className="text-sm font-black text-white">+${payment.amount}</p>
                                    <p className="text-[8px] font-black text-gray-700 uppercase mt-1">{payment.date}</p>
                                 </div>
                              </div>
                           )) : (
                              <div className="py-20 text-center opacity-20">
                                 <History size={40} className="mx-auto mb-3" />
                                 <p className="text-[10px] font-black uppercase tracking-widest">{t.finance.noPayments}</p>
                              </div>
                           )}
                        </div>
                     </div>
                  </div>
               </div>
            )}
         </div>
      </div>
   );
};

export default StudentDashboard;
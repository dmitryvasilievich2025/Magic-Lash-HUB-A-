
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  BookOpen, DollarSign, Layout, Sparkles, Mic, 
  ShoppingBag, UserCircle, LogOut, KeyRound, WifiOff, Box,
  Shield, Users, User, UserPlus, LayoutDashboard, LogIn, Loader2,
  Globe, Check, Zap, X, Eye, RotateCcw, Database
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { TabType, Course, UserRole, Invoice, Language, Student, Skill } from './types';
import CourseEditor from './components/CourseEditor';
import FinanceHub from './components/FinanceHub';
import AILab from './components/AILab';
import LiveAssistant from './components/LiveAssistant';
import Showcase from './components/Showcase';
import StudentDashboard from './components/StudentDashboard';
import GuestChat from './components/GuestChat';
import SpecialistDashboard from './components/SpecialistDashboard';
import SkillsManager from './components/SkillsManager';
import AccessManager from './components/AccessManager';
import KnowledgeBase, { KnowledgeSubTab } from './components/knowledge/KnowledgeBase';
import Hub3DView from './components/hub3d/Hub3DView';
import PWAInstallButton from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { DEFAULT_SKILLS, subscribeToSkills } from './services/skills';
import { subscribeToGaps } from './services/knowledge';
import { syncWebMCPTools } from './services/webmcp';
import { mapAppRoleToHubRole } from './types/hub3d.types';
import { useHub3DStore } from './store/useHub3DStore';
import { auth, db, loginWithGoogle, logout, saveInvoiceToDB, syncUserProfile, registerWithEmail, loginWithEmail, loginAnonymously, subscribeToCourses, saveCourseToDB, subscribeToStudents } from './services/firebase';

import ARIFloatingWidget from './components/ARIFloatingWidget';

const App: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [language, setLanguage] = useState<Language>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('app_lang');
      return (saved === 'en' || saved === 'uk') ? saved : 'uk';
    }
    return 'uk';
  });

  const [user, setUser] = useState<any>(null);
  const [realRole, setRealRole] = useState<UserRole>('guest');
  const [role, setRole] = useState<UserRole>('guest');
  const [activeTab, setActiveTab] = useState<TabType>(() => {
    if (typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/hub-3d') {
      return 'hub-3d';
    }
    return 'showcase';
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [userProfile, setUserProfile] = useState<any>(null);
  
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showPreLoginModal, setShowPreLoginModal] = useState(false); 
  const [loginError, setLoginError] = useState<{title: string, message: string, code?: string} | null>(null);
  
  const [isRegistering, setIsRegistering] = useState(false);
  const [authForm, setAuthForm] = useState({ email: '', password: '', name: '' });
  const [rememberMe, setRememberMe] = useState(true);

  const [courses, setCourses] = useState<Course[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [skills, setSkills] = useState<Skill[]>(DEFAULT_SKILLS);
  const [isLoadingCourses, setIsLoadingCourses] = useState(true);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [kbInitialTab, setKbInitialTab] = useState<KnowledgeSubTab>('entries');
  const [openGapsCount, setOpenGapsCount] = useState(0);
  const lastNon3DTabRef = useRef<TabType>('showcase');
  const setHub3DRole = useHub3DStore((state) => state.setRole);

  // Передача актуальної ролі з Firebase Auth / View Mode у стор 3D-модуля
  useEffect(() => {
    setHub3DRole(mapAppRoleToHubRole(role));
  }, [role, setHub3DRole]);

  useEffect(() => {
    if (activeTab !== 'hub-3d') {
      lastNon3DTabRef.current = activeTab;
    }
  }, [activeTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const path = window.location.pathname.replace(/\/+$/, '');
      setActiveTab(path === '/hub-3d' ? 'hub-3d' : lastNon3DTabRef.current);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    if (activeTab === 'hub-3d' && currentPath !== '/hub-3d') {
      window.history.pushState({ hub3d: true }, '', '/hub-3d');
    } else if (activeTab !== 'hub-3d' && currentPath === '/hub-3d') {
      window.history.pushState({}, '', '/');
    }
  }, [activeTab]);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (currentUser) => {
      setUser(currentUser);
      const isHub3DRoute = typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/hub-3d';
      if (currentUser) {
        try {
          const profile = await syncUserProfile(currentUser);
          setUserProfile(profile);
          const userRole = (profile?.role as UserRole) || 'student';
          setRealRole(userRole);
          setRole(userRole);
          
          if (!isHub3DRoute && (activeTab === 'showcase' || activeTab === 'guest-chat')) {
            if (userRole === 'admin' || userRole === 'specialist') setActiveTab('specialist-dashboard');
            else if (userRole !== 'guest') setActiveTab('my-courses');
          }
          setShowPreLoginModal(false); 
        } catch (e) {
          console.error("Profile sync error", e);
        }
      } else {
        setRealRole('guest');
        setRole('guest');
        setUserProfile(null);
        if (!isHub3DRoute) {
          setActiveTab('showcase');
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || role === 'guest') {
      setInvoices([]);
      return;
    }

    try {
      const q = (role === 'admin' || role === 'specialist')
        ? collection(db, "invoices") 
        : query(collection(db, "invoices"), where("studentId", "==", user.uid));

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as unknown as Invoice[];
        setInvoices(docs.sort((a, b) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime()));
      }, (err) => {
        console.error("Invoices listener error:", err);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Firestore init error:", err);
    }
  }, [user, role]);

  useEffect(() => {
    if (!user || (role !== 'admin' && role !== 'specialist')) {
      setStudents([]);
      setSkills(DEFAULT_SKILLS);
      setOpenGapsCount(0);
      return;
    }
    const unsubStudents = subscribeToStudents(setStudents);
    const unsubSkills = subscribeToSkills(setSkills);
    const unsubGaps = subscribeToGaps('open', (items) => setOpenGapsCount(items.length));
    return () => {
      unsubStudents();
      unsubSkills();
      unsubGaps();
    };
  }, [user, role]);

  const handleNavigate = (tab: TabType) => {
    if (tab === 'gaps') {
      setKbInitialTab('gaps');
      setActiveTab('knowledge-base');
      return;
    }
    if (tab === 'knowledge-base') {
      setKbInitialTab('entries');
    }
    setActiveTab(tab);
  };

  useEffect(() => {
    return syncWebMCPTools({
      role,
      lang: language,
      courses,
      skills,
      onNavigate: handleNavigate,
      onSetActiveCourse: setActiveCourseId,
    });
  }, [role, language, courses, skills]);

  useEffect(() => {
    setIsLoadingCourses(true);
    const unsubscribe = subscribeToCourses((fetchedCourses) => {
      const normalized = fetchedCourses.map(c => ({
        ...c,
        isPublished: c.isPublished ?? true,
        sections: c.sections || []
      }));
      setCourses([...normalized].sort((a, b) => a.id.localeCompare(b.id)));
      setIsLoadingCourses(false);
    });
    
    const timer = setTimeout(() => {
      setIsLoadingCourses(false);
    }, 3000);

    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  const activeCourse = useMemo(() => {
    if (courses.length === 0) return null;
    if (activeCourseId) {
      return courses.find(c => String(c.id) === String(activeCourseId)) || courses[0];
    }
    return courses[0];
  }, [courses, activeCourseId]);

  const t = useMemo(() => {
    const translations = {
      uk: {
        showcase: 'Вітрина',
        hub3d: '3D Простір',
        guestChat: 'ARI Помічник',
        myDashboard: 'Мій Кабінет',
        specialistHub: 'HUB Управління',
        aiCoach: 'ARI Коуч',
        content: 'Контент',
        knowledgeBase: 'База Знань',
        gaps: 'Питання ARI',
        aiLab: 'AI Lab',
        skills: 'Скіли ARI',
        access: 'Доступ',
        finance: 'Фінанси',
        offline: 'Офлайн режим',
        roles: { guest: 'Гість', student: 'Студент', specialist: 'Спеціаліст', admin: 'Адмін' },
        login: 'Увійти'
      },
      en: {
        showcase: 'Showcase',
        hub3d: '3D Space',
        guestChat: 'ARI Assistant',
        myDashboard: 'My Dashboard',
        specialistHub: 'HUB Control',
        aiCoach: 'ARI Coach',
        content: 'Content',
        knowledgeBase: 'Knowledge Base',
        gaps: 'ARI Questions',
        aiLab: 'AI Lab',
        skills: 'ARI Skills',
        access: 'Access',
        finance: 'Finance',
        offline: 'Offline Mode',
        roles: { guest: 'Guest', student: 'Student', specialist: 'Specialist', admin: 'Admin' },
        login: 'Login'
      }
    };
    return translations[language] || translations['uk'];
  }, [language]);

  const sidebarItems = useMemo(() => {
    const allItems = [
      { id: 'showcase', icon: ShoppingBag, label: t.showcase, roles: ['guest', 'student', 'admin', 'specialist'] },
      { id: 'hub-3d', icon: Box, label: t.hub3d, roles: ['guest', 'student', 'admin', 'specialist'] },
      { id: 'guest-chat', icon: Sparkles, label: t.guestChat, roles: ['guest'] },
      { id: 'specialist-dashboard', icon: LayoutDashboard, label: t.specialistHub, roles: ['admin', 'specialist'] },
      { id: 'my-courses', icon: UserCircle, label: t.myDashboard, roles: ['student'] },
      { id: 'live-assistant', icon: Mic, label: t.aiCoach, roles: ['student', 'admin', 'specialist'] },
      { id: 'courses-admin', icon: BookOpen, label: t.content, roles: ['admin', 'specialist'] },
      { id: 'knowledge-base', icon: Database, label: t.knowledgeBase, badge: openGapsCount, roles: ['admin', 'specialist'] },
      { id: 'ai-lab', icon: Sparkles, label: t.aiLab, roles: ['admin'] },
      { id: 'skills', icon: Zap, label: t.skills, roles: ['admin'] },
      { id: 'access', icon: KeyRound, label: t.access, roles: ['admin'] },
      { id: 'finance', icon: DollarSign, label: t.finance, roles: ['student', 'specialist', 'admin'] },
    ];
    return allItems.filter(item => item.roles.includes(role));
  }, [role, t]);

  useEffect(() => {
    if (!sidebarItems.some((item) => item.id === activeTab)) {
      setActiveTab('showcase');
    }
  }, [activeTab, sidebarItems]);

  const roleMeta = {
    guest: { icon: UserPlus, label: t.roles?.guest || 'Guest', color: 'text-gray-400' },
    student: { icon: User, label: t.roles?.student || 'Student', color: 'text-blue-400' },
    specialist: { icon: Users, label: t.roles?.specialist || 'Specialist', color: 'text-orange-400' },
    admin: { icon: Shield, label: t.roles?.admin || 'Admin', color: 'text-purple-400' }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      if (isRegistering) await registerWithEmail(authForm.email, authForm.password, authForm.name, rememberMe);
      else await loginWithEmail(authForm.email, authForm.password, rememberMe);
    } catch (error: any) {
      setLoginError({ title: "Помилка", message: error.message });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleAuth = async () => {
    setIsLoggingIn(true);
    try { await loginWithGoogle(rememberMe); } catch (e: any) { setLoginError({title: "Google Error", message: e.message}); }
    finally { setIsLoggingIn(false); }
  };

  const handleGuestLogin = async () => {
    setIsLoggingIn(true);
    try { await loginAnonymously(); } catch (e: any) { setLoginError({title: "Guest Error", message: e.message}); }
    finally { setIsLoggingIn(false); }
  };

  const handleEmergencyReset = async () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {
      // Ignore storage errors in restricted contexts
    }
    try {
      await logout();
    } catch {
      // Ignore signOut errors if already signed out
    }
    setUser(null);
    setUserProfile(null);
    setRealRole('guest');
    setRole('guest');
    setHub3DRole('guest');
    setActiveCourseId(null);
    setLoginError(null);
    setAuthForm({ email: '', password: '', name: '' });
    lastNon3DTabRef.current = 'showcase';
    setActiveTab('showcase');
    if (typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/hub-3d') {
      window.history.pushState({}, '', '/');
    }
    setShowPreLoginModal(false);
  };

  const handleCreateInitialCourse = async () => {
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
    setActiveCourseId(newCourse.id);
  };

  return (
    <div className="flex h-screen bg-[#0A0C10] text-[#F0F2F5] overflow-hidden">
      <aside 
        className={`${isSidebarOpen ? 'w-80' : 'w-24'} bg-[#12141C] border-r border-[#1F232B] flex flex-col transition-all duration-300 z-20 shadow-2xl relative`}
        aria-label="Навігація сайту"
      >
        <div className="p-6 border-b border-[#1F232B] flex items-center justify-between shrink-0">
          {isSidebarOpen && (
            <div className="flex items-center gap-3 animate-in fade-in slide-in-from-left-2">
              <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-2xl flex items-center justify-center font-black">M</div>
              <span className="font-black text-[11px] uppercase tracking-[0.2em] text-purple-400">Magic Lash HUB</span>
            </div>
          )}
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)} 
            className="p-2.5 hover:bg-[#1F232B] rounded-xl text-gray-500 transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500/50"
            aria-label={isSidebarOpen ? "Згорнути панель" : "Розгорнути панель"}
          >
            <Layout size={20} />
          </button>
        </div>

        <nav className="p-3 space-y-1 flex-1 min-h-0 overflow-y-auto custom-scrollbar" role="menubar">
          {sidebarItems.map((item) => (
            <button 
              key={item.id} 
              onClick={() => handleNavigate(item.id as TabType)} 
              className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl transition-all relative group focus:outline-none focus:ring-2 focus:ring-purple-500/50 ${activeTab === item.id ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg' : 'hover:bg-[#1F232B] text-gray-400'}`}
              role="menuitem"
              aria-label={item.label}
              aria-current={activeTab === item.id ? 'page' : undefined}
            >
              <item.icon size={20} className="shrink-0" />
              {isSidebarOpen ? (
                <div className="flex items-center justify-between gap-2 flex-1 min-w-0 animate-in fade-in slide-in-from-left-1">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] truncate">{item.label}</span>
                  {typeof (item as any).badge === 'number' && (item as any).badge > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums leading-none shrink-0 ${activeTab === item.id ? 'bg-white text-purple-700' : 'bg-amber-500 text-black'}`}>
                      {(item as any).badge}
                    </span>
                  )}
                </div>
              ) : (
                <>
                  {typeof (item as any).badge === 'number' && (item as any).badge > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-black text-[9px] font-black flex items-center justify-center tabular-nums">
                      {(item as any).badge}
                    </span>
                  )}
                  <div className="absolute left-full ml-4 px-3 py-2 bg-[#1F232B] text-white text-[10px] font-black uppercase tracking-widest rounded-xl opacity-0 translate-x-2 pointer-events-none group-hover:opacity-100 group-hover:translate-x-0 transition-all z-50 shadow-2xl whitespace-nowrap backdrop-blur-md border border-white/5">
                     {item.label}
                     <div className="absolute top-1/2 -left-1 -translate-y-1/2 w-2 h-2 bg-[#1F232B] rotate-45 border-l border-b border-white/5" />
                  </div>
                </>
              )}
            </button>
          ))}
        </nav>
        
        {realRole === 'admin' && isSidebarOpen && (
          <div className="px-4 mb-4 animate-in fade-in slide-in-from-bottom-2">
            <div className="bg-[#1F232B]/50 border border-dashed border-purple-500/30 rounded-2xl p-3">
              <div className="flex items-center gap-2 mb-2 text-[10px] font-black text-purple-400 uppercase tracking-widest"><Eye size={12} /> View Mode</div>
              <div className="grid grid-cols-4 gap-1">
                {(['guest', 'student', 'specialist', 'admin'] as UserRole[]).map((r) => (
                   <button 
                    key={r} 
                    onClick={() => { setRole(r); if (r === 'guest') setActiveTab('showcase'); else if (r === 'student') setActiveTab('my-courses'); else setActiveTab('specialist-dashboard'); }} 
                    className={`p-2 rounded-lg flex items-center justify-center transition-all focus:outline-none focus:ring-1 focus:ring-purple-500/50 ${role === r ? 'bg-purple-600 text-white shadow-lg' : 'bg-white/5 text-gray-500 hover:text-white'}`}
                    aria-label={`Переглянути як ${roleMeta[r].label}`}
                   >
                     {React.createElement(roleMeta[r].icon, { size: 14 })}
                   </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="p-6 border-t border-[#1F232B]">
          <div className="bg-[#0A0C10] p-4 rounded-3xl border border-[#1F232B] flex items-center gap-4 group transition-all">
            <div className="w-12 h-12 bg-[#12141C] border border-[#1F232B] rounded-2xl flex items-center justify-center overflow-hidden shrink-0">
              {user?.photoURL ? <img src={user.photoURL} className="w-full h-full object-cover" alt="" /> : React.createElement(roleMeta[role].icon, { size: 24, className: roleMeta[role].color })}
            </div>
            {isSidebarOpen && (
              <div className="text-left overflow-hidden animate-in fade-in">
                <p className="text-[9px] font-black uppercase text-gray-600 tracking-widest leading-none mb-1 truncate">{user?.displayName || (role === 'admin' ? 'Адмін' : 'Гість')}</p>
                <p className="text-[11px] font-black text-gray-200 uppercase">{roleMeta[role].label}</p>
              </div>
            )}
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 min-h-0 h-full relative" role="main">
        <header className="h-16 bg-[#12141C] border-b border-[#1F232B] flex items-center justify-between px-4 md:px-8 shrink-0 relative z-10">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-extrabold uppercase tracking-[0.18em] text-gray-300 truncate">
              {sidebarItems.find(i => i.id === activeTab)?.label || 'Magic Lash HUB'}
            </span>
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[11px] font-bold text-amber-300 whitespace-nowrap shrink-0">
                <WifiOff size={12} />
                <span>{t.offline}</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton lang={language} />
            <div className="flex bg-[#0A0C10] p-1 rounded-xl border border-[#1F232B]">
              {(['uk', 'en'] as const).map((lang) => (
                <button key={lang} onClick={() => { setLanguage(lang); localStorage.setItem('app_lang', lang); }} className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-colors whitespace-nowrap shrink-0 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 ${language === lang ? 'bg-indigo-600 text-white' : 'text-gray-500 hover:text-gray-300'}`}>{lang}</button>
              ))}
            </div>
            {user ? <button onClick={logout} className="p-2.5 text-gray-400 hover:text-red-400 rounded-xl transition-colors focus:outline-none focus:ring-2 focus:ring-red-500/30 shrink-0" aria-label="Вийти"><LogOut size={18} /></button> : <button onClick={() => setShowPreLoginModal(true)} className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus:outline-none focus:ring-2 focus:ring-purple-500/50"><LogIn size={15} /> {t.login}</button>}
          </div>
        </header>

        {showPreLoginModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md animate-in fade-in p-6" role="dialog" aria-modal="true">
            <div className="bg-[#12141C] border border-[#1F232B] max-w-lg w-full max-h-[90dvh] overflow-y-auto custom-scrollbar rounded-[2.5rem] p-10 shadow-2xl relative animate-in zoom-in-95 flex flex-col">
              <button onClick={() => { setShowPreLoginModal(false); setLoginError(null); }} className="absolute top-6 right-6 p-2 bg-[#0A0C10] rounded-full text-gray-500 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-white/20">
                <X size={20} />
              </button>
              
              <div className="text-center space-y-4 mb-6">
                <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-[1.5rem] flex items-center justify-center text-white mx-auto mb-2 shadow-lg shadow-purple-500/20">
                   <Shield size={32} />
                </div>
                <h3 className="text-2xl font-black text-white uppercase tracking-tight">
                  {isRegistering ? 'Створити акаунт' : 'Вхід у HUB'}
                </h3>
              </div>

              <form onSubmit={handleEmailLogin} className="space-y-4">
                {isRegistering && (
                   <input required className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 px-6 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-purple-500/30" placeholder="Ваше Ім'я" value={authForm.name} onChange={(e) => setAuthForm({...authForm, name: e.target.value})} />
                )}
                <input required type="email" className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 px-6 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-purple-500/30" placeholder="Email" value={authForm.email} onChange={(e) => setAuthForm({...authForm, email: e.target.value})} />
                <input required type="password" className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-4 px-6 text-sm font-bold text-white outline-none focus:ring-2 focus:ring-purple-500/30" placeholder="Пароль" value={authForm.password} onChange={(e) => setAuthForm({...authForm, password: e.target.value})} />

                <div className="flex items-center px-2">
                  <label className="flex items-center gap-3 cursor-pointer group">
                    <div 
                      onClick={() => setRememberMe(!rememberMe)}
                      className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all duration-300 ${rememberMe ? 'bg-purple-600 border-purple-600' : 'border-[#1F232B] group-hover:border-purple-500/50'}`}
                    >
                      {rememberMe && <Check size={14} className="text-white" />}
                    </div>
                    <span className="text-[10px] font-black uppercase text-gray-500 tracking-[0.2em]">Запам'ятати мене</span>
                  </label>
                </div>

                <button type="submit" disabled={isLoggingIn} className="w-full py-5 bg-purple-600 text-white rounded-2xl text-xs font-black uppercase tracking-[0.2em] shadow-xl flex items-center justify-center gap-3 active:scale-[0.98] transition-all focus:outline-none focus:ring-4 focus:ring-purple-500/20">
                  {isLoggingIn ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />}
                  {isLoggingIn ? 'Обробка...' : (isRegistering ? 'Зареєструватися' : 'Увійти')}
                </button>
              </form>

              <button onClick={() => setIsRegistering(!isRegistering)} className="mt-6 text-xs font-bold text-gray-500 hover:text-white uppercase transition-colors">
                {isRegistering ? 'Вже є акаунт? Увійти' : 'Немає акаунту? Реєстрація'}
              </button>

              <div className="my-6 flex items-center gap-4"><div className="h-px bg-[#1F232B] flex-1" /><span className="text-[10px] font-black text-gray-600">АБО</span><div className="h-px bg-[#1F232B] flex-1" /></div>

              <div className="grid grid-cols-2 gap-4">
                 <button onClick={handleGoogleAuth} title="Увійти через Google" className="py-4 bg-[#0A0C10] border border-[#1F232B] rounded-2xl text-[10px] font-black uppercase text-white flex items-center justify-center gap-2 hover:bg-white/5 transition-all focus:outline-none focus:ring-2 focus:ring-white/10"><Globe size={14} /> Google</button>
                 <button onClick={handleGuestLogin} title="Увійти як гість (без прав)" className="py-4 bg-[#1F232B] border border-orange-500/20 rounded-2xl text-[9px] font-black uppercase text-orange-400 flex items-center justify-center gap-2 hover:bg-orange-500/10 transition-all focus:outline-none focus:ring-2 focus:ring-orange-500/30"><Zap size={14} /> Увійти як гість</button>
              </div>

              {loginError && <p role="alert" className="mt-4 text-xs text-red-400 font-bold text-center">{loginError.message}</p>}

              <div className="mt-5 pt-4 border-t border-[#1F232B]">
                <button
                  type="button"
                  onClick={handleEmergencyReset}
                  className="w-full py-3 px-4 rounded-2xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-300 hover:text-red-200 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors focus:outline-none focus:ring-2 focus:ring-red-500/30"
                  title={language === 'uk' ? 'Очистити localStorage та скинути роль на guest' : 'Clear localStorage and reset role to guest'}
                >
                  <RotateCcw size={14} />
                  <span>{language === 'uk' ? 'Екстрене скидання (Emergency Reset)' : 'Emergency Reset'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 flex flex-col relative">
          {activeTab === 'showcase' && <Showcase lang={language} user={user} role={role} onPurchase={saveInvoiceToDB} onNavigate={setActiveTab} courses={courses} isLoading={isLoadingCourses} onSetActiveCourse={setActiveCourseId} />}
          {activeTab === 'hub-3d' && (
            <Hub3DView
              lang={language}
              role={role}
              canPreviewRoles={realRole === 'admin'}
              courses={courses}
              students={students}
              invoices={invoices}
              onNavigate={handleNavigate}
              onExit3D={() => setActiveTab(lastNon3DTabRef.current || 'showcase')}
            />
          )}
          {activeTab === 'specialist-dashboard' && (role === 'admin' || role === 'specialist') && <SpecialistDashboard lang={language} courses={courses} invoices={invoices} isLoading={isLoadingCourses} onNavigate={handleNavigate} onSetActiveCourse={setActiveCourseId} onAddInvoice={saveInvoiceToDB} />}
          {activeTab === 'my-courses' && role === 'student' && <StudentDashboard lang={language} activeCourse={activeCourse} courses={courses} invoices={invoices} onSetActiveCourse={setActiveCourseId} />}
          {activeTab === 'courses-admin' && (role === 'admin' || role === 'specialist') && (
            isLoadingCourses ? <div className="flex-1 flex flex-col items-center justify-center"><Loader2 className="animate-spin text-purple-500" size={40} /><p className="mt-4 text-[10px] font-black uppercase text-gray-500 tracking-widest">Синхронізація контенту...</p></div> :
            activeCourse ? <CourseEditor key={activeCourse.id} lang={language} course={activeCourse} courses={courses} onSetActiveCourse={setActiveCourseId} onCreateCourse={handleCreateInitialCourse} onUpdate={(updated) => setCourses(prev => prev.map(c => c.id === updated.id ? updated : c))} onSave={saveCourseToDB} /> : 
            <div className="flex-1 flex flex-col items-center justify-center space-y-6 animate-in fade-in">
               <div className="w-20 h-20 bg-purple-500/10 rounded-3xl flex items-center justify-center text-purple-500"><BookOpen size={40} /></div>
               <div className="text-center"><p className="text-xl font-black text-white uppercase">Програм не знайдено</p><p className="text-gray-500 text-xs mt-1 uppercase font-bold tracking-widest">Ви можете створити першу програму прямо зараз</p></div>
               <button onClick={handleCreateInitialCourse} className="px-8 py-4 bg-purple-600 text-white rounded-2xl text-[10px] font-black uppercase shadow-xl hover:bg-purple-700 transition-all">Створити перший курс</button>
            </div>
          )}
          {activeTab === 'finance' && role !== 'guest' && <FinanceHub lang={language} invoices={invoices} setInvoices={() => {}} userRole={role} studentName={user?.displayName} />}
          {activeTab === 'knowledge-base' && (role === 'admin' || role === 'specialist') && <KnowledgeBase lang={language} role={role} initialTab={kbInitialTab} />}
          {activeTab === 'ai-lab' && role === 'admin' && <AILab lang={language} />}
          {activeTab === 'skills' && role === 'admin' && <SkillsManager lang={language} />}
          {activeTab === 'access' && role === 'admin' && <AccessManager lang={language} />}
          {activeTab === 'live-assistant' && role !== 'guest' && <LiveAssistant lang={language} activeCourse={activeCourse} studentName={user?.displayName} />}
          {activeTab === 'guest-chat' && <GuestChat lang={language} courses={courses} onPurchase={saveInvoiceToDB} onNavigate={handleNavigate} />}
        </div>
        
        {/* Global AI Intelligence Widget */}
        <ARIFloatingWidget 
          lang={language} 
          courses={courses}
          role={role}
          activeTab={activeTab}
          invoices={invoices}
          students={students}
          onNavigate={handleNavigate} 
          onSetActiveCourse={setActiveCourseId} 
        />
      </main>
    </div>
  );
};

export default App;

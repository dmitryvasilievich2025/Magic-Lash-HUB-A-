
import React, { useState, useMemo, useEffect } from 'react';
import { Loader2, BookOpen } from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { TabType, Course, UserRole, Invoice, Language, StaffMember, Student } from './types';
import CourseEditor from './components/CourseEditor';
import FinanceHub from './components/FinanceHub';
import AILab from './components/AILab';
import LiveAssistant from './components/LiveAssistant';
import Showcase from './components/Showcase';
import StudentDashboard from './components/StudentDashboard';
import GuestChat from './components/GuestChat';
import SpecialistDashboard from './components/SpecialistDashboard';
import StaffManagement from './components/StaffManagement';
import KnowledgeBase from './components/knowledge/KnowledgeBase';
import GlobalAssistant from './components/GlobalAssistant';
import Header from './components/layout/Header';
import Sidebar from './components/layout/Sidebar';
import AuthModal from './components/auth/AuthModal';
import ParallaxBackground from './components/ui/ParallaxBackground';
import { getTranslations } from './constants/translations';
import { getSidebarItems } from './config/navigation';
import {
  auth, db, loginWithGoogle, logout, saveInvoiceToDB,
  syncUserProfile, registerWithEmail, loginWithEmail,
  loginAnonymously, subscribeToCourses, saveCourseToDB,
  subscribeToStaff, saveStaffMember, deleteStaffMember, uploadFile,
  subscribeToStudents, saveStudent, deleteStudent, subscribeToStudent
} from './services/firebase';
import { User, Shield, UserPlus, Users } from 'lucide-react';
import { subscribeToKnowledge } from './services/ragService';
import { KnowledgeEntry } from './types/rag';

const App: React.FC = () => {
  console.log('[src/App] Render cycle start');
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
  const [activeTab, setActiveTab] = useState<TabType>('showcase');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isAriGlobalOpen, setIsAriGlobalOpen] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [userProfile, setUserProfile] = useState<any>(null);

  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showPreLoginModal, setShowPreLoginModal] = useState(false);
  const [loginError, setLoginError] = useState<{ message: string } | null>(null);

  const [isRegistering, setIsRegistering] = useState(false);
  const [authForm, setAuthForm] = useState({ email: '', password: '', name: '' });
  const [rememberMe, setRememberMe] = useState(true);

  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoadingCourses, setIsLoadingCourses] = useState(true);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [activeStudent, setActiveStudent] = useState<Student | null>(null);
  const [knowledgeEntries, setKnowledgeEntries] = useState<KnowledgeEntry[]>([]);

  // Effect 1: Core Authentication & Profile Sync
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const profile = await syncUserProfile(currentUser);
          setUserProfile(profile);
          const userRole = (profile?.role as UserRole) || 'student';
          setRealRole(userRole);

          // Only set the active role if it was a real login/re-sync, 
          // but don't reset it if we are just switching View Mode
          setRole(prev => (prev === 'guest' || !prev) ? userRole : prev);

          if (activeTab === 'showcase' || activeTab === 'guest-chat') {
            if (userRole === 'admin' || userRole === 'specialist') setActiveTab('specialist-dashboard');
            else setActiveTab('my-courses');
          }
          setShowPreLoginModal(false);
        } catch (e) {
          console.error("Profile sync error", e);
        }
      } else {
        setRealRole('guest');
        setRole('guest');
        setUserProfile(null);
        setActiveTab('showcase');
      }
    });

    return () => unsubscribe();
  }, []); // Only on mount/auth changes

  // Effect 2: Data Subscriptions based on active role
  useEffect(() => {
    let unsubscribeStudents: (() => void) | undefined;
    if (role === 'admin' || role === 'specialist') {
      unsubscribeStudents = subscribeToStudents(setStudents);
    } else {
      setStudents([]); // Clear if not authorized
    }

    return () => {
      if (unsubscribeStudents) unsubscribeStudents();
    };
  }, [role]);

  useEffect(() => {
    if (role === 'admin' || role === 'specialist') {
       const unsubscribe = subscribeToKnowledge(setKnowledgeEntries);
       return () => unsubscribe();
    }
  }, [role]);

  // Effect 3: Auto-tab switching when role changes (UX improvement)
  useEffect(() => {
    const isSpecialistTab = ['specialist-dashboard', 'staff', 'courses-admin', 'ai-lab'].includes(activeTab);
    const isStudentTab = ['my-courses'].includes(activeTab);
    const isGuestTab = ['guest-chat'].includes(activeTab);

    if (role === 'guest') {
      if (activeTab !== 'showcase' && !isGuestTab) {
        setActiveTab('showcase');
      }
    } else if (role === 'student') {
      if (isSpecialistTab || isGuestTab) {
        setActiveTab('my-courses');
      }
    } else if (role === 'specialist' || role === 'admin') {
      if (activeTab === 'showcase' || isGuestTab) {
        setActiveTab('specialist-dashboard');
      }
    }
  }, [role]); // Only trigger on role CHANGE, not on activeTab change to allow manual navigation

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

  useEffect(() => {
    if (role === 'admin' || role === 'specialist') {
      const unsubscribe = subscribeToStaff(setStaff);
      return () => unsubscribe();
    }
  }, [role]);

  useEffect(() => {
    if (role === 'admin' || role === 'specialist') {
      const unsubscribe = subscribeToStudents(setStudents);
      return () => unsubscribe();
    }
  }, [role]);

  // Effect 4: Subscribe to the current student's own record
  useEffect(() => {
    if (user?.uid) {
      const unsubscribe = subscribeToStudent(user.uid, (studentData) => {
        setActiveStudent(studentData);
      });
      return () => unsubscribe();
    } else {
      setActiveStudent(null);
    }
  }, [user]);

  const activeCourse = useMemo(() => {
    if (courses.length === 0) return undefined;
    if (activeCourseId) {
      return courses.find(c => String(c.id) === String(activeCourseId)) || courses[0];
    }
    return courses[0];
  }, [courses, activeCourseId]);

  const t = useMemo(() => getTranslations(language), [language]);
  const sidebarItems = useMemo(() => getSidebarItems(t, role), [role, t]);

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
      setLoginError({ message: error.message });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleAuth = async () => {
    setIsLoggingIn(true);
    try { await loginWithGoogle(rememberMe); } catch (e: any) { setLoginError({ message: e.message }); }
    finally { setIsLoggingIn(false); }
  };

  const handleAnonAdmin = async () => {
    setIsLoggingIn(true);
    try { await loginAnonymously(); } catch (e: any) { setLoginError({ message: e.message }); }
    finally { setIsLoggingIn(false); }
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
      <Sidebar
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        sidebarItems={sidebarItems}
        role={role}
        setRole={setRole}
        realRole={realRole}
        user={user}
        roleMeta={roleMeta}
      />

      <main className="flex-1 flex flex-col min-w-0 min-h-0 h-full relative overflow-hidden" role="main">
        {/* Global Multi-layer 60fps Interactive Parallax Background */}
        <ParallaxBackground className="absolute inset-0 z-0 pointer-events-none" />

        <div className="relative z-10 flex flex-col h-full min-w-0 min-h-0">
          <Header
          language={language}
          setLanguage={setLanguage}
          user={user}
          logout={logout}
          setShowPreLoginModal={setShowPreLoginModal}
          syncActive={t.syncActive}
          loginText={t.login}
          onOpenAri={() => setIsAriGlobalOpen(true)}
        />

        {showPreLoginModal && (
          <AuthModal
            isRegistering={isRegistering}
            setIsRegistering={setIsRegistering}
            isLoggingIn={isLoggingIn}
            authForm={authForm}
            setAuthForm={setAuthForm}
            rememberMe={rememberMe}
            setRememberMe={setRememberMe}
            handleEmailLogin={handleEmailLogin}
            handleGoogleAuth={handleGoogleAuth}
            handleAnonAdmin={handleAnonAdmin}
            loginError={loginError}
            onClose={() => { setShowPreLoginModal(false); setLoginError(null); }}
          />
        )}

        <div className="flex-1 min-h-0 flex flex-col relative">
          {activeTab === 'showcase' && <Showcase lang={language} user={user} role={role} onPurchase={saveInvoiceToDB} onNavigate={setActiveTab} courses={courses} isLoading={isLoadingCourses} onSetActiveCourse={setActiveCourseId} />}
          {activeTab === 'specialist-dashboard' && (role === 'admin' || role === 'specialist') && (
            <SpecialistDashboard
              courses={courses}
              invoices={invoices}
              students={students}
              lang={language}
              onNavigate={setActiveTab}
              onSetActiveCourse={setActiveCourseId}
              onAddInvoice={saveInvoiceToDB}
            />
          )}
          {activeTab === 'my-courses' && role === 'student' && (
            <StudentDashboard
              lang={language}
              student={activeStudent}
              activeCourse={activeCourse}
              courses={courses}
              invoices={invoices}
              onSetActiveCourse={setActiveCourseId}
              onSaveProfile={async (updated: Student) => { await saveStudent(updated); }}
              onUploadAvatar={async (file: File) => uploadFile(file, `students/${user?.uid}/avatar_${Date.now()}`)}
              onStartCourse={() => setActiveTab('live-assistant')}
            />
          )}
          {activeTab === 'courses-admin' && (role === 'admin' || role === 'specialist') && (
            isLoadingCourses ? <div className="flex-1 flex flex-col items-center justify-center"><Loader2 className="animate-spin text-purple-500" size={40} /><p className="mt-4 text-[10px] font-black uppercase text-gray-500 tracking-widest">Синхронізація контенту...</p></div> :
              activeCourse ? <CourseEditor key={activeCourse.id} lang={language} course={activeCourse} courses={courses} staff={staff} onSetActiveCourse={setActiveCourseId} onUpdate={(updated) => setCourses(prev => prev.map(c => c.id === updated.id ? updated : c))} onSave={saveCourseToDB} /> :
                <div className="flex-1 flex flex-col items-center justify-center space-y-6 animate-in fade-in">
                  <div className="w-20 h-20 bg-purple-500/10 rounded-3xl flex items-center justify-center text-purple-500"><BookOpen size={40} /></div>
                  <div className="text-center"><p className="text-xl font-black text-white uppercase">Програм не знайдено</p><p className="text-gray-500 text-xs mt-1 uppercase font-bold tracking-widest">Ви можете створити першу програму прямо зараз</p></div>
                  <button onClick={handleCreateInitialCourse} className="px-8 py-4 bg-purple-600 text-white rounded-2xl text-[10px] font-black uppercase shadow-xl hover:bg-purple-700 transition-all">Створити перший курс</button>
                </div>
          )}
          {activeTab === 'knowledge-base' && (role === 'admin' || role === 'specialist') && (
            <KnowledgeBase lang={language} />
          )}
          {activeTab === 'finance' && role !== 'guest' && <FinanceHub lang={language} invoices={invoices} setInvoices={() => { }} userRole={role} studentName={user?.displayName} courses={courses} />}
          {activeTab === 'ai-lab' && role === 'admin' && <AILab lang={language} />}
          {activeTab === 'staff' && (role === 'admin' || role === 'specialist') && (
            <StaffManagement
              lang={language}
              staff={staff}
              onSave={saveStaffMember}
              onDelete={deleteStaffMember}
              onUploadAvatar={async (file: File) => uploadFile(file, `staff/${Date.now()}`)}
            />
          )}
          {activeTab === 'live-assistant' && role !== 'guest' && <LiveAssistant lang={language} activeCourse={activeCourse || undefined} studentName={user?.displayName} />}
          {activeTab === 'guest-chat' && <GuestChat lang={language} courses={courses} onPurchase={saveInvoiceToDB} onNavigate={setActiveTab} />}
        </div>
        
        {role !== 'guest' && (
           <GlobalAssistant
              isOpen={isAriGlobalOpen}
              onClose={() => setIsAriGlobalOpen(false)}
              lang={language}
              role={role}
              activeTab={activeTab}
              onNavigate={setActiveTab}
              studentName={user?.displayName || undefined}
              courses={courses}
              students={students}
              staff={staff}
              invoices={invoices}
              knowledgeEntries={knowledgeEntries}
           />
        )}
        </div>
      </main>
    </div>
  );
};

export default App;

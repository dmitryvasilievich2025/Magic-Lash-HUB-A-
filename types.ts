
export type UserRole = 'guest' | 'student' | 'specialist' | 'admin';
export type Language = 'uk' | 'en';

export type TabType = 'showcase' | 'hub-3d' | 'my-courses' | 'courses-admin' | 'finance' | 'ai-lab' | 'live-assistant' | 'guest-chat' | 'specialist-dashboard' | 'knowledge-base' | 'gaps' | 'skills' | 'access';

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
}

export interface Step {
  id: number;
  type: 'lecture' | 'quiz' | 'interaction';
  title: string;
  description?: string; // Added description
  aiPrompt?: string;      
  videoPrompt?: string;   
  interactionPrompt?: string; 
  ragQuery?: string;
  media?: string;       // Video or Photo
  thumbnail?: string;   // Cover image
  tags?: string[];      // New field for tags
  
  // Legacy single question fields (optional compatibility)
  question?: string;
  correctAnswer?: string;

  // New Quiz Structure
  quizQuestions?: QuizQuestion[];
  
  comments?: string;
}

export interface Lesson {
  id: string;
  title: string;
  description?: string; // Added description
  steps: Step[];
  media?: string;       // Video or Photo
  thumbnail?: string;
  aiPrompt?: string;      
  videoPrompt?: string;   
  interactionPrompt?: string; 
  ragQuery?: string;
}

export interface Section {
  id: string;
  title: string;
  description?: string;
  media?: string; // Video or Photo
  thumbnail?: string;
  lessons: Lesson[];
}

export interface CourseSettings {
  category?: string;
  pace?: 'self-paced' | 'scheduled'; // Темп: В собственном темпе / По расписанию
  timeLimitDays?: number; // Ограничение времени (дней)
  accessMode?: 'linear' | 'any_order'; // Доступ к заданиям: В любом порядке / Линейно
  requireVideoWatch?: boolean; // Требовать просмотр видео
  autoPlayNext?: boolean; // Автовоспроизведение
  visibility?: 'public' | 'private' | 'unlisted'; // Видимость
  participationLimit?: number; // Лимит участия
  customFields?: Array<{ id: string; key: string; value: string }>;
}

export interface CourseMember {
  id: string;
  name: string;
  role: 'student' | 'instructor' | 'curator';
  avatar?: string;
  joinedAt: string;
}

export interface Course {
  id: string;
  title: string;
  // Replaces direct lessons with sections
  sections: Section[]; 
  // Backward compatibility (optional, but we will migrate data on load)
  lessons?: Lesson[]; 
  
  price?: number;
  currency?: string; // Added currency support
  description?: string;
  image?: string;
  previewVideo?: string; 
  isExtensionCourse?: boolean; 
  studentCount?: number;
  isPublished?: boolean; 
  
  // New Expanded Settings
  settings?: CourseSettings;
  team?: CourseMember[]; // Employees/Instructors
  participants?: CourseMember[]; // Students specific to this course
}

export interface Student {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  messenger?: string;
  source?: string;
  enrolledCourses?: string[];
  totalPaid?: number;
  totalDue?: number;
  status: 'active' | 'on-hold' | 'completed';
  joinedAt?: string;
}

export interface PaymentRecord {
  id: string;
  amount: number;
  date: string;
  note?: string;
}

export interface Invoice {
  id: string;
  student: string;
  studentId?: string;
  studentEmail?: string;     
  studentPhone?: string;     
  studentInstagram?: string;
  studentMessenger?: string;
  studentSource?: string;
  instructorName?: string;
  course: string;
  total: number;
  paid: number; 
  status: 'paid' | 'partial' | 'unpaid' | 'overdue';
  dueDate: string;
  payments: PaymentRecord[];
}

export interface ScoreBreakdown {
  symmetry: number;
  direction: number;
  cleanliness: number;
}

export interface AuditResult {
  overallScore: number;
  scoreBreakdown: ScoreBreakdown;
  strengths: string[];
  improvements: string[];
  advice: string;
}

// ─── ARI Skills ────────────────────────────────────────────────────────────
export type SkillRole = 'admin' | 'specialist';
export type SkillRisk = 'read' | 'write' | 'destructive';
export type SkillTrigger = 'voice' | 'manual' | 'scheduled';

export interface Skill {
  id: string;
  title: string;
  description: string;
  roles: SkillRole[];          // кому доступний (admin бачить усі скіли для specialist теж)
  trigger: SkillTrigger;       // 'scheduled' поки що лише позначка — потребує сервера
  schedule?: string;           // напр. "пн-пт 09:00" (інформаційно)
  reads: string[];             // з яких даних працює: students, invoices, courses ...
  actions: string[];           // дозволені дії ARI (див. ACTION_META)
  risk: SkillRisk;             // найвищий ризик серед дій скіла
  instructions: string;        // покрокова інструкція для ARI
  enabled: boolean;
  builtIn?: boolean;
  updatedAt?: string;
}

export interface AuditLogEntry {
  id?: string;
  actorUid: string;
  actorRole: UserRole;
  action: string;
  payload: string;             // JSON, обрізаний до 1500 символів
  skillId?: string;
  status: 'confirmed' | 'rejected' | 'blocked' | 'executed';
  reason?: string;
  createdAt: string;           // ISO
}
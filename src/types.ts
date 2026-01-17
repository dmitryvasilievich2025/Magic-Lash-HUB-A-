
export type UserRole = 'guest' | 'student' | 'specialist' | 'admin';
export type Language = 'uk' | 'en' | 'tr';

export type TabType = 'showcase' | 'my-courses' | 'courses-admin' | 'finance' | 'ai-lab' | 'live-assistant' | 'guest-chat' | 'specialist-dashboard' | 'staff' | 'knowledge-base';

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
  media?: string;       // Video or Primary Photo
  thumbnail?: string;   // Cover image
  gallery?: string[];   // Multi-photo/screenshot gallery
  resourceUrls?: string[]; // Downloadable resources (PDF, etc)
  tags?: string[];      // New field for tags

  // Legacy single question fields (optional compatibility)
  question?: string;
  correctAnswer?: string;

  // New Quiz Structure
  quizQuestions?: QuizQuestion[];
  quizConfig?: {
    passingScore: number;
    maxAttempts?: number; // 0 = unlimited
    lockNextStep?: boolean;
  };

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
  unlockDate?: string; // Дата відкриття модуля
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
  paymentMethods?: ('card' | 'cash' | 'iban')[]; // Варианты оплаты
  startDate?: string; // Дата початку
  endDate?: string; // Дата завершення
}

export interface CourseMember {
  id: string;
  name: string;
  role: 'student' | 'instructor' | 'curator' | 'manager';
  avatar?: string;
  joinedAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: 'instructor' | 'curator' | 'manager';
  specialization?: string;
  avatar?: string;
  bio?: string;
  rating?: number;
  courseCount?: number;
  joinedAt: string;
}

export interface Student {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  source?: string; // Відки дізнався (Instagram, TikTok, Friends, etc.)
  messenger?: string; // Telegram/WhatsApp username
  avatar?: string;
  bio?: string;
  enrolledCourses: string[]; // IDs of courses
  totalPaid: number;
  totalDue: number;
  status: 'active' | 'completed' | 'on-hold';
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
  studentSource?: string;
  studentMessenger?: string;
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
export type Audience = 'public' | 'students' | 'staff';
export type AnswerLength = 'short' | 'medium' | 'detailed';
export type NumberCheckMode = 'block' | 'warn';
export type AriTone = 'warm_expert' | 'strict_mentor' | 'concise_pro';
export type AriVoiceName = 'Kore' | 'Aoede' | 'Puck' | 'Charon' | 'Fenrir';
export type AriLang = 'uk' | 'ru' | 'en' | 'tr';
export type PresetId = 'strict' | 'balanced' | 'flexible';

export interface AriSettings {
  accuracy: {
    minScore: number;
    strongScore: number;
    generalKnowledgePct: number;
    targetGroundedPct: number;
    freedom: number;
    maxChunks: number;
    answerLength: AnswerLength;
    verifyNumbers: boolean;
    numberCheckMode: NumberCheckMode;
    safetyWords: string[];
  };
  features: {
    kbAnswers: boolean;
    gapEscalation: boolean;
    rememberCommand: boolean;
    voiceTools: boolean;
    photoAnalysis: boolean;
    guestChat: boolean;
    importSources: {
      url: boolean;
      youtube: boolean;
      pdf: boolean;
      image: boolean;
      media: boolean;
      chat: boolean;
    };
    maxImportMb: number;
    keepOriginalFiles: boolean;
  };
  knowledge: {
    visibilityMatrix: {
      publicGroup: Audience;
      techniquesGroup: Audience;
      internalGroup: Audience;
      unknownCategory: Audience;
    };
    moderateTeacherKnowledge: boolean;
    warnOnConflicts: boolean;
    whoCanTeach: {
      admin: boolean;
      specialist: boolean;
    };
    questionLog: {
      enabled: boolean;
      retentionDays: number;
    };
  };
  gaps: {
    reminderDays: number;
    routing: {
      pricesToAdmin: boolean;
      techniquesToSpecialist: boolean;
      safetyPriority: boolean;
    };
    notifications: {
      inApp: boolean;
      telegram: boolean;
      whatsapp: boolean;
      email: boolean;
    };
  };
  limits: {
    aiPaused: boolean;
    daily: {
      student: { ask: number; live: number; retrieve: number };
      specialist: { ask: number; live: number; extract: number; video: number };
      admin: { ask: number; live: number; extract: number; video: number };
    };
    guest: {
      perIpPerHour: number;
      perIpPerDay: number;
      globalPerDay: number;
    };
  };
  voice: {
    voiceName: AriVoiceName;
    defaultLang: AriLang;
    tone: AriTone;
    greetingUk: string;
    guestStyle: string;
    noDataMessages: Record<AriLang, string>;
  };
}

export interface AriSettingsHistoryEntry {
  id: string;
  timestamp: string;
  actorUid: string;
  actorEmail?: string;
  summary: string;
  snapshot: AriSettings;
}

export interface QuestionLogEntry {
  id: string;
  timestamp: string;
  role: string;
  question: string;
  coverage: 'full' | 'partial' | 'none';
  topScore: number;
  flags: string[];
  sourcesCount: number;
}

export interface PendingKnowledgeEntry {
  id: string;
  title: string;
  content: string;
  category: string;
  visibility?: Audience;
  authorUid?: string;
  origin?: string;
  createdAt?: string;
}

export interface SandboxResult {
  coverage: 'full' | 'partial' | 'none';
  topScore: number;
  safety: boolean;
  answer: string;
  flags: string[];
  chunks: Array<{
    n: number;
    entryId: string;
    title: string;
    score: number;
    audience: Audience;
    text: string;
  }>;
}

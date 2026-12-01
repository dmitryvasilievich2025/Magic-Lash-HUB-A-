import type { Role } from './policy.ts';
import type { Audience } from './types.ts';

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
    generalKnowledgePct: number; // 0..30, default 20 (always 0% on safety topics)
    targetGroundedPct: number;   // 50..100, default 90
    freedom: number;             // 0..0.5, default 0.1
    maxChunks: number;           // 3..10, default 6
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
      media: boolean; // video & audio
      chat: boolean;
    };
    maxImportMb: number; // 10..200
    keepOriginalFiles: boolean;
  };
  knowledge: {
    visibilityMatrix: {
      publicGroup: Audience;      // company, services, products, brands, faq, prices
      techniquesGroup: Audience;  // techniques
      internalGroup: Audience;    // clients, students, finance, employees
      unknownCategory: Audience;
    };
    moderateTeacherKnowledge: boolean; // default true
    warnOnConflicts: boolean;
    whoCanTeach: {
      admin: boolean;
      specialist: boolean;
    };
    questionLog: {
      enabled: boolean;        // default true
      retentionDays: number;   // 7..90, default 30
    };
  };
  gaps: {
    reminderDays: number; // 1..30, default 3
    routing: {
      pricesToAdmin: boolean;
      techniquesToSpecialist: boolean;
      safetyPriority: boolean;
    };
    notifications: {
      inApp: boolean;
      telegram: boolean; // пауза / скоро
      whatsapp: boolean; // пауза / скоро
      email: boolean;    // пауза / скоро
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
  role: Role;
  question: string;
  coverage: 'full' | 'partial' | 'none';
  topScore: number;
  flags: string[];
  sourcesCount: number;
}

export const DEFAULT_SAFETY_WORDS: string[] = [
  'алергія',
  'аллергия',
  'протипоказання',
  'противопоказания',
  'опік',
  'ожог',
  'подразнення',
  'раздражение',
  'запалення',
  'воспаление',
  'інфекція',
  'инфекция',
  'вагітність',
  'беременность',
  'хімічний',
  'токсичний',
  'набряк',
  'очі',
  'глаз',
];

export const DEFAULT_ARI_SETTINGS = (): AriSettings => ({
  accuracy: {
    minScore: 0.55,
    strongScore: 0.68,
    generalKnowledgePct: 20,
    targetGroundedPct: 90,
    freedom: 0.1,
    maxChunks: 6,
    answerLength: 'medium',
    verifyNumbers: true,
    numberCheckMode: 'block',
    safetyWords: [...DEFAULT_SAFETY_WORDS],
  },
  features: {
    kbAnswers: true,
    gapEscalation: true,
    rememberCommand: true,
    voiceTools: true,
    photoAnalysis: true,
    guestChat: true,
    importSources: {
      url: true,
      youtube: true,
      pdf: true,
      image: true,
      media: true,
      chat: true,
    },
    maxImportMb: 200,
    keepOriginalFiles: true,
  },
  knowledge: {
    visibilityMatrix: {
      publicGroup: 'public',
      techniquesGroup: 'students',
      internalGroup: 'staff',
      unknownCategory: 'students',
    },
    moderateTeacherKnowledge: true,
    warnOnConflicts: true,
    whoCanTeach: {
      admin: true,
      specialist: true,
    },
    questionLog: {
      enabled: true,
      retentionDays: 30,
    },
  },
  gaps: {
    reminderDays: 3,
    routing: {
      pricesToAdmin: true,
      techniquesToSpecialist: true,
      safetyPriority: true,
    },
    notifications: {
      inApp: true,
      telegram: false,
      whatsapp: false,
      email: false,
    },
  },
  limits: {
    aiPaused: false,
    daily: {
      student: { ask: 80, live: 20, retrieve: 200 },
      specialist: { ask: 300, live: 60, extract: 30, video: 5 },
      admin: { ask: 800, live: 200, extract: 100, video: 20 },
    },
    guest: {
      perIpPerHour: 20,
      perIpPerDay: 60,
      globalPerDay: 2000,
    },
  },
  voice: {
    voiceName: 'Kore',
    defaultLang: 'uk',
    tone: 'warm_expert',
    greetingUk:
      'Вітаю! Я ARI, твій наставник у Magic Lash HUB. Допоможу з протоколами, техніками та матеріалами.',
    guestStyle:
      'Ввічливо, лаконічно, натхненно. Замість слів «курси, уроки, навчання, академія» використовуй «напрямок, програма, HUB, практика».',
    noDataMessages: {
      uk: 'У базі знань Magic Lash HUB недостатньо даних, щоб відповісти точно. Я передала питання викладачу або адміністратору — відповідь з’явиться, щойно її додадуть.',
      ru: 'В базе знаний Magic Lash HUB недостаточно данных, чтобы ответить точно. Я передала вопрос преподавателю или администратору — ответ появится, как только его добавят.',
      en: 'The Magic Lash HUB knowledge base does not have enough information to answer this accurately. I have passed the question to a teacher or administrator.',
      tr: 'Magic Lash HUB bilgi bankasında bunu doğru yanıtlamak için yeterli bilgi yok. Soruyu bir eğitmene veya yöneticiye ilettim.',
    },
  },
});

export const ARI_PRESETS: Record<PresetId, Partial<AriSettings['accuracy']>> = {
  strict: {
    minScore: 0.62,
    strongScore: 0.75,
    generalKnowledgePct: 0,
    freedom: 0,
    maxChunks: 6,
    answerLength: 'short',
    verifyNumbers: true,
    numberCheckMode: 'block',
  },
  balanced: {
    minScore: 0.55,
    strongScore: 0.68,
    generalKnowledgePct: 20,
    freedom: 0.1,
    maxChunks: 6,
    answerLength: 'medium',
    verifyNumbers: true,
    numberCheckMode: 'block',
  },
  flexible: {
    minScore: 0.45,
    strongScore: 0.6,
    generalKnowledgePct: 30,
    freedom: 0.25,
    maxChunks: 8,
    answerLength: 'detailed',
    verifyNumbers: true,
    numberCheckMode: 'warn',
  },
};

const clampNum = (v: unknown, min: number, max: number, fallback: number, step = 0): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.min(max, Math.max(min, n));
  const stepped = step > 0 ? Math.round(clamped / step) * step : clamped;
  return Math.round(stepped * 100) / 100;
};

const clampInt = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

const pickEnum = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

const AUDIENCES = ['public', 'students', 'staff'] as const;

export function sanitizeAriSettings(raw: unknown, base: AriSettings = DEFAULT_ARI_SETTINGS()): AriSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const acc = (r.accuracy && typeof r.accuracy === 'object' ? r.accuracy : {}) as Record<string, any>;
  const feat = (r.features && typeof r.features === 'object' ? r.features : {}) as Record<string, any>;
  const imp = (feat.importSources && typeof feat.importSources === 'object' ? feat.importSources : {}) as Record<string, any>;
  const kn = (r.knowledge && typeof r.knowledge === 'object' ? r.knowledge : {}) as Record<string, any>;
  const vis = (kn.visibilityMatrix && typeof kn.visibilityMatrix === 'object' ? kn.visibilityMatrix : {}) as Record<string, any>;
  const teach = (kn.whoCanTeach && typeof kn.whoCanTeach === 'object' ? kn.whoCanTeach : {}) as Record<string, any>;
  const qlog = (kn.questionLog && typeof kn.questionLog === 'object' ? kn.questionLog : {}) as Record<string, any>;
  const gp = (r.gaps && typeof r.gaps === 'object' ? r.gaps : {}) as Record<string, any>;
  const rout = (gp.routing && typeof gp.routing === 'object' ? gp.routing : {}) as Record<string, any>;
  const notif = (gp.notifications && typeof gp.notifications === 'object' ? gp.notifications : {}) as Record<string, any>;
  const lim = (r.limits && typeof r.limits === 'object' ? r.limits : {}) as Record<string, any>;
  const daily = (lim.daily && typeof lim.daily === 'object' ? lim.daily : {}) as Record<string, any>;
  const gst = (lim.guest && typeof lim.guest === 'object' ? lim.guest : {}) as Record<string, any>;
  const vc = (r.voice && typeof r.voice === 'object' ? r.voice : {}) as Record<string, any>;
  const noData = (vc.noDataMessages && typeof vc.noDataMessages === 'object' ? vc.noDataMessages : {}) as Record<string, any>;

  const minScore = clampNum(acc.minScore, 0.3, 0.85, base.accuracy.minScore, 0.01);
  const strongScore = Math.max(minScore, clampNum(acc.strongScore, 0.4, 0.95, base.accuracy.strongScore, 0.01));

  const safetyWords = Array.isArray(acc.safetyWords)
    ? Array.from(
        new Set(
          acc.safetyWords
            .map((w: unknown) => String(w ?? '').trim().toLowerCase())
            .filter((w: string) => w.length >= 2 && w.length <= 40)
        )
      ).slice(0, 60)
    : [...base.accuracy.safetyWords];

  return {
    accuracy: {
      minScore,
      strongScore,
      generalKnowledgePct: clampInt(acc.generalKnowledgePct, 0, 30, base.accuracy.generalKnowledgePct),
      targetGroundedPct: clampInt(acc.targetGroundedPct, 50, 100, base.accuracy.targetGroundedPct),
      freedom: clampNum(acc.freedom, 0, 0.5, base.accuracy.freedom, 0.05),
      maxChunks: clampInt(acc.maxChunks, 3, 10, base.accuracy.maxChunks),
      answerLength: pickEnum(acc.answerLength, ['short', 'medium', 'detailed'] as const, base.accuracy.answerLength),
      verifyNumbers: bool(acc.verifyNumbers, base.accuracy.verifyNumbers),
      numberCheckMode: pickEnum(acc.numberCheckMode, ['block', 'warn'] as const, base.accuracy.numberCheckMode),
      safetyWords: safetyWords.length > 0 ? safetyWords : [...DEFAULT_SAFETY_WORDS],
    },
    features: {
      kbAnswers: bool(feat.kbAnswers, base.features.kbAnswers),
      gapEscalation: bool(feat.gapEscalation, base.features.gapEscalation),
      rememberCommand: bool(feat.rememberCommand, base.features.rememberCommand),
      voiceTools: bool(feat.voiceTools, base.features.voiceTools),
      photoAnalysis: bool(feat.photoAnalysis, base.features.photoAnalysis),
      guestChat: bool(feat.guestChat, base.features.guestChat),
      importSources: {
        url: bool(imp.url, base.features.importSources.url),
        youtube: bool(imp.youtube, base.features.importSources.youtube),
        pdf: bool(imp.pdf, base.features.importSources.pdf),
        image: bool(imp.image, base.features.importSources.image),
        media: bool(imp.media, base.features.importSources.media),
        chat: bool(imp.chat, base.features.importSources.chat),
      },
      maxImportMb: clampInt(feat.maxImportMb, 10, 200, base.features.maxImportMb),
      keepOriginalFiles: bool(feat.keepOriginalFiles, base.features.keepOriginalFiles),
    },
    knowledge: {
      visibilityMatrix: {
        publicGroup: pickEnum(vis.publicGroup, AUDIENCES, base.knowledge.visibilityMatrix.publicGroup),
        techniquesGroup: pickEnum(vis.techniquesGroup, AUDIENCES, base.knowledge.visibilityMatrix.techniquesGroup),
        internalGroup: pickEnum(vis.internalGroup, AUDIENCES, base.knowledge.visibilityMatrix.internalGroup),
        unknownCategory: pickEnum(vis.unknownCategory, AUDIENCES, base.knowledge.visibilityMatrix.unknownCategory),
      },
      moderateTeacherKnowledge: bool(kn.moderateTeacherKnowledge, base.knowledge.moderateTeacherKnowledge),
      warnOnConflicts: bool(kn.warnOnConflicts, base.knowledge.warnOnConflicts),
      whoCanTeach: {
        admin: true, // admin always allowed to avoid lockout
        specialist: bool(teach.specialist, base.knowledge.whoCanTeach.specialist),
      },
      questionLog: {
        enabled: bool(qlog.enabled, base.knowledge.questionLog.enabled),
        retentionDays: clampInt(qlog.retentionDays, 7, 90, base.knowledge.questionLog.retentionDays),
      },
    },
    gaps: {
      reminderDays: clampInt(gp.reminderDays, 1, 30, base.gaps.reminderDays),
      routing: {
        pricesToAdmin: bool(rout.pricesToAdmin, base.gaps.routing.pricesToAdmin),
        techniquesToSpecialist: bool(rout.techniquesToSpecialist, base.gaps.routing.techniquesToSpecialist),
        safetyPriority: bool(rout.safetyPriority, base.gaps.routing.safetyPriority),
      },
      notifications: {
        inApp: bool(notif.inApp, base.gaps.notifications.inApp),
        telegram: false, // поки на паузі (скоро)
        whatsapp: false, // поки на паузі (скоро)
        email: false,    // поки на паузі (скоро)
      },
    },
    limits: {
      aiPaused: bool(lim.aiPaused, base.limits.aiPaused),
      daily: {
        student: {
          ask: clampInt(daily.student?.ask, 5, 500, base.limits.daily.student.ask),
          live: clampInt(daily.student?.live, 1, 200, base.limits.daily.student.live),
          retrieve: clampInt(daily.student?.retrieve, 10, 1000, base.limits.daily.student.retrieve),
        },
        specialist: {
          ask: clampInt(daily.specialist?.ask, 10, 2000, base.limits.daily.specialist.ask),
          live: clampInt(daily.specialist?.live, 5, 500, base.limits.daily.specialist.live),
          extract: clampInt(daily.specialist?.extract, 1, 300, base.limits.daily.specialist.extract),
          video: clampInt(daily.specialist?.video, 0, 50, base.limits.daily.specialist.video),
        },
        admin: {
          ask: clampInt(daily.admin?.ask, 50, 5000, base.limits.daily.admin.ask),
          live: clampInt(daily.admin?.live, 10, 1000, base.limits.daily.admin.live),
          extract: clampInt(daily.admin?.extract, 10, 500, base.limits.daily.admin.extract),
          video: clampInt(daily.admin?.video, 0, 100, base.limits.daily.admin.video),
        },
      },
      guest: {
        perIpPerHour: clampInt(gst.perIpPerHour, 2, 200, base.limits.guest.perIpPerHour),
        perIpPerDay: clampInt(gst.perIpPerDay, 5, 500, base.limits.guest.perIpPerDay),
        globalPerDay: clampInt(gst.globalPerDay, 50, 20000, base.limits.guest.globalPerDay),
      },
    },
    voice: {
      voiceName: pickEnum(vc.voiceName, ['Kore', 'Aoede', 'Puck', 'Charon', 'Fenrir'] as const, base.voice.voiceName),
      defaultLang: pickEnum(vc.defaultLang, ['uk', 'ru', 'en', 'tr'] as const, base.voice.defaultLang),
      tone: pickEnum(vc.tone, ['warm_expert', 'strict_mentor', 'concise_pro'] as const, base.voice.tone),
      greetingUk:
        typeof vc.greetingUk === 'string' && vc.greetingUk.trim()
          ? vc.greetingUk.trim().slice(0, 600)
          : base.voice.greetingUk,
      guestStyle:
        typeof vc.guestStyle === 'string' && vc.guestStyle.trim()
          ? vc.guestStyle.trim().slice(0, 800)
          : base.voice.guestStyle,
      noDataMessages: {
        uk:
          typeof noData.uk === 'string' && noData.uk.trim()
            ? noData.uk.trim().slice(0, 600)
            : base.voice.noDataMessages.uk,
        ru:
          typeof noData.ru === 'string' && noData.ru.trim()
            ? noData.ru.trim().slice(0, 600)
            : base.voice.noDataMessages.ru,
        en:
          typeof noData.en === 'string' && noData.en.trim()
            ? noData.en.trim().slice(0, 600)
            : base.voice.noDataMessages.en,
        tr:
          typeof noData.tr === 'string' && noData.tr.trim()
            ? noData.tr.trim().slice(0, 600)
            : base.voice.noDataMessages.tr,
      },
    },
  };
}

export function summarizeSettingsDiff(prev: AriSettings, next: AriSettings): string {
  const parts: string[] = [];
  if (prev.accuracy.minScore !== next.accuracy.minScore)
    parts.push(`строгість ${prev.accuracy.minScore}→${next.accuracy.minScore}`);
  if (prev.accuracy.strongScore !== next.accuracy.strongScore)
    parts.push(`поріг ${prev.accuracy.strongScore}→${next.accuracy.strongScore}`);
  if (prev.accuracy.generalKnowledgePct !== next.accuracy.generalKnowledgePct)
    parts.push(`заг.знання ${prev.accuracy.generalKnowledgePct}%→${next.accuracy.generalKnowledgePct}%`);
  if (prev.accuracy.targetGroundedPct !== next.accuracy.targetGroundedPct)
    parts.push(`ціль ${prev.accuracy.targetGroundedPct}%→${next.accuracy.targetGroundedPct}%`);
  if (prev.accuracy.freedom !== next.accuracy.freedom)
    parts.push(`свобода ${prev.accuracy.freedom}→${next.accuracy.freedom}`);
  if (prev.accuracy.maxChunks !== next.accuracy.maxChunks)
    parts.push(`фрагментів ${prev.accuracy.maxChunks}→${next.accuracy.maxChunks}`);
  if (prev.accuracy.answerLength !== next.accuracy.answerLength)
    parts.push(`довжина ${prev.accuracy.answerLength}→${next.accuracy.answerLength}`);
  if (prev.knowledge.moderateTeacherKnowledge !== next.knowledge.moderateTeacherKnowledge)
    parts.push(`модерація ${next.knowledge.moderateTeacherKnowledge ? 'увімк' : 'вимк'}`);
  if (prev.knowledge.questionLog.retentionDays !== next.knowledge.questionLog.retentionDays)
    parts.push(`журнал ${next.knowledge.questionLog.retentionDays} дн.`);
  if (prev.limits.aiPaused !== next.limits.aiPaused)
    parts.push(next.limits.aiPaused ? 'ПАУЗА ШІ' : 'відновлено ШІ');
  if (prev.voice.voiceName !== next.voice.voiceName)
    parts.push(`голос ${prev.voice.voiceName}→${next.voice.voiceName}`);
  return parts.length > 0 ? parts.slice(0, 5).join(' · ') : 'Оновлення конфігурації ARI';
}

export function audienceForCategoryFromSettings(category: string | undefined, settings: AriSettings): Audience {
  const cat = String(category || '');
  const m = settings.knowledge.visibilityMatrix;
  if (['company', 'services', 'products', 'brands', 'faq', 'prices'].includes(cat)) {
    return m.publicGroup;
  }
  if (cat === 'techniques') {
    return m.techniquesGroup;
  }
  if (['clients', 'students', 'finance', 'employees'].includes(cat)) {
    return m.internalGroup;
  }
  return m.unknownCategory;
}

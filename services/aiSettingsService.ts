import {
  addDoc,
  collection,
  doc,
  getDocFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type {
  AriLang,
  AriSettings,
  AriSettingsHistoryEntry,
  AriTone,
  AriVoiceName,
  Audience,
} from '../types/ariSettings';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (Firestore offline).');
    }
  }
}

export const AI_SETTINGS_COLLECTION = 'aiSettings';
export const AI_SETTINGS_DOC_ID = 'ari';

const clamp = (val: unknown, min: number, max: number, fallback: number, decimals = 2): number => {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  const clamped = Math.min(max, Math.max(min, num));
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
};

const clampInt = (val: unknown, min: number, max: number, fallback: number): number =>
  Math.round(clamp(val, min, max, fallback, 0));

const asBool = (val: unknown, fallback: boolean): boolean =>
  typeof val === 'boolean' ? val : fallback;

const asAudience = (val: unknown, fallback: Audience): Audience =>
  val === 'public' || val === 'students' || val === 'staff' ? val : fallback;

export const DEFAULT_ARI_SETTINGS_CLIENT = (): AriSettings => ({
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
    safetyWords: [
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
    ],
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

export function sanitizeAriSettingsClient(raw: unknown): AriSettings {
  const def = DEFAULT_ARI_SETTINGS_CLIENT();
  const src = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  const acc = src.accuracy && typeof src.accuracy === 'object' ? src.accuracy : {};
  const feat = src.features && typeof src.features === 'object' ? src.features : {};
  const imp = feat.importSources && typeof feat.importSources === 'object' ? feat.importSources : {};
  const kn = src.knowledge && typeof src.knowledge === 'object' ? src.knowledge : {};
  const vis = kn.visibilityMatrix && typeof kn.visibilityMatrix === 'object' ? kn.visibilityMatrix : {};
  const teach = kn.whoCanTeach && typeof kn.whoCanTeach === 'object' ? kn.whoCanTeach : {};
  const qlog = kn.questionLog && typeof kn.questionLog === 'object' ? kn.questionLog : {};
  const gp = src.gaps && typeof src.gaps === 'object' ? src.gaps : {};
  const rt = gp.routing && typeof gp.routing === 'object' ? gp.routing : {};
  const notif = gp.notifications && typeof gp.notifications === 'object' ? gp.notifications : {};
  const lim = src.limits && typeof src.limits === 'object' ? src.limits : {};
  const daily = lim.daily && typeof lim.daily === 'object' ? lim.daily : {};
  const stu = daily.student && typeof daily.student === 'object' ? daily.student : {};
  const spe = daily.specialist && typeof daily.specialist === 'object' ? daily.specialist : {};
  const adm = daily.admin && typeof daily.admin === 'object' ? daily.admin : {};
  const gst = lim.guest && typeof lim.guest === 'object' ? lim.guest : {};
  const vc = src.voice && typeof src.voice === 'object' ? src.voice : {};
  const nd = vc.noDataMessages && typeof vc.noDataMessages === 'object' ? vc.noDataMessages : {};

  const minScore = clamp(acc.minScore, 0.3, 0.85, def.accuracy.minScore, 2);
  const strongScore = Math.max(minScore, clamp(acc.strongScore, 0.4, 0.95, def.accuracy.strongScore, 2));

  const safetyWords: string[] = Array.isArray(acc.safetyWords)
    ? Array.from(
        new Set<string>(
          acc.safetyWords
            .filter((w: unknown): w is string => typeof w === 'string')
            .map((w: string) => w.trim().toLowerCase().slice(0, 60))
            .filter((w: string) => w.length >= 2)
        )
      ).slice(0, 100)
    : [...def.accuracy.safetyWords];

  const voiceNames: AriVoiceName[] = ['Kore', 'Aoede', 'Puck', 'Charon', 'Fenrir'];
  const langs: AriLang[] = ['uk', 'ru', 'en', 'tr'];
  const tones: AriTone[] = ['warm_expert', 'strict_mentor', 'concise_pro'];

  return {
    accuracy: {
      minScore,
      strongScore,
      generalKnowledgePct: clampInt(acc.generalKnowledgePct, 0, 30, def.accuracy.generalKnowledgePct),
      targetGroundedPct: clampInt(acc.targetGroundedPct, 50, 100, def.accuracy.targetGroundedPct),
      freedom: clamp(acc.freedom, 0, 0.5, def.accuracy.freedom, 2),
      maxChunks: clampInt(acc.maxChunks, 3, 10, def.accuracy.maxChunks),
      answerLength:
        acc.answerLength === 'short' || acc.answerLength === 'detailed' ? acc.answerLength : 'medium',
      verifyNumbers: asBool(acc.verifyNumbers, def.accuracy.verifyNumbers),
      numberCheckMode: acc.numberCheckMode === 'warn' ? 'warn' : 'block',
      safetyWords,
    },
    features: {
      kbAnswers: asBool(feat.kbAnswers, def.features.kbAnswers),
      gapEscalation: asBool(feat.gapEscalation, def.features.gapEscalation),
      rememberCommand: asBool(feat.rememberCommand, def.features.rememberCommand),
      voiceTools: asBool(feat.voiceTools, def.features.voiceTools),
      photoAnalysis: asBool(feat.photoAnalysis, def.features.photoAnalysis),
      guestChat: asBool(feat.guestChat, def.features.guestChat),
      importSources: {
        url: asBool(imp.url, def.features.importSources.url),
        youtube: asBool(imp.youtube, def.features.importSources.youtube),
        pdf: asBool(imp.pdf, def.features.importSources.pdf),
        image: asBool(imp.image, def.features.importSources.image),
        media: asBool(imp.media, def.features.importSources.media),
        chat: asBool(imp.chat, def.features.importSources.chat),
      },
      maxImportMb: clampInt(feat.maxImportMb, 10, 200, def.features.maxImportMb),
      keepOriginalFiles: asBool(feat.keepOriginalFiles, def.features.keepOriginalFiles),
    },
    knowledge: {
      visibilityMatrix: {
        publicGroup: asAudience(vis.publicGroup, def.knowledge.visibilityMatrix.publicGroup),
        techniquesGroup: asAudience(vis.techniquesGroup, def.knowledge.visibilityMatrix.techniquesGroup),
        internalGroup: asAudience(vis.internalGroup, def.knowledge.visibilityMatrix.internalGroup),
        unknownCategory: asAudience(vis.unknownCategory, def.knowledge.visibilityMatrix.unknownCategory),
      },
      moderateTeacherKnowledge: asBool(
        kn.moderateTeacherKnowledge,
        def.knowledge.moderateTeacherKnowledge
      ),
      warnOnConflicts: asBool(kn.warnOnConflicts, def.knowledge.warnOnConflicts),
      whoCanTeach: {
        admin: asBool(teach.admin, def.knowledge.whoCanTeach.admin),
        specialist: asBool(teach.specialist, def.knowledge.whoCanTeach.specialist),
      },
      questionLog: {
        enabled: asBool(qlog.enabled, def.knowledge.questionLog.enabled),
        retentionDays: clampInt(qlog.retentionDays, 7, 90, def.knowledge.questionLog.retentionDays),
      },
    },
    gaps: {
      reminderDays: clampInt(gp.reminderDays, 1, 30, def.gaps.reminderDays),
      routing: {
        pricesToAdmin: asBool(rt.pricesToAdmin, def.gaps.routing.pricesToAdmin),
        techniquesToSpecialist: asBool(
          rt.techniquesToSpecialist,
          def.gaps.routing.techniquesToSpecialist
        ),
        safetyPriority: asBool(rt.safetyPriority, def.gaps.routing.safetyPriority),
      },
      notifications: {
        inApp: asBool(notif.inApp, def.gaps.notifications.inApp),
        telegram: false,
        whatsapp: false,
        email: false,
      },
    },
    limits: {
      aiPaused: asBool(lim.aiPaused, def.limits.aiPaused),
      daily: {
        student: {
          ask: clampInt(stu.ask, 1, 5000, def.limits.daily.student.ask),
          live: clampInt(stu.live, 1, 2000, def.limits.daily.student.live),
          retrieve: clampInt(stu.retrieve, 1, 5000, def.limits.daily.student.retrieve),
        },
        specialist: {
          ask: clampInt(spe.ask, 1, 10000, def.limits.daily.specialist.ask),
          live: clampInt(spe.live, 1, 5000, def.limits.daily.specialist.live),
          extract: clampInt(spe.extract, 1, 1000, def.limits.daily.specialist.extract),
          video: clampInt(spe.video, 1, 200, def.limits.daily.specialist.video),
        },
        admin: {
          ask: clampInt(adm.ask, 1, 20000, def.limits.daily.admin.ask),
          live: clampInt(adm.live, 1, 10000, def.limits.daily.admin.live),
          extract: clampInt(adm.extract, 1, 2000, def.limits.daily.admin.extract),
          video: clampInt(adm.video, 1, 500, def.limits.daily.admin.video),
        },
      },
      guest: {
        perIpPerHour: clampInt(gst.perIpPerHour, 1, 1000, def.limits.guest.perIpPerHour),
        perIpPerDay: clampInt(gst.perIpPerDay, 1, 5000, def.limits.guest.perIpPerDay),
        globalPerDay: clampInt(gst.globalPerDay, 1, 50000, def.limits.guest.globalPerDay),
      },
    },
    voice: {
      voiceName: voiceNames.includes(vc.voiceName) ? vc.voiceName : def.voice.voiceName,
      defaultLang: langs.includes(vc.defaultLang) ? vc.defaultLang : def.voice.defaultLang,
      tone: tones.includes(vc.tone) ? vc.tone : def.voice.tone,
      greetingUk:
        typeof vc.greetingUk === 'string' && vc.greetingUk.trim()
          ? vc.greetingUk.trim().slice(0, 1000)
          : def.voice.greetingUk,
      guestStyle:
        typeof vc.guestStyle === 'string' && vc.guestStyle.trim()
          ? vc.guestStyle.trim().slice(0, 1000)
          : def.voice.guestStyle,
      noDataMessages: {
        uk:
          typeof nd.uk === 'string' && nd.uk.trim()
            ? nd.uk.trim().slice(0, 1000)
            : def.voice.noDataMessages.uk,
        ru:
          typeof nd.ru === 'string' && nd.ru.trim()
            ? nd.ru.trim().slice(0, 1000)
            : def.voice.noDataMessages.ru,
        en:
          typeof nd.en === 'string' && nd.en.trim()
            ? nd.en.trim().slice(0, 1000)
            : def.voice.noDataMessages.en,
        tr:
          typeof nd.tr === 'string' && nd.tr.trim()
            ? nd.tr.trim().slice(0, 1000)
            : def.voice.noDataMessages.tr,
      },
    },
  };
}

export interface LiveAiSettingsSnapshot {
  exists: boolean;
  settings: AriSettings;
  updatedAt?: string;
  updatedByEmail?: string;
}

const formatTimestampValue = (val: unknown): string | undefined => {
  if (!val) return undefined;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as any)?.toDate === 'function') {
    try {
      return (val as any).toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  if (typeof val === 'string') return val;
  return undefined;
};

export function subscribeToAriSettings(
  onUpdate: (snap: LiveAiSettingsSnapshot) => void,
  onError?: (info: FirestoreErrorInfo) => void
): () => void {
  const path = `${AI_SETTINGS_COLLECTION}/${AI_SETTINGS_DOC_ID}`;
  let unsubSnap: (() => void) | null = null;

  const attach = () => {
    if (unsubSnap) {
      unsubSnap();
      unsubSnap = null;
    }
    const user = auth.currentUser;
    if (!user || user.isAnonymous) return;

    const ref = doc(db, AI_SETTINGS_COLLECTION, AI_SETTINGS_DOC_ID);
    unsubSnap = onSnapshot(
      ref,
      (snapshot) => {
        if (!snapshot.exists()) {
          onUpdate({
            exists: false,
            settings: DEFAULT_ARI_SETTINGS_CLIENT(),
          });
          return;
        }
        const data = snapshot.data();
        onUpdate({
          exists: true,
          settings: sanitizeAriSettingsClient(data),
          updatedAt: formatTimestampValue(data?.updatedAt),
          updatedByEmail:
            typeof data?.updatedByEmail === 'string' ? data.updatedByEmail : undefined,
        });
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.GET, path);
        console.warn('Firestore Error:', JSON.stringify(info));
        onError?.(info);
      }
    );
  };

  attach();
  const unsubAuth = auth.onAuthStateChanged(() => {
    attach();
  });

  return () => {
    unsubAuth();
    if (unsubSnap) unsubSnap();
  };
}

export function subscribeToAriSettingsHistory(
  onUpdate: (entries: AriSettingsHistoryEntry[]) => void,
  onError?: (info: FirestoreErrorInfo) => void
): () => void {
  const path = `${AI_SETTINGS_COLLECTION}/${AI_SETTINGS_DOC_ID}/history`;
  let unsubSnap: (() => void) | null = null;

  const attach = () => {
    if (unsubSnap) {
      unsubSnap();
      unsubSnap = null;
    }
    const user = auth.currentUser;
    if (!user || user.isAnonymous) return;

    const q = query(
      collection(db, AI_SETTINGS_COLLECTION, AI_SETTINGS_DOC_ID, 'history'),
      orderBy('timestamp', 'desc'),
      limit(25)
    );
    unsubSnap = onSnapshot(
      q,
      (snapshot) => {
        const items: AriSettingsHistoryEntry[] = snapshot.docs.map((d) => {
          const data = d.data() || {};
          return {
            id: d.id,
            timestamp: String(data.timestamp || new Date().toISOString()),
            actorUid: String(data.actorUid || ''),
            actorEmail: typeof data.actorEmail === 'string' ? data.actorEmail : undefined,
            summary: String(data.summary || 'Оновлено налаштування ARI'),
            snapshot: sanitizeAriSettingsClient(data.snapshot),
          };
        });
        onUpdate(items);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, path);
        onError?.(info);
      }
    );
  };

  attach();
  const unsubAuth = auth.onAuthStateChanged(() => {
    attach();
  });

  return () => {
    unsubAuth();
    if (unsubSnap) unsubSnap();
  };
}

export async function saveAriSettingsToFirestore(
  settings: AriSettings,
  summary = 'Оновлено налаштування ARI'
): Promise<{ savedAt: string }> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('Потрібна авторизація адміністратора для запису у Firebase.');
  }

  const clean = sanitizeAriSettingsClient(settings);
  const path = `${AI_SETTINGS_COLLECTION}/${AI_SETTINGS_DOC_ID}`;
  const docRef = doc(db, AI_SETTINGS_COLLECTION, AI_SETTINGS_DOC_ID);

  try {
    await setDoc(docRef, {
      ...clean,
      updatedAt: serverTimestamp(),
      updatedBy: user.uid,
      updatedByEmail: (user.email || '').slice(0, 256),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  const nowIso = new Date().toISOString();
  try {
    await addDoc(collection(db, AI_SETTINGS_COLLECTION, AI_SETTINGS_DOC_ID, 'history'), {
      timestamp: nowIso,
      actorUid: user.uid,
      actorEmail: (user.email || '').slice(0, 256),
      summary: summary.slice(0, 300),
      snapshot: clean,
    });
  } catch (err) {
    console.warn('Could not write aiSettings history snapshot:', err);
  }

  return { savedAt: nowIso };
}

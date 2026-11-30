import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Database,
  FlaskConical,
  History,
  Lock,
  PauseOctagon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { Language } from '../types';
import type {
  AriLang,
  AriSettings,
  AriSettingsHistoryEntry,
  AriTone,
  AriVoiceName,
  Audience,
  PendingKnowledgeEntry,
  PresetId,
  QuestionLogEntry,
  SandboxResult,
} from '../types/ariSettings';
import {
  KbDayStats,
  getAriSettings,
  getPendingModeration,
  getQuestionLog,
  groundedShare,
  reviewModeration,
  rollbackAriSettings,
  runAriSandbox,
  saveAriSettings,
  subscribeToKbStats,
} from '../services/knowledge';
import {
  saveAriSettingsToFirestore,
  subscribeToAriSettings,
  subscribeToAriSettingsHistory,
  testFirestoreConnection,
} from '../services/aiSettingsService';

type SettingsSubTab = 'accuracy' | 'features' | 'knowledge' | 'gaps' | 'limits' | 'voice';

export const DEFAULT_CLIENT_SETTINGS = (): AriSettings => ({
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

const PRESET_VALUES: Record<PresetId, Partial<AriSettings['accuracy']>> = {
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

const detectPreset = (acc: AriSettings['accuracy']): PresetId | null => {
  for (const id of ['strict', 'balanced', 'flexible'] as PresetId[]) {
    const p = PRESET_VALUES[id];
    if (
      Math.abs(acc.minScore - (p.minScore ?? 0)) < 0.005 &&
      Math.abs(acc.strongScore - (p.strongScore ?? 0)) < 0.005 &&
      acc.generalKnowledgePct === p.generalKnowledgePct &&
      Math.abs(acc.freedom - (p.freedom ?? 0)) < 0.01 &&
      acc.answerLength === p.answerLength &&
      acc.numberCheckMode === p.numberCheckMode
    ) {
      return id;
    }
  }
  return null;
};

interface SliderFieldProps {
  label: string;
  hint: string;
  valueDisplay: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (next: number) => void;
  warning?: string;
}

const SliderField: React.FC<SliderFieldProps> = ({
  label,
  hint,
  valueDisplay,
  value,
  min,
  max,
  step,
  onChange,
  warning,
}) => {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">{label}</p>
          <p className="text-xs text-gray-400 mt-0.5 leading-snug">{hint}</p>
        </div>
        <span className="text-sm font-bold text-white tabular-nums shrink-0">{valueDisplay}</span>
      </div>
      <div className="relative flex items-center py-1">
        <div className="w-full h-1.5 rounded-full bg-[#1F232B] overflow-hidden pointer-events-none">
          <div
            className="h-full bg-purple-600 rounded-full"
            style={{ width: `${pct}%` }}
          />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          aria-label={label}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-purple-500 border-2 border-white shadow"
          style={{ left: `${pct}%` }}
        />
      </div>
      {warning && (
        <p className="text-[11px] text-amber-300 flex items-center gap-1.5">
          <AlertTriangle size={12} className="shrink-0" />
          <span>{warning}</span>
        </p>
      )}
    </div>
  );
};

interface CheckboxRowProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
  badge?: string;
}

const CheckboxRow: React.FC<CheckboxRowProps> = ({
  checked,
  onChange,
  label,
  hint,
  disabled,
  badge,
}) => (
  <label
    className={`flex items-start gap-3 py-2 px-2.5 rounded-xl transition-colors ${
      disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-white/[0.03]'
    }`}
  >
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`mt-0.5 w-[18px] h-[18px] min-w-[18px] rounded-[5px] border flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
        checked
          ? 'bg-purple-600 border-purple-500 text-white'
          : 'bg-[#0A0C10] border-[#2C3340] text-transparent'
      }`}
    >
      <Check size={12} strokeWidth={3} />
    </button>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-medium text-gray-200">{label}</span>
        {badge && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 rounded-md">
            {badge}
          </span>
        )}
      </div>
      {hint && <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">{hint}</p>}
    </div>
  </label>
);

export interface AISettingsProps {
  lang: Language;
}

export const AISettings: React.FC<AISettingsProps> = ({ lang }) => {
  const isEn = lang === 'en';
  const fmtDec = (n: number, digits = 2) =>
    isEn ? n.toFixed(digits) : n.toFixed(digits).replace('.', ',');

  const [subTab, setSubTab] = useState<SettingsSubTab>('accuracy');
  const [savedSettings, setSavedSettings] = useState<AriSettings>(DEFAULT_CLIENT_SETTINGS);
  const [draft, setDraft] = useState<AriSettings>(DEFAULT_CLIENT_SETTINGS);
  const [history, setHistory] = useState<AriSettingsHistoryEntry[]>([]);
  const [stats, setStats] = useState<KbDayStats[]>([]);
  const [questionLog, setQuestionLog] = useState<QuestionLogEntry[]>([]);
  const [pendingModeration, setPendingModeration] = useState<PendingKnowledgeEntry[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [firebaseStatus, setFirebaseStatus] = useState<
    'connecting' | 'live' | 'permission_denied' | 'local_only'
  >('connecting');
  const [firebaseWarn, setFirebaseWarn] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [saveSuccessAt, setSaveSuccessAt] = useState<string | null>(null);
  const [remoteConflictSettings, setRemoteConflictSettings] = useState<AriSettings | null>(null);
  const [firestoreHistory, setFirestoreHistory] = useState<AriSettingsHistoryEntry[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [confirmRollbackId, setConfirmRollbackId] = useState<string | null>(null);
  const [newSafetyWord, setNewSafetyWord] = useState('');

  // Пісочниця
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [sandboxQuestion, setSandboxQuestion] = useState(
    'Скільки сохне клей і при якій вологості працювати?'
  );
  const [sandboxRole, setSandboxRole] = useState<'guest' | 'student' | 'specialist' | 'admin'>(
    'student'
  );
  const [sandboxUseDraft, setSandboxUseDraft] = useState(true);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [sandboxResult, setSandboxResult] = useState<SandboxResult | null>(null);

  // Модерація
  const [modBusyId, setModBusyId] = useState<string | null>(null);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedSettings),
    [draft, savedSettings]
  );

  const isDirtyRef = useRef(false);
  const draftRef = useRef(draft);
  useEffect(() => {
    isDirtyRef.current = isDirty;
    draftRef.current = draft;
    if (isDirty) {
      setSaveSuccessAt(null);
    }
  }, [isDirty, draft]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getAriSettings();
      setSavedSettings(data.settings);
      setDraft(data.settings);
      setHistory(data.history || []);
      const [logs, modItems] = await Promise.all([
        getQuestionLog().catch(() => []),
        getPendingModeration().catch(() => []),
      ]);
      setQuestionLog(logs);
      setPendingModeration(modItems);
    } catch (e: any) {
      setError(
        e?.message ||
          (isEn ? 'Failed to load ARI settings.' : 'Не вдалося завантажити налаштування ARI.')
      );
    } finally {
      setLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void testFirestoreConnection();

    const unsubSettings = subscribeToAriSettings(
      (snap) => {
        setFirebaseStatus('live');
        setFirebaseWarn('');
        if (snap.exists) {
          setSavedSettings(snap.settings);
          setLastSyncedAt(snap.updatedAt || new Date().toISOString());
          if (!isDirtyRef.current) {
            setDraft(snap.settings);
            setRemoteConflictSettings(null);
          } else if (JSON.stringify(snap.settings) !== JSON.stringify(draftRef.current)) {
            setRemoteConflictSettings(snap.settings);
          }
        } else {
          setLastSyncedAt((prev) => prev || new Date().toISOString());
        }
      },
      (info) => {
        const lower = (info.error || '').toLowerCase();
        if (lower.includes('permission') || lower.includes('insufficient')) {
          setFirebaseStatus('permission_denied');
          setFirebaseWarn(
            isEn
              ? 'Firestore rules need deployment for aiSettings. Settings still sync via server API.'
              : 'Потрібно оновити правила Firestore для колекції aiSettings. Налаштування наразі синхронізуються через сервер.'
          );
        } else {
          setFirebaseStatus('local_only');
        }
      }
    );

    const unsubHistory = subscribeToAriSettingsHistory(
      (entries) => {
        setFirestoreHistory(entries);
      },
      () => {
        // Ignore history permission errors cleanly; server history remains available
      }
    );

    return () => {
      unsubSettings();
      unsubHistory();
    };
  }, [isEn]);

  useEffect(() => subscribeToKbStats(7, setStats), []);

  const mergedHistory = useMemo(() => {
    if (firestoreHistory.length === 0) return history;
    const byId = new Map<string, AriSettingsHistoryEntry>();
    for (const item of firestoreHistory) byId.set(item.id, item);
    for (const item of history) {
      if (!byId.has(item.id)) byId.set(item.id, item);
    }
    return Array.from(byId.values())
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 25);
  }, [firestoreHistory, history]);

  const share7 = useMemo(() => groundedShare(stats), [stats]);
  const statsTotals = useMemo(
    () =>
      stats.reduce(
        (acc, d) => ({
          full: acc.full + (d.full ?? 0),
          partial: acc.partial + (d.partial ?? 0),
          none: acc.none + (d.none ?? 0),
          safety: acc.safety + (d.safety ?? 0),
        }),
        { full: 0, partial: 0, none: 0, safety: 0 }
      ),
    [stats]
  );

  const activePreset = useMemo(() => detectPreset(draft.accuracy), [draft.accuracy]);

  const estimatedMonthlyUsd = useMemo(() => {
    const weeklyQueries = Math.max(share7.total, 15);
    const monthly = weeklyQueries * 4.3;
    const est = monthly * 0.0025;
    return Math.max(0.5, Math.round(est * 100) / 100).toFixed(2);
  }, [share7.total]);

  const persistSettings = async (
    targetSettings: AriSettings,
    summaryLabel: string,
    successMessage: string
  ) => {
    setSaving(true);
    setError('');
    setNotice('');
    setFirebaseWarn('');

    let firestoreSaved = false;
    let firestorePermissionIssue = false;

    try {
      await saveAriSettingsToFirestore(targetSettings, summaryLabel);
      firestoreSaved = true;
    } catch (e: any) {
      const msg = String(e?.message || '').toLowerCase();
      if (msg.includes('permission') || msg.includes('insufficient')) {
        firestorePermissionIssue = true;
        setFirebaseStatus('permission_denied');
        setFirebaseWarn(
          isEn
            ? 'Firestore blocked direct write (deploy firestore.rules). Saved via server backend.'
            : 'Firestore відхилив прямий запис (потрібен деплой firestore.rules). Дані збережено через сервер.'
        );
      }
    }

    try {
      const out = await saveAriSettings(targetSettings);
      setSavedSettings(out.settings);
      setDraft(out.settings);
      setHistory(out.history || []);
      setRemoteConflictSettings(null);
      setConfirmReset(false);
      const nowIso = new Date().toISOString();
      setSaveSuccessAt(nowIso);
      if (firestoreSaved) {
        setFirebaseStatus('live');
        setLastSyncedAt(nowIso);
      }
      setNotice(
        firestoreSaved
          ? successMessage
          : firestorePermissionIssue
            ? isEn
              ? `${successMessage} (server backup)`
              : `${successMessage} (через резервний сервер)`
            : successMessage
      );
    } catch (e: any) {
      if (firestoreSaved) {
        setSavedSettings(targetSettings);
        setDraft(targetSettings);
        const nowIso = new Date().toISOString();
        setSaveSuccessAt(nowIso);
        setLastSyncedAt(nowIso);
        setNotice(successMessage);
      } else {
        setError(
          e?.message || (isEn ? 'Failed to save settings.' : 'Не вдалося зберегти налаштування.')
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    await persistSettings(
      draft,
      isEn ? 'Updated ARI settings' : 'Оновлено налаштування ARI',
      isEn
        ? 'Settings saved to Firebase (aiSettings) and active across ARI.'
        : 'Налаштування успішно оновлено у Firebase (aiSettings) — зміни вже діють для ARI.'
    );
  };

  const handleResetToBalanced = async () => {
    const def = DEFAULT_CLIENT_SETTINGS();
    setDraft(def);
    setConfirmReset(false);
    await persistSettings(
      def,
      isEn ? 'Reset to balanced preset' : 'Скинуто до рекомендованого пресету',
      isEn
        ? 'Settings reset to recommended defaults in Firebase.'
        : 'Налаштування скинуто до рекомендованого пресету та збережено у Firebase.'
    );
  };

  const handleRollback = async (historyId: string) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const targetEntry = mergedHistory.find((h) => h.id === historyId);
      let nextSettings: AriSettings | null = null;
      let nextHistory: AriSettingsHistoryEntry[] = history;

      try {
        const out = await rollbackAriSettings(historyId);
        nextSettings = out.settings;
        nextHistory = out.history || history;
      } catch (serverErr) {
        if (!targetEntry) throw serverErr;
        nextSettings = targetEntry.snapshot;
      }

      if (nextSettings) {
        await saveAriSettingsToFirestore(
          nextSettings,
          isEn ? 'Rolled back ARI settings' : 'Відкат налаштувань ARI'
        ).catch(() => {});
        setSavedSettings(nextSettings);
        setDraft(nextSettings);
        setHistory(nextHistory);
        setRemoteConflictSettings(null);
        const nowIso = new Date().toISOString();
        setSaveSuccessAt(nowIso);
        setLastSyncedAt(nowIso);
      }

      setConfirmRollbackId(null);
      setNotice(
        isEn
          ? 'Rolled back to selected settings version in Firebase.'
          : 'Виконано відкат до обраної версії налаштувань у Firebase.'
      );
    } catch (e: any) {
      setError(e?.message || (isEn ? 'Rollback failed.' : 'Не вдалося виконати відкат.'));
    } finally {
      setSaving(false);
    }
  };

  const handleRunSandbox = async () => {
    if (!sandboxQuestion.trim()) return;
    setSandboxBusy(true);
    setError('');
    try {
      const res = await runAriSandbox({
        question: sandboxQuestion.trim(),
        role: sandboxRole,
        ...(sandboxUseDraft ? { settingsOverride: draft } : {}),
      });
      setSandboxResult(res);
    } catch (e: any) {
      setError(
        e?.message || (isEn ? 'Failed to run sandbox check.' : 'Не вдалося запустити перевірку в пісочниці.')
      );
    } finally {
      setSandboxBusy(false);
    }
  };

  const handleModerationDecision = async (entryId: string, decision: 'approve' | 'reject') => {
    setModBusyId(entryId);
    setError('');
    try {
      const res = await reviewModeration(entryId, decision);
      setPendingModeration((prev) => prev.filter((item) => item.id !== entryId));
      setNotice(
        decision === 'approve'
          ? isEn
            ? `Entry approved and indexed (${res.chunks} chunks).`
            : `Запис схвалено та проіндексовано (фрагментів: ${res.chunks}).`
          : isEn
            ? 'Entry rejected.'
            : 'Запис відхилено й прибрано з черги.'
      );
    } catch (e: any) {
      setError(
        e?.message || (isEn ? 'Moderation request failed.' : 'Не вдалося обробити модерацію.')
      );
    } finally {
      setModBusyId(null);
    }
  };

  const refreshLog = async () => {
    try {
      const logs = await getQuestionLog();
      setQuestionLog(logs);
    } catch (e: any) {
      setError(e?.message || (isEn ? 'Failed to refresh log.' : 'Не вдалося оновити журнал питань.'));
    }
  };

  const addSafetyWord = () => {
    const word = newSafetyWord.trim().toLowerCase();
    if (word.length < 2 || draft.accuracy.safetyWords.includes(word)) return;
    setDraft((prev) => ({
      ...prev,
      accuracy: { ...prev.accuracy, safetyWords: [...prev.accuracy.safetyWords, word] },
    }));
    setNewSafetyWord('');
  };

  const removeSafetyWord = (word: string) => {
    setDraft((prev) => ({
      ...prev,
      accuracy: {
        ...prev.accuracy,
        safetyWords: prev.accuracy.safetyWords.filter((w) => w !== word),
      },
    }));
  };

  const applyPreset = (id: PresetId) => {
    const preset = PRESET_VALUES[id];
    setDraft((prev) => ({
      ...prev,
      accuracy: { ...prev.accuracy, ...preset },
    }));
  };

  const subTabs: Array<{ id: SettingsSubTab; label: string; badge?: number }> = [
    { id: 'accuracy', label: isEn ? 'Accuracy' : 'Точність' },
    { id: 'features', label: isEn ? 'Capabilities' : 'Можливості' },
    {
      id: 'knowledge',
      label: isEn ? 'Knowledge & Training' : 'Знання й навчання',
      badge: pendingModeration.length || undefined,
    },
    { id: 'gaps', label: isEn ? 'Question Queue' : 'Черга питань' },
    { id: 'limits', label: isEn ? 'Limits' : 'Ліміти' },
    { id: 'voice', label: isEn ? 'Voice & Style' : 'Голос і стиль' },
  ];

  if (loading) {
    return (
      <div className="p-10 rounded-2xl border border-[#1F232B] bg-[#12141C] flex items-center justify-center gap-3 text-xs text-gray-400">
        <RefreshCw size={16} className="animate-spin text-purple-400" />
        <span>{isEn ? 'Loading ARI settings…' : 'Завантаження налаштувань ARI…'}</span>
      </div>
    );
  }

  const belowTarget = share7.total >= 3 && share7.share < draft.accuracy.targetGroundedPct;

  const formatShortTime = (iso: string | null) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString(isEn ? 'en-US' : 'uk-UA', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="space-y-6 text-left">
      {/* Sub-navigation + Persistent Firebase Sync & Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {subTabs.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'bg-[#12141C] border border-[#1F232B] text-gray-300 hover:text-white hover:border-white/15'
                }`}
              >
                <span>{t.label}</span>
                {typeof t.badge === 'number' && t.badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-black tabular-nums leading-none">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Firebase Realtime Sync Indicator */}
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
              firebaseStatus === 'live'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : firebaseStatus === 'permission_denied'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  : 'bg-[#12141C] border-[#1F232B] text-gray-400'
            }`}
          >
            <Database size={13} className="shrink-0" />
            <span>
              {firebaseStatus === 'live'
                ? isEn
                  ? 'Firebase · aiSettings Live'
                  : 'Firebase · aiSettings'
                : firebaseStatus === 'permission_denied'
                  ? isEn
                    ? 'Firestore rules pending'
                    : 'Потрібні правила Firestore'
                  : firebaseStatus === 'connecting'
                    ? isEn
                      ? 'Firebase · connecting…'
                      : 'Firebase · підключення…'
                    : isEn
                      ? 'Server sync'
                      : 'Серверний режим'}
            </span>
            {firebaseStatus === 'live' && lastSyncedAt && (
              <span className="text-emerald-400/80">· {formatShortTime(lastSyncedAt)}</span>
            )}
          </div>

          {/* Success Update Indicator */}
          {saveSuccessAt && !isDirty && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0"
            >
              <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
              <span>
                {isEn
                  ? `Updated · ${formatShortTime(saveSuccessAt)}`
                  : `Оновлено · ${formatShortTime(saveSuccessAt)}`}
              </span>
            </div>
          )}

          {isDirty && (
            <button
              type="button"
              onClick={() => {
                setDraft(savedSettings);
                setRemoteConflictSettings(null);
              }}
              className="px-3 py-2 rounded-xl border border-[#1F232B] bg-[#12141C] text-xs font-semibold text-gray-300 hover:text-white whitespace-nowrap shrink-0"
            >
              {isEn ? 'Discard' : 'Скасувати'}
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !isDirty}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-45 text-white text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0"
          >
            <Save size={13} />
            <span>
              {saving
                ? isEn
                  ? 'Saving…'
                  : 'Збереження…'
                : isEn
                  ? 'Save'
                  : 'Зберегти'}
            </span>
          </button>
        </div>
      </div>

      {/* Remote Realtime Update Conflict Banner */}
      {remoteConflictSettings && (
        <div className="p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-100 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <RefreshCw size={14} className="text-purple-300 shrink-0" />
            <span>
              {isEn
                ? 'New ARI settings arrived from Firebase while you have unsaved edits.'
                : 'У Firebase з’явилися нові налаштування aiSettings, поки у вас є незбережені зміни.'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(remoteConflictSettings);
                setRemoteConflictSettings(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold whitespace-nowrap"
            >
              {isEn ? 'Apply Firebase version' : 'Застосувати з Firebase'}
            </button>
            <button
              type="button"
              onClick={() => setRemoteConflictSettings(null)}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 text-[11px] whitespace-nowrap"
            >
              {isEn ? 'Keep draft' : 'Залишити чернетку'}
            </button>
          </div>
        </div>
      )}

      {/* Firestore Rules / Sync Warning */}
      {firebaseWarn && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle size={15} className="text-amber-400 shrink-0" />
            <span>{firebaseWarn}</span>
          </div>
          <button
            type="button"
            onClick={() => setFirebaseWarn('')}
            aria-label={isEn ? 'Dismiss warning' : 'Закрити'}
            className="text-amber-300 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Emergency AI Paused Banner */}
      {draft.limits.aiPaused && (
        <div className="p-4 rounded-2xl border border-red-500/40 bg-red-500/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-red-200 text-xs font-medium">
            <PauseOctagon size={18} className="text-red-400 shrink-0" />
            <span>
              {isEn
                ? 'Emergency AI pause is active. All AI responses and extraction are paused.'
                : 'Увімкнено аварійну паузу ШІ: відповіді ARI та розпізнавання матеріалів тимчасово зупинено.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              setDraft((prev) => ({
                ...prev,
                limits: { ...prev.limits, aiPaused: false },
              }))
            }
            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
          >
            {isEn ? 'Resume AI' : 'Зняти паузу'}
          </button>
        </div>
      )}

      {/* Alerts */}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle size={15} className="text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label={isEn ? 'Dismiss error' : 'Закрити'}
            className="text-red-300 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label={isEn ? 'Dismiss notice' : 'Закрити'}
            className="text-emerald-300 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* TAB 1: ACCURACY (ТОЧНІСТЬ) */}
      {subTab === 'accuracy' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left column: Accuracy sliders & rules */}
            <div className="lg:col-span-7 rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-6">
              <div className="border-b border-[#1F232B] pb-4">
                <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                  {isEn ? 'Accuracy & Knowledge Grounding' : 'Точність і опора на базу'}
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  {isEn
                    ? 'Left is softer, right is stricter. Recommended defaults are noted next to each control.'
                    : 'Ліворуч м’якше, праворуч суворіше. Поруч значення за замовчуванням.'}
                </p>
              </div>

              <div className="space-y-6">
                <SliderField
                  label={isEn ? 'Search strictness' : 'Суворість пошуку'}
                  hint={
                    isEn
                      ? 'Minimum similarity between source chunk and question · recommended 0.55'
                      : 'Найменша схожість матеріалу з питанням · рекомендовано 0,55'
                  }
                  valueDisplay={fmtDec(draft.accuracy.minScore, 2)}
                  value={draft.accuracy.minScore}
                  min={0.3}
                  max={0.85}
                  step={0.01}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      accuracy: {
                        ...prev.accuracy,
                        minScore: next,
                        strongScore: Math.max(prev.accuracy.strongScore, next),
                      },
                    }))
                  }
                  warning={
                    draft.accuracy.minScore < 0.45
                      ? isEn
                        ? 'Low threshold may pull weakly related chunks.'
                        : 'Занизький поріг може підтягувати слабко пов’язані фрагменти.'
                      : draft.accuracy.minScore > 0.72
                        ? isEn
                          ? 'Strict threshold increases "not enough data" answers.'
                          : 'Занадто суворий поріг збільшить частку відповідей «недостатньо даних».'
                        : undefined
                  }
                />

                <SliderField
                  label={isEn ? 'Confident answer threshold' : 'Поріг «впевнена відповідь»'}
                  hint={
                    isEn
                      ? 'Similarity margin for full answer without clarification · recommended 0.68'
                      : 'Запас схожості без уточнень · рекомендовано 0,68'
                  }
                  valueDisplay={fmtDec(draft.accuracy.strongScore, 2)}
                  value={draft.accuracy.strongScore}
                  min={0.4}
                  max={0.95}
                  step={0.01}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      accuracy: {
                        ...prev.accuracy,
                        strongScore: Math.max(next, prev.accuracy.minScore),
                      },
                    }))
                  }
                />

                <div className="space-y-2.5">
                  <SliderField
                    label={isEn ? 'General knowledge allowance' : 'Частка загальних знань'}
                    hint={
                      isEn
                        ? 'How much ARI can explain beyond the KB (marked as not from KB) · 0% disables it'
                        : 'Скільки відповіді ARI може пояснювати поза базою, з позначкою «не з бази» · при 0% не використовується'
                    }
                    valueDisplay={`${draft.accuracy.generalKnowledgePct}%`}
                    value={draft.accuracy.generalKnowledgePct}
                    min={0}
                    max={30}
                    step={5}
                    onChange={(next) =>
                      setDraft((prev) => ({
                        ...prev,
                        accuracy: { ...prev.accuracy, generalKnowledgePct: next },
                      }))
                    }
                  />
                  <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-[#0A0C10] border border-[#1F232B]">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[10px] font-bold uppercase tracking-wider shrink-0">
                      <Lock size={10} />
                      <span>{isEn ? 'Safety Lock' : 'Замок безпеки'}</span>
                    </span>
                    <p className="text-[11px] text-gray-400 leading-snug">
                      {isEn
                        ? 'For allergies, contraindications, and adverse reactions this share is locked at 0%.'
                        : 'Для алергій, протипоказань і реакцій ця частка завжди 0%. Змінити не можна.'}
                    </p>
                  </div>
                </div>

                <SliderField
                  label={isEn ? 'Target KB-grounded share' : 'Цільова частка відповідей за базою'}
                  hint={
                    isEn
                      ? 'Report benchmark: ARI highlights when actual grounded share drops below target'
                      : 'Орієнтир для звіту: ARI підсвітить просідання, якщо показник впаде нижче цілі'
                  }
                  valueDisplay={`${draft.accuracy.targetGroundedPct}%`}
                  value={draft.accuracy.targetGroundedPct}
                  min={50}
                  max={100}
                  step={5}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      accuracy: { ...prev.accuracy, targetGroundedPct: next },
                    }))
                  }
                />

                <SliderField
                  label={isEn ? 'Caution ↔ freedom' : 'Обережність ↔ свобода'}
                  hint={
                    isEn
                      ? 'How freely ARI paraphrases source fragments · recommended 0.1'
                      : 'Наскільки вільно ARI переформульовує · рекомендовано 0,1'
                  }
                  valueDisplay={fmtDec(draft.accuracy.freedom, 1)}
                  value={draft.accuracy.freedom}
                  min={0}
                  max={0.5}
                  step={0.05}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      accuracy: { ...prev.accuracy, freedom: next },
                    }))
                  }
                  warning={
                    draft.accuracy.freedom >= 0.35
                      ? isEn
                        ? 'High temperature increases paraphrasing drift.'
                        : 'Висока свобода підвищує ризик вільного трактування формулювань.'
                      : undefined
                  }
                />

                <SliderField
                  label={isEn ? 'Chunks per answer' : 'Фрагментів на відповідь'}
                  hint={
                    isEn
                      ? 'How many KB passages ARI reads before composing an answer'
                      : 'Скільки шматків бази ARI читає перед відповіддю'
                  }
                  valueDisplay={String(draft.accuracy.maxChunks)}
                  value={draft.accuracy.maxChunks}
                  min={3}
                  max={10}
                  step={1}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      accuracy: { ...prev.accuracy, maxChunks: Math.round(next) },
                    }))
                  }
                />
              </div>

              <div className="pt-4 border-t border-[#1F232B] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-white">
                    {isEn ? 'Answer length' : 'Довжина відповіді'}
                  </span>
                  <select
                    value={draft.accuracy.answerLength}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        accuracy: {
                          ...prev.accuracy,
                          answerLength: e.target.value as AriSettings['accuracy']['answerLength'],
                        },
                      }))
                    }
                    className="bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2 text-xs font-semibold text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="short">{isEn ? 'Short' : 'Коротко'}</option>
                    <option value="medium">{isEn ? 'Medium' : 'Середньо'}</option>
                    <option value="detailed">{isEn ? 'Detailed' : 'Детально'}</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <CheckboxRow
                      checked={draft.accuracy.verifyNumbers}
                      onChange={(next) =>
                        setDraft((prev) => ({
                          ...prev,
                          accuracy: { ...prev.accuracy, verifyNumbers: next },
                        }))
                      }
                      label={
                        isEn
                          ? 'Verify numbers with units (min, ml, %)'
                          : 'Перевіряти числа з одиницями (хв, мл, %)'
                      }
                    />
                  </div>
                  <select
                    disabled={!draft.accuracy.verifyNumbers}
                    value={draft.accuracy.numberCheckMode}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        accuracy: {
                          ...prev.accuracy,
                          numberCheckMode: e.target.value as 'block' | 'warn',
                        },
                      }))
                    }
                    className="bg-[#0A0C10] border border-[#1F232B] disabled:opacity-40 rounded-xl px-3.5 py-2 text-xs font-semibold text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="block">{isEn ? 'Block' : 'Блокувати'}</option>
                    <option value="warn">{isEn ? 'Warn' : 'Попереджати'}</option>
                  </select>
                </div>
              </div>

              {/* Editable safety words */}
              <div className="pt-4 border-t border-[#1F232B] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-white flex items-center gap-1.5">
                      <ShieldAlert size={14} className="text-emerald-400" />
                      <span>{isEn ? 'Safety keywords (0% general knowledge)' : 'Слова безпеки (завжди 0% загальних знань)'}</span>
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {isEn
                        ? 'Questions containing these words bypass general knowledge completely.'
                        : 'Якщо в питанні є ці слова, ARI відповідає виключно за документами бази.'}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-gray-400 tabular-nums">
                    {draft.accuracy.safetyWords.length}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {draft.accuracy.safetyWords.map((word) => (
                    <span
                      key={word}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0A0C10] border border-[#1F232B] text-xs text-gray-200"
                    >
                      <span>{word}</span>
                      <button
                        type="button"
                        onClick={() => removeSafetyWord(word)}
                        aria-label={`${isEn ? 'Remove' : 'Прибрати'} ${word}`}
                        className="text-gray-500 hover:text-red-400"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={newSafetyWord}
                    onChange={(e) => setNewSafetyWord(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSafetyWord();
                      }
                    }}
                    placeholder={isEn ? 'Add safety term…' : 'Додати слово безпеки…'}
                    className="flex-1 bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                  <button
                    type="button"
                    onClick={addSafetyWord}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A0C10] border border-[#1F232B] hover:border-purple-500/50 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                  >
                    <Plus size={13} />
                    <span>{isEn ? 'Add' : 'Додати'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right column: Grounded KPI, Presets, Save/Reset/History */}
            <div className="lg:col-span-5 space-y-5">
              {/* 7-day metric card */}
              <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-white">
                    {isEn ? 'KB Grounding, 7 Days' : 'Опора на базу, 7 днів'}
                  </h3>
                  <span className="text-[11px] text-gray-400 tabular-nums">
                    {share7.total} {isEn ? 'answers' : 'відп.'}
                  </span>
                </div>

                <div>
                  <div className="flex items-baseline gap-2.5">
                    <span
                      className={`text-4xl font-black tracking-tight tabular-nums ${
                        share7.total === 0
                          ? 'text-gray-300'
                          : belowTarget
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                      }`}
                    >
                      {share7.share}%
                    </span>
                    <span className="text-xs text-gray-400">
                      {isEn
                        ? `grounded answers · target ${draft.accuracy.targetGroundedPct}%`
                        : `відповідей ARI на основі бази знань · ціль ${draft.accuracy.targetGroundedPct}%`}
                    </span>
                  </div>
                </div>

                {/* Progress vs target marker */}
                <div className="relative h-2 rounded-full bg-[#0A0C10] border border-[#1F232B] overflow-visible">
                  <div
                    className={`h-full rounded-full ${
                      belowTarget ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, share7.share)}%` }}
                  />
                  <div
                    aria-hidden="true"
                    title={`${isEn ? 'Target' : 'Ціль'}: ${draft.accuracy.targetGroundedPct}%`}
                    className="absolute top-[-3px] bottom-[-3px] w-0.5 bg-purple-400"
                    style={{ left: `${draft.accuracy.targetGroundedPct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-400 tabular-nums">
                  <span>
                    {isEn ? 'Full' : 'Повні'}: <strong className="text-white">{statsTotals.full}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isEn ? 'Partial' : 'Часткові'}:{' '}
                    <strong className="text-white">{statsTotals.partial}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isEn ? 'No KB data' : 'Без бази'}:{' '}
                    <strong className="text-white">{statsTotals.none}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isEn ? 'Safety' : 'Безпека'}:{' '}
                    <strong className="text-emerald-300">{statsTotals.safety}</strong>
                  </span>
                </div>

                <p className="text-[11px] text-gray-500 leading-snug">
                  {share7.total < 3
                    ? isEn
                      ? 'Warning triggers once there are at least 3 questions per week.'
                      : 'Не виходить у попередження, доки запитань менше ніж 3 за тиждень.'
                    : belowTarget
                      ? isEn
                        ? 'Grounded share is below target — review unanswered questions or relax minScore.'
                        : 'Показник нижчий за ціль — додайте матеріали в базу знань або перевірте поріг.'
                      : isEn
                        ? 'Grounded share meets your target.'
                        : 'Частка відповідей за базою відповідає вашій цілі.'}
                </p>
              </div>

              {/* Presets */}
              <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-widest text-white">
                    {isEn ? 'Presets' : 'Пресети'}
                  </h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {isEn ? 'Strict or softer ready-made profiles.' : 'Суворі або м’якші готові налаштування.'}
                  </p>
                </div>

                <div className="space-y-2">
                  {(
                    [
                      {
                        id: 'strict',
                        label: isEn
                          ? 'Strict · general knowledge 0%'
                          : 'Суворий · загальні знання 0%',
                      },
                      {
                        id: 'balanced',
                        label: isEn
                          ? 'Balanced · general knowledge 20%'
                          : 'Збалансований · загальні знання 20%',
                      },
                      {
                        id: 'flexible',
                        label: isEn
                          ? 'Flexible · general knowledge 30%'
                          : 'Гнучкий · загальні знання 30%',
                      },
                    ] as Array<{ id: PresetId; label: string }>
                  ).map((p) => {
                    const selected = activePreset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id)}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold transition-colors ${
                          selected
                            ? 'bg-purple-600/15 border-purple-500 text-white'
                            : 'bg-[#0A0C10] border-[#1F232B] text-gray-300 hover:text-white hover:border-white/15'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            selected ? 'border-purple-400 bg-purple-600' : 'border-[#2C3340]'
                          }`}
                        >
                          {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                        <span>{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Save / Reset / History */}
              <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving || !isDirty}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-45 text-white text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0"
                  >
                    <Save size={14} />
                    <span>
                      {saving
                        ? isEn
                          ? 'Saving…'
                          : 'Збереження…'
                        : isEn
                          ? 'Save'
                          : 'Зберегти'}
                    </span>
                  </button>

                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#1F232B] bg-[#0A0C10] hover:border-white/20 text-xs font-bold uppercase tracking-wider text-gray-200 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw size={13} />
                      <span>{isEn ? 'Reset to preset' : 'Скинути до пресету'}</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleResetToBalanced}
                        className="px-3.5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
                      >
                        {isEn ? 'Confirm reset' : 'Підтвердити скидання'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="px-3 py-2.5 rounded-xl bg-[#0A0C10] border border-[#1F232B] text-xs font-semibold text-gray-300 whitespace-nowrap shrink-0"
                      >
                        {isEn ? 'Cancel' : 'Скасувати'}
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowHistory((v) => !v)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                      showHistory
                        ? 'bg-purple-600/20 border-purple-500 text-purple-200'
                        : 'border-[#1F232B] bg-[#0A0C10] hover:border-white/20 text-gray-200'
                    }`}
                  >
                    <History size={13} />
                    <span>{isEn ? 'History' : 'Історія змін'}</span>
                  </button>
                </div>

                {saveSuccessAt && !isDirty && (
                  <p className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5 tabular-nums">
                    <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                    <span>
                      {isEn
                        ? `Saved to Firebase (aiSettings) · ${formatShortTime(saveSuccessAt)}`
                        : `Успішно збережено у Firebase (aiSettings) · ${formatShortTime(saveSuccessAt)}`}
                    </span>
                  </p>
                )}

                <p className="text-[11px] text-gray-500 leading-snug">
                  {isEn
                    ? 'Settings sync in real time via Firebase (aiSettings), each edit is logged, and rollback takes one click.'
                    : 'Налаштування синхронізуються в реальному часі через Firebase (aiSettings), кожна зміна записується в журнал, відкат одним кліком.'}
                </p>

                {showHistory && (
                  <div className="pt-3 border-t border-[#1F232B] space-y-2 max-h-64 overflow-y-auto custom-scrollbar">
                    {mergedHistory.length === 0 ? (
                      <p className="text-xs text-gray-500">
                        {isEn ? 'No saved versions yet.' : 'Історія змін поки порожня.'}
                      </p>
                    ) : (
                      mergedHistory.map((h) => (
                        <div
                          key={h.id}
                          className="p-3 rounded-xl bg-[#0A0C10] border border-[#1F232B] flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-200 truncate">{h.summary}</p>
                            <p className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                              {new Date(h.timestamp).toLocaleString(isEn ? 'en-US' : 'uk-UA')}
                              {h.actorEmail ? ` · ${h.actorEmail}` : ''}
                            </p>
                          </div>
                          {confirmRollbackId === h.id ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleRollback(h.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold whitespace-nowrap"
                              >
                                {isEn ? 'Restore' : 'Відкотити'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRollbackId(null)}
                                className="px-2 py-1.5 rounded-lg bg-white/5 text-gray-300 text-[11px]"
                              >
                                {isEn ? 'No' : 'Ні'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRollbackId(h.id)}
                              className="px-2.5 py-1.5 rounded-lg border border-[#1F232B] hover:border-purple-500/50 text-[11px] font-semibold text-purple-300 whitespace-nowrap shrink-0"
                            >
                              {isEn ? 'Rollback' : 'Відкат'}
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sandbox (Пісочниця) */}
          <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] overflow-hidden">
            <button
              type="button"
              onClick={() => setSandboxOpen((v) => !v)}
              className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.02] transition-colors"
            >
              <div className="flex items-center gap-3">
                <FlaskConical size={16} className="text-purple-400 shrink-0" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-white">
                    {isEn ? 'Sandbox Test' : 'Пісочниця для перевірки'}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {isEn
                      ? 'Test how ARI answers with current or unsaved draft thresholds without writing to logs.'
                      : 'Перевірте, як ARI шукає фрагменти та відповідає з новими ползунками без запису в статистику.'}
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-purple-400 whitespace-nowrap shrink-0">
                {sandboxOpen ? (isEn ? 'Hide' : 'Згорнути') : isEn ? 'Open' : 'Відкрити'}
              </span>
            </button>

            {sandboxOpen && (
              <div className="px-6 pb-6 pt-2 border-t border-[#1F232B] space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <input
                    value={sandboxQuestion}
                    onChange={(e) => setSandboxQuestion(e.target.value)}
                    placeholder={isEn ? 'Enter test question…' : 'Введіть тестове питання…'}
                    className="md:col-span-6 bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                  <select
                    value={sandboxRole}
                    onChange={(e) =>
                      setSandboxRole(e.target.value as 'guest' | 'student' | 'specialist' | 'admin')
                    }
                    className="md:col-span-2 bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                  >
                    <option value="guest">{isEn ? 'Guest' : 'Гість'}</option>
                    <option value="student">{isEn ? 'Student' : 'Студент'}</option>
                    <option value="specialist">{isEn ? 'Teacher' : 'Викладач'}</option>
                    <option value="admin">{isEn ? 'Admin' : 'Адмін'}</option>
                  </select>
                  <label className="md:col-span-2 flex items-center gap-2 text-xs text-gray-300 px-2">
                    <input
                      type="checkbox"
                      checked={sandboxUseDraft}
                      onChange={(e) => setSandboxUseDraft(e.target.checked)}
                      className="accent-purple-600"
                    />
                    <span>{isEn ? 'Use draft' : 'Чернетка'}</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleRunSandbox}
                    disabled={sandboxBusy || !sandboxQuestion.trim()}
                    className="md:col-span-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap"
                  >
                    {sandboxBusy ? (isEn ? 'Running…' : 'Тест…') : isEn ? 'Run test' : 'Перевірити'}
                  </button>
                </div>

                {sandboxResult && (
                  <div className="p-4 rounded-xl bg-[#0A0C10] border border-[#1F232B] space-y-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums">
                      <span className="font-bold text-white">
                        {isEn ? 'Coverage' : 'Покриття'}:{' '}
                        <span
                          className={
                            sandboxResult.coverage === 'full'
                              ? 'text-emerald-400'
                              : sandboxResult.coverage === 'partial'
                                ? 'text-amber-400'
                                : 'text-red-400'
                          }
                        >
                          {sandboxResult.coverage}
                        </span>
                      </span>
                      <span className="text-gray-600">·</span>
                      <span className="text-gray-300">
                        topScore: <strong>{fmtDec(sandboxResult.topScore, 2)}</strong>
                      </span>
                      <span className="text-gray-600">·</span>
                      <span className="text-gray-300">
                        {isEn ? 'Safety topic' : 'Тема безпеки'}:{' '}
                        <strong>{sandboxResult.safety ? (isEn ? 'Yes (0%)' : 'Так (0%)') : isEn ? 'No' : 'Ні'}</strong>
                      </span>
                      {sandboxResult.flags.length > 0 && (
                        <>
                          <span className="text-gray-600">·</span>
                          <span className="text-amber-300 font-mono">
                            {sandboxResult.flags.join(', ')}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-gray-200 leading-relaxed whitespace-pre-wrap">
                      {sandboxResult.answer}
                    </p>
                    {sandboxResult.chunks.length > 0 && (
                      <div className="pt-2 border-t border-[#1F232B] space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                          {isEn ? 'Matched chunks' : 'Знайдені фрагменти'} ({sandboxResult.chunks.length})
                        </p>
                        {sandboxResult.chunks.map((c) => (
                          <div key={`${c.entryId}-${c.n}`} className="text-[11px] text-gray-400">
                            <span className="text-purple-300 font-semibold">[{c.n}] {c.title}</span>
                            <span className="mx-1.5 text-gray-600">·</span>
                            <span className="font-mono tabular-nums">{fmtDec(c.score, 2)}</span>
                            <span className="mx-1.5 text-gray-600">·</span>
                            <span>{c.audience}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FEATURES (МОЖЛИВОСТІ) */}
      {subTab === 'features' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-3">
            <div className="border-b border-[#1F232B] pb-3">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                {isEn ? 'ARI Capabilities' : 'Можливості ARI'}
              </h2>
              <p className="text-xs text-gray-400 mt-1">
                {isEn
                  ? 'Enable or disable major tools and assistant channels.'
                  : 'Увімкнення та вимкнення окремих функцій помічника без повторного деплою.'}
              </p>
            </div>
            <CheckboxRow
              checked={draft.features.kbAnswers}
              onChange={(next) =>
                setDraft((prev) => ({ ...prev, features: { ...prev.features, kbAnswers: next } }))
              }
              label={isEn ? 'Knowledge base answers' : 'Відповіді за базою знань'}
            />
            <CheckboxRow
              checked={draft.features.gapEscalation}
              onChange={(next) =>
                setDraft((prev) => ({
                  ...prev,
                  features: { ...prev.features, gapEscalation: next },
                }))
              }
              label={isEn ? 'Escalate gaps to teachers' : 'Передача питань викладачу'}
            />
            <CheckboxRow
              checked={draft.features.rememberCommand}
              onChange={(next) =>
                setDraft((prev) => ({
                  ...prev,
                  features: { ...prev.features, rememberCommand: next },
                }))
              }
              label={isEn ? '«Remember» by voice & text' : '«Запам’ятай» голосом і текстом'}
            />
            <CheckboxRow
              checked={draft.features.voiceTools}
              onChange={(next) =>
                setDraft((prev) => ({ ...prev, features: { ...prev.features, voiceTools: next } }))
              }
              label={isEn ? 'Voice tools (Live ARI)' : 'Голосові інструменти'}
            />
            <CheckboxRow
              checked={draft.features.photoAnalysis}
              onChange={(next) =>
                setDraft((prev) => ({
                  ...prev,
                  features: { ...prev.features, photoAnalysis: next },
                }))
              }
              label={isEn ? 'Photo analysis' : 'Аналіз фото'}
            />
            <CheckboxRow
              checked={draft.features.guestChat}
              onChange={(next) =>
                setDraft((prev) => ({ ...prev, features: { ...prev.features, guestChat: next } }))
              }
              label={isEn ? 'Storefront guest chat' : 'Чат гостя на Вітрині'}
            />
          </div>

          <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-5">
            <div className="border-b border-[#1F232B] pb-3">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                {isEn ? 'Material Import' : 'Імпорт матеріалів'}
              </h2>
              <p className="text-xs text-gray-400 mt-1">
                {isEn
                  ? 'Allowed formats for "Teach ARI from materials".'
                  : 'Дозволені джерела для «Навчити ARI з матеріалів».'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              {(
                [
                  { key: 'url', label: isEn ? 'Web links (URL)' : 'Веб-посилання (URL)' },
                  { key: 'youtube', label: 'YouTube' },
                  { key: 'pdf', label: 'PDF' },
                  { key: 'image', label: isEn ? 'Photos / screenshots' : 'Фото та скріншоти' },
                  { key: 'media', label: isEn ? 'Audio & video' : 'Відео й аудіо' },
                  { key: 'chat', label: isEn ? 'Chat exports' : 'Переписки (WhatsApp/TG)' },
                ] as const
              ).map((item) => (
                <CheckboxRow
                  key={item.key}
                  checked={draft.features.importSources[item.key]}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      features: {
                        ...prev.features,
                        importSources: { ...prev.features.importSources, [item.key]: next },
                      },
                    }))
                  }
                  label={item.label}
                />
              ))}
            </div>

            <div className="pt-3 border-t border-[#1F232B] space-y-4">
              <SliderField
                label={isEn ? 'Max uploaded file size' : 'Максимальний розмір файлу'}
                hint={isEn ? 'Limit for PDF, photo, audio, and video uploads.' : 'Обмеження для PDF, фото, аудіо та відео.'}
                valueDisplay={`${draft.features.maxImportMb} ${isEn ? 'MB' : 'МБ'}`}
                value={draft.features.maxImportMb}
                min={10}
                max={200}
                step={10}
                onChange={(next) =>
                  setDraft((prev) => ({
                    ...prev,
                    features: { ...prev.features, maxImportMb: Math.round(next) },
                  }))
                }
              />

              <CheckboxRow
                checked={draft.features.keepOriginalFiles}
                onChange={(next) =>
                  setDraft((prev) => ({
                    ...prev,
                    features: { ...prev.features, keepOriginalFiles: next },
                  }))
                }
                label={
                  isEn
                    ? 'Keep original uploaded files'
                    : 'Зберігати оригінали імпортованих файлів'
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: KNOWLEDGE & TRAINING (ЗНАННЯ Й НАВЧАННЯ) */}
      {subTab === 'knowledge' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left column: Visibility matrix + Teaching ARI */}
            <div className="lg:col-span-7 space-y-6">
              <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-4">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                    {isEn ? 'Who Sees What in ARI Answers' : 'Хто що бачить у відповідях ARI'}
                  </h2>
                  <p className="text-xs text-gray-400 mt-1">
                    {isEn
                      ? 'Unknown categories are never public by default.'
                      : 'Невідома категорія за замовчуванням не публічна.'}
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#1F232B] text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        <th className="py-2.5 pr-4">{isEn ? 'Knowledge category' : 'Категорія знань'}</th>
                        <th className="py-2.5 px-3 text-center">{isEn ? 'Guest' : 'Гість'}</th>
                        <th className="py-2.5 px-3 text-center">{isEn ? 'Student' : 'Студент'}</th>
                        <th className="py-2.5 pl-3 text-center">{isEn ? 'Staff' : 'Персонал'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1F232B] text-xs">
                      {(
                        [
                          {
                            key: 'publicGroup',
                            label: isEn
                              ? 'Company, services, products, brands, FAQ, prices'
                              : 'Компанія, послуги, продукти, бренди, FAQ, ціни',
                          },
                          {
                            key: 'techniquesGroup',
                            label: isEn ? 'Techniques (course materials)' : 'Техніки (матеріали курсів)',
                          },
                          {
                            key: 'internalGroup',
                            label: isEn
                              ? 'Clients, students, finance, staff'
                              : 'Клієнти, студенти, фінанси, співробітники',
                          },
                          {
                            key: 'unknownCategory',
                            label: isEn ? 'Unknown category' : 'Невідома категорія',
                          },
                        ] as const
                      ).map((row) => {
                        const current = draft.knowledge.visibilityMatrix[row.key];
                        return (
                          <tr key={row.key}>
                            <td className="py-3 pr-4 text-gray-200 font-medium">{row.label}</td>
                            {(['public', 'students', 'staff'] as Audience[]).map((aud) => {
                              const selected = current === aud;
                              return (
                                <td key={aud} className="py-3 px-3 text-center">
                                  <button
                                    type="button"
                                    aria-label={`${row.label}: ${aud}`}
                                    aria-pressed={selected}
                                    onClick={() =>
                                      setDraft((prev) => ({
                                        ...prev,
                                        knowledge: {
                                          ...prev.knowledge,
                                          visibilityMatrix: {
                                            ...prev.knowledge.visibilityMatrix,
                                            [row.key]: aud,
                                          },
                                        },
                                      }))
                                    }
                                    className={`mx-auto w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center transition-colors ${
                                      selected
                                        ? 'bg-purple-600 border-purple-500 text-white'
                                        : 'bg-[#0A0C10] border-[#2C3340] text-transparent hover:border-purple-500/50'
                                    }`}
                                  >
                                    <Check size={12} strokeWidth={3} />
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-2">
                <div className="pb-2">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                    {isEn ? 'Teaching ARI' : 'Навчання ARI'}
                  </h2>
                  <p className="text-xs text-gray-400 mt-1">
                    {isEn
                      ? 'On-screen confirmation before saving remains mandatory.'
                      : 'Підтвердження на екрані перед записом залишається обов’язковим.'}
                  </p>
                </div>

                <CheckboxRow
                  checked={draft.knowledge.moderateTeacherKnowledge}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      knowledge: { ...prev.knowledge, moderateTeacherKnowledge: next },
                    }))
                  }
                  label={
                    isEn
                      ? 'Moderate teacher knowledge (new entries await admin approval)'
                      : 'Модерувати знання викладачів (нові записи чекають схвалення адміна)'
                  }
                />
                <CheckboxRow
                  checked={draft.knowledge.warnOnConflicts}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      knowledge: { ...prev.knowledge, warnOnConflicts: next },
                    }))
                  }
                  label={
                    isEn
                      ? 'Warn if new knowledge conflicts with existing entries'
                      : 'Попереджати, якщо нове знання суперечить збереженому'
                  }
                />
                <CheckboxRow
                  checked={draft.knowledge.whoCanTeach.admin}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      knowledge: {
                        ...prev.knowledge,
                        whoCanTeach: { ...prev.knowledge.whoCanTeach, admin: next },
                      },
                    }))
                  }
                  label={isEn ? 'Admin can teach ARI' : 'Навчати ARI може адмін'}
                />
                <CheckboxRow
                  checked={draft.knowledge.whoCanTeach.specialist}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      knowledge: {
                        ...prev.knowledge,
                        whoCanTeach: { ...prev.knowledge.whoCanTeach, specialist: next },
                      },
                    }))
                  }
                  label={isEn ? 'Teachers can teach ARI' : 'Навчати ARI можуть викладачі'}
                />
              </div>
            </div>

            {/* Right column: Question log (30 days) + Moderation queue */}
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-4">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                    {isEn ? 'Question Log' : 'Журнал питань'}
                  </h2>
                  <p className="text-xs text-gray-400 mt-1">
                    {isEn
                      ? 'For analytics and calibration. Stores redacted student questions.'
                      : 'Для аналітики й калібрування. Містить тексти питань студентів.'}
                  </p>
                </div>

                <CheckboxRow
                  checked={draft.knowledge.questionLog.enabled}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      knowledge: {
                        ...prev.knowledge,
                        questionLog: { ...prev.knowledge.questionLog, enabled: next },
                      },
                    }))
                  }
                  label={isEn ? 'Save question log' : 'Зберігати журнал питань'}
                />

                <SliderField
                  label={isEn ? 'Retention period' : 'Строк зберігання'}
                  hint={
                    isEn
                      ? 'Older entries are removed automatically.'
                      : 'Після строку записи видаляються автоматично.'
                  }
                  valueDisplay={`${draft.knowledge.questionLog.retentionDays} ${isEn ? 'days' : 'днів'}`}
                  value={draft.knowledge.questionLog.retentionDays}
                  min={7}
                  max={90}
                  step={1}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      knowledge: {
                        ...prev.knowledge,
                        questionLog: {
                          ...prev.knowledge.questionLog,
                          retentionDays: Math.round(next),
                        },
                      },
                    }))
                  }
                />

                <div className="pt-3 border-t border-[#1F232B] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                      {isEn ? 'Recent records' : 'Останні записи'} ({questionLog.length})
                    </span>
                    <button
                      type="button"
                      onClick={refreshLog}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-400 hover:text-purple-300"
                    >
                      <RefreshCw size={11} />
                      <span>{isEn ? 'Refresh' : 'Оновити'}</span>
                    </button>
                  </div>

                  {questionLog.length === 0 ? (
                    <p className="text-xs text-gray-500">
                      {isEn ? 'No logged questions yet.' : 'Записів у журналі поки немає.'}
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1">
                      {questionLog.slice(0, 20).map((entry) => (
                        <div
                          key={entry.id}
                          className="p-2.5 rounded-xl bg-[#0A0C10] border border-[#1F232B] text-[11px] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 tabular-nums">
                            <span className="text-gray-400 font-medium">
                              {entry.role} · {entry.coverage} · {fmtDec(entry.topScore, 2)}
                            </span>
                            <span className="text-gray-500 font-mono">
                              {new Date(entry.timestamp).toLocaleDateString(
                                isEn ? 'en-US' : 'uk-UA'
                              )}
                            </span>
                          </div>
                          <p className="text-gray-200 line-clamp-2">{entry.question}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Pending teacher moderation queue */}
              <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                    {isEn ? 'Moderation Queue' : 'Черга модерації'}
                  </h2>
                  <span className="text-xs font-mono text-gray-400 tabular-nums">
                    {pendingModeration.length}
                  </span>
                </div>

                {pendingModeration.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    {isEn
                      ? 'No teacher entries awaiting approval.'
                      : 'Немає записів викладачів, що очікують схвалення.'}
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto custom-scrollbar">
                    {pendingModeration.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-[#0A0C10] border border-[#1F232B] space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">{item.title}</p>
                            <p className="text-[11px] text-gray-400">
                              {item.category} · {item.visibility || 'students'}
                            </p>
                          </div>
                        </div>
                        <p className="text-[11px] text-gray-300 line-clamp-3 leading-relaxed">
                          {item.content}
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={modBusyId === item.id}
                            onClick={() => handleModerationDecision(item.id, 'approve')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-bold whitespace-nowrap"
                          >
                            <Check size={12} />
                            <span>{isEn ? 'Approve' : 'Схвалити'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={modBusyId === item.id}
                            onClick={() => handleModerationDecision(item.id, 'reject')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600/20 border border-red-500/30 hover:bg-red-600/30 disabled:opacity-50 text-red-200 text-[11px] font-bold whitespace-nowrap"
                          >
                            <Trash2 size={12} />
                            <span>{isEn ? 'Reject' : 'Відхилити'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: GAPS QUEUE (ЧЕРГА ПИТАНЬ) */}
      {subTab === 'gaps' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-5">
            <div className="border-b border-[#1F232B] pb-3">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                {isEn ? 'Routing & Reminders' : 'Маршрутизація та нагадування'}
              </h2>
            </div>

            <SliderField
              label={isEn ? 'Remind if unanswered for' : 'Нагадувати, якщо питання без відповіді'}
              hint={isEn ? 'Days before escalating reminder in queue.' : 'Кількість днів до нагадування в черзі викладача.'}
              valueDisplay={`${draft.gaps.reminderDays} ${isEn ? 'days' : 'дн.'}`}
              value={draft.gaps.reminderDays}
              min={1}
              max={30}
              step={1}
              onChange={(next) =>
                setDraft((prev) => ({
                  ...prev,
                  gaps: { ...prev.gaps, reminderDays: Math.round(next) },
                }))
              }
            />

            <div className="space-y-1 pt-2 border-t border-[#1F232B]">
              <CheckboxRow
                checked={draft.gaps.routing.pricesToAdmin}
                onChange={(next) =>
                  setDraft((prev) => ({
                    ...prev,
                    gaps: {
                      ...prev.gaps,
                      routing: { ...prev.gaps.routing, pricesToAdmin: next },
                    },
                  }))
                }
                label={isEn ? 'Route pricing & schedule questions to Admin' : 'Питання про ціни й запис → Адміну'}
              />
              <CheckboxRow
                checked={draft.gaps.routing.techniquesToSpecialist}
                onChange={(next) =>
                  setDraft((prev) => ({
                    ...prev,
                    gaps: {
                      ...prev.gaps,
                      routing: { ...prev.gaps.routing, techniquesToSpecialist: next },
                    },
                  }))
                }
                label={isEn ? 'Route technique questions to Teacher' : 'Питання про техніки → Викладачу'}
              />
              <CheckboxRow
                checked={draft.gaps.routing.safetyPriority}
                onChange={(next) =>
                  setDraft((prev) => ({
                    ...prev,
                    gaps: {
                      ...prev.gaps,
                      routing: { ...prev.gaps.routing, safetyPriority: next },
                    },
                  }))
                }
                label={isEn ? 'High priority for safety questions' : 'Пріоритет для питань безпеки'}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-2">
            <div className="border-b border-[#1F232B] pb-3 mb-2">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                {isEn ? 'Question Notifications' : 'Сповіщення про питання'}
              </h2>
            </div>

            <CheckboxRow
              checked={draft.gaps.notifications.inApp}
              onChange={(next) =>
                setDraft((prev) => ({
                  ...prev,
                  gaps: {
                    ...prev.gaps,
                    notifications: { ...prev.gaps.notifications, inApp: next },
                  },
                }))
              }
              label={isEn ? 'In-app notifications' : 'У застосунку'}
            />
            <CheckboxRow
              checked={false}
              disabled
              onChange={() => {}}
              label="Telegram"
              badge={isEn ? 'Soon' : 'На паузі'}
            />
            <CheckboxRow
              checked={false}
              disabled
              onChange={() => {}}
              label="WhatsApp"
              badge={isEn ? 'Soon' : 'На паузі'}
            />
            <CheckboxRow
              checked={false}
              disabled
              onChange={() => {}}
              label="Email"
              badge={isEn ? 'Soon' : 'На паузі'}
            />
          </div>
        </div>
      )}

      {/* TAB 5: LIMITS (ЛІМІТИ) */}
      {subTab === 'limits' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                {isEn ? 'Emergency AI Pause' : 'Аварійна пауза ШІ'}
              </h2>
              <p className="text-xs text-gray-400">
                {isEn
                  ? 'Immediately stop all AI calls across storefront, students, and material extraction.'
                  : 'Миттєво зупиняє всі запити до моделей ШІ на вітрині, в учнів і при імпорті.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  limits: { ...prev.limits, aiPaused: !prev.limits.aiPaused },
                }))
              }
              className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors ${
                draft.limits.aiPaused
                  ? 'bg-red-600 text-white'
                  : 'bg-[#0A0C10] border border-red-500/40 text-red-300 hover:bg-red-500/10'
              }`}
            >
              {draft.limits.aiPaused
                ? isEn
                  ? 'Paused (Click to resume)'
                  : 'Пауза активна (Зняти)'
                : isEn
                  ? 'Pause AI now'
                  : 'Увімкнути паузу ШІ'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {(
              [
                { role: 'student', title: isEn ? 'Student / day' : 'Студент / день' },
                { role: 'specialist', title: isEn ? 'Teacher / day' : 'Викладач / день' },
                { role: 'admin', title: isEn ? 'Admin / day' : 'Адмін / день' },
              ] as const
            ).map(({ role, title }) => {
              const quota = draft.limits.daily[role];
              return (
                <div
                  key={role}
                  className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-5 space-y-3"
                >
                  <h3 className="text-xs font-bold uppercase tracking-widest text-white">{title}</h3>
                  {Object.entries(quota).map(([field, val]) => (
                    <label
                      key={field}
                      className="flex items-center justify-between gap-3 text-xs text-gray-300"
                    >
                      <span className="font-mono uppercase text-[11px] text-gray-400">{field}</span>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={val}
                        onChange={(e) => {
                          const num = Math.max(1, parseInt(e.target.value || '1', 10));
                          setDraft((prev) => ({
                            ...prev,
                            limits: {
                              ...prev.limits,
                              daily: {
                                ...prev.limits.daily,
                                [role]: {
                                  ...prev.limits.daily[role],
                                  [field]: num,
                                },
                              },
                            },
                          }));
                        }}
                        className="w-24 bg-[#0A0C10] border border-[#1F232B] rounded-lg px-2.5 py-1.5 text-right font-mono tabular-nums text-white focus:outline-none focus:border-purple-500"
                      />
                    </label>
                  ))}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-widest text-white">
                {isEn ? 'Storefront Guest Quotas' : 'Ліміти гостя на Вітрині'}
              </h3>
              {(
                [
                  { key: 'perIpPerHour', label: isEn ? 'Per IP / hour' : 'Запитів з IP за годину' },
                  { key: 'perIpPerDay', label: isEn ? 'Per IP / day' : 'Запитів з IP за день' },
                  { key: 'globalPerDay', label: isEn ? 'Global guest cap / day' : 'Загальний ліміт гостей / день' },
                ] as const
              ).map(({ key, label }) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 text-xs text-gray-300"
                >
                  <span>{label}</span>
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={draft.limits.guest[key]}
                    onChange={(e) => {
                      const num = Math.max(1, parseInt(e.target.value || '1', 10));
                      setDraft((prev) => ({
                        ...prev,
                        limits: {
                          ...prev.limits,
                          guest: { ...prev.limits.guest, [key]: num },
                        },
                      }));
                    }}
                    className="w-28 bg-[#0A0C10] border border-[#1F232B] rounded-lg px-3 py-1.5 text-right font-mono tabular-nums text-white focus:outline-none focus:border-purple-500"
                  />
                </label>
              ))}
            </div>

            <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 flex flex-col justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-white">
                  {isEn ? 'Monthly Cost Estimate' : 'Орієнтовний прогноз витрат'}
                </h3>
                <p className="text-xs text-gray-400 mt-1">
                  {isEn
                    ? 'Estimated from last 7 days of activity.'
                    : 'Розрахунок на основі активності за останні 7 днів.'}
                </p>
              </div>
              <div className="text-3xl font-black text-white tabular-nums">
                ~${estimatedMonthlyUsd}{' '}
                <span className="text-xs font-medium text-gray-400">/ {isEn ? 'mo' : 'міс.'}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: VOICE & STYLE (ГОЛОС І СТИЛЬ) */}
      {subTab === 'voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-widest text-white">
              {isEn ? 'Voice, Language & Tone' : 'Голос, мова та стиль відповідей'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1.5 text-xs">
                <span className="text-gray-400 font-semibold">{isEn ? 'Live voice' : 'Голос Live'}</span>
                <select
                  value={draft.voice.voiceName}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      voice: { ...prev.voice, voiceName: e.target.value as AriVoiceName },
                    }))
                  }
                  className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-purple-500"
                >
                  {(['Kore', 'Aoede', 'Puck', 'Charon', 'Fenrir'] as AriVoiceName[]).map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="text-gray-400 font-semibold">{isEn ? 'Default lang' : 'Основна мова'}</span>
                <select
                  value={draft.voice.defaultLang}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      voice: { ...prev.voice, defaultLang: e.target.value as AriLang },
                    }))
                  }
                  className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="uk">Українська</option>
                  <option value="ru">Русский</option>
                  <option value="en">English</option>
                  <option value="tr">Türkçe</option>
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="text-gray-400 font-semibold">{isEn ? 'Tone' : 'Тон спілкування'}</span>
                <select
                  value={draft.voice.tone}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      voice: { ...prev.voice, tone: e.target.value as AriTone },
                    }))
                  }
                  className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="warm_expert">{isEn ? 'Warm expert' : 'Теплий експерт'}</option>
                  <option value="strict_mentor">{isEn ? 'Strict mentor' : 'Строгий наставник'}</option>
                  <option value="concise_pro">{isEn ? 'Concise pro' : 'Лаконічний профі'}</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="text-gray-400 font-semibold">{isEn ? 'Greeting' : 'Привітання (UA)'}</span>
              <textarea
                rows={2}
                value={draft.voice.greetingUk}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    voice: { ...prev.voice, greetingUk: e.target.value },
                  }))
                }
                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-purple-500"
              />
            </label>

            <label className="block space-y-1.5 text-xs">
              <span className="text-gray-400 font-semibold">
                {isEn ? 'Storefront guest style instructions' : 'Стиль спілкування з гостями Вітрини'}
              </span>
              <textarea
                rows={3}
                value={draft.voice.guestStyle}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    voice: { ...prev.voice, guestStyle: e.target.value },
                  }))
                }
                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-purple-500"
              />
            </label>
          </div>

          <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-6 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-white">
              {isEn ? 'Fallback Messages When KB Lacks Data' : 'Фраза «недостатньо даних» (4 мови)'}
            </h2>
            {(['uk', 'ru', 'en', 'tr'] as AriLang[]).map((code) => (
              <label key={code} className="block space-y-1 text-xs">
                <span className="text-[11px] font-mono uppercase text-gray-400">{code}</span>
                <textarea
                  rows={2}
                  value={draft.voice.noDataMessages[code]}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      voice: {
                        ...prev.voice,
                        noDataMessages: {
                          ...prev.voice.noDataMessages,
                          [code]: e.target.value,
                        },
                      },
                    }))
                  }
                  className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2 text-white focus:outline-none focus:border-purple-500"
                />
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default AISettings;

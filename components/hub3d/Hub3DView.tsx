import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot, ChevronDown, ChevronUp, Compass, Loader2, RotateCcw, Send, Sparkles, ArrowRight, X, PanelRightOpen
} from 'lucide-react';
import { Course, Invoice, Language, Student, TabType, UserRole } from '../../types';
import { HUB_ZONES, HUB_ZONE_ORDER, HubUserRole, HubZoneId, mapAppRoleToHubRole } from '../../types/hub3d.types';
import { useHub3DStore } from '../../store/useHub3DStore';
import { askAriGemini, AriChatTurn } from '../../services/ariGemini';
import { HubCanvas } from './HubCanvas';

interface Props {
  lang: Language;
  role: UserRole;
  canPreviewRoles?: boolean;
  courses: Course[];
  students: Student[];
  invoices: Invoice[];
  onNavigate: (tab: TabType) => void;
  onExit3D?: () => void;
}

const ROLE_LABELS: Record<Language, Record<HubUserRole, string>> = {
  uk: {
    guest: 'Гість (Лід)',
    student: 'Студент',
    instructor: 'Викладач',
    admin: 'Адміністратор',
  },
  en: {
    guest: 'Guest (Lead)',
    student: 'Student',
    instructor: 'Instructor',
    admin: 'Administrator',
  },
};

const BRAND_BADGE_CLASS: Record<'HUB' | 'Magic Lash' | 'InLei' | 'Control', string> = {
  HUB: 'text-purple-300 border-purple-500/30 bg-purple-500/10',
  'Magic Lash': 'text-fuchsia-300 border-fuchsia-500/30 bg-fuchsia-500/10',
  InLei: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
  Control: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
};

const Hub3DView: React.FC<Props> = ({
  lang,
  role,
  canPreviewRoles = false,
  courses,
  students,
  invoices,
  onNavigate,
  onExit3D,
}) => {
  const mappedHubRole = useMemo(() => mapAppRoleToHubRole(role), [role]);
  const hubRole = useHub3DStore((s) => s.role);
  const activeZone = useHub3DStore((s) => s.activeZone);
  const hoveredZone = useHub3DStore((s) => s.hoveredZone);
  const ariMessage = useHub3DStore((s) => s.ariMessage);
  const isDrawerOpen = useHub3DStore((s) => s.isDrawerOpen);
  const isDockCollapsed = useHub3DStore((s) => s.isDockCollapsed);
  const selectedStandInfo = useHub3DStore((s) => s.selectedStandInfo);
  const setRole = useHub3DStore((s) => s.setRole);
  const navigateToZone = useHub3DStore((s) => s.navigateToZone);
  const setDrawerOpen = useHub3DStore((s) => s.setDrawerOpen);
  const toggleDock = useHub3DStore((s) => s.toggleDock);
  const selectStandInfo = useHub3DStore((s) => s.selectStandInfo);
  const setTransitioning = useHub3DStore((s) => s.setTransitioning);
  const setAriMood = useHub3DStore((s) => s.setAriMood);
  const setAriMessage = useHub3DStore((s) => s.setAriMessage);

  const [ariInput, setAriInput] = useState('');
  const [isAskingAri, setIsAskingAri] = useState(false);
  const [ariHistory, setAriHistory] = useState<AriChatTurn[]>([]);

  const prevMappedRoleRef = useRef<HubUserRole | null>(null);

  useEffect(() => {
    if (prevMappedRoleRef.current === mappedHubRole) return;
    prevMappedRoleRef.current = mappedHubRole;
    if (useHub3DStore.getState().role !== mappedHubRole) {
      setRole(mappedHubRole);
    }
  }, [mappedHubRole, setRole]);

  const currentZone = HUB_ZONES[activeZone];
  const hoveredConfig = hoveredZone && hoveredZone !== activeZone ? HUB_ZONES[hoveredZone] : null;

  const visibleZoneIds = useMemo(
    () => HUB_ZONE_ORDER.filter((id) => HUB_ZONES[id].allowedRoles.includes(hubRole)),
    [hubRole]
  );

  const stats = useMemo(() => ({
    courses: courses.length,
    students: students.length,
    openInvoices: invoices.filter(i => i.status !== 'paid').length,
  }), [courses.length, students.length, invoices]);

  const zonePrograms = useMemo(() => {
    const visible = (role === 'admin' || role === 'specialist') ? courses : courses.filter(c => c.isPublished);
    if (activeZone === 'magic_lash_zone') {
      const ml = visible.filter(c => /magic|lash|нарощ/i.test(c.title + ' ' + (c.description || '')));
      return ml.length > 0 ? ml : visible.slice(0, 3);
    }
    if (activeZone === 'inlei_zone') {
      const inlei = visible.filter(c => /inlei|ламін|filler/i.test(c.title + ' ' + (c.description || '')));
      return inlei.length > 0 ? inlei : visible.slice(0, 3);
    }
    return visible.slice(0, 3);
  }, [activeZone, courses, role]);

  const t = useMemo(() => ({
    uk: {
      hideDock: 'Згорнути панель',
      showDock: 'Показати панель',
      resetCam: 'Скинути камеру',
      openShowcase: 'До вітрини',
      openCoach: 'ARI Коуч',
      openHub: 'CRM / HUB',
      standTitle: 'Обраний обʼєкт',
      zoneDetails: 'Деталі зони',
      hoverLabel: 'Локація',
      programsTitle: 'Програми напряму',
      telemetryTitle: 'Операційна панель',
      coursesCount: 'Програм',
      studentsCount: 'Студентів',
      openInvoicesCount: 'Відкритих рахунків',
      ariGuideTitle: 'ARI • Помічник Magic Lash HUB',
      ariPlaceholder: 'Запитай ARI або попроси показати зону (напр. «Покажи InLei»)...',
      exit3D: 'Вийти з 3D-простору',
    },
    en: {
      hideDock: 'Hide Controls',
      showDock: 'Show Controls',
      resetCam: 'Reset Camera',
      openShowcase: 'Showcase',
      openCoach: 'ARI Coach',
      openHub: 'CRM / HUB',
      standTitle: 'Selected Stand',
      zoneDetails: 'Zone Details',
      hoverLabel: 'Location',
      programsTitle: 'Related Programs',
      telemetryTitle: 'Operations Overview',
      coursesCount: 'Programs',
      studentsCount: 'Students',
      openInvoicesCount: 'Open Invoices',
      ariGuideTitle: 'ARI • Magic Lash HUB Guide',
      ariPlaceholder: 'Ask ARI or navigate to a zone (e.g. "Show InLei")...',
      exit3D: 'Exit 3D Space',
    },
  }[lang]), [lang]);

  const handleZoneSelect = (zoneId: HubZoneId) => {
    navigateToZone(zoneId);
  };

  const handleAskAri = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = ariInput.trim();
    if (!prompt || isAskingAri) return;

    setAriInput('');
    setIsAskingAri(true);
    setAriMood('listening');

    const userTurn: AriChatTurn = { id: `u-${Date.now()}`, sender: 'user', text: prompt };
    const result = await askAriGemini({
      prompt,
      role: hubRole,
      activeZone,
      history: ariHistory,
    });

    if (result.targetZone) {
      navigateToZone(result.targetZone);
    }
    setAriMessage(result.replyText);
    setAriMood(result.mood);

    const ariTurn: AriChatTurn = { id: `a-${Date.now()}`, sender: 'ari', text: result.replyText };
    setAriHistory((prev) => [...prev.slice(-10), userTurn, ariTurn]);
    setIsAskingAri(false);
  };

  const getPrimaryAction = () => {
    if (activeZone === 'admin_control' && (role === 'admin' || role === 'specialist')) {
      return { label: t.openHub, tab: 'specialist-dashboard' as TabType };
    }
    if (activeZone === 'instructor_lab' && (role === 'admin' || role === 'specialist')) {
      return { label: t.openHub, tab: 'courses-admin' as TabType };
    }
    if (role === 'guest') {
      return { label: t.openCoach, tab: 'guest-chat' as TabType };
    }
    return { label: t.openShowcase, tab: 'showcase' as TabType };
  };

  const primaryAction = getPrimaryAction();

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#f5f1eb] select-none">
      {/* Фіксований верхній HUD поза WebGL-канвасом */}
      <header className="z-20 w-full bg-white/95 border-b border-stone-200 px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0 text-left">
          <span className="text-[10px] uppercase tracking-[0.18em] text-amber-700 font-bold block">
            Magic Lash HUB • 3D Space
          </span>
          <h2 className="text-sm sm:text-base font-bold text-stone-900 truncate">
            {currentZone.title}
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canPreviewRoles ? (
            <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl border border-stone-200">
              {(Object.keys(ROLE_LABELS[lang]) as HubUserRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition whitespace-nowrap ${
                    hubRole === r
                      ? 'bg-stone-900 text-amber-300 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {ROLE_LABELS[lang][r]}
                </button>
              ))}
            </div>
          ) : (
            <span className="px-3 py-1 rounded-lg bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold">
              {ROLE_LABELS[lang][hubRole]}
            </span>
          )}

          {!isDrawerOpen && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 text-amber-200 hover:bg-stone-800 text-xs font-semibold transition-colors"
            >
              <PanelRightOpen size={13} />
              <span>{t.zoneDetails}</span>
            </button>
          )}

          {onExit3D && (
            <button
              type="button"
              onClick={onExit3D}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-stone-800 hover:bg-stone-100 border border-stone-300 text-xs font-semibold transition-colors"
            >
              <X size={13} />
              <span>{t.exit3D}</span>
            </button>
          )}
        </div>
      </header>

      {/* Основна 3D-сцена */}
      <div className="relative flex-1 min-h-0 w-full">
        <div className="absolute inset-0">
          <HubCanvas hubRole={hubRole} stats={stats} />
        </div>

        {/* Мінімалістичні плашки наведення та обраного стенду */}
        {(hoveredConfig || selectedStandInfo) && (
          <div className="absolute top-4 left-4 z-10 max-w-xs pointer-events-auto space-y-2">
            {hoveredConfig && (
              <div className="rounded-xl border border-stone-200 bg-white/95 px-3.5 py-2 shadow-lg text-left">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">{t.hoverLabel}</p>
                <p className="text-xs font-bold text-stone-900 truncate">{hoveredConfig.title}</p>
              </div>
            )}

            {selectedStandInfo && (
              <div className="rounded-2xl border border-amber-400/30 bg-neutral-900/95 px-4 py-3 shadow-2xl text-left">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">{t.standTitle}</p>
                    <p className="text-xs font-bold text-white">{selectedStandInfo.title}</p>
                    <p className="text-xs text-stone-300 leading-relaxed">{selectedStandInfo.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectStandInfo(null)}
                    aria-label="Close"
                    className="p-1 text-stone-400 hover:text-white rounded-lg"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Бічна панель деталей зони */}
        {isDrawerOpen && (
          <aside className="absolute top-4 right-4 z-10 w-[min(320px,calc(100%-2rem))] max-h-[calc(100%-9.5rem)] overflow-y-auto custom-scrollbar rounded-2xl border border-white/10 bg-neutral-900/95 p-4 shadow-2xl pointer-events-auto text-left space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${BRAND_BADGE_CLASS[currentZone.brandTag]}`}>
                  <Compass size={11} />
                  <span>{currentZone.brandTag}</span>
                </span>
                <h3 className="text-sm font-black text-white leading-snug">{currentZone.title}</h3>
                <p className="text-[11px] text-stone-400">{currentZone.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close drawer"
                className="p-1.5 rounded-xl text-stone-400 hover:text-white hover:bg-white/5 transition-colors"
              >
                <X size={15} />
              </button>
            </div>

            {activeZone === 'admin_control' ? (
              <div className="space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">{t.telemetryTitle}</p>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-white/10 bg-[#0A0C10] p-2.5">
                    <p className="text-[10px] text-stone-400">{t.coursesCount}</p>
                    <p className="text-sm font-black text-white">{stats.courses}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0A0C10] p-2.5">
                    <p className="text-[10px] text-stone-400">{t.studentsCount}</p>
                    <p className="text-sm font-black text-white">{stats.students}</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#0A0C10] p-2.5">
                    <p className="text-[10px] text-stone-400">{t.openInvoicesCount}</p>
                    <p className="text-sm font-black text-emerald-400">{stats.openInvoices}</p>
                  </div>
                </div>
              </div>
            ) : (
              zonePrograms.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">{t.programsTitle}</p>
                  <div className="space-y-1.5">
                    {zonePrograms.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onNavigate('showcase')}
                        className="w-full text-left rounded-xl border border-white/10 bg-[#0A0C10] hover:border-amber-400/40 px-3 py-2 transition-colors flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-bold text-stone-200 truncate">{c.title}</span>
                        <span className="text-[11px] font-mono text-amber-300 shrink-0">${c.price ?? 0}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )
            )}

            <button
              type="button"
              onClick={() => onNavigate(primaryAction.tab)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-black hover:bg-stone-100 text-xs font-black uppercase tracking-wider transition-colors"
            >
              <Sparkles size={13} className="text-amber-600" />
              <span>{primaryAction.label}</span>
              <ArrowRight size={13} />
            </button>
          </aside>
        )}

        {/* Згортувана нижня панель навігації по зонах та комунікації з ARI */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(920px,calc(100%-2rem))] pointer-events-auto flex flex-col items-center">
          <button
            type="button"
            onClick={toggleDock}
            className="mb-1.5 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-t-xl border border-b-0 border-amber-400/30 bg-neutral-900/95 text-[11px] font-bold text-stone-200 hover:text-white transition-colors"
          >
            {isDockCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            <span>{isDockCollapsed ? t.showDock : t.hideDock}</span>
          </button>

          {!isDockCollapsed && (
            <div className="w-full rounded-2xl border border-amber-400/30 bg-neutral-900/95 p-3.5 md:p-4 shadow-2xl space-y-3">
              {/* Навігація по дозволених зонах */}
              <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-0.5">
                {visibleZoneIds.map((zoneId) => {
                  const z = HUB_ZONES[zoneId];
                  const isActive = activeZone === zoneId;
                  return (
                    <button
                      key={zoneId}
                      type="button"
                      onClick={() => handleZoneSelect(zoneId)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 border ${
                        isActive
                          ? 'bg-stone-800 border-amber-400/60 text-amber-300 shadow-lg'
                          : 'bg-[#0A0C10] border-[#1F232B] text-stone-300 hover:text-white hover:border-white/20'
                      }`}
                    >
                      <span>{z.brandTag === 'HUB' && zoneId === 'welcome_hall' ? 'Хол HUB' : z.brandTag === 'HUB' ? 'Лаб викладача' : z.brandTag === 'Control' ? 'Диспетчерська' : z.brandTag}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setTransitioning(true)}
                  title={t.resetCam}
                  className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0A0C10] border border-[#1F232B] text-xs font-bold text-stone-300 hover:text-white hover:border-white/20 whitespace-nowrap shrink-0 transition-colors"
                >
                  <RotateCcw size={13} />
                  <span className="hidden sm:inline">{t.resetCam}</span>
                </button>
              </div>

              {/* Картка комунікації з ARI */}
              <div className="space-y-2.5 pt-2 border-t border-white/10 text-left">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
                      <Bot size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold tracking-wide text-amber-300">{t.ariGuideTitle}</p>
                      <p className="text-xs text-stone-200 leading-relaxed">{ariMessage}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate(primaryAction.tab)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-300 text-stone-950 hover:bg-amber-200 text-xs font-black uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Sparkles size={13} />
                    <span>{primaryAction.label}</span>
                    <ArrowRight size={13} />
                  </button>
                </div>

                <form onSubmit={handleAskAri} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={ariInput}
                    onChange={(e) => setAriInput(e.target.value)}
                    disabled={isAskingAri}
                    placeholder={t.ariPlaceholder}
                    className="flex-1 min-w-0 rounded-xl bg-[#0A0C10] border border-[#1F232B] focus:border-amber-400/50 px-3.5 py-2 text-xs text-stone-100 placeholder-stone-500 outline-none transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!ariInput.trim() || isAskingAri}
                    aria-label="Надіслати запит ARI"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 transition-colors disabled:opacity-35 shrink-0"
                  >
                    {isAskingAri ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Hub3DView;

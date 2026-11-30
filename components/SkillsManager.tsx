import React, { useEffect, useMemo, useState } from 'react';
import { Zap, Plus, X, Save, RotateCcw, ShieldCheck, Eye, PencilLine, Trash2, History, AlertTriangle, Cpu, SlidersHorizontal } from 'lucide-react';
import { AuditLogEntry, Language, Skill, SkillRisk, SkillRole } from '../types';
import {
  ACTION_META, ALL_ACTIONS, DEFAULT_SKILLS, resetOrDeleteSkill, saveSkill,
  subscribeToAuditLog, subscribeToSkills,
} from '../services/skills';
import { isWebMCPSupported, WEBMCP_TOOL_NAMES } from '../services/webmcp';
import AISettings from './AISettings';

interface Props { lang: Language; }

const emptySkill = (): Skill => ({
  id: `custom_${Date.now()}`,
  title: '',
  description: '',
  roles: ['admin'],
  trigger: 'voice',
  reads: [],
  actions: ['NAVIGATE'],
  risk: 'read',
  instructions: '',
  enabled: true,
});

const computeRisk = (actions: string[]): SkillRisk => {
  if (actions.some(a => ACTION_META[a]?.risk === 'destructive')) return 'destructive';
  if (actions.some(a => ACTION_META[a]?.risk === 'write')) return 'write';
  return 'read';
};

const SkillsManager: React.FC<Props> = ({ lang }) => {
  const [topTab, setTopTab] = useState<'skills' | 'settings'>('skills');
  const [skills, setSkills] = useState<Skill[]>(DEFAULT_SKILLS);
  const [log, setLog] = useState<AuditLogEntry[]>([]);
  const [editing, setEditing] = useState<Skill | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => subscribeToSkills(setSkills), []);
  useEffect(() => subscribeToAuditLog(setLog), []);

  const t = useMemo(() => ({
    uk: {
      eyebrow: 'Скіли ARI',
      title: 'Рутини помічника',
      subtitle: 'Скіл — це перевірений сценарій для ARI. Будь-яка зміна даних виконується лише після вашого підтвердження й записується в журнал.',
      newSkill: 'Новий скіл',
      adminSection: 'Для адміністратора',
      specialistSection: 'Для співробітників',
      auditSection: 'Журнал дій ARI',
      emptyLog: 'Поки що записів немає.',
      emptyGroup: 'Немає скілів у цій групі.',
      edit: 'Редагувати',
      actionsLabel: 'Дії:',
      scheduled: 'За розкладом',
      modalTitleBuiltIn: 'Редагувати скіл',
      modalTitleNew: 'Скіл ARI',
      nameLabel: 'Назва',
      descLabel: 'Короткий опис',
      rolesLabel: 'Кому доступний',
      allowedActionsLabel: 'Дозволені дії ARI',
      rolePolicyHint: 'Права ролі діють понад скіл: співробітник не зможе виконати дії адміна, навіть якщо вони вказані тут.',
      instructionsLabel: 'Інструкція для ARI (покроково)',
      reset: 'Скинути',
      delete: 'Видалити',
      confirmReset: 'Підтвердити скидання',
      confirmDelete: 'Підтвердити видалення',
      cancel: 'Скасувати',
      save: 'Зберегти',
      saving: 'Збереження…',
      errTitleInstr: 'Вкажіть назву та інструкцію.',
      errRoles: 'Оберіть хоча б одну роль.',
      risks: {
        read: 'Читання',
        write: 'Зміни (з підтвердженням)',
        destructive: 'Видалення',
      },
      roles: {
        admin: 'Адмін',
        specialist: 'Співробітник',
      },
    },
    en: {
      eyebrow: 'ARI Skills',
      title: 'Assistant Routines',
      subtitle: 'A skill is a verified routine for ARI. Any data modification runs only after your confirmation and is recorded in the audit log.',
      newSkill: 'New Skill',
      adminSection: 'For Administrators',
      specialistSection: 'For Specialists',
      auditSection: 'ARI Action Log',
      emptyLog: 'No log entries yet.',
      emptyGroup: 'No skills in this group.',
      edit: 'Edit',
      actionsLabel: 'Actions:',
      scheduled: 'Scheduled',
      modalTitleBuiltIn: 'Edit Skill',
      modalTitleNew: 'ARI Skill',
      nameLabel: 'Title',
      descLabel: 'Short description',
      rolesLabel: 'Available to',
      allowedActionsLabel: 'Allowed ARI actions',
      rolePolicyHint: 'Role policy overrides skill permissions: specialists cannot execute admin actions even if listed here.',
      instructionsLabel: 'Instructions for ARI (step by step)',
      reset: 'Reset',
      delete: 'Delete',
      confirmReset: 'Confirm reset',
      confirmDelete: 'Confirm delete',
      cancel: 'Cancel',
      save: 'Save',
      saving: 'Saving…',
      errTitleInstr: 'Please provide a title and instructions.',
      errRoles: 'Select at least one role.',
      risks: {
        read: 'Read-only',
        write: 'Write (needs confirmation)',
        destructive: 'Destructive',
      },
      roles: {
        admin: 'Admin',
        specialist: 'Specialist',
      },
    },
  }[lang]), [lang]);

  const RISK_STYLE: Record<SkillRisk, { label: string; cls: string; icon: React.ReactNode }> = {
    read: { label: t.risks.read, cls: 'text-emerald-400', icon: <Eye size={12} /> },
    write: { label: t.risks.write, cls: 'text-amber-400', icon: <PencilLine size={12} /> },
    destructive: { label: t.risks.destructive, cls: 'text-red-400', icon: <Trash2 size={12} /> },
  };

  const grouped = useMemo(() => ({
    admin: skills.filter(s => s.roles.includes('admin') && !s.roles.includes('specialist')),
    specialist: skills.filter(s => s.roles.includes('specialist')),
  }), [skills]);

  const toggle = async (s: Skill) => {
    setError('');
    try {
      await saveSkill({ ...s, enabled: !s.enabled });
    } catch (e: any) {
      setError(`Не вдалося зберегти: ${e?.message || e}`);
    }
  };

  const submit = async () => {
    if (!editing) return;
    if (!editing.title.trim() || !editing.instructions.trim()) {
      setError(t.errTitleInstr);
      return;
    }
    if (editing.roles.length === 0) {
      setError(t.errRoles);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await saveSkill({ ...editing, risk: computeRisk(editing.actions) });
      setEditing(null);
      setConfirmDeleteId(null);
    } catch (e: any) {
      setError(`Не вдалося зберегти: ${e?.message || e}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (s: Skill) => {
    setError('');
    try {
      await resetOrDeleteSkill(s.id);
      setEditing(null);
      setConfirmDeleteId(null);
    } catch (e: any) {
      setError(`Помилка: ${e?.message || e}`);
    }
  };

  const renderCard = (s: Skill) => {
    const r = RISK_STYLE[s.risk];
    const roleNames = s.roles.map(role => t.roles[role]).join(' · ');
    return (
      <div
        key={s.id}
        className={`p-6 rounded-3xl border bg-[#12141C] transition-colors flex flex-col justify-between gap-5 ${s.enabled ? 'border-[#1F232B] hover:border-white/15' : 'border-[#1F232B]/60 opacity-60'}`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white tracking-tight truncate">{s.title}</h3>
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">{s.description}</p>
            </div>
            <button
              type="button"
              onClick={() => toggle(s)}
              aria-label={s.enabled ? 'Вимкнути скіл' : 'Увімкнути скіл'}
              aria-pressed={s.enabled}
              className={`relative shrink-0 w-11 h-6 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${s.enabled ? 'bg-purple-600' : 'bg-[#1F232B]'}`}
            >
              <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all ${s.enabled ? 'left-[22px]' : 'left-0.5'}`} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span className={`inline-flex items-center gap-1.5 font-semibold ${r.cls}`}>
              {r.icon}
              <span>{r.label}</span>
            </span>
            <span className="text-gray-600" aria-hidden="true">·</span>
            <span className="text-gray-400 font-medium">{roleNames}</span>
            {s.trigger === 'scheduled' && (
              <>
                <span className="text-gray-600" aria-hidden="true">·</span>
                <span className="text-blue-400 font-medium">{t.scheduled}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-[#1F232B]">
          <p className="text-[11px] text-gray-500 font-mono truncate">
            {t.actionsLabel} {s.actions.join(', ') || '—'}
          </p>
          <button
            type="button"
            onClick={() => { setError(''); setConfirmDeleteId(null); setEditing({ ...s }); }}
            className="text-xs font-bold text-purple-400 hover:text-purple-300 transition-colors whitespace-nowrap shrink-0 px-2 py-1 rounded-lg hover:bg-purple-500/10"
          >
            {t.edit}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#0A0C10] text-left">
      <div className="max-w-6xl mx-auto p-6 md:p-10 space-y-8 pb-24 animate-in fade-in duration-500">
        <div className="space-y-6 border-b border-[#1F232B] pb-7">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-purple-400">
                <Zap size={14} />
                <span>{lang === 'en' ? 'ARI Skills & Settings' : 'Скіли та налаштування ARI'}</span>
              </div>
              <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight text-balance">
                {topTab === 'settings'
                  ? (lang === 'en' ? 'ARI Settings' : 'Налаштування ARI')
                  : t.title}
              </h1>
              <p className="text-sm text-gray-400 leading-relaxed">
                {topTab === 'settings'
                  ? (lang === 'en'
                      ? 'Configure how ARI searches the knowledge base, answers safely, and manages quotas without redeploying.'
                      : 'Як ARI шукає в базі знань, наскільки суворо дотримується джерел, хто навчає й де зберігається журнал питань.')
                  : t.subtitle}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="px-3.5 py-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 text-amber-300 text-[10px] font-black uppercase tracking-widest whitespace-nowrap">
                {lang === 'en' ? 'Admin only' : 'Лише адмін'}
              </span>
              {topTab === 'skills' && (
                <button
                  type="button"
                  onClick={() => { setError(''); setConfirmDeleteId(null); setEditing(emptySkill()); }}
                  className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold uppercase tracking-wider shadow-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus size={16} />
                  <span>{t.newSkill}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTopTab('skills')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-black uppercase tracking-wider transition-colors ${
                topTab === 'skills'
                  ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/25'
                  : 'bg-[#12141C] border border-[#1F232B] text-gray-400 hover:text-white'
              }`}
            >
              <Zap size={13} />
              <span>{lang === 'en' ? 'Skills' : 'Скіли'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTopTab('settings')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-black uppercase tracking-wider transition-colors ${
                topTab === 'settings'
                  ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/25'
                  : 'bg-[#12141C] border border-[#1F232B] text-gray-400 hover:text-white'
              }`}
            >
              <SlidersHorizontal size={13} />
              <span>{lang === 'en' ? 'ARI Settings' : 'Налаштування ARI'}</span>
            </button>
          </div>
        </div>

        {topTab === 'settings' ? (
          <AISettings lang={lang} />
        ) : (
          <>

        {error && !editing && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-center gap-3">
            <AlertTriangle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="rounded-2xl border border-[#1F232B] bg-[#12141C] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isWebMCPSupported() ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-white/5 text-gray-400 border border-white/10'}`}>
              <Cpu size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white">
                WebMCP (`navigator.modelContext`) — {isWebMCPSupported() ? (lang === 'uk' ? 'активно в браузері' : 'active in browser') : (lang === 'uk' ? 'готово (браузер без API)' : 'ready (awaiting browser support)')}
              </p>
              <p className="text-[11px] text-gray-400 font-mono truncate">
                {WEBMCP_TOOL_NAMES.join(' · ')}
              </p>
            </div>
          </div>
        </div>

        <section className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-widest text-gray-400">{t.adminSection}</h2>
          {grouped.admin.length === 0 ? (
            <p className="text-xs text-gray-500">{t.emptyGroup}</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{grouped.admin.map(renderCard)}</div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-widest text-gray-400">{t.specialistSection}</h2>
          {grouped.specialist.length === 0 ? (
            <p className="text-xs text-gray-500">{t.emptyGroup}</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{grouped.specialist.map(renderCard)}</div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            <History size={14} />
            <span>{t.auditSection}</span>
          </h2>
          <div className="rounded-3xl border border-[#1F232B] bg-[#12141C] overflow-hidden">
            {log.length === 0 ? (
              <p className="p-6 text-xs text-gray-500">{t.emptyLog}</p>
            ) : (
              <div className="divide-y divide-[#1F232B] max-h-80 overflow-y-auto custom-scrollbar">
                {log.map(e => (
                  <div key={e.id} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{ACTION_META[e.action]?.label || e.action}</span>
                        {e.skillId && (
                          <>
                            <span className="text-gray-600" aria-hidden="true">·</span>
                            <span className="text-purple-400 font-mono text-[11px]">{e.skillId}</span>
                          </>
                        )}
                      </div>
                      <p className="text-gray-500 truncate font-mono text-[11px]">{e.payload}</p>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5 tabular-nums">
                      <span className={`block font-bold uppercase text-[10px] tracking-wider ${
                        e.status === 'confirmed' ? 'text-emerald-400' :
                        e.status === 'rejected' ? 'text-gray-400' :
                        e.status === 'blocked' ? 'text-red-400' : 'text-blue-300'
                      }`}>
                        {e.status}
                      </span>
                      <p className="text-gray-500 text-[11px] font-mono">
                        {new Date(e.createdAt).toLocaleString(lang === 'uk' ? 'uk-UA' : 'en-US')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
          </>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto custom-scrollbar rounded-3xl border border-[#1F232B] bg-[#0E1016] p-6 md:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1F232B] pb-4">
              <h2 className="text-lg font-black text-white tracking-tight">
                {editing.builtIn ? t.modalTitleBuiltIn : t.modalTitleNew}
              </h2>
              <button
                type="button"
                onClick={() => { setEditing(null); setConfirmDeleteId(null); }}
                aria-label="Закрити"
                className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.nameLabel}</span>
              <input
                value={editing.title}
                onChange={e => setEditing({ ...editing, title: e.target.value })}
                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.descLabel}</span>
              <input
                value={editing.description}
                onChange={e => setEditing({ ...editing, description: e.target.value })}
                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
              />
            </label>

            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.rolesLabel}</span>
              <div className="flex gap-2">
                {(['admin', 'specialist'] as SkillRole[]).map(role => {
                  const on = editing.roles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setEditing({
                        ...editing,
                        roles: on ? editing.roles.filter(r => r !== role) : [...editing.roles, role],
                      })}
                      className={`px-4 py-2 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        on ? 'bg-purple-600 border-purple-500 text-white' : 'bg-[#0A0C10] border-[#1F232B] text-gray-400 hover:text-white'
                      }`}
                    >
                      {t.roles[role]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.allowedActionsLabel}</span>
              <div className="flex flex-wrap gap-2">
                {ALL_ACTIONS.filter(a => a !== 'RECORD_PAYMENT' && a !== 'SAVE_INVOICE').map(a => {
                  const on = editing.actions.includes(a);
                  const risk = ACTION_META[a].risk;
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setEditing({
                        ...editing,
                        actions: on ? editing.actions.filter(x => x !== a) : [...editing.actions, a],
                      })}
                      title={ACTION_META[a].label}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        on
                          ? (risk === 'destructive'
                              ? 'bg-red-500/20 border-red-500/40 text-red-200'
                              : 'bg-purple-600/30 border-purple-500/50 text-purple-100')
                          : 'bg-[#0A0C10] border-[#1F232B] text-gray-500 hover:text-gray-300'
                      }`}
                    >
                      {a}
                    </button>
                  );
                })}
              </div>
              <p className="pt-1 flex items-center gap-1.5 text-xs text-gray-500">
                <ShieldCheck size={14} className="shrink-0 text-purple-400" />
                <span>{t.rolePolicyHint}</span>
              </p>
            </div>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{t.instructionsLabel}</span>
              <textarea
                value={editing.instructions}
                onChange={e => setEditing({ ...editing, instructions: e.target.value })}
                rows={8}
                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-4 py-3 text-xs leading-relaxed text-white focus:outline-none focus:border-purple-500 font-mono custom-scrollbar"
              />
            </label>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs">{error}</div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#1F232B]">
              {(editing.builtIn || skills.some(s => s.id === editing.id && !s.builtIn)) ? (
                confirmDeleteId === editing.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => remove(editing)}
                      className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      {editing.builtIn ? t.confirmReset : t.confirmDelete}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      {t.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(editing.id)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#1F232B] text-gray-300 hover:text-white hover:bg-white/5 text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    {editing.builtIn ? <><RotateCcw size={14} /> {t.reset}</> : <><Trash2 size={14} /> {t.delete}</>}
                  </button>
                )
              ) : <span />}

              <button
                type="button"
                onClick={submit}
                disabled={saving}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-bold shadow-lg whitespace-nowrap shrink-0"
              >
                <Save size={14} />
                <span>{saving ? t.saving : t.save}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SkillsManager;

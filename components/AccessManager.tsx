import { useEffect, useMemo, useState } from 'react';
import { KeyRound, ShieldCheck, AlertTriangle, Check } from 'lucide-react';
import { Language } from '../types';
import {
  AppUserRecord,
  UserRoleValue,
  auth,
  isBootstrapAdmin,
  setUserRole,
  subscribeToUsers,
} from '../services/firebase';

interface Props {
  lang: Language;
}

const AccessManager = ({ lang }: Props) => {
  const [users, setUsers] = useState<AppUserRecord[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [pendingChange, setPendingChange] = useState<{ user: AppUserRecord; nextRole: UserRoleValue } | null>(null);
  const me = auth.currentUser?.uid;

  useEffect(() => subscribeToUsers(setUsers), []);

  const t = useMemo(() => ({
    uk: {
      eyebrow: 'Безпека та права',
      title: 'Доступ до системи',
      subtitle: 'Роль визначає, що бачить користувач і які дії може виконувати ARI. Кожен новий акаунт завжди починає з ролі «Студент».',
      empty: 'Зареєстрованих користувачів поки немає.',
      selfDemoteTitle: 'Зняття прав адміністратора із себе',
      selfDemoteDesc: 'Ви знімаєте роль адміністратора з поточного акаунта. Якщо це не стартовий адмін, повернути доступ зможе лише інший адмін.',
      promoteAdminTitle: 'Надання повних прав адміністратора',
      promoteAdminDesc: (email: string) => `Надати ${email} повний доступ адміністратора (фінанси, видалення програм, керування ролями)?`,
      confirm: 'Підтвердити',
      cancel: 'Скасувати',
      bootstrapHint: 'Ваш акаунт — стартовий адмін із підтвердженою поштою: права перевіряються на сервері й не залежать від цієї таблиці.',
      updateFailed: 'Не вдалося змінити роль:',
      roles: {
        student: 'Студент',
        specialist: 'Співробітник',
        admin: 'Адмін',
        guest: 'Гість',
      },
    },
    en: {
      eyebrow: 'Security & RBAC',
      title: 'System Access',
      subtitle: 'Roles control what users see and which actions ARI may execute. Every new account starts strictly as a Student.',
      empty: 'No registered users yet.',
      selfDemoteTitle: 'Remove your own admin access',
      selfDemoteDesc: 'You are about to demote your own account. Unless this is a bootstrap admin email, only another admin can restore your access.',
      promoteAdminTitle: 'Grant full administrator access',
      promoteAdminDesc: (email: string) => `Grant ${email} full administrator rights (finance, deletions, user roles)?`,
      confirm: 'Confirm',
      cancel: 'Cancel',
      bootstrapHint: 'Your account is a verified bootstrap admin: server rules enforce your rights independently of this table.',
      updateFailed: 'Failed to update role:',
      roles: {
        student: 'Student',
        specialist: 'Specialist',
        admin: 'Admin',
        guest: 'Guest',
      },
    },
  }[lang]), [lang]);

  const roleOptions: { value: UserRoleValue; label: string }[] = [
    { value: 'student', label: t.roles.student },
    { value: 'specialist', label: t.roles.specialist },
    { value: 'admin', label: t.roles.admin },
  ];

  const executeRoleChange = async (u: AppUserRecord, role: UserRoleValue) => {
    setBusy(u.uid);
    setError('');
    setPendingChange(null);
    try {
      await setUserRole(u.uid, role);
    } catch (e: any) {
      setError(`${t.updateFailed} ${e?.message || e}`);
    } finally {
      setBusy(null);
    }
  };

  const requestChange = (u: AppUserRecord, nextRole: UserRoleValue) => {
    if (u.role === nextRole) return;
    if ((u.uid === me && nextRole !== 'admin') || nextRole === 'admin') {
      setPendingChange({ user: u, nextRole });
      return;
    }
    void executeRoleChange(u, nextRole);
  };

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#0A0C10] text-left">
      <div className="max-w-5xl mx-auto p-6 md:p-10 space-y-8 pb-24 animate-in fade-in duration-500">
        <div className="border-b border-[#1F232B] pb-8 space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-purple-400">
            <KeyRound size={14} />
            <span>{t.eyebrow}</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight text-balance">{t.title}</h1>
          <p className="text-sm text-gray-400 leading-relaxed max-w-2xl">{t.subtitle}</p>
        </div>

        {error && (
          <div role="alert" className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-center gap-3">
            <AlertTriangle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {pendingChange && (
          <div
            role="alertdialog"
            aria-modal="false"
            className="p-5 rounded-3xl bg-amber-500/10 border border-amber-500/30 space-y-4 animate-in fade-in"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">
                  {pendingChange.user.uid === me && pendingChange.nextRole !== 'admin'
                    ? t.selfDemoteTitle
                    : t.promoteAdminTitle}
                </p>
                <p className="text-xs text-gray-300 leading-relaxed">
                  {pendingChange.user.uid === me && pendingChange.nextRole !== 'admin'
                    ? t.selfDemoteDesc
                    : t.promoteAdminDesc(pendingChange.user.email)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 pl-7">
              <button
                type="button"
                onClick={() => executeRoleChange(pendingChange.user, pendingChange.nextRole)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                <Check size={14} />
                <span>{t.confirm}</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingChange(null)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        )}

        <div className="rounded-3xl border border-[#1F232B] bg-[#12141C] overflow-hidden">
          {users.length === 0 ? (
            <p className="p-8 text-sm text-gray-500">{t.empty}</p>
          ) : (
            <div className="divide-y divide-[#1F232B] max-h-[28rem] overflow-y-auto custom-scrollbar">
              {users.map(u => {
                const initials = (u.displayName || u.email || '?').trim().charAt(0).toUpperCase();
                return (
                  <div key={u.uid} className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-2xl bg-[#0A0C10] border border-[#1F232B] flex items-center justify-center text-xs font-black text-purple-300 shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {u.displayName || '—'}
                          {u.uid === me && (
                            <span className="ml-2 text-[10px] font-mono uppercase tracking-wider text-purple-400">
                              ({lang === 'uk' ? 'Ви' : 'You'})
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-gray-400 truncate font-mono">{u.email}</p>
                      </div>
                    </div>

                    <select
                      aria-label={`${lang === 'uk' ? 'Роль для' : 'Role for'} ${u.email}`}
                      value={u.role}
                      disabled={busy === u.uid}
                      onChange={e => requestChange(u, e.target.value as UserRoleValue)}
                      className="bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-purple-500 disabled:opacity-50 shrink-0"
                    >
                      {roleOptions.map(r => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {auth.currentUser && isBootstrapAdmin(auth.currentUser) && (
          <p className="flex items-center gap-2 text-xs text-gray-400">
            <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
            <span>{t.bootstrapHint}</span>
          </p>
        )}
      </div>
    </div>
  );
};

export default AccessManager;

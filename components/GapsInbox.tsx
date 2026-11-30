import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, Loader2, RefreshCw, X } from 'lucide-react';
import { Language, UserRole } from '../types';
import {
  KbDayStats,
  KbGap,
  Visibility,
  answerGap,
  dismissGap,
  groundedShare,
  reindexKnowledge,
  subscribeToGaps,
  subscribeToKbStats,
} from '../services/knowledge';

const CATS_UK = [
  ['faq', 'FAQ'],
  ['techniques', 'Техніки'],
  ['services', 'Послуги'],
  ['products', 'Продукти'],
  ['brands', 'Бренди'],
  ['prices', 'Ціни'],
  ['company', 'Компанія'],
] as const;

const CATS_EN = [
  ['faq', 'FAQ'],
  ['techniques', 'Techniques'],
  ['services', 'Services'],
  ['products', 'Products'],
  ['brands', 'Brands'],
  ['prices', 'Prices'],
  ['company', 'Company'],
] as const;

const GapsInbox: React.FC<{
  role: UserRole;
  lang?: Language;
  embedded?: boolean;
  onAnswered?: () => void;
}> = ({ role, lang = 'uk', embedded = false, onAnswered }) => {
  const [tab, setTab] = useState<'open' | 'answered'>('open');
  const [gaps, setGaps] = useState<KbGap[]>([]);
  const [stats, setStats] = useState<KbDayStats[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [confirmDismissId, setConfirmDismissId] = useState<string | null>(null);
  const [confirmReindex, setConfirmReindex] = useState(false);
  const [answer, setAnswer] = useState('');
  const [category, setCategory] = useState('faq');
  const [visibility, setVisibility] = useState<Visibility | ''>('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => subscribeToGaps(tab, setGaps), [tab]);
  useEffect(() => subscribeToKbStats(7, setStats), []);

  const { total, share } = groundedShare(stats);
  const safety = stats.reduce((s, d) => s + (d.safety ?? 0), 0);
  const cats = lang === 'en' ? CATS_EN : CATS_UK;

  const submit = async (g: KbGap) => {
    setBusy(g.id);
    setError('');
    setMsg('');
    try {
      await answerGap({
        gapId: g.id,
        answer,
        category,
        ...(visibility ? { visibility } : {}),
      });
      setActiveId(null);
      setAnswer('');
      setMsg(
        lang === 'en'
          ? 'Answer saved to ARI knowledge base. The student will see it in their chat.'
          : 'Відповідь збережено як знання ARI. Студент побачить її у своєму діалозі.'
      );
      onAnswered?.();
    } catch (e: any) {
      setError(e?.message || (lang === 'en' ? 'Failed to save answer.' : 'Не вдалося зберегти відповідь.'));
    } finally {
      setBusy(null);
    }
  };

  const dismiss = async (g: KbGap) => {
    setBusy(g.id);
    setError('');
    try {
      await dismissGap(g.id);
      setConfirmDismissId(null);
    } catch (e: any) {
      setError(e?.message || (lang === 'en' ? 'Error dismissing question' : 'Помилка'));
    } finally {
      setBusy(null);
    }
  };

  const reindex = async () => {
    setBusy('reindex');
    setError('');
    setMsg('');
    setConfirmReindex(false);
    try {
      const r = await reindexKnowledge();
      setMsg(
        lang === 'en'
          ? `Reindexed: ${r.entries} entries, ${r.chunks} chunks${r.failed.length ? `, failed: ${r.failed.length}` : ''}.`
          : `Готово: записів ${r.entries}, фрагментів ${r.chunks}${r.failed.length ? `, не вдалося: ${r.failed.length}` : ''}.`
      );
    } catch (e: any) {
      setError(e?.message || (lang === 'en' ? 'Reindex failed.' : 'Не вдалося переіндексувати.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={embedded ? 'w-full' : 'flex-1 min-h-0 overflow-y-auto bg-[#0A0C10]'}>
      <div className={embedded ? 'max-w-6xl mx-auto space-y-6' : 'max-w-5xl mx-auto p-6 md:p-10 space-y-8'}>
        {!embedded && (
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-purple-300 text-[10px] font-black uppercase tracking-[0.2em] mb-3">
                <HelpCircle size={13} />
                <span>{lang === 'en' ? 'ARI Questions' : 'Питання ARI'}</span>
              </div>
              <h1 className="text-3xl md:text-4xl font-black text-white uppercase tracking-tight">
                {lang === 'en' ? 'Knowledge Gaps' : 'Прогалини в знаннях'}
              </h1>
              <p className="text-sm text-gray-400 mt-3 max-w-xl">
                {lang === 'en'
                  ? 'Questions ARI could not answer from the knowledge base appear here. Your answer becomes ARI knowledge and is sent to the student.'
                  : 'Сюди потрапляють питання, на які ARI не знайшла відповіді в базі. Ваша відповідь стає знанням ARI й автоматично надсилається студенту.'}
              </p>
            </div>
            {role === 'admin' && (
              <div className="flex items-center gap-2">
                {confirmReindex ? (
                  <div className="flex items-center gap-2 bg-[#12141C] border border-amber-500/30 rounded-xl px-3 py-2">
                    <span className="text-xs text-amber-200">
                      {lang === 'en' ? 'Reindex entire KB?' : 'Переіндексувати всю базу?'}
                    </span>
                    <button
                      type="button"
                      onClick={reindex}
                      disabled={busy === 'reindex'}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-[10px] font-black uppercase tracking-wider"
                    >
                      {lang === 'en' ? 'Yes' : 'Так'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReindex(false)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 text-gray-200 text-[10px] font-black uppercase tracking-wider"
                    >
                      {lang === 'en' ? 'No' : 'Ні'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReindex(true)}
                    disabled={busy === 'reindex'}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#1F232B] bg-[#12141C] text-gray-300 hover:text-white hover:border-white/20 text-[10px] font-black uppercase tracking-widest disabled:opacity-50 transition-colors"
                  >
                    {busy === 'reindex' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                    <span>{lang === 'en' ? 'Reindex' : 'Переіндексувати'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            [
              lang === 'en' ? 'Last 7 days' : 'За 7 днів',
              String(total),
              lang === 'en' ? 'ARI responses' : 'відповідей ARI',
            ],
            [
              lang === 'en' ? 'KB Grounded' : 'Опора на базу',
              total ? `${share}%` : '—',
              lang === 'en' ? 'full & partial' : 'повні й часткові',
            ],
            [
              lang === 'en' ? 'Safety topics' : 'Про безпеку',
              String(safety),
              lang === 'en' ? 'allergies & contraindications' : 'питань (алергії, протипоказання)',
            ],
          ].map(([a, b, c]) => (
            <div key={a} className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-5">
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-500">{a}</p>
              <p className="text-3xl font-black text-white mt-1 tabular-nums">{b}</p>
              <p className="text-[11px] text-gray-500 mt-1">{c}</p>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          {(['open', 'answered'] as const).map((tKey) => (
            <button
              key={tKey}
              type="button"
              onClick={() => setTab(tKey)}
              className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-colors ${
                tab === tKey
                  ? 'bg-purple-600 border-purple-500 text-white'
                  : 'bg-[#12141C] border-[#1F232B] text-gray-400 hover:text-white'
              }`}
            >
              {tKey === 'open'
                ? lang === 'en'
                  ? 'Unanswered'
                  : 'Без відповіді'
                : lang === 'en'
                  ? 'Answered'
                  : 'З відповіддю'}
            </button>
          ))}
        </div>

        {msg && (
          <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3">
            {msg}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
            {error}
          </p>
        )}

        <div className="space-y-3 pb-10">
          {gaps.length === 0 && (
            <p className="text-sm text-gray-500 py-8 text-center">
              {tab === 'open'
                ? lang === 'en'
                  ? 'All questions have answers.'
                  : 'Усі питання мають відповіді. ARI не залишилась без даних.'
                : lang === 'en'
                  ? 'No answered questions yet.'
                  : 'Поки що немає.'}
            </p>
          )}
          {gaps.map((g) => (
            <div key={g.id} className="rounded-2xl border border-[#1F232B] bg-[#12141C] p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white break-words">{g.question}</p>
                  <p className="text-[11px] text-gray-500 mt-1 tabular-nums">
                    {g.kind === 'suggestion' ? (lang === 'en' ? 'Suggestion · ' : 'Пропозиція · ') : ''}
                    {lang === 'en' ? 'Asked' : 'ставили'}: {g.asks}
                    {g.context ? ` · ${g.context}` : ''} · {new Date(g.updatedAt).toLocaleString()}
                  </p>
                  {tab === 'answered' && g.answer && (
                    <p className="text-xs text-emerald-300/90 mt-3 whitespace-pre-wrap flex gap-2">
                      <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                      <span>{g.answer}</span>
                    </p>
                  )}
                </div>
                {tab === 'open' && (
                  <div className="flex items-center gap-2 shrink-0">
                    {confirmDismissId === g.id ? (
                      <div className="flex items-center gap-1.5 bg-[#0A0C10] border border-red-500/30 rounded-xl px-2.5 py-1.5">
                        <span className="text-[10px] text-red-300 font-bold">
                          {lang === 'en' ? 'Dismiss?' : 'Прибрати?'}
                        </span>
                        <button
                          type="button"
                          onClick={() => dismiss(g)}
                          disabled={busy === g.id}
                          className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-black uppercase"
                        >
                          {lang === 'en' ? 'Yes' : 'Так'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDismissId(null)}
                          className="px-2 py-1 rounded-lg bg-white/10 text-gray-300 text-[10px] font-black uppercase"
                        >
                          {lang === 'en' ? 'No' : 'Ні'}
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveId(activeId === g.id ? null : g.id);
                            setAnswer('');
                          }}
                          className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-black uppercase tracking-widest transition-colors"
                        >
                          {lang === 'en' ? 'Answer' : 'Відповісти'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDismissId(g.id)}
                          aria-label={lang === 'en' ? 'Dismiss question' : 'Прибрати питання'}
                          disabled={busy === g.id}
                          className="p-2 rounded-xl text-gray-500 hover:text-white hover:bg-white/5 transition-colors"
                        >
                          <X size={14} />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
              {activeId === g.id && (
                <div className="mt-4 space-y-3 pt-4 border-t border-[#1F232B]">
                  <textarea
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    rows={5}
                    placeholder={
                      lang === 'en'
                        ? 'Your answer with exact numbers, timing, and exceptions. ARI will quote this directly.'
                        : 'Ваша відповідь: з числами, умовами й винятками. Саме так ARI відповідатиме надалі.'
                    }
                    className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                  />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3 py-2.5 text-xs text-white"
                    >
                      {cats.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                    <select
                      value={visibility}
                      onChange={(e) => setVisibility(e.target.value as Visibility | '')}
                      className="bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3 py-2.5 text-xs text-white"
                    >
                      <option value="">
                        {lang === 'en' ? 'Visibility by category' : 'Видимість за категорією'}
                      </option>
                      <option value="public">
                        {lang === 'en' ? 'Public (including guests)' : 'Усі, включно з гостями'}
                      </option>
                      <option value="students">
                        {lang === 'en' ? 'Students & staff' : 'Студенти й персонал'}
                      </option>
                      <option value="staff">{lang === 'en' ? 'Staff only' : 'Лише персонал'}</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => submit(g)}
                    disabled={busy === g.id || answer.trim().length < 3}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest transition-colors"
                  >
                    {busy === g.id
                      ? lang === 'en'
                        ? 'Saving…'
                        : 'Зберігаю…'
                      : lang === 'en'
                        ? 'Save answer'
                        : 'Зберегти відповідь'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default GapsInbox;

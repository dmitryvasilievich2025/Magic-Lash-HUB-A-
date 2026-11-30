import React, { useState } from 'react';
import { ChevronDown, FileUp, Link2, Loader2, MessageSquareText, Sparkles, Type } from 'lucide-react';
import { Language } from '../../types';
import {
  ExtractResult,
  Visibility,
  extractMaterial,
  extractUploadedFile,
  rememberFact,
} from '../../services/knowledge';
import { generateFilePath, uploadFile } from '../../services/storageService';

type Mode = 'link' | 'text' | 'chat' | 'file';

const CATEGORIES: { v: string; uk: string; en: string }[] = [
  { v: 'techniques', uk: 'Техніки', en: 'Techniques' },
  { v: 'faq', uk: 'FAQ', en: 'FAQ' },
  { v: 'services', uk: 'Послуги', en: 'Services' },
  { v: 'products', uk: 'Продукти', en: 'Products' },
  { v: 'brands', uk: 'Бренди', en: 'Brands' },
  { v: 'prices', uk: 'Ціни', en: 'Prices' },
  { v: 'company', uk: 'Компанія', en: 'Company' },
  { v: 'clients', uk: 'Клієнти (внутрішнє)', en: 'Clients (internal)' },
  { v: 'finance', uk: 'Фінанси (внутрішнє)', en: 'Finance (internal)' },
  { v: 'employees', uk: 'Співробітники (внутрішнє)', en: 'Employees (internal)' },
];

const VIS: { v: Visibility | ''; uk: string; en: string }[] = [
  { v: '', uk: 'За категорією (рекомендовано)', en: 'By category (recommended)' },
  { v: 'public', uk: 'Бачать усі, включно з гостями', en: 'Everyone, including guests' },
  { v: 'students', uk: 'Лише студенти й персонал', en: 'Students & staff only' },
  { v: 'staff', uk: 'Лише персонал', en: 'Staff only' },
];

const MAX_FILE = 200 * 1024 * 1024;

const MaterialImporter: React.FC<{
  lang?: Language;
  onSaved?: () => void;
  embedded?: boolean;
}> = ({ lang = 'uk', onSaved, embedded = false }) => {
  const [open, setOpen] = useState(embedded);
  const [mode, setMode] = useState<Mode>('link');
  const [input, setInput] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [res, setRes] = useState<ExtractResult | null>(null);
  const [fileUrl, setFileUrl] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [category, setCategory] = useState('techniques');
  const [visibility, setVisibility] = useState<Visibility | ''>('');

  const reset = () => {
    setRes(null);
    setText('');
    setTitle('');
    setInput('');
    setFile(null);
    setFileUrl('');
    setError('');
  };

  const run = async () => {
    setError('');
    setDone('');
    try {
      let r: ExtractResult;
      if (mode === 'file') {
        if (!file) {
          setError(lang === 'en' ? 'Select a file.' : 'Оберіть файл.');
          return;
        }
        if (file.size > MAX_FILE) {
          setError(lang === 'en' ? 'File exceeds 200 MB.' : 'Файл більший за 200 МБ.');
          return;
        }
        setBusy(
          lang === 'en'
            ? 'ARI is analyzing the file (videos may take a few minutes)…'
            : 'ARI розпізнає вміст файлу (відео можуть оброблятись кілька хвилин)…'
        );
        // Необов'язково зберігаємо оригінал у Storage, але розпізнавання йде напряму на сервер
        const kind =
          file.type === 'application/pdf'
            ? 'pdf'
            : file.type.startsWith('video/')
              ? 'video'
              : file.type.startsWith('audio/')
                ? 'audio'
                : 'image';
        const uploadPromise = uploadFile(file, generateFilePath(kind, file.name))
          .then((url) => setFileUrl(url))
          .catch(() => undefined);

        const [extracted] = await Promise.all([extractUploadedFile(file), uploadPromise]);
        r = extracted;
      } else if (mode === 'link') {
        const isYt = /youtu\.?be/i.test(input);
        setBusy(
          isYt
            ? lang === 'en'
              ? 'ARI is watching the video…'
              : 'ARI дивиться відео…'
            : lang === 'en'
              ? 'ARI is reading the page…'
              : 'ARI читає сторінку…'
        );
        r = await extractMaterial({ kind: isYt ? 'youtube' : 'url', url: input.trim() });
      } else {
        setBusy(lang === 'en' ? 'ARI is processing the text…' : 'ARI обробляє текст…');
        r = await extractMaterial({ kind: mode, text: input });
      }
      setRes(r);
      setText(r.text);
      setTitle(r.title || '');
      if (r.category) setCategory(r.category);
    } catch (e: any) {
      setError(
        e?.message || (lang === 'en' ? 'Failed to extract material.' : 'Не вдалося розпізнати матеріал.')
      );
    } finally {
      setBusy('');
    }
  };

  const save = async () => {
    if (!res) return;
    setBusy(lang === 'en' ? 'Saving to knowledge base…' : 'Зберігаю в базу знань…');
    setError('');
    try {
      const isYt = /youtu\.?be/i.test(res.sourceUrl || '');
      const type =
        mode === 'file'
          ? file?.type === 'application/pdf'
            ? 'pdf'
            : file?.type.startsWith('video/')
              ? 'video'
              : file?.type.startsWith('audio/')
                ? 'audio'
                : 'text'
          : isYt
            ? 'youtube'
            : 'text';
      const r = await rememberFact({
        content: text,
        title: title || undefined,
        category,
        ...(visibility ? { visibility } : {}),
        type,
        sourceUrl: res.sourceUrl || fileUrl || undefined,
        tags: res.tags,
        origin: 'import',
      });
      const conflictNote = r.conflictTitle
        ? lang === 'en'
          ? ` Possible overlap with: «${r.conflictTitle}».`
          : ` Знайдено схожий запис у базі: «${r.conflictTitle}».`
        : '';
      if (r.status === 'pending') {
        setDone(
          (lang === 'en'
            ? 'Sent for admin moderation. ARI will use this material immediately after approval.'
            : 'Надіслано на модерацію адміністратору. ARI почне відповідати за цим матеріалом одразу після схвалення.') +
            conflictNote
        );
      } else {
        setDone(
          (lang === 'en'
            ? `Saved to knowledge base (${r.chunks} searchable chunks). ARI can answer using it now.`
            : `Збережено в базу знань (фрагментів для пошуку: ${r.chunks}). ARI вже може відповідати за цим матеріалом.`) +
            conflictNote
        );
      }
      reset();
      onSaved?.();
    } catch (e: any) {
      setError(e?.message || (lang === 'en' ? 'Failed to save.' : 'Не вдалося зберегти.'));
    } finally {
      setBusy('');
    }
  };

  const tabBtn = (m: Mode, icon: React.ReactNode, label: string) => (
    <button
      type="button"
      onClick={() => {
        setMode(m);
        reset();
        setDone('');
      }}
      className={`flex items-center gap-2 px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-colors ${
        mode === m
          ? 'bg-purple-600 border-purple-500 text-white'
          : 'bg-[#0A0C10] border-[#1F232B] text-gray-400 hover:text-white'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <div
      className={
        embedded
          ? 'rounded-2xl border border-[#1F232B] bg-[#12141C]'
          : 'mx-8 mt-6 rounded-2xl border border-[#1F232B] bg-[#12141C]'
      }
    >
      {embedded ? (
        <div className="px-6 py-4 border-b border-[#1F232B] flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-purple-300">
          <Sparkles size={14} />
          <span>
            {lang === 'en'
              ? 'Teach ARI from materials: links, YouTube, PDF, photos, video, chats'
              : 'Навчити ARI з матеріалів: посилання, YouTube, PDF, фото, відео, переписки'}
          </span>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="w-full flex items-center justify-between px-6 py-4 text-left"
          aria-expanded={open}
        >
          <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-purple-300">
            <Sparkles size={14} />
            <span>
              {lang === 'en'
                ? 'Teach ARI from materials: links, YouTube, PDF, photos, video, chats'
                : 'Навчити ARI з матеріалів: посилання, YouTube, PDF, фото, відео, переписки'}
            </span>
          </span>
          <ChevronDown
            size={16}
            className={`text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      )}
      {(embedded || open) && (
        <div className={`px-6 pb-6 space-y-4 ${embedded ? 'pt-5' : 'border-t border-[#1F232B] pt-4'}`}>
          <div className="flex flex-wrap gap-2">
            {tabBtn('link', <Link2 size={12} />, lang === 'en' ? 'Link / YouTube' : 'Посилання / YouTube')}
            {tabBtn('text', <Type size={12} />, lang === 'en' ? 'Text' : 'Текст')}
            {tabBtn('chat', <MessageSquareText size={12} />, lang === 'en' ? 'Chat Export' : 'Переписка')}
            {tabBtn('file', <FileUp size={12} />, lang === 'en' ? 'File' : 'Файл')}
          </div>

          {!res && (
            <>
              {mode === 'file' ? (
                <input
                  type="file"
                  accept="application/pdf,image/*,audio/*,video/*"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-gray-300 file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-purple-600 file:text-white file:font-black cursor-pointer"
                />
              ) : mode === 'link' ? (
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'https://… or public YouTube URL'
                      : 'https://… або посилання на YouTube (лише публічні відео)'
                  }
                  className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                />
              ) : (
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  rows={6}
                  placeholder={
                    mode === 'chat'
                      ? lang === 'en'
                        ? 'Paste WhatsApp or Telegram chat export (JSON). Personal data (phones, emails, @handles) will be redacted automatically.'
                        : 'Вставте експорт переписки WhatsApp або Telegram (JSON). Особисті дані (телефони, пошти, @ніки) буде видалено, у базу потрапить лише корисне знання.'
                      : lang === 'en'
                        ? 'Paste text…'
                        : 'Вставте текст…'
                  }
                  className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              )}
              <button
                type="button"
                onClick={run}
                disabled={!!busy || (mode === 'file' ? !file : !input.trim())}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest transition-colors"
              >
                {lang === 'en' ? 'Extract' : 'Розпізнати'}
              </button>
            </>
          )}

          {res && (
            <div className="space-y-3">
              {res.note && (
                <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                  {res.note}
                </p>
              )}
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={lang === 'en' ? 'Entry title' : 'Назва запису'}
                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
              />
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={10}
                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed text-white focus:outline-none focus:border-purple-500"
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block text-[9px] font-black uppercase tracking-widest text-gray-400">
                  {lang === 'en' ? 'Category' : 'Категорія'}
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3 py-2 text-xs text-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.v} value={c.v}>
                        {lang === 'en' ? c.en : c.uk}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-[9px] font-black uppercase tracking-widest text-gray-400">
                  {lang === 'en' ? 'Who can see ARI answer' : 'Хто побачить відповідь ARI'}
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as Visibility | '')}
                    className="mt-1 w-full bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3 py-2 text-xs text-white"
                  >
                    {VIS.map((v) => (
                      <option key={v.v} value={v.v}>
                        {lang === 'en' ? v.en : v.uk}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="text-[11px] text-gray-500">
                {lang === 'en'
                  ? 'Review carefully: automatic extraction can misread numbers or terms. Saved text becomes ARI knowledge.'
                  : 'Перевірте текст: автоматичне розпізнавання може помилятися в числах і термінах. Збережене стає знанням ARI.'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={save}
                  disabled={!!busy || text.trim().length < 5}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-widest transition-colors"
                >
                  {lang === 'en' ? 'Save to ARI KB' : 'Зберегти в базу ARI'}
                </button>
                <button
                  type="button"
                  onClick={reset}
                  className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-gray-200 text-[10px] font-black uppercase tracking-widest transition-colors"
                >
                  {lang === 'en' ? 'Cancel' : 'Скасувати'}
                </button>
              </div>
            </div>
          )}

          {busy && (
            <p className="flex items-center gap-2 text-xs text-gray-300">
              <Loader2 size={14} className="animate-spin" />
              <span>{busy}</span>
            </p>
          )}
          {error && (
            <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
          {done && (
            <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">
              {done}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default MaterialImporter;

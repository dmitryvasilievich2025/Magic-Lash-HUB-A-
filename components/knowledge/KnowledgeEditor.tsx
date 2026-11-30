import React, { useState } from 'react';
import { X, Save, Upload, FileText, Music, Video, Youtube, Loader2, Sparkles } from 'lucide-react';
import { KnowledgeEntry, KnowledgeCategory, KnowledgeType, KnowledgeVisibility } from '../../types/rag';
import { Language } from '../../types';
import { uploadFile, generateFilePath } from '../../services/storageService';
import { extractMaterial, extractUploadedFile } from '../../services/knowledge';
import { suggestTags } from '../../services/gemini';

interface Props {
  lang: Language;
  entry: KnowledgeEntry | null;
  onSave: (entry: Omit<KnowledgeEntry, 'id'>) => Promise<void> | void;
  onCancel: () => void;
}

const categories: KnowledgeCategory[] = [
  'company',
  'services',
  'products',
  'techniques',
  'brands',
  'faq',
  'prices',
  'clients',
  'students',
  'finance',
  'employees',
];

const categoryLabels: Record<KnowledgeCategory, { uk: string; en: string }> = {
  company: { uk: 'Компанія', en: 'Company' },
  services: { uk: 'Послуги', en: 'Services' },
  products: { uk: 'Продукти', en: 'Products' },
  techniques: { uk: 'Техніки', en: 'Techniques' },
  brands: { uk: 'Бренди', en: 'Brands' },
  faq: { uk: 'FAQ', en: 'FAQ' },
  prices: { uk: 'Ціни', en: 'Prices' },
  clients: { uk: 'Клієнти', en: 'Clients' },
  students: { uk: 'Студенти', en: 'Students' },
  finance: { uk: 'Фінанси', en: 'Finance' },
  employees: { uk: 'Співробітники', en: 'Employees' },
};

const KnowledgeEditor: React.FC<Props> = ({ lang, entry, onSave, onCancel }) => {
  const [title, setTitle] = useState(entry?.title || '');
  const [category, setCategory] = useState<KnowledgeCategory>(entry?.category || 'company');
  const [visibility, setVisibility] = useState<KnowledgeVisibility | ''>(entry?.visibility || '');
  const [contentType, setContentType] = useState<KnowledgeType>(entry?.type || 'text');
  const [content, setContent] = useState(entry?.content || '');
  const [tagsInput, setTagsInput] = useState(entry?.metadata?.tags?.join(', ') || '');
  const [youtubeUrl, setYoutubeUrl] = useState(entry?.metadata?.sourceUrl || '');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingStatus, setProcessingStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuggestingTags, setIsSuggestingTags] = useState(false);
  const [fileUrl, setFileUrl] = useState(
    entry?.rawData?.pdfUrl || entry?.rawData?.audioUrl || entry?.rawData?.videoUrl || ''
  );

  const t = {
    title: lang === 'uk' ? (entry ? 'Редагувати Запис' : 'Новий Запис') : entry ? 'Edit Entry' : 'New Entry',
    titleLabel: lang === 'uk' ? 'Назва' : 'Title',
    categoryLabel: lang === 'uk' ? 'Категорія' : 'Category',
    visibilityLabel: lang === 'uk' ? 'Видимість для ARI' : 'ARI Visibility',
    typeLabel: lang === 'uk' ? 'Тип контенту' : 'Content Type',
    contentLabel: lang === 'uk' ? 'Контент' : 'Content',
    tagsLabel: lang === 'uk' ? 'Теги (через кому)' : 'Tags (comma separated)',
    youtubeLabel: 'YouTube URL',
    fileLabel: lang === 'uk' ? 'Файл' : 'File',
    save: lang === 'uk' ? 'Зберегти' : 'Save',
    cancel: lang === 'uk' ? 'Скасувати' : 'Cancel',
    titlePlaceholder: lang === 'uk' ? 'Введіть назву...' : 'Enter title...',
    contentPlaceholder: lang === 'uk' ? 'Введіть контент...' : 'Enter content...',
    tagsPlaceholder: lang === 'uk' ? 'нарощування, послуги, ціни' : 'lashes, services, prices',
    youtubePlaceholder: 'https://youtube.com/watch?v=...',
    selectFile: lang === 'uk' ? 'Вибрати файл' : 'Select file',
    dropFile: lang === 'uk' ? 'або перетягніть файл сюди' : 'or drag and drop file here',
    aiSuggest: lang === 'uk' ? 'AI Підказка' : 'AI Suggest',
    extractBtn: lang === 'uk' ? 'Розпізнати зараз' : 'Extract now',
    generatingEmbeddings: lang === 'uk' ? 'Збереження та індексація...' : 'Saving and indexing...',
    types: {
      text: lang === 'uk' ? 'Текст' : 'Text',
      pdf: 'PDF',
      audio: lang === 'uk' ? 'Аудіо' : 'Audio',
      video: lang === 'uk' ? 'Відео' : 'Video',
      youtube: 'YouTube',
      database_link: lang === 'uk' ? 'База Даних' : 'Database Link',
    },
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setTitle((prev) => prev || file.name.replace(/\.[^/.]+$/, ''));
      setErrorMsg('');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setSelectedFile(file);
      setTitle((prev) => prev || file.name.replace(/\.[^/.]+$/, ''));
      setErrorMsg('');
    }
  };

  const handleExtractFile = async () => {
    if (!selectedFile) return;
    setIsProcessing(true);
    setErrorMsg('');
    setProcessingStatus(lang === 'uk' ? 'Розпізнавання файлу на сервері...' : 'Extracting file on server...');
    try {
      const path = generateFilePath(contentType, selectedFile.name);
      const uploadPromise = uploadFile(selectedFile, path, setUploadProgress)
        .then((url) => {
          setFileUrl(url);
          return url;
        })
        .catch(() => '');

      const [extracted] = await Promise.all([extractUploadedFile(selectedFile), uploadPromise]);
      setContent(extracted.text);
      if (extracted.title && !title.trim()) setTitle(extracted.title);
      if (extracted.tags?.length && !tagsInput.trim()) setTagsInput(extracted.tags.join(', '));
      setProcessingStatus(lang === 'uk' ? 'Готово!' : 'Done!');
    } catch (error: any) {
      setErrorMsg(error?.message || (lang === 'uk' ? 'Помилка обробки файлу' : 'File processing error'));
    } finally {
      setIsProcessing(false);
      setUploadProgress(0);
    }
  };

  const handleYouTubeProcess = async () => {
    if (!youtubeUrl.trim()) return;
    setIsProcessing(true);
    setErrorMsg('');
    setProcessingStatus(lang === 'uk' ? 'Отримання транскрипції YouTube...' : 'Fetching YouTube transcript...');
    try {
      const extracted = await extractMaterial({ kind: 'youtube', url: youtubeUrl.trim() });
      setContent(extracted.text);
      if (extracted.title && !title.trim()) setTitle(extracted.title);
      if (extracted.tags?.length && !tagsInput.trim()) setTagsInput(extracted.tags.join(', '));
      setProcessingStatus(lang === 'uk' ? 'Готово!' : 'Done!');
    } catch (error: any) {
      setErrorMsg(error?.message || (lang === 'uk' ? 'Не вдалося обробити YouTube' : 'YouTube extraction error'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSuggestTags = async () => {
    if (!content.trim()) return;
    setIsSuggestingTags(true);
    try {
      const suggested = await suggestTags(content);
      if (suggested.length > 0) {
        const existingTags = tagsInput
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean);
        setTagsInput(Array.from(new Set([...existingTags, ...suggested])).join(', '));
      }
    } catch (error: any) {
      setErrorMsg(error?.message || (lang === 'uk' ? 'Не вдалося згенерувати теги' : 'Tag suggestion error'));
    } finally {
      setIsSuggestingTags(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    let currentFileUrl = fileUrl;
    let currentContent = content.trim();

    setIsProcessing(true);
    try {
      if (selectedFile && !currentContent && contentType !== 'text') {
        setProcessingStatus(lang === 'uk' ? 'Завантаження та розпізнавання файлу...' : 'Uploading & extracting file...');
        const path = generateFilePath(contentType, selectedFile.name);
        const [extracted, uploadedUrl] = await Promise.all([
          extractUploadedFile(selectedFile),
          uploadFile(selectedFile, path, setUploadProgress).catch(() => ''),
        ]);
        currentContent = extracted.text.trim();
        if (uploadedUrl) {
          currentFileUrl = uploadedUrl;
          setFileUrl(uploadedUrl);
        }
        setContent(currentContent);
      }

      if (contentType === 'youtube' && youtubeUrl.trim() && !currentContent) {
        setProcessingStatus(lang === 'uk' ? 'Отримання транскрипції YouTube...' : 'Fetching YouTube transcript...');
        const extracted = await extractMaterial({ kind: 'youtube', url: youtubeUrl.trim() });
        currentContent = extracted.text.trim();
        setContent(currentContent);
      }

      if (!title.trim() || !currentContent) {
        setErrorMsg(
          lang === 'uk' ? "Заповніть обов'язкові поля: Назва та Контент." : 'Please fill in Title and Content.'
        );
        return;
      }

      setProcessingStatus(t.generatingEmbeddings);

      const tags = tagsInput
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0);

      const newEntry: Omit<KnowledgeEntry, 'id'> = {
        type: contentType,
        category,
        ...(visibility ? { visibility } : {}),
        title: title.trim(),
        content: currentContent,
        metadata: {
          tags,
          uploadDate: entry?.metadata?.uploadDate || new Date().toISOString(),
          lastUpdated: new Date().toISOString(),
          fileName: selectedFile?.name || entry?.metadata?.fileName,
          sourceUrl: contentType === 'youtube' ? youtubeUrl.trim() : entry?.metadata?.sourceUrl,
        },
        ...(currentFileUrl
          ? {
              rawData: {
                ...(contentType === 'pdf' ? { pdfUrl: currentFileUrl } : {}),
                ...(contentType === 'audio' ? { audioUrl: currentFileUrl } : {}),
                ...(contentType === 'video' ? { videoUrl: currentFileUrl } : {}),
              },
            }
          : {}),
      };

      await onSave(newEntry);
    } catch (error: any) {
      setErrorMsg(error?.message || (lang === 'uk' ? 'Помилка збереження' : 'Save error'));
    } finally {
      setIsProcessing(false);
      setUploadProgress(0);
    }
  };

  const renderTypeIcon = (type: KnowledgeType) => {
    const iconClass = 'w-5 h-5';
    switch (type) {
      case 'audio':
        return <Music className={iconClass} />;
      case 'video':
        return <Video className={iconClass} />;
      case 'youtube':
        return <Youtube className={iconClass} />;
      default:
        return <FileText className={iconClass} />;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-[#12141C] border border-[#1F232B] rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-8 py-6 border-b border-[#1F232B]">
          <h2 className="text-2xl font-black text-white uppercase tracking-tight">{t.title}</h2>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 text-gray-600 hover:text-white hover:bg-white/5 rounded-xl transition-all"
            title={t.cancel}
            aria-label={t.cancel}
          >
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto flex-1 custom-scrollbar">
          {errorMsg && (
            <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
              {errorMsg}
            </p>
          )}

          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
              {t.titleLabel} *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.titlePlaceholder}
              className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-sm font-bold text-white outline-none focus:border-purple-500/50 transition-all"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                {t.categoryLabel} *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as KnowledgeCategory)}
                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-sm font-bold text-white outline-none focus:border-purple-500/50 transition-all"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {categoryLabels[cat][lang]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                {t.visibilityLabel}
              </label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as KnowledgeVisibility | '')}
                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-sm font-bold text-white outline-none focus:border-purple-500/50 transition-all"
              >
                <option value="">
                  {lang === 'uk' ? 'За категорією (автоматично)' : 'By category (automatic)'}
                </option>
                <option value="public">
                  {lang === 'uk' ? 'Усі, включно з гостями' : 'Public (including guests)'}
                </option>
                <option value="students">
                  {lang === 'uk' ? 'Лише студенти й персонал' : 'Students & staff only'}
                </option>
                <option value="staff">{lang === 'uk' ? 'Лише персонал' : 'Staff only'}</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
              {t.typeLabel} *
            </label>
            <div className="grid grid-cols-5 gap-3">
              {(['text', 'pdf', 'audio', 'video', 'youtube'] as KnowledgeType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setContentType(type)}
                  className={`p-4 rounded-xl border-2 transition-all flex flex-col items-center gap-2 ${
                    contentType === type
                      ? 'bg-purple-500/20 border-purple-500 text-purple-400'
                      : 'bg-[#0A0C10] border-[#1F232B] text-gray-500 hover:border-white/10'
                  }`}
                >
                  {renderTypeIcon(type)}
                  <span className="text-[9px] font-black uppercase">{t.types[type]}</span>
                </button>
              ))}
            </div>
          </div>

          {(contentType === 'pdf' || contentType === 'audio' || contentType === 'video') && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                  {t.fileLabel}
                </label>
                {selectedFile && (
                  <button
                    type="button"
                    onClick={handleExtractFile}
                    disabled={isProcessing}
                    className="text-[10px] font-black uppercase text-purple-400 hover:text-purple-300"
                  >
                    {t.extractBtn}
                  </button>
                )}
              </div>
              <div
                onDrop={handleDrop}
                onDragOver={(e) => e.preventDefault()}
                className="border-2 border-dashed border-[#1F232B] rounded-2xl p-6 text-center hover:border-purple-500/30 transition-all"
              >
                <Upload className="w-10 h-10 mx-auto text-gray-600 mb-3" />
                <p className="text-sm font-bold text-gray-400 mb-2">
                  {selectedFile ? selectedFile.name : t.dropFile}
                </p>
                <input
                  type="file"
                  onChange={handleFileSelect}
                  accept={
                    contentType === 'pdf' ? '.pdf' : contentType === 'audio' ? 'audio/*' : 'video/*'
                  }
                  className="hidden"
                  id="kb-file-upload"
                />
                <label
                  htmlFor="kb-file-upload"
                  className="inline-block px-5 py-2.5 bg-purple-500/20 border border-purple-500/30 rounded-xl text-[10px] font-black uppercase text-purple-400 cursor-pointer hover:bg-purple-500/30 transition-all"
                >
                  {t.selectFile}
                </label>
              </div>
            </div>
          )}

          {contentType === 'youtube' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                  {t.youtubeLabel} *
                </label>
                {youtubeUrl.trim() && (
                  <button
                    type="button"
                    onClick={handleYouTubeProcess}
                    disabled={isProcessing}
                    className="text-[10px] font-black uppercase text-purple-400 hover:text-purple-300"
                  >
                    {t.extractBtn}
                  </button>
                )}
              </div>
              <input
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder={t.youtubePlaceholder}
                className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-sm font-bold text-white outline-none focus:border-purple-500/50 transition-all"
                required
              />
            </div>
          )}

          {isProcessing && (
            <div className="bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4">
              <div className="flex items-center gap-3">
                <Loader2 className="animate-spin text-purple-500" size={18} />
                <span className="text-xs font-bold text-gray-300">{processingStatus}</span>
              </div>
              {uploadProgress > 0 && uploadProgress < 100 && (
                <div className="w-full bg-[#1F232B] rounded-full h-1.5 overflow-hidden mt-3">
                  <div
                    className="bg-purple-500 h-1.5 rounded-full transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                {t.tagsLabel}
              </label>
              <button
                type="button"
                onClick={handleSuggestTags}
                disabled={isSuggestingTags || !content.trim()}
                className="flex items-center gap-1.5 text-[10px] font-black uppercase text-purple-400 hover:text-purple-300 transition-all disabled:opacity-30"
              >
                {isSuggestingTags ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Sparkles size={12} />
                )}
                <span>{t.aiSuggest}</span>
              </button>
            </div>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder={t.tagsPlaceholder}
              className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-sm font-bold text-white outline-none focus:border-purple-500/50 transition-all"
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
              {t.contentLabel} *
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t.contentPlaceholder}
              rows={10}
              className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-sm font-medium text-white outline-none focus:border-purple-500/50 transition-all resize-none"
            />
          </div>
        </form>

        <div className="flex items-center justify-end gap-4 px-8 py-5 border-t border-[#1F232B] shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="px-6 py-3 bg-[#0A0C10] border border-[#1F232B] rounded-xl text-[10px] font-black uppercase text-gray-400 tracking-widest hover:border-white/10 transition-all"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isProcessing}
            className="px-6 py-3 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-xl text-[10px] font-black uppercase text-white tracking-widest hover:opacity-90 transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {isProcessing ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            <span>{t.save}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default KnowledgeEditor;

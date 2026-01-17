
import React, { useState, useRef, useEffect } from 'react';
import { X, Save, Upload, FileText, Music, Video, Youtube, Loader2, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { KnowledgeEntry, KnowledgeCategory, KnowledgeType } from '../../types/rag';
import { Language } from '../../types';
import { uploadFile, generateFilePath } from '../../services/rag/storageService';
import { processFile, fetchYouTubeTranscript } from '../../services/rag/contentProcessors';
import { suggestTags } from '../../services/gemini';

interface Props {
    lang: Language;
    entry: KnowledgeEntry | null;
    onSave: (entry: Omit<KnowledgeEntry, 'id'>) => void;
    onCancel: () => void;
}

const categories: KnowledgeCategory[] = [
    'company', 'services', 'products', 'techniques', 'brands', 'faq',
    'prices', 'clients', 'students', 'finance', 'employees',
];

const categoryLabels: Record<KnowledgeCategory, { uk: string; en: string; tr: string }> = {
    company: { uk: 'Компанія', en: 'Company', tr: 'Şirket' },
    services: { uk: 'Послуги', en: 'Services', tr: 'Hizmetler' },
    products: { uk: 'Продукти', en: 'Products', tr: 'Ürünler' },
    techniques: { uk: 'Техніки', en: 'Techniques', tr: 'Teknikler' },
    brands: { uk: 'Бренди', en: 'Brands', tr: 'Markalar' },
    faq: { uk: 'FAQ', en: 'FAQ', tr: 'SSS' },
    prices: { uk: 'Ціни', en: 'Prices', tr: 'Fiyatlar' },
    clients: { uk: 'Клієнти', en: 'Clients', tr: 'Müşteriler' },
    students: { uk: 'Студенти', en: 'Students', tr: 'Öğrenciler' },
    finance: { uk: 'Фінанси', en: 'Finance', tr: 'Finans' },
    employees: { uk: 'Співробітники', en: 'Employees', tr: 'Çalışanlar' },
};

const KnowledgeEditor: React.FC<Props> = ({ lang, entry, onSave, onCancel }) => {
    const [title, setTitle] = useState(entry?.title || '');
    const [category, setCategory] = useState<KnowledgeCategory>(entry?.category || 'company');
    const [contentType, setContentType] = useState<KnowledgeType>(entry?.type || 'text');
    const [content, setContent] = useState(entry?.content || '');
    const [tagsInput, setTagsInput] = useState(entry?.metadata.tags.join(', ') || '');
    const [youtubeUrl, setYoutubeUrl] = useState(entry?.metadata.sourceUrl || '');

    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [processingStatus, setProcessingStatus] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    const [isSuggestingTags, setIsSuggestingTags] = useState(false);
    const [fileUrl, setFileUrl] = useState(entry?.rawData?.pdfUrl || entry?.rawData?.audioUrl || entry?.rawData?.videoUrl || '');
    const progressRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (progressRef.current) {
            progressRef.current.style.width = `${uploadProgress}%`;
        }
    }, [uploadProgress]);

    const t = {
        title: lang === 'uk' ? (entry ? 'Редагувати Запис' : 'Новий Запис') : lang === 'tr' ? (entry ? 'Kaydı Düzenle' : 'Yeni Kayıt') : (entry ? 'Edit Entry' : 'New Entry'),
        titleLabel: lang === 'uk' ? 'Назва' : lang === 'tr' ? 'Başlık' : 'Title',
        categoryLabel: lang === 'uk' ? 'Категорія' : lang === 'tr' ? 'Kategori' : 'Category',
        typeLabel: lang === 'uk' ? 'Тип контенту' : lang === 'tr' ? 'İçerik Türü' : 'Content Type',
        contentLabel: lang === 'uk' ? 'Контент' : lang === 'tr' ? 'İçerik' : 'Content',
        tagsLabel: lang === 'uk' ? 'Теги (через кому)' : lang === 'tr' ? 'Etiketler (virgülle ayırın)' : 'Tags (comma separated)',
        youtubeLabel: lang === 'uk' ? 'YouTube URL' : lang === 'tr' ? 'YouTube URL' : 'YouTube URL',
        fileLabel: lang === 'uk' ? 'Файл' : lang === 'tr' ? 'Dosya' : 'File',
        save: lang === 'uk' ? 'Зберегти' : lang === 'tr' ? 'Kaydet' : 'Save',
        cancel: lang === 'uk' ? 'Скасувати' : lang === 'tr' ? 'İptal' : 'Cancel',
        titlePlaceholder: lang === 'uk' ? 'Введіть назву...' : lang === 'tr' ? 'Başlık girin...' : 'Enter title...',
        contentPlaceholder: lang === 'uk' ? 'Введіть контент...' : lang === 'tr' ? 'İçerik girin...' : 'Enter content...',
        tagsPlaceholder: lang === 'uk' ? 'навчання, послуги, ціни' : lang === 'tr' ? 'eğitim, hizmetler, fiyatlar' : 'training, services, prices',
        youtubePlaceholder: lang === 'uk' ? 'https://youtube.com/watch?v=...' : 'https://youtube.com/watch?v=...',
        selectFile: lang === 'uk' ? 'Вибрати файл' : lang === 'tr' ? 'Dosya seç' : 'Select file',
        dropFile: lang === 'uk' ? 'або перетягніть файл сюди' : lang === 'tr' ? 'veya dosyayı buraya bırakın' : 'or drag and drop file here',
        processing: lang === 'uk' ? 'Обробка...' : lang === 'tr' ? 'İşleniyor...' : 'Processing...',
        aiSuggest: lang === 'uk' ? 'AI Підказка' : lang === 'tr' ? 'AI Önerisi' : 'AI Suggest',
        generatingEmbeddings: lang === 'uk' ? 'Створення векторного пошуку...' : lang === 'tr' ? 'Anlamsal dizin oluşturuluyor...' : 'Generating semantic index...',
        types: {
            text: lang === 'uk' ? 'Текст' : lang === 'tr' ? 'Metin' : 'Text',
            pdf: lang === 'uk' ? 'PDF' : lang === 'tr' ? 'PDF' : 'PDF',
            audio: lang === 'uk' ? 'Аудіо' : lang === 'tr' ? 'Ses' : 'Audio',
            video: lang === 'uk' ? 'Відео' : lang === 'tr' ? 'Video' : 'Video',
            youtube: lang === 'uk' ? 'YouTube' : lang === 'tr' ? 'YouTube' : 'YouTube',
            database_link: lang === 'uk' ? 'База Даних' : lang === 'tr' ? 'Veritabanı Bağlantısı' : 'Database Link',
        },
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setSelectedFile(file);
            setTitle(title || file.name.replace(/\.[^/.]+$/, ''));
        }
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file) {
            setSelectedFile(file);
            setTitle(title || file.name.replace(/\.[^/.]+$/, ''));
        }
    };

    const handleProcessFile = async () => {
        if (!selectedFile) return;

        setIsProcessing(true);
        setProcessingStatus(lang === 'uk' ? 'Завантаження файлу...' : 'Uploading file...');

        try {
            // Upload file to storage
            const path = generateFilePath(contentType, selectedFile.name);
            const url = await uploadFile(selectedFile, path, setUploadProgress);
            setFileUrl(url);

            // Process file content
            let extractedText = '';
            if (contentType === 'pdf') {
                extractedText = await processFile(selectedFile, 'pdf', setProcessingStatus);
            } else if (contentType === 'audio') {
                extractedText = await processFile(selectedFile, 'audio', setProcessingStatus);
            } else if (contentType === 'video') {
                extractedText = await processFile(selectedFile, 'video', setProcessingStatus);
            }

            setContent(extractedText);
            setProcessingStatus(lang === 'uk' ? 'Готово!' : 'Done!');
        } catch (error: any) {
            console.error('Error processing file:', error);
            setProcessingStatus(lang === 'uk' ? `Помилка: ${error.message}` : `Error: ${error.message}`);
        } finally {
            setIsProcessing(false);
            setUploadProgress(0);
        }
    };

    const handleYouTubeProcess = async () => {
        if (!youtubeUrl) return;

        setIsProcessing(true);
        setProcessingStatus(lang === 'uk' ? 'Отримання транскрипції...' : 'Fetching transcript...');

        try {
            const transcript = await fetchYouTubeTranscript(youtubeUrl);
            setContent(transcript);
            setProcessingStatus(lang === 'uk' ? 'Готово!' : 'Done!');
        } catch (error: any) {
            console.error('Error fetching YouTube transcript:', error);
            setProcessingStatus(lang === 'uk' ? `Помилка: ${error.message}` : `Error: ${error.message}`);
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
                const existingTags = tagsInput.split(',').map(t => t.trim()).filter(t => t);
                const combined = Array.from(new Set([...existingTags, ...suggested]));
                setTagsInput(combined.join(', '));
            }
        } catch (error) {
            console.error('Error suggesting tags:', error);
        } finally {
            setIsSuggestingTags(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!title.trim() || !content.trim()) {
            alert(lang === 'uk' ? 'Заповніть всі обов\'язкові поля' : 'Fill in all required fields');
            return;
        }

        setIsProcessing(true);

        try {
            let currentFileUrl = fileUrl;
            let currentContent = content.trim();

            // Process file if needed
            if (selectedFile && !currentFileUrl && contentType !== 'text') {
                setProcessingStatus(lang === 'uk' ? 'Завантаження та обробка файлу...' : 'Uploading and processing file...');

                // 1. Upload
                const path = generateFilePath(contentType, selectedFile.name);
                currentFileUrl = await uploadFile(selectedFile, path, setUploadProgress);
                setFileUrl(currentFileUrl);

                // 2. Process content
                if (contentType === 'pdf') {
                    currentContent = await processFile(selectedFile, 'pdf', setProcessingStatus);
                } else if (contentType === 'audio') {
                    currentContent = await processFile(selectedFile, 'audio', setProcessingStatus);
                } else if (contentType === 'video') {
                    currentContent = await processFile(selectedFile, 'video', setProcessingStatus);
                }
                setContent(currentContent);
            }

            // Process YouTube if needed
            if (contentType === 'youtube' && youtubeUrl && !currentContent) {
                setProcessingStatus(lang === 'uk' ? 'Отримання транскрипції YouTube...' : 'Fetching YouTube transcript...');
                currentContent = await fetchYouTubeTranscript(youtubeUrl);
                setContent(currentContent);
            }

            setProcessingStatus(t.generatingEmbeddings);

            const tags = tagsInput
                .split(',')
                .map((tag) => tag.trim())
                .filter((tag) => tag.length > 0);

            const newEntry: Omit<KnowledgeEntry, 'id'> = {
                type: contentType,
                category,
                title: title.trim(),
                content: currentContent,
                metadata: {
                    tags,
                    uploadDate: entry?.metadata.uploadDate || new Date().toISOString(),
                    lastUpdated: new Date().toISOString(),
                    fileName: selectedFile?.name,
                    sourceUrl: contentType === 'youtube' ? youtubeUrl : undefined,
                    embedding: entry?.metadata.embedding, // Pass through existing embedding
                },
                rawData: currentFileUrl ? {
                    pdfUrl: contentType === 'pdf' ? currentFileUrl : undefined,
                    audioUrl: contentType === 'audio' ? currentFileUrl : undefined,
                    videoUrl: contentType === 'video' ? currentFileUrl : undefined,
                } : undefined,
            };

            await onSave(newEntry);
        } catch (error: any) {
            console.error('Error saving entry:', error);
            setProcessingStatus(lang === 'uk' ? `Помилка: ${error.message}` : `Error: ${error.message}`);
        } finally {
            setIsProcessing(false);
            setUploadProgress(0);
        }
    };

    const renderTypeIcon = (type: KnowledgeType) => {
        const iconClass = "w-5 h-5";
        switch (type) {
            case 'text': return <FileText className={iconClass} />;
            case 'pdf': return <FileText className={iconClass} />;
            case 'audio': return <Music className={iconClass} />;
            case 'video': return <Video className={iconClass} />;
            case 'youtube': return <Youtube className={iconClass} />;
            default: return <FileText className={iconClass} />;
        }
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-[#12141C] border border-[#1F232B] rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl">
                {/* Header */}
                <div className="flex items-center justify-between px-8 py-6 border-b border-[#1F232B]">
                    <h2 className="text-2xl font-black text-white uppercase tracking-tight">
                        {t.title}
                    </h2>
                    <button
                        onClick={onCancel}
                        className="p-2 text-gray-600 hover:text-white hover:bg-white/5 rounded-xl transition-all"
                        title={t.cancel}
                        aria-label={t.cancel}
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-8 space-y-6 overflow-y-auto max-h-[calc(90vh-180px)]">
                    {/* Title */}
                    <div className="space-y-3">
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

                    {/* Category */}
                    <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                            {t.categoryLabel} *
                        </label>
                        <select
                            value={category}
                            onChange={(e) => setCategory(e.target.value as KnowledgeCategory)}
                            className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-sm font-bold text-white outline-none focus:border-purple-500/50 transition-all"
                            title={t.categoryLabel}
                            aria-label={t.categoryLabel}
                            required
                        >
                            {categories.map((cat) => (
                                <option key={cat} value={cat}>
                                    {categoryLabels[cat][lang]}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Content Type */}
                    <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                            {t.typeLabel} *
                        </label>
                        <div className="grid grid-cols-5 gap-3">
                            {(['text', 'pdf', 'audio', 'video', 'youtube'] as KnowledgeType[]).map((type) => (
                                <button
                                    key={type}
                                    type="button"
                                    onClick={() => setContentType(type)}
                                    className={`p-4 rounded-xl border-2 transition-all flex flex-col items-center gap-2 ${contentType === type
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

                    {/* File Upload (for PDF, Audio, Video) */}
                    {(contentType === 'pdf' || contentType === 'audio' || contentType === 'video') && (
                        <div className="space-y-3">
                            <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                                {t.fileLabel} *
                            </label>
                            <div
                                onDrop={handleDrop}
                                onDragOver={(e) => e.preventDefault()}
                                className="border-2 border-dashed border-[#1F232B] rounded-2xl p-8 text-center hover:border-purple-500/30 transition-all"
                            >
                                <Upload className="w-12 h-12 mx-auto text-gray-600 mb-4" />
                                <p className="text-sm font-bold text-gray-400 mb-2">
                                    {selectedFile ? selectedFile.name : t.dropFile}
                                </p>
                                <input
                                    type="file"
                                    onChange={handleFileSelect}
                                    accept={
                                        contentType === 'pdf' ? '.pdf' :
                                            contentType === 'audio' ? 'audio/*' :
                                                'video/*'
                                    }
                                    className="hidden"
                                    id="file-upload"
                                />
                                <label
                                    htmlFor="file-upload"
                                    className="inline-block px-6 py-3 bg-purple-500/20 border border-purple-500/30 rounded-xl text-[10px] font-black uppercase text-purple-400 cursor-pointer hover:bg-purple-500/30 transition-all"
                                >
                                    {t.selectFile}
                                </label>
                            </div>

                            {/* Processing Status */}
                            {isProcessing && (
                                <div className="bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4">
                                    <div className="flex items-center gap-3 mb-2">
                                        <Loader2 className="animate-spin text-purple-500" size={20} />
                                        <span className="text-sm font-bold text-gray-400">{processingStatus}</span>
                                    </div>
                                    <AnimatePresence>
                                        {uploadProgress > 0 && uploadProgress < 100 && (
                                            <motion.div
                                                initial={{ opacity: 0, height: 0 }}
                                                animate={{ opacity: 1, height: 'auto' }}
                                                exit={{ opacity: 0, height: 0 }}
                                                className="w-full bg-[#1F232B] rounded-full h-2 overflow-hidden mt-4"
                                            >
                                                <motion.div
                                                    initial={{ width: 0 }}
                                                    animate={{ width: `${uploadProgress}%` }}
                                                    className="bg-purple-500 h-2 rounded-full"
                                                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                                                />
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                            )}
                        </div>
                    )}

                    {/* YouTube URL */}
                    {contentType === 'youtube' && (
                        <div className="space-y-3">
                            <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                                {t.youtubeLabel} *
                            </label>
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

                    {/* Tags */}
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                                {t.tagsLabel}
                            </label>
                            <button
                                type="button"
                                onClick={handleSuggestTags}
                                disabled={isSuggestingTags || !content.trim()}
                                className="flex items-center gap-2 text-[10px] font-black uppercase text-purple-400 hover:text-purple-300 transition-all disabled:opacity-30"
                            >
                                {isSuggestingTags ? (
                                    <Loader2 size={12} className="animate-spin" />
                                ) : (
                                    <Sparkles size={12} />
                                )}
                                {t.aiSuggest}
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

                    {/* Content */}
                    <div className="space-y-3">
                        <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">
                            {t.contentLabel} *
                        </label>
                        <textarea
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            placeholder={t.contentPlaceholder}
                            rows={12}
                            className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-sm font-medium text-white outline-none focus:border-purple-500/50 transition-all resize-none"
                            required
                        />
                    </div>
                </form>

                {/* Footer */}
                <div className="flex items-center justify-end gap-4 px-8 py-6 border-t border-[#1F232B]">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="px-6 py-3 bg-[#0A0C10] border border-[#1F232B] rounded-xl text-[10px] font-black uppercase text-gray-400 tracking-widest hover:border-white/10 transition-all"
                    >
                        {t.cancel}
                    </button>
                    <button
                        type="submit"
                        onClick={handleSubmit}
                        disabled={isProcessing}
                        className="px-6 py-3 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-xl text-[10px] font-black uppercase text-white tracking-widest hover:opacity-90 transition-all flex items-center gap-2 disabled:opacity-50"
                    >
                        {isProcessing ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                        {t.save}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default KnowledgeEditor;

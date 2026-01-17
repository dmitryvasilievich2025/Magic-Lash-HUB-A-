
import React from 'react';
import { X, FileText, Music, Video, Youtube, Download, ExternalLink, Calendar, Tag, Clock } from 'lucide-react';
import { KnowledgeEntry, KnowledgeType } from '../../types/rag';
import { Language } from '../../types';

interface Props {
    lang: Language;
    entry: KnowledgeEntry;
    onClose: () => void;
}

const KnowledgeViewer: React.FC<Props> = ({ lang, entry, onClose }) => {
    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        let locale = 'uk-UA';
        if (lang === 'en') locale = 'en-US';
        if (lang === 'tr') locale = 'tr-TR';

        return date.toLocaleDateString(locale, {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const renderMediaPreview = () => {
        const iconSize = 48;
        const iconClass = "text-gray-600 mb-4";

        switch (entry.type) {
            case 'pdf':
                return entry.rawData?.pdfUrl ? (
                    <div className="aspect-[4/3] w-full bg-[#0A0C10] rounded-2xl overflow-hidden border border-[#1F232B]">
                        <iframe
                            src={`${entry.rawData.pdfUrl}#toolbar=0`}
                            className="w-full h-full"
                            title={entry.title}
                        />
                    </div>
                ) : null;

            case 'audio':
                return entry.rawData?.audioUrl ? (
                    <div className="bg-[#0A0C10] rounded-2xl p-8 border border-[#1F232B] flex flex-col items-center">
                        <Music size={iconSize} className={iconClass} />
                        <audio
                            controls
                            src={entry.rawData.audioUrl}
                            className="w-full max-w-md mt-4"
                        >
                            Your browser does not support the audio element.
                        </audio>
                    </div>
                ) : null;

            case 'video':
                return entry.rawData?.videoUrl ? (
                    <div className="aspect-video w-full bg-[#0A0C10] rounded-2xl overflow-hidden border border-[#1F232B]">
                        <video
                            controls
                            src={entry.rawData.videoUrl}
                            className="w-full h-full"
                        >
                            Your browser does not support the video tag.
                        </video>
                    </div>
                ) : null;

            case 'youtube':
                if (!entry.metadata.sourceUrl) return null;
                const videoId = entry.metadata.sourceUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/)?.[1];
                return videoId ? (
                    <div className="aspect-video w-full bg-[#0A0C10] rounded-2xl overflow-hidden border border-[#1F232B]">
                        <iframe
                            src={`https://www.youtube.com/embed/${videoId}`}
                            className="w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            title={entry.title}
                        />
                    </div>
                ) : (
                    <div className="p-8 bg-[#0A0C10] rounded-2xl border border-[#1F232B] text-center">
                        <Youtube size={iconSize} className={iconClass} />
                        <p className="text-gray-400 text-sm">YouTube URL: {entry.metadata.sourceUrl}</p>
                    </div>
                );

            default:
                return null;
        }
    };

    const t = {
        title: lang === 'uk' ? 'Перегляд Запису' : lang === 'tr' ? 'Kaydı Görüntüle' : 'View Entry',
        content: lang === 'uk' ? 'Текст / Транскрипція' : lang === 'tr' ? 'Metin / Transkript' : 'Text / Transcript',
        meta: lang === 'uk' ? 'Метадані' : lang === 'tr' ? 'Meta Veriler' : 'Metadata',
        tags: lang === 'uk' ? 'Теги' : lang === 'tr' ? 'Etiketler' : 'Tags',
        lastUpdated: lang === 'uk' ? 'Останнє оновлення' : lang === 'tr' ? 'Son Güncelleme' : 'Last Updated',
        fileName: lang === 'uk' ? 'Назва файлу' : lang === 'tr' ? 'Dosya Adı' : 'File Name',
        download: lang === 'uk' ? 'Завантажити оригінал' : lang === 'tr' ? 'Orijinali İndir' : 'Download Original',
        close: lang === 'uk' ? 'Закрити' : lang === 'tr' ? 'Kapat' : 'Close',
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-[#12141C] border border-[#1F232B] rounded-3xl w-full max-w-5xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between px-8 py-6 border-b border-[#1F232B] flex-shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-purple-500/10 rounded-xl flex items-center justify-center text-purple-500">
                            {entry.type === 'pdf' && <FileText size={20} />}
                            {entry.type === 'audio' && <Music size={20} />}
                            {entry.type === 'video' && <Video size={20} />}
                            {entry.type === 'youtube' && <Youtube size={20} />}
                            {entry.type === 'text' && <FileText size={20} />}
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-white uppercase tracking-tight">
                                {entry.title}
                            </h2>
                            <p className="text-[10px] font-black uppercase text-gray-500 tracking-widest mt-0.5">
                                {entry.category} • {entry.type}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {(entry.rawData?.pdfUrl || entry.rawData?.audioUrl || entry.rawData?.videoUrl) && (
                            <a
                                href={entry.rawData.pdfUrl || entry.rawData.audioUrl || entry.rawData.videoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase text-white hover:bg-white/10 transition-all"
                            >
                                <Download size={14} />
                                {t.download}
                            </a>
                        )}
                        <button
                            onClick={onClose}
                            className="p-2 text-gray-600 hover:text-white hover:bg-white/5 rounded-xl transition-all"
                            title={t.close}
                            aria-label={t.close}
                        >
                            <X size={24} />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        {/* Media Preview & Info */}
                        <div className="space-y-6">
                            {renderMediaPreview()}

                            <div className="bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-6 space-y-4">
                                <h3 className="text-[10px] font-black uppercase text-gray-500 tracking-widest mb-2 flex items-center gap-2">
                                    <Clock size={14} />
                                    {t.meta}
                                </h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="text-[9px] font-bold text-gray-600 uppercase mb-1">{t.lastUpdated}</p>
                                        <p className="text-white text-xs font-medium">{formatDate(entry.metadata.lastUpdated)}</p>
                                    </div>
                                    {entry.metadata.fileName && (
                                        <div>
                                            <p className="text-[9px] font-bold text-gray-600 uppercase mb-1">{t.fileName}</p>
                                            <p className="text-white text-xs font-medium truncate" title={entry.metadata.fileName}>
                                                {entry.metadata.fileName}
                                            </p>
                                        </div>
                                    )}
                                </div>
                                {entry.metadata.tags.length > 0 && (
                                    <div>
                                        <p className="text-[9px] font-bold text-gray-600 uppercase mb-2">{t.tags}</p>
                                        <div className="flex flex-wrap gap-2">
                                            {entry.metadata.tags.map((tag, i) => (
                                                <span key={i} className="px-2 py-1 bg-white/5 border border-white/10 rounded-lg text-[9px] font-bold text-gray-400 uppercase tracking-widest">
                                                    {tag}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Transcription / Content */}
                        <div className="flex flex-col h-full min-h-[400px]">
                            <h3 className="text-[10px] font-black uppercase text-gray-500 tracking-widest mb-4 flex items-center gap-2">
                                <FileText size={14} />
                                {t.content}
                            </h3>
                            <div className="flex-1 bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-6 text-sm text-gray-300 leading-relaxed font-medium whitespace-pre-wrap overflow-y-auto max-h-[600px] custom-scrollbar selection:bg-purple-500/30">
                                {entry.content}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default KnowledgeViewer;

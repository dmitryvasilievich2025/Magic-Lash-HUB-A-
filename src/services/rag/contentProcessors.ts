
import { getAI, encodeBase64 } from '../gemini';

/**
 * Extract text from PDF file using Gemini API
 */
export async function extractTextFromPDF(file: File): Promise<string> {
    try {
        const ai = getAI();
        const arrayBuffer = await file.arrayBuffer();
        const pdfData = new Uint8Array(arrayBuffer);

        const response = await ai.models.generateContent({
            model: 'gemini-1.5-flash',
            contents: [
                {
                    inlineData: {
                        data: encodeBase64(pdfData),
                        mimeType: 'application/pdf',
                    },
                },
                {
                    text: 'Extract and return ALL the text from this PDF document. Do not add any summary or preamble. Just the raw text.',
                },
            ],
        });

        const text = response.text;
        if (!text || text.trim().length === 0) {
            throw new Error('PDF текст порожній');
        }

        return text.trim();
    } catch (error) {
        console.error('Error extracting text from PDF:', error);
        throw new Error('Не вдалося витягти текст з PDF файлу через AI');
    }
}

/**
 * Transcribe audio file using Gemini API
 */
export async function transcribeAudio(file: File): Promise<string> {
    try {
        const ai = getAI();
        const arrayBuffer = await file.arrayBuffer();
        const audioData = new Uint8Array(arrayBuffer);

        // Determine MIME type
        const mimeType = file.type || 'audio/mp3';

        const response = await ai.models.generateContent({
            model: 'gemini-1.5-flash',
            contents: [
                {
                    inlineData: {
                        data: encodeBase64(audioData),
                        mimeType: mimeType,
                    },
                },
                {
                    text: 'Транскрибуй цей аудіо файл. Поверни тільки текст транскрипції без додаткових коментарів.',
                },
            ],
        });

        const text = response.text;

        if (!text || text.trim().length === 0) {
            throw new Error('Транскрипція порожня');
        }

        return text.trim();
    } catch (error) {
        console.error('Error transcribing audio:', error);
        throw new Error('Не вдалося транскрибувати аудіо файл');
    }
}

/**
 * Transcribe video file (extracts audio and transcribes)
 */
export async function transcribeVideo(file: File): Promise<string> {
    try {
        const ai = getAI();
        const arrayBuffer = await file.arrayBuffer();
        const videoData = new Uint8Array(arrayBuffer);

        // Determine MIME type
        const mimeType = file.type || 'video/mp4';

        const response = await ai.models.generateContent({
            model: 'gemini-1.5-flash',
            contents: [
                {
                    inlineData: {
                        data: encodeBase64(videoData),
                        mimeType: mimeType,
                    },
                },
                {
                    text: 'Транскрибуй аудіо з цього відео файлу. Поверни тільки текст транскрипції без додаткових коментарів.',
                },
            ],
        });

        const text = response.text;

        if (!text || text.trim().length === 0) {
            throw new Error('Транскрипція порожня');
        }

        return text.trim();
    } catch (error) {
        console.error('Error transcribing video:', error);
        throw new Error('Не вдалося транскрибувати відео файл');
    }
}

/**
 * Extract YouTube video ID from URL
 */
function extractYouTubeId(url: string): string | null {
    const patterns = [
        /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
        /^([a-zA-Z0-9_-]{11})$/,
    ];

    for (const pattern of patterns) {
        const match = url.match(pattern);
        if (match && match[1]) {
            return match[1];
        }
    }

    return null;
}

/**
 * Fetch YouTube transcript/subtitles
 */
export async function fetchYouTubeTranscript(url: string): Promise<string> {
    try {
        const videoId = extractYouTubeId(url);

        if (!videoId) {
            throw new Error('Невірне посилання на YouTube відео');
        }

        return `YouTube відео ID: ${videoId}\n\nФункція автоматичного витягування субтитрів з YouTube вимагає API або зовнішнього сервісу. Наразі використовуйте назву та опис відео як джерело знань.`;
    } catch (error) {
        console.error('Error fetching YouTube transcript:', error);
        throw new Error('Не вдалося отримати транскрипцію з YouTube');
    }
}

/**
 * Process file based on its type
 */
export async function processFile(
    file: File,
    type: 'pdf' | 'audio' | 'video',
    onProgress?: (status: string) => void
): Promise<string> {
    try {
        switch (type) {
            case 'pdf':
                if (onProgress) onProgress('AI аналіз PDF документа...');
                return await extractTextFromPDF(file);

            case 'audio':
                if (onProgress) onProgress('AI транскрипція аудіо...');
                return await transcribeAudio(file);

            case 'video':
                if (onProgress) onProgress('AI транскрипція відео...');
                return await transcribeVideo(file);

            default:
                throw new Error(`Непідтримуваний тип файлу: ${type}`);
        }
    } catch (error) {
        console.error('Error processing file:', error);
        throw error;
    }
}

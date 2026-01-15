
// @ts-ignore - pdf-parse is a CommonJS module
const pdfParse = require('pdf-parse');
import { getAI } from '../gemini';

/**
 * Extract text from PDF file
 */
export async function extractTextFromPDF(file: File): Promise<string> {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const data = await pdfParse(buffer);

        return data.text.trim();
    } catch (error) {
        console.error('Error extracting text from PDF:', error);
        throw new Error('Не вдалося витягти текст з PDF файлу');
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
            model: 'gemini-2.0-flash-exp',
            contents: [
                {
                    inlineData: {
                        data: Buffer.from(audioData).toString('base64'),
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
            model: 'gemini-2.0-flash-exp',
            contents: [
                {
                    inlineData: {
                        data: Buffer.from(videoData).toString('base64'),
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
 * Note: This is a simplified version. For production, you might want to use
 * a proper YouTube API or subtitle extraction library.
 */
export async function fetchYouTubeTranscript(url: string): Promise<string> {
    try {
        const videoId = extractYouTubeId(url);

        if (!videoId) {
            throw new Error('Невірне посилання на YouTube відео');
        }

        // For now, we'll return a placeholder message
        // In production, you would:
        // 1. Use YouTube Data API to fetch captions
        // 2. Or use a library like youtube-transcript
        // 3. Or fallback to downloading and transcribing the audio

        return `YouTube відео ID: ${videoId}\n\nДля отримання транскрипції YouTube відео потрібно налаштувати YouTube Data API або використовувати бібліотеку для витягу субтитрів.\n\nПоки що ця функція в розробці.`;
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
                if (onProgress) onProgress('Витягування тексту з PDF...');
                return await extractTextFromPDF(file);

            case 'audio':
                if (onProgress) onProgress('Транскрипція аудіо файлу...');
                return await transcribeAudio(file);

            case 'video':
                if (onProgress) onProgress('Транскрипція відео файлу...');
                return await transcribeVideo(file);

            default:
                throw new Error(`Непідтримуваний тип файлу: ${type}`);
        }
    } catch (error) {
        console.error('Error processing file:', error);
        throw error;
    }
}

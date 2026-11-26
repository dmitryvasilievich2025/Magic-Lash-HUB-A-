
import { GoogleGenAI, Modality, Type } from "@google/genai";
import { AuditResult, Lesson, Course, Section } from '../types';

export const getGeminiApiKey = (): string => {
  let key = '';
  try {
    if (typeof process !== 'undefined' && process.env) {
      key = process.env.API_KEY || process.env.GEMINI_API_KEY || '';
    }
  } catch (e) {}

  if (!key) {
    try {
      if (typeof import.meta !== 'undefined' && (import.meta as any).env) {
        key = (import.meta as any).env.VITE_GEMINI_API_KEY || (import.meta as any).env.GEMINI_API_KEY || '';
      }
    } catch (e) {}
  }

  if (!key) {
    console.warn("Gemini API Key is missing! Check GEMINI_API_KEY in .env.local");
  }
  return key;
};

export const getAI = () => {
  const key = getGeminiApiKey();
  if (!key) console.warn("Gemini API Key is missing!");
  return new GoogleGenAI({ apiKey: key });
};

// Функції для роботи з аудіо (Base64 <-> Uint8Array)
export function decodeBase64(base64: string) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export function encodeBase64(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

/**
 * Аналіз одного або декількох зображень (Gemini 3 Pro) у режимі JSON
 */
export const analyzeLashWork = async (images: string[], prompt: string): Promise<AuditResult> => {
  const ai = getAI();
  const parts = images.map(img => ({
    inlineData: { data: img, mimeType: 'image/jpeg' }
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash-exp',
    contents: {
      parts: [...parts, { text: prompt }]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overallScore: { type: Type.NUMBER, description: "Загальний бал від 1 до 10, може бути десятковим." },
          scoreBreakdown: {
            type: Type.OBJECT,
            properties: {
              symmetry: { type: Type.NUMBER, description: "Оцінка симетрії від 1 до 10." },
              direction: { type: Type.NUMBER, description: "Оцінка напрямку від 1 до 10." },
              cleanliness: { type: Type.NUMBER, description: "Оцінка чистоти склейок від 1 до 10." },
            },
            required: ["symmetry", "direction", "cleanliness"]
          },
          strengths: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Масив з 2-3 речень, що описують сильні сторони роботи."
          },
          improvements: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Масив з 2-3 речень, що описують зони для покращення."
          },
          advice: { type: Type.STRING, description: "Детальна порада рівня 'Master-Level' для покращення техніки." }
        },
        required: ["overallScore", "scoreBreakdown", "strengths", "improvements", "advice"]
      },
    }
  });

  if (!response.text) {
    throw new Error("AI response is empty.");
  }
  return JSON.parse(response.text);
};

/**
 * Генерація структури курсу з тексту (Gemini 3 Flash)
 */
export const generateCourseStructure = async (rawText: string): Promise<Section[]> => {
  const ai = getAI();

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash-exp',
    contents: [{
      role: 'user', parts: [{
        text: `
      Analyze the following curriculum text and convert it into a highly structured JSON array of Sections.
      
      HIERARCHY MAPPING:
      - 'Модуль' / 'Module' / 'Глава' -> Section (The highest level)
      - Topic groups inside Modules -> Lesson
      - Specific activities (Animations, Tests, Tasks, Homework) -> Step
      
      MAPPING RULES:
      1. Each 'Модуль' MUST be a new Section in the array. Do not miss any modules.
      2. If a Module has no explicit sub-lessons, create one "Main Lesson" inside the Section and put all Activities as Steps inside it.
      3. Identify Step types:
         - 'Тест' / 'Питання' / 'Quiz' -> 'quiz'
         - 'Завдання' / 'Домашня робота' / 'Вправа' / 'Homework' -> 'interaction'
         - 'Анімація' / 'Візуалізація' / 'Лекція' / 'Video' -> 'lecture'
      4. Extract detailed summaries for 'description' fields. Respond in the SAME LANGUAGE as the provided text.
      5. For 'aiPrompt' (Visual Concept) and 'ragQuery' (Technical specifics), generate detailed prompts for video/image generation. THESE FIELDS MUST ALWAYS BE IN ENGLISH for maximum accuracy with generation models (translate as needed).
      6. If URLs are mentioned, put them in the 'media' field of the Step.
      
      TEXT TO ANALYZE:
      ${rawText}

      IMPORTANT: Respond in the SAME LANGUAGE as the provided text.
    ` }]
    }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            lessons: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  steps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        description: { type: Type.STRING },
                        type: { type: Type.STRING, enum: ["lecture", "quiz", "interaction"] },
                        media: { type: Type.STRING },
                        aiPrompt: { type: Type.STRING },
                        ragQuery: { type: Type.STRING },
                        // Legacy quiz fields if single
                        question: { type: Type.STRING },
                        correctAnswer: { type: Type.STRING },
                        // Array for full quiz
                        quizQuestions: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              question: { type: Type.STRING },
                              options: { type: Type.ARRAY, items: { type: Type.STRING } },
                              correctOptionIndex: { type: Type.NUMBER }
                            }
                          }
                        }
                      },
                      required: ["title", "type"]
                    }
                  }
                },
                required: ["title", "steps"]
              }
            }
          },
          required: ["title", "lessons"]
        }
      }
    }
  });

  if (!response.text) {
    throw new Error("Failed to generate course structure");
  }

  // Parse and normalize IDs
  const data = JSON.parse(response.text);
  return data.map((sec: any, sIdx: number) => ({
    id: `sec-${Date.now()}-${sIdx}`,
    title: sec.title,
    description: sec.description || '',
    lessons: sec.lessons.map((les: any, lIdx: number) => ({
      id: `l-${Date.now()}-${sIdx}-${lIdx}`,
      title: les.title,
      description: les.description || '',
      steps: les.steps.map((step: any, stIdx: number) => ({
        id: (sIdx + 1) * 1000 + (lIdx + 1) * 100 + stIdx,
        ...step,
        quizQuestions: step.quizQuestions?.map((q: any, qIdx: number) => ({
          id: `q-${Date.now()}-${qIdx}`,
          ...q
        }))
      }))
    }))
  }));
};

/**
 * Генерація маркетингового опису курсу на основі програми
 */
export const generateCourseSummary = async (course: Course): Promise<string> => {
  const ai = getAI();

  // Flatten structure for prompt
  const structure = course.sections?.map(s =>
    `Section: ${s.title}\n` + s.lessons.map(l =>
      `  Lesson: ${l.title}\n` + l.steps.map(step => `    - ${step.title}`).join('\n')
    ).join('\n')
  ).join('\n\n') || '';

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash-exp',
    contents: [{
      role: 'user', parts: [{
        text: `
      Act as a professional educational copywriter for the Beauty Industry (Lash & Brow).
      Write a compelling, structured course description (summary).
      
      Course Title: ${course.title}
      
      Curriculum Structure:
      ${structure}
      
      Generate ONLY the description text. Respond in the same language as the titles provided above.
    ` }]
    }]
  });

  return response.text?.trim() || '';
};

/**
 * Генерація розумного контенту для полів курсу (Smart Autofill)
 */
export const generateSmartContent = async (
  context: {
    courseTitle: string;
    lessonTitle: string;
    stepTitle?: string;
    existingContent?: string;
    ragContext?: string;
    lang?: string;
  },
  targetField: 'description' | 'aiPrompt' | 'videoPrompt' | 'interactionPrompt' | 'ragQuery'
): Promise<string> => {
  const ai = getAI();

  let systemPrompt = '';
  if (targetField === 'description') {
    systemPrompt = "You are an educational content creator. Generate a detailed summary/description for a lesson step. Focus on theory, key concepts, and what the student will learn. Important: Use the provided RAG context as the primary source of technical truth.";
  } else if (targetField === 'aiPrompt' || targetField === 'videoPrompt') {
    systemPrompt = "You are a director for educational videos. Create a detailed visual script for a 1-minute video generation (using Veo). Describe the scene, camera angles (macro/close-up), lighting (studio/soft), and action. The subject is Beauty/Lash industry. Incorporate technical details from RAG context if available.";
  } else if (targetField === 'ragQuery') {
    systemPrompt = "You are a technical consultant in the Beauty/Lash industry. Generate concise, factual technical details for an educational visual. Focus on chemical processes, exact positions, or anatomical markers. Output ONLY bullet points of technical facts.";
  } else if (targetField === 'interactionPrompt') {
    systemPrompt = "You are configuring an AI Tutor persona (ARI). Write instructions for the AI on how to teach this specific step. Define what questions to ask the student, what to explain, and tone of voice (professional, encouraging). Base technical advice on RAG context.";
  }

  try {
    const isEnglishTarget = targetField === 'aiPrompt' || targetField === 'videoPrompt' || targetField === 'ragQuery';

    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash-exp',
      contents: [{
        role: 'user', parts: [{
          text: `
        ${systemPrompt}

        CONTEXT:
        Course: ${context.courseTitle}
        Lesson: ${context.lessonTitle}
        Step: ${context.stepTitle || 'Intro'}
        Additional Info: ${context.existingContent || 'N/A'}
        
        KNOWLEDGE BASE (RAG):
        ${context.ragContext || 'No specific database entries found. Use general industry standards.'}

        Generate the content for the '${targetField}' field. Output ONLY the generated text, no markdown or labels. 
        
        CRITICAL LANGUAGE RULE:
        ${isEnglishTarget
              ? "Your response MUST be in ENGLISH. Translate all input context into English for the prompt generation."
              : `Your response MUST be in the same language as the 'Step' and 'Course' titles provided above (${context.lang || 'the input language'}).`}
      ` }]
      }]
    });

    if (!response.text) {
      console.warn("Gemini returned empty response for Smart Content");
      return '';
    }

    return response.text.trim();
  } catch (error: any) {
    console.error("Gemini Smart Content Error:", error);
    throw error;
  }
};

/**
 * Генерація тесту для кроку (Quiz Generation)
 */
export const generateQuiz = async (
  context: {
    courseTitle: string;
    lessonTitle: string;
    stepTitle?: string;
    description?: string;
  }
): Promise<any[]> => {
  const ai = getAI();

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash-exp',
    contents: [{
      role: 'user', parts: [{
        text: `
      Generate a quiz with 3-5 multiple choice questions based on the following content.
      
      CONTEXT:
      Course: ${context.courseTitle}
      Lesson: ${context.lessonTitle}
      Step: ${context.stepTitle || 'N/A'}
      Content/Topic: ${context.description || 'General topic related to the lesson title'}
      
      OUTPUT FORMAT:
      JSON Array of objects:
      [
        {
          "question": "Question text here?",
          "options": ["Option A", "Option B", "Option C", "Option D"],
          "correctOptionIndex": 0 (0-3)
        }
      ]
    ` }]
    }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            correctOptionIndex: { type: Type.NUMBER }
          },
          required: ["question", "options", "correctOptionIndex"]
        }
      }
    }
  });

  if (!response.text) return [];

  try {
    return JSON.parse(response.text);
  } catch (e) {
    console.error("Failed to parse quiz JSON", e);
    return [];
  }
};

/**
 * Генерація відео (Veo 3.1)
 * Повертає Blob для подальшого завантаження або відображення.
 */
export const generateEducationalVideo = async (prompt: string, imageBase64?: string): Promise<Blob> => {
  const ai = getAI();
  let operation = await ai.models.generateVideos({
    model: 'veo-1.0', // Keeping specialized model for video
    prompt: prompt,
    ...(imageBase64 && {
      image: {
        imageBytes: imageBase64,
        mimeType: 'image/png'
      }
    }),
    config: {
      numberOfVideos: 1,
      aspectRatio: '16:9',
      resolution: '1080p'
    }
  });

  while (!operation.done) {
    await new Promise(resolve => setTimeout(resolve, 10000));
    operation = await ai.operations.getVideosOperation({ operation: operation });
  }

  const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
  if (!downloadLink) throw new Error("Video generation failed: No download link provided");

  try {
    const apiKey = getGeminiApiKey();
    const response = await fetch(`${downloadLink}&key=${apiKey}`);
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Failed to download generated video: ${response.status} ${errText}`);
    }
    return await response.blob();
  } catch (error: any) {
    console.error("Video Download Error:", error);
    throw error;
  }
};

/**
 * Генерація ембеддінга для тексту (Semantic Search)
 */
export const generateEmbedding = async (text: string): Promise<number[]> => {
  const ai = getAI();
  try {
    const result = await ai.models.embedContent({
      model: "text-embedding-004",
      contents: [{ parts: [{ text }] }]
    });

    if (!result.embeddings || result.embeddings.length === 0) {
      throw new Error("No embeddings returned from Gemini");
    }

    return result.embeddings[0].values || [];
  } catch (error) {
    console.error("Error generating embedding:", error);
    return []; // Return empty array or handle error as needed
  }
};

/**
 * AI пропозиція тегів для контенту
 */
export const suggestTags = async (content: string): Promise<string[]> => {
  const ai = getAI();
  const prompt = `
    Analyze the following content and suggest 3-5 relevant shorthand tags (single words or short phrases).
    The context is Beauty Industry (Lash/Brow).
    
    CONTENT:
    ${content}
    
    Output ONLY a JSON array of strings.
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-2.0-flash-exp',
    contents: [{ role: 'user', parts: [{ text: prompt }] }]
  });

  const text = response.text || '';

  try {
    // Clean up potential markdown blocks
    const cleanJson = text.replace(/```json|```/g, '').trim();
    return JSON.parse(cleanJson);
  } catch (e) {
    console.error("Failed to parse suggested tags:", e);
    return [];
  }
};

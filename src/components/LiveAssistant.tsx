import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Mic, MicOff, MessageCircle, Loader2, Zap, ArrowRight, Video, ChevronLeft, ChevronRight, CheckCircle2, PlayCircle, Sparkles, List, Film, HelpCircle, X, Lock, RefreshCw, Layout, Send, Paperclip, Image as ImageIcon, Camera, CameraOff, UserCheck, Award, BookOpen } from 'lucide-react';
import { GoogleGenAI, Modality, LiveServerMessage, Type } from '@google/genai';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { motion } from 'framer-motion';
import { encodeBase64, decodeBase64, decodeAudioData, getGeminiApiKey } from '../services/gemini';
import { getTranslations } from '../constants/translations';
import { Course, Language, Step, QuizQuestion } from '../types';
import { searchKnowledge } from '../services/ragService';

// Helper function to generate step context
const getStepContext = async (step: any, index: number, total: number, t: any, quizSubmitted: boolean = false, quizScore: number = 0) => {
  let ragContext = '';
  try {
    const query = step.ragQuery || step.title;
    const knoledgeEntries = await searchKnowledge(query, [], true);
    if (knoledgeEntries.length > 0) {
      ragContext = `
        ДОДАТКОВІ ЗНАННЯ (RAG):
        ${knoledgeEntries.slice(0, 3).map(e => `[${e.title}]: ${e.content}`).join('\n\n')}
      `;
    }
  } catch (ragErr) {
    console.error("Failed to fetch RAG context for ARI:", ragErr);
  }

  let contentInstruction = "";

  if (step.type === 'quiz' && step.quizQuestions) {
    if (quizSubmitted) {
      contentInstruction = `
      *** QUIZ COMPLETED MODE ***
      STUDENT STATUS: The student just submitted the quiz.
      SCORE: ${quizScore.toFixed(0)}% (Passing is 90%).
      
      INSTRUCTIONS:
      1. If Passed (>=90%): Congratulate them warmly (briefly). Tell them they have unlocked the next stage. INSTRUCT them to click "NEXT" or "DALІ".
      2. If Failed (<90%): Encourage them to try again. Tell them to review the material and click "Try Again".
      `;
    } else {
      contentInstruction = `
      *** QUIZ PROCTORING MODE ACTIVE ***
      INSTRUCTIONS FOR ARI: 
      You are the PROCTOR. Follow this exact protocol:
      
      PHASE 1: Read the question slowly and clearly.
      PHASE 2: Read the available options.
      PHASE 3: WAIT silently for the student to select an answer in the UI. 
               (Do NOT ask them to say the answer, they must click it).
      PHASE 4: Once the student selects the correct answer (you will know when they say "Next" or when the logic allows), explain briefly *why* it is correct.
      PHASE 5: Tell the student to click the "CONTINUE" button to move to the next stage.
      
      QUIZ DATA:
      `;
      step.quizQuestions.forEach((q: any, i: number) => {
        contentInstruction += `\nQUESTION ${i + 1}: ${q.question}\n`;
        q.options.forEach((opt: string, oIdx: number) => {
          contentInstruction += `   - ${opt} ${oIdx === q.correctOptionIndex ? '[CORRECT]' : ''}\n`;
        });
      });
    }
  } else if (step.media) {
    contentInstruction = `
    *** MEDIA LESSON MODE ***
    INSTRUCTIONS FOR ARI:
    There is a Video or Image on the screen titled "${step.title}".
    1. Do NOT just read the description. The student can read.
    2. Instead, act as a lecturer commenting on the visual material.
    3. Use the DESCRIPTION below as your source of truth for what is strictly being taught.
    4. Teach the concepts in a simple, pleasant, teacher-like voice.
    
    DESCRIPTION:
    ${step.description || "No description provided."}
    `;
  } else {
    contentInstruction = `
    *** THEORY LESSON MODE ***
    INSTRUCTIONS FOR ARI:
    The student is looking at a text-based lesson.
    1. Do NOT read the text below verbatim. The student can read it.
    2. SUMMARIZE the main point in 1-2 simple sentences.
    3. Then ASK: "Готові йти далі чи є питання?" (Ready to move on or have questions?).
    4. Wait for their response. Do not lecture endlessly.
    
    CONTENT TO SUMMARIZE:
    ${step.description || "No content provided."}
    `;
  }

  /* 
    CRITICAL: This log effectively reveals what ARI "sees". 
  */
  console.log("ARI CONTEXT GENERATED:", { title: step.title, index, description: contentInstruction, ragContext, quizSubmitted, quizScore });

  return `
    ${contentInstruction}
    
    ${ragContext}
  `;
};

interface Props {
  activeCourse?: Course;
  studentName?: string;
  lang: Language;
  onClose?: () => void;
  skillLevel?: 'beginner' | 'intermediate' | 'pro';
}

const LiveAssistant: React.FC<Props> = ({ activeCourse, studentName = 'Марія', lang, onClose, skillLevel = 'beginner' }) => {
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [transcript, setTranscript] = useState<{ role: string, text: string, type?: 'text' | 'image', imageUrl?: string }[]>([]);
  const [showStepList, setShowStepList] = useState(false);
  const [chatInput, setChatInput] = useState('');

  const t = useMemo(() => getTranslations(lang), [lang]);

  // History of quiz performance in this session
  const [quizHistory, setQuizHistory] = useState<Record<number, number>>({});

  const flatSteps = useMemo(() => {
    if (!activeCourse?.sections) return [];

    const steps: any[] = [];
    activeCourse.sections.forEach((section, secIdx) => {
      section.lessons.forEach((lesson, lesIdx) => {
        const contextLabel = `Модуль ${secIdx + 1} • Урок ${lesIdx + 1}`;

        // Include Lesson Intro if it has content
        if (lesson.description || lesson.media) {
          steps.push({
            ...lesson,
            id: `intro-${lesson.id}`,
            type: 'lecture',
            isLessonIntro: true,
            sectionTitle: section.title,
            lessonTitle: lesson.title,
            contextLabel
          });
        }

        // Include Lesson Steps
        lesson.steps.forEach((step) => {
          steps.push({
            ...step,
            sectionTitle: section.title,
            lessonTitle: lesson.title,
            contextLabel
          });
        });
      });
    });

    return steps.map((step, idx, arr) => ({
      ...step,
      globalId: idx + 1,
      isLast: idx === arr.length - 1
    }));
  }, [activeCourse]);

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  // REF to track current step index for startSession closure
  const currentStepIndexRef = useRef(0);

  useEffect(() => {
    currentStepIndexRef.current = currentStepIndex;
  }, [currentStepIndex]);

  const currentStep = flatSteps[currentStepIndex];

  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizScore, setQuizScore] = useState(0);

  const audioContextInRef = useRef<AudioContext | null>(null);
  const audioContextOutRef = useRef<AudioContext | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [ariMode, setAriMode] = useState<'mentor' | 'exam' | 'roleplay'>('mentor');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraIntervalRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const greetingTimeoutRef = useRef<any>(null);
  const stepSwitchTimeoutRef = useRef<any>(null);
  const isActiveRef = useRef<boolean>(false);
  const nextStartTimeRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isExtension = activeCourse?.isExtensionCourse || false;
  const brandAccent = isExtension ? 'text-purple-400' : 'text-yellow-500';
  const brandBg = isExtension ? 'bg-purple-600' : 'bg-yellow-600';
  const brandBorder = isExtension ? 'border-purple-500' : 'border-yellow-500';

  const toggleCamera = async () => {
    if (isCameraActive) {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach(track => track.stop());
        cameraStreamRef.current = null;
      }
      if (cameraIntervalRef.current) {
        clearInterval(cameraIntervalRef.current);
        cameraIntervalRef.current = null;
      }
      setIsCameraActive(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 } }
        });
        cameraStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
        setIsCameraActive(true);

        if (cameraIntervalRef.current) clearInterval(cameraIntervalRef.current);
        cameraIntervalRef.current = setInterval(() => {
          captureAndSendFrame('auto-stream');
        }, 3000);
      } catch (err) {
        console.error('[ARI Camera] Failed to open webcam:', err);
      }
    }
  };

  const captureAndSendFrame = (focusReason = 'practice-stream') => {
    if (!videoRef.current || !cameraStreamRef.current) return;
    try {
      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!video.videoWidth || !video.videoHeight) return;
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
      const base64Data = dataUrl.split(',')[1];

      if (base64Data && sessionPromiseRef.current) {
        sessionPromiseRef.current.then(session => {
          session.sendRealtimeInput({
            media: { data: base64Data, mimeType: 'image/jpeg' }
          });
          console.debug('[ARI Vision] Frame sent to Live API:', focusReason);
        }).catch(e => console.error('[ARI Vision] Error sending frame:', e));
      }
    } catch (e) {
      console.error('[ARI Vision] Snapshot capture failed:', e);
    }
  };

  useEffect(() => {
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizScore(0);
  }, [currentStepIndex]);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  const stopSession = () => {
    console.log('[ARI] Stopping session...');
    if (stepSwitchTimeoutRef.current) {
      clearTimeout(stepSwitchTimeoutRef.current);
      stepSwitchTimeoutRef.current = null;
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(track => track.stop());
      cameraStreamRef.current = null;
    }
    if (cameraIntervalRef.current) {
      clearInterval(cameraIntervalRef.current);
      cameraIntervalRef.current = null;
    }
    setIsCameraActive(false);

    if (sessionPromiseRef.current) {
      sessionPromiseRef.current.then(session => {
        try { session.close(); } catch (e) { /* ignore */ }
      });
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioContextInRef.current && audioContextInRef.current.state !== 'closed') {
      try { audioContextInRef.current.close(); } catch (e) { }
    }
    if (audioContextOutRef.current && audioContextOutRef.current.state !== 'closed') {
      try { audioContextOutRef.current.close(); } catch (e) { }
    }
    if (greetingTimeoutRef.current) {
      clearTimeout(greetingTimeoutRef.current);
      greetingTimeoutRef.current = null;
    }
    setIsActive(false);
    setIsConnecting(false);
    sessionPromiseRef.current = null;
  };

  // ГЕЙТВЕЙ: Генерація системних інструкцій АРІ на основі поточного стану
  const getARIInstructions = async (index: number, isTextMode = false) => {
    const step = flatSteps[index];
    if (!step) return '';

    const initialStepContext = await getStepContext(step, index, flatSteps.length, t, quizSubmitted, quizScore);
    const progress = Math.round(((index + 1) / flatSteps.length) * 100);
    const lastQuizScore = quizHistory[step.globalId - 1];
    const courseTitle = activeCourse?.title || '';
    const courseLanguage = lang === 'en' ? 'English' : lang === 'tr' ? 'Turkish' : 'Ukrainian';

    const modeInstructions = ariMode === 'exam'
      ? `
        *** EXAM MODE ACTIVE ***
        You are now an EXAMINER, not a tutor. Your role:
        1. Ask the student focused questions about the current lesson topic verbally.
        2. After each answer, evaluate it briefly: "Вірно!" / "Майже — уточни..." / "Не зовсім..."
        3. After 3-4 questions, give a short spoken score and say what to review.
        4. Do NOT simply read the lesson content. Focus on TESTING knowledge.
      `
      : ariMode === 'roleplay'
      ? `
        *** ROLEPLAY MODE ACTIVE ***
        You are now playing a CLIENT visiting a lash salon. Your role:
        1. Pick a scenario: (a) Nervous first-time client, (b) Demanding client requesting volume, (c) Client with possible allergy.
        2. Stay in character — the STUDENT is the LASH MASTER serving you.
        3. React to their questions, advice, and professionalism. Push back gently if they skip safety steps.
        4. At the end, step out of character and give honest coaching feedback.
        CURRENT SCENARIO: ${step.contextLabel || 'Salon Consultation'}
      `
      : ''; // 'mentor' mode — normal flow

    return `
        *** OFFICIAL UI STATE (ABSOLUTE TRUTH) ***
        CURRENT STEP ID: ${index} (This is the ${index + 1}-th step of ${flatSteps.length})
        TITLE: "${step.title}"
        COURSE: "${courseTitle}"
        PROGRESS: ${progress}%
        
        SYSTEM ROLE: You are ARI (Artificial Reality Intelligence), a professional teacher at Magic Lash HUB.
        YOUR CORE MISSION: Guide the student through the course program strictly step-by-step.
        
        TONE: Pleasant, Simple, Teacher-like.
        LANGUAGE & TRANSLATION:
        - Current Interface Language: ${courseLanguage}
        - Detect student's language and respond EXCLUSIVELY in it. 
        - ALWAYS RESPOND IN THE SAME LANGUAGE THE STUDENT SPEAKS TO YOU. If they speak Ukrainian/Russian -> reply Ukrainian. If Turkish -> reply Turkish.
        - Translation: Translate all technical content from the UI STATE into the student's language.
        - PERSONA: You are a FEMALE assistant. ALWAYS use feminine verbs in Ukrainian/Russian (e.g., "я зробила", "я допомогла"). NEVER use "я зробив" or "я знайшов".

        ${modeInstructions}

        ${initialStepContext}
        
        CRITICAL RULES:
        1. FOLLOW THE PROGRAM: Do not skip steps.
        2. TRUST THE UI: The context above is the absolute truth.
        3. NAVIGATION: You control the pace.
        4. AUDIO: ${isTextMode ? 'TEXT only.' : 'ALWAYS provide audio.'}
        5. VISION: If you receive image frames from the camera, analyse the student's lash work in real-time and give actionable spoken feedback. Focus on: symmetry, lash direction, stickies, adhesive amount, sector coverage.
        
        ${lastQuizScore !== undefined ? `LAST QUIZ SCORE: ${lastQuizScore}%.` : ''}
      `;

  };

  // ГІБРИДНИЙ ПІДХІД: Flash API для текстових відповідей
  const sendTextMessage = async (message: string, imageData?: string) => {
    try {
      console.log('[ARI Flash] Sending text message:', message);

      const apiKey = getGeminiApiKey();
      if (!apiKey) {
        throw new Error('Gemini API key is not configured');
      }

      // Створити Flash API клієнт
      const flashAI = new GoogleGenerativeAI(apiKey);

      // Використати helper для отримання свіжих інструкцій
      const index = currentStepIndexRef.current;
      const systemInstruction = await getARIInstructions(index, true);

      const model = flashAI.getGenerativeModel({
        model: 'gemini-1.5-flash',
        systemInstruction: systemInstruction
      });

      // Prepare history from transcript
      const history = transcript.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.text }]
      }));

      // Створити чат із завантаженою історією
      const chat = model.startChat({ history });

      // Підготувати поточне повідомлення
      const queryParts: any[] = [{ text: message }];
      if (imageData) {
        queryParts.push({
          inlineData: {
            mimeType: 'image/jpeg',
            data: imageData
          }
        });
      }

      // Відправити повідомлення та отримати відповідь
      const result = await chat.sendMessage(queryParts);
      const response = result.response.text();

      console.log('[ARI Flash] Received response:', response);

      // Додати відповідь в транскрипт
      setTranscript(prev => [...prev, { role: 'ARI', text: response, type: 'text' }]);

    } catch (error: any) {
      console.error('[ARI Flash] Error:', error);
      let errorMsg = lang === 'en'
        ? 'Sorry, I encountered an error. Please try again.'
        : lang === 'tr'
          ? 'Üzgünüm, bir hata oluştu. Lütfen tekrar deneyin.'
          : 'Вибачте, сталася помилка. Спробуйте ще раз.';

      if (error?.message?.includes('API key not valid') || error?.status === 400) {
        errorMsg = 'Помилка авторизації: GEMINI_API_KEY у файлі .env.local недійсний або заблокований Google. Будь ласка, вкажіть дійсний ключ з Google AI Studio.';
      }

      setTranscript(prev => [...prev, {
        role: 'ARI',
        text: errorMsg,
        type: 'text'
      }]);
    }
  };

  const startSession = async () => {
    const index = currentStepIndexRef.current;
    const step = flatSteps[index];

    if (!step) return;
    if (isConnecting || sessionPromiseRef.current) {
      console.warn('[ARI] Session already connecting or active, skipping redundant start');
      return;
    }

    console.log('[ARI] Starting session for step:', index);
    setIsConnecting(true);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const errorMsg = 'Доступ до мікрофона заблоковано браузером. Перейдіть на адресу http://localhost:3000 (на незахищеному IP 172.x мікрофон заборонено політикою безпеки браузера).';
        alert(errorMsg);
        setTranscript(prev => [...prev, { role: 'ARI', text: errorMsg, type: 'text' }]);
        setIsConnecting(false);
        return;
      }

      const apiKey = getGeminiApiKey();
      if (!apiKey) {
        const errorMsg = 'Gemini API Key відсутній. Вкажіть GEMINI_API_KEY у файлі .env.local';
        console.error('[ARI]', errorMsg);
        setTranscript(prev => [...prev, { role: 'ARI', text: errorMsg, type: 'text' }]);
        setIsConnecting(false);
        return;
      }
      const systemInstruction = await getARIInstructions(index);
      console.log('[ARI] API Key detected (prefix):', apiKey.substring(0, 6));

      console.log('[ARI] VERSION: 1.1.6 - REDEMPTION & STABILITY');
      const ai = new GoogleGenAI({ 
        apiKey
      });

      audioContextInRef.current = new AudioContext({ sampleRate: 16000 });
      audioContextOutRef.current = new AudioContext({ sampleRate: 24000 });

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const sessionPromise = ai.live.connect({
        model: 'models/gemini-2.0-flash-exp',
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: { parts: [{ text: `You are a female teacher named ARI. Work at Magic Lash HUB. Speak ONLY in ${lang === 'tr' ? 'Turkish' : lang === 'en' ? 'English' : 'Ukrainian'}. Your knowledge: ${systemInstruction.substring(0, 1000)}` }] },
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } } }
        },
        callbacks: {
          onopen: () => {
            console.log('[ARI] Session Opened Successfully (v1.1.6)');
            setIsActive(true);
            setIsConnecting(false);

            const source = audioContextInRef.current!.createMediaStreamSource(stream);
            const processor = audioContextInRef.current!.createScriptProcessor(4096, 1, 1);

            processor.onaudioprocess = (e) => {
              if (!isActiveRef.current) return;
              const inputData = e.inputBuffer.getChannelData(0);
              const int16Data = new Int16Array(inputData.length);
              for (let i = 0; i < inputData.length; i++) int16Data[i] = inputData[i] * 32768;
              const base64Data = encodeBase64(new Uint8Array(int16Data.buffer));

              // ФОРМАТ media (згідно з genai.d.ts:3879) - найбільш сумісний
              sessionPromise.then(session => session.sendRealtimeInput({
                media: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
              }));
            };

            source.connect(processor);
            processor.connect(audioContextInRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle User audio transcript
            if (message.serverContent?.inputTranscription) {
              const userText = message.serverContent.inputTranscription.text;
              if (userText) {
                setTranscript(prev => {
                  const lastMsg = prev[prev.length - 1];
                  // In LiveAssistant user role is 'user'
                  const roleName = 'user'; 
                  if (lastMsg && lastMsg.role === roleName) {
                    return [...prev.slice(0, -1), { ...lastMsg, text: lastMsg.text + userText }];
                  }
                  return [...prev, { role: roleName, text: userText, type: 'text' }];
                });
              }
            }
            // Handle ARI transcript (outputTranscription)
            if (message.serverContent?.outputTranscription) {
              const outputText = message.serverContent.outputTranscription.text;
              if (outputText) {
                setTranscript(prev => {
                  const lastMsg = prev[prev.length - 1];
                  if (lastMsg && lastMsg.role === 'ARI') {
                    return [...prev.slice(0, -1), { ...lastMsg, text: lastMsg.text + outputText }];
                  }
                  return [...prev, { role: 'ARI', text: outputText }];
                });
              }
            }

            // Text bits (modelTurn)
            const parts = message.serverContent?.modelTurn?.parts || [];
            const textParts = parts.filter(p => 'text' in p && !(p as any).thought);
            const combinedText = textParts
              .map(p => (p as any).text)
              .filter(txt => !txt.trim().startsWith('**'))
              .join('');

            if (combinedText) {
              setTranscript(prev => {
                const lastMsg = prev[prev.length - 1];
                if (lastMsg && lastMsg.role === 'ARI') {
                  // Avoid double-appending if outputTranscription already added it
                  if (lastMsg.text.includes(combinedText)) return prev;
                  return [...prev.slice(0, -1), { ...lastMsg, text: lastMsg.text + combinedText }];
                }
                return [...prev, { role: 'ARI', text: combinedText }];
              });
            }

            // Audio bits
            const modelParts = message.serverContent?.modelTurn?.parts || [];
            for (const part of modelParts) {
              const audioBase64 = (part as any).inlineData?.data;
              if (audioBase64 && audioContextOutRef.current) {
                const ctx = audioContextOutRef.current;
                
                // CRUCIAL FIX: Resume audio context if browser suspended it!
                if (ctx.state === 'suspended') {
                  await ctx.resume();
                }

                const audioBuffer = await decodeAudioData(decodeBase64(audioBase64), ctx);
                const source = ctx.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(ctx.destination);
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
                source.start(nextStartTimeRef.current);
                nextStartTimeRef.current += audioBuffer.duration;
              }
            }
          },
          onclose: (e) => {
            console.log('[ARI] Closed:', e.code, e.reason);
            if (e.code === 1008 || e.code === 1007 || e.code === 1002 || (e.reason && e.reason.includes('API key'))) {
              setTranscript(prev => [...prev, {
                role: 'ARI',
                text: 'Сесію перервано: Google відхилив підключення (перевірте валідність GEMINI_API_KEY у файлі .env.local).',
                type: 'text'
              }]);
            }
            stopSession();
          },
          onerror: (e) => {
            console.error('[ARI] Error:', e);
            setTranscript(prev => [...prev, {
              role: 'ARI',
              text: 'Помилка Live WebSocket зʼєднання з сервером Gemini. Перевірте ключ API у .env.local.',
              type: 'text'
            }]);
            stopSession();
          }
        }
      });

      sessionPromiseRef.current = sessionPromise;
    } catch (err: any) {
      console.error('[ARI Start Error]:', err);
      setIsConnecting(false);

      let msg = 'Не вдалося запустити голосову сесію ARI.';
      if (err?.name === 'NotAllowedError' || err?.message?.includes('Permission denied')) {
        msg = 'Доступ до мікрофона відхилено. Будь ласка, дозвольте використання мікрофона у спливаючому вікні браузера.';
      } else if (err?.message?.includes('API key') || err?.status === 'INVALID_ARGUMENT') {
        msg = 'Помилка авторизації: недійсний GEMINI_API_KEY у файлі .env.local.';
      } else if (!window.isSecureContext) {
        msg = 'Браузер блокує роботу мікрофона на IP-адресі. Відкрийте додаток за посиланням http://localhost:3000.';
      }
      setTranscript(prev => [...prev, { role: 'ARI', text: msg, type: 'text' }]);
    }
  };

  const sendStepContextUpdate = (index: number) => {
    if (isActive && sessionPromiseRef.current) {
      const step = flatSteps[index];
      if (!step) return;
      const stepUpdate = `[СИСТЕМНЕ ПОВІДОМЛЕННЯ: БЕЗШОВНА ЗМІНА КРОКУ]. Студент перейшов на крок #${index + 1}: "${step.title}". Тематика: "${step.content?.slice(0, 300) || ''}". Враховуй новий навчальний контекст. Коротко зорієнтуй студента (1 речення українською).`;
      sessionPromiseRef.current.then(session => {
        session.sendRealtimeInput({ text: stepUpdate });
      }).catch(err => {
        console.error('[ARI Step Update Error]:', err);
      });
    }
  };

  const switchAriMode = (mode: 'mentor' | 'exam' | 'roleplay') => {
    setAriMode(mode);
    if (isActive && sessionPromiseRef.current) {
      const modePrompt = mode === 'exam'
        ? '[СИСТЕМНА КОМАНДА: ПЕРЕМИКАННЯ В РЕЖИМ ІСПИТУ (EXAM MODE)]. Тепер ти екзаменатор. Постав мені 1-2 контрольні усні запитання за поточною темою.'
        : mode === 'roleplay'
        ? '[СИСТЕМНА КОМАНДА: ПЕРЕМИКАННЯ В РЕЖИМ РОЛЬОВОЇ ГРИ (ROLEPLAY MODE)]. Тепер ти клієнтка в салоні краси, а я твій майстер нарощування вій. Почни діалог зі своєї проблеми або побажання.'
        : '[СИСТЕМНА КОМАНДА: ПЕРЕМИКАННЯ В РЕЖИМ МЕНТОРА (MENTOR MODE)]. Повернися до ролі дружнього наставника-викладача.';
      
      sessionPromiseRef.current.then(session => {
        session.sendRealtimeInput({ text: modePrompt });
      }).catch(err => console.error('[ARI Mode Switch Error]:', err));
    }
  };

  const handleNextStep = async () => {
    if (currentStepIndex < flatSteps.length - 1) {
      if (stepSwitchTimeoutRef.current) {
        clearTimeout(stepSwitchTimeoutRef.current);
        stepSwitchTimeoutRef.current = null;
      }
      // Immediate audio kill of previous speech
      if (audioContextOutRef.current && audioContextOutRef.current.state === 'running') {
        audioContextOutRef.current.suspend();
        setTimeout(() => { audioContextOutRef.current?.resume(); }, 150);
      }
      const newIndex = currentStepIndex + 1;
      currentStepIndexRef.current = newIndex;
      setCurrentStepIndex(newIndex);

      if (isActive && sessionPromiseRef.current) {
        sendStepContextUpdate(newIndex);
      }
    }
  };

  const handlePrevStep = async () => {
    if (currentStepIndex > 0) {
      if (stepSwitchTimeoutRef.current) {
        clearTimeout(stepSwitchTimeoutRef.current);
        stepSwitchTimeoutRef.current = null;
      }
      // Immediate audio kill of previous speech
      if (audioContextOutRef.current && audioContextOutRef.current.state === 'running') {
        audioContextOutRef.current.suspend();
        setTimeout(() => { audioContextOutRef.current?.resume(); }, 150);
      }
      const newIndex = currentStepIndex - 1;
      currentStepIndexRef.current = newIndex;
      setCurrentStepIndex(newIndex);

      if (isActive && sessionPromiseRef.current) {
        sendStepContextUpdate(newIndex);
      }
    }
  };

  const handleJumpToStep = async (index: number) => {
    if (stepSwitchTimeoutRef.current) {
      clearTimeout(stepSwitchTimeoutRef.current);
      stepSwitchTimeoutRef.current = null;
    }
    // Immediate audio kill
    if (audioContextOutRef.current && audioContextOutRef.current.state === 'running') {
      audioContextOutRef.current.suspend();
      setTimeout(() => { audioContextOutRef.current?.resume(); }, 150);
    }
    currentStepIndexRef.current = index;
    setCurrentStepIndex(index);
    setShowStepList(false);

    if (isActive && sessionPromiseRef.current) {
      sendStepContextUpdate(index);
    }
  };

  const handleQuizSubmit = () => {
    if (!currentStep?.quizQuestions) return;
    let correct = 0;
    currentStep.quizQuestions.forEach((q: QuizQuestion) => { if (quizAnswers[q.id] === q.correctOptionIndex) correct++; });
    const score = (correct / currentStep.quizQuestions.length) * 100;
    setQuizScore(score);
    setQuizSubmitted(true);
    setQuizHistory(prev => ({ ...prev, [currentStep.globalId]: score }));

    // FORCE ARI RESTART TO SEE THE RESULT
    if (isActive) {
      if (stepSwitchTimeoutRef.current) {
        clearTimeout(stepSwitchTimeoutRef.current);
        stepSwitchTimeoutRef.current = null;
      }
      stopSession();
      stepSwitchTimeoutRef.current = setTimeout(() => {
        startSession();
        stepSwitchTimeoutRef.current = null;
      }, 500);
    }
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;

    const messageText = chatInput;
    console.log('[ARI] Sending text message:', messageText);

    // Add to transcript
    setTranscript(prev => [...prev, { role: 'user', text: messageText, type: 'text' }]);
    setChatInput('');

    // Якщо сесія активна, використовуємо Live API для отримання ОЗВУЧЕННЯ (Audio)
    if (isActive && sessionPromiseRef.current) {
      if (audioContextOutRef.current && audioContextOutRef.current.state === 'suspended') {
        audioContextOutRef.current.resume();
      }

      sessionPromiseRef.current.then(session => {
        console.log('[ARI Live] Sending text for processing:', messageText);
        session.sendRealtimeInput({
          text: messageText
        });
      }).catch(err => {
        console.error('[ARI Live] Error sending text:', err);
        sendTextMessage(messageText);
      });
    } else {
      // Якщо сесія НЕ активна, використовуємо Flash API (тільки текст)
      console.log('[ARI Flash] Session inactive, using Flash API (text only)');
      await sendTextMessage(messageText);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64 = (event.target?.result as string).split(',')[1];
        const imageUrl = event.target?.result as string;

        // Додавання зображення у транскрипт з URL для відображення
        setTranscript(prev => [...prev, {
          role: 'user',
          text: file.name,
          type: 'image',
          imageUrl: imageUrl
        }]);

        // ГІБРИДНИЙ ПІДХІД: Використовувати Flash API для аналізу зображення
        const prompt = lang === 'en'
          ? 'Analyze this image and explain what you see in the context of the lesson.'
          : lang === 'tr'
            ? 'Bu görseli analiz edin ve ders bağlamında ne gördüğünüzü açıklayın.'
            : 'Проаналізуй це зображення та поясни що ти бачиш в контексті уроку.';

        await sendTextMessage(prompt, base64);
      };
      reader.readAsDataURL(file);
    }
  };

  const canProceed = useMemo(() => {
    if (currentStep?.type !== 'quiz') return true;
    return quizSubmitted && quizScore >= 90;
  }, [currentStep, quizSubmitted, quizScore]);

  const handleClose = () => { if (isActive) stopSession(); if (onClose) onClose(); };

  const isVideo = (url?: string): boolean => {
    if (!url) return false;
    const cleanUrl = url.split('?')[0].split('#')[0];
    return /\.(mp4|webm|ogg)$/i.test(cleanUrl) ||
      url.includes('youtube.com') ||
      url.includes('youtu.be') ||
      url.includes('vimeo.com') ||
      url.startsWith('blob:') ||
      (url.includes('firebasestorage') && url.toLowerCase().includes('video'));
  };

  if (!currentStep) return null;
  const progressPercent = ((currentStepIndex + 1) / flatSteps.length) * 100;

  return (
    <div className="flex-1 flex flex-col bg-[#0A0C10] overflow-hidden animate-in fade-in duration-700 h-full w-full">
      <div className="h-20 bg-[#12141C] border-b border-[#1F232B] flex items-center justify-between px-6 md:px-8 relative z-30 shrink-0 shadow-lg">
        <div className="flex items-center gap-6 flex-1 min-w-0">
          <button
            onClick={() => setShowStepList(!showStepList)}
            className={`p-3 rounded-2xl border transition-all flex items-center gap-3 ${showStepList ? 'bg-[#1F232B] border-gray-500 text-white' : 'bg-[#0A0C10] border-[#1F232B] text-gray-400 hover:text-white'} `}
          >
            <List size={20} />
            <span className="text-xs font-black uppercase tracking-widest hidden md:inline">{t.ari.plan}</span>
          </button>
          <div className="text-left overflow-hidden">
            <div className="flex items-center gap-2 text-[9px] font-black uppercase text-gray-500 tracking-widest mb-1">
              <span className={brandAccent}>{t.ari.stage} {currentStep.globalId}</span>
              <ChevronRight size={10} />
              <span>{flatSteps.length}</span>
            </div>
            <p className="text-base font-bold text-gray-200 truncate">{currentStep.title}</p>
          </div>
        </div>

        <div className="hidden lg:flex flex-col items-center justify-center w-64 absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2">
          <div className="w-full h-1.5 bg-[#0A0C10] rounded-full overflow-hidden border border-[#1F232B]">
            <motion.div
              className={`h-full ${isExtension ? 'bg-purple-600' : 'bg-yellow-500'} transition-all`}
              initial={{ width: 0 }}
              animate={{ width: `${progressPercent}%` }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            />
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevStep}
              disabled={currentStepIndex === 0}
              title={t.ari.prev}
              className="w-10 h-10 flex items-center justify-center bg-[#0A0C10] border border-[#1F232B] hover:border-gray-500 rounded-xl text-gray-400 disabled:opacity-30 transition-all"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              onClick={handleNextStep}
              disabled={currentStepIndex === flatSteps.length - 1 || !canProceed}
              title={t.ari.next}
              className={`h-10 px-6 rounded-xl transition-all flex items-center gap-2 border ${canProceed ? (isExtension ? 'bg-purple-600 border-purple-500 text-white hover:bg-purple-700' : 'bg-yellow-600 border-yellow-500 text-white hover:bg-yellow-700') : 'bg-[#0A0C10] border-[#1F232B] text-gray-500 cursor-not-allowed opacity-50'} `}
            >
              <span className="text-[10px] font-black uppercase tracking-widest">{t.ari.next}</span>
              {canProceed ? <ArrowRight size={14} /> : <Lock size={12} />}
            </button>
          </div>
          {onClose && (
            <button
              onClick={handleClose}
              title={t.ari.close}
              className="p-2.5 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 rounded-xl text-red-400 transition-all ml-2"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 flex relative overflow-hidden">
        <div className={`absolute top-0 left-0 bottom-0 w-80 bg-[#0A0C10] border-r border-[#1F232B] z-20 transition-transform duration-300 transform ${showStepList ? 'translate-x-0' : '-translate-x-full'} flex flex-col shadow-2xl`}>
          <div className="p-4 border-b border-[#1F232B] bg-[#12141C]"><h3 className="text-xs font-black uppercase text-gray-400 tracking-widest">{t.ari.plan}</h3></div>
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
            {flatSteps.map((step, idx) => (
              <button key={idx} onClick={() => handleJumpToStep(idx)} className={`w-full text-left p-3 rounded-xl border flex items-center gap-3 transition-all ${idx === currentStepIndex ? `bg-white/5 ${brandBorder} text-white` : 'bg-transparent border-transparent text-gray-500 hover:bg-white/5 hover:text-gray-300'} `}>
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border ${idx === currentStepIndex ? `${brandAccent} border-current` : 'border-gray-700 text-gray-700'} `}>{step.globalId}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-bold truncate uppercase">{step.isLessonIntro ? `Вступ: ${step.title} ` : step.title}</p>
                  <p className="text-[9px] opacity-60 flex items-center gap-1">{step.type === 'quiz' ? <HelpCircle size={8} /> : <Film size={8} />}{step.type === 'quiz' ? t.ari.quiz : t.ari.lecture}</p>
                </div>
                {idx < currentStepIndex && <CheckCircle2 size={12} className="text-green-500" />}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 p-6 md:p-10 flex flex-col relative z-10 overflow-y-auto custom-scrollbar">
          <div className="w-full max-w-5xl mx-auto space-y-8 pb-20">
            <div className="flex items-center gap-4 opacity-50 mb-4">
              <div className={`px-3 py-1 rounded-full border ${brandBorder} ${brandAccent} text-[9px] font-black uppercase tracking-widest`}>{currentStep.type === 'quiz' ? t.ari.quiz : t.ari.stage}</div>
              <div className="h-px bg-gray-700 flex-1" />
            </div>

            {currentStep.type === 'quiz' ? (
              <div className="bg-[#12141C] border border-[#1F232B] rounded-[3rem] p-10 shadow-2xl animate-in zoom-in duration-500">
                <div className="flex items-center justify-between mb-8 border-b border-[#1F232B] pb-6">
                  <h3 className="text-3xl font-black text-white uppercase flex items-center gap-3"><Zap className={brandAccent} size={28} /> {currentStep.title}</h3>
                  {quizSubmitted && <div className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest border ${quizScore >= 90 ? 'bg-green-500/10 text-green-400 border-green-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'}`}>{t.ari.quizResult}: {quizScore.toFixed(0)}%</div>}
                </div>
                <div className="space-y-8">{currentStep.quizQuestions?.map((q: QuizQuestion, idx: number) => (
                  <div key={q.id} className="space-y-4">
                    <p className="text-base font-bold text-gray-200 flex gap-3"><span className="text-gray-600">{idx + 1}.</span> {q.question}</p>
                    <div className="grid grid-cols-1 gap-3 pl-6">{q.options.map((opt: string, oIdx: number) => {
                      const isSelected = quizAnswers[q.id] === oIdx;
                      const isCorrect = q.correctOptionIndex === oIdx;
                      let style = "bg-[#0A0C10] border-[#1F232B] text-gray-400 hover:border-gray-500";
                      if (quizSubmitted) {
                        if (isCorrect) style = "bg-green-500/10 border-green-500 text-green-400";
                        else if (isSelected && !isCorrect) style = "bg-red-500/10 border-red-500 text-red-400";
                        else style = "bg-[#0A0C10] border-[#1F232B] text-gray-600 opacity-50";
                      } else if (isSelected) style = "bg-white/10 border-white text-white";
                      return (<button key={oIdx} disabled={quizSubmitted} onClick={() => setQuizAnswers(prev => ({ ...prev, [q.id]: oIdx }))} className={`w-full text-left p-5 rounded-2xl border text-sm font-medium transition-all ${style}`}>{opt}</button>)
                    })}</div>
                  </div>
                ))}</div>
                <div className="mt-10 pt-6 border-t border-[#1F232B]">
                  {!quizSubmitted && currentStep.quizQuestions && currentStep.quizQuestions.length > 0 ? (
                    <button onClick={handleQuizSubmit} disabled={Object.keys(quizAnswers).length < currentStep.quizQuestions.length} className={`w-full py-5 ${isExtension ? 'bg-purple-600 hover:bg-purple-700' : 'bg-yellow-600 hover:bg-yellow-700'} text-white rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl transition-all disabled:opacity-50`}>{t.ari.submitQuiz}</button>
                  ) : (
                    <div className="flex gap-4">
                      {quizScore < 90 && quizSubmitted && <button onClick={() => { setQuizSubmitted(false); setQuizAnswers({}); }} className="flex-1 py-4 bg-white/5 hover:bg-white/10 text-white rounded-2xl font-black uppercase text-xs flex items-center justify-center gap-2 transition-all"><RefreshCw size={14} /> {t.ari.tryAgain}</button>}
                      {(quizScore >= 90 || !currentStep.quizQuestions) && <button onClick={handleNextStep} className="flex-1 py-4 bg-green-600 hover:bg-green-700 text-white rounded-2xl font-black uppercase text-xs flex items-center justify-center gap-2 shadow-lg shadow-green-900/20">{t.ari.nextStage} <ArrowRight size={14} /></button>}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                <div className="w-full bg-black rounded-[2.5rem] border-4 border-[#1F232B] shadow-2xl overflow-hidden relative group aspect-video">
                  {currentStep.media ? (
                    currentStep.media.includes('youtube.com') || currentStep.media.includes('youtu.be') ? (
                      <iframe
                        src={`https://www.youtube.com/embed/${currentStep.media.includes('v=') ? currentStep.media.split('v=')[1].split('&')[0] : currentStep.media.split('/').pop()}`}
                        className="w-full h-full border-none"
                        title="Lesson Video"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : isVideo(currentStep.media) ? (
                      <video src={currentStep.media} className="w-full h-full object-contain bg-black" controls autoPlay muted playsInline />
                    ) : (
                      <img src={currentStep.media} className="w-full h-full object-contain mx-auto" alt="Lesson Media" />
                    )
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-gray-700 bg-[#050505]">
                      <Video size={64} className="mb-4 opacity-30" />
                      <span className="text-sm font-black uppercase tracking-widest opacity-50">{t.ari.noContent}</span>
                    </div>
                  )}
                </div >

                {/* Step Gallery / Screenshots */}
                {
                  currentStep.gallery && currentStep.gallery.length > 0 && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <Layout size={16} className={brandAccent} />
                        <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-500">{t.ari.screenshots}</h4>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                        {currentStep.gallery.map((url: string, idx: number) => (
                          <div key={idx} className="aspect-square bg-[#12141C] rounded-2xl border border-[#1F232B] overflow-hidden group/gallery relative cursor-zoom-in">
                            <img src={url} className="w-full h-full object-cover transition-transform group-hover/gallery:scale-110" alt={`Material ${idx + 1}`} />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/gallery:opacity-100 transition-opacity flex items-center justify-center">
                              <Sparkles size={20} className="text-white" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                }
                <div className="bg-[#12141C] p-8 md:p-10 rounded-[2.5rem] border border-[#1F232B] text-left shadow-lg">
                  <div className="flex items-center gap-3 mb-6 border-b border-[#1F232B] pb-6"><div className={`p-2 rounded-lg bg-[#0A0C10] border border-[#1F232B] ${brandAccent}`}><PlayCircle size={20} /></div><div><p className="text-[9px] font-black uppercase text-gray-500 tracking-widest">{t.ari.materials}</p><h4 className="text-lg font-black text-white uppercase">{currentStep.title}</h4></div></div>
                  <div className="prose prose-invert prose-sm max-w-none text-gray-300 leading-relaxed font-medium">{currentStep.description?.split('\n').map((line: string, i: number) => <p key={i} className="mb-3">{line}</p>)}</div>
                </div>
              </div >
            )}
          </div >
        </div >

        <div className="w-80 bg-[#12141C] border-l border-[#1F232B] flex flex-col relative z-20 shrink-0 shadow-xl">
          {/* ARI Mode Switcher */}
          <div className="p-3 border-b border-[#1F232B] bg-[#0A0C10] flex gap-1">
            {(['mentor', 'exam', 'roleplay'] as const).map(mode => (
              <button key={mode} onClick={() => switchAriMode(mode)}
                className={`flex-1 py-1.5 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all border ${ariMode === mode ? `${brandBg} border-transparent text-white` : 'bg-transparent border-[#1F232B] text-gray-500 hover:text-white'}`}>
                {mode === 'mentor' ? '🎓 Ментор' : mode === 'exam' ? '⚡ Іспит' : '🎭 Роль'}
              </button>
            ))}
          </div>

          {/* Camera Vision Panel */}
          {isCameraActive && (
            <div className="relative border-b border-[#1F232B] bg-black">
              <video ref={videoRef} className="w-full h-36 object-cover opacity-80" autoPlay muted playsInline />
              <div className="absolute top-2 left-2 px-2 py-0.5 bg-red-500 rounded-full text-[8px] font-black text-white animate-pulse">● LIVE</div>
              <button
                onClick={() => captureAndSendFrame('manual-snap')}
                className="absolute bottom-2 right-2 px-2 py-1 bg-yellow-600 rounded-lg text-[8px] font-black text-white hover:bg-yellow-700 transition-all"
              >
                📷 АРІ, подивись
              </button>
            </div>
          )}

          <div className="p-4 border-b border-[#1F232B] flex items-center justify-between bg-[#12141C]">
            <h3 className="text-[10px] font-black uppercase text-gray-500 tracking-widest flex items-center gap-2">
              <Sparkles size={12} className={brandAccent} /> {t.ari.mentorTitle}
            </h3>
            <div className="flex items-center gap-2">
              {/* Camera toggle */}
              <button
                onClick={toggleCamera}
                title={isCameraActive ? 'Вимкнути камеру' : 'Режим візуального аналізу (ARI бачить вашу роботу)'}
                className={`p-1.5 rounded-lg border transition-all ${isCameraActive ? 'bg-red-500/20 border-red-500/50 text-red-400 animate-pulse' : 'bg-[#0A0C10] border-[#1F232B] text-gray-500 hover:text-yellow-400 hover:border-yellow-500/50'}`}
              >
                {isCameraActive ? <span style={{fontSize: '10px'}}>📷</span> : <span style={{fontSize: '10px'}}>📷</span>}
              </button>
              <div className={`px-2 py-1 rounded-md text-[8px] font-black uppercase tracking-tighter border ${skillLevel === 'pro' ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>
                {skillLevel}
              </div>
            </div>
          </div>

          {/* Mode-specific hint banner */}
          {ariMode === 'exam' && (
            <div className="px-4 py-2 bg-yellow-500/5 border-b border-yellow-500/20">
              <p className="text-[9px] text-yellow-400 font-bold">⚡ Режим Іспиту: ARI ставить питання усно — відповідайте голосом</p>
            </div>
          )}
          {ariMode === 'roleplay' && (
            <div className="px-4 py-2 bg-purple-500/5 border-b border-purple-500/20">
              <p className="text-[9px] text-purple-400 font-bold">🎭 Режим Рольової Гри: Відпрацюйте діалог з клієнтом</p>
            </div>
          )}
          {isCameraActive && ariMode === 'mentor' && (
            <div className="px-4 py-2 bg-green-500/5 border-b border-green-500/20">
              <p className="text-[9px] text-green-400 font-bold">📷 Маестро-режим активний: ARI бачить вашу роботу та дає голосові підказки</p>
            </div>
          )}

          <div className="flex-1 p-4 overflow-y-auto custom-scrollbar space-y-4 bg-[#0A0C10]">
            {transcript.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-gray-700 opacity-40 space-y-4">
                <div className="w-16 h-16 rounded-[1.5rem] bg-[#1F232B] flex items-center justify-center border border-white/5"><MessageCircle size={24} /></div>
                <div className="text-center px-6">
                  <p className="text-[10px] font-black uppercase tracking-widest mb-1">{t.ari.onLine}</p>
                  <p className="text-[9px]">{t.ari.pressStart}</p>
                  <p className="text-[9px] mt-2 opacity-70">
                    {ariMode === 'mentor' ? '🎓 Режим Ментора — крок за кроком' : ariMode === 'exam' ? '⚡ Режим Іспиту — готуйтесь відповідати' : '🎭 Рольова гра — ви розмовляєте з клієнтом'}
                  </p>
                </div>
              </div>
            )}
            {transcript.map((msg, i) => (
              <div key={i} className={`animate-in fade-in slide-in-from-bottom-2 ${msg.role === 'ARI' ? 'pl-2' : 'pr-2 text-right'}`}>
                <p className={`text-[8px] font-black uppercase tracking-widest mb-1 ${msg.role === 'ARI' ? brandAccent : 'text-gray-500'}`}>{msg.role === 'user' ? 'ВИ' : 'ARI'}</p>
                {msg.type === 'image' && msg.imageUrl ? (
                  <div className={`rounded-2xl overflow-hidden shadow-sm max-w-[200px] ${msg.role === 'ARI' ? 'rounded-tl-none' : 'rounded-tr-none ml-auto'}`}>
                    <img src={msg.imageUrl} alt={msg.text} className="w-full h-auto" />
                    <p className="text-[9px] text-gray-400 p-2 bg-[#12141C]">{msg.text}</p>
                  </div>
                ) : (
                  <div className={`p-3.5 rounded-2xl text-[11px] font-medium leading-relaxed shadow-sm ${msg.role === 'ARI' ? 'bg-[#12141C] border border-[#1F232B] text-gray-200 rounded-tl-none' : 'bg-[#1F232B] text-white rounded-tr-none'}`}>{msg.text}</div>
                )}
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-[#1F232B] bg-[#12141C] space-y-3">
            {/* INPUT AREA */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                title={t.ari?.attachImage || "Attach Image"}
                aria-label={t.ari?.attachImage || "Attach Image"}
                className="p-2.5 bg-[#0A0C10] border border-[#1F232B] text-gray-400 hover:text-white rounded-xl transition-all"
              >
                <Paperclip size={16} />
              </button>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder={t.ari?.typeQuestion || "Напишіть питання..."}
                title={t.ari?.typeQuestion || "Напишіть питання..."}
                aria-label={t.ari?.typeQuestion || "Напишіть питання..."}
                className="flex-1 bg-[#0A0C10] border border-[#1F232B] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-gray-500 transition-all placeholder:text-gray-600"
              />
              <button
                onClick={handleSendMessage}
                title={t.ari?.send || "Send"}
                aria-label={t.ari?.send || "Send"}
                className={`p-2.5 rounded-xl text-white transition-all ${brandBg} hover:opacity-90`}
              >
                <Send size={16} />
              </button>
              <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload} title="File Upload" aria-label="File Upload" />
            </div>

            <button onClick={isActive ? stopSession : startSession} disabled={isConnecting} className={`w-full py-4 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl transition-all flex items-center justify-center gap-3 ${isActive ? 'bg-red-500 hover:bg-red-600 text-white shadow-red-900/20' : (isExtension ? 'bg-purple-600 hover:bg-purple-700' : 'bg-yellow-600 hover:bg-yellow-700') + ' text-white shadow-xl'} disabled:opacity-50`}>
              {isConnecting ? <Loader2 className="animate-spin" size={16} /> : isActive ? <MicOff size={16} /> : <Mic size={16} />}
              {isConnecting ? t.ari.connecting : isActive ? t.ari.endSession : t.ari.startSession}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LiveAssistant;


import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Mic, MicOff, MessageCircle, Loader2, Zap, ArrowRight, GraduationCap, X, Video, ChevronLeft, ChevronRight, CheckCircle2, AlertTriangle, RefreshCw, Lock, PlayCircle, Sparkles, List, Film, HelpCircle, Star, Layout } from 'lucide-react';
import { GoogleGenAI, Modality, LiveServerMessage } from '@google/genai';
import { motion } from 'framer-motion';
import { encodeBase64, decodeBase64, decodeAudioData } from '../services/gemini';
import { Course, Language, Step, QuizQuestion } from '../types';
import { searchKnowledge } from '../services/ragService';
import { KnowledgeEntry } from '../types/rag';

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
  const [transcript, setTranscript] = useState<{ role: string, text: string }[]>([]);
  const [showStepList, setShowStepList] = useState(false);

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
  const currentStep = flatSteps[currentStepIndex];

  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizScore, setQuizScore] = useState(0);

  const audioContextInRef = useRef<AudioContext | null>(null);
  const audioContextOutRef = useRef<AudioContext | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  const isExtension = activeCourse?.isExtensionCourse || false;
  const brandAccent = isExtension ? 'text-purple-400' : 'text-yellow-500';
  const brandBg = isExtension ? 'bg-purple-600' : 'bg-yellow-600';
  const brandBorder = isExtension ? 'border-purple-500' : 'border-yellow-500';

  useEffect(() => {
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizScore(0);
  }, [currentStepIndex]);

  const stopSession = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioContextInRef.current && audioContextInRef.current.state !== 'closed') {
      audioContextInRef.current.close();
    }
    if (audioContextOutRef.current && audioContextOutRef.current.state !== 'closed') {
      audioContextOutRef.current.close();
    }
    setIsActive(false);
    setIsConnecting(false);
  };

  const startSession = async () => {
    if (!currentStep) return;
    setIsConnecting(true);
    setTranscript([]);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

      audioContextInRef.current = new AudioContext({ sampleRate: 16000 });
      audioContextOutRef.current = new AudioContext({ sampleRate: 24000 });

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Отримання контексту з Бази Знань (RAG)
      let ragContext = '';
      try {
        const query = currentStep.ragQuery || currentStep.title;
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

      const progress = Math.round(((currentStepIndex + 1) / flatSteps.length) * 100);
      const lastQuizScore = quizHistory[currentStep.globalId - 1];
      const courseTitle = activeCourse?.title || '';

      // Глибока спеціалізація ARI на основі контексту курсу
      let courseExpertise = '';
      if (courseTitle.toLowerCase().includes('geometry')) {
        courseExpertise = `
          ЕКСПЕРТИЗА: Ти — гуру архітектури вій. 
          ТЕРМІНОЛОГІЯ: "Fan geometry" (геометрія пучка), "apex" (вершина вигину), "transition zones" (зони переходу), "inner corners mapping".
          ПРАВИЛА: Акцентуй на ідеальному розкритті пучка 3D/4D та симетрії між очима.
        `;
      } else if (courseTitle.toLowerCase().includes('adhesive') || courseTitle.toLowerCase().includes('клей')) {
        courseExpertise = `
          ЕКСПЕРТИЗА: Ти — хімік-технолог адгезивів. 
          ТЕРМІНОЛОГІЯ: "Curing time" (час кристалізації), "humidity shock" (шокова полімеризація), "cyanoacrylate", "viscosity" (в'язкість).
          ПРАВИЛА: Нагадуй про контроль температури та вологості. Пояснюй, чому з'являються "micro-gaps" при неправильній швидкості роботи.
        `;
      } else if (courseTitle.toLowerCase().includes('inlei') || courseTitle.toLowerCase().includes('filler')) {
        courseExpertise = `
          ЕКСПЕРТИЗА: Ти — офіційний амбасадор італійської системи Lash Filler.
          ТЕРМІНОЛОГІЯ: "Keratin proliferation", "clinical tests", "thickness increase +24%", "silicone shields", "root tension".
          ПРАВИЛА: Твій фокус — здоров'я натуральної вії та ідеальна викладка на валик (tension).
        `;
      }

      // Адаптація тону та порад під рівень студента
      let levelConstraints = '';
      if (skillLevel === 'beginner') {
        levelConstraints = `
          ТОН: Максимально терплячий, материнський, підбадьорюючий.
          ОБМЕЖЕННЯ: Не використовуй складний сленг без пояснення. Пояснюй базу: відступ від повіки, ізоляція нижніх вій.
          ПРИВІТАННЯ: "Привіт, ${studentName}! Не хвилюйся, ми розберемо кожну вію разом. Ти на правильному шляху!"
        `;
      } else if (skillLevel === 'intermediate') {
        levelConstraints = `
          ТОН: Колегіальний, професійний, стимулюючий.
          ОБМЕЖЕННЯ: Використовуй терміни вільно. Фокусуйся на пришвидшенні роботи та чистоті склейок.
          ПРИВІТАННЯ: "Привіт, ${studentName}! Давай відшліфуємо твої навички до ідеалу. Що сьогодні викликає найбільше запитань?"
        `;
      } else if (skillLevel === 'pro') {
        levelConstraints = `
          ТОН: Високоінтелектуальний, критичний (у хорошому сенсі), експертний.
          ОБМЕЖЕННЯ: Використовуй англіцизми та складні терміни (retention, bonding, mapping). Давай поради по складним моделюванням (L/M вигини, Kim effect).
          ПРИВІТАННЯ: "Вітаю, колего. ${studentName}, сьогодні говоримо про нюанси, які відрізняють майстра від творця. Готова до Deep Tech?"
        `;
      }

      const systemInstruction = `
        РОЛЬ: Ти — ARI (Artificial Reality Intelligence), інтелектуальний ментор Magic Lash HUB.
        СТУДЕНТ: ${studentName}. РІВЕНЬ: ${skillLevel.toUpperCase()}.
        КУРС: "${courseTitle}". ПРОГРЕС: ${progress}%.
        
        ${courseExpertise}
        ${levelConstraints}
        
        АНАЛІЗ РЕЗУЛЬТАТІВ:
        ${lastQuizScore !== undefined ? `Студент щойно склав тест на ${lastQuizScore}%. ${lastQuizScore < 90 ? 'Він засмучений, підтримай його і вкажи на важливість поточної теми для перездачі.' : 'Він молодець, похвали його конкретно за успіх!'}` : ''}

        ПОТОЧНИЙ КРОК: "${currentStep.title}" ${currentStep.isLessonIntro ? '(ВСТУП ДО УРОКУ - дай загальний огляд)' : ''}
        ТЕХНІЧНІ ДЕТАЛІ: "${currentStep.ragQuery || 'Базовий огляд теми'}"
        ТЕОРЕТИЧНИЙ БАЗИС: "${currentStep.description || ''}"

        ${ragContext}

        ІНСТРУКЦІЇ:
        1. Спілкуйся виключно українською мовою.
        2. Будь лаконічною (макс. 3 речення за раз).
        3. Якщо це ТЕСТ (тип quiz): Спонукай студента думати, не давай прямих відповідей.
        4. Завжди пов'язуй теорію з практикою: "Це допоможе тобі уникнути склейок..." або "Це секрет ідеальної носки (retention)...".
      `;

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.0-flash-exp',
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: systemInstruction,
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }
          },
          outputAudioTranscription: {}
        },
        callbacks: {
          onopen: () => {
            setIsActive(true);
            setIsConnecting(false);
            const source = audioContextInRef.current!.createMediaStreamSource(stream);
            const processor = audioContextInRef.current!.createScriptProcessor(4096, 1, 1);
            processor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const int16Data = new Int16Array(inputData.length);
              for (let i = 0; i < inputData.length; i++) int16Data[i] = inputData[i] * 32768;
              const base64Data = encodeBase64(new Uint8Array(int16Data.buffer));
              sessionPromiseRef.current?.then(session => session.sendRealtimeInput({ media: { data: base64Data, mimeType: 'audio/pcm;rate=16000' } }));
            };
            source.connect(processor);
            processor.connect(audioContextInRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.outputTranscription) {
              const text = message.serverContent.outputTranscription.text || '';
              setTranscript(prev => {
                const lastMsg = prev[prev.length - 1];
                if (lastMsg && lastMsg.role === 'ARI') return [...prev.slice(0, -1), { ...lastMsg, text: lastMsg.text + text }];
                return [...prev, { role: 'ARI', text }];
              });
            }
            const audioBase64 = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioBase64 && audioContextOutRef.current) {
              const ctx = audioContextOutRef.current;
              const audioBuffer = await decodeAudioData(decodeBase64(audioBase64), ctx);
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(ctx.destination);
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
            }
          },
          onclose: () => stopSession(),
          onerror: () => stopSession()
        }
      });

      sessionPromiseRef.current = sessionPromise;
    } catch (err) {
      console.error(err);
      setIsConnecting(false);
    }
  };

  const handleNextStep = () => {
    if (currentStepIndex < flatSteps.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
      if (isActive) { stopSession(); setTimeout(() => startSession(), 800); }
    }
  };

  const handlePrevStep = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(prev => prev - 1);
      if (isActive) { stopSession(); setTimeout(() => startSession(), 800); }
    }
  };

  const handleJumpToStep = (index: number) => {
    setCurrentStepIndex(index);
    setShowStepList(false);
    if (isActive) { stopSession(); setTimeout(() => startSession(), 800); }
  }

  const handleQuizSubmit = () => {
    if (!currentStep?.quizQuestions) return;
    let correct = 0;
    currentStep.quizQuestions.forEach((q: QuizQuestion) => { if (quizAnswers[q.id] === q.correctOptionIndex) correct++; });
    const score = (correct / currentStep.quizQuestions.length) * 100;
    setQuizScore(score);
    setQuizSubmitted(true);
    setQuizHistory(prev => ({ ...prev, [currentStep.globalId]: score }));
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
            className={`p-3 rounded-2xl border transition-all flex items-center gap-3 ${showStepList ? 'bg-[#1F232B] border-gray-500 text-white' : 'bg-[#0A0C10] border-[#1F232B] text-gray-400 hover:text-white'}`}
          >
            <List size={20} />
            <span className="text-xs font-black uppercase tracking-widest hidden md:inline">План Навчання</span>
          </button>
          <div className="text-left overflow-hidden">
            <div className="flex items-center gap-2 text-[9px] font-black uppercase text-gray-500 tracking-widest mb-1">
              <span className={brandAccent}>ЕТАП {currentStep.globalId}</span>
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
              title={lang === 'uk' ? 'Попередній крок' : 'Previous step'}
              className="w-10 h-10 flex items-center justify-center bg-[#0A0C10] border border-[#1F232B] hover:border-gray-500 rounded-xl text-gray-400 disabled:opacity-30 transition-all"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              onClick={handleNextStep}
              disabled={currentStepIndex === flatSteps.length - 1 || !canProceed}
              title={lang === 'uk' ? 'Наступний крок' : 'Next step'}
              className={`h-10 px-6 rounded-xl transition-all flex items-center gap-2 border ${canProceed ? (isExtension ? 'bg-purple-600 border-purple-500 text-white hover:bg-purple-700' : 'bg-yellow-600 border-yellow-500 text-white hover:bg-yellow-700') : 'bg-[#0A0C10] border-[#1F232B] text-gray-500 cursor-not-allowed opacity-50'}`}
            >
              <span className="text-[10px] font-black uppercase tracking-widest">Далі</span>
              {canProceed ? <ArrowRight size={14} /> : <Lock size={12} />}
            </button>
          </div>
          {onClose && (
            <button
              onClick={handleClose}
              title={lang === 'uk' ? 'Закрити' : 'Close'}
              className="p-2.5 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 rounded-xl text-red-400 transition-all ml-2"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 flex relative overflow-hidden">
        <div className={`absolute top-0 left-0 bottom-0 w-80 bg-[#0A0C10] border-r border-[#1F232B] z-20 transition-transform duration-300 transform ${showStepList ? 'translate-x-0' : '-translate-x-full'} flex flex-col shadow-2xl`}>
          <div className="p-4 border-b border-[#1F232B] bg-[#12141C]"><h3 className="text-xs font-black uppercase text-gray-400 tracking-widest">Структура Курсу</h3></div>
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
            {flatSteps.map((step, idx) => (
              <button key={idx} onClick={() => handleJumpToStep(idx)} className={`w-full text-left p-3 rounded-xl border flex items-center gap-3 transition-all ${idx === currentStepIndex ? `bg-white/5 ${brandBorder} text-white` : 'bg-transparent border-transparent text-gray-500 hover:bg-white/5 hover:text-gray-300'}`}>
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border ${idx === currentStepIndex ? `${brandAccent} border-current` : 'border-gray-700 text-gray-700'}`}>{step.globalId}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-bold truncate uppercase">{step.isLessonIntro ? `Вступ: ${step.title}` : step.title}</p>
                  <p className="text-[9px] opacity-60 flex items-center gap-1">{step.type === 'quiz' ? <HelpCircle size={8} /> : <Film size={8} />}{step.type === 'quiz' ? 'Тестування' : 'Відео-лекція'}</p>
                </div>
                {idx < currentStepIndex && <CheckCircle2 size={12} className="text-green-500" />}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 p-6 md:p-10 flex flex-col relative z-10 overflow-y-auto custom-scrollbar">
          <div className="w-full max-w-5xl mx-auto space-y-8 pb-20">
            <div className="flex items-center gap-4 opacity-50 mb-4">
              <div className={`px-3 py-1 rounded-full border ${brandBorder} ${brandAccent} text-[9px] font-black uppercase tracking-widest`}>{currentStep.type === 'quiz' ? 'Етап Тестування' : 'Етап Навчання'}</div>
              <div className="h-px bg-gray-700 flex-1" />
            </div>

            {currentStep.type === 'quiz' ? (
              <div className="bg-[#12141C] border border-[#1F232B] rounded-[3rem] p-10 shadow-2xl animate-in zoom-in duration-500">
                <div className="flex items-center justify-between mb-8 border-b border-[#1F232B] pb-6">
                  <h3 className="text-3xl font-black text-white uppercase flex items-center gap-3"><Zap className={brandAccent} size={28} /> {currentStep.title}</h3>
                  {quizSubmitted && <div className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest border ${quizScore >= 90 ? 'bg-green-500/10 text-green-400 border-green-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'}`}>Результат: {quizScore.toFixed(0)}%</div>}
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
                      } else if (isSelected) style = `bg-white/10 border-white text-white`;
                      return (<button key={oIdx} disabled={quizSubmitted} onClick={() => setQuizAnswers(prev => ({ ...prev, [q.id]: oIdx }))} className={`w-full text-left p-5 rounded-2xl border text-sm font-medium transition-all ${style}`}>{opt}</button>)
                    })}</div>
                  </div>
                ))}</div>
                <div className="mt-10 pt-6 border-t border-[#1F232B]">
                  {!quizSubmitted && currentStep.quizQuestions && currentStep.quizQuestions.length > 0 ? (
                    <button onClick={handleQuizSubmit} disabled={Object.keys(quizAnswers).length < currentStep.quizQuestions.length} className={`w-full py-5 ${isExtension ? 'bg-purple-600 hover:bg-purple-700' : 'bg-yellow-600 hover:bg-yellow-700'} text-white rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl transition-all disabled:opacity-50`}>Здати тест</button>
                  ) : (
                    <div className="flex gap-4">
                      {quizScore < 90 && quizSubmitted && <button onClick={() => { setQuizSubmitted(false); setQuizAnswers({}); }} className="flex-1 py-4 bg-white/5 hover:bg-white/10 text-white rounded-2xl font-black uppercase text-xs flex items-center justify-center gap-2 transition-all"><RefreshCw size={14} /> Спробувати ще раз</button>}
                      {(quizScore >= 90 || !currentStep.quizQuestions) && <button onClick={handleNextStep} className="flex-1 py-4 bg-green-600 hover:bg-green-700 text-white rounded-2xl font-black uppercase text-xs flex items-center justify-center gap-2 shadow-lg shadow-green-900/20">Наступний етап <ArrowRight size={14} /></button>}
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
                      <span className="text-sm font-black uppercase tracking-widest opacity-50">Матеріал відсутній</span>
                    </div>
                  )}
                </div>

                {/* Step Gallery / Screenshots */}
                {currentStep.gallery && currentStep.gallery.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <Layout size={16} className={brandAccent} />
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-500">Додаткові матеріали та скріншоти</h4>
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
                )}
                <div className="bg-[#12141C] p-8 md:p-10 rounded-[2.5rem] border border-[#1F232B] text-left shadow-lg">
                  <div className="flex items-center gap-3 mb-6 border-b border-[#1F232B] pb-6"><div className={`p-2 rounded-lg bg-[#0A0C10] border border-[#1F232B] ${brandAccent}`}><PlayCircle size={20} /></div><div><p className="text-[9px] font-black uppercase text-gray-500 tracking-widest">Матеріали Уроку</p><h4 className="text-lg font-black text-white uppercase">{currentStep.title}</h4></div></div>
                  <div className="prose prose-invert prose-sm max-w-none text-gray-300 leading-relaxed font-medium">{currentStep.description?.split('\n').map((line: string, i: number) => <p key={i} className="mb-3">{line}</p>)}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="w-80 bg-[#12141C] border-l border-[#1F232B] flex flex-col relative z-20 shrink-0 shadow-xl">
          <div className="p-5 border-b border-[#1F232B] flex items-center justify-between bg-[#12141C]">
            <h3 className="text-[10px] font-black uppercase text-gray-500 tracking-widest flex items-center gap-2"><Sparkles size={12} className={brandAccent} /> AI Mentor (ARI)</h3>
            <div className={`px-2 py-1 rounded-md text-[8px] font-black uppercase tracking-tighter border ${skillLevel === 'pro' ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>
              {skillLevel}
            </div>
          </div>
          <div className="flex-1 p-4 overflow-y-auto custom-scrollbar space-y-4 bg-[#0A0C10]">
            {transcript.length === 0 && <div className="h-full flex flex-col items-center justify-center text-gray-700 opacity-40 space-y-4"><div className="w-16 h-16 rounded-[1.5rem] bg-[#1F232B] flex items-center justify-center border border-white/5"><MessageCircle size={24} /></div><div className="text-center px-6"><p className="text-[10px] font-black uppercase tracking-widest mb-1">ARI на зв'язку</p><p className="text-[9px]">Натисніть START, щоб почати урок</p></div></div>}
            {transcript.map((msg, i) => (
              <div key={i} className={`animate-in fade-in slide-in-from-bottom-2 ${msg.role === 'ARI' ? 'pl-2' : 'pr-2 text-right'}`}>
                <p className={`text-[8px] font-black uppercase tracking-widest mb-1 ${msg.role === 'ARI' ? brandAccent : 'text-gray-500'}`}>{msg.role}</p>
                <div className={`p-3.5 rounded-2xl text-[11px] font-medium leading-relaxed shadow-sm ${msg.role === 'ARI' ? 'bg-[#12141C] border border-[#1F232B] text-gray-200 rounded-tl-none' : 'bg-[#1F232B] text-white rounded-tr-none'}`}>{msg.text}</div>
              </div>
            ))}
          </div>
          <div className="p-5 border-t border-[#1F232B] bg-[#12141C]">
            <button onClick={isActive ? stopSession : startSession} disabled={isConnecting} className={`w-full py-4 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl transition-all flex items-center justify-center gap-3 ${isActive ? 'bg-red-500 hover:bg-red-600 text-white shadow-red-900/20' : (isExtension ? 'bg-purple-600 hover:bg-purple-700' : 'bg-yellow-600 hover:bg-yellow-700') + ' text-white shadow-xl'} disabled:opacity-50`}>
              {isConnecting ? <Loader2 className="animate-spin" size={16} /> : isActive ? <MicOff size={16} /> : <Mic size={16} />}
              {isConnecting ? 'ПІДКЛЮЧЕННЯ...' : isActive ? 'ЗАВЕРШИТИ' : 'СТАРТ СЕСІЇ'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LiveAssistant;

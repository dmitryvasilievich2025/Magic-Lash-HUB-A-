import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bot, X, Send, Sparkles, User, Minimize2, ArrowRight, Zap, Volume2, VolumeX, Mic, Square, Loader2, Headphones
} from 'lucide-react';
import { streamGeminiChat, synthesizeSpeech, transcribeAudio } from '../services/gemini';
import { Course, Invoice, Language, PaymentRecord, Skill, Student, TabType, UserRole } from '../types';
import {
  DEFAULT_SKILLS,
  subscribeToSkills,
  buildSkillsPrompt,
  buildSkillContext,
  getActionRisk,
  isActionAllowedForRole,
  describeCommand,
  logAriAction,
  parseAriCommands,
  skillsForRole,
  ParsedAriCommand,
} from '../services/skills';
import {
  saveStudentToDB,
  deleteStudentFromDB,
  saveCourseToDB,
  deleteCourseFromDB,
  saveInvoiceToDB,
  updateInvoiceInDB,
  deleteInvoiceFromDB,
} from '../services/firebase';
import { answerGap, rememberFact, subscribeToGaps, KbGap } from '../services/knowledge';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  recommendedCourseId?: string;
  isStreaming?: boolean;
}

interface Props {
  lang: Language;
  courses: Course[];
  role?: UserRole;
  activeTab?: TabType;
  invoices?: Invoice[];
  students?: Student[];
  onNavigate: (tab: TabType) => void;
  onSetActiveCourse: (id: string) => void;
}

const ARIFloatingWidget = ({
  lang,
  courses,
  role = 'guest',
  activeTab = 'showcase',
  invoices = [],
  students = [],
  onNavigate,
  onSetActiveCourse,
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [skills, setSkills] = useState<Skill[]>(DEFAULT_SKILLS);
  const [pendingCommands, setPendingCommands] = useState<ParsedAriCommand[]>([]);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const autoSpeakRef = useRef<boolean>(false);

  const roleRef = useRef<UserRole>(role);
  const skillsRef = useRef<Skill[]>(DEFAULT_SKILLS);
  const coursesRef = useRef<Course[]>(courses);
  const invoicesRef = useRef<Invoice[]>(invoices);
  const studentsRef = useRef<Student[]>(students);
  const activeTabRef = useRef<TabType>(activeTab);

  useEffect(() => { roleRef.current = role; }, [role]);
  useEffect(() => { skillsRef.current = skills; }, [skills]);
  useEffect(() => { coursesRef.current = courses; }, [courses]);
  useEffect(() => { invoicesRef.current = invoices; }, [invoices]);
  useEffect(() => { studentsRef.current = students; }, [students]);
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);
  useEffect(() => { autoSpeakRef.current = autoSpeak; }, [autoSpeak]);

  const stopAudioPlayback = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.src = '';
      audioPlayerRef.current = null;
    }
    setSpeakingIndex(null);
  };

  const playMessageSpeech = async (text: string, msgIndex: number) => {
    const clean = text.replace(/\[ID:c[\w-]+\]/g, '').trim();
    if (!clean) return;
    if (speakingIndex === msgIndex) {
      stopAudioPlayback();
      return;
    }
    stopAudioPlayback();
    setSpeakingIndex(msgIndex);
    try {
      const dataUrl = await synthesizeSpeech(clean);
      const audio = new Audio(dataUrl);
      audioPlayerRef.current = audio;
      audio.onended = () => setSpeakingIndex(null);
      audio.onerror = () => setSpeakingIndex(null);
      await audio.play();
    } catch (err) {
      console.warn('[ARI TTS]', err);
      setSpeakingIndex(null);
    }
  };

  useEffect(() => subscribeToSkills(setSkills), []);

  const [openGaps, setOpenGaps] = useState<KbGap[]>([]);
  useEffect(() => {
    if (role !== 'admin' && role !== 'specialist') {
      setOpenGaps([]);
      return;
    }
    return subscribeToGaps('open', setOpenGaps);
  }, [role]);

  const activeSkills = useMemo(() => skillsForRole(skills, role), [skills, role]);

  const t = useMemo(() => ({
    uk: {
      title: 'ARI Intellect',
      status: role === 'admin' || role === 'specialist' ? 'HUB Copilot · Скіли активні' : 'Online Advisor',
      intro: role === 'admin' || role === 'specialist'
        ? 'Вітаю! Я ARI, твій операційний асистент у Magic Lash HUB. Можеш обрати готовий скіл або поставити задачу.'
        : 'Вітаю! Я ARI. Я твій персональний коуч у Magic Lash HUB. Чим можу допомогти?',
      placeholder: role === 'admin' || role === 'specialist' ? 'Запит або запуск скіла...' : 'Запитай про свій шлях...',
      details: 'Деталі програми',
      buyNow: 'Приєднатися',
      confirmDeleteTitle: 'Підтвердіть видалення',
      confirmWriteTitle: 'Підтвердіть зміну',
      inQueue: 'у черзі',
      confirmBtn: 'Підтвердити',
      deleteBtn: 'Видалити',
      cancelBtn: 'Скасувати',
      cancelledMsg: 'Добре, скасувала. Нічого не змінено.',
      blockedRoleMsg: 'Ця дія недоступна для вашої ролі.',
      system: `Ти — ARI, професійний ШІ-асистент платформи Magic Lash HUB.
        Ти спілкуєшся ввічливо, лаконічно, у жіночому роді (напр. "я підготувала", "я перевірила").
        ТЕРМІНОЛОГІЯ (СУВОРО):
        - ЗАБОРОНЕНО використовувати: курси, уроки, навчання, академія.
        - ВИКОРИСТОВУЙ: напрямок, програма, HUB, практика, розвиток, технічний блок.
        ПРАВИЛА ДЛЯ ГОСТЕЙ ТА СТУДЕНТІВ:
        1. InLei® — це про ламінування та здоров'я вій (Lash Filler 25.9).
        2. Magic Lash — це про професійне нарощування (Geometry, Adhesive Master).
        3. Якщо рекомендуєш програму, вкажи її ID в кінці тексту як [ID:c1].
        Спілкуйся українською мовою.`
    },
    en: {
      title: 'ARI Intellect',
      status: role === 'admin' || role === 'specialist' ? 'HUB Copilot · Skills Ready' : 'Online Advisor',
      intro: role === 'admin' || role === 'specialist'
        ? 'Hello! I am ARI, your operational copilot at Magic Lash HUB. Choose a ready skill or describe your task.'
        : 'Hello! I am ARI, your AI coach at Magic Lash HUB. How can I assist you today?',
      placeholder: role === 'admin' || role === 'specialist' ? 'Ask or trigger a skill...' : 'Ask about your path...',
      details: 'Direction details',
      buyNow: 'Join now',
      confirmDeleteTitle: 'Confirm deletion',
      confirmWriteTitle: 'Confirm change',
      inQueue: 'queued',
      confirmBtn: 'Confirm',
      deleteBtn: 'Delete',
      cancelBtn: 'Cancel',
      cancelledMsg: 'Cancelled. Nothing was changed.',
      blockedRoleMsg: 'This action is not allowed for your role.',
      system: `You are ARI, the professional AI assistant of the Magic Lash HUB platform.
        Speak politely, concisely, and inspiringly.
        TERMINOLOGY (STRICT):
        - FORBIDDEN: courses, lessons, teaching, academy.
        - USE: direction, program, HUB, practice, development, technical block.
        RECOMMENDATIONS:
        1. InLei® is about lamination and lash health (Lash Filler 25.9).
        2. Magic Lash is about professional extensions (Geometry, Adhesive Master).
        3. If you recommend a path, include its ID at the end as [ID:c1].
        Communicate in English.`
    }
  }[lang]), [lang, role]);

  useEffect(() => {
    if (messages.length === 0) {
      setMessages([{ role: 'assistant', content: t.intro }]);
    } else if (messages.length === 1 && messages[0].role === 'assistant') {
      setMessages([{ role: 'assistant', content: t.intro }]);
    }
  }, [t.intro]);

  const systemInstruction = useMemo(() => {
    const courseInfo = courses.map(c =>
      `- ID: ${c.id}, Назва: ${c.title}, Ціна: $${c.price ?? 0}, Опис: ${c.description || ''}`
    ).join('\n');

    const skillsPrompt = buildSkillsPrompt(skills, role);
    const skillContext = buildSkillContext(role, invoices, students, courses, openGaps);

    const kbInstructions =
      role === 'admin' || role === 'specialist'
        ? `\nKNOWLEDGE BASE ACTIONS:
- Teach ARI (when teacher says "запам'ятай" / "remember"): {"action": "REMEMBER", "skill": "teach_ari", "payload": {"title": "Коротка назва", "content": "Факт дослівно", "category": "techniques", "visibility": "students"}}
- Answer a student's open question from OPEN QUESTIONS: {"action": "ANSWER_GAP", "skill": "answer_gaps", "payload": {"gapId": "ID", "answer": "Відповідь викладача дослівно"}}`
        : '';

    return [
      t.system,
      `\nНАЯВНІ НАПРЯМКИ У HUB:\n${courseInfo || 'Немає програм'}`,
      role === 'admin' || role === 'specialist'
        ? `\nРОЛЬ КОРИСТУВАЧА: ${role}\nАКТИВНА ВКЛАДКА: ${activeTab}\n${kbInstructions}\n${skillsPrompt}\n${skillContext}`
        : '',
    ].filter(Boolean).join('\n');
  }, [courses, t.system, role, skills, invoices, students, openGaps, activeTab]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      stopAudioPlayback();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, isTyping, pendingCommands.length]);

  const normalizeMatch = <T extends { id?: string; name?: string; title?: string; student?: string }>(
    list: T[],
    id?: string,
    name?: string
  ): T | undefined => {
    if (id) {
      const cleanId = String(id).replace(/^(s-|st-|c-|inv-)/, '').toLowerCase();
      const byId = list.find(item => String(item.id || '').replace(/^(s-|st-|c-|inv-)/, '').toLowerCase() === cleanId);
      if (byId) return byId;
    }
    if (name) {
      const target = name.toLowerCase().trim();
      return list.find(item =>
        (item.name && item.name.toLowerCase().includes(target)) ||
        (item.title && item.title.toLowerCase().includes(target)) ||
        (item.student && item.student.toLowerCase().includes(target))
      );
    }
    return undefined;
  };

  // Шлюз безпеки: роль → скіл → підтвердження. Виконання — у executeCommand.
  const handleParsedCommand = (cmd: ParsedAriCommand) => {
    const action = String(cmd?.action || '');
    const currentRole: UserRole = roleRef.current;
    const skillId: string | undefined = typeof cmd?.skill === 'string' ? cmd.skill : undefined;

    const block = (reason: string, text: string) => {
      console.warn('[ARI Gate] BLOCKED:', action, reason);
      logAriAction({ action, status: 'blocked', reason, role: currentRole, payload: cmd?.payload, skillId });
      setMessages(prev => [...prev, { role: 'assistant', content: text }]);
    };

    if (!isActionAllowedForRole(currentRole, action)) {
      block('role', t.blockedRoleMsg);
      return;
    }

    if (skillId) {
      const currentSkills: Skill[] = skillsRef.current;
      const skill = currentSkills.find(s => s.id === skillId);
      if (skill && action !== 'NAVIGATE' && !skill.actions.includes(action)) {
        block('skill-scope', `Скіл «${skill.title}» не має права виконувати цю дію.`);
        return;
      }
    }

    if (getActionRisk(action) === 'read') {
      executeCommand(cmd);
      logAriAction({ action, status: 'executed', role: currentRole, payload: cmd?.payload, skillId });
      return;
    }

    setPendingCommands(prev => [...prev, cmd]);
  };

  const executeCommand = (cmd: ParsedAriCommand) => {
    const payload = cmd.payload || {};
    const currentStudents: Student[] = studentsRef.current;
    const currentCourses: Course[] = coursesRef.current;
    const currentInvoices: Invoice[] = invoicesRef.current;

    try {
      if (cmd.action === 'NAVIGATE' && payload.tab) {
        onNavigate(payload.tab as TabType);
      } else if (cmd.action === 'ADD_STUDENT') {
        const newId = `s-${Date.now()}`;
        const newStudent: Student = {
          id: newId,
          name: payload.name || 'Student',
          email: payload.email || '',
          phone: payload.phone || '',
          messenger: payload.messenger || '',
          source: 'ARI',
          enrolledCourses: payload.courseId ? [String(payload.courseId)] : [],
          totalPaid: 0,
          totalDue: 0,
          status: 'active',
          joinedAt: new Date().toISOString(),
        };
        saveStudentToDB(newStudent).catch(e => console.error('[ARI] Add Student Error:', e));
      } else if (cmd.action === 'EDIT_STUDENT') {
        const student = normalizeMatch(currentStudents, payload.studentId || payload.id, payload.name);
        if (student) {
          saveStudentToDB({ ...student, ...payload, id: student.id }).catch(e => console.error('[ARI] Edit Student Error:', e));
        }
      } else if (cmd.action === 'DELETE_STUDENT') {
        const student = normalizeMatch(currentStudents, payload.studentId || payload.id, payload.name);
        if (student) {
          deleteStudentFromDB(student.id).catch(e => console.error('[ARI] Delete Student Error:', e));
        }
      } else if (cmd.action === 'ENROLL_STUDENT') {
        const student = normalizeMatch(currentStudents, payload.studentId, payload.name);
        if (student && payload.courseId) {
          const currentEnrolled = Array.isArray(student.enrolledCourses) ? [...student.enrolledCourses] : [];
          if (!currentEnrolled.includes(String(payload.courseId))) {
            currentEnrolled.push(String(payload.courseId));
          }
          saveStudentToDB({ ...student, enrolledCourses: currentEnrolled }).catch(e => console.error('[ARI] Enroll Error:', e));
        }
      } else if (cmd.action === 'UNENROLL_STUDENT') {
        const student = normalizeMatch(currentStudents, payload.studentId, payload.name);
        if (student && payload.courseId) {
          const updated = (student.enrolledCourses || []).filter(c => c !== String(payload.courseId));
          saveStudentToDB({ ...student, enrolledCourses: updated }).catch(e => console.error('[ARI] Unenroll Error:', e));
        }
      } else if (cmd.action === 'CREATE_COURSE') {
        const newCourse: Course = {
          id: `c-${Date.now()}`,
          title: payload.title || 'Нова програма',
          description: payload.description || '',
          sections: [],
          price: Number(payload.price || 0),
          currency: payload.currency || 'USD',
          isPublished: false,
          studentCount: 0,
        };
        saveCourseToDB(newCourse).catch(e => console.error('[ARI] Create Course Error:', e));
      } else if (cmd.action === 'EDIT_COURSE') {
        const course = normalizeMatch(currentCourses, payload.courseId || payload.id, payload.title);
        if (course) {
          saveCourseToDB({ ...course, ...payload, id: course.id }).catch(e => console.error('[ARI] Edit Course Error:', e));
        }
      } else if (cmd.action === 'DELETE_COURSE') {
        const course = normalizeMatch(currentCourses, payload.courseId || payload.id, payload.title);
        if (course) {
          deleteCourseFromDB(course.id).catch(e => console.error('[ARI] Delete Course Error:', e));
        }
      } else if (cmd.action === 'ADD_INVOICE' || cmd.action === 'SAVE_INVOICE') {
        const total = Number(payload.total || 0);
        const paid = Number(payload.paid || 0);
        const status: Invoice['status'] =
          payload.status || (paid >= total && total > 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid');
        const payments: PaymentRecord[] = paid > 0
          ? [{ id: `PAY-${Date.now()}`, amount: paid, date: new Date().toISOString().split('T')[0], note: 'Початковий внесок' }]
          : [];
        saveInvoiceToDB({
          student: payload.student || 'Student',
          studentPhone: payload.phone || payload.studentPhone || '',
          studentEmail: payload.email || payload.studentEmail || '',
          studentMessenger: payload.messenger || payload.studentMessenger || '',
          course: payload.course || '',
          total,
          paid,
          status,
          dueDate: payload.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
          payments,
        }).catch(e => console.error('[ARI] Add Invoice Error:', e));
      } else if (cmd.action === 'EDIT_INVOICE') {
        const inv = normalizeMatch(currentInvoices, payload.invoiceId || payload.id, payload.student);
        if (inv) {
          updateInvoiceInDB(inv.id, payload).catch(e => console.error('[ARI] Edit Invoice Error:', e));
        }
      } else if (cmd.action === 'DELETE_INVOICE') {
        const inv = normalizeMatch(currentInvoices, payload.invoiceId || payload.id, payload.student);
        if (inv) {
          deleteInvoiceFromDB(inv.id).catch(e => console.error('[ARI] Delete Invoice Error:', e));
        }
      } else if (cmd.action === 'ADD_PAYMENT' || cmd.action === 'RECORD_PAYMENT') {
        const inv = normalizeMatch(currentInvoices, payload.invoiceId || payload.id, payload.student);
        if (inv) {
          const amount = Number(payload.amount || 0);
          const newPayment: PaymentRecord = {
            id: `PAY-${Date.now()}`,
            amount,
            date: new Date().toISOString().split('T')[0],
            note: payload.note || 'Оплата через ARI',
          };
          const updatedPayments = [...(inv.payments || []), newPayment];
          const totalPaid = updatedPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
          const status: Invoice['status'] = totalPaid >= inv.total ? 'paid' : totalPaid > 0 ? 'partial' : 'unpaid';
          updateInvoiceInDB(inv.id, {
            payments: updatedPayments,
            paid: totalPaid,
            status,
          }).catch(e => console.error('[ARI] Add Payment Error:', e));
        }
      } else if (cmd.action === 'REMEMBER') {
        rememberFact({
          content: String(payload.content || ''),
          title: payload.title,
          category: payload.category,
          visibility: payload.visibility,
        })
          .then((r) => {
            const conflictNote = r.conflictTitle
              ? ` ⚠️ Схожий запис вже є в базі: «${r.conflictTitle}».`
              : '';
            const text =
              r.status === 'pending'
                ? `⏳ Надіслано на модерацію адміністратору (режим перевірки знань).${conflictNote}`
                : `✅ Запам'ятала (фрагментів: ${r.chunks}). Тепер відповідатиму за цим знанням.${conflictNote}`;
            setMessages((prev) => [...prev, { role: 'assistant', content: text }]);
          })
          .catch((e) =>
            setMessages((prev) => [
              ...prev,
              { role: 'assistant', content: `Не вдалося запам'ятати: ${e?.message || e}` },
            ])
          );
      } else if (cmd.action === 'ANSWER_GAP') {
        answerGap({
          gapId: String(payload.gapId || ''),
          answer: String(payload.answer || ''),
          category: payload.category,
          visibility: payload.visibility,
        })
          .then(() =>
            setMessages((prev) => [
              ...prev,
              {
                role: 'assistant',
                content: '✅ Відповідь записана в базу знань і надіслана студенту.',
              },
            ])
          )
          .catch((e) =>
            setMessages((prev) => [
              ...prev,
              { role: 'assistant', content: `Не вдалося записати відповідь: ${e?.message || e}` },
            ])
          );
      }
    } catch (e) {
      console.error('[ARI] Command execution failed:', e);
    }
  };

  const confirmPending = () => {
    const [cmd, ...rest] = pendingCommands;
    if (!cmd) return;
    setPendingCommands(rest);
    executeCommand(cmd);
    logAriAction({ action: cmd.action, status: 'confirmed', role: roleRef.current, payload: cmd.payload, skillId: cmd.skill });
  };

  const rejectPending = () => {
    const [cmd, ...rest] = pendingCommands;
    if (!cmd) return;
    setPendingCommands(rest);
    logAriAction({ action: cmd.action, status: 'rejected', role: roleRef.current, payload: cmd.payload, skillId: cmd.skill });
    setMessages(prev => [...prev, { role: 'assistant', content: t.cancelledMsg }]);
  };

  const sendMessageText = async (userMsg: string) => {
    const trimmed = userMsg.trim();
    if (!trimmed || isTyping) return;

    const history = messages
      .filter((m) => m.content.trim().length > 0 && !m.isStreaming)
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));

    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: trimmed }]);
    setIsTyping(true);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let fullResponse = '';
      setMessages(prev => [...prev, { role: 'assistant', content: '', isStreaming: true }]);

      await streamGeminiChat({
        message: trimmed,
        history,
        systemInstruction,
        signal: controller.signal,
        onChunk: (chunkText) => {
          fullResponse += chunkText;
          setMessages(prev => {
            const newMessages = [...prev];
            newMessages[newMessages.length - 1] = {
              ...newMessages[newMessages.length - 1],
              content: fullResponse,
            };
            return newMessages;
          });
        },
      });

      const { cleanText, commands } = parseAriCommands(fullResponse);
      const idMatch = cleanText.match(/\[ID:(c[\w-]+)\]/);
      const courseId = idMatch ? idMatch[1] : undefined;
      const finalText = cleanText.replace(/\[ID:c[\w-]+\]/g, '').trim();

      const spokenText = finalText || (commands.length > 0 ? 'Підготувала дію — перевірте підтвердження нижче.' : '');
      let assistantIdx = -1;
      setMessages(prev => {
        const newMessages = [...prev];
        assistantIdx = newMessages.length - 1;
        newMessages[assistantIdx] = {
          ...newMessages[assistantIdx],
          content: spokenText,
          recommendedCourseId: courseId,
          isStreaming: false,
        };
        return newMessages;
      });

      if (commands.length > 0) {
        commands.forEach(handleParsedCommand);
      }

      if (autoSpeakRef.current && spokenText) {
        void playMessageSpeech(spokenText, assistantIdx >= 0 ? assistantIdx : 0);
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      console.error(err);
      const errDetail = err instanceof Error && err.message.trim() ? err.message.trim() : '';
      const fallback = errDetail || (lang === 'uk' ? 'Помилка мережі. Спробуйте ще раз.' : 'Connection error. Please try again.');
      setMessages(prev => {
        const last = prev[prev.length - 1];
        if (last?.role === 'assistant' && last.isStreaming) {
          const updated = [...prev];
          updated[updated.length - 1] = { role: 'assistant', content: fallback, isStreaming: false };
          return updated;
        }
        return [...prev, { role: 'assistant', content: fallback }];
      });
    } finally {
      setIsTyping(false);
    }
  };

  const toggleVoiceRecording = async () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    if (isTyping || isTranscribing) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            lang === 'uk'
              ? 'Ваш браузер не підтримує запис мікрофона у цьому вікні. Введіть запит текстом.'
              : 'Microphone recording is not supported in this browser context.',
        },
      ]);
      return;
    }

    try {
      stopAudioPlayback();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        mediaStreamRef.current = null;
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        audioChunksRef.current = [];
        if (blob.size < 400) return;

        setIsTranscribing(true);
        try {
          const buffer = await blob.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          let binary = '';
          const chunkSize = 0x8000;
          for (let i = 0; i < bytes.length; i += chunkSize) {
            binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
          }
          const base64 = btoa(binary);
          const recognized = await transcribeAudio(base64, blob.type || 'audio/webm', lang);
          if (recognized) {
            setAutoSpeak(true);
            autoSpeakRef.current = true;
            await sendMessageText(recognized);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Не вдалося розпізнати голос.';
          setMessages((prev) => [...prev, { role: 'assistant', content: msg }]);
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? `Мікрофон недоступний: ${err.message}`
          : 'Немає доступу до мікрофона. Перевірте дозволи браузера.';
      setMessages((prev) => [...prev, { role: 'assistant', content: msg }]);
      setIsRecording(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await sendMessageText(input.trim());
  };

  const handleRecommendAction = (courseId: string) => {
    onSetActiveCourse(courseId);
    onNavigate('showcase');
    setIsOpen(false);
  };

  return (
    <div className="fixed bottom-8 right-8 z-[100] flex flex-col items-end pointer-events-none">
      <AnimatePresence>
        {isOpen && !isMinimized && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20, filter: 'blur(10px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.9, y: 20, filter: 'blur(10px)' }}
            className="w-[410px] max-w-[calc(100vw-2rem)] h-[620px] max-h-[calc(100vh-8rem)] mb-6 bg-[#12141C]/95 backdrop-blur-2xl border border-[#1F232B] rounded-[2.5rem] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col pointer-events-auto"
          >
            {/* Header */}
            <div className="h-20 bg-[#1A1D26]/50 border-b border-[#1F232B] px-6 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <div className="w-11 h-11 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-2xl flex items-center justify-center relative z-10">
                    <Bot size={24} className="text-white" />
                  </div>
                </div>
                <div className="text-left">
                  <h3 className="text-sm font-black text-white uppercase tracking-tight leading-none mb-1">{t.title}</h3>
                  <span className="text-[10px] font-bold text-gray-400 tracking-wide">{t.status}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {role !== 'guest' && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onNavigate('live-assistant');
                    }}
                    title={lang === 'uk' ? 'Відкрити живий голосовий режим (ARI Коуч)' : 'Open Live Voice Coach'}
                    aria-label="Голосовий коуч"
                    className="p-2 text-purple-300 hover:text-white transition-colors hover:bg-purple-500/20 rounded-xl"
                  >
                    <Headphones size={17} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const next = !autoSpeak;
                    setAutoSpeak(next);
                    if (!next) stopAudioPlayback();
                  }}
                  title={autoSpeak ? 'Вимкнути озвучення відповідей' : 'Увімкнути озвучення відповідей голосом ARI'}
                  aria-label="Озвучення відповідей"
                  className={`p-2 rounded-xl transition-colors ${autoSpeak ? 'bg-purple-600/30 text-purple-200' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}
                >
                  {autoSpeak ? <Volume2 size={17} /> : <VolumeX size={17} />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsMinimized(true)}
                  aria-label="Згорнути"
                  className="p-2 text-gray-400 hover:text-white transition-colors hover:bg-white/5 rounded-xl"
                >
                  <Minimize2 size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Закрити"
                  className="p-2 text-gray-400 hover:text-red-400 transition-colors hover:bg-red-500/10 rounded-xl"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            {/* Active Skills Quick Trigger Strip (for admin/specialist) */}
            {activeSkills.length > 0 && (
              <div className="px-4 py-2.5 bg-[#0E1016] border-b border-[#1F232B] flex items-center gap-2 overflow-x-auto custom-scrollbar shrink-0">
                <Zap size={12} className="text-purple-400 shrink-0" />
                {activeSkills.map(s => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={isTyping}
                    onClick={() => sendMessageText(s.title)}
                    className="px-2.5 py-1 rounded-lg bg-[#1A1D26] hover:bg-purple-600/20 border border-[#1F232B] hover:border-purple-500/40 text-[11px] font-semibold text-gray-300 hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                  >
                    {s.title}
                  </button>
                ))}
              </div>
            )}

            {/* Chat Area */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar bg-[radial-gradient(circle_at_top_right,rgba(168,85,247,0.03),transparent)]">
              {messages.map((msg, i) => (
                <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''} animate-in fade-in slide-in-from-bottom-2`}>
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border border-white/5 ${msg.role === 'assistant' ? 'bg-[#1A1D26] text-purple-400' : 'bg-purple-600 text-white'}`}>
                    {msg.role === 'assistant' ? <Bot size={16} /> : <User size={16} />}
                  </div>
                  <div className={`flex flex-col gap-2 max-w-[85%] ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={`px-5 py-3.5 rounded-3xl text-[13px] font-medium leading-relaxed border whitespace-pre-wrap ${msg.role === 'assistant' ? 'bg-[#1A1D26] border-[#1F232B] text-gray-200 rounded-tl-none text-left' : 'bg-[#1F232B] border-white/5 text-white rounded-tr-none text-right'}`}>
                      {msg.content || (msg.isStreaming ? '...' : '')}
                    </div>
                    {msg.role === 'assistant' && !msg.isStreaming && msg.content && (
                      <button
                        type="button"
                        onClick={() => playMessageSpeech(msg.content, i)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold text-gray-400 hover:text-purple-300 hover:bg-white/5 transition-colors"
                      >
                        {speakingIndex === i ? <Square size={10} /> : <Volume2 size={11} />}
                        <span>{speakingIndex === i ? (lang === 'uk' ? 'Стоп' : 'Stop') : (lang === 'uk' ? 'Озвучити' : 'Speak')}</span>
                      </button>
                    )}
                    {msg.recommendedCourseId && !msg.isStreaming && courses.some(c => c.id === msg.recommendedCourseId) && (
                      <div className="w-full bg-[#1A1D26] border border-purple-500/20 rounded-3xl p-4 space-y-4 animate-in zoom-in duration-300 shadow-xl text-left">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-white/5">
                            <img src={courses.find(c => c.id === msg.recommendedCourseId)?.image} className="w-full h-full object-cover" alt="" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[10px] font-bold text-purple-400 uppercase tracking-wider mb-0.5 flex items-center gap-1">
                              <Sparkles size={10} /> Smart Recommendation
                            </p>
                            <h4 className="text-xs font-bold text-white truncate">{courses.find(c => c.id === msg.recommendedCourseId)?.title}</h4>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button type="button" onClick={() => handleRecommendAction(msg.recommendedCourseId!)} className="py-2 bg-[#1F232B] text-gray-300 rounded-xl text-[11px] font-bold hover:text-white transition-colors">
                            {t.details}
                          </button>
                          <button type="button" onClick={() => handleRecommendAction(msg.recommendedCourseId!)} className="py-2 bg-purple-600 text-white rounded-xl text-[11px] font-bold shadow-lg flex items-center justify-center gap-1.5">
                            {t.buyNow} <ArrowRight size={12} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {isTyping && messages[messages.length - 1]?.role === 'user' && (
                <div className="flex gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#1A1D26] border border-[#1F232B] flex items-center justify-center text-purple-400">
                    <Bot size={16} />
                  </div>
                  <div className="bg-[#1A1D26] border border-[#1F232B] px-5 py-3 rounded-2xl rounded-tl-none flex gap-1.5 items-center">
                    <div className="w-1.5 h-1.5 bg-purple-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 bg-purple-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 bg-purple-500 rounded-full animate-bounce" />
                  </div>
                </div>
              )}
            </div>

            {/* Confirmation Gate */}
            {pendingCommands.length > 0 && (() => {
              const cmd = pendingCommands[0];
              const destructive = getActionRisk(cmd.action) === 'destructive';
              return (
                <div
                  role="alertdialog"
                  aria-label="Підтвердження дії"
                  className={`mx-4 mb-3 p-3.5 rounded-2xl border shrink-0 ${destructive ? 'border-red-500/40 bg-red-500/10' : 'border-amber-500/30 bg-amber-500/10'}`}
                >
                  <p className={`text-[10px] font-black uppercase tracking-widest mb-1 ${destructive ? 'text-red-300' : 'text-amber-300'}`}>
                    {destructive ? t.confirmDeleteTitle : t.confirmWriteTitle}
                    {pendingCommands.length > 1 ? ` · +${pendingCommands.length - 1} ${t.inQueue}` : ''}
                  </p>
                  <p className="text-xs text-gray-100 leading-snug break-words">{describeCommand(cmd)}</p>
                  <div className="flex gap-2 mt-3">
                    <button
                      type="button"
                      onClick={confirmPending}
                      className={`flex-1 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider text-white transition-colors ${destructive ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'}`}
                    >
                      {destructive ? t.deleteBtn : t.confirmBtn}
                    </button>
                    <button
                      type="button"
                      onClick={rejectPending}
                      className="flex-1 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider text-gray-200 bg-white/10 hover:bg-white/20 transition-colors"
                    >
                      {t.cancelBtn}
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Input Area */}
            <form onSubmit={handleSend} className="p-4 bg-[#1A1D26]/50 border-t border-[#1F232B] shrink-0">
              <div className="relative flex items-center gap-2">
                <input
                  className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl py-3.5 pl-4 pr-24 text-sm font-medium text-gray-200 outline-none focus:border-purple-500/50 transition-colors placeholder-gray-600"
                  placeholder={isRecording ? (lang === 'uk' ? 'Запис голосу...' : 'Recording...') : isTranscribing ? (lang === 'uk' ? 'Розпізнаю голос...' : 'Transcribing...') : t.placeholder}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleVoiceRecording}
                    disabled={isTyping || isTranscribing}
                    aria-label={isRecording ? 'Зупинити запис' : 'Голосовий ввід'}
                    title={isRecording ? 'Зупинити й надіслати голос' : 'Натисніть і скажіть запит голосом'}
                    className={`p-2 rounded-xl transition-colors disabled:opacity-30 ${isRecording ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-[#1F232B] hover:bg-purple-600/30 text-gray-300 hover:text-white'}`}
                  >
                    {isTranscribing ? <Loader2 size={16} className="animate-spin" /> : isRecording ? <Square size={16} /> : <Mic size={16} />}
                  </button>
                  <button
                    type="submit"
                    disabled={!input.trim() || isTyping || isRecording}
                    aria-label="Надіслати"
                    className="p-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl shadow-lg transition-colors disabled:opacity-30"
                  >
                    <Send size={16} />
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-col items-end pointer-events-auto">
        <AnimatePresence>
          {isMinimized && isOpen && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              onClick={() => setIsMinimized(false)}
              className="mb-4 bg-[#12141C] border border-[#1F232B] p-4 pr-6 rounded-2xl shadow-2xl flex items-center gap-3 text-left group"
            >
              <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-xl flex items-center justify-center text-white shrink-0">
                <Bot size={20} />
              </div>
              <div>
                <p className="text-xs font-bold text-white group-hover:text-purple-400 transition-colors">{t.title}</p>
                <p className="text-[10px] font-medium text-gray-400">{t.status}</p>
              </div>
            </motion.button>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          aria-label={t.title}
          onClick={() => {
            if (isOpen && isMinimized) setIsMinimized(false);
            else setIsOpen(!isOpen);
          }}
          className={`group relative h-16 w-16 flex items-center justify-center rounded-[1.75rem] shadow-[0_20px_40px_-10px_rgba(168,85,247,0.4)] border-2 transition-colors ${isOpen ? 'bg-[#12141C] border-[#1F232B]' : 'bg-gradient-to-br from-purple-600 to-indigo-700 border-white/20'}`}
        >
          {isOpen && !isMinimized ? (
            <X size={28} className="text-gray-400 hover:text-white transition-colors" />
          ) : (
            <div className="relative">
              <Bot size={32} className="text-white drop-shadow-lg" />
              {pendingCommands.length > 0 && (
                <span className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1 bg-amber-500 text-black text-[10px] font-black rounded-full flex items-center justify-center tabular-nums">
                  {pendingCommands.length}
                </span>
              )}
            </div>
          )}
        </motion.button>
      </div>
    </div>
  );
};

export default ARIFloatingWidget;

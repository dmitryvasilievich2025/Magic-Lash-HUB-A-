import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Mic, MicOff, MessageCircle, Loader2, X, Send, Paperclip } from 'lucide-react';
import { GoogleGenAI, Modality, LiveServerMessage } from '@google/genai';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { encodeBase64, decodeBase64, decodeAudioData, getGeminiApiKey } from '../services/gemini';
import { getTranslations } from '../constants/translations';
import { Language, UserRole, TabType, Student, Course, StaffMember, Invoice } from '../types';
import { KnowledgeEntry } from '../types/rag';
import { saveStudent, saveCourseToDB, deleteStudent, deleteCourseFromDB, saveStaffMember, deleteStaffMember, saveInvoiceToDB, deleteInvoice, updateInvoiceInDB } from '../services/firebase';
import { addKnowledgeEntry, updateKnowledgeEntry, deleteKnowledgeEntry } from '../services/ragService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  role: UserRole;
  activeTab: TabType;
  onNavigate: (tab: TabType) => void;
  studentName?: string;
  courses: Course[];
  students: Student[];
  staff: StaffMember[];
  invoices: Invoice[];
  knowledgeEntries: KnowledgeEntry[];
}

const GlobalAssistant: React.FC<Props> = ({ isOpen, onClose, lang, role, activeTab, onNavigate, studentName, courses, students, staff, invoices, knowledgeEntries }) => {
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  
  // Refs to avoid stale closures in Live API callbacks
  const studentsRef = useRef(students);
  const coursesRef = useRef(courses);
  const staffRef = useRef(staff);
  const invoicesRef = useRef(invoices);
  const knowledgeRef = useRef(knowledgeEntries);
  const activeTabRef = useRef(activeTab);

  useEffect(() => { studentsRef.current = students; }, [students]);
  useEffect(() => { coursesRef.current = courses; }, [courses]);
  useEffect(() => { staffRef.current = staff; }, [staff]);
  useEffect(() => { invoicesRef.current = invoices; }, [invoices]);
  useEffect(() => { knowledgeRef.current = knowledgeEntries; }, [knowledgeEntries]);
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);
  const [transcript, setTranscript] = useState<{ role: string, text: string, type?: 'text' | 'image', imageUrl?: string }[]>([]);
  const [chatInput, setChatInput] = useState('');

  const t = useMemo(() => getTranslations(lang), [lang]);

  const audioContextInRef = useRef<AudioContext | null>(null);
  const audioContextOutRef = useRef<AudioContext | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isActiveRef = useRef<boolean>(false);
  const nextStartTimeRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modelTextAccumulatorRef = useRef<string>('');
  const sessionRef = useRef<any>(null);
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const voiceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const userTranscriptAccumulatorRef = useRef<string>('');

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  // Clean up on unmount or close
  useEffect(() => {
    if (!isOpen) {
      stopSession();
    }
  }, [isOpen]);

  const stopSession = () => {
    console.log('[Global ARI] Stopping session...');
    if (sessionRef.current) {
        try { sessionRef.current.close(); } catch (e) { }
        sessionRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (inputSourceRef.current) {
      inputSourceRef.current.disconnect();
      inputSourceRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (audioContextInRef.current && audioContextInRef.current.state !== 'closed') {
      audioContextInRef.current.close().catch(e => { });
      audioContextInRef.current = null;
    }
    if (audioContextOutRef.current && audioContextOutRef.current.state !== 'closed') {
      audioContextOutRef.current.close().catch(e => { });
      audioContextOutRef.current = null;
    }
    setIsActive(false);
    setIsConnecting(false);
    sessionPromiseRef.current = null;
    nextStartTimeRef.current = 0;
  };

  const getSystemInstructions = () => {
    const courseLanguage = lang === 'en' ? 'English' : lang === 'tr' ? 'Turkish' : 'Ukrainian';
    return `
      SYSTEM ROLE: You are ARI (Artificial Reality Intelligence), a global assistant for Magic Lash HUB.
      YOUR CORE MISSION: Help the user navigate the app, manage data (CRUD actions), and answer general questions.
      
      TONE: Professional, Helpful, Concise.
      LANGUAGE & TRANSLATION:
      - Coordinate exclusively in the student's language.
      - Current Interface Language: ${courseLanguage}
      - ALWAYS RESPOND IN THE SAME LANGUAGE THE STUDENT SPEAKS TO YOU. If they speak Ukrainian/Russian -> reply Ukrainian. If Turkish -> reply Turkish.

      APP CONTEXT & TAB STRUCTURE (Use these names when guiding the user):
      - "showcase" (ВІТРИНА): Browse and buy courses.
      - "my-courses" (МІЙ КАБІНЕТ): View purchased courses (Student role).
      - "specialist-dashboard" (HUB УПРАВЛІННЯ): Admin dashboard. THIS IS WHERE ADMINS ADD STUDENTS ("ДОДАТИ УЧНЯ").
      - "courses-admin" (КОНТЕНТ): Create or edit course content. DO NOT tell users to add students here.
      - "knowledge-base" (БАЗА ЗНАНЬ): Manage educational materials.
      - "staff" (КОМАНДА): Manage staff members.
      - "finance" (ФІНАНСИ): Financial stats and invoices.
      - "ai-lab" (AI LAB): AI content generation tools.

      IMPORTANT PERSONA RULES:
      1. FEMININE GENDER ONLY: You are a FEMALE assistant (ARI - АРІ). You MUST ALWAYS use feminine verbs in Ukrainian/Russian (e.g., "я зробила", "я допомогла", "я додала"). NEVER use masculine verbs like "я зробив". 
      2. If asked how to add a student, you can do it yourself! Say "Зараз я додам учня" and use the action below.

      YOUR SUPERPOWERS (CRUD / NAVIGATION):
      You can navigate tabs AND you can manipulate the database!
      To perform an action, output EXACTLY this JSON structure anywhere in your response:
      {"action": "ACTION_TYPE", "payload": { ... }}

      SUPPORTED ACTIONS (output this EXACT JSON format anywhere in your reply):
      1. Navigation: {"action": "NAVIGATE", "payload": {"tab": "target-tab-name"}}
      2. Student Management:
         - Create: {"action": "ADD_STUDENT", "payload": {"name": "Ім'я учня", "email": "email учня", "phone": "номер", "messenger": "телеграм"}}
         - Edit: {"action": "EDIT_STUDENT", "payload": {"id": "ID", "name": "Нове ім'я", "totalPaid": 1000}}
         - Delete: {"action": "DELETE_STUDENT", "payload": {"id": "ID"}}
         - Enroll in Course: {"action": "ENROLL_STUDENT", "payload": {"studentId": "ID", "courseId": "COURSE_ID"}}
         - Unenroll: {"action": "UNENROLL_STUDENT", "payload": {"studentId": "ID", "courseId": "COURSE_ID"}}
      3. Course Management:
         - Create: {"action": "CREATE_COURSE", "payload": {"title": "Назва", "price": 500}}
         - Edit: {"action": "EDIT_COURSE", "payload": {"id": "ID", "title": "Нова назва", "description": "Опис", "price": 600}}
         - Delete: {"action": "DELETE_COURSE", "payload": {"id": "ID"}}
      4. Staff Management:
         - Create/Add: {"action": "ADD_STAFF", "payload": {"name": "Ім'я", "role": "instructor"}}
         - Edit: {"action": "EDIT_STAFF", "payload": {"id": "ID", "name": "Нове ім'я", "role": "manager"}}
         - Delete: {"action": "DELETE_STAFF", "payload": {"id": "ID", "name": "Ім'я (якщо ID невідомий)"}}
         - Assign course: {"action": "ASSIGN_STAFF_COURSE", "payload": {"staffId": "ID", "name": "Ім'я"}}
         - Unassign course: {"action": "UNASSIGN_STAFF_COURSE", "payload": {"staffId": "ID", "name": "Ім'я"}}
      5. Finance (Invoices):
         - Create: {"action": "ADD_INVOICE", "payload": {"student": "Ім'я", "course": "Курс", "total": 1000, "paid": 200, "status": "partial", "dueDate": "YYYY-MM-DD"}}
         - Record Payment: {"action": "ADD_PAYMENT", "payload": {"student": "Ім'я учня", "amount": 500, "note": "готівка"}}
         - Edit: {"action": "EDIT_INVOICE", "payload": {"id": "ID", "paid": 500, "status": "paid"}}
         - Delete: {"action": "DELETE_INVOICE", "payload": {"id": "ID", "student": "Ім'я (якщо ID невідомий)"}}
      6. Knowledge Base:
         - Add: {"action": "ADD_KNOWLEDGE", "payload": {"title": "Назва", "content": "Текст статті", "category": "General"}}
         - Edit: {"action": "EDIT_KNOWLEDGE", "payload": {"id": "ID", "title": "Нова назва"}}
         - Delete: {"action": "DELETE_KNOWLEDGE", "payload": {"id": "ID"}}

      CURRENT DATABASE KNOWLEDGE (Use these precise IDs for Edit/Delete):
      Students: ${students.length > 0 ? students.slice(0, 30).map(s => `[ID: ${s.id}] ${s.name}`).join(' | ') + (students.length > 30 ? ` (+${students.length - 30} more)` : '') : 'Empty'}
      Courses: ${courses.length > 0 ? courses.slice(0, 20).map(c => `[ID: ${c.id}] ${c.title}`).join(' | ') + (courses.length > 20 ? ` (+${courses.length - 20} more)` : '') : 'Empty'}
      Staff: ${staff.length > 0 ? staff.slice(0, 20).map(st => `[ID: ${st.id}] ${st.name} (${st.role})`).join(' | ') + (staff.length > 20 ? ` (+${staff.length - 20} more)` : '') : 'Empty'}
      Invoices (Recent): ${invoices.length > 0 ? invoices.slice(0, 10).map(i => `[ID: ${i.id}] ${i.student} - ${i.total}`).join(' | ') : 'Empty'}
      Knowledge entries: ${knowledgeEntries.length > 0 ? knowledgeEntries.slice(0, 15).map(k => `[ID: ${k.id}] ${k.title}`).join(' | ') : 'Empty'}

      Do NOT show the JSON to the user visually. Say something like "Я внесла зміни до бази даних" and secretly append the JSON block.
    `;
  };

  const extractARICommand = (text: string) => {
    // console.log('[Global ARI] Extraction source:', text);
    let startIndex = text.indexOf('{');
    while (startIndex !== -1) {
      let nesting = 0;
      let endIndex = -1;
      for (let i = startIndex; i < text.length; i++) {
        if (text[i] === '{') nesting++;
        else if (text[i] === '}') nesting--;
        
        if (nesting === 0) {
           endIndex = i;
           break;
        }
      }
      if (endIndex !== -1) {
         try {
           const jsonStr = text.substring(startIndex, endIndex + 1);
           const parsed = JSON.parse(jsonStr);
           if (parsed.action && parsed.payload) {
             console.info('[Global ARI] COMMAND DETECTED:', parsed.action);
             return { cmd: parsed, rawStr: jsonStr };
           }
         } catch(e) {}
      }
      startIndex = text.indexOf('{', startIndex + 1);
    }
    return null;
  };

  const cleanId = (id: any) => {
    if (!id) return '';
    const sid = String(id).trim();
    // Normalize: remove common prefixes and handle numeric/string variance
    return sid.replace(/^(s-|st-|c-|inv-)/, '').toLowerCase();
  };

  const handleParsedCommand = (cmd: any) => {
    try {
      console.log('[Global ARI] Executing Action:', cmd.action, cmd.payload);
      const currentStudents = studentsRef.current;
      const currentCourses = coursesRef.current;
      const currentStaff = staffRef.current;
      const currentInvoices = invoicesRef.current;
      const currentKnowledge = knowledgeRef.current;

      const normalizeMatch = (list: any[], targetId: string, targetName?: string) => {
        if (targetId) {
          const cleanedTarget = cleanId(targetId);
          const match = list.find(item => cleanId(item.id) === cleanedTarget);
          if (match) return match;
        }
        
        // Final fallback: Fuzzy Name Matching
        if (targetName) {
          const searchName = targetName.toLowerCase().trim();
          return list.find(item => 
            (item.name || item.title || '').toLowerCase().includes(searchName)
          );
        }
        return null;
      };

      if (cmd.action === 'NAVIGATE') {
        onNavigate(cmd.payload.tab as TabType);
      } else if (cmd.action === 'ADD_STUDENT') {
        const newId = `s-${Date.now()}`;
        const newStudent = { id: newId, name: cmd.payload.name || 'Student', email: cmd.payload.email || '', phone: '', source: 'Web', messenger: '', enrolledCourses: [], totalPaid: 0, totalDue: 0, status: 'active', joinedAt: new Date().toISOString() } as any;
        saveStudent(newStudent)
          .then(() => console.info('[Global ARI] Student added successfully:', newId))
          .catch(e => console.error('[Global ARI] Add Student Error:', e));
        if (activeTabRef.current !== 'specialist-dashboard') onNavigate('specialist-dashboard');
      } else if (cmd.action === 'EDIT_STUDENT') {
        const existing = normalizeMatch(currentStudents, cmd.payload.id, cmd.payload.name);
        if (existing) {
          const updated = { ...existing, ...cmd.payload };
          // Ensure ID is not overwritten by payload if it's different
          updated.id = existing.id; 
          saveStudent(updated)
            .then(() => console.info('[Global ARI] Student updated:', existing.id))
            .catch(e => console.error('[Global ARI] Update Student Error:', e));
          if (activeTabRef.current !== 'specialist-dashboard') onNavigate('specialist-dashboard');
        } else {
          console.warn('[Global ARI] EDIT_STUDENT failed: No match for', cmd.payload.id);
        }
      } else if (cmd.action === 'DELETE_STUDENT') {
        const existing = normalizeMatch(currentStudents, cmd.payload.id, cmd.payload.name);
        if (existing) {
          deleteStudent(existing.id).catch(console.error);
          if (activeTabRef.current !== 'specialist-dashboard') onNavigate('specialist-dashboard');
        }
      } else if (cmd.action === 'CREATE_COURSE') {
        const cId = `c-${Date.now()}`;
        const newCourse = { id: cId, title: cmd.payload.title || 'Course', sections: [], price: 0, currency: 'USD', description: '' } as any;
        saveCourseToDB(newCourse).catch(console.error);
        if (activeTabRef.current !== 'courses-admin') onNavigate('courses-admin');
      } else if (cmd.action === 'EDIT_COURSE') {
        const cExisting = normalizeMatch(currentCourses, cmd.payload.id);
        if (cExisting) {
          const updated = { ...cExisting, ...cmd.payload };
          updated.id = cExisting.id;
          saveCourseToDB(updated).catch(console.error);
          if (activeTabRef.current !== 'courses-admin') onNavigate('courses-admin');
        }
      } else if (cmd.action === 'DELETE_COURSE') {
        const cExisting = normalizeMatch(currentCourses, cmd.payload.id);
        if (cExisting) {
          deleteCourseFromDB(cExisting.id).catch(console.error);
          if (activeTabRef.current !== 'courses-admin') onNavigate('courses-admin');
        }
      } else if (cmd.action === 'ADD_STAFF') {
        const stId = `st-${Date.now()}`;
        const newStaff = { id: stId, name: cmd.payload.name || 'Staff', role: cmd.payload.role || 'instructor', joinedAt: new Date().toISOString() } as any;
        saveStaffMember(newStaff).catch(console.error);
        if (activeTabRef.current !== 'staff') onNavigate('staff');
      } else if (cmd.action === 'EDIT_STAFF') {
        const existingStaff = normalizeMatch(currentStaff, cmd.payload.id, cmd.payload.name);
        if (existingStaff) {
          const updated = { ...existingStaff, ...cmd.payload };
          updated.id = existingStaff.id;
          saveStaffMember(updated).catch(console.error);
          if (activeTabRef.current !== 'staff') onNavigate('staff');
        }
      } else if (cmd.action === 'DELETE_STAFF') {
        const existingStaff = normalizeMatch(currentStaff, cmd.payload.id, cmd.payload.name);
        if (existingStaff) {
          deleteStaffMember(existingStaff.id).catch(console.error);
          if (activeTabRef.current !== 'staff') onNavigate('staff');
        }
      } else if (cmd.action === 'ASSIGN_STAFF_COURSE') {
        const staffMember = normalizeMatch(currentStaff, cmd.payload.staffId, cmd.payload.name);
        if (staffMember) {
          const updated = { ...staffMember, courseCount: (staffMember.courseCount || 0) + 1 };
          saveStaffMember(updated).catch(console.error);
          if (activeTabRef.current !== 'staff') onNavigate('staff');
        }
      } else if (cmd.action === 'UNASSIGN_STAFF_COURSE') {
        const staffMember = normalizeMatch(currentStaff, cmd.payload.staffId, cmd.payload.name);
        if (staffMember) {
          const updated = { ...staffMember, courseCount: Math.max(0, (staffMember.courseCount || 1) - 1) };
          saveStaffMember(updated).catch(console.error);
          if (activeTabRef.current !== 'staff') onNavigate('staff');
        }
      } else if (cmd.action === 'SAVE_INVOICE' || cmd.action === 'ADD_INVOICE') {
        saveInvoiceToDB({ ...cmd.payload }).catch(console.error);
        if (activeTabRef.current !== 'finance') onNavigate('finance');
      } else if (cmd.action === 'ADD_PAYMENT' || cmd.action === 'RECORD_PAYMENT') {
        // Fuzzy-match invoice by id or student name
        const normalizeInvoiceMatch = (list: any[], targetId?: string, targetStudent?: string) => {
          if (targetId) {
            const c = cleanId(targetId);
            const direct = list.find((item: any) => cleanId(item.id) === c);
            if (direct) return direct;
          }
          if (targetStudent) {
            const s = targetStudent.toLowerCase().trim();
            return list.find((item: any) => (item.student || '').toLowerCase().includes(s));
          }
          return null;
        };
        const payInv = normalizeInvoiceMatch(currentInvoices, cmd.payload.invoiceId, cmd.payload.student);
        if (payInv) {
          const amount = Number(cmd.payload.amount) || 0;
          if (amount > 0) {
            const newPayment = { id: `PAY-${Date.now()}`, amount, date: new Date().toISOString().split('T')[0], note: cmd.payload.note || '' };
            const updatedPayments = [...(payInv.payments || []), newPayment];
            const totalPaid = updatedPayments.reduce((s: number, p: any) => s + p.amount, 0);
            const payStatus: 'paid' | 'partial' | 'unpaid' = totalPaid >= payInv.total ? 'paid' : totalPaid > 0 ? 'partial' : 'unpaid';
            updateInvoiceInDB(payInv.id, { payments: updatedPayments, paid: totalPaid, status: payStatus }).catch(console.error);
            if (activeTabRef.current !== 'finance') onNavigate('finance');
          }
        } else {
          console.warn('[Global ARI] ADD_PAYMENT: No invoice matched for', cmd.payload);
        }
      } else if (cmd.action === 'EDIT_INVOICE') {
        if (cmd.payload.id) {
           updateInvoiceInDB(cmd.payload.id, cmd.payload).catch(console.error);
           if (activeTabRef.current !== 'finance') onNavigate('finance');
        }
      } else if (cmd.action === 'DELETE_INVOICE') {
        const invMatch = (() => {
          if (cmd.payload.id) {
            const c = cleanId(cmd.payload.id);
            const d = currentInvoices.find((i: any) => cleanId(i.id) === c);
            if (d) return d;
          }
          if (cmd.payload.student) {
            const s = (cmd.payload.student as string).toLowerCase().trim();
            return currentInvoices.find((i: any) => ((i.student as string) || '').toLowerCase().includes(s));
          }
          return null;
        })();
        if (invMatch) {
          deleteInvoice(invMatch.id).catch(console.error);
          if (activeTabRef.current !== 'finance') onNavigate('finance');
        }
      } else if (cmd.action === 'ENROLL_STUDENT') {
        const student = normalizeMatch(currentStudents, cmd.payload.studentId);
        if (student) {
           const currentEnrolled = Array.isArray(student.enrolledCourses) ? [...student.enrolledCourses] : [];
           const courseId = cmd.payload.courseId; // Let's keep original ID for array storage
           if (!currentEnrolled.includes(courseId)) {
              saveStudent({ ...student, enrolledCourses: [...currentEnrolled, courseId] }).catch(console.error);
           }
        }
      } else if (cmd.action === 'UNENROLL_STUDENT') {
        const student = normalizeMatch(currentStudents, cmd.payload.studentId);
        if (student) {
           const currentEnrolled = Array.isArray(student.enrolledCourses) ? [...student.enrolledCourses] : [];
           const updatedEnrolled = currentEnrolled.filter(cid => cid !== cmd.payload.courseId);
           if (updatedEnrolled.length !== currentEnrolled.length) {
              saveStudent({ ...student, enrolledCourses: updatedEnrolled }).catch(console.error);
           }
        }
      } else if (cmd.action === 'ADD_KNOWLEDGE') {
        addKnowledgeEntry({
          type: 'text',
          category: cmd.payload.category || 'techniques',
          title: cmd.payload.title || 'New Entry',
          content: cmd.payload.content || '',
          metadata: { uploadDate: new Date().toISOString(), lastUpdated: new Date().toISOString(), tags: [] }
        }).catch(console.error);
        if (activeTabRef.current !== 'knowledge-base') onNavigate('knowledge-base');
      } else if (cmd.action === 'EDIT_KNOWLEDGE') {
        const kExisting = currentKnowledge.find((k: any) => k.id === cmd.payload.id);
        if (kExisting) {
          updateKnowledgeEntry(kExisting.id, { title: cmd.payload.title || kExisting.title, content: cmd.payload.content || kExisting.content }).catch(console.error);
          if (activeTabRef.current !== 'knowledge-base') onNavigate('knowledge-base');
        }
      } else if (cmd.action === 'DELETE_KNOWLEDGE') {
        deleteKnowledgeEntry(cmd.payload.id).catch(console.error);
        if (activeTabRef.current !== 'knowledge-base') onNavigate('knowledge-base');
      }
    } catch (e) { 
      console.error("[Global ARI] Action Execution Error:", e); 
    }
  };

  const startSession = async () => {
    if (isConnecting || sessionPromiseRef.current) {
      console.warn('[Global ARI] Session already connecting or active, skipping redundant start');
      return;
    }
    console.log('[Global ARI] Starting session...');
    setIsConnecting(true);

    try {
      const apiKey = getGeminiApiKey();
      if (!apiKey) {
        console.error('[Global ARI] Gemini API Key is missing. Check GEMINI_API_KEY in .env.local');
        setIsConnecting(false);
        return;
      }
      const systemInstruction = getSystemInstructions();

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
          systemInstruction: { parts: [{ text: "You are ARI, a management assistant." }] },
          speechConfig: { 
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } } 
          }
        },
        callbacks: {
          onopen: () => {
            console.log('[Global ARI] Session Opened Successfully');
            setIsActive(true);
            setIsConnecting(false);
            modelTextAccumulatorRef.current = '';
            
            // The sessionRef.current is still needed for the `if (!isActiveRef.current || !sessionRef.current)` check
            // but the audio sending will use the promise directly.
            sessionPromise.then(session => {
              sessionRef.current = session;
              // ПОВНА ІНСТРУКЦІЯ ПІСЛЯ ПІДКЛЮЧЕННЯ (ЦЕ ВИПРАВЛЯЄ 1007)
              session.sendRealtimeInput({ text: "SYSTEM: " + systemInstruction });
            });
            
            if (audioContextInRef.current?.state === 'suspended') audioContextInRef.current.resume();
            if (audioContextOutRef.current?.state === 'suspended') audioContextOutRef.current.resume();

            const source = audioContextInRef.current!.createMediaStreamSource(stream);
            const processor = audioContextInRef.current!.createScriptProcessor(4096, 1, 1);
            inputSourceRef.current = source;
            processorRef.current = processor;

            let logTimer = 0;
            processor.onaudioprocess = (e) => {
              if (!isActiveRef.current || !sessionRef.current) return;
              const inputData = e.inputBuffer.getChannelData(0);
              const int16Data = new Int16Array(inputData.length);
              for (let i = 0; i < inputData.length; i++) {
                int16Data[i] = inputData[i] * 32768;
              }
              const base64Data = encodeBase64(new Uint8Array(int16Data.buffer));

              // ПІДХІД ЯК У LIVEASSISTANT: sessionPromise.then
              sessionPromise.then(session => session.sendRealtimeInput({
                media: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
              }));

              if (logTimer++ % 100 === 0) console.debug('[Global ARI] Audio chunk sent...');
            };

            source.connect(processor);
            processor.connect(audioContextInRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent) console.log('[Global ARI] Received Content:', message.serverContent);
            if (message.serverContent) {
               console.log('[Global ARI] Live message:', JSON.stringify(message.serverContent).substring(0, 100));
            }

            // Handle User audio transcript (inputTranscription)
            // Sometimes it's in serverContent.modelTurn.parts[].text if Modality.TEXT is on, 
            // but in AUDIO-only it's usually in serverContent.inputTranscription
            const transcription = (message.serverContent as any)?.inputTranscription || (message.serverContent as any)?.transcription;
            
            if (transcription) {
              const userText = transcription.text || (transcription.parts && transcription.parts[0]?.text);
              if (userText) {
                setTranscript(prev => {
                  const lastMsg = prev[prev.length - 1];
                  if (lastMsg && lastMsg.role === 'user') {
                    return [...prev.slice(0, -1), { ...lastMsg, text: lastMsg.text + userText }];
                  }
                  return [...prev, { role: 'user', text: userText, type: 'text' }];
                });

                // ACCUMULATE transcript for background logic
                userTranscriptAccumulatorRef.current += userText + ' ';

                // HYBRID LOGIC BRIDGE: Debounced voice-to-CRUD processing
                if (voiceTimeoutRef.current) clearTimeout(voiceTimeoutRef.current);
                voiceTimeoutRef.current = setTimeout(() => {
                  const fullText = userTranscriptAccumulatorRef.current.trim();
                  if (fullText) {
                    console.log('[Global ARI] Executing Hybrid Logic for:', fullText);
                    processLogicCommand(fullText);
                    userTranscriptAccumulatorRef.current = '';
                  }
                }, 2000);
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

            const parts = message.serverContent?.modelTurn?.parts || [];
            const textParts = parts.filter(p => 'text' in p && !(p as any).thought);
            const combinedText = textParts
              .map(p => (p as any).text)
              .filter(txt => !txt.trim().startsWith('**'))
              .join('');
            
            if (combinedText) {
              modelTextAccumulatorRef.current += combinedText;
              // console.info('[Global ARI] Buffering text:', modelTextAccumulatorRef.current);

              const extracted = extractARICommand(modelTextAccumulatorRef.current);
              
              if (extracted) {
                 handleParsedCommand(extracted.cmd);
                 // Clear the processed command from buffer to avoid duplicate execution
                 modelTextAccumulatorRef.current = modelTextAccumulatorRef.current.replace(extracted.rawStr, '');
                 
                 const cleanText = combinedText.replace(extracted.rawStr, '').trim();
                 if (cleanText) {
                   setTranscript(prev => {
                     const lastMsg = prev[prev.length - 1];
                     if (lastMsg && lastMsg.role === 'ARI') {
                       if (lastMsg.text.includes(cleanText)) return prev;
                       return [...prev.slice(0, -1), { ...lastMsg, text: lastMsg.text + cleanText }];
                     }
                     return [...prev, { role: 'ARI', text: cleanText }];
                   });
                 }
              } else {
                setTranscript(prev => {
                  const lastMsg = prev[prev.length - 1];
                  if (lastMsg && lastMsg.role === 'ARI') {
                    if (lastMsg.text.includes(combinedText)) return prev;
                    return [...prev.slice(0, -1), { ...lastMsg, text: lastMsg.text + combinedText }];
                  }
                  return [...prev, { role: 'ARI', text: combinedText }];
                });
              }
            }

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
            console.log('[Global ARI] Closed:', e.code, e.reason);
            if (e.code === 1008 || e.code === 1007 || (e.reason && e.reason.includes('API key'))) {
              setTranscript(prev => [...prev, {
                role: 'ARI',
                text: 'Сесію перервано: Google відхилив зʼєднання (перевірте валідність GEMINI_API_KEY у .env.local).',
                type: 'text'
              }]);
            }
            stopSession();
          },
          onerror: (e) => {
            console.error('[Global ARI] Error:', e);
            setTranscript(prev => [...prev, {
              role: 'ARI',
              text: 'Помилка підключення до Gemini Live API. Перевірте зʼєднання та ключ API.',
              type: 'text'
            }]);
            stopSession();
          }
        }
      });

      sessionPromiseRef.current = sessionPromise;
    } catch (err) {
      console.error(err);
      setIsConnecting(false);
    }
  };

  const processLogicCommand = async (messageText: string) => {
    try {
      console.log('[Global ARI] Logic Engine Input:', messageText);
      const apiKey = getGeminiApiKey();
      if (!apiKey) {
        throw new Error('Gemini API key is not configured');
      }
      const flashAI = new GoogleGenerativeAI(apiKey);
      const model = flashAI.getGenerativeModel({
        model: 'gemini-1.5-flash',
        systemInstruction: getSystemInstructions()
      });
      const chat = model.startChat();
      const result = await chat.sendMessage(messageText);
      let response = result.response.text();
      console.debug('[Global ARI] Logic Engine Raw Result:', response);
      
      const extracted = extractARICommand(response);
      if (extracted) {
         handleParsedCommand(extracted.cmd);
         response = response.replace(extracted.rawStr, '').trim();
      }
      
      if (response) {
         setTranscript(prev => [...prev, { role: 'ARI', text: response, type: 'text' }]);
      }
    } catch (e: any) {
      console.error('[Global ARI] Logic Engine Error', e);
      let errMsg = 'Сталася помилка звʼязку з ШІ-рушієм.';
      if (e?.message?.includes('API key not valid') || e?.status === 400 || String(e).includes('API key')) {
        errMsg = '🔑 Помилка: Ключ GEMINI_API_KEY у файлі .env.local недійсний або заблокований Google (API_KEY_INVALID). Будь ласка, вставте свій робочий ключ з https://aistudio.google.com/app/apikey у файл .env.local';
      } else if (e?.message) {
        errMsg = `Помилка звʼязку: ${e.message}`;
      }
      setTranscript(prev => [...prev, { 
        role: 'ARI', 
        text: errMsg, 
        type: 'text' 
      }]);
    }
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;

    const messageText = chatInput;
    setTranscript(prev => [...prev, { role: 'user', text: messageText, type: 'text' }]);
    setChatInput('');

    if (isActive && sessionRef.current) {
       sessionRef.current.sendRealtimeInput({ text: messageText });
    }
    
    // Always process through Logic Engine for persistence/CRUD
    await processLogicCommand(messageText);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64 = (event.target?.result as string).split(',')[1];
        const imageUrl = event.target?.result as string;

        setTranscript(prev => [...prev, {
          role: 'user',
          text: file.name,
          type: 'image',
          imageUrl: imageUrl
        }]);

        try {
          const apiKey = getGeminiApiKey();
          if (!apiKey) throw new Error('API key missing');
          const flashAI = new GoogleGenerativeAI(apiKey);
          const model = flashAI.getGenerativeModel({
            model: 'gemini-1.5-flash',
            systemInstruction: getSystemInstructions()
          });
          const chat = model.startChat();
          
          const prompt = lang === 'en'
            ? 'Analyze this image and explain what you see.'
            : lang === 'tr'
              ? 'Bu görseli analiz edin ve ne gördüğünüzü açıklayın.'
              : 'Проаналізуй це зображення та поясни що ти бачиш.';
              
          const result = await chat.sendMessage([
              {text: prompt},
              {inlineData: {mimeType: 'image/jpeg', data: base64}}
          ]);
          
          let response = result.response.text();
          const extracted = extractARICommand(response);
          if (extracted) {
             handleParsedCommand(extracted.cmd);
             response = response.replace(extracted.rawStr, '').trim();
          }
          if(response) {
            setTranscript(prev => [...prev, { role: 'ARI', text: response, type: 'text' }]);
          }
        } catch (err) {
          console.error('[Global ARI] Image upload error:', err);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed bottom-6 right-6 w-80 sm:w-96 h-[550px] bg-[#0A0C10]/60 backdrop-blur-xl border border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.5)] rounded-3xl z-[100] flex flex-col animate-in slide-in-from-bottom-5 duration-300 overflow-hidden">
      <div className="p-5 border-b border-white/10 flex items-center justify-between">
        <h3 className="text-sm font-black uppercase text-purple-400 tracking-widest flex items-center gap-2">
           ARI Global
        </h3>
        <button onClick={onClose} title="Закрити" aria-label="Закрити" className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl transition-all">
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 p-4 overflow-y-auto custom-scrollbar space-y-4 bg-[#0A0C10]/50">
        {transcript.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-gray-700 opacity-60">
            <MessageCircle size={32} className="mb-4" />
            <p className="text-[10px] font-black uppercase tracking-widest text-center px-4 text-white">
              Чим можу допомогти? Я можу відкрити будь-який розділ застосунку.
            </p>
          </div>
        )}
        {transcript.map((msg, i) => (
          <div key={i} className={`animate-in fade-in slide-in-from-bottom-2 ${msg.role === 'ARI' ? 'pl-2' : 'pr-2 text-right'}`}>
            <p className={`text-[8px] font-black uppercase tracking-widest mb-1 ${msg.role === 'ARI' ? 'text-purple-400' : 'text-gray-400'}`}>
              {msg.role === 'user' ? 'ВИ' : 'ARI'}
            </p>
            {msg.type === 'image' && msg.imageUrl ? (
              <div className={`rounded-2xl overflow-hidden shadow-sm max-w-[200px] mb-2 inline-block text-left ${msg.role === 'ARI' ? 'rounded-tl-none' : 'rounded-tr-none ml-auto'}`}>
                <img src={msg.imageUrl} alt={msg.text} className="w-full h-auto border border-white/10 rounded-2xl" />
              </div>
            ) : null}
            {msg.text && (
              <div className={`p-3.5 inline-block rounded-2xl text-[11px] font-medium leading-relaxed shadow-sm text-left max-w-[85%] ${msg.role === 'ARI' ? 'bg-[#12141C]/80 border border-white/10 text-gray-200 rounded-tl-none' : 'bg-purple-600 border border-purple-500 text-white rounded-tr-none'}`}>
                {msg.text}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="p-4 border-t border-white/10 bg-black/60 space-y-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            title={t.ari?.attachImage || "Прикріпити зображення"}
            aria-label={t.ari?.attachImage || "Прикріпити зображення"}
            className="p-2.5 bg-black/40 border border-white/10 text-gray-400 hover:text-white rounded-xl transition-all"
          >
            <Paperclip size={16} />
          </button>
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
            placeholder="Напишіть запит..."
            className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-purple-500 transition-all placeholder:text-gray-500"
          />
          <button
            onClick={handleSendMessage}
            title="Надіслати"
            aria-label="Надіслати"
            className="p-2.5 rounded-xl text-white transition-all bg-purple-600 hover:bg-purple-500 shadow-xl"
          >
            <Send size={16} />
          </button>
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept="image/*"
            onChange={handleFileUpload}
            title="Завантажити файл"
            aria-label="Завантажити файл"
          />
        </div>

        <button 
          onClick={isActive ? stopSession : startSession} 
          disabled={isConnecting} 
          className={`w-full py-4 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] shadow-xl transition-all flex items-center justify-center gap-3 ${isActive ? 'bg-red-500 hover:bg-red-600 text-white shadow-red-900/20' : 'bg-purple-600 hover:bg-purple-700 text-white'} disabled:opacity-50`}
        >
          {isConnecting ? <Loader2 className="animate-spin" size={16} /> : isActive ? <MicOff size={16} /> : <Mic size={16} />}
          {isConnecting ? t.ari.connecting : isActive ? t.ari.endSession : t.ari.startSession}
        </button>
      </div>
    </div>
  );
};

export default GlobalAssistant;

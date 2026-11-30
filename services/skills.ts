import { addDoc, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { AuditLogEntry, Course, Invoice, Skill, SkillRisk, Student, UserRole } from '../types';

// ─── Дії ARI: підписи та ризик ──────────────────────────────────────────────
// Ризик визначається ДІЄЮ, а не скілом: read — виконується одразу,
// write/destructive — лише після підтвердження користувача.
export const ACTION_META: Record<string, { label: string; risk: SkillRisk }> = {
  NAVIGATE: { label: 'Перехід до розділу', risk: 'read' },
  ADD_STUDENT: { label: 'Додати студента', risk: 'write' },
  EDIT_STUDENT: { label: 'Змінити студента', risk: 'write' },
  DELETE_STUDENT: { label: 'Видалити студента', risk: 'destructive' },
  ENROLL_STUDENT: { label: 'Зарахувати на курс', risk: 'write' },
  UNENROLL_STUDENT: { label: 'Відрахувати з курсу', risk: 'write' },
  CREATE_COURSE: { label: 'Створити програму', risk: 'write' },
  EDIT_COURSE: { label: 'Змінити програму', risk: 'write' },
  DELETE_COURSE: { label: 'Видалити програму', risk: 'destructive' },
  ADD_STAFF: { label: 'Додати співробітника', risk: 'write' },
  EDIT_STAFF: { label: 'Змінити співробітника', risk: 'write' },
  DELETE_STAFF: { label: 'Видалити співробітника', risk: 'destructive' },
  ASSIGN_STAFF_COURSE: { label: 'Призначити програму співробітнику', risk: 'write' },
  UNASSIGN_STAFF_COURSE: { label: 'Зняти програму зі співробітника', risk: 'write' },
  ADD_INVOICE: { label: 'Створити рахунок', risk: 'write' },
  SAVE_INVOICE: { label: 'Зберегти рахунок', risk: 'write' },
  EDIT_INVOICE: { label: 'Змінити рахунок', risk: 'write' },
  DELETE_INVOICE: { label: 'Видалити рахунок', risk: 'destructive' },
  ADD_PAYMENT: { label: 'Записати оплату', risk: 'write' },
  RECORD_PAYMENT: { label: 'Записати оплату', risk: 'write' },
  ADD_KNOWLEDGE: { label: 'Додати статтю в базу знань', risk: 'write' },
  REMEMBER: { label: 'Запам’ятати в базі знань ARI', risk: 'write' },
  ANSWER_GAP: { label: 'Відповісти на питання студента', risk: 'write' },
  EDIT_KNOWLEDGE: { label: 'Змінити статтю', risk: 'write' },
  DELETE_KNOWLEDGE: { label: 'Видалити статтю', risk: 'destructive' },
};

export const ALL_ACTIONS = Object.keys(ACTION_META);

// Невідома дія вважається write: вона не виконається, але не пройде без підтвердження.
export const getActionRisk = (action: string): SkillRisk => ACTION_META[action]?.risk ?? 'write';

// Політика ролей (клієнтська; справжній захист — правила Firestore).
const ROLE_POLICY: Record<UserRole, '*' | string[]> = {
  admin: '*',
  specialist: ['NAVIGATE', 'ADD_KNOWLEDGE', 'EDIT_KNOWLEDGE', 'REMEMBER', 'ANSWER_GAP'],
  student: ['NAVIGATE'],
  guest: ['NAVIGATE'],
};

export const isActionAllowedForRole = (role: UserRole, action: string): boolean => {
  const policy = ROLE_POLICY[role] ?? [];
  return policy === '*' ? action in ACTION_META : policy.includes(action);
};

export const describeCommand = (cmd: { action: string; payload?: Record<string, any> }): string => {
  const label = ACTION_META[cmd.action]?.label ?? cmd.action;
  const details = Object.entries(cmd.payload ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(', ');
  return details ? `${label} — ${details.slice(0, 220)}` : label;
};

// ─── Парсер JSON-команд із відповіді ARI ────────────────────────────────────
export interface ParsedAriCommand {
  action: string;
  skill?: string;
  payload?: Record<string, any>;
}

export const parseAriCommands = (rawText: string): { cleanText: string; commands: ParsedAriCommand[] } => {
  const commands: ParsedAriCommand[] = [];
  let cleanText = rawText;

  // 1. Витягуємо ```json ... ``` блоки
  cleanText = cleanText.replace(/```(?:json)?\s*([\s\S]*?)```/gi, (match, block) => {
    const trimmed = block.trim();
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      let hasAction = false;
      for (const item of list) {
        if (item && typeof item === 'object' && typeof item.action === 'string') {
          commands.push(item as ParsedAriCommand);
          hasAction = true;
        }
      }
      return hasAction ? '' : match;
    } catch {
      return match;
    }
  });

  // 2. Запасний варіант: окремий JSON-рядок з "action" наприкінці тексту
  if (commands.length === 0) {
    const trailingMatch = cleanText.match(/(\{\s*"action"\s*:[\s\S]*\})\s*$/);
    if (trailingMatch) {
      try {
        const parsed = JSON.parse(trailingMatch[1]);
        if (parsed && typeof parsed.action === 'string') {
          commands.push(parsed as ParsedAriCommand);
          cleanText = cleanText.slice(0, trailingMatch.index).trim();
        }
      } catch {
        // ігноруємо невалідний фрагмент
      }
    }
  }

  return { cleanText: cleanText.trim(), commands };
};

// ─── Стандартні скіли ───────────────────────────────────────────────────────
export const DEFAULT_SKILLS: Skill[] = [
  {
    id: 'morning_brief',
    title: 'Ранковий бриф',
    description: 'Коротка картина дня: борги, нові студенти, надходження.',
    roles: ['admin'],
    trigger: 'voice',
    reads: ['invoices', 'students', 'courses'],
    actions: ['NAVIGATE'],
    risk: 'read',
    enabled: true,
    builtIn: true,
    instructions: [
      'Мета: за 30 секунд дати адміну картину дня.',
      '1. Бери цифри ЛИШЕ з блоку SKILL DATA: загальний борг, прострочені рахунки, платежі цього місяця, нові студенти за 7 днів, студенти на паузі.',
      '2. Відповідь — максимум 5 коротких пунктів за важливістю: (а) прострочені рахунки, (б) нові студенти без зарахування на програму, (в) надходження за місяць, (г) студенти на паузі, (д) одна рекомендована дія на сьогодні.',
      '3. Не вигадуй цифри. Якщо даних немає — так і скажи.',
      '4. Наприкінці запропонуй відкрити відповідний розділ, але не переходь, доки адмін не погодиться.',
    ].join('\n'),
  },
  {
    id: 'debt_followup',
    title: 'Борги та нагадування',
    description: 'Готує ввічливі нагадування про оплату і фіксує платежі.',
    roles: ['admin'],
    trigger: 'voice',
    reads: ['invoices', 'students'],
    actions: ['NAVIGATE', 'ADD_PAYMENT'],
    risk: 'write',
    enabled: true,
    builtIn: true,
    instructions: [
      'Мета: допомогти зібрати оплати без конфліктів.',
      '1. З SKILL DATA візьми рахунки overdue/unpaid/partial: спочатку найбільший борг і найстаріша дата.',
      '2. Для кожного (до 5 за раз) підготуй коротке ввічливе повідомлення мовою студента (якщо мова невітерна — українською): ім\'я, програма, сума боргу, зручний спосіб оплати. Без тиску і погроз.',
      '3. Ти НЕ надсилаєш повідомлень. Покажи текст адміну — він надішле його сам через месенджер або телефон студента (вони є в SKILL DATA).',
      '4. Якщо адмін каже, що студент заплатив, використай ADD_PAYMENT (student, amount, note). Дія виконається лише після підтвердження адміна.',
      '5. Не змінюй статус рахунку вручну: статус перераховується з платежів.',
    ].join('\n'),
  },
  {
    id: 'enroll_student',
    title: 'Зарахування студента',
    description: 'Оформлює нового студента: профіль, програма, рахунок.',
    roles: ['admin'],
    trigger: 'voice',
    reads: ['students', 'courses'],
    actions: ['NAVIGATE', 'ADD_STUDENT', 'ENROLL_STUDENT', 'ADD_INVOICE'],
    risk: 'write',
    enabled: true,
    builtIn: true,
    instructions: [
      'Мета: оформити нового студента за один діалог.',
      '1. Збери: ім\'я, контакт (телефон, email або месенджер), програма, повна сума, перший внесок (може бути 0), дата кінцевого платежу.',
      '2. Якщо чогось бракує — став одне питання за раз. Нічого не вигадуй.',
      '3. Перевір список студентів: чи немає дубліката за ім\'ям або контактом. Якщо є схожий — спитай, чи це той самий студент.',
      '4. Крок 1: ADD_STUDENT з name, phone, email, messenger і courseId (програма зі списку НАЯВНИХ НАПРЯМКІВ) — студента буде створено вже зарахованим.',
      '5. Крок 2: ADD_INVOICE з student (ім\'я), course (назва програми), total, paid, dueDate (YYYY-MM-DD), status.',
      '6. Кожна дія потребує підтвердження — перед кожною коротко скажи, що саме зміниться.',
      '7. Після виконання підсумуй: студент, програма, сума, внесено, залишок боргу.',
    ].join('\n'),
  },
  {
    id: 'teach_ari',
    title: 'Навчання ARI («запам’ятай»)',
    description: 'Викладач диктує факт, ARI записує його в базу знань після підтвердження.',
    roles: ['admin', 'specialist'],
    trigger: 'voice',
    reads: ['knowledgeBase'],
    actions: ['NAVIGATE', 'REMEMBER'],
    risk: 'write',
    enabled: true,
    builtIn: true,
    instructions: [
      'Мета: щоб ARI надалі відповідала студентам саме цим знанням.',
      '1. Тригери: «запам\'ятай», «запомни», «додай в базу», «hatırla». Бери зміст ДОСЛІВНО як сказав викладач: числа, часи, склади та назви не змінюй і не «покращуй».',
      '2. Якщо факт неоднозначний або неповний (немає умов, одиниць, винятків) — став одне уточнююче питання.',
      '3. Дія: REMEMBER з title (коротка назва), content (повний текст факту), category (одна з: company, services, products, techniques, brands, faq, prices; для внутрішнього — clients, students, finance, employees) і visibility (public — бачать усі, students — лише студенти, staff — лише персонал). Не знаєш — не став visibility, діятиме значення за категорією.',
      '4. Дія виконується лише після підтвердження викладача на екрані. Після виконання підтвердь, що запам\'ятала, і назви категорію та видимість.',
      '5. Не запам\'ятовуй те, що суперечить уже наявним даним, без попередження: спитай, чи замінити старе знання.',
    ].join('\n'),
  },
  {
    id: 'answer_gaps',
    title: 'Питання студентів без відповіді',
    description: 'Показує питання, на які ARI не знайшла відповідь у базі, і записує відповідь викладача.',
    roles: ['admin', 'specialist'],
    trigger: 'voice',
    reads: ['kbGaps'],
    actions: ['NAVIGATE', 'ANSWER_GAP'],
    risk: 'write',
    enabled: true,
    builtIn: true,
    instructions: [
      'Мета: закрити прогалини в базі знань.',
      '1. Бери питання з блоку SKILL DATA (OPEN QUESTIONS): спочатку ті, що ставили найчастіше (asks).',
      '2. Озвучуй по одному: питання і скільки разів його ставили. Не пропонуй свою відповідь як факт.',
      '3. Коли викладач відповідає — ANSWER_GAP з gapId і answer ДОСЛІВНО за викладачем. Дія виконається після підтвердження; відповідь стане знанням ARI і побачить студент, який питав.',
      '4. Якщо викладач каже «пропусти» — переходь до наступного, нічого не змінюючи.',
    ].join('\n'),
  },
  {
    id: 'lesson_prep',
    title: 'Підготовка до практики',
    description: 'Тези, матеріали та питання для перевірки під тему заняття.',
    roles: ['specialist'],
    trigger: 'voice',
    reads: ['courses'],
    actions: ['NAVIGATE'],
    risk: 'read',
    enabled: true,
    builtIn: true,
    instructions: [
      'Мета: за хвилину підготувати інструктора до заняття.',
      '1. Уточни тему або програму (список — у НАЯВНИХ НАПРЯМКАХ). Не вигадуй структуру програми, якої немає в даних.',
      '2. Дай: 3–5 ключових тез; чек-лист матеріалів та інструментів (пінцети, клей, стрічка, ламінат, праймер — лише релевантні темі); 3–5 запитань для перевірки розуміння.',
      '3. Окремо нагадай правила безпеки для теми: патч-тест, протипоказання, стерилізація інструментів.',
      '4. Не давай медичних рекомендацій понад стандартні правила безпеки процедури; при сумнівах радь звернутися до лікаря.',
    ].join('\n'),
  },
  {
    id: 'students_attention',
    title: 'Студенти, яким потрібна увага',
    description: 'Хто на паузі, без програми або з боргом — і що їм написати.',
    roles: ['specialist'],
    trigger: 'voice',
    reads: ['students'],
    actions: ['NAVIGATE'],
    risk: 'read',
    enabled: true,
    builtIn: true,
    instructions: [
      'Мета: допомогти куратору не загубити студентів.',
      '1. З SKILL DATA візьми студентів: статус on-hold, без зарахованої програми, з боргом. Дані про активність у практиці поки недоступні — не вигадуй їх і не роби висновків про «відставання».',
      '2. Покажи до 5 студентів за пріоритетом і причину, чому вони в списку.',
      '3. Для кожного запропонуй коротке дружнє повідомлення (текст), який куратор надішле сам.',
      '4. Фінансові деталі згадуй лише як «є непогашений залишок», без сум, якщо роль не admin.',
    ].join('\n'),
  },
];

// Firestore-документи перекривають стандартні скіли за id; власні скіли додаються.
export const mergeSkills = (stored: Skill[]): Skill[] => {
  const byId = new Map<string, Skill>(DEFAULT_SKILLS.map(s => [s.id, s]));
  stored.forEach(s => byId.set(s.id, { ...byId.get(s.id), ...s } as Skill));
  return Array.from(byId.values());
};

export const subscribeToSkills = (callback: (skills: Skill[]) => void) => {
  return onSnapshot(
    collection(db, 'skills'),
    snap => callback(mergeSkills(snap.docs.map(d => ({ ...(d.data() as Skill), id: d.id })))),
    err => {
      console.warn('[Skills] Firestore недоступний, використовую стандартні скіли:', err?.message);
      callback(DEFAULT_SKILLS);
    }
  );
};

export const saveSkill = async (skill: Skill) => {
  const clean = JSON.parse(JSON.stringify({ ...skill, updatedAt: new Date().toISOString() }));
  await setDoc(doc(db, 'skills', skill.id), clean);
};

// Для стандартного скіла видалення документа = скидання до заводських значень.
export const resetOrDeleteSkill = async (id: string) => {
  await deleteDoc(doc(db, 'skills', id));
};

export const skillsForRole = (skills: Skill[], role: UserRole): Skill[] => {
  if (role === 'admin') return skills.filter(s => s.enabled);
  if (role === 'specialist') return skills.filter(s => s.enabled && s.roles.includes('specialist'));
  return [];
};

// ─── Промпт та дані для ARI ─────────────────────────────────────────────────
export const buildSkillsPrompt = (skills: Skill[], role: UserRole): string => {
  const active = skillsForRole(skills, role);
  if (active.length === 0) return '';
  const blocks = active.map(s =>
    `[SKILL: ${s.id}] ${s.title} — ${s.description}\nAllowed actions: ${s.actions.join(', ') || 'none'}\nInstructions:\n${s.instructions}`
  ).join('\n\n');
  return `
      ARI SKILLS (routines for role "${role}"):
      When the user's request matches a skill by title or intent, follow its instructions step by step.
      Skills never grant extra permissions: use ONLY the actions listed in the skill.
      When you output an action JSON for a skill, append a JSON code block (\`\`\`json ... \`\`\`) with the field "skill" set to the skill id, e.g.:
      \`\`\`json
      {"action":"<ACTION>","skill":"<skill id>","payload":{...}}
      \`\`\`
      Available tabs for NAVIGATE: "showcase", "hub-3d", "specialist-dashboard", "courses-admin", "knowledge-base", "gaps", "ai-lab", "finance", "skills", "access", "live-assistant".
      Any action that changes data is NOT executed immediately: the user must confirm it on screen. Never say that the change is already made — say that you have prepared it and ask the user to confirm.

${blocks}
`;
};

const money = (n: number) => `${Math.round(n * 100) / 100}`;

export const buildSkillContext = (
  role: UserRole, invoices: Invoice[], students: Student[], courses: Course[],
  gaps: { id: string; question: string; asks: number }[] = []
): string => {
  if (role !== 'admin' && role !== 'specialist') return '';
  const now = new Date();
  const today = now.toISOString().split('T')[0];
  const monthPrefix = today.slice(0, 7);
  const weekAgo = now.getTime() - 7 * 86400000;
  const isAdmin = role === 'admin';
  const lines: string[] = [`SKILL DATA (as of ${today}):`];

  if (isAdmin) {
    const open = invoices.filter(i => i.status !== 'paid' && (i.total || 0) - (i.paid || 0) > 0);
    const overdue = open.filter(i => i.status === 'overdue' || (i.dueDate && i.dueDate < today));
    const totalDebt = open.reduce((s, i) => s + (i.total - (i.paid || 0)), 0);
    const paidThisMonth = invoices.flatMap(i => i.payments || [])
      .filter(p => typeof p.date === 'string' && p.date.startsWith(monthPrefix))
      .reduce((s, p) => s + (p.amount || 0), 0);
    lines.push(`Total debt: ${money(totalDebt)}; open invoices: ${open.length}; overdue: ${overdue.length}; payments this month: ${money(paidThisMonth)}.`);
    const sorted = [...open].sort((a, b) => (b.total - b.paid) - (a.total - a.paid)).slice(0, 25);
    lines.push('Open invoices (id | student | course | total | paid | status | due | contact):');
    sorted.forEach(i => lines.push(
      `${i.id} | ${i.student} | ${i.course} | ${i.total} | ${i.paid || 0} | ${i.status} | ${i.dueDate || '-'} | ${i.studentMessenger || i.studentInstagram || i.studentPhone || i.studentEmail || '-'}`
    ));
  }

  const newStudents = students.filter(s => s.joinedAt && new Date(s.joinedAt).getTime() >= weekAgo);
  const noCourse = students.filter(s => !s.enrolledCourses || s.enrolledCourses.length === 0);
  const onHold = students.filter(s => s.status === 'on-hold');
  const withDebt = students.filter(s => (s.totalDue || 0) > 0);
  lines.push(`Students total: ${students.length}; joined last 7 days: ${newStudents.length}; without program: ${noCourse.length}; on hold: ${onHold.length}; with unpaid balance: ${withDebt.length}.`);
  const attention = [...onHold, ...noCourse, ...withDebt]
    .filter((s, i, arr) => arr.findIndex(x => x.id === s.id) === i).slice(0, 15);
  lines.push('Students needing attention (id | name | status | reason | contact):');
  attention.forEach(s => {
    const reasons = [
      s.status === 'on-hold' ? 'on-hold' : '',
      !s.enrolledCourses?.length ? 'no program' : '',
      (s.totalDue || 0) > 0 ? 'unpaid balance' : '',
    ].filter(Boolean).join('+');
    lines.push(`${s.id} | ${s.name} | ${s.status} | ${reasons} | ${s.messenger || s.phone || s.email || '-'}`);
  });
  lines.push(`Programs: ${courses.length}.`);
  if (gaps.length > 0) {
    lines.push('OPEN QUESTIONS from students without an answer in the knowledge base (id | asks | question):');
    [...gaps].sort((a, b) => b.asks - a.asks).slice(0, 10).forEach(g => lines.push(`${g.id} | ${g.asks} | ${g.question.slice(0, 160)}`));
  }
  return lines.map(l => '      ' + l).join('\n');
};

// ─── Журнал дій ARI ─────────────────────────────────────────────────────────
export const logAriAction = async (
  entry: Pick<AuditLogEntry, 'action' | 'status'> & Partial<Pick<AuditLogEntry, 'skillId' | 'reason'>> & { role: UserRole; payload?: unknown }
) => {
  try {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const record: AuditLogEntry = {
      actorUid: uid,
      actorRole: entry.role,
      action: entry.action,
      payload: JSON.stringify(entry.payload ?? {}).slice(0, 1500),
      status: entry.status,
      createdAt: new Date().toISOString(),
      ...(entry.skillId ? { skillId: entry.skillId } : {}),
      ...(entry.reason ? { reason: entry.reason } : {}),
    };
    await addDoc(collection(db, 'auditLog'), record);
  } catch (e) {
    console.warn('[Audit] Не вдалося записати журнал:', e);
  }
};

export const subscribeToAuditLog = (callback: (entries: AuditLogEntry[]) => void, max = 25) => {
  const q = query(collection(db, 'auditLog'), orderBy('createdAt', 'desc'), limit(max));
  return onSnapshot(
    q,
    snap => callback(snap.docs.map(d => ({ ...(d.data() as AuditLogEntry), id: d.id }))),
    () => callback([])
  );
};

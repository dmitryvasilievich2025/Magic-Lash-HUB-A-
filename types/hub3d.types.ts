import { UserRole } from '../types';

export type HubUserRole = 'guest' | 'student' | 'instructor' | 'admin';

export type HubZoneId =
  | 'welcome_hall'
  | 'magic_lash_zone'
  | 'inlei_zone'
  | 'instructor_lab'
  | 'admin_control';

export type AriMood = 'idle' | 'greeting' | 'listening' | 'guiding' | 'happy';

export interface HubZoneConfig {
  id: HubZoneId;
  title: string;
  subtitle: string;
  brandTag: 'HUB' | 'Magic Lash' | 'InLei' | 'Control';
  allowedRoles: HubUserRole[];
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  ariPosition: [number, number, number];
  ariWelcomeHint: Record<HubUserRole, string>;
}

export const HUB_ZONES: Record<HubZoneId, HubZoneConfig> = {
  welcome_hall: {
    id: 'welcome_hall',
    title: 'Центральний хол Magic Lash HUB',
    subtitle: 'Знайомство з простором та навігація з ARI',
    brandTag: 'HUB',
    allowedRoles: ['guest', 'student', 'instructor', 'admin'],
    cameraPosition: [0, 3.2, 8.5],
    cameraTarget: [0, 1.1, 0],
    ariPosition: [0, 0, 1.8],
    ariWelcomeHint: {
      guest: 'Вітаю у Magic Lash HUB! Я ARI. Покажу тобі напрямки Magic Lash та InLei і допоможу обрати старт.',
      student: 'З поверненням у Magic Lash HUB! Готова продовжити практику з нарощування чи ламінування?',
      instructor: 'Вітаю у Magic Lash HUB! Усі робочі зони готові до демонстрації та роботи зі студентами.',
      admin: 'Вітаю! Усі зони Magic Lash HUB активні. Можеш перейти до диспетчерської або оглянути локації.',
    },
  },
  magic_lash_zone: {
    id: 'magic_lash_zone',
    title: 'Зона Magic Lash',
    subtitle: 'Техніки та матеріали для нарощування вій',
    brandTag: 'Magic Lash',
    allowedRoles: ['guest', 'student', 'instructor', 'admin'],
    cameraPosition: [-4.2, 2.5, 4.2],
    cameraTarget: [-4.2, 1.0, -1.5],
    ariPosition: [-3.1, 0, -0.4],
    ariWelcomeHint: {
      guest: 'Це зона нарощування вій Magic Lash. Тут ти побачиш, як побудована система від базової постановки руки до складних об’ємів.',
      student: 'Ти в зоні Magic Lash. Обирай робочий стенд, щоб відкрити схему моделювання та чекліст кроку.',
      instructor: 'Зона Magic Lash: доступні схеми моделювання, еталонні приклади та картки контролю техніки.',
      admin: 'Зона Magic Lash: активний потік учасників та наповнення практичних модулів.',
    },
  },
  inlei_zone: {
    id: 'inlei_zone',
    title: 'Зона InLei',
    subtitle: 'Ламінування вій та брів на італійській системі InLei',
    brandTag: 'InLei',
    allowedRoles: ['guest', 'student', 'instructor', 'admin'],
    cameraPosition: [4.2, 2.5, 4.2],
    cameraTarget: [4.2, 1.0, -1.5],
    ariPosition: [3.1, 0, -0.4],
    ariWelcomeHint: {
      guest: 'Ласкаво просимо до простору InLei! Дізнайся, як працює преміальне ламінування вій і брів та якісні гіпоалергенні склади.',
      student: 'Ти в зоні InLei. Перевір послідовність нанесення складів, вибір валиків і таймінги процедури.',
      instructor: 'Зона InLei: відкриті протоколи процедур, нюанси роботи зі складами та приклади результатів.',
      admin: 'Зона InLei: статистика проходження модулів ламінування та інтересу лідів до напряму.',
    },
  },
  instructor_lab: {
    id: 'instructor_lab',
    title: 'Методична зона викладача',
    subtitle: 'Сценарії практики, розбір робіт та шаблони',
    brandTag: 'HUB',
    allowedRoles: ['instructor', 'admin'],
    cameraPosition: [-2.8, 2.6, -2.5],
    cameraTarget: [-2.8, 1.1, -5.5],
    ariPosition: [-1.9, 0, -4.3],
    ariWelcomeHint: {
      guest: '',
      student: '',
      instructor: 'Тут зібрані методичні матеріали Маргарити Гуліної, типові помилки новачків та сценарії розбору моделей.',
      admin: 'Методичний блок викладачів Magic Lash HUB.',
    },
  },
  admin_control: {
    id: 'admin_control',
    title: 'Диспетчерська Magic Lash HUB',
    subtitle: 'Ліди, статуси учасників та операційний контроль',
    brandTag: 'Control',
    allowedRoles: ['admin'],
    cameraPosition: [2.8, 3.0, -2.5],
    cameraTarget: [2.8, 1.2, -5.5],
    ariPosition: [1.9, 0, -4.3],
    ariWelcomeHint: {
      guest: '',
      student: '',
      instructor: '',
      admin: 'У диспетчерській ти бачиш активність гостей-лідів, прогрес студентів та швидкі переходи в CRM.',
    },
  },
};

export const HUB_ZONE_ORDER: HubZoneId[] = [
  'welcome_hall',
  'magic_lash_zone',
  'inlei_zone',
  'instructor_lab',
  'admin_control',
];

export const mapAppRoleToHubRole = (role: UserRole): HubUserRole => {
  if (role === 'specialist') return 'instructor';
  if (role === 'admin' || role === 'student' || role === 'guest') return role;
  return 'guest';
};

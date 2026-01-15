import { Language } from '../types';

export const getTranslations = (language: Language) => {
    const translations = {
        uk: {
            showcase: 'Вітрина',
            guestChat: 'ARI Помічник',
            myDashboard: 'Мій Кабінет',
            specialistHub: 'HUB Управління',
            aiCoach: 'ARI Коуч',
            content: 'Контент',
            knowledgeBase: 'База Знань',
            aiLab: 'AI Lab',
            finance: 'Фінанси',
            staff: 'Команда',
            syncActive: 'Cloud Sync Active',
            roles: { guest: 'Гість', student: 'Студент', specialist: 'Спеціаліст', admin: 'Адмін' },
            login: 'Увійти',
            paymentMethods: 'Варіанти оплати',
            price: 'Вартість',
            card: 'Картка',
            cash: 'Кеш',
            iban: 'IBAN'
        },
        en: {
            showcase: 'Showcase',
            guestChat: 'ARI Assistant',
            myDashboard: 'My Dashboard',
            specialistHub: 'HUB Control',
            aiCoach: 'ARI Coach',
            content: 'Content',
            knowledgeBase: 'Knowledge Base',
            aiLab: 'AI Lab',
            finance: 'Finance',
            staff: 'Team',
            syncActive: 'Cloud Sync Active',
            roles: { guest: 'Guest', student: 'Student', specialist: 'Specialist', admin: 'Admin' },
            login: 'Login',
            paymentMethods: 'Payment Methods',
            price: 'Price',
            card: 'Card',
            cash: 'Cash',
            iban: 'IBAN'
        }
    };
    return translations[language] || translations['uk'];
};

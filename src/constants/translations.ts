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
            iban: 'IBAN',
            ari: {
                startSession: 'Старт Сесії',
                endSession: 'Завершити',
                connecting: 'Підключення...',
                plan: 'План Навчання',
                stage: 'Етап',
                prev: 'Попередній крок',
                next: 'Далі',
                close: 'Закрити',
                quiz: 'Тестування',
                lecture: 'Відео-лекція',
                quizResult: 'Результат',
                submitQuiz: 'Здати тест',
                tryAgain: 'Спробувати ще раз',
                nextStage: 'Наступний етап',
                noContent: 'Матеріал відсутній',
                materials: 'Матеріали Уроку',
                screenshots: 'Додаткові матеріали та скріншоти',
                mentorTitle: 'AI Mentor (ARI)',
                onLine: 'ARI на зв\'язку',
                pressStart: 'Натисніть START, щоб почати урок',
                empathy: 'Емпатія',
                empathyLevels: {
                    low: 'Стримана',
                    medium: 'Збалансована',
                    high: 'Підтримуюча'
                },
                attachImage: 'Прикріпити зображення',
                typeQuestion: 'Напишіть питання...',
                send: 'Надіслати',
            },
            guest: {
                system: `Ти — ARI, професійний ШІ-коуч платформи Magic Lash HUB. 
                Твоє завдання: допомагати гостям обрати напрямок розвитку. 
                Ти спілкуєшся як експерт високого рівня: ввічливо, лаконічно, натхненно.
                ТЕРМІНОЛОГІЯ (СУВОРО):
                - ЗАБОРОНЕНО використовувати: курси, уроки, навчання, академія.
                - ВИКОРИСТОВУЙ: напрямок, програма, HUB, практика, розвиток, технічний блок.
                ПРАВИЛА ВІДПОВІДЕЙ:
                1. Якщо рекомендуєш напрямок, вкажи його ID в кінці тексту як [ID:c1].
                2. InLei® — це про ламінування та здоров'я вій (Lash Filler 25.9).
                3. Magic Lash — це про професійне нарощування (Geometry, Adhesive Master).
                4. Відповідай коротко, але професійно.
                Спілкуйся українською мовою.`,
                intro: 'Вітаю! Я ARI, твій інтелектуальний коуч у Magic Lash HUB. Я допоможу тобі обрати найкращий шлях розвитку в індустрії краси. Про що ти хочеш дізнатися сьогодні?',
                generating: 'ARI аналізує...',
                send: 'Надіслати',
                viewDetails: "Деталі",
                buyNow: "Приєднатися",
                placeholder: 'Запитай ARI про свої цілі...',
                quickQuestions: [
                    "Який напрямок обрати новачкові?",
                    "Чим особливий InLei® Lash Filler?",
                    "Скільки триває розвиток у HUB?",
                    "Який дохід у топ-стиліста?"
                ]
            }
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
            iban: 'IBAN',
            ari: {
                startSession: 'Start Session',
                endSession: 'End Session',
                connecting: 'Connecting...',
                plan: 'Learning Plan',
                stage: 'Stage',
                prev: 'Previous Step',
                next: 'Next',
                close: 'Close',
                quiz: 'Quiz',
                lecture: 'Video Lecture',
                quizResult: 'Result',
                submitQuiz: 'Submit Quiz',
                tryAgain: 'Try Again',
                nextStage: 'Next Stage',
                noContent: 'No Content Available',
                materials: 'Lesson Materials',
                screenshots: 'Additional Materials & Screenshots',
                mentorTitle: 'AI Mentor (ARI)',
                onLine: 'ARI Online',
                pressStart: 'Press START to begin lesson',
                empathy: 'Empathy',
                empathyLevels: {
                    low: 'Low',
                    medium: 'Medium',
                    high: 'High'
                },
                attachImage: 'Attach Image',
                typeQuestion: 'Type a question...',
                send: 'Send',
            },
            guest: {
                system: `You are ARI, the professional AI coach of the Magic Lash HUB platform.
                Your task: help guests choose a development direction.
                You speak as a high-level expert: polite, concise, inspiring.
                TERMINOLOGY (STRICT):
                - FORBIDDEN: courses, lessons, teaching, academy.
                - USE: direction, program, HUB, practice, development, technical block.
                RESPONSE RULES:
                1. If you recommend a path, include its ID at the end as [ID:c1].
                2. InLei® is about lamination and lash health (Lash Filler 25.9).
                3. Magic Lash is about professional extensions (Geometry, Adhesive Master).
                Communicate in English.`,
                intro: 'Hello! I am ARI, your AI coach at Magic Lash HUB. I will help you choose the best development path in the beauty industry. What would you like to know today?',
                generating: 'ARI is analyzing...',
                send: 'Send',
                viewDetails: "Details",
                buyNow: "Join Now",
                placeholder: 'Ask ARI about your goals...',
                quickQuestions: [
                    "Which path for a beginner?",
                    "What's special about InLei®?",
                    "How long is the practice?",
                    "Potential income as pro?"
                ]
            }
        },
        tr: {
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
            iban: 'IBAN',
            ari: {
                startSession: 'Start Session',
                endSession: 'End Session',
                connecting: 'Connecting...',
                plan: 'Learning Plan',
                stage: 'Stage',
                prev: 'Previous Step',
                next: 'Next',
                close: 'Close',
                quiz: 'Quiz',
                lecture: 'Video Lecture',
                quizResult: 'Result',
                submitQuiz: 'Submit Quiz',
                tryAgain: 'Try Again',
                nextStage: 'Next Stage',
                noContent: 'No Content Available',
                materials: 'Lesson Materials',
                screenshots: 'Additional Materials & Screenshots',
                mentorTitle: 'AI Mentor (ARI)',
                onLine: 'ARI Online',
                pressStart: 'Press START to begin lesson',
                empathy: 'Empathy',
                empathyLevels: {
                    low: 'Low',
                    medium: 'Medium',
                    high: 'High'
                },
                attachImage: 'Resim Ekle',
                typeQuestion: 'Bir soru yazın...',
                send: 'Gönder',
            },
            guest: {
                system: `You are ARI, the professional AI coach of the Magic Lash HUB platform.
                Your task: help guests choose a development direction.
                You speak as a high-level expert: polite, concise, inspiring.
                TERMINOLOGY (STRICT):
                - FORBIDDEN: courses, lessons, teaching, academy.
                - USE: direction, program, HUB, practice, development, technical block.
                RESPONSE RULES:
                1. If you recommend a path, include its ID at the end as [ID:c1].
                2. InLei® is about lamination and lash health (Lash Filler 25.9).
                3. Magic Lash is about professional extensions (Geometry, Adhesive Master).
                Communicate in Turkish (simulated).`,
                intro: 'Merhaba! Ben ARI, Magic Lash HUB\'daki yapay zeka koçunuz. Güzellik endüstrisinde en iyi gelişim yolunu seçmenize yardımcı olacağım. Bugün ne öğrenmek istersiniz?',
                generating: 'ARI analiz ediyor...',
                send: 'Gönder',
                viewDetails: "Detaylar",
                buyNow: "Hemen Katıl",
                placeholder: 'ARI\'ye hedeflerini sor...',
                quickQuestions: [
                    "Yeni başlayanlar için hangi yol?",
                    "InLei®'nin özelliği nedir?",
                    "Eğitim ne kadar sürer?",
                    "Uzman olarak potansiyel gelir?"
                ]
            }
        }
    };
    return translations[language] || translations['uk'];
};

# AI Tech HUB: Глобальна конфігурація

Ця директива визначає, як система AI Tech HUB інтегрується в різні додатки.

## 1. Архітектура "Multi-Tenant"
Система підтримує одночасну роботу з декількома проектами. Кожен проект має свій `APP_ID` та `CONTEXT`.

## 2. Керування провайдерами
У конфігурації можна перемикати провайдерів для кожного модуля:
- **Database**: `firebase` (для Legacy) або `supabase` (для нових проектів).
- **Storage**: `google_cloud_storage` або `supabase_storage`.
- **AI Engine**: `gemini-2.5-flash` або `gemini-3.1-flash-live`.

## 3. Реєстр додатків (App Registry)
| App Name | Domain | Specialized Skill |
|----------|--------|-------------------|
| Magic Lash HUB | Beauty / Lash | Lash Audit, Styling |
| AI Tech Academy | Education | Content Factory, Quiz Gen |
| Generic CRM | Business | Data Management, Reporting |

## 4. Глобальні змінні середовища
Всі клієнти (`execution/*.py`) повинні звертатися до:
- `HUB_PROJECT_ID`: Поточний активний проект.
- `HUB_API_KEY`: Глобальний ключ доступу до AI Tech HUB.
- `HUB_ENV`: `production` | `development`.

## 5. Процедура підключення нового додатка
1. Додати запис у `App Registry`.
2. Створити спеціалізовану директиву в `directives/specialized/`.
3. Налаштувати мапінг таблиць у Supabase/Firebase.

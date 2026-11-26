-- Схема бази даних для Magic Lash HUB (Supabase)

-- 1. Таблиця студентів
CREATE TABLE IF NOT EXISTS students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone TEXT,
    total_paid DECIMAL DEFAULT 0,
    enrolled_courses JSONB DEFAULT '[]',
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Таблиця уроків
CREATE TABLE IF NOT EXISTS lessons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    content TEXT, -- Markdown
    media_url TEXT,
    quiz_id UUID,
    is_completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Таблиця квізів (тестів)
CREATE TABLE IF NOT EXISTS quizzes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lesson_id UUID REFERENCES lessons(id) ON DELETE CASCADE,
    questions JSONB NOT NULL, -- Масив об'єктів з питаннями та варіантами
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Таблиця аудитів робіт (AI Lab History)
CREATE TABLE IF NOT EXISTS work_audits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID REFERENCES students(id),
    image_url TEXT,
    score INTEGER,
    strengths TEXT[],
    errors JSONB,
    summary TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. База знань (RAG)
CREATE TABLE IF NOT EXISTS knowledge_base (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    category TEXT,
    embedding VECTOR(1536), -- Для векторного пошуку
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);


import React, { useState } from 'react';
import { Plus, Trash2, Sparkles, Loader2, CheckCircle2, Circle } from 'lucide-react';
import { QuizQuestion, Step } from '../../types';
import { generateQuiz } from '../../services/gemini';

interface Props {
    activeStep: Step;
    updateCurrentEntity: (field: string, value: any) => void;
    courseTitle: string;
    lessonTitle: string;
}

const QuizEditor: React.FC<Props> = ({ activeStep, updateCurrentEntity, courseTitle, lessonTitle }) => {
    const [isGenerating, setIsGenerating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const questions: QuizQuestion[] = activeStep.quizQuestions || [];

    const handleAddQuestion = () => {
        const newQuestion: QuizQuestion = {
            id: `q-${Date.now()}`,
            question: '',
            options: ['', '', '', ''],
            correctOptionIndex: 0
        };
        updateCurrentEntity('quizQuestions', [...questions, newQuestion]);
    };

    const handleUpdateQuestion = (index: number, field: keyof QuizQuestion, value: any) => {
        const updated = [...questions];
        updated[index] = { ...updated[index], [field]: value };
        updateCurrentEntity('quizQuestions', updated);
    };

    const handleOptionChange = (qIndex: number, oIndex: number, value: string) => {
        const updated = [...questions];
        const newOptions = [...updated[qIndex].options];
        newOptions[oIndex] = value;
        updated[qIndex].options = newOptions;
        updateCurrentEntity('quizQuestions', updated);
        setError(null); // Clear error on manual action
    };

    const handleDeleteQuestion = (index: number) => {
        const updated = questions.filter((_, i) => i !== index);
        updateCurrentEntity('quizQuestions', updated);
        setError(null); // Clear error on manual action
    };

    const handleGenerateAI = async () => {
        setIsGenerating(true);
        setError(null);
        try {
            const generated = await generateQuiz({
                courseTitle,
                lessonTitle,
                stepTitle: activeStep.title,
                description: activeStep.description
            });

            if (!generated || generated.length === 0) {
                throw new Error("No questions generated. Check API Key.");
            }

            const newQuestions = generated.map((q, idx) => ({
                id: `q-ai-${Date.now()}-${idx}`,
                question: q.question,
                options: q.options,
                correctOptionIndex: q.correctOptionIndex
            }));

            updateCurrentEntity('quizQuestions', [...questions, ...newQuestions]);
        } catch (err: any) {
            console.error("AI Generation failed", err);
            setError("Помилка генерації: Перевірте API ключ або спробуйте пізніше.");
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <div className="space-y-8">
            <div className="flex items-center justify-between">
                <h3 className="text-xl font-black text-white uppercase tracking-tight">Тестування (Quiz)</h3>
                <div className="flex items-center gap-4">
                    {error && <span className="text-xs font-bold text-red-500 animate-pulse">{error}</span>}
                    <button
                        onClick={handleGenerateAI}
                        disabled={isGenerating}
                        className="px-6 py-3 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-xl text-[10px] font-black uppercase text-white tracking-widest hover:opacity-90 transition-all flex items-center gap-2 disabled:opacity-50"
                    >
                        {isGenerating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                        Згенерувати AI
                    </button>
                </div>
            </div>

            <div className="grid gap-6">
                {questions.map((q, qIndex) => (
                    <div key={q.id} className="bg-[#12141C] border border-[#1F232B] rounded-3xl p-6 space-y-4 shadow-lg group hover:border-purple-500/20 transition-all">
                        <div className="flex items-start gap-4">
                            <span className="flex-shrink-0 w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-xs font-black text-gray-500">
                                {qIndex + 1}
                            </span>
                            <div className="flex-1 space-y-4">
                                <input
                                    className="w-full bg-transparent text-lg font-bold text-white outline-none placeholder:text-gray-600 border-b border-transparent focus:border-purple-500/30 transition-all pb-2"
                                    value={q.question}
                                    onChange={e => handleUpdateQuestion(qIndex, 'question', e.target.value)}
                                    placeholder="Введіть питання..."
                                />

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {q.options.map((opt, oIndex) => (
                                        <div
                                            key={oIndex}
                                            className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${q.correctOptionIndex === oIndex
                                                ? 'bg-green-500/10 border-green-500/30'
                                                : 'bg-[#0A0C10] border-transparent hover:border-white/10'
                                                }`}
                                            onClick={() => handleUpdateQuestion(qIndex, 'correctOptionIndex', oIndex)}
                                        >
                                            <button className={`flex-shrink-0 ${q.correctOptionIndex === oIndex ? 'text-green-500' : 'text-gray-600'}`}>
                                                {q.correctOptionIndex === oIndex ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                                            </button>
                                            <input
                                                className="flex-1 bg-transparent text-sm font-medium text-gray-300 outline-none placeholder:text-gray-700"
                                                value={opt}
                                                onChange={(e) => handleOptionChange(qIndex, oIndex, e.target.value)}
                                                placeholder={`Варіант ${oIndex + 1}`}
                                                onClick={(e) => e.stopPropagation()}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <button
                                onClick={() => handleDeleteQuestion(qIndex)}
                                className="p-2 text-gray-600 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                                title="Видалити питання"
                                aria-label="Видалити питання"
                            >
                                <Trash2 size={16} />
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-[#12141C] border border-[#1F232B] rounded-3xl p-6">
                <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Прохідний бал (%)</label>
                    <input
                        type="number"
                        min="0"
                        max="100"
                        className="w-full bg-[#0A0C10] border border-[#1F232B] rounded-2xl p-4 text-sm font-bold text-white outline-none focus:border-purple-500/50 transition-all"
                        value={activeStep.quizConfig?.passingScore || 80}
                        onChange={(e) => updateCurrentEntity('quizConfig', { ...activeStep.quizConfig, passingScore: parseInt(e.target.value) })}
                        title="Прохідний бал у відсотках"
                        aria-label="Прохідний бал у відсотках"
                    />
                </div>
                <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Дії після невдачі</label>
                    <div className="flex items-center gap-4 p-4 bg-[#0A0C10] border border-[#1F232B] rounded-2xl">
                        <input
                            type="checkbox"
                            id="lockNextStep"
                            className="w-5 h-5 rounded border-gray-600 text-purple-600 focus:ring-purple-500 bg-[#12141C]"
                            checked={activeStep.quizConfig?.lockNextStep ?? true}
                            onChange={(e) => updateCurrentEntity('quizConfig', { ...activeStep.quizConfig, lockNextStep: e.target.checked })}
                        />
                        <label htmlFor="lockNextStep" className="text-xs font-bold text-gray-300 cursor-pointer">Блокувати наступний крок</label>
                    </div>
                </div>
            </div>

            <button
                onClick={handleAddQuestion}
                className="w-full py-4 bg-[#12141C] border-2 border-dashed border-[#1F232B] rounded-2xl text-xs font-black uppercase text-gray-500 hover:border-purple-500/30 hover:text-purple-400 transition-all flex items-center justify-center gap-2"
            >
                <Plus size={16} /> Додати питання
            </button>
        </div>
    );
};

export default QuizEditor;

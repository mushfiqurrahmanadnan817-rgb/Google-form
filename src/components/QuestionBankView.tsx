import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  FilePlus2,
  FolderOpen,
  Printer,
  Search,
} from 'lucide-react';
import { toBanglaDigits } from '../data/questions';
import { StoredQuiz } from '../types/quiz';

interface QuestionBankViewProps {
  activeQuiz: StoredQuiz | null;
  onCreateQuiz: () => void;
  onOpenDashboard: () => void;
}

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  activeQuiz,
  onCreateQuiz,
  onOpenDashboard,
}) => {
  const [selectedTopic, setSelectedTopic] = useState<string>('সব বিষয়');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllAnswers, setShowAllAnswers] = useState(true);
  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});

  const topics = useMemo(() => {
    if (!activeQuiz) return ['সব বিষয়'];
    const set = new Set<string>(['সব বিষয়']);
    for (const q of activeQuiz.questions) {
      if (q.topic) set.add(q.topic);
    }
    return Array.from(set);
  }, [activeQuiz]);

  const filteredQuestions = useMemo(() => {
    if (!activeQuiz) return [];
    const query = searchQuery.trim().toLowerCase();
    return activeQuiz.questions.filter((q) => {
      const topicMatch =
        selectedTopic === 'সব বিষয়' || q.topic === selectedTopic;
      if (!topicMatch) return false;
      if (!query) return true;
      const inQuestion = q.question.toLowerCase().includes(query);
      const inOptions = q.options.some((o) =>
        o.text.toLowerCase().includes(query)
      );
      const inTopic = q.topic.toLowerCase().includes(query);
      return inQuestion || inOptions || inTopic;
    });
  }, [activeQuiz, searchQuery, selectedTopic]);

  const toggleSingleReveal = (id: number) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (!activeQuiz) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 sm:p-12 text-center">
        <BookOpen className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
        <h1 className="mt-4 font-display text-2xl font-bold text-slate-900">
          প্রশ্নব্যাংক দেখার জন্য কোনো কুইজ নির্বাচিত নেই
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          পূর্বের নির্ধারিত ২০টি প্রশ্ন মুছে ফেলা হয়েছে। এখন আপনার যেকোনো পাঠ্য, প্রশ্ন
          বা PDF দিয়ে নতুন AI কুইজ তৈরি করুন অথবা ড্যাশবোর্ড থেকে একটি কুইজ নির্বাচন
          করুন।
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onCreateQuiz}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>নতুন AI কুইজ তৈরি করুন</span>
          </button>
          <button
            type="button"
            onClick={onOpenDashboard}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            <span>আমার কুইজ লাইব্রেরি</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-sky-700">
              {activeQuiz.subject}
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
              {activeQuiz.title} — প্রশ্নব্যাংক
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              মোট {toBanglaDigits(activeQuiz.questions.length)}টি প্রশ্ন · প্রতিটি
              প্রশ্নের সঠিক উত্তর ও ব্যাখ্যা
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowAllAnswers((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {showAllAnswers ? (
                <>
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                  <span>উত্তর লুকান (সেলফ-টেস্ট)</span>
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>সব উত্তর দেখান</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>প্রশ্নপত্র প্রিন্ট</span>
            </button>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="no-print mt-6 flex flex-col gap-4 border-t border-slate-100 pt-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {topics.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => setSelectedTopic(topic)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedTopic === topic
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {topic}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="প্রশ্ন বা শব্দ খুঁজুন..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Questions List */}
      <div className="space-y-4">
        {filteredQuestions.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            খোঁজার সাথে মিলে এমন কোনো প্রশ্ন পাওয়া যায়নি।
          </div>
        ) : (
          filteredQuestions.map((q) => {
            const isRevealed = showAllAnswers || Boolean(revealedIds[q.id]);

            return (
              <article
                key={q.id}
                className="rounded-xl border border-slate-200 bg-white p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-num font-semibold text-slate-900">
                      প্রশ্ন {toBanglaDigits(q.id)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{q.topic}</span>
                  </div>

                  {!showAllAnswers && (
                    <button
                      type="button"
                      onClick={() => toggleSingleReveal(q.id)}
                      className="no-print text-xs font-semibold text-sky-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      {isRevealed ? 'উত্তর লুকান' : 'সঠিক উত্তর দেখুন'}
                    </button>
                  )}
                </div>

                <h2 className="mt-2 font-display text-lg font-semibold text-slate-900">
                  {q.question}
                </h2>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {q.options.map((opt) => {
                    const isCorrect = opt.key === q.correctKey;
                    const highlight = isRevealed && isCorrect;

                    return (
                      <div
                        key={opt.key}
                        className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm ${
                          highlight
                            ? 'border-emerald-400 bg-emerald-50/60 font-semibold text-emerald-950'
                            : 'border-slate-200 bg-slate-50/40 text-slate-700'
                        }`}
                      >
                        <span>
                          <strong className="font-mono-num mr-2">{opt.key}.</strong>
                          {opt.text}
                        </span>
                        {highlight && (
                          <CheckCircle2
                            className="h-4 w-4 text-emerald-600 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {isRevealed && (
                  <p className="mt-4 border-t border-slate-100 pt-3 text-sm leading-relaxed text-slate-600">
                    <strong className="text-slate-800">ব্যাখ্যা:</strong>{' '}
                    {q.explanation}
                  </p>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};

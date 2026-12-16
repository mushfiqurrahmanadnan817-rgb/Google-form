import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  HelpCircle,
  Printer,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import {
  OptionKey,
  QUIZ_QUESTIONS,
  QuizQuestion,
  shuffleArray,
  toBanglaDigits,
} from '../data/questions';
import { ConfirmDialog } from './ConfirmDialog';

export type ExamMode = 'timed' | 'practice';

export interface ExamAttemptRecord {
  id: string;
  candidateName: string;
  mode: ExamMode;
  negativeMarking: boolean;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  score: number;
  maxScore: number;
  percentage: number;
  durationSeconds: number;
  completedAt: string;
}

interface QuizEngineProps {
  onAttemptSaved: (attempt: ExamAttemptRecord) => void;
  onOpenGoogleForms: () => void;
  recentAttemptsCount: number;
}

type Stage = 'setup' | 'active' | 'results';
type ReviewFilter = 'all' | 'wrong' | 'correct' | 'unanswered';

const EXAM_DURATION_SECONDS = 20 * 60; // 20 minutes for 20 MCQ questions

export const QuizEngine: React.FC<QuizEngineProps> = ({
  onAttemptSaved,
  onOpenGoogleForms,
  recentAttemptsCount,
}) => {
  const [stage, setStage] = useState<Stage>('setup');
  const [candidateName, setCandidateName] = useState('');
  const [mode, setMode] = useState<ExamMode>('timed');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [negativeMarking, setNegativeMarking] = useState(false);

  const [questions, setQuestions] = useState<QuizQuestion[]>(QUIZ_QUESTIONS);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, OptionKey>>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [secondsRemaining, setSecondsRemaining] = useState(EXAM_DURATION_SECONDS);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');

  const topicBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of QUIZ_QUESTIONS) {
      counts.set(q.topic, (counts.get(q.topic) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, []);

  const currentQuestion = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const flaggedCount = Object.values(flagged).filter(Boolean).length;

  const finalizeExam = useCallback(() => {
    setShowSubmitConfirm(false);
    setStage('results');

    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;

    for (const q of questions) {
      const chosen = answers[q.id];
      if (!chosen) {
        unansweredCount += 1;
      } else if (chosen === q.correctKey) {
        correctCount += 1;
      } else {
        wrongCount += 1;
      }
    }

    const rawScore = negativeMarking
      ? Math.max(0, correctCount - wrongCount * 0.25)
      : correctCount;
    const percentage = Math.round((rawScore / questions.length) * 100);

    const record: ExamAttemptRecord = {
      id: `${Date.now()}`,
      candidateName: candidateName.trim() || 'পরীক্ষার্থী',
      mode,
      negativeMarking,
      totalQuestions: questions.length,
      correctCount,
      wrongCount,
      unansweredCount,
      score: Number(rawScore.toFixed(2)),
      maxScore: questions.length,
      percentage,
      durationSeconds: elapsedSeconds,
      completedAt: new Date().toISOString(),
    };

    onAttemptSaved(record);
  }, [
    answers,
    candidateName,
    elapsedSeconds,
    mode,
    negativeMarking,
    onAttemptSaved,
    questions,
  ]);

  // Timer effect during active exam
  useEffect(() => {
    if (stage !== 'active') return;

    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      if (mode === 'timed') {
        setSecondsRemaining((prev) => {
          if (prev <= 1) {
            window.clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [stage, mode]);

  // Auto-submit when countdown hits 0 in timed mode
  useEffect(() => {
    if (stage === 'active' && mode === 'timed' && secondsRemaining === 0) {
      finalizeExam();
    }
  }, [stage, mode, secondsRemaining, finalizeExam]);

  const startExam = () => {
    const ordered = shuffleQuestions
      ? shuffleArray(QUIZ_QUESTIONS)
      : [...QUIZ_QUESTIONS];
    setQuestions(ordered);
    setCurrentIndex(0);
    setAnswers({});
    setFlagged({});
    setSecondsRemaining(EXAM_DURATION_SECONDS);
    setElapsedSeconds(0);
    setReviewFilter('all');
    setStage('active');
  };

  const selectOption = useCallback(
    (questionId: number, optionKey: OptionKey) => {
      setAnswers((prev) => {
        // In practice mode, lock the first selection so instant feedback is meaningful
        if (mode === 'practice' && prev[questionId]) {
          return prev;
        }
        return { ...prev, [questionId]: optionKey };
      });
    },
    [mode]
  );

  // Keyboard navigation during active exam
  useEffect(() => {
    if (stage !== 'active' || !currentQuestion) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const keyMap: Record<string, OptionKey> = {
        '1': 'A',
        '2': 'B',
        '3': 'C',
        '4': 'D',
        a: 'A',
        b: 'B',
        c: 'C',
        d: 'D',
      };
      const lower = e.key.toLowerCase();
      if (keyMap[lower]) {
        selectOption(currentQuestion.id, keyMap[lower]);
      } else if (e.key === 'ArrowRight') {
        setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stage, currentQuestion, questions.length, selectOption]);

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${toBanglaDigits(String(mins).padStart(2, '0'))}:${toBanglaDigits(
      String(secs).padStart(2, '0')
    )}`;
  };

  const toggleFlag = (questionId: number) => {
    setFlagged((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const handleSubmitClick = () => {
    if (answeredCount < questions.length) {
      setShowSubmitConfirm(true);
    } else {
      finalizeExam();
    }
  };

  // Compute detailed results
  const resultsSummary = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;

    const byTopic = new Map<
      string,
      { total: number; correct: number; wrong: number }
    >();

    for (const q of questions) {
      const stat = byTopic.get(q.topic) || { total: 0, correct: 0, wrong: 0 };
      stat.total += 1;

      const chosen = answers[q.id];
      if (!chosen) {
        unanswered += 1;
      } else if (chosen === q.correctKey) {
        correct += 1;
        stat.correct += 1;
      } else {
        wrong += 1;
        stat.wrong += 1;
      }
      byTopic.set(q.topic, stat);
    }

    const score = negativeMarking
      ? Math.max(0, correct - wrong * 0.25)
      : correct;
    const percentage = Math.round((score / questions.length) * 100);

    let gradeLabel = 'আরও অনুশীলন প্রয়োজন';
    if (percentage >= 90) gradeLabel = 'অসাধারণ (A+)';
    else if (percentage >= 80) gradeLabel = 'চমৎকার (A)';
    else if (percentage >= 70) gradeLabel = 'ভালো (A-)';
    else if (percentage >= 60) gradeLabel = 'সন্তোষজনক (B)';
    else if (percentage >= 40) gradeLabel = 'উত্তীর্ণ (C)';

    return {
      correct,
      wrong,
      unanswered,
      score: Number(score.toFixed(2)),
      percentage,
      gradeLabel,
      topicStats: Array.from(byTopic.entries()),
    };
  }, [answers, negativeMarking, questions]);

  const filteredReviewQuestions = useMemo(() => {
    return questions.filter((q) => {
      const chosen = answers[q.id];
      if (reviewFilter === 'correct') return chosen === q.correctKey;
      if (reviewFilter === 'wrong') return Boolean(chosen && chosen !== q.correctKey);
      if (reviewFilter === 'unanswered') return !chosen;
      return true;
    });
  }, [answers, questions, reviewFilter]);

  if (stage === 'setup') {
    return (
      <div className="space-y-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-stretch">
          {/* Primary Setup Panel (Left ~65%) */}
          <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                <span>মডেল টেস্ট</span>
                <span aria-hidden="true">·</span>
                <span>২০টি MCQ প্রশ্ন</span>
                <span aria-hidden="true">·</span>
                <span>পূর্ণমান ২০</span>
              </div>

              <h1 className="mt-3 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                কম্পিউটার ফান্ডামেন্টালস পরীক্ষা
              </h1>
              <p className="mt-2 max-w-2xl text-base leading-relaxed text-slate-600">
                কম্পিউটারের মৌলিক ধারণা, হার্ডওয়্যার, সফটওয়্যার, মেমোরি ও প্রজন্ম বিষয়ক ২০টি
                বহুনির্বাচনী প্রশ্ন পরীক্ষার উপযোগী পরিবেশে অনুশীলন করুন অথবা সরাসরি Google
                Forms কুইজ হিসেবে প্রকাশ করুন।
              </p>

              <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="candidate-name"
                    className="block text-sm font-semibold text-slate-800"
                  >
                    পরীক্ষার্থীর নাম (ঐচ্ছিক)
                  </label>
                  <input
                    id="candidate-name"
                    type="text"
                    value={candidateName}
                    onChange={(e) => setCandidateName(e.target.value)}
                    placeholder="যেমন: মুশফিকুর রহমান"
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <span className="block text-sm font-semibold text-slate-800">
                    পরীক্ষার ধরন নির্বাচন করুন
                  </span>
                  <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setMode('timed')}
                      className={`rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                        mode === 'timed'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      পরীক্ষা মোড (২০ মি.)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('practice')}
                      className={`rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                        mode === 'practice'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      অনুশীলন মোড
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3.5 transition-colors hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-slate-900">
                      প্রশ্নক্রম এলোমেলো করুন
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      প্রতিবার নতুন ক্রমে ২০টি প্রশ্ন সাজানো হবে
                    </span>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3.5 transition-colors hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={negativeMarking}
                    onChange={(e) => setNegativeMarking(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-slate-900">
                      নেগেটিভ মার্কিং (-০.২৫)
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      প্রতিটি ভুল উত্তরের জন্য ০.২৫ নম্বর কাটা যাবে
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
              <div className="text-xs text-slate-500">
                {mode === 'timed'
                  ? 'পরীক্ষা মোডে জমা দেওয়ার পর সঠিক উত্তর ও ব্যাখ্যা দেখা যাবে।'
                  : 'অনুশীলন মোডে প্রতিটি প্রশ্নের সাথে সাথেই ব্যাখ্যা দেখা যাবে।'}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenGoogleForms}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  <span>Google Forms তৈরি</span>
                </button>
                <button
                  type="button"
                  onClick={startExam}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
                >
                  <span>পরীক্ষা শুরু করুন</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

          {/* Topic Distribution & Rules Panel (Right ~35%) */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                অধ্যায়ভিত্তিক নম্বর বণ্টন
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                মোট ৬টি অধ্যায় · প্রতিটি প্রশ্নের মান ১ নম্বর
              </p>

              <ul className="mt-5 divide-y divide-slate-100">
                {topicBreakdown.map(([topic, count]) => (
                  <li
                    key={topic}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <span className="text-slate-700">{topic}</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {toBanglaDigits(count)}টি
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-5 text-xs leading-relaxed text-slate-500 space-y-2">
              <div className="flex items-center justify-between">
                <span>কীবোর্ড শর্টকাট</span>
                <span className="font-mono-num text-slate-700">1–4 / ← →</span>
              </div>
              <div className="flex items-center justify-between">
                <span>সংরক্ষিত পরীক্ষার ফলাফল</span>
                <span className="font-mono-num text-slate-700">
                  {toBanglaDigits(recentAttemptsCount)} বার
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  if (stage === 'active' && currentQuestion) {
    const chosenKey = answers[currentQuestion.id];
    const showInstantFeedback = mode === 'practice' && Boolean(chosenKey);
    const isCorrectInstant = chosenKey === currentQuestion.correctKey;
    const isTimeLow = mode === 'timed' && secondsRemaining <= 120;

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Zone: Interactive Question Stage (65-70%) */}
          <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                <span className="font-mono-num font-semibold text-slate-900">
                  প্রশ্ন {toBanglaDigits(currentIndex + 1)} / {toBanglaDigits(questions.length)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{currentQuestion.topic}</span>
                <span aria-hidden="true">·</span>
                <span>মান: ১ নম্বর</span>
              </div>

              <button
                type="button"
                onClick={() => toggleFlag(currentQuestion.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  flagged[currentQuestion.id]
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {flagged[currentQuestion.id] ? 'চিহ্নিত করা হয়েছে' : 'পরে দেখার জন্য চিহ্নিত'}
                </span>
              </button>
            </div>

            <h2 className="mt-6 font-display text-xl sm:text-2xl font-semibold leading-snug text-slate-900">
              {currentQuestion.question}
            </h2>

            <div className="mt-6 space-y-3" role="radiogroup" aria-label="উত্তরের বিকল্পসমূহ">
              {currentQuestion.options.map((opt, idx) => {
                const isSelected = chosenKey === opt.key;
                const isCorrectOpt = opt.key === currentQuestion.correctKey;

                let containerStyle =
                  'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 text-slate-800';
                let keyBadgeStyle =
                  'border-slate-200 bg-slate-50 text-slate-700';

                if (showInstantFeedback) {
                  if (isCorrectOpt) {
                    containerStyle =
                      'border-emerald-500 bg-emerald-50/60 text-emerald-950';
                    keyBadgeStyle =
                      'border-emerald-600 bg-emerald-600 text-white';
                  } else if (isSelected && !isCorrectOpt) {
                    containerStyle = 'border-red-400 bg-red-50/60 text-red-950';
                    keyBadgeStyle = 'border-red-600 bg-red-600 text-white';
                  } else {
                    containerStyle = 'border-slate-200 bg-white text-slate-500 opacity-75';
                  }
                } else if (isSelected) {
                  containerStyle =
                    'border-sky-600 bg-sky-50/60 text-slate-950 ring-1 ring-sky-600';
                  keyBadgeStyle = 'border-sky-600 bg-sky-600 text-white';
                }

                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => selectOption(currentQuestion.id, opt.key)}
                    className={`flex w-full min-h-[52px] items-center justify-between gap-4 rounded-xl border px-4 py-3 text-left transition-all duration-150 ${containerStyle}`}
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`font-mono-num flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold transition-colors ${keyBadgeStyle}`}
                      >
                        {opt.key}
                      </span>
                      <span className="text-base font-medium leading-snug">
                        {opt.text}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {showInstantFeedback && isCorrectOpt && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>সঠিক</span>
                        </span>
                      )}
                      {showInstantFeedback && isSelected && !isCorrectOpt && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>ভুল</span>
                        </span>
                      )}
                      {!showInstantFeedback && (
                        <span className="hidden sm:inline font-mono-num text-xs text-slate-400">
                          {idx + 1}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {showInstantFeedback && (
              <div
                className={`mt-6 rounded-xl border p-4 ${
                  isCorrectInstant
                    ? 'border-emerald-200 bg-emerald-50/50 text-emerald-950'
                    : 'border-amber-200 bg-amber-50/50 text-amber-950'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {isCorrectInstant ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      <span>সঠিক উত্তর!</span>
                    </>
                  ) : (
                    <>
                      <HelpCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                      <span>
                        সঠিক উত্তর: {currentQuestion.correctKey}.{' '}
                        {
                          currentQuestion.options.find(
                            (o) => o.key === currentQuestion.correctKey
                          )?.text
                        }
                      </span>
                    </>
                  )}
                </div>
                <p className="mt-1.5 text-sm leading-relaxed opacity-90">
                  {currentQuestion.explanation}
                </p>
              </div>
            )}

            {/* Navigation Footer */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>পূর্ববর্তী</span>
                </button>

                {mode === 'timed' && chosenKey && (
                  <button
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => {
                        const next = { ...prev };
                        delete next[currentQuestion.id];
                        return next;
                      })
                    }
                    className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 whitespace-nowrap shrink-0"
                  >
                    উত্তর মুছুন
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((prev) =>
                        Math.min(questions.length - 1, prev + 1)
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <span>পরবর্তী প্রশ্ন</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmitClick}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>পরীক্ষা জমা দিন</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Right Zone: Control & OMR Navigator Deck (30-35%) */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 space-y-6">
            {/* Timer & Status */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  {mode === 'timed' ? 'অবশিষ্ট সময়' : 'অতিবাহিত সময়'}
                </div>
                <div
                  className={`mt-1 flex items-center gap-2 font-mono-num text-2xl font-bold ${
                    isTimeLow ? 'text-red-600' : 'text-slate-900'
                  }`}
                >
                  <Clock className="h-5 w-5 text-slate-400" aria-hidden="true" />
                  <span>
                    {mode === 'timed'
                      ? formatTimer(secondsRemaining)
                      : formatTimer(elapsedSeconds)}
                  </span>
                </div>
              </div>

              <div className="text-right">
                <div
                  className={`text-xs font-semibold ${
                    isTimeLow ? 'text-red-600' : 'text-emerald-700'
                  }`}
                >
                  {mode === 'timed'
                    ? isTimeLow
                      ? '▲ সময় প্রায় শেষ'
                      : '● পরীক্ষা চলমান'
                    : '● অনুশীলন মোড'}
                </div>
                <div className="mt-1 text-xs text-slate-500 font-mono-num">
                  উত্তরিত {toBanglaDigits(answeredCount)}/{toBanglaDigits(questions.length)}
                </div>
              </div>
            </div>

            {/* OMR Grid */}
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                <span>প্রশ্ন নেভিগেটর (OMR)</span>
                <span className="font-mono-num">
                  চিহ্নিত: {toBanglaDigits(flaggedCount)}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = Boolean(answers[q.id]);
                  const isFlagged = Boolean(flagged[q.id]);

                  let cellClasses =
                    'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50';
                  if (isAnswered) {
                    cellClasses =
                      'border-slate-900 bg-slate-900 text-white hover:bg-slate-800';
                  }
                  if (isFlagged && !isAnswered) {
                    cellClasses =
                      'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100';
                  }
                  if (isCurrent) {
                    cellClasses += ' ring-2 ring-sky-600 ring-offset-1';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      aria-label={`প্রশ্ন ${idx + 1}${isAnswered ? ' উত্তর দেওয়া হয়েছে' : ''}${
                        isFlagged ? ' চিহ্নিত' : ''
                      }`}
                      className={`relative flex h-10 items-center justify-center rounded-lg border font-mono-num text-sm font-semibold transition-colors ${cellClasses}`}
                    >
                      <span>{toBanglaDigits(idx + 1)}</span>
                      {isFlagged && (
                        <span
                          className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-white bg-amber-500"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
                <span>■ কালো: উত্তরিত</span>
                <span>□ সাদা: বাকি</span>
                <span>▲ হলুদ: চিহ্নিত</span>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={handleSubmitClick}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>চূড়ান্ত জমা দিন</span>
              </button>
            </div>
          </aside>
        </div>

        <ConfirmDialog
          open={showSubmitConfirm}
          title="পরীক্ষা জমা দিতে চান?"
          description={`আপনি ${toBanglaDigits(questions.length)}টি প্রশ্নের মধ্যে ${toBanglaDigits(
            answeredCount
          )}টির উত্তর দিয়েছেন। ${toBanglaDigits(
            questions.length - answeredCount
          )}টি প্রশ্ন এখনো উত্তরহীন রয়েছে।`}
          confirmLabel="হ্যাঁ, জমা দিন"
          cancelLabel="পরীক্ষায় ফিরে যান"
          onConfirm={finalizeExam}
          onCancel={() => setShowSubmitConfirm(false)}
        />
      </div>
    );
  }

  // Results & Review Stage
  return (
    <div className="space-y-8">
      {/* Header & Actions */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span>ফলাফল প্রতিবেদন</span>
              <span aria-hidden="true">·</span>
              <span>{candidateName.trim() || 'পরীক্ষার্থী'}</span>
              <span aria-hidden="true">·</span>
              <span>সময়: {formatTimer(elapsedSeconds)}</span>
            </div>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              মূল্যায়ন সম্পন্ন: {resultsSummary.gradeLabel}
            </h1>
          </div>

          <div className="no-print flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>ফলাফল প্রিন্ট</span>
            </button>
            <button
              type="button"
              onClick={onOpenGoogleForms}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>Google Forms-এ নিন</span>
            </button>
            <button
              type="button"
              onClick={() => setStage('setup')}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>নতুন পরীক্ষা দিন</span>
            </button>
          </div>
        </div>

        {/* 4-column KPI strip */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-6 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
            <div className="text-xs font-medium text-slate-500">প্রাপ্ত নম্বর</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-slate-900">
              {toBanglaDigits(resultsSummary.score)} / {toBanglaDigits(questions.length)}
            </div>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
            <div className="text-xs font-medium text-emerald-700">✓ সঠিক উত্তর</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-emerald-800">
              {toBanglaDigits(resultsSummary.correct)}টি
            </div>
          </div>
          <div className="rounded-lg border border-red-200 bg-red-50/40 p-4">
            <div className="text-xs font-medium text-red-700">✕ ভুল / উত্তরহীন</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-red-800">
              {toBanglaDigits(resultsSummary.wrong)} / {toBanglaDigits(resultsSummary.unanswered)}
            </div>
          </div>
          <div className="rounded-lg border border-sky-200 bg-sky-50/40 p-4">
            <div className="text-xs font-medium text-sky-800">সঠিকতার হার</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-sky-900">
              {toBanglaDigits(resultsSummary.percentage)}%
            </div>
          </div>
        </div>
      </div>

      {/* Topic Performance */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          অধ্যায়ভিত্তিক দক্ষতা বিশ্লেষণ
        </h2>
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {resultsSummary.topicStats.map(([topic, stat]) => {
            const pct = Math.round((stat.correct / stat.total) * 100);
            return (
              <div
                key={topic}
                className="rounded-lg border border-slate-200 p-4"
              >
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-slate-800">{topic}</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {toBanglaDigits(stat.correct)}/{toBanglaDigits(stat.total)}
                  </span>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      pct >= 70
                        ? 'bg-emerald-600'
                        : pct >= 40
                        ? 'bg-sky-600'
                        : 'bg-red-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-1.5 text-xs text-slate-500 font-mono-num">
                  সঠিকতা: {toBanglaDigits(pct)}%
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Detailed Question Review */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            উত্তরপত্র ও ব্যাখ্যা পর্যালোচনা
          </h2>

          <div className="no-print flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['all', 'সব প্রশ্ন'],
                ['wrong', 'ভুল উত্তর'],
                ['correct', 'সঠিক উত্তর'],
                ['unanswered', 'উত্তরহীন'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setReviewFilter(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  reviewFilter === key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 divide-y divide-slate-100">
          {filteredReviewQuestions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              এই বিভাগে কোনো প্রশ্ন নেই।
            </p>
          ) : (
            filteredReviewQuestions.map((q) => {
              const chosen = answers[q.id];
              const isCorrect = chosen === q.correctKey;
              const chosenText = q.options.find((o) => o.key === chosen)?.text;
              const correctText = q.options.find(
                (o) => o.key === q.correctKey
              )?.text;

              return (
                <article key={q.id} className="py-6 first:pt-2 last:pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono-num font-semibold text-slate-900">
                        প্রশ্ন {toBanglaDigits(q.id)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{q.topic}</span>
                    </div>

                    {isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>সঠিক (+১)</span>
                      </span>
                    ) : chosen ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>ভুল ({negativeMarking ? '-০.২৫' : '০'})</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                        <HelpCircle className="h-4 w-4" aria-hidden="true" />
                        <span>উত্তর দেওয়া হয়নি</span>
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                    {q.question}
                  </h3>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {chosen && !isCorrect && (
                      <div className="rounded-lg border border-red-200 bg-red-50/50 px-3.5 py-2 text-sm text-red-900">
                        আপনার উত্তর: <strong>{chosen}. {chosenText}</strong>
                      </div>
                    )}
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 px-3.5 py-2 text-sm text-emerald-950">
                      সঠিক উত্তর: <strong>{q.correctKey}. {correctText}</strong>
                    </div>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    ব্যাখ্যা: {q.explanation}
                  </p>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};

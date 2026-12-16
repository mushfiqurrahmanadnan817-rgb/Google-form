import React from 'react';
import {
  Calendar,
  Edit3,
  FileSpreadsheet,
  HelpCircle,
  Play,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { toBanglaDigits } from '../data/questions';
import { StoredQuiz, SubjectTheme } from '../types/quiz';

interface ThemePalette {
  bgClass: string;
  accentBarClass: string;
  labelColorClass: string;
  defaultLabel: string;
}

const THEME_CONFIG: Record<SubjectTheme, ThemePalette> = {
  computer: {
    bgClass: 'bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900',
    accentBarClass: 'bg-sky-500',
    labelColorClass: 'text-sky-200',
    defaultLabel: 'Computer / ICT',
  },
  english: {
    bgClass: 'bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900',
    accentBarClass: 'bg-indigo-400',
    labelColorClass: 'text-indigo-200',
    defaultLabel: 'English Literature',
  },
  islamic_history: {
    bgClass: 'bg-gradient-to-br from-emerald-950 via-teal-950 to-slate-900',
    accentBarClass: 'bg-emerald-400',
    labelColorClass: 'text-emerald-200',
    defaultLabel: 'Islamic History',
  },
  general_knowledge: {
    bgClass: 'bg-gradient-to-br from-sky-950 via-cyan-950 to-slate-900',
    accentBarClass: 'bg-cyan-400',
    labelColorClass: 'text-cyan-200',
    defaultLabel: 'General Knowledge',
  },
  mathematics: {
    bgClass: 'bg-gradient-to-br from-teal-950 via-slate-900 to-emerald-950',
    accentBarClass: 'bg-teal-400',
    labelColorClass: 'text-teal-200',
    defaultLabel: 'Mathematics',
  },
  science: {
    bgClass: 'bg-gradient-to-br from-slate-900 via-cyan-950 to-blue-950',
    accentBarClass: 'bg-blue-400',
    labelColorClass: 'text-blue-200',
    defaultLabel: 'Science',
  },
  bangla: {
    bgClass: 'bg-gradient-to-br from-rose-950 via-slate-900 to-red-950',
    accentBarClass: 'bg-rose-400',
    labelColorClass: 'text-rose-200',
    defaultLabel: 'বাংলা সাহিত্য ও ব্যাকরণ',
  },
  general: {
    bgClass: 'bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950',
    accentBarClass: 'bg-sky-400',
    labelColorClass: 'text-slate-200',
    defaultLabel: 'Academic Quiz',
  },
};

export const QuizThumbnail: React.FC<{
  theme: SubjectTheme;
  subject: string;
}> = ({ theme, subject }) => {
  const palette = THEME_CONFIG[theme] || THEME_CONFIG.general;

  return (
    <div
      className={`relative h-36 w-full overflow-hidden ${palette.bgClass} p-5 flex flex-col justify-between select-none`}
    >
      {/* Google Forms-style top color bar */}
      <div className={`absolute inset-x-0 top-0 h-1.5 ${palette.accentBarClass}`} />

      {/* Domain-specific inline SVG vector artwork */}
      <svg
        viewBox="0 0 320 140"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
        aria-hidden="true"
      >
        {theme === 'computer' && (
          <g stroke="currentColor" strokeWidth="1.2" fill="none" className="text-sky-300">
            <rect x="200" y="24" width="68" height="68" rx="6" />
            <rect x="216" y="40" width="36" height="36" rx="3" />
            <path d="M176 42h24M176 58h24M176 74h24M268 42h28M268 58h28M268 74h28M218 8v16M234 8v16M250 8v16M218 92v24M234 92v24M250 92v24" />
            <circle cx="176" cy="42" r="2.5" fill="currentColor" />
            <circle cx="176" cy="74" r="2.5" fill="currentColor" />
          </g>
        )}
        {theme === 'english' && (
          <g stroke="currentColor" strokeWidth="1.2" fill="none" className="text-indigo-200">
            <path d="M195 25c22 0 40 8 40 8s18-8 40-8v76c-22 0-40 8-40 8s-18-8-40-8V25z" />
            <path d="M235 33v76M206 45h18M206 58h18M206 71h14M246 45h18M246 58h18M246 71h14" />
          </g>
        )}
        {theme === 'islamic_history' && (
          <g stroke="currentColor" strokeWidth="1.2" fill="none" className="text-emerald-200">
            <path d="M235 20c20 18 32 34 32 54v40h-64V74c0-20 12-36 32-54z" />
            <polygon points="235,44 244,62 262,64 249,77 252,95 235,86 218,95 221,77 208,64 226,62" />
            <path d="M180 114h110" />
          </g>
        )}
        {theme === 'general_knowledge' && (
          <g stroke="currentColor" strokeWidth="1.2" fill="none" className="text-cyan-200">
            <circle cx="242" cy="70" r="44" />
            <ellipse cx="242" cy="70" rx="20" ry="44" />
            <path d="M198 70h88M204 48h76M204 92h76" />
          </g>
        )}
        {theme === 'mathematics' && (
          <g stroke="currentColor" strokeWidth="1.2" fill="none" className="text-teal-200">
            <path d="M185 105h110M200 22v96" />
            <path d="M200 95c16-48 36-52 54-16s28 24 38-36" />
            <text x="255" y="42" fill="currentColor" fontSize="18" fontFamily="serif">
              ∑ π Δ
            </text>
          </g>
        )}
        {theme === 'science' && (
          <g stroke="currentColor" strokeWidth="1.2" fill="none" className="text-blue-200">
            <ellipse cx="240" cy="70" rx="46" ry="18" transform="rotate(30 240 70)" />
            <ellipse cx="240" cy="70" rx="46" ry="18" transform="rotate(-30 240 70)" />
            <ellipse cx="240" cy="70" rx="46" ry="18" transform="rotate(90 240 70)" />
            <circle cx="240" cy="70" r="5" fill="currentColor" />
          </g>
        )}
        {theme === 'bangla' && (
          <g fill="currentColor" className="text-rose-200">
            <text x="195" y="75" fontSize="42" fontWeight="700">
              অ আ
            </text>
            <text x="225" y="112" fontSize="24" fontWeight="600">
              ক খ
            </text>
          </g>
        )}
        {theme === 'general' && (
          <g stroke="currentColor" strokeWidth="1.2" fill="none" className="text-slate-300">
            <rect x="190" y="28" width="96" height="16" rx="4" />
            <rect x="190" y="54" width="76" height="16" rx="4" />
            <rect x="190" y="80" width="86" height="16" rx="4" />
          </g>
        )}
      </svg>

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold tracking-wide ${palette.labelColorClass}`}>
          {subject || palette.defaultLabel}
        </span>
      </div>

      <div className="relative z-10 text-xs text-white/75 font-mono-num">
        MCQ EXAM FORM
      </div>
    </div>
  );
};

interface QuizCardProps {
  quiz: StoredQuiz;
  onOpenQuiz: (quiz: StoredQuiz) => void;
  onExportGoogleForm?: (quiz: StoredQuiz) => void;
  onEditQuiz?: (quiz: StoredQuiz) => void;
  onDeleteQuiz?: (quiz: StoredQuiz) => void;
}

export const QuizCard: React.FC<QuizCardProps> = ({
  quiz,
  onOpenQuiz,
  onExportGoogleForm,
  onEditQuiz,
  onDeleteQuiz,
}) => {
  const createdLabel = quiz.createdAt
    ? quiz.createdAt.toLocaleDateString('bn-BD', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'আজ';

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md">
      <button
        type="button"
        onClick={() => onOpenQuiz(quiz)}
        className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
      >
        <QuizThumbnail theme={quiz.subjectTheme} subject={quiz.subject} />

        <div className="p-5 pb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{quiz.subject}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              {toBanglaDigits(quiz.questionCount)}টি প্রশ্ন
            </span>
          </div>

          <h3 className="mt-2 font-display text-lg font-bold text-slate-900 line-clamp-2 group-hover:text-sky-700 transition-colors">
            {quiz.title}
          </h3>

          <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>তৈরি: {createdLabel}</span>
            </div>

            <div className="flex items-center gap-2">
              <UserCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              {quiz.totalAttempts > 0 && quiz.lastAttemptBy ? (
                <span className="truncate">
                  সর্বশেষ: {quiz.lastAttemptBy}
                  {quiz.lastAttemptRoll ? ` (রোল ${quiz.lastAttemptRoll})` : ''}
                  {typeof quiz.lastScore === 'number'
                    ? ` · ${toBanglaDigits(quiz.lastScore)}/${toBanglaDigits(
                        quiz.questionCount
                      )}`
                    : ''}
                </span>
              ) : (
                <span>অংশগ্রহণ: {toBanglaDigits(quiz.totalAttempts)} বার</span>
              )}
            </div>
          </div>
        </div>
      </button>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-3">
        <button
          type="button"
          onClick={() => onOpenQuiz(quiz)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          <span>পরীক্ষা দিন</span>
        </button>

        <div className="flex items-center gap-1">
          {onEditQuiz && (
            <button
              type="button"
              onClick={() => onEditQuiz(quiz)}
              title="প্রশ্ন ও উত্তর যাচাই/সম্পাদনা"
              aria-label="প্রশ্ন ও উত্তর যাচাই"
              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          {onExportGoogleForm && (
            <button
              type="button"
              onClick={() => onExportGoogleForm(quiz)}
              title="Google Forms-এ নিন"
              aria-label="Google Forms-এ নিন"
              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-sky-700"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          {onDeleteQuiz && (
            <button
              type="button"
              onClick={() => onDeleteQuiz(quiz)}
              title="কুইজ মুছুন"
              aria-label="কুইজ মুছুন"
              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

export const QuestionCountBadgeInline: React.FC<{ count: number }> = ({ count }) => (
  <span className="inline-flex items-center gap-1 font-mono-num text-xs text-slate-600">
    <HelpCircle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
    <span>{toBanglaDigits(count)}টি প্রশ্ন</span>
  </span>
);

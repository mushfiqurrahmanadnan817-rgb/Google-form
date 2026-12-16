import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { toBanglaDigits } from '../data/questions';
import {
  AuthExpiredError,
  createGradedQuizForm,
  getFormDetails,
  getFormResponses,
  GoogleFormResponseItem,
  GoogleFormSummary,
  syncQuizQuestionsToExistingForm,
} from '../lib/googleFormsApi';
import { parseFormattedMcqText } from '../lib/mcqParser';
import { QuizQuestion, StoredQuiz } from '../types/quiz';
import { ConfirmDialog } from './ConfirmDialog';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleFormsStudioProps {
  quizzes: StoredQuiz[];
  quizToExport: StoredQuiz | null;
  onSelectQuizToExport: (quiz: StoredQuiz | null) => void;
  user: User | null;
  token: string | null;
  isCheckingAuth: boolean;
  needsAuth: boolean;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onAuthExpired: () => void;
  onCreateQuiz: () => void;
}

const STORAGE_KEY_PREFIX = 'cf_quiz_google_forms_v1_';

export const GoogleFormsStudio: React.FC<GoogleFormsStudioProps> = ({
  quizzes,
  quizToExport,
  onSelectQuizToExport,
  user,
  token,
  isCheckingAuth,
  needsAuth,
  isSigningIn,
  authNotice,
  onSignIn,
  onSignOut,
  onAuthExpired,
  onCreateQuiz,
}) => {
  const [sourceMode, setSourceMode] = useState<'saved' | 'paste'>('saved');
  const [selectedQuizIds, setSelectedQuizIds] = useState<string[]>(() =>
    quizToExport ? [quizToExport.id] : quizzes[0] ? [quizzes[0].id] : []
  );
  const [pastedMcqText, setPastedMcqText] = useState('');

  useEffect(() => {
    if (quizToExport) {
      setSelectedQuizIds((prev) =>
        prev.includes(quizToExport.id) ? prev : [quizToExport.id]
      );
    }
  }, [quizToExport]);

  useEffect(() => {
    setSelectedQuizIds((prev) => {
      const validIds = prev.filter((id) => quizzes.some((q) => q.id === id));
      if (validIds.length > 0) return validIds;
      if (quizToExport && quizzes.some((q) => q.id === quizToExport.id)) {
        return [quizToExport.id];
      }
      return quizzes[0] ? [quizzes[0].id] : [];
    });
  }, [quizzes, quizToExport]);

  const selectedQuizzes = useMemo(
    () => quizzes.filter((q) => selectedQuizIds.includes(q.id)),
    [quizzes, selectedQuizIds]
  );

  const parsedPasted = useMemo(
    () => parseFormattedMcqText(pastedMcqText),
    [pastedMcqText]
  );

  const activeQuestions: QuizQuestion[] = useMemo(() => {
    if (sourceMode === 'paste') {
      return parsedPasted.questions;
    }
    const merged: QuizQuestion[] = [];
    for (const qz of selectedQuizzes) {
      for (const item of qz.questions) {
        merged.push({ ...item, id: merged.length + 1 });
      }
    }
    return merged;
  }, [sourceMode, parsedPasted.questions, selectedQuizzes]);

  const activeSourceTitle = useMemo(() => {
    if (sourceMode === 'paste') {
      return parsedPasted.questions.length > 0
        ? `অনলাইন MCQ পরীক্ষা (${toBanglaDigits(parsedPasted.questions.length)}টি প্রশ্ন)`
        : 'নতুন MCQ কুইজ';
    }
    if (selectedQuizzes.length === 1) {
      return `${selectedQuizzes[0].title} (${toBanglaDigits(
        activeQuestions.length
      )}টি MCQ)`;
    }
    if (selectedQuizzes.length > 1) {
      return `সমন্বিত কুইজ পরীক্ষা (${toBanglaDigits(
        selectedQuizzes.length
      )}টি কুইজ · ${toBanglaDigits(activeQuestions.length)}টি MCQ)`;
    }
    return '';
  }, [sourceMode, parsedPasted.questions.length, selectedQuizzes, activeQuestions.length]);

  const activeSourceDescription = useMemo(() => {
    if (sourceMode === 'paste') {
      return parsedPasted.questions.length > 0
        ? `মোট প্রশ্ন: ${toBanglaDigits(parsedPasted.questions.length)}টি। প্রতিটি প্রশ্নের উত্তর সাবমিট করার পর স্কোর দেখা যাবে।`
        : '';
    }
    if (selectedQuizzes.length === 1) {
      const q = selectedQuizzes[0];
      return (
        q.description ||
        `বিষয়: ${q.subject} · মোট প্রশ্ন: ${toBanglaDigits(
          activeQuestions.length
        )}টি।`
      );
    }
    if (selectedQuizzes.length > 1) {
      return `অন্তর্ভুক্ত কুইজ: ${selectedQuizzes
        .map((q) => q.title)
        .join(', ')} · মোট প্রশ্ন: ${toBanglaDigits(activeQuestions.length)}টি।`;
    }
    return '';
  }, [sourceMode, parsedPasted.questions.length, selectedQuizzes, activeQuestions.length]);

  const [formTitle, setFormTitle] = useState(activeSourceTitle);
  const [formDescription, setFormDescription] = useState(activeSourceDescription);

  useEffect(() => {
    setFormTitle(activeSourceTitle);
    setFormDescription(activeSourceDescription);
  }, [activeSourceTitle, activeSourceDescription]);

  const [pointsPerQuestion, setPointsPerQuestion] = useState<number>(1);
  const [includeStudentFields, setIncludeStudentFields] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [includeOptionLetters, setIncludeOptionLetters] = useState(true);

  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccessMsg, setCreateSuccessMsg] = useState<string | null>(null);

  const [savedForms, setSavedForms] = useState<GoogleFormSummary[]>([]);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);

  const [lookupInput, setLookupInput] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [responses, setResponses] = useState<GoogleFormResponseItem[] | null>(null);
  const [isLoadingResponses, setIsLoadingResponses] = useState(false);
  const [responsesError, setResponsesError] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmSyncOpen, setConfirmSyncOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [confirmRemoveFormId, setConfirmRemoveFormId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setSavedForms([]);
      setSelectedFormId(null);
      setResponses(null);
      return;
    }
    try {
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${user.uid}`);
      if (raw) {
        const parsed = JSON.parse(raw) as GoogleFormSummary[];
        if (Array.isArray(parsed)) {
          setSavedForms(parsed);
          if (parsed.length > 0) {
            setSelectedFormId((prev) => prev || parsed[0].formId);
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [user]);

  const persistForms = useCallback(
    (next: GoogleFormSummary[]) => {
      setSavedForms(next);
      if (user) {
        try {
          localStorage.setItem(
            `${STORAGE_KEY_PREFIX}${user.uid}`,
            JSON.stringify(next)
          );
        } catch {
          // Ignore storage quota issues
        }
      }
    },
    [user]
  );

  const activeForm = useMemo(
    () => savedForms.find((f) => f.formId === selectedFormId) || null,
    [savedForms, selectedFormId]
  );

  const fetchResponsesForForm = useCallback(
    async (formId: string) => {
      if (!token) {
        onAuthExpired();
        return;
      }
      setIsLoadingResponses(true);
      setResponsesError(null);
      try {
        const list = await getFormResponses(token, formId);
        setResponses(list);
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          onAuthExpired();
        } else {
          setResponsesError(
            err instanceof Error
              ? err.message
              : 'রেসপন্স লোড করা যায়নি। পুনরায় চেষ্টা করুন।'
          );
        }
      } finally {
        setIsLoadingResponses(false);
      }
    },
    [onAuthExpired, token]
  );

  useEffect(() => {
    if (activeForm && token && !needsAuth) {
      fetchResponsesForForm(activeForm.formId);
    } else {
      setResponses(null);
    }
  }, [activeForm, token, needsAuth, fetchResponsesForForm]);

  const handleCreateGoogleForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      onAuthExpired();
      return;
    }
    if (activeQuestions.length === 0) {
      setCreateError(
        sourceMode === 'paste'
          ? 'ফর্ম তৈরি করতে উপরের বক্সে সঠিক ফরম্যাটে MCQ প্রশ্ন পেস্ট করুন।'
          : 'Google Form তৈরি করতে প্রথমে কমপক্ষে একটি কুইজ নির্বাচন বা তৈরি করুন।'
      );
      return;
    }

    setIsCreating(true);
    setCreateError(null);
    setCreateSuccessMsg(null);

    try {
      const created = await createGradedQuizForm(token, {
        title: formTitle.trim() || activeSourceTitle || 'MCQ Quiz',
        description: formDescription.trim(),
        pointsPerQuestion,
        includeStudentIdentityFields: includeStudentFields,
        shuffleOptions,
        includeOptionLetters,
        questions: activeQuestions,
      });

      const next = [created, ...savedForms.filter((f) => f.formId !== created.formId)];
      persistForms(next);
      setSelectedFormId(created.formId);
      setCreateSuccessMsg(
        `অটো-গ্রেডেড Google Form কুইজ (${toBanglaDigits(
          activeQuestions.length
        )}টি প্রশ্ন) সফলভাবে তৈরি হয়েছে!`
      );
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        onAuthExpired();
      } else {
        setCreateError(
          err instanceof Error
            ? err.message
            : 'Google Form তৈরি করতে সমস্যা হয়েছে।'
        );
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleLoadExistingForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      onAuthExpired();
      return;
    }
    if (!lookupInput.trim()) return;

    setIsLookingUp(true);
    setLookupError(null);

    try {
      const loaded = await getFormDetails(token, lookupInput);
      const next = [loaded, ...savedForms.filter((f) => f.formId !== loaded.formId)];
      persistForms(next);
      setSelectedFormId(loaded.formId);
      setLookupInput('');
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        onAuthExpired();
      } else {
        setLookupError(
          err instanceof Error ? err.message : 'ফর্মটি খুঁজে পাওয়া যায়নি।'
        );
      }
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleConfirmSyncExistingForm = async () => {
    if (!token || !activeForm || activeQuestions.length === 0) return;
    setConfirmSyncOpen(false);
    setIsSyncing(true);
    setCreateError(null);
    setCreateSuccessMsg(null);

    try {
      const updated = await syncQuizQuestionsToExistingForm(
        token,
        activeForm.formId,
        {
          title: formTitle.trim() || activeSourceTitle || activeForm.title,
          description: formDescription.trim(),
          pointsPerQuestion,
          includeStudentIdentityFields: includeStudentFields,
          shuffleOptions,
          includeOptionLetters,
          questions: activeQuestions,
        }
      );

      const next = savedForms.map((f) =>
        f.formId === updated.formId ? updated : f
      );
      persistForms(next);
      setCreateSuccessMsg(
        `বিদ্যমান Google Form-টি ${toBanglaDigits(
          activeQuestions.length
        )}টি প্রশ্নসহ আপডেট করা হয়েছে।`
      );
      await fetchResponsesForForm(updated.formId);
    } catch (err) {
      if (err instanceof AuthExpiredError) {
        onAuthExpired();
      } else {
        setCreateError(
          err instanceof Error ? err.message : 'ফর্ম আপডেট করতে সমস্যা হয়েছে।'
        );
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleRemoveSavedForm = () => {
    if (!confirmRemoveFormId) return;
    const next = savedForms.filter((f) => f.formId !== confirmRemoveFormId);
    persistForms(next);
    if (selectedFormId === confirmRemoveFormId) {
      setSelectedFormId(next[0]?.formId || null);
    }
    setConfirmRemoveFormId(null);
  };

  if (isCheckingAuth) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
        <Loader2
          className="mx-auto h-8 w-8 animate-spin text-sky-600"
          aria-hidden="true"
        />
        <p className="mt-3 text-sm font-medium text-slate-600">
          Google Workspace সেশন যাচাই করা হচ্ছে...
        </p>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 sm:p-10">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
          <FileSpreadsheet className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1 className="mt-5 font-display text-2xl font-bold text-slate-900">
          Google Forms সংযুক্ত করুন
        </h1>
        <p className="mt-2 text-base leading-relaxed text-slate-600">
          আপনার Google অ্যাকাউন্ট দিয়ে সাইন-ইন করলে সরাসরি{' '}
          <strong className="text-slate-900">Google Forms</strong>-এ{' '}
          {quizToExport ? (
            <>
              <strong>{quizToExport.title}</strong> (
              {toBanglaDigits(quizToExport.questions.length)}টি প্রশ্ন){' '}
            </>
          ) : (
            'আপনার কুইজগুলো '
          )}
          অটো-গ্রেডেড কুইজ হিসেবে তৈরি করতে এবং লাইভ রেসপন্স দেখতে পারবেন।
        </p>

        {authNotice && (
          <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/70 p-3.5 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{authNotice}</span>
          </div>
        )}

        <div className="mt-7 flex flex-wrap items-center gap-4">
          <GoogleSignInButton
            onClick={onSignIn}
            disabled={isSigningIn}
            label={
              isSigningIn
                ? 'সংযুক্ত হচ্ছে...'
                : user
                ? 'Google Forms অনুমতি দিন'
                : 'Sign in with Google'
            }
          />
          <span className="text-xs text-slate-500">
            শুধুমাত্র আপনার অনুমতিসাপেক্ষে Google Forms তৈরি ও রেসপন্স দেখা হবে।
          </span>
        </div>
      </div>
    );
  }

  const avgScore =
    responses && responses.length > 0
      ? (
          responses.reduce((sum, r) => sum + (r.totalScore ?? 0), 0) /
          responses.length
        ).toFixed(1)
      : '0';
  const maxResponseScore =
    responses && responses.length > 0
      ? Math.max(...responses.map((r) => r.totalScore ?? 0))
      : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700 font-display font-bold">
            {(user?.displayName || user?.email || 'G').charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {user?.displayName || 'Google Workspace Account'}
            </div>
            <div className="text-xs text-slate-500">
              {user?.email}
              {activeQuestions.length > 0
                ? ` · কনভার্টের জন্য প্রস্তুত: ${toBanglaDigits(
                    activeQuestions.length
                  )}টি প্রশ্ন`
                : ' · এখনো কোনো প্রশ্ন নির্বাচিত নয়'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>সাইন আউট</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2.5">
            <FilePlus2 className="h-5 w-5 text-sky-600" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              নতুন Google Forms কুইজ তৈরি
            </h2>
          </div>

          {/* Source Mode Switcher */}
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSourceMode('saved')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                sourceMode === 'saved'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              সংরক্ষিত কুইজ ({toBanglaDigits(quizzes.length)})
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('paste')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                sourceMode === 'paste'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              সরাসরি MCQ পেস্ট (যত খুশি)
            </button>
          </div>

          {sourceMode === 'saved' && (
            <div className="mt-4 space-y-2.5">
              {quizzes.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 text-xs leading-relaxed text-slate-600 space-y-3">
                  <p>
                    এখনো কোনো AI কুইজ সংরক্ষিত নেই। আপনি চাইলে &ldquo;সরাসরি MCQ পেস্ট&rdquo;
                    ট্যাবে যত খুশি প্রশ্ন পেস্ট করে ফর্ম বানাতে পারেন অথবা AI কুইজ তৈরি করতে পারেন।
                  </p>
                  <button
                    type="button"
                    onClick={onCreateQuiz}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>AI কুইজ তৈরি করুন</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700">
                      কুইজ বাছাই বা মার্জ করুন (১ বা একাধিক):
                    </span>
                    {quizzes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedQuizIds.length === quizzes.length) {
                            setSelectedQuizIds(quizzes[0] ? [quizzes[0].id] : []);
                          } else {
                            setSelectedQuizIds(quizzes.map((q) => q.id));
                          }
                        }}
                        className="font-semibold text-sky-700 hover:text-sky-900"
                      >
                        {selectedQuizIds.length === quizzes.length
                          ? 'একটি রাখুন'
                          : 'সবগুলো নির্বাচন'}
                      </button>
                    )}
                  </div>

                  <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                    {quizzes.map((q) => {
                      const checked = selectedQuizIds.includes(q.id);
                      return (
                        <label
                          key={q.id}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                            checked
                              ? 'border-sky-500 bg-sky-50/70 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedQuizIds((prev) => [...prev, q.id]);
                                  onSelectQuizToExport(q);
                                } else {
                                  const next = selectedQuizIds.filter((id) => id !== q.id);
                                  setSelectedQuizIds(next);
                                  if (next.length === 1) {
                                    const found = quizzes.find((item) => item.id === next[0]) || null;
                                    onSelectQuizToExport(found);
                                  }
                                }
                              }}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-600 shrink-0"
                            />
                            <span className="truncate font-medium">{q.title}</span>
                          </div>
                          <span className="font-mono-num text-[11px] font-semibold text-slate-500 shrink-0">
                            {toBanglaDigits(q.questions.length)}টি
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {sourceMode === 'paste' && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor="gf-paste-mcqs" className="font-semibold text-slate-700">
                  আপনার MCQ প্রশ্নগুলো পেস্ট করুন (যতগুলো ইচ্ছা):
                </label>
                <span className="font-mono-num font-bold text-sky-700">
                  শনাক্ত: {toBanglaDigits(parsedPasted.questions.length)}টি
                </span>
              </div>
              <textarea
                id="gf-paste-mcqs"
                rows={7}
                value={pastedMcqText}
                onChange={(e) => setPastedMcqText(e.target.value)}
                placeholder={`উদাহরণ (যত খুশি প্রশ্ন দিতে পারেন):\nপ্রশ্ন 1. কম্পিউটারের মস্তিষ্ক কোনটি?\nA. RAM\nB. CPU *\nC. ROM\nD. Hard Disk\nউত্তর: B`}
                className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
              <p className="text-[11px] text-slate-500">
                সঠিক উত্তর চিহ্নিত করতে অপশনের শেষে <code>*</code> অথবা পরের লাইনে{' '}
                <code>উত্তর: B</code> / <code>Answer: B</code> লিখুন।
                {parsedPasted.questions.length > 0 && (
                  <>
                    {' '}
                    ({toBanglaDigits(parsedPasted.explicitAnswerCount)}টির উত্তর
                    চিহ্নিত হয়েছে)
                  </>
                )}
              </p>
            </div>
          )}

          {activeQuestions.length > 0 && (
          <>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            মোট <strong className="text-slate-800">{toBanglaDigits(activeQuestions.length)}টি</strong>{' '}
            প্রশ্ন, সঠিক উত্তর ও ব্যাখ্যাসহ অটো-গ্রেডেড Google Form তৈরি হবে (২০টির কোনো সীমা নেই)।
          </p>

          <form onSubmit={handleCreateGoogleForm} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="gf-title"
                className="block text-xs font-semibold text-slate-700"
              >
                ফর্মের শিরোনাম
              </label>
              <input
                id="gf-title"
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="gf-desc"
                className="block text-xs font-semibold text-slate-700"
              >
                পরীক্ষার নির্দেশনা
              </label>
              <textarea
                id="gf-desc"
                rows={3}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700">
                প্রতি প্রশ্নের নম্বর
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2 rounded-lg bg-slate-100 p-1">
                {[1, 2, 5].map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => setPointsPerQuestion(pt)}
                    className={`rounded-md py-1.5 font-mono-num text-xs font-semibold transition-colors ${
                      pointsPerQuestion === pt
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {toBanglaDigits(pt)} নম্বর
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={includeStudentFields}
                  onChange={(e) => setIncludeStudentFields(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                />
                <span>শিক্ষার্থীর নাম ও রোল ফিল্ড যুক্ত করুন</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                />
                <span>অপশনগুলো এলোমেলো করুন (Shuffle)</span>
              </label>

              {!shuffleOptions && (
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeOptionLetters}
                    onChange={(e) => setIncludeOptionLetters(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                  />
                  <span>অপশনে A, B, C, D চিহ্ন রাখুন</span>
                </label>
              )}
            </div>

            {createError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{createError}</span>
              </div>
            )}

            {createSuccessMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{createSuccessMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isCreating || isSyncing}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isCreating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Google Form তৈরি হচ্ছে...</span>
                </>
              ) : (
                <>
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  <span>Google Forms কুইজ তৈরি করুন</span>
                </>
              )}
            </button>
          </form>
          </>
          )}

          <div className="mt-6 border-t border-slate-100 pt-5">
            <h3 className="text-xs font-semibold text-slate-700">
              বিদ্যমান Google Form যুক্ত করুন (ID বা URL)
            </h3>
            <form onSubmit={handleLoadExistingForm} className="mt-2 flex gap-2">
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="Form ID অথবা Google Forms লিংক"
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLookingUp || !lookupInput.trim()}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isLookingUp ? 'লোড...' : 'যুক্ত করুন'}
              </button>
            </form>
            {lookupError && (
              <p className="mt-2 text-xs text-red-700">{lookupError}</p>
            )}
          </div>
        </section>

        <section className="lg:col-span-7 space-y-6">
          {savedForms.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <FileSpreadsheet
                className="mx-auto h-10 w-10 text-slate-300"
                aria-hidden="true"
              />
              <h2 className="mt-3 font-display text-lg font-semibold text-slate-900">
                এখনো কোনো Google Form সংযুক্ত নেই
              </h2>
              <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-500">
                বাম পাশের ফর্ম থেকে এক ক্লিকে নির্বাচিত কুইজের অটো-গ্রেডেড Google
                Forms কুইজ তৈরি করুন অথবা বিদ্যমান Form ID যুক্ত করুন।
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs font-semibold text-slate-500">
                  সংযুক্ত Google Forms ({toBanglaDigits(savedForms.length)})
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {savedForms.map((f) => (
                    <button
                      key={f.formId}
                      type="button"
                      onClick={() => setSelectedFormId(f.formId)}
                      className={`max-w-[260px] truncate rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        selectedFormId === f.formId
                          ? 'border-sky-600 bg-sky-50 text-sky-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {f.title}
                    </button>
                  ))}
                </div>
              </div>

              {activeForm && (
                <>
                  <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>
                            {activeForm.isQuiz
                              ? 'অটো-গ্রেডেড কুইজ সক্রিয়'
                              : 'সাধারণ ফর্ম'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            প্রশ্ন: {toBanglaDigits(activeForm.questionCount)}টি
                          </span>
                        </div>
                        <h3 className="mt-1 font-display text-xl font-bold text-slate-900">
                          {activeForm.title}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => setConfirmRemoveFormId(activeForm.formId)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>তালিকা থেকে সরান</span>
                      </button>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="text-xs font-semibold text-slate-600">
                        শিক্ষার্থীদের পরীক্ষার লিংক (Responder Link)
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                          <Link2
                            className="h-3.5 w-3.5 shrink-0 text-slate-400"
                            aria-hidden="true"
                          />
                          <span className="truncate font-mono-num">
                            {activeForm.responderUri}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(activeForm.responderUri, activeForm.formId)
                          }
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          {copiedId === activeForm.formId ? (
                            <>
                              <Check
                                className="h-3.5 w-3.5 text-emerald-600"
                                aria-hidden="true"
                              />
                              <span>কপি হয়েছে</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>কপি লিংক</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={activeForm.responderUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <span>পরীক্ষার ফর্ম খুলুন</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>

                      <a
                        href={activeForm.editUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <span>Google Forms এডিটর</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>

                      {activeQuestions.length > 0 && (
                        <button
                          type="button"
                          disabled={isSyncing}
                          onClick={() => setConfirmSyncOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                            aria-hidden="true"
                          />
                          <span>
                            {toBanglaDigits(activeQuestions.length)}টি প্রশ্ন সিঙ্ক করুন
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <h3 className="font-display text-lg font-bold text-slate-900">
                          লাইভ রেসপন্স ও স্কোরবোর্ড
                        </h3>
                        <p className="text-xs text-slate-500">
                          Google Forms API থেকে সরাসরি প্রাপ্ত জমাকৃত উত্তর
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isLoadingResponses}
                        onClick={() => fetchResponsesForForm(activeForm.formId)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            isLoadingResponses ? 'animate-spin' : ''
                          }`}
                          aria-hidden="true"
                        />
                        <span>রিফ্রেশ করুন</span>
                      </button>
                    </div>

                    {isLoadingResponses ? (
                      <div className="mt-5 space-y-3">
                        <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                        <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                      </div>
                    ) : responsesError ? (
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/70 p-4 text-sm text-red-800">
                        <span>{responsesError}</span>
                        <button
                          type="button"
                          onClick={() => fetchResponsesForForm(activeForm.formId)}
                          className="rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-50"
                        >
                          পুনরায় চেষ্টা করুন
                        </button>
                      </div>
                    ) : !responses || responses.length === 0 ? (
                      <div className="py-10 text-center">
                        <p className="text-sm font-medium text-slate-700">
                          এখনো কোনো রেসপন্স জমা পড়েনি
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          উপরের পরীক্ষার লিংকটি শিক্ষার্থীদের দিন। উত্তর জমা দিলেই
                          এখানে স্কোরসহ তালিকা দেখা যাবে।
                        </p>
                      </div>
                    ) : (
                      <div className="mt-5 space-y-5">
                        <div className="grid grid-cols-3 gap-3">
                          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                            <div className="text-xs text-slate-500">মোট জমা</div>
                            <div className="mt-1 font-mono-num text-xl font-bold text-slate-900">
                              {toBanglaDigits(responses.length)}টি
                            </div>
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                            <div className="text-xs text-slate-500">গড় স্কোর</div>
                            <div className="mt-1 font-mono-num text-xl font-bold text-sky-700">
                              {toBanglaDigits(avgScore)}
                            </div>
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                            <div className="text-xs text-slate-500">সর্বোচ্চ স্কোর</div>
                            <div className="mt-1 font-mono-num text-xl font-bold text-emerald-700">
                              {toBanglaDigits(maxResponseScore)}
                            </div>
                          </div>
                        </div>

                        <div className="overflow-x-auto rounded-lg border border-slate-200">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                <th className="px-4 py-3 font-semibold">উত্তরদাতা / ID</th>
                                <th className="px-4 py-3 font-semibold">প্রাপ্ত স্কোর</th>
                                <th className="px-4 py-3 font-semibold">জমার সময়</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {responses.map((resp) => {
                                const textAnswersList = Object.values(
                                  resp.answers || {}
                                )
                                  .map(
                                    (a) => a.textAnswers?.answers?.[0]?.value
                                  )
                                  .filter(Boolean);

                                const displayIdentity =
                                  resp.respondentEmail ||
                                  textAnswersList[0] ||
                                  resp.responseId;

                                return (
                                  <tr key={resp.responseId} className="hover:bg-slate-50/60">
                                    <td className="px-4 py-3 font-medium text-slate-900">
                                      {displayIdentity}
                                    </td>
                                    <td className="px-4 py-3 font-mono-num font-bold text-slate-900">
                                      {resp.totalScore !== undefined
                                        ? toBanglaDigits(resp.totalScore)
                                        : '—'}
                                    </td>
                                    <td className="px-4 py-3 font-mono-num text-slate-500">
                                      {resp.lastSubmittedTime
                                        ? new Date(
                                            resp.lastSubmittedTime
                                          ).toLocaleString('bn-BD', {
                                            dateStyle: 'short',
                                            timeStyle: 'short',
                                          })
                                        : '—'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmSyncOpen && activeQuestions.length > 0}
        title="বিদ্যমান Google Form আপডেট করবেন?"
        description={`"${activeForm?.title || ''}" ফর্মটির বর্তমান সব প্রশ্ন মুছে ${toBanglaDigits(
          activeQuestions.length
        )}টি প্রশ্ন সেট করা হবে।`}
        confirmLabel="হ্যাঁ, আপডেট করুন"
        onConfirm={handleConfirmSyncExistingForm}
        onCancel={() => setConfirmSyncOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveFormId)}
        title="তালিকা থেকে ফর্মটি সরাবেন?"
        description="এটি শুধুমাত্র এই অ্যাপের তালিকা থেকে ফর্মের শর্টকাট সরাবে; আপনার Google ড্রাইভে থাকা ফর্মটি অক্ষত থাকবে।"
        confirmLabel="সরিয়ে ফেলুন"
        tone="danger"
        onConfirm={handleRemoveSavedForm}
        onCancel={() => setConfirmRemoveFormId(null)}
      />
    </div>
  );
};

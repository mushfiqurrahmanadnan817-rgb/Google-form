import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  FileSpreadsheet,
  FileText,
  FileUp,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toBanglaDigits } from '../data/questions';
import {
  findQuizByContentHash,
  formatReadableError,
  redeemPremiumAccessCode,
  saveGeneratedQuiz,
} from '../lib/firestoreService';
import { getFirebaseIdToken } from '../lib/googleAuth';
import {
  EffectivePlanInfo,
  OptionKey,
  QuizQuestion,
  StoredQuiz,
  SubjectTheme,
  UserProfile,
} from '../types/quiz';
import { QuizThumbnail } from './QuizThumbnail';

interface QuizGeneratorViewProps {
  profile: UserProfile | null;
  planInfo: EffectivePlanInfo;
  onRequireSignIn: () => void;
  onUpgradePlan: () => void;
  onAccessCodeRedeemed: () => Promise<void> | void;
  onQuizSavedAndOpen: (quiz: StoredQuiz) => void;
  onQuizSavedAndExportToForms: (quiz: StoredQuiz) => void;
  onQuizSavedToLibrary: (quiz: StoredQuiz) => void;
}

interface DraftQuizPayload {
  title: string;
  subject: string;
  subjectTheme: SubjectTheme;
  description: string;
  contentHash: string;
  sourceType: 'text' | 'pdf';
  questions: QuizQuestion[];
}

export const QuizGeneratorView: React.FC<QuizGeneratorViewProps> = ({
  profile,
  planInfo,
  onRequireSignIn,
  onUpgradePlan,
  onAccessCodeRedeemed,
  onQuizSavedAndOpen,
  onQuizSavedAndExportToForms,
  onQuizSavedToLibrary,
}) => {
  const maxAllowed = planInfo.maxQuestions;

  const [sourceText, setSourceText] = useState('');
  const [pdfName, setPdfName] = useState('');
  const [pdfBase64, setPdfBase64] = useState('');
  const [titleHint, setTitleHint] = useState('');
  const [subjectHint, setSubjectHint] = useState('');
  const [requestedCount, setRequestedCount] = useState<number>(maxAllowed);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRetryableError, setIsRetryableError] = useState(false);
  const [duplicateQuiz, setDuplicateQuiz] = useState<StoredQuiz | null>(null);
  const [draftQuiz, setDraftQuiz] = useState<DraftQuizPayload | null>(null);
  const [verificationSummary, setVerificationSummary] = useState<string | null>(null);

  const [quickCode, setQuickCode] = useState('');
  const [isRedeemingCode, setIsRedeemingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeSuccess, setCodeSuccess] = useState<string | null>(null);

  useEffect(() => {
    setRequestedCount((prev) => {
      if (maxAllowed > 20 && prev <= 20) return maxAllowed;
      if (prev > maxAllowed) return maxAllowed;
      return prev;
    });
  }, [maxAllowed]);

  useEffect(() => {
    if (!isGenerating && !isVerifying) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isGenerating, isVerifying]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setErrorMsg(null);
    if (!file) {
      setPdfName('');
      setPdfBase64('');
      return;
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('শুধুমাত্র PDF (.pdf) ফাইল আপলোড করা যাবে।');
      return;
    }
    if (file.size > 7 * 1024 * 1024) {
      setErrorMsg('PDF ফাইল ৭ মেগাবাইটের কম হতে হবে।');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setPdfName(file.name);
      setPdfBase64(base64);
    };
    reader.onerror = () => {
      setErrorMsg('PDF ফাইলটি পড়া যায়নি।');
    };
    reader.readAsDataURL(file);
  };

  const runGenerateQuiz = async () => {
    setErrorMsg(null);
    setIsRetryableError(false);
    setDuplicateQuiz(null);
    setVerificationSummary(null);

    if (!profile) {
      onRequireSignIn();
      return;
    }

    if (!sourceText.trim() && !pdfBase64) {
      setErrorMsg('প্রশ্নের তালিকা, পাঠ্য টেক্সট অথবা একটি PDF ফাইল দিন।');
      return;
    }

    if (requestedCount > maxAllowed) {
      setErrorMsg(
        `আপনার বর্তমান Free Plan-এ সর্বোচ্চ ২০টি প্রশ্ন তৈরি করা যায়। ১০০টি প্রশ্ন তৈরি করতে ৫০ টাকার ৭ দিনের প্রিমিয়াম সাবস্ক্রিপশন নিন।`
      );
      return;
    }

    setIsGenerating(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 55_000);
    try {
      const idToken = await getFirebaseIdToken();
      if (!idToken) {
        onRequireSignIn();
        return;
      }

      const res = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          sourceText: sourceText.trim(),
          pdfBase64,
          pdfName,
          requestedCount,
          titleHint: titleHint.trim(),
          subjectHint: subjectHint.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const retryable =
          Boolean(data.retryable) ||
          [429, 500, 502, 503, 504].includes(res.status);
        setIsRetryableError(retryable);
        throw new Error(
          data.error ||
            (res.status === 503
              ? 'AI সার্ভারে সাময়িকভাবে অতিরিক্ত চাপ রয়েছে (503)। কয়েক সেকেন্ড পর আবার চেষ্টা করুন।'
              : 'AI কুইজ তৈরি করতে ব্যর্থ হয়েছে।')
        );
      }

      // Prevent duplicate quiz saving if identical content hash already exists
      const existing = await findQuizByContentHash(profile.uid, data.contentHash);
      if (existing) {
        setDuplicateQuiz(existing);
        setDraftQuiz(null);
        return;
      }

      setDraftQuiz({
        title: data.title,
        subject: data.subject,
        subjectTheme: data.subjectTheme,
        description: data.description,
        contentHash: data.contentHash,
        sourceType: pdfBase64 ? 'pdf' : 'text',
        questions: data.questions,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setIsRetryableError(true);
        setErrorMsg(
          'AI সার্ভার থেকে উত্তর আসতে নির্ধারিত সময়ের বেশি লাগছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
        );
      } else {
        if (err instanceof TypeError) {
          setIsRetryableError(true);
        }
        setErrorMsg(
          err instanceof Error ? err.message : 'AI কুইজ তৈরিতে সমস্যা হয়েছে।'
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsGenerating(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    await runGenerateQuiz();
  };

  const handleVerifyAnswersWithAI = async () => {
    if (!draftQuiz) return;
    setIsVerifying(true);
    setErrorMsg(null);
    setIsRetryableError(false);
    setVerificationSummary(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 42_000);
    try {
      const idToken = await getFirebaseIdToken();
      if (!idToken) {
        onRequireSignIn();
        return;
      }

      const res = await fetch('/api/verify-quiz-answers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        signal: controller.signal,
        body: JSON.stringify({ questions: draftQuiz.questions }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const retryable =
          Boolean(data.retryable) ||
          [429, 500, 502, 503, 504].includes(res.status);
        setIsRetryableError(retryable);
        throw new Error(
          data.error ||
            (res.status === 503
              ? 'AI সার্ভারে সাময়িকভাবে অতিরিক্ত চাপ রয়েছে (503)। কয়েক সেকেন্ড পর আবার চেষ্টা করুন।'
              : 'উত্তর যাচাই করা যায়নি।')
        );
      }

      const map = new Map<
        number,
        { isAccurate: boolean; verifiedKey: OptionKey; explanation: string }
      >();
      for (const item of data.results || []) {
        map.set(item.id, item);
      }

      let correctedCount = 0;
      const updatedQuestions = draftQuiz.questions.map((q) => {
        const v = map.get(q.id);
        if (!v) return q;
        if (!v.isAccurate && v.verifiedKey !== q.correctKey) {
          correctedCount += 1;
        }
        return {
          ...q,
          correctKey: v.verifiedKey,
          explanation: v.explanation || q.explanation,
        };
      });

      setDraftQuiz({ ...draftQuiz, questions: updatedQuestions });
      setVerificationSummary(
        correctedCount > 0
          ? `যাচাই সম্পন্ন: ${toBanglaDigits(correctedCount)}টি প্রশ্নের উত্তর ও ব্যাখ্যা সংশোধন করা হয়েছে।`
          : `যাচাই সম্পন্ন: সবগুলো (${toBanglaDigits(
              updatedQuestions.length
            )}টি) প্রশ্নের উত্তর সঠিক রয়েছে।`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setIsRetryableError(true);
        setErrorMsg(
          'উত্তর যাচাই করতে নির্ধারিত সময়ের বেশি লাগছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
        );
      } else {
        if (err instanceof TypeError) {
          setIsRetryableError(true);
        }
        setErrorMsg(
          err instanceof Error ? err.message : 'উত্তর যাচাই ব্যর্থ হয়েছে।'
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsVerifying(false);
    }
  };

  const handleUpdateDraftQuestion = (
    idx: number,
    patch: Partial<QuizQuestion>
  ) => {
    if (!draftQuiz) return;
    const next = draftQuiz.questions.map((q, i) =>
      i === idx ? { ...q, ...patch } : q
    );
    setDraftQuiz({ ...draftQuiz, questions: next });
  };

  const handleSaveQuiz = async (action: 'exam' | 'forms' | 'library') => {
    if (!profile || !draftQuiz) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const saved = await saveGeneratedQuiz(profile.uid, profile.email, {
        title: draftQuiz.title,
        subject: draftQuiz.subject,
        subjectTheme: draftQuiz.subjectTheme,
        description: draftQuiz.description,
        sourceType: draftQuiz.sourceType,
        contentHash: draftQuiz.contentHash,
        questions: draftQuiz.questions,
      });

      setDraftQuiz(null);
      setSourceText('');
      setPdfBase64('');
      setPdfName('');
      onQuizSavedToLibrary(saved);
      if (action === 'exam') {
        onQuizSavedAndOpen(saved);
      } else if (action === 'forms') {
        onQuizSavedAndExportToForms(saved);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'কুইজ ডাটাবেসে সংরক্ষণ করা যায়নি।'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRedeemQuickCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onRequireSignIn();
      return;
    }
    setCodeError(null);
    setCodeSuccess(null);
    const trimmed = quickCode.trim();
    if (!trimmed) {
      setCodeError('অনুগ্রহ করে অ্যাক্সেস কোডটি লিখুন।');
      return;
    }

    setIsRedeemingCode(true);
    try {
      await redeemPremiumAccessCode(profile.uid, trimmed);
      setQuickCode('');
      setCodeSuccess(
        'অ্যাক্সেস কোড যাচাই হয়েছে! এখন আপনি প্রতিবার সর্বোচ্চ ১০০টি MCQ প্রশ্ন তৈরি করতে পারবেন।'
      );
      await onAccessCodeRedeemed();
    } catch (err) {
      setCodeError(
        formatReadableError(err, 'অ্যাক্সেস কোডটি সঠিক নয়। অনুগ্রহ করে আবার চেষ্টা করুন।')
      );
    } finally {
      setIsRedeemingCode(false);
    }
  };

  const countOptions = [10, 20, 40, 60, 80, 100];

  return (
    <div className="space-y-8">
      {/* Plan Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <span>AI ডাইনামিক কুইজ জেনারেটর</span>
            <span aria-hidden="true">·</span>
            <span>
              {planInfo.isPremium
                ? `Premium Active (${toBanglaDigits(planInfo.daysRemaining)} দিন বাকি)`
                : 'Free Plan (সর্বোচ্চ ২০ প্রশ্ন)'}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            যেকোনো প্রশ্ন, টেক্সট বা PDF থেকে MCQ কুইজ তৈরি করুন
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            প্রদত্ত বিষয়বস্তুর বাইরে কোনো অপ্রাসঙ্গিক প্রশ্ন তৈরি হবে না এবং প্রতিটি
            প্রশ্নে ৪টি অপশন ও সঠিক উত্তর যাচাই করা থাকবে।
          </p>
        </div>

        {!planInfo.isPremium && (
          <button
            type="button"
            onClick={onUpgradePlan}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E2136E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#c51060] whitespace-nowrap shrink-0"
          >
            <Crown className="h-4 w-4" aria-hidden="true" />
            <span>প্রিমিয়াম আনলক (bKash / অ্যাক্সেস কোড)</span>
          </button>
        )}
      </div>

      {/* Inline Quick Access Code Unlock Bar when not Premium */}
      {!planInfo.isPremium && (
        <section className="rounded-xl border border-sky-200 bg-white p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900">
                  bKash পেমেন্ট ছাড়াই অ্যাক্সেস কোড দিয়ে আনলক করুন
                </h2>
                <p className="text-xs text-slate-600">
                  অ্যাক্সেস কোড লিখে আনলক করলে সাথে সাথে ১০০টি প্রশ্ন পর্যন্ত কুইজ
                  তৈরি করতে পারবেন।
                </p>
              </div>
            </div>

            <form
              onSubmit={handleRedeemQuickCode}
              className="flex flex-col gap-2 sm:flex-row sm:items-center lg:min-w-[380px]"
            >
              <input
                type="text"
                value={quickCode}
                onChange={(e) => setQuickCode(e.target.value)}
                placeholder="অ্যাক্সেস কোড লিখুন..."
                aria-label="অ্যাক্সেস কোড"
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 font-mono-num text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={isRedeemingCode}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isRedeemingCode ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>যাচাই...</span>
                  </>
                ) : (
                  <span>আনলক করুন</span>
                )}
              </button>
            </form>
          </div>

          {codeError && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 p-2.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{codeError}</span>
            </div>
          )}

          {codeSuccess && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{codeSuccess}</span>
            </div>
          )}
        </section>
      )}

      {codeSuccess && planInfo.isPremium && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{codeSuccess}</span>
        </div>
      )}

      {/* Input Form */}
      {!draftQuiz && (
        <form
          onSubmit={handleGenerate}
          className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6"
        >
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="gen-title"
                className="block text-sm font-semibold text-slate-800"
              >
                কুইজের শিরোনাম (ঐচ্ছিক — AI নিজেও নির্ধারণ করবে)
              </label>
              <input
                id="gen-title"
                type="text"
                value={titleHint}
                onChange={(e) => setTitleHint(e.target.value)}
                placeholder="যেমন: ইংরেজি গ্রামার মডেল টেস্ট"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="gen-subject"
                className="block text-sm font-semibold text-slate-800"
              >
                বিষয় (Subject — ডাইনামিক থাম্বনেইলের জন্য)
              </label>
              <input
                id="gen-subject"
                type="text"
                value={subjectHint}
                onChange={(e) => setSubjectHint(e.target.value)}
                placeholder="যেমন: Computer, English, Islamic History, Science, Math"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Question Limit Selector */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-800">
                সর্বোচ্চ MCQ প্রশ্ন সংখ্যা
              </span>
              <span className="font-mono-num text-xs text-slate-500">
                আপনার লিমিট: {toBanglaDigits(maxAllowed)}টি প্রশ্ন
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {countOptions.map((count) => {
                const locked = count > maxAllowed;
                const active = requestedCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      if (locked) {
                        onUpgradePlan();
                      } else {
                        setRequestedCount(count);
                      }
                    }}
                    className={`rounded-lg border px-3 py-2 font-mono-num text-xs font-semibold transition-colors ${
                      locked
                        ? 'border-slate-200 bg-slate-50 text-slate-400 hover:border-amber-300 hover:text-amber-700'
                        : active
                        ? 'border-sky-600 bg-sky-50 text-sky-900 ring-1 ring-sky-600'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {toBanglaDigits(count)}টি {locked ? '🔒' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text / Question List Input */}
          <div>
            <label
              htmlFor="gen-text"
              className="block text-sm font-semibold text-slate-800"
            >
              প্রশ্নের তালিকা অথবা পাঠ্য টেক্সট দিন
            </label>
            <textarea
              id="gen-text"
              rows={8}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="এখানে আপনার MCQ প্রশ্নসমূহ, নোট, বইয়ের অনুচ্ছেদ বা লেকচার টেক্সট পেস্ট করুন..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/50 p-4 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* PDF Upload */}
          <div>
            <span className="block text-sm font-semibold text-slate-800">
              অথবা PDF ফাইল আপলোড করুন
            </span>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50">
                <FileUp className="h-4 w-4 text-sky-600" aria-hidden="true" />
                <span>{pdfName ? 'অন্য PDF নির্বাচন করুন' : 'PDF ফাইল বাছাই করুন'}</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {pdfName && (
                <div className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>{pdfName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPdfName('');
                      setPdfBase64('');
                    }}
                    className="text-sky-700 hover:text-red-700"
                    aria-label="Remove PDF"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/70 p-3.5 text-sm text-red-800">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
              {isRetryableError && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => void runGenerateQuiz()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>আবার চেষ্টা করুন</span>
                </button>
              )}
            </div>
          )}

          {duplicateQuiz && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-sm text-amber-950">
              <div>
                <strong>ডুপ্লিকেট কুইজ প্রতিরোধ করা হয়েছে:</strong> এই একই কনটেন্ট
                দিয়ে আপনার অ্যাকাউন্টে &ldquo;{duplicateQuiz.title}&rdquo; ইতিমধ্যে
                সংরক্ষিত রয়েছে।
              </div>
              <button
                type="button"
                onClick={() => onQuizSavedAndOpen(duplicateQuiz)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                বিদ্যমান কুইজ খুলুন
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
            <span className="text-xs text-slate-500">
              {profile
                ? `লগইনকৃত অ্যাকাউন্ট: ${profile.email}`
                : 'কুইজ তৈরি ও ক্লাউডে সংরক্ষণ করতে Google অ্যাকাউন্টে লগইন প্রয়োজন'}
            </span>

            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>
                    AI বিশ্লেষণ করে কুইজ তৈরি করছে...
                    {elapsedSeconds > 0 ? ` (${toBanglaDigits(elapsedSeconds)} সে.)` : ''}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>স্বয়ংক্রিয় MCQ কুইজ তৈরি করুন</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Draft Review & Answer Verification Stage */}
      {draftQuiz && (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <QuizThumbnail
              theme={draftQuiz.subjectTheme}
              subject={draftQuiz.subject}
            />
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex-1 min-w-[240px]">
                  <label className="text-xs font-semibold text-slate-500">
                    কুইজের শিরোনাম
                  </label>
                  <input
                    type="text"
                    value={draftQuiz.title}
                    onChange={(e) =>
                      setDraftQuiz({ ...draftQuiz, title: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-display text-lg font-bold text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-5">
                  <button
                    type="button"
                    disabled={isVerifying}
                    onClick={handleVerifyAnswersWithAI}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {isVerifying ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    )}
                    <span>AI দিয়ে উত্তর যাচাই করুন</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDraftQuiz(null)}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    বাতিল
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveQuiz('forms')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
                    <span>Google Form বানান</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveQuiz('exam')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {isSaving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>সংরক্ষণ ও পরীক্ষা শুরু করুন</span>
                  </button>
                </div>
              </div>

              {verificationSummary && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs font-medium text-emerald-900">
                  {verificationSummary}
                </div>
              )}

              {errorMsg && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-800">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{errorMsg}</span>
                  </div>
                  {isRetryableError && (
                    <button
                      type="button"
                      disabled={isVerifying}
                      onClick={() => void handleVerifyAnswersWithAI()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>আবার চেষ্টা করুন</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            {draftQuiz.questions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono-num font-bold text-slate-900">
                    প্রশ্ন {toBanglaDigits(idx + 1)} / {toBanglaDigits(draftQuiz.questions.length)}
                  </span>
                  <div className="flex items-center gap-2">
                    <span>সঠিক উত্তর:</span>
                    <select
                      value={q.correctKey}
                      onChange={(e) =>
                        handleUpdateDraftQuestion(idx, {
                          correctKey: e.target.value as OptionKey,
                        })
                      }
                      className="rounded border border-slate-200 bg-white px-2 py-1 font-mono-num text-xs font-bold text-emerald-700"
                    >
                      {(['A', 'B', 'C', 'D'] as const).map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <input
                  type="text"
                  value={q.question}
                  onChange={(e) =>
                    handleUpdateDraftQuestion(idx, { question: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt) => (
                    <div
                      key={opt.key}
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        opt.key === q.correctKey
                          ? 'border-emerald-400 bg-emerald-50/60 font-semibold text-emerald-950'
                          : 'border-slate-200 bg-slate-50/50 text-slate-700'
                      }`}
                    >
                      <strong className="font-mono-num mr-1.5">{opt.key}.</strong>
                      {opt.text}
                    </div>
                  ))}
                </div>

                <p className="text-xs text-slate-600">
                  <strong>ব্যাখ্যা:</strong> {q.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

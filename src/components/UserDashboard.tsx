import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  CreditCard,
  FilePlus2,
  FolderOpen,
  History,
  LogOut,
  Shield,
  ShieldAlert,
  User as UserIcon,
} from 'lucide-react';
import { toBanglaDigits } from '../data/questions';
import { deleteUserAttempt, deleteUserQuiz, updateQuizQuestions } from '../lib/firestoreService';
import {
  EffectivePlanInfo,
  OptionKey,
  PaymentRequestRecord,
  QuizAttemptRecord,
  QuizQuestion,
  StoredQuiz,
  UserProfile,
} from '../types/quiz';
import { BkashPaymentView } from './BkashPaymentView';
import { ConfirmDialog } from './ConfirmDialog';
import { GoogleSignInButton } from './GoogleSignInButton';
import { QuizCard } from './QuizThumbnail';

export type DashboardSection =
  | 'my_quizzes'
  | 'results'
  | 'subscription'
  | 'account';

interface UserDashboardProps {
  profile: UserProfile | null;
  planInfo: EffectivePlanInfo;
  justExpiredNotice: boolean;
  quizzes: StoredQuiz[];
  attempts: QuizAttemptRecord[];
  paymentRequests: PaymentRequestRecord[];
  isLoadingData: boolean;
  isSigningIn: boolean;
  activeSection?: DashboardSection;
  onSectionChange?: (section: DashboardSection) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenCreateQuiz: () => void;
  onOpenQuiz: (quiz: StoredQuiz) => void;
  onExportQuizToGoogleForms: (quiz: StoredQuiz) => void;
  onQuizDeleted: (quizId: string) => void;
  onQuizUpdated: (quiz: StoredQuiz) => void;
  onAttemptDeleted: (attemptId: string) => void;
  onPaymentSubmitted: (req: PaymentRequestRecord) => void;
  onAccessCodeRedeemed: () => Promise<void> | void;
  onOpenAdminPanel?: () => void;
}

export const UserDashboard: React.FC<UserDashboardProps> = ({
  profile,
  planInfo,
  justExpiredNotice,
  quizzes,
  attempts,
  paymentRequests,
  isLoadingData,
  isSigningIn,
  activeSection,
  onSectionChange,
  onSignIn,
  onSignOut,
  onOpenCreateQuiz,
  onOpenQuiz,
  onExportQuizToGoogleForms,
  onQuizDeleted,
  onQuizUpdated,
  onAttemptDeleted,
  onPaymentSubmitted,
  onAccessCodeRedeemed,
  onOpenAdminPanel,
}) => {
  const [internalSection, setInternalSection] = useState<DashboardSection>('my_quizzes');
  const section = activeSection ?? internalSection;
  const setSection = (next: DashboardSection) => {
    setInternalSection(next);
    onSectionChange?.(next);
  };
  const [subjectFilter, setSubjectFilter] = useState<string>('সব বিষয়');
  const [quizToDelete, setQuizToDelete] = useState<StoredQuiz | null>(null);
  const [attemptToDelete, setAttemptToDelete] = useState<QuizAttemptRecord | null>(null);
  const [editingQuiz, setEditingQuiz] = useState<StoredQuiz | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const allQuizzes = quizzes;

  const subjects = useMemo(() => {
    const set = new Set<string>(['সব বিষয়']);
    for (const q of allQuizzes) {
      if (q.subject) set.add(q.subject);
    }
    return Array.from(set);
  }, [allQuizzes]);

  const filteredQuizzes = useMemo(() => {
    if (subjectFilter === 'সব বিষয়') return allQuizzes;
    return allQuizzes.filter((q) => q.subject === subjectFilter);
  }, [allQuizzes, subjectFilter]);

  const pendingPayment = paymentRequests.find((r) => r.status === 'pending');

  if (!profile) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 sm:p-10">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
          <UserIcon className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold text-slate-900">
          আপনার স্থায়ী অ্যাকাউন্টে লগইন করুন
        </h1>
        <p className="mt-2 text-base leading-relaxed text-slate-600">
          একবার লগইন করলে আপনার তৈরি করা সব কুইজ, পরীক্ষার ফলাফল, শিক্ষার্থীর
          নাম ও রোল এবং সাবস্ক্রিপশন তথ্য স্থায়ীভাবে ক্লাউড ডাটাবেসে সংরক্ষিত থাকবে।
          লগআউট করলেও কোনো তথ্য মুছে যাবে না।
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-4">
          <GoogleSignInButton
            onClick={onSignIn}
            disabled={isSigningIn}
            label={isSigningIn ? 'Signing in...' : 'Sign in with Google'}
          />
        </div>
      </div>
    );
  }

  const handleConfirmDeleteQuiz = async () => {
    if (!quizToDelete) {
      setQuizToDelete(null);
      return;
    }
    const targetId = quizToDelete.id;
    setQuizToDelete(null);
    await deleteUserQuiz(targetId);
    onQuizDeleted(targetId);
  };

  const handleConfirmDeleteAttempt = async () => {
    if (!attemptToDelete) return;
    const targetId = attemptToDelete.id;
    setAttemptToDelete(null);
    await deleteUserAttempt(targetId);
    onAttemptDeleted(targetId);
  };

  const handleSaveQuizEdits = async () => {
    if (!editingQuiz) return;
    setIsSavingEdit(true);
    try {
      await updateQuizQuestions(editingQuiz.id, {
        title: editingQuiz.title,
        subject: editingQuiz.subject,
        subjectTheme: editingQuiz.subjectTheme,
        description: editingQuiz.description || '',
        questions: editingQuiz.questions,
      });
      onQuizUpdated(editingQuiz);
      setEditingQuiz(null);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const updateEditingQuestion = (idx: number, patch: Partial<QuizQuestion>) => {
    if (!editingQuiz) return;
    const next = editingQuiz.questions.map((q, i) =>
      i === idx ? { ...q, ...patch } : q
    );
    setEditingQuiz({ ...editingQuiz, questions: next });
  };

  return (
    <div className="space-y-6">
      {/* Subscription Lifecycle Notifications */}
      {justExpiredNotice && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-900">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
            <div>
              <strong>সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে:</strong> আপনার ৭ দিনের
              প্রিমিয়াম প্ল্যানের মেয়াদ শেষ হওয়ায় অ্যাকাউন্টটি স্বয়ংক্রিয়ভাবে Free
              Plan-এ ফিরে এসেছে (সর্বোচ্চ ২০ প্রশ্ন/কুইজ)।
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSection('subscription')}
            className="rounded-lg bg-[#E2136E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c51060] whitespace-nowrap shrink-0"
          >
            পুনরায় সাবস্ক্রাইব করুন (৫০ টাকা)
          </button>
        </div>
      )}

      {!justExpiredNotice && planInfo.isExpired && !planInfo.isPremium && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              আপনার পূর্ববর্তী প্রিমিয়াম সাবস্ক্রিপশনের মেয়াদ শেষ হয়েছে। ১০০
              প্রশ্নের কুইজ তৈরি করতে পুনরায় ৭ দিনের সাবস্ক্রিপশন সক্রিয় করুন।
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSection('subscription')}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            রিনিউ করুন
          </button>
        </div>
      )}

      {planInfo.isExpiringSoon && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <strong>মেয়াদ শেষ হওয়ার সতর্কতা:</strong> আপনার প্রিমিয়াম
              সাবস্ক্রিপশন আর মাত্র{' '}
              <span className="font-mono-num font-bold">
                {toBanglaDigits(planInfo.hoursRemaining)} ঘণ্টা
              </span>{' '}
              বাকি আছে। মেয়াদ শেষে স্বয়ংক্রিয়ভাবে Free Plan চালু হবে।
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSection('subscription')}
            className="rounded-lg border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
          >
            বিস্তারিত দেখুন
          </button>
        </div>
      )}

      {pendingPayment && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-sm text-sky-950">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" aria-hidden="true" />
            <div>
              আপনার bKash পেমেন্ট (TrxID:{' '}
              <strong className="font-mono-num">{pendingPayment.transactionId}</strong>)
              অ্যাডমিন যাচাইয়ের জন্য অপেক্ষমাণ রয়েছে।
            </div>
          </div>
        </div>
      )}

      {/* Dashboard Shell: Sidebar + Main Panel */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 rounded-xl border border-slate-200 bg-white p-4 space-y-5">
          <div className="border-b border-slate-100 pb-4 px-2">
            <div className="font-display text-base font-bold text-slate-900 truncate">
              {profile.displayName}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 truncate">
              {profile.email}
            </div>
            <div className="mt-2 text-xs font-semibold">
              {planInfo.isPremium ? (
                <span className="text-emerald-700">
                  ● Premium ({toBanglaDigits(planInfo.daysRemaining)} দিন বাকি)
                </span>
              ) : (
                <span className="text-slate-600">● Free Plan (২০ প্রশ্ন)</span>
              )}
            </div>
          </div>

          <nav className="space-y-1" aria-label="User dashboard navigation">
            <button
              type="button"
              onClick={() => setSection('my_quizzes')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                section === 'my_quizzes'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FolderOpen className="h-4 w-4" aria-hidden="true" />
                <span>My Quizzes</span>
              </span>
              <span className="font-mono-num text-xs opacity-80">
                {toBanglaDigits(allQuizzes.length)}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenCreateQuiz}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-sky-700 transition-colors hover:bg-sky-50"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              <span>Create New Quiz</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('results')}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                section === 'results'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <History className="h-4 w-4" aria-hidden="true" />
                <span>Quiz History & Results</span>
              </span>
              <span className="font-mono-num text-xs opacity-80">
                {toBanglaDigits(attempts.length)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSection('subscription')}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                section === 'subscription'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              <span>My Subscription</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('account')}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                section === 'account'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <UserIcon className="h-4 w-4" aria-hidden="true" />
              <span>Account Information</span>
            </button>

            {onOpenAdminPanel && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="flex w-full items-center gap-2.5 rounded-lg border border-sky-200 bg-sky-50/60 px-3 py-2.5 text-sm font-semibold text-sky-900 transition-colors hover:bg-sky-100"
              >
                <Shield className="h-4 w-4 text-sky-700" aria-hidden="true" />
                <span>অ্যাডমিন প্যানেল (যাচাই)</span>
              </button>
            )}
          </nav>

          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <section className="lg:col-span-9 space-y-6">
          {section === 'my_quizzes' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">
                    আমার কুইজ লাইব্রেরি (My Quizzes)
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    যেকোনো কুইজ কার্ডে ক্লিক করলে শিক্ষার্থীর নাম ও রোল দিয়ে পরীক্ষা শুরু
                    হবে।
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onOpenCreateQuiz}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  <span>নতুন AI কুইজ তৈরি</span>
                </button>
              </div>

              {/* Subject Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/60 p-1 w-fit">
                {subjects.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSubjectFilter(subj)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      subjectFilter === subj
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>

              {isLoadingData ? (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white"
                    />
                  ))}
                </div>
              ) : filteredQuizzes.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
                  <FolderOpen
                    className="mx-auto h-10 w-10 text-slate-300"
                    aria-hidden="true"
                  />
                  <h2 className="mt-3 font-display text-lg font-semibold text-slate-900">
                    এখনো কোনো কুইজ তৈরি করা হয়নি
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-500">
                    যেকোনো প্রশ্ন তালিকা, নোট বা PDF আপলোড করে আপনার প্রথম AI MCQ কুইজ
                    তৈরি করুন।
                  </p>
                  <button
                    type="button"
                    onClick={onOpenCreateQuiz}
                    className="mt-5 inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700"
                  >
                    <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                    <span>নতুন AI কুইজ তৈরি করুন</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {filteredQuizzes.map((quiz) => (
                    <QuizCard
                      key={quiz.id}
                      quiz={quiz}
                      onOpenQuiz={onOpenQuiz}
                      onExportGoogleForm={onExportQuizToGoogleForms}
                      onEditQuiz={(q) => setEditingQuiz(q)}
                      onDeleteQuiz={(q) => setQuizToDelete(q)}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {section === 'results' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  পরীক্ষার ইতিহাস ও ফলাফল (Cloud Firestore)
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  প্রতিটি পরীক্ষার্থীর নাম, রোল নম্বর, প্রাপ্ত নম্বর ও উত্তর স্থায়ীভাবে
                  সংরক্ষিত আছে।
                </p>
              </div>

              {attempts.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
                  <Award className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
                  <h2 className="mt-3 font-display text-lg font-semibold text-slate-900">
                    এখনো কোনো পরীক্ষার ফলাফল নেই
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    যেকোনো একটি কুইজ শুরু করে জমা দিলে এখানে সম্পূর্ণ ফলাফল দেখা যাবে।
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="px-4 py-3.5">শিক্ষার্থীর নাম ও রোল</th>
                        <th className="px-4 py-3.5">কুইজ ও বিষয়</th>
                        <th className="px-4 py-3.5">প্রাপ্ত নম্বর</th>
                        <th className="px-4 py-3.5">সঠিক / ভুল / খালি</th>
                        <th className="px-4 py-3.5">শতাংশ</th>
                        <th className="px-4 py-3.5">তারিখ</th>
                        <th className="px-4 py-3.5 text-right">মুছুন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {attempts.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-slate-900">
                              {a.studentName}
                            </div>
                            <div className="font-mono-num text-xs text-slate-500">
                              রোল: {a.rollNumber}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-medium text-slate-900">
                              {a.quizTitle}
                            </div>
                            <div className="text-xs text-slate-500">
                              {a.quizSubject}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono-num font-bold text-slate-900">
                            {toBanglaDigits(a.score)} / {toBanglaDigits(a.maxScore)}
                          </td>
                          <td className="px-4 py-3.5 font-mono-num text-xs text-slate-700">
                            {toBanglaDigits(a.correctCount)} /{' '}
                            {toBanglaDigits(a.wrongCount)} /{' '}
                            {toBanglaDigits(a.unansweredCount)}
                          </td>
                          <td className="px-4 py-3.5 font-mono-num font-bold text-sky-700">
                            {toBanglaDigits(a.percentage)}%
                          </td>
                          <td className="px-4 py-3.5 font-mono-num text-xs text-slate-500">
                            {a.completedAt
                              ? a.completedAt.toLocaleString('bn-BD', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })
                              : '—'}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => setAttemptToDelete(a)}
                              className="rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              মুছুন
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {section === 'subscription' && (
            <BkashPaymentView
              profile={profile}
              planInfo={planInfo}
              paymentRequests={paymentRequests}
              onPaymentSubmitted={onPaymentSubmitted}
              onAccessCodeRedeemed={onAccessCodeRedeemed}
              onOpenAdminPanel={onOpenAdminPanel}
            />
          )}

          {section === 'account' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  অ্যাকাউন্ট ও সাবস্ক্রিপশন তথ্য
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  আপনার স্থায়ী অ্যাকাউন্ট প্রোফাইল ও ক্লাউড স্ট্যাটাস
                </p>
              </div>

              <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 py-4">
                  <dt className="text-slate-500">নাম</dt>
                  <dd className="font-semibold text-slate-900">{profile.displayName}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-4">
                  <dt className="text-slate-500">ইমেইল</dt>
                  <dd className="font-medium text-slate-900">{profile.email}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-4">
                  <dt className="text-slate-500">স্থায়ী অ্যাকাউন্ট আইডি (UID)</dt>
                  <dd className="font-mono-num text-xs text-slate-700">{profile.uid}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-4">
                  <dt className="text-slate-500">অ্যাকাউন্ট রোল</dt>
                  <dd className="font-semibold text-slate-900">
                    {profile.role === 'admin' ? 'Administrator' : 'Standard User'}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-4">
                  <dt className="text-slate-500">বর্তমান সাবস্ক্রিপশন</dt>
                  <dd className="font-semibold">
                    {planInfo.isPremium ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Premium Plan (১০০ প্রশ্ন/কুইজ)</span>
                      </span>
                    ) : (
                      <span className="text-slate-800">Free Plan (২০ প্রশ্ন/কুইজ)</span>
                    )}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-4">
                  <dt className="text-slate-500">সাবস্ক্রিপশন শুরুর তারিখ</dt>
                  <dd className="font-mono-num text-slate-700">
                    {profile.subscriptionStartAt
                      ? profile.subscriptionStartAt.toLocaleString('bn-BD', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })
                      : '—'}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-4">
                  <dt className="text-slate-500">মেয়াদ শেষের তারিখ (Expiry)</dt>
                  <dd className="font-mono-num text-slate-700">
                    {profile.subscriptionExpiryAt
                      ? profile.subscriptionExpiryAt.toLocaleString('bn-BD', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })
                      : '—'}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-4">
                  <dt className="text-slate-500">সর্বশেষ bKash Transaction ID</dt>
                  <dd className="font-mono-num text-slate-800">
                    {profile.activeTransactionId || '—'}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </section>
      </div>

      {/* Edit / Verify Saved Quiz Modal */}
      {editingQuiz && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  কুইজের প্রশ্ন ও উত্তর যাচাই / সম্পাদনা
                </h2>
                <p className="text-xs text-slate-500">
                  প্রয়োজনে সঠিক উত্তর বা প্রশ্নের লেখা সংশোধন করে সংরক্ষণ করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingQuiz(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                বন্ধ করুন
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  কুইজ শিরোনাম
                </label>
                <input
                  type="text"
                  value={editingQuiz.title}
                  onChange={(e) =>
                    setEditingQuiz({ ...editingQuiz, title: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">বিষয়</label>
                <input
                  type="text"
                  value={editingQuiz.subject}
                  onChange={(e) =>
                    setEditingQuiz({ ...editingQuiz, subject: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-3">
              {editingQuiz.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-lg border border-slate-200 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-num font-bold text-slate-800">
                      প্রশ্ন {toBanglaDigits(idx + 1)}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">সঠিক উত্তর:</span>
                      <select
                        value={q.correctKey}
                        onChange={(e) =>
                          updateEditingQuestion(idx, {
                            correctKey: e.target.value as OptionKey,
                          })
                        }
                        className="rounded border border-slate-200 px-2 py-1 font-mono-num font-bold text-emerald-700"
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
                      updateEditingQuestion(idx, { question: e.target.value })
                    }
                    className="w-full rounded border border-slate-200 px-3 py-1.5 text-sm font-medium"
                  />
                  <div className="text-xs text-slate-600">
                    {q.options.map((o) => `${o.key}. ${o.text}`).join('  |  ')}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEditingQuiz(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={handleSaveQuizEdits}
                className="rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                {isSavingEdit ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(quizToDelete)}
        title="কুইজটি স্থায়ীভাবে মুছে ফেলবেন?"
        description={`"${quizToDelete?.title || ''}" কুইজটি আপনার ক্লাউড অ্যাকাউন্ট থেকে মুছে যাবে।`}
        confirmLabel="হ্যাঁ, মুছে ফেলুন"
        tone="danger"
        onConfirm={handleConfirmDeleteQuiz}
        onCancel={() => setQuizToDelete(null)}
      />

      <ConfirmDialog
        open={Boolean(attemptToDelete)}
        title="পরীক্ষার ফলাফলটি মুছবেন?"
        description={`${attemptToDelete?.studentName || ''} (রোল: ${
          attemptToDelete?.rollNumber || ''
        })-এর এই ফলাফল রেকর্ডটি মুছে যাবে।`}
        confirmLabel="মুছে ফেলুন"
        tone="danger"
        onConfirm={handleConfirmDeleteAttempt}
        onCancel={() => setAttemptToDelete(null)}
      />
    </div>
  );
};

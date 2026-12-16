import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { AlertCircle, Loader2, Lock } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { GoogleFormsStudio } from './components/GoogleFormsStudio';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { QuestionBankView } from './components/QuestionBankView';
import { ExamAttemptRecord, QuizEngine } from './components/QuizEngine';
import { QuizGeneratorView } from './components/QuizGeneratorView';
import { DashboardSection, UserDashboard } from './components/UserDashboard';
import {
  computeEffectivePlan,
  ensureUserAccount,
  getUserAttempts,
  getUserPaymentRequests,
  getUserQuizzes,
  saveExamAttempt,
} from './lib/firestoreService';
import {
  clearAccessToken,
  connectGoogleFormsWorkspace,
  formatGoogleAuthError,
  googleSignIn,
  initAuth,
  logout,
} from './lib/googleAuth';
import {
  PaymentRequestRecord,
  QuizAttemptRecord,
  StoredQuiz,
  UserProfile,
} from './types/quiz';

type ActiveTab =
  | 'quiz'
  | 'generator'
  | 'dashboard'
  | 'bank'
  | 'forms'
  | 'admin';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('generator');
  const [dashboardSection, setDashboardSection] =
    useState<DashboardSection>('my_quizzes');
  const [selectedQuiz, setSelectedQuiz] = useState<StoredQuiz | null>(null);
  const [quizToExport, setQuizToExport] = useState<StoredQuiz | null>(null);

  // Firebase Auth & Cloud Firestore User State
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [isConnectingWorkspace, setIsConnectingWorkspace] = useState(false);
  const [workspaceAuthNotice, setWorkspaceAuthNotice] = useState<string | null>(null);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [justExpiredNotice, setJustExpiredNotice] = useState(false);
  const [cloudQuizzes, setCloudQuizzes] = useState<StoredQuiz[]>([]);
  const [cloudAttempts, setCloudAttempts] = useState<QuizAttemptRecord[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestRecord[]>([]);
  const [isLoadingCloudData, setIsLoadingCloudData] = useState(false);

  const loadUserCloudData = useCallback(async (firebaseUser: User) => {
    setIsLoadingCloudData(true);
    setAuthNotice(null);
    try {
      const { profile, justExpired } = await ensureUserAccount(firebaseUser);
      setUserProfile(profile);
      setJustExpiredNotice(justExpired);

      const [quizzesRes, attemptsRes, paymentsRes] = await Promise.allSettled([
        getUserQuizzes(firebaseUser.uid),
        getUserAttempts(firebaseUser.uid),
        getUserPaymentRequests(firebaseUser.uid),
      ]);
      const quizzes = quizzesRes.status === 'fulfilled' ? quizzesRes.value : [];
      const attempts = attemptsRes.status === 'fulfilled' ? attemptsRes.value : [];
      const payments = paymentsRes.status === 'fulfilled' ? paymentsRes.value : [];

      setCloudQuizzes(quizzes);
      setCloudAttempts(attempts);
      setPaymentRequests(payments);
      setSelectedQuiz((prev) => {
        if (prev && quizzes.some((q) => q.id === prev.id)) {
          return quizzes.find((q) => q.id === prev.id) || null;
        }
        return quizzes[0] || null;
      });
      setQuizToExport((prev) => {
        if (prev && quizzes.some((q) => q.id === prev.id)) {
          return quizzes.find((q) => q.id === prev.id) || null;
        }
        return quizzes[0] || null;
      });
      setActiveTab((prev) => {
        if (prev === 'admin' && profile.role !== 'admin') {
          return quizzes.length > 0 ? 'quiz' : 'generator';
        }
        return prev;
      });
    } catch (err) {
      console.error('Failed to load Firestore account data:', err);
      setAuthNotice(
        'অ্যাকাউন্ট তথ্য লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      setIsLoadingCloudData(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = initAuth((signedInUser, token) => {
      setUser(signedInUser);
      setWorkspaceToken(token);
      setIsCheckingAuth(false);

      if (signedInUser) {
        void loadUserCloudData(signedInUser);
      } else {
        setUserProfile(null);
        setJustExpiredNotice(false);
        setCloudQuizzes([]);
        setCloudAttempts([]);
        setPaymentRequests([]);
        setSelectedQuiz(null);
        setQuizToExport(null);
        setWorkspaceAuthNotice(null);
      }
    });
    return unsubscribe;
  }, [loadUserCloudData]);

  const planInfo = useMemo(
    () => computeEffectivePlan(userProfile),
    [userProfile]
  );

  const handleLogin = useCallback(async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      if (result.accessToken) {
        setWorkspaceToken(result.accessToken);
      }
      await loadUserCloudData(result.user);
    } catch (err) {
      setAuthNotice(formatGoogleAuthError(err));
    } finally {
      setIsLoggingIn(false);
    }
  }, [loadUserCloudData]);

  const handleConnectWorkspace = useCallback(async () => {
    setIsConnectingWorkspace(true);
    setWorkspaceAuthNotice(null);
    try {
      const result = await connectGoogleFormsWorkspace(user?.email);
      setUser(result.user);
      setWorkspaceToken(result.accessToken);
    } catch (err) {
      const baseMsg = formatGoogleAuthError(err);
      setWorkspaceAuthNotice(
        `${baseMsg} (নোট: Google Forms সংযুক্তি টেস্টিং মোডে থাকলে শুধুমাত্র অনুমোদিত টেস্ট ইউজার ইমেইল থেকেই এটি ব্যবহার করা যাবে।)`
      );
    } finally {
      setIsConnectingWorkspace(false);
    }
  }, [user?.email]);

  const handleSignOut = useCallback(async () => {
    await logout();
    setUser(null);
    setWorkspaceToken(null);
    setUserProfile(null);
    setCloudQuizzes([]);
    setCloudAttempts([]);
    setPaymentRequests([]);
    setSelectedQuiz(null);
    setQuizToExport(null);
    setWorkspaceAuthNotice(null);
    setActiveTab('generator');
  }, []);

  const handleWorkspaceAuthExpired = useCallback(() => {
    clearAccessToken();
    setWorkspaceToken(null);
    setWorkspaceAuthNotice(
      'Google Forms সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার সংযুক্ত করুন।'
    );
  }, []);

  const handleAttemptSaved = useCallback(
    async (attempt: ExamAttemptRecord) => {
      if (!user) return;
      try {
        const saved = await saveExamAttempt(user.uid, {
          quizId: attempt.quizId,
          quizTitle: attempt.quizTitle,
          quizSubject: attempt.quizSubject,
          studentName: attempt.candidateName,
          rollNumber: attempt.rollNumber,
          mode: attempt.mode,
          negativeMarking: attempt.negativeMarking,
          answers: attempt.answers,
          totalQuestions: attempt.totalQuestions,
          correctCount: attempt.correctCount,
          wrongCount: attempt.wrongCount,
          unansweredCount: attempt.unansweredCount,
          score: attempt.score,
          maxScore: attempt.maxScore,
          percentage: attempt.percentage,
          durationSeconds: attempt.durationSeconds,
        });
        setCloudAttempts((prev) => [saved, ...prev]);

        setCloudQuizzes((prev) =>
          prev.map((q) =>
            q.id === attempt.quizId
              ? {
                  ...q,
                  totalAttempts: q.totalAttempts + 1,
                  lastAttemptBy: attempt.candidateName,
                  lastAttemptRoll: attempt.rollNumber,
                  lastScore: attempt.score,
                }
              : q
          )
        );
      } catch (err) {
        console.error('Failed to save attempt to Firestore:', err);
      }
    },
    [user]
  );

  const handleOpenQuizInEngine = useCallback((quiz: StoredQuiz) => {
    setSelectedQuiz(quiz);
    setActiveTab('quiz');
  }, []);

  const handleExportQuizToGoogleForms = useCallback((quiz: StoredQuiz) => {
    setQuizToExport(quiz);
    setActiveTab('forms');
  }, []);

  // STRICT PRE-LOGIN GATE:
  // No one—not even admin or guests—can see any app content, navigation, quizzes,
  // dashboard, question bank, or admin views before authenticating.
  if (isCheckingAuth || (user && !userProfile && isLoadingCloudData)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
          <Loader2
            className="mx-auto h-8 w-8 animate-spin text-sky-600"
            aria-hidden="true"
          />
          <h1 className="mt-4 font-display text-lg font-bold text-slate-900">
            সেশন ও অ্যাকাউন্ট যাচাই করা হচ্ছে...
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            অনুগ্রহ করে কয়েক মুহূর্ত অপেক্ষা করুন।
          </p>
        </div>
      </div>
    );
  }

  if (!user || !userProfile) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex items-center justify-center p-4">
        <main className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 sm:p-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-slate-900">
            লগইন আবশ্যক
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            এই অ্যাপ ব্যবহার করতে সাধারণ ইউজার এবং অ্যাডমিন সবারই প্রথমে
            Google অ্যাকাউন্ট দিয়ে সাইন-ইন করতে হবে। লগইন করার আগে কোনো তথ্য বা
            কুইজ দেখা যাবে না।
          </p>

          {authNotice && (
            <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-800">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{authNotice}</span>
            </div>
          )}

          <div className="mt-7 flex flex-col gap-3">
            {!user ? (
              <GoogleSignInButton
                onClick={handleLogin}
                disabled={isLoggingIn}
                label={isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
              />
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void loadUserCloudData(user)}
                  className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  পুনরায় চেষ্টা করুন
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  অন্য অ্যাকাউন্ট দিয়ে লগইন করুন
                </button>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }

  const isAdmin =
    userProfile.role === 'admin' ||
    (user.email === 'mushfiqurrahmanadnan817@gmail.com' && user.emailVerified);

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'quiz', label: 'পরীক্ষা দিন' },
    { id: 'generator', label: 'AI কুইজ তৈরি' },
    { id: 'dashboard', label: 'ড্যাশবোর্ড' },
    { id: 'bank', label: 'প্রশ্নব্যাংক' },
    { id: 'forms', label: 'Google Forms' },
    ...(isAdmin ? [{ id: 'admin' as const, label: 'অ্যাডমিন প্যানেল' }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 h-16">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('generator')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            AI কুইজ পোর্টাল
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="প্রধান নেভিগেশন"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    isActive
                      ? 'border-sky-600 font-semibold text-slate-900'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('generator')}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              + নতুন AI কুইজ
            </button>
          </div>
        </div>

        {/* Mobile Nav Row */}
        <div className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {activeTab === 'quiz' && (
          <QuizEngine
            activeQuiz={selectedQuiz}
            defaultStudentName={userProfile.displayName || user.displayName || ''}
            onAttemptSaved={handleAttemptSaved}
            onOpenGoogleForms={handleExportQuizToGoogleForms}
            onSelectDifferentQuiz={() => setActiveTab('dashboard')}
            onCreateQuiz={() => setActiveTab('generator')}
            recentAttemptsCount={cloudAttempts.length}
          />
        )}

        {activeTab === 'generator' && (
          <QuizGeneratorView
            profile={userProfile}
            planInfo={planInfo}
            onRequireSignIn={handleLogin}
            onUpgradePlan={() => {
              setDashboardSection('subscription');
              setActiveTab('dashboard');
            }}
            onAccessCodeRedeemed={() => loadUserCloudData(user)}
            onQuizSavedAndOpen={handleOpenQuizInEngine}
            onQuizSavedAndExportToForms={(quiz) => {
              setCloudQuizzes((prev) => [quiz, ...prev]);
              setSelectedQuiz(quiz);
              setQuizToExport(quiz);
              setActiveTab('forms');
            }}
            onQuizSavedToLibrary={(quiz) => {
              setCloudQuizzes((prev) => [quiz, ...prev]);
              setSelectedQuiz(quiz);
              setQuizToExport(quiz);
            }}
          />
        )}

        {activeTab === 'dashboard' && (
          <UserDashboard
            profile={userProfile}
            planInfo={planInfo}
            justExpiredNotice={justExpiredNotice}
            quizzes={cloudQuizzes}
            attempts={cloudAttempts}
            paymentRequests={paymentRequests}
            isLoadingData={isLoadingCloudData}
            isSigningIn={isLoggingIn}
            activeSection={dashboardSection}
            onSectionChange={setDashboardSection}
            onSignIn={handleLogin}
            onSignOut={handleSignOut}
            onOpenCreateQuiz={() => setActiveTab('generator')}
            onOpenQuiz={handleOpenQuizInEngine}
            onExportQuizToGoogleForms={handleExportQuizToGoogleForms}
            onQuizDeleted={(quizId) => {
              setCloudQuizzes((prev) => {
                const next = prev.filter((q) => q.id !== quizId);
                setSelectedQuiz((curr) =>
                  curr?.id === quizId ? next[0] || null : curr
                );
                setQuizToExport((curr) =>
                  curr?.id === quizId ? next[0] || null : curr
                );
                return next;
              });
            }}
            onQuizUpdated={(updated) => {
              setCloudQuizzes((prev) =>
                prev.map((q) => (q.id === updated.id ? updated : q))
              );
              setSelectedQuiz((curr) =>
                curr?.id === updated.id ? updated : curr
              );
              setQuizToExport((curr) =>
                curr?.id === updated.id ? updated : curr
              );
            }}
            onAttemptDeleted={(attemptId) =>
              setCloudAttempts((prev) => prev.filter((a) => a.id !== attemptId))
            }
            onPaymentSubmitted={(req) =>
              setPaymentRequests((prev) => [req, ...prev])
            }
            onAccessCodeRedeemed={() => loadUserCloudData(user)}
            onOpenAdminPanel={isAdmin ? () => setActiveTab('admin') : undefined}
          />
        )}

        {activeTab === 'bank' && (
          <QuestionBankView
            activeQuiz={selectedQuiz}
            onCreateQuiz={() => setActiveTab('generator')}
            onOpenDashboard={() => setActiveTab('dashboard')}
          />
        )}

        {activeTab === 'forms' && (
          <GoogleFormsStudio
            quizzes={cloudQuizzes}
            quizToExport={quizToExport}
            onSelectQuizToExport={setQuizToExport}
            user={user}
            token={workspaceToken}
            isCheckingAuth={isCheckingAuth}
            needsAuth={Boolean(!user || !workspaceToken)}
            isSigningIn={isConnectingWorkspace}
            authNotice={workspaceAuthNotice}
            onSignIn={handleConnectWorkspace}
            onSignOut={handleSignOut}
            onAuthExpired={handleWorkspaceAuthExpired}
            onCreateQuiz={() => setActiveTab('generator')}
          />
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminDashboard
            adminProfile={{ ...userProfile, role: 'admin' }}
            onOpenQuiz={handleOpenQuizInEngine}
          />
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 text-xs text-slate-500">
          <span>ডাইনামিক AI MCQ কুইজ ও পরীক্ষা পোর্টাল</span>
          <span>Dynamic AI MCQ Quiz &amp; Cloud Exam Studio</span>
        </div>
      </footer>
    </div>
  );
}

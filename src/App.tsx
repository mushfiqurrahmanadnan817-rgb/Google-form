import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { ExamHistoryView } from './components/ExamHistoryView';
import { GoogleFormsStudio } from './components/GoogleFormsStudio';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { QuestionBankView } from './components/QuestionBankView';
import { ExamAttemptRecord, QuizEngine } from './components/QuizEngine';
import {
  clearAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/googleAuth';

type ActiveTab = 'quiz' | 'bank' | 'history' | 'forms';

const ATTEMPTS_STORAGE_KEY = 'cf_quiz_attempts_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('quiz');
  const [attempts, setAttempts] = useState<ExamAttemptRecord[]>(() => {
    try {
      const raw = localStorage.getItem(ATTEMPTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ExamAttemptRecord[];
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // Ignore storage error
    }
    return [];
  });

  // Google Workspace Auth State
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleLogin = useCallback(async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err) {
      console.error('Login failed:', err);
      setAuthNotice(
        'Google সাইন-ইন বাতিল হয়েছে বা পপ-আপ ব্লক করা আছে। অনুগ্রহ করে পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
      );
    } finally {
      setIsLoggingIn(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
  }, []);

  const handleAuthExpired = useCallback(() => {
    clearAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice('আপনার Google সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার সাইন-ইন করুন।');
  }, []);

  const handleAttemptSaved = useCallback((attempt: ExamAttemptRecord) => {
    setAttempts((prev) => {
      const next = [attempt, ...prev].slice(0, 50);
      try {
        localStorage.setItem(ATTEMPTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const handleClearHistory = useCallback(() => {
    setAttempts([]);
    try {
      localStorage.removeItem(ATTEMPTS_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  }, []);

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'quiz', label: 'পরীক্ষা দিন' },
    { id: 'bank', label: 'প্রশ্নব্যাংক' },
    { id: 'history', label: 'ফলাফল ইতিহাস' },
    { id: 'forms', label: 'Google Forms' },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 h-16">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('quiz')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            কম্পিউটার কুইজ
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
            {needsAuth ? (
              <GoogleSignInButton
                onClick={handleLogin}
                disabled={isLoggingIn}
                label={isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
              />
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('forms')}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Google Forms স্টুডিও
              </button>
            )}
          </div>
        </div>

        {/* Mobile Nav Row (keeps header clean on desktop) */}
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
            onAttemptSaved={handleAttemptSaved}
            onOpenGoogleForms={() => setActiveTab('forms')}
            recentAttemptsCount={attempts.length}
          />
        )}

        {activeTab === 'bank' && <QuestionBankView />}

        {activeTab === 'history' && (
          <ExamHistoryView
            attempts={attempts}
            onClearHistory={handleClearHistory}
            onStartNewExam={() => setActiveTab('quiz')}
          />
        )}

        {activeTab === 'forms' && (
          <GoogleFormsStudio
            user={user}
            token={token}
            isCheckingAuth={isCheckingAuth}
            needsAuth={needsAuth}
            isSigningIn={isLoggingIn}
            authNotice={authNotice}
            onSignIn={handleLogin}
            onSignOut={handleSignOut}
            onAuthExpired={handleAuthExpired}
          />
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 text-xs text-slate-500">
          <span>কম্পিউটার ফান্ডামেন্টালস পরীক্ষা পোর্টাল · ২০টি বহুনির্বাচনী প্রশ্ন</span>
          <span>Computer Fundamentals Quiz</span>
        </div>
      </footer>
    </div>
  );
}

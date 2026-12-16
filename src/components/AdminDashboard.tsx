import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  FolderOpen,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Users,
  XCircle,
} from 'lucide-react';
import { toBanglaDigits } from '../data/questions';
import {
  adminActivateSevenDaysPremium,
  adminApprovePaymentRequest,
  adminExpireSubscription,
  adminFetchAllAccessRedemptions,
  adminFetchAllPaymentRequests,
  adminFetchAllQuizzes,
  adminFetchAllUsers,
  adminRejectPaymentRequest,
  computeEffectivePlan,
  formatReadableError,
} from '../lib/firestoreService';
import {
  AccessRedemptionRecord,
  PaymentRequestRecord,
  StoredQuiz,
  UserProfile,
} from '../types/quiz';
import { ConfirmDialog } from './ConfirmDialog';

interface AdminDashboardProps {
  adminProfile: UserProfile;
  onOpenQuiz: (quiz: StoredQuiz) => void;
}

type AdminTab = 'payments' | 'access_codes' | 'users' | 'quizzes';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminProfile,
  onOpenQuiz,
}) => {
  const [tab, setTab] = useState<AdminTab>('payments');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [quizzes, setQuizzes] = useState<StoredQuiz[]>([]);
  const [payments, setPayments] = useState<PaymentRequestRecord[]>([]);
  const [accessRedemptions, setAccessRedemptions] = useState<AccessRedemptionRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [copiedTx, setCopiedTx] = useState<string | null>(null);
  const [adminNoteInput, setAdminNoteInput] = useState('');

  const [pendingAction, setPendingAction] = useState<
    | { type: 'approve_payment'; request: PaymentRequestRecord }
    | { type: 'reject_payment'; request: PaymentRequestRecord }
    | { type: 'grant_premium'; user: UserProfile }
    | { type: 'expire_premium'; user: UserProfile }
    | null
  >(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const loadAdminData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [u, q, p, redemptions] = await Promise.all([
        adminFetchAllUsers(),
        adminFetchAllQuizzes(),
        adminFetchAllPaymentRequests(),
        adminFetchAllAccessRedemptions(),
      ]);
      setUsers(u);
      setQuizzes(q);
      setPayments(p);
      setAccessRedemptions(redemptions);
    } catch (err) {
      setErrorMsg(
        formatReadableError(err, 'অ্যাডমিন ডেটা লোড করতে সমস্যা হয়েছে।')
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminProfile.role === 'admin') {
      void loadAdminData();
    }
  }, [adminProfile.role, loadAdminData]);

  const stats = useMemo(() => {
    let premiumUsers = 0;
    let freeUsers = 0;
    for (const u of users) {
      if (computeEffectivePlan(u).isPremium) {
        premiumUsers += 1;
      } else {
        freeUsers += 1;
      }
    }
    const pendingPayments = payments.filter((p) => p.status === 'pending').length;
    return {
      totalUsers: users.length,
      premiumUsers,
      freeUsers,
      pendingPayments,
      totalQuizzes: quizzes.length,
    };
  }, [payments, quizzes.length, users]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (paymentFilter !== 'all' && p.status !== paymentFilter) return false;
      if (!q) return true;
      return (
        p.transactionId.toLowerCase().includes(q) ||
        p.userEmail.toLowerCase().includes(q) ||
        p.userName.toLowerCase().includes(q) ||
        p.userId.toLowerCase().includes(q)
      );
    });
  }, [paymentFilter, payments, searchQuery]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        (u.activeTransactionId || '').toLowerCase().includes(q)
    );
  }, [searchQuery, users]);

  const filteredQuizzes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return quizzes;
    return quizzes.filter(
      (quiz) =>
        quiz.title.toLowerCase().includes(q) ||
        quiz.subject.toLowerCase().includes(q) ||
        (quiz.ownerEmail || '').toLowerCase().includes(q)
    );
  }, [quizzes, searchQuery]);

  const userByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of users) {
      map.set(u.uid, u);
    }
    return map;
  }, [users]);

  const filteredRedemptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return accessRedemptions;
    return accessRedemptions.filter((r) => {
      const u = userByUid.get(r.userId);
      return (
        r.userId.toLowerCase().includes(q) ||
        (u?.email || '').toLowerCase().includes(q) ||
        (u?.displayName || '').toLowerCase().includes(q)
      );
    });
  }, [accessRedemptions, searchQuery, userByUid]);

  const handleCopyTrx = async (trxId: string) => {
    try {
      await navigator.clipboard.writeText(trxId);
      setCopiedTx(trxId);
      window.setTimeout(() => setCopiedTx(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    setIsProcessing(true);
    try {
      if (pendingAction.type === 'approve_payment') {
        await adminApprovePaymentRequest(
          pendingAction.request,
          adminProfile.email,
          adminNoteInput.trim() || 'bKash 50 BDT Transaction verified by Admin.'
        );
      } else if (pendingAction.type === 'reject_payment') {
        await adminRejectPaymentRequest(
          pendingAction.request.id,
          adminProfile.email,
          adminNoteInput.trim() || 'Transaction ID verification failed.'
        );
      } else if (pendingAction.type === 'grant_premium') {
        await adminActivateSevenDaysPremium(pendingAction.user.uid);
      } else if (pendingAction.type === 'expire_premium') {
        await adminExpireSubscription(pendingAction.user.uid);
      }
      setPendingAction(null);
      setAdminNoteInput('');
      await loadAdminData();
    } catch (err) {
      setErrorMsg(
        formatReadableError(err, 'অ্যাকশন সম্পন্ন করা যায়নি।')
      );
      setPendingAction(null);
    } finally {
      setIsProcessing(false);
    }
  };

  if (adminProfile.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-red-200 bg-white p-8 text-center">
        <Shield className="mx-auto h-10 w-10 text-red-600" aria-hidden="true" />
        <h1 className="mt-3 font-display text-xl font-bold text-slate-900">
          প্রবেশাধিকার সংরক্ষিত (Admin Only)
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          এই প্যানেলটি শুধুমাত্র অনুমোদিত অ্যাডমিন অ্যাকাউন্টের জন্য সংরক্ষিত।
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700">
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>ADMIN CONTROL PANEL</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
              অ্যাডমিন ড্যাশবোর্ড ও পেমেন্ট ভেরিফিকেশন
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              bKash Transaction ID যাচাই করে ৭ দিনের প্রিমিয়াম সাবস্ক্রিপশন অনুমোদন,
              ইউজার ম্যানেজমেন্ট ও তৈরি করা সব কুইজ পর্যবেক্ষণ করুন।
            </p>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={loadAdminData}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>রিফ্রেশ করুন</span>
          </button>
        </div>

        {/* 5 KPI Cards */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-6 sm:grid-cols-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
            <div className="text-xs text-slate-500">মোট ইউজার</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-slate-900">
              {toBanglaDigits(stats.totalUsers)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
            <div className="text-xs text-slate-500">Free Users</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-slate-700">
              {toBanglaDigits(stats.freeUsers)}
            </div>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3.5">
            <div className="text-xs text-emerald-800">Premium Users</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-emerald-800">
              {toBanglaDigits(stats.premiumUsers)}
            </div>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3.5">
            <div className="text-xs text-amber-800">অপেক্ষমাণ পেমেন্ট</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-amber-800">
              {toBanglaDigits(stats.pendingPayments)}
            </div>
          </div>
          <div className="rounded-lg border border-sky-200 bg-sky-50/40 p-3.5">
            <div className="text-xs text-sky-800">মোট AI কুইজ</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-sky-900">
              {toBanglaDigits(stats.totalQuizzes)}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
          <button
            type="button"
            onClick={() => setTab('payments')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'payments'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>bKash পেমেন্ট ({toBanglaDigits(payments.length)})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('access_codes')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'access_codes'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>অ্যাক্সেস কোড ({toBanglaDigits(accessRedemptions.length)})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('users')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'users'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ইউজার তালিকা ({toBanglaDigits(users.length)})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('quizzes')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'quizzes'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>সকল কুইজ ({toBanglaDigits(quizzes.length)})</span>
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="TrxID, ইমেইল, নাম বা কুইজ খুঁজুন..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
          />
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50/70 p-4 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-sky-600" />
          <p className="mt-2 text-xs text-slate-500">ডেটা লোড হচ্ছে...</p>
        </div>
      ) : (
        <>
          {/* Payment Verification Queue */}
          {tab === 'payments' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 w-fit">
                {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPaymentFilter(st)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      paymentFilter === st
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st === 'all'
                      ? 'সবগুলো'
                      : st === 'pending'
                      ? 'অপেক্ষমাণ'
                      : st === 'approved'
                      ? 'অনুমোদিত'
                      : 'বাতিল'}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-4 py-3 font-semibold">ইউজার ও অ্যাকাউন্ট ID</th>
                      <th className="px-4 py-3 font-semibold">bKash TrxID</th>
                      <th className="px-4 py-3 font-semibold">পরিমাণ ও মেয়াদ</th>
                      <th className="px-4 py-3 font-semibold">অবস্থা</th>
                      <th className="px-4 py-3 font-semibold text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPayments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                          কোনো পেমেন্ট রিকোয়েস্ট পাওয়া যায়নি।
                        </td>
                      </tr>
                    ) : (
                      filteredPayments.map((req) => (
                        <tr key={req.id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-slate-900">
                              {req.userName}
                            </div>
                            <div className="text-slate-600">{req.userEmail}</div>
                            <div className="font-mono-num text-[11px] text-slate-400">
                              {req.userId}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num font-bold text-slate-900">
                                {req.transactionId}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyTrx(req.transactionId)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                                title="Transaction ID কপি করুন"
                              >
                                {copiedTx === req.transactionId ? (
                                  <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                ) : (
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                            {req.senderNumber && (
                              <div className="font-mono-num text-slate-500">
                                প্রেরক: {req.senderNumber}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-mono-num">
                            <div className="font-semibold text-slate-900">
                              {req.amountBdt} BDT
                            </div>
                            <div className="text-slate-500">{req.validityDays} দিন</div>
                          </td>
                          <td className="px-4 py-3.5">
                            {req.status === 'pending' && (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Pending</span>
                              </span>
                            )}
                            {req.status === 'approved' && (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Approved</span>
                              </span>
                            )}
                            {req.status === 'rejected' && (
                              <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Rejected</span>
                              </span>
                            )}
                            {req.adminNote && (
                              <div className="mt-1 text-[11px] text-slate-500">
                                {req.adminNote}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            {req.status === 'pending' ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdminNoteInput('');
                                    setPendingAction({
                                      type: 'approve_payment',
                                      request: req,
                                    });
                                  }}
                                  className="rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                                >
                                  Approve (7 Days)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdminNoteInput('');
                                    setPendingAction({
                                      type: 'reject_payment',
                                      request: req,
                                    });
                                  }}
                                  className="rounded-md border border-red-200 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-400">
                                {req.reviewedBy || 'Reviewed'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Access Code Redemption Log */}
          {tab === 'access_codes' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-3 font-semibold">ইউজার ও Account ID</th>
                    <th className="px-4 py-3 font-semibold">পদ্ধতি</th>
                    <th className="px-4 py-3 font-semibold">ব্যবহারের সময়</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRedemptions.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-slate-500">
                        এখনো কেউ অ্যাক্সেস কোড ব্যবহার করেনি।
                      </td>
                    </tr>
                  ) : (
                    filteredRedemptions.map((rec) => {
                      const matchedUser = userByUid.get(rec.userId);
                      return (
                        <tr key={rec.userId} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-slate-900">
                              {matchedUser?.displayName || 'User'}
                            </div>
                            <div className="text-slate-600">
                              {matchedUser?.email || '—'}
                            </div>
                            <div className="font-mono-num text-[11px] text-slate-400">
                              {rec.userId}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-sky-700">
                            ACCESS_CODE (৭ দিন প্রিমিয়াম)
                          </td>
                          <td className="px-4 py-3.5 font-mono-num text-slate-600">
                            {rec.redeemedAt
                              ? rec.redeemedAt.toLocaleString('bn-BD', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })
                              : '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Users & Subscription Control */}
          {tab === 'users' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-3 font-semibold">ইউজার ও Account ID</th>
                    <th className="px-4 py-3 font-semibold">বর্তমান প্ল্যান</th>
                    <th className="px-4 py-3 font-semibold">Transaction ID</th>
                    <th className="px-4 py-3 font-semibold">Expiry Date</th>
                    <th className="px-4 py-3 font-semibold text-right">সাবস্ক্রিপশন নিয়ন্ত্রণ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const eff = computeEffectivePlan(u);
                    return (
                      <tr key={u.uid} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">
                            {u.displayName}{' '}
                            {u.role === 'admin' && (
                              <span className="text-sky-700">(Admin)</span>
                            )}
                          </div>
                          <div className="text-slate-600">{u.email}</div>
                          <div className="font-mono-num text-[11px] text-slate-400">
                            {u.uid}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          {eff.isPremium ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Premium ({toBanglaDigits(eff.daysRemaining)}d left)</span>
                            </span>
                          ) : (
                            <span className="font-medium text-slate-700">
                              Free ({u.subscriptionStatus})
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono-num text-slate-700">
                          {u.activeTransactionId || '—'}
                        </td>
                        <td className="px-4 py-3.5 font-mono-num text-slate-600">
                          {u.subscriptionExpiryAt
                            ? u.subscriptionExpiryAt.toLocaleString('bn-BD', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              })
                            : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({ type: 'grant_premium', user: u })
                              }
                              className="rounded-md border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                            >
                              Activate 7 Days
                            </button>
                            {eff.isPremium && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingAction({
                                    type: 'expire_premium',
                                    user: u,
                                  })
                                }
                                className="rounded-md border border-red-200 bg-white px-2.5 py-1.5 font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                              >
                                Expire Now
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* All Generated Quizzes */}
          {tab === 'quizzes' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-3 font-semibold">কুইজ শিরোনাম ও বিষয়</th>
                    <th className="px-4 py-3 font-semibold">তৈরিকারী</th>
                    <th className="px-4 py-3 font-semibold">প্রশ্ন সংখ্যা</th>
                    <th className="px-4 py-3 font-semibold">অংশগ্রহণ</th>
                    <th className="px-4 py-3 font-semibold text-right">দেখুন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredQuizzes.map((q) => (
                    <tr key={q.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900">{q.title}</div>
                        <div className="text-slate-500">
                          {q.subject} · {q.sourceType.toUpperCase()}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {q.ownerEmail || q.ownerId}
                      </td>
                      <td className="px-4 py-3.5 font-mono-num font-semibold text-slate-900">
                        {toBanglaDigits(q.questionCount)}টি
                      </td>
                      <td className="px-4 py-3.5 font-mono-num text-slate-700">
                        {toBanglaDigits(q.totalAttempts)} বার
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenQuiz(q)}
                          className="rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
                        >
                          খুলুন
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {(pendingAction?.type === 'approve_payment' ||
        pendingAction?.type === 'reject_payment') && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">
              {pendingAction.type === 'approve_payment'
                ? 'bKash ট্রানজেকশন অনুমোদন করুন'
                : 'bKash ট্রানজেকশন বাতিল করুন'}
            </h3>
            <p className="text-sm leading-relaxed text-slate-600">
              {pendingAction.type === 'approve_payment'
                ? `${pendingAction.request.userName} (${pendingAction.request.userEmail}) এর TrxID "${pendingAction.request.transactionId}" যাচাই করে ঠিক ৭ দিনের Premium Plan চালু হবে।`
                : `${pendingAction.request.userName}-এর TrxID "${pendingAction.request.transactionId}" রিকোয়েস্টটি বাতিল হিসেবে চিহ্নিত হবে।`}
            </p>
            <div>
              <label
                htmlFor="admin-tx-note"
                className="block text-xs font-semibold text-slate-700"
              >
                অ্যাডমিন নোট (ঐচ্ছিক)
              </label>
              <input
                id="admin-tx-note"
                type="text"
                value={adminNoteInput}
                onChange={(e) => setAdminNoteInput(e.target.value)}
                placeholder={
                  pendingAction.type === 'approve_payment'
                    ? 'যেমন: bKash অ্যাপে ৫০ টাকা প্রাপ্তি যাচাই সম্পন্ন'
                    : 'যেমন: প্রেরিত TrxID পাওয়া যায়নি'
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setPendingAction(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={executePendingAction}
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                  pendingAction.type === 'reject_payment'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {isProcessing ? 'অপেক্ষা করুন...' : 'নিশ্চিত করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={
          pendingAction?.type === 'grant_premium' ||
          pendingAction?.type === 'expire_premium'
        }
        title={
          pendingAction?.type === 'grant_premium'
            ? '৭ দিনের Premium সক্রিয় করবেন?'
            : 'সাবস্ক্রিপশন Expire করবেন?'
        }
        description={
          pendingAction?.type === 'grant_premium'
            ? `${pendingAction.user.displayName} (${pendingAction.user.email}) এর অ্যাকাউন্টে ৭ দিনের জন্য Premium Plan চালু হবে।`
            : pendingAction?.type === 'expire_premium'
            ? `${pendingAction.user.displayName} এর Premium সাবস্ক্রিপশন তাৎক্ষণিকভাবে বাতিল করে Free Plan-এ নামানো হবে।`
            : ''
        }
        confirmLabel={isProcessing ? 'অপেক্ষা করুন...' : 'নিশ্চিত করুন'}
        tone={pendingAction?.type === 'expire_premium' ? 'danger' : 'primary'}
        onConfirm={executePendingAction}
        onCancel={() => !isProcessing && setPendingAction(null)}
      />
    </div>
  );
};

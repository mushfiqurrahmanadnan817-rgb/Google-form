import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  KeyRound,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toBanglaDigits } from '../data/questions';
import {
  formatReadableError,
  redeemPremiumAccessCode,
  submitBkashPaymentRequest,
} from '../lib/firestoreService';
import {
  EffectivePlanInfo,
  PaymentRequestRecord,
  UserProfile,
} from '../types/quiz';

interface BkashPaymentViewProps {
  profile: UserProfile;
  planInfo: EffectivePlanInfo;
  paymentRequests: PaymentRequestRecord[];
  onPaymentSubmitted: (created: PaymentRequestRecord) => void;
  onAccessCodeRedeemed: () => Promise<void> | void;
  onOpenAdminPanel?: () => void;
}

export const BkashPaymentView: React.FC<BkashPaymentViewProps> = ({
  profile,
  planInfo,
  paymentRequests,
  onPaymentSubmitted,
  onAccessCodeRedeemed,
  onOpenAdminPanel,
}) => {
  const [transactionId, setTransactionId] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedNumber, setCopiedNumber] = useState(false);

  const [accessCode, setAccessCode] = useState('');
  const [isRedeemingCode, setIsRedeemingCode] = useState(false);
  const [codeErrorMsg, setCodeErrorMsg] = useState<string | null>(null);
  const [codeSuccessMsg, setCodeSuccessMsg] = useState<string | null>(null);

  const hasPendingRequest = paymentRequests.some((r) => r.status === 'pending');

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText('0185401866');
      setCopiedNumber(true);
      window.setTimeout(() => setCopiedNumber(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanTx = transactionId.trim();
    if (!cleanTx) {
      setErrorMsg('অনুগ্রহ করে bKash Transaction ID (TrxID) লিখুন।');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await submitBkashPaymentRequest(
        profile.uid,
        profile.email,
        profile.displayName,
        cleanTx,
        senderNumber
      );
      setTransactionId('');
      setSenderNumber('');
      setSuccessMsg(
        'আপনার bKash Transaction ID জমা হয়েছে। অ্যাডমিন যাচাই করার পরই ৭ দিনের প্রিমিয়াম সাবস্ক্রিপশন চালু হবে।'
      );
      onPaymentSubmitted(created);
    } catch (err) {
      setErrorMsg(
        formatReadableError(err, 'পেমেন্ট তথ্য জমা দিতে সমস্যা হয়েছে।')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRedeemAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeErrorMsg(null);
    setCodeSuccessMsg(null);

    const trimmed = accessCode.trim();
    if (!trimmed) {
      setCodeErrorMsg('অনুগ্রহ করে অ্যাক্সেস কোডটি লিখুন।');
      return;
    }

    setIsRedeemingCode(true);
    try {
      await redeemPremiumAccessCode(profile.uid, trimmed);
      setAccessCode('');
      setCodeSuccessMsg(
        'অ্যাক্সেস কোড যাচাই হয়েছে! bKash পেমেন্ট ছাড়াই আপনার ৭ দিনের প্রিমিয়াম (১০০ প্রশ্ন/কুইজ) চালু হয়েছে।'
      );
      await onAccessCodeRedeemed();
    } catch (err) {
      setCodeErrorMsg(
        formatReadableError(err, 'অ্যাক্সেস কোড যাচাই করতে সমস্যা হয়েছে।')
      );
    } finally {
      setIsRedeemingCode(false);
    }
  };

  return (
    <div className="space-y-8">
      {onOpenAdminPanel && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" aria-hidden="true" />
            <div>
              <div className="font-display text-sm font-bold text-slate-900">
                অ্যাডমিন ট্রানজেকশন ভেরিফিকেশন প্যানেল
              </div>
              <p className="text-xs text-slate-600">
                ইউজারদের জমাকৃত সব bKash Transaction ID যাচাই, অনুমোদন ও বাতিল করতে
                অ্যাডমিন প্যানেল ব্যবহার করুন।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdminPanel}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            অ্যাডমিন প্যানেল খুলুন
          </button>
        </div>
      )}

      {/* Plan Comparison Strip */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div
          className={`rounded-xl border p-6 ${
            !planInfo.isPremium
              ? 'border-sky-600 bg-white ring-1 ring-sky-600'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Free Plan
            </h2>
            {!planInfo.isPremium && (
              <span className="text-xs font-semibold text-sky-700">
                ● বর্তমান প্ল্যান
              </span>
            )}
          </div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-slate-900">
            ০ টাকা
          </div>
          <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
            <li>• প্রতিবার সর্বোচ্চ ২০টি MCQ প্রশ্ন তৈরি</li>
            <li>• প্রতিটি কুইজে সর্বোচ্চ ২০টি প্রশ্ন</li>
            <li>• কোনো হিডেন চার্জ নেই</li>
          </ul>
        </div>

        <div
          className={`rounded-xl border p-6 ${
            planInfo.isPremium
              ? 'border-emerald-600 bg-white ring-1 ring-emerald-600'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Premium Plan
            </h2>
            {planInfo.isPremium ? (
              <span className="text-xs font-semibold text-emerald-700">
                ● সক্রিয় ({toBanglaDigits(planInfo.daysRemaining)} দিন বাকি)
              </span>
            ) : (
              <span className="text-xs font-semibold text-slate-500">
                ৭ দিনের মেয়াদ
              </span>
            )}
          </div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-slate-900">
            ৫০ টাকা <span className="text-sm font-normal text-slate-500">/ ৭ দিন</span>
          </div>
          <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
            <li>• প্রতিবার সর্বোচ্চ ১০০টি MCQ প্রশ্ন তৈরি</li>
            <li>• প্রতিটি কুইজে সর্বোচ্চ ১০০টি প্রশ্ন</li>
            <li>• ৭ দিনের মধ্যে যতবার ইচ্ছা কুইজ তৈরি</li>
            <li>• মেয়াদ শেষে স্বয়ংক্রিয়ভাবে Free Plan</li>
          </ul>
        </div>
      </div>

      {/* Access Code Unlock Card (Without bKash Payment) */}
      <section className="rounded-xl border border-sky-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                অ্যাক্সেস কোড দিয়ে আনলক করুন (bKash ছাড়া)
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                bKash পেমেন্ট ছাড়াই প্রিমিয়াম সুবিধা (প্রতিবার সর্বোচ্চ ১০০টি MCQ প্রশ্ন)
                চালু করতে অনুমোদিত অ্যাক্সেস কোড লিখুন।
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleRedeemAccessCode}
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={accessCode}
            onChange={(e) => setAccessCode(e.target.value)}
            placeholder="অ্যাক্সেস কোড লিখুন..."
            aria-label="অ্যাক্সেস কোড"
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono-num text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={isRedeemingCode}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isRedeemingCode ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>যাচাই হচ্ছে...</span>
              </>
            ) : (
              <span>কোড দিয়ে আনলক করুন</span>
            )}
          </button>
        </form>

        {codeErrorMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{codeErrorMsg}</span>
          </div>
        )}

        {codeSuccessMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{codeSuccessMsg}</span>
          </div>
        )}
      </section>

      {/* bKash Payment Page */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Payment Instructions Card */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E2136E]/10 text-[#E2136E]">
              <CreditCard className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                bKash পেমেন্ট তথ্য
              </h3>
              <p className="text-xs text-slate-500">
                Send Money করে Transaction ID জমা দিন
              </p>
            </div>
          </div>

          <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/50 px-4 text-sm">
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-600">Payment Method</dt>
              <dd className="font-semibold text-[#E2136E]">bKash (Send Money)</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-600">Payment Number</dt>
              <dd className="flex items-center gap-2">
                <span className="font-mono-num font-bold text-slate-900">
                  0185401866
                </span>
                <button
                  type="button"
                  onClick={handleCopyNumber}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedNumber ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                      <span>কপি</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>কপি</span>
                    </>
                  )}
                </button>
              </dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-600">Subscription Fee</dt>
              <dd className="font-mono-num font-bold text-slate-900">50 BDT (৫০ টাকা)</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-600">Validity</dt>
              <dd className="font-semibold text-slate-900">7 Days (৭ দিন)</dd>
            </div>
          </dl>

          <ol className="space-y-2 text-xs leading-relaxed text-slate-600">
            <li>১. আপনার bKash অ্যাপ থেকে <strong>Send Money</strong> নির্বাচন করুন।</li>
            <li>২. প্রাপক নম্বর হিসেবে <strong>0185401866</strong> দিন।</li>
            <li>৩. পরিমাণ <strong>৫০ টাকা (50 BDT)</strong> পাঠান।</li>
            <li>৪. প্রাপ্ত <strong>Transaction ID (TrxID)</strong> ডান পাশের ফর্মে জমা দিন।</li>
          </ol>

          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              <strong>নিরাপত্তা নীতি:</strong> শুধু Transaction ID জমা দিলেই
              সাবস্ক্রিপশন চালু হবে না। অ্যাডমিন যাচাই করে অনুমোদন করার মুহূর্ত থেকে
              ঠিক ৭ দিন মেয়াদ গণনা শুরু হবে।
            </span>
          </div>
        </section>

        {/* Transaction ID Submission Form */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              Transaction ID জমা দিন
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              অ্যাকাউন্ট আইডি: <span className="font-mono-num">{profile.uid}</span>
            </p>
          </div>

          <form onSubmit={handleSubmitPayment} className="space-y-4">
            <div>
              <label
                htmlFor="bkash-trx-id"
                className="block text-sm font-semibold text-slate-800"
              >
                bKash Transaction ID (TrxID) *
              </label>
              <input
                id="bkash-trx-id"
                type="text"
                required
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder="যেমন: BKA8X92LMN"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono-num text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="bkash-sender"
                className="block text-sm font-semibold text-slate-800"
              >
                যে নম্বর থেকে টাকা পাঠিয়েছেন (ঐচ্ছিক)
              </label>
              <input
                id="bkash-sender"
                type="tel"
                value={senderNumber}
                onChange={(e) => setSenderNumber(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 font-mono-num text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
              />
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E2136E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#c51060] disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>জমা হচ্ছে...</span>
                </>
              ) : (
                <span>
                  {hasPendingRequest
                    ? 'আরেকটি Transaction ID জমা দিন'
                    : 'যাচাইয়ের জন্য জমা দিন'}
                </span>
              )}
            </button>
          </form>

          {/* User's Submitted Payment Verification History */}
          <div className="border-t border-slate-100 pt-5">
            <h4 className="text-sm font-semibold text-slate-900">
              আপনার পেমেন্ট ও ভেরিফিকেশন ইতিহাস
            </h4>
            {paymentRequests.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                এখনো কোনো bKash পেমেন্ট রিকোয়েস্ট জমা দেওয়া হয়নি।
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {paymentRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5 text-xs"
                  >
                    <div>
                      <div className="font-mono-num font-bold text-slate-900">
                        TrxID: {req.transactionId}
                      </div>
                      <div className="mt-0.5 text-slate-500">
                        {req.amountBdt} BDT · {req.validityDays} দিন ·{' '}
                        {req.createdAt
                          ? req.createdAt.toLocaleString('bn-BD', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })
                          : 'এখনই'}
                      </div>
                      {req.adminNote && (
                        <div className="mt-1 text-slate-600">
                          মন্তব্য: {req.adminNote}
                        </div>
                      )}
                    </div>

                    <div>
                      {req.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>যাচাই অপেক্ষমাণ</span>
                        </span>
                      )}
                      {req.status === 'approved' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>অনুমোদিত</span>
                        </span>
                      )}
                      {req.status === 'rejected' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>বাতিল</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

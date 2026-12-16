import React, { useState } from 'react';
import { Award, Trash2 } from 'lucide-react';
import { toBanglaDigits } from '../data/questions';
import { ExamAttemptRecord } from './QuizEngine';
import { ConfirmDialog } from './ConfirmDialog';

interface ExamHistoryViewProps {
  attempts: ExamAttemptRecord[];
  onClearHistory: () => void;
  onStartNewExam: () => void;
}

export const ExamHistoryView: React.FC<ExamHistoryViewProps> = ({
  attempts,
  onClearHistory,
  onStartNewExam,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  const bestScore =
    attempts.length > 0 ? Math.max(...attempts.map((a) => a.score)) : 0;
  const avgPercentage =
    attempts.length > 0
      ? Math.round(
          attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length
        )
      : 0;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              পরীক্ষার ফলাফল ইতিহাস
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              এই ব্রাউজারে সম্পন্ন করা আপনার পূর্ববর্তী মডেল টেস্টগুলোর রেকর্ড
            </p>
          </div>

          {attempts.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>ইতিহাস মুছুন</span>
            </button>
          )}
        </div>

        {attempts.length > 0 && (
          <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-6 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <div className="text-xs font-medium text-slate-500">মোট পরীক্ষা</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-slate-900">
                {toBanglaDigits(attempts.length)} বার
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <div className="text-xs font-medium text-slate-500">সর্বোচ্চ নম্বর</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-emerald-700">
                {toBanglaDigits(bestScore)} / ২০
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <div className="text-xs font-medium text-slate-500">গড় সঠিকতা</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-sky-700">
                {toBanglaDigits(avgPercentage)}%
              </div>
            </div>
          </div>
        )}
      </div>

      {attempts.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <Award className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-semibold text-slate-900">
            এখনো কোনো পরীক্ষা সম্পন্ন হয়নি
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            ২০ নম্বরের মডেল টেস্ট অথবা অনুশীলন মোডে পরীক্ষা দিলে এখানে ফলাফল সংরক্ষিত হবে।
          </p>
          <button
            type="button"
            onClick={onStartNewExam}
            className="mt-5 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700"
          >
            প্রথম পরীক্ষা শুরু করুন
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="px-5 py-3.5">পরীক্ষার্থী</th>
                <th className="px-5 py-3.5">ধরন</th>
                <th className="px-5 py-3.5">প্রাপ্ত নম্বর</th>
                <th className="px-5 py-3.5">সঠিক / ভুল</th>
                <th className="px-5 py-3.5">সঠিকতা</th>
                <th className="px-5 py-3.5">তারিখ ও সময়</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attempts.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-4 font-semibold text-slate-900">
                    {a.candidateName}
                  </td>
                  <td className="px-5 py-4 text-slate-600">
                    {a.mode === 'timed' ? 'পরীক্ষা মোড' : 'অনুশীলন মোড'}
                    {a.negativeMarking ? ' · -০.২৫' : ''}
                  </td>
                  <td className="px-5 py-4 font-mono-num font-bold text-slate-900">
                    {toBanglaDigits(a.score)} / {toBanglaDigits(a.maxScore)}
                  </td>
                  <td className="px-5 py-4 font-mono-num text-slate-700">
                    {toBanglaDigits(a.correctCount)} / {toBanglaDigits(a.wrongCount)}
                  </td>
                  <td className="px-5 py-4 font-mono-num font-semibold text-sky-700">
                    {toBanglaDigits(a.percentage)}%
                  </td>
                  <td className="px-5 py-4 font-mono-num text-xs text-slate-500">
                    {new Date(a.completedAt).toLocaleString('bn-BD', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="সকল ফলাফল ইতিহাস মুছে ফেলবেন?"
        description={`এই ব্রাউজারে সংরক্ষিত ${toBanglaDigits(
          attempts.length
        )}টি পরীক্ষার ফলাফল স্থায়ীভাবে মুছে ফেলা হবে।`}
        confirmLabel="হ্যাঁ, মুছে ফেলুন"
        tone="danger"
        onConfirm={() => {
          onClearHistory();
          setConfirmClear(false);
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
};

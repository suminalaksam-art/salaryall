import React from 'react';
import { Check, Clock } from 'lucide-react';

interface StatusBadgeProps {
  status: string;
}

const STYLES: Record<string, string> = {
  paid: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  completed: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  approved: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  active: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  present: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  settled: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  finalized: 'bg-sky-50 text-sky-800 border-sky-200',
  processing: 'bg-amber-50 text-amber-800 border-amber-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  draft: 'bg-slate-100 text-[#1E293B] border-slate-300',
  paused: 'bg-slate-100 text-slate-600 border-slate-200',
  late: 'bg-amber-50 text-amber-800 border-amber-200',
  half_day: 'bg-amber-50 text-amber-800 border-amber-200',
  on_leave: 'bg-sky-50 text-sky-700 border-sky-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  terminated: 'bg-red-50 text-red-700 border-red-200',
  absent: 'bg-red-50 text-red-700 border-red-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  verification_failed: 'bg-red-50 text-red-700 border-red-200',
  partial: 'bg-amber-50 text-amber-800 border-amber-200',
  not_generated: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const key = (status || '').toLowerCase();
  const cls = STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  const isSuccess =
    key === 'paid' ||
    key === 'completed' ||
    key === 'approved' ||
    key === 'active' ||
    key === 'present' ||
    key === 'settled';
  const isPending = key === 'pending' || key === 'draft' || key === 'processing';

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold capitalize whitespace-nowrap ${cls}`}
    >
      {isSuccess && (
        <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#10B981] text-white">
          <Check className="h-2.5 w-2.5 stroke-[3]" />
        </span>
      )}
      {isPending && <Clock className="h-3 w-3 shrink-0" />}
      {status.replace('_', ' ')}
    </span>
  );
};

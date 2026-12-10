import React from 'react';
import { Check, Clock, Lock, X } from 'lucide-react';

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const normalized = String(status).toLowerCase();

  if (
    normalized === 'paid' ||
    normalized === 'approved' ||
    normalized === 'active' ||
    normalized === 'present'
  ) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <Check className="h-3.5 w-3.5 text-emerald-600" />
        <span className="capitalize">{normalized.replace('_', ' ')}</span>
      </span>
    );
  }

  if (normalized === 'finalized') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#C94518] whitespace-nowrap">
        <Lock className="h-3.5 w-3.5 text-[#FF6B35]" />
        <span>Finalized</span>
      </span>
    );
  }

  if (
    normalized === 'rejected' ||
    normalized === 'terminated' ||
    normalized === 'absent' ||
    normalized === 'cancelled'
  ) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 whitespace-nowrap">
        <X className="h-3.5 w-3.5 text-red-600" />
        <span className="capitalize">{normalized.replace('_', ' ')}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 text-amber-600" />
      <span className="capitalize">{normalized.replace('_', ' ')}</span>
    </span>
  );
};

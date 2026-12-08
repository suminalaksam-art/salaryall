import React, { useEffect, useState } from 'react';
import { api, extractErrorMessage, formatMoney } from '../services/api';
import { EmployeeRecord, LeaveRequest, PayrollRecord } from '../types/api';

interface QuickSummaryState {
  totalEmployees: number;
  activeEmployees: number;
  activePayrollRuns: number;
  totalPayrollRuns: number;
  pendingLeaveRequests: number;
  totalMonthlyExpenses: number;
  expensePeriodLabel: string;
}

export const QuickSummary: React.FC = () => {
  const [summary, setSummary] = useState<QuickSummaryState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    Promise.all([
      api.get<{ employees: EmployeeRecord[] }>('/employees'),
      api.get<{ payrolls: PayrollRecord[] }>('/payroll'),
      api.get<{ leaveRequests: LeaveRequest[] }>('/leaves'),
    ])
      .then(([empRes, payRes, leaveRes]) => {
        if (cancelled) return;

        const employees = empRes.data.employees || [];
        const payrolls = payRes.data.payrolls || [];
        const leaveRequests = leaveRes.data.leaveRequests || [];

        const activeEmployees = employees.filter(
          (e) => e.employment_status === 'active'
        ).length;

        const allPeriods = new Set<string>();
        const activePeriods = new Set<string>();
        const periodGrossTotals = new Map<string, number>();

        for (const p of payrolls) {
          const periodKey = `${p.pay_year}-${String(p.pay_month).padStart(2, '0')}`;
          allPeriods.add(periodKey);
          if (p.status === 'draft' || p.status === 'finalized') {
            activePeriods.add(periodKey);
          }
          periodGrossTotals.set(
            periodKey,
            (periodGrossTotals.get(periodKey) || 0) + Number(p.gross_salary || 0)
          );
        }

        const pendingLeaveRequests = leaveRequests.filter(
          (l) => l.status === 'pending'
        ).length;

        const sortedPeriods = Array.from(periodGrossTotals.keys()).sort();
        const latestPeriod = sortedPeriods[sortedPeriods.length - 1];

        let totalMonthlyExpenses = 0;
        let expensePeriodLabel = 'Active monthly baseline';

        if (latestPeriod) {
          totalMonthlyExpenses = periodGrossTotals.get(latestPeriod) || 0;
          expensePeriodLabel = `Gross payroll (${latestPeriod})`;
        } else {
          totalMonthlyExpenses = employees
            .filter((e) => e.employment_status === 'active')
            .reduce(
              (sum, e) =>
                sum +
                Number(e.basic_salary || 0) +
                Number(e.housing_allowance || 0) +
                Number(e.transport_allowance || 0) +
                Number(e.medical_allowance || 0) +
                Number(e.other_allowances || 0),
              0
            );
        }

        setSummary({
          totalEmployees: employees.length,
          activeEmployees,
          activePayrollRuns: activePeriods.size,
          totalPayrollRuns: allPeriods.size,
          pendingLeaveRequests,
          totalMonthlyExpenses: Math.round(totalMonthlyExpenses * 100) / 100,
          expensePeriodLabel,
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setError(extractErrorMessage(err, 'Unable to load quick summary'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((slot) => (
          <div
            key={slot}
            className="h-[106px] animate-pulse rounded-lg border border-slate-200 bg-white"
          />
        ))}
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
        {error || 'Quick summary unavailable.'}
      </div>
    );
  }

  return (
    <section aria-label="Quick Summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="text-xs font-medium text-slate-500">Total Employees</div>
        <div className="font-mono mt-2 text-2xl font-semibold text-slate-900">
          {summary.totalEmployees}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          {summary.activeEmployees} active in current roster
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="text-xs font-medium text-slate-500">Active Payroll Runs</div>
        <div className="font-mono mt-2 text-2xl font-semibold text-slate-900">
          {summary.activePayrollRuns}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          {summary.totalPayrollRuns} total pay cycles recorded
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="text-xs font-medium text-slate-500">Pending Leave Requests</div>
        <div className="font-mono mt-2 text-2xl font-semibold text-amber-700">
          {summary.pendingLeaveRequests}
        </div>
        <div className="mt-1 text-xs text-slate-500">Awaiting administrator review</div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="text-xs font-medium text-slate-500">Total Monthly Expenses</div>
        <div className="font-mono mt-2 text-2xl font-semibold text-teal-800">
          {formatMoney(summary.totalMonthlyExpenses)}
        </div>
        <div className="mt-1 text-xs text-slate-500">{summary.expensePeriodLabel}</div>
      </div>
    </section>
  );
};

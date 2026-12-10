import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { QuickSummary } from '../../components/QuickSummary';
import { api, extractErrorMessage, formatMoney } from '../../services/api';

interface DashboardData {
  kpis: {
    totalEmployees: number;
    activeEmployees: number;
    pendingLeaves: number;
    latestPeriod: string;
    latestGrossPayroll: number;
    latestNetPayroll: number;
    latestTaxWithheld: number;
  };
  monthlyTrend: Array<{
    period: string;
    gross: number;
    net: number;
    tax: number;
    headcount: number;
  }>;
  deptBreakdown: Array<{
    department: string;
    headcount: number;
    monthlyCommitment: number;
  }>;
}

export const AdminDashboardPage: React.FC = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .get<DashboardData>('/reports/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(extractErrorMessage(err, 'Unable to load dashboard analytics')))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="surface-card h-28 animate-pulse rounded-2xl" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error || 'No analytics data available'}
      </div>
    );
  }

  const { monthlyTrend, deptBreakdown } = data;

  return (
    <div className="space-y-6">
      <QuickSummary />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="surface-card rounded-2xl p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-zinc-950">
                Monthly Payroll Trend
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Gross compensation vs. net take-home disbursement across cycles
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-zinc-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-zinc-900" aria-hidden="true" />
                Gross
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#FF6B35]" aria-hidden="true" />
                Net
              </span>
            </div>
          </div>

          <div className="mt-5 h-72 w-full">
            {monthlyTrend.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl bg-[#FAF8F5] text-sm text-zinc-500">
                Generate a payroll run to view monthly trends.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECE8E1" />
                  <XAxis dataKey="period" tick={{ fontSize: 12, fill: '#71717A' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#71717A' }} />
                  <Tooltip
                    formatter={(val: unknown) => formatMoney(Number(val))}
                    contentStyle={{
                      borderColor: '#E5E2DC',
                      borderRadius: '12px',
                      fontSize: '12px',
                      boxShadow: '0 8px 24px -10px rgba(24,24,27,0.12)',
                    }}
                  />
                  <Bar dataKey="gross" name="Gross Payroll" fill="#18181B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="net" name="Net Disbursed" fill="#FF6B35" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-6 lg:col-span-5">
          <h2 className="font-display text-sm font-semibold text-zinc-950">
            Department Monthly Commitment
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Active base + allowance run-rate by department
          </p>
          <div className="mt-4 divide-y divide-[#ECE8E1]">
            {deptBreakdown.map((dept) => (
              <div key={dept.department} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <div className="font-medium text-zinc-950">{dept.department}</div>
                  <div className="text-xs text-zinc-500">{dept.headcount} active staff</div>
                </div>
                <div className="font-mono font-semibold text-zinc-950">
                  {formatMoney(dept.monthlyCommitment)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

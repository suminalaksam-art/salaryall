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
          <div key={i} className="h-28 animate-pulse rounded-lg border border-slate-200 bg-white" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error || 'No analytics data available'}
      </div>
    );
  }

  const { kpis, monthlyTrend, deptBreakdown } = data;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Active Employees</div>
          <div className="font-mono mt-2 text-2xl font-semibold text-slate-900">
            {kpis.activeEmployees}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {kpis.totalEmployees} total profiles in directory
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            Latest Gross Payroll ({kpis.latestPeriod})
          </div>
          <div className="font-mono mt-2 text-2xl font-semibold text-slate-900">
            {formatMoney(kpis.latestGrossPayroll)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {formatMoney(kpis.latestTaxWithheld)} income tax withheld
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            Latest Net Disbursement ({kpis.latestPeriod})
          </div>
          <div className="font-mono mt-2 text-2xl font-semibold text-teal-800">
            {formatMoney(kpis.latestNetPayroll)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Snapshot locked upon finalization</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Pending Leave Approvals</div>
          <div className="font-mono mt-2 text-2xl font-semibold text-amber-700">
            {kpis.pendingLeaves}
          </div>
          <div className="mt-1 text-xs text-slate-500">Awaiting HR/Admin review</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <h2 className="text-sm font-semibold text-slate-900">Monthly Payroll Trend</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Gross compensation vs. net take-home disbursement across cycles
          </p>
          <div className="mt-4 h-72 w-full">
            {monthlyTrend.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Generate a payroll run to view monthly trends.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="period" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip
                    formatter={(val: unknown) => formatMoney(Number(val))}
                    contentStyle={{ borderColor: '#E2E8F0', fontSize: '12px' }}
                  />
                  <Bar dataKey="gross" name="Gross Payroll" fill="#0F172A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="net" name="Net Disbursed" fill="#0F766E" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900">Department Monthly Commitment</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Active base + allowance run-rate by department
          </p>
          <div className="mt-4 divide-y divide-slate-200">
            {deptBreakdown.map((dept) => (
              <div key={dept.department} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <div className="font-medium text-slate-900">{dept.department}</div>
                  <div className="text-xs text-slate-500">{dept.headcount} active staff</div>
                </div>
                <div className="font-mono font-semibold text-slate-900">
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

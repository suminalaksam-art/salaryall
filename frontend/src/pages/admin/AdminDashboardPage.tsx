import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, Download, FileText } from 'lucide-react';
import {
  CalendarEventItem,
  DashboardCalendarPanel,
} from '../../components/DashboardCalendarPanel';
import { PayslipModal } from '../../components/PayslipModal';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { ExportTable } from '../../services/exportTable';
import {
  AttendanceRecord,
  LeaveRequest,
  PayrollRecord,
  TaxSlab,
} from '../../types/api';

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

interface AdminDashboardPageProps {
  onNavigateTab?: (tabId: string) => void;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ onNavigateTab }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [taxSlabs, setTaxSlabs] = useState<TaxSlab[]>([]);
  const [trendRange, setTrendRange] = useState<'all' | '6m'>('all');
  const [previewPayslipId, setPreviewPayslipId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api.get<DashboardData>('/reports/dashboard'),
      api.get<{ payrolls: PayrollRecord[] }>('/payroll'),
      api.get<{ leaveRequests: LeaveRequest[] }>('/leaves'),
      api.get<{ attendance: AttendanceRecord[] }>('/attendance'),
      api.get<{ taxSlabs: TaxSlab[] }>('/tax-slabs'),
    ])
      .then(([dashRes, payRes, lvRes, attRes, taxRes]) => {
        if (cancelled) return;
        setData(dashRes.data);
        setPayrolls(payRes.data.payrolls || []);
        setLeaves(lvRes.data.leaveRequests || []);
        setAttendance(attRes.data.attendance || []);
        setTaxSlabs(taxRes.data.taxSlabs || []);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(extractErrorMessage(err, 'Unable to load dashboard analytics'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const calendarEvents = useMemo<CalendarEventItem[]>(() => {
    const items: CalendarEventItem[] = [];

    for (const lv of leaves) {
      items.push({
        id: `leave-${lv.id}`,
        date: lv.start_date,
        endDate: lv.end_date,
        title: `${lv.first_name} ${lv.last_name} · ${lv.leave_type_name}`,
        subtitle: `${lv.status.toUpperCase()} · ${lv.total_days}d`,
        kind: 'leave',
      });
    }

    for (const att of attendance.slice(0, 40)) {
      items.push({
        id: `att-${att.id}`,
        date: att.attendance_date,
        title: `${att.first_name} ${att.last_name}`,
        subtitle: `${att.check_in || '--'} - ${att.check_out || '--'} · ${att.status}`,
        kind: 'attendance',
      });
    }

    // Group payroll cycles on the last day of their period month
    const periodSeen = new Set<string>();
    for (const p of payrolls) {
      const key = `${p.pay_year}-${String(p.pay_month).padStart(2, '0')}`;
      if (periodSeen.has(key)) continue;
      periodSeen.add(key);
      const lastDay = new Date(p.pay_year, p.pay_month, 0).getDate();
      items.push({
        id: `pay-${key}`,
        date: `${key}-${String(lastDay).padStart(2, '0')}`,
        title: `Payroll Cycle ${key}`,
        subtitle: `Status: ${p.status}`,
        kind: 'payroll',
      });
    }

    return items;
  }, [attendance, leaves, payrolls]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-12 lg:col-span-8">
          <div className="surface-card h-48 animate-pulse rounded-2xl sm:col-span-5" />
          <div className="surface-card h-48 animate-pulse rounded-2xl sm:col-span-7" />
          <div className="surface-card h-44 animate-pulse rounded-2xl sm:col-span-5" />
          <div className="surface-card h-44 animate-pulse rounded-2xl sm:col-span-7" />
          <div className="surface-card h-72 animate-pulse rounded-2xl sm:col-span-12" />
        </div>
        <div className="surface-card h-[540px] animate-pulse rounded-2xl lg:col-span-4" />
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

  const { kpis, monthlyTrend, deptBreakdown } = data;
  const activeRatio =
    kpis.totalEmployees > 0
      ? Math.round((kpis.activeEmployees / kpis.totalEmployees) * 100)
      : 0;
  const inactiveCount = Math.max(0, kpis.totalEmployees - kpis.activeEmployees);

  // SVG Donut ring metrics
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (activeRatio / 100) * circumference;

  const recentPayStubs = payrolls.slice(0, 3);
  const pendingLeaveItems = leaves.filter((l) => l.status === 'pending');

  const chartData =
    trendRange === '6m' ? monthlyTrend.slice(-6) : monthlyTrend;

  const handleExportTrend = () => {
    ExportTable.toCsv({
      filename: `salaryall-payroll-trend-${new Date().toISOString().slice(0, 10)}.csv`,
      columns: [
        { header: 'Period', accessor: (r) => r.period },
        { header: 'Headcount', accessor: (r) => r.headcount },
        { header: 'Gross Payroll', accessor: (r) => Number(r.gross).toFixed(2) },
        { header: 'Net Disbursed', accessor: (r) => Number(r.net).toFixed(2) },
        { header: 'Tax Withheld', accessor: (r) => Number(r.tax).toFixed(2) },
      ],
      rows: chartData,
    });
  };

  return (
    <div className="space-y-6">
      {/* Bento Grid matching reference layout with warm login-page palette */}
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        {/* Left/Center Bento Columns */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-12 lg:col-span-8">
          {/* 1. Active Workforce Donut Card */}
          <div className="surface-card flex flex-col items-center justify-between rounded-2xl p-5 sm:col-span-5">
            <div className="w-full text-center font-display text-sm font-semibold text-zinc-950">
              Active Staff
            </div>

            <div className="relative my-3 flex items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#FEE8E3"
                  strokeWidth="9"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#FF6B35"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-2xl font-bold text-zinc-950">
                  {kpis.activeEmployees}
                </span>
                <span className="text-[11px] font-medium text-zinc-500">
                  of {kpis.totalEmployees}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-4 text-xs text-zinc-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#FF6B35]" aria-hidden="true" />
                Active ({kpis.activeEmployees})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#FFB86A]" aria-hidden="true" />
                Inactive ({inactiveCount})
              </span>
            </div>
          </div>

          {/* 2. Payroll Stubs & Latest Net Disbursement Split Card */}
          <div className="surface-card relative flex overflow-hidden rounded-2xl sm:col-span-7">
            <div className="flex flex-1 flex-col justify-between p-5">
              <div>
                <h2 className="font-display text-sm font-semibold text-zinc-950">
                  Recent Payrolls
                </h2>
                <div className="mt-0.5 text-[11px] text-zinc-500">
                  {kpis.latestPeriod !== 'N/A' ? `Latest cycle ${kpis.latestPeriod}` : 'Pay Periods'}
                </div>

                <ul className="mt-3 space-y-2">
                  {recentPayStubs.length === 0 ? (
                    <li className="text-xs text-zinc-500">No payroll runs yet.</li>
                  ) : (
                    recentPayStubs.map((stub) => (
                      <li
                        key={stub.id}
                        className="flex items-center gap-2 text-xs font-medium text-zinc-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#FF6B35]" />
                        <span className="truncate">
                          {stub.pay_year}-{String(stub.pay_month).padStart(2, '0')} ·{' '}
                          {stub.first_name}
                        </span>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => onNavigateTab?.('payroll')}
                  className="whitespace-nowrap rounded-xl bg-[#FF6B35] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#FE6733]"
                >
                  View All
                </button>
              </div>
            </div>

            {/* Curved Accent Wedge */}
            <div className="relative flex w-44 shrink-0 flex-col items-center justify-center rounded-l-[56px] bg-gradient-to-br from-[#FF6B35] to-[#FFB86A] px-4 py-5 text-center text-white sm:w-48">
              <div className="text-[11px] font-medium text-white/90">Latest Net Payroll</div>
              <div className="font-mono mt-1 text-xl font-bold tracking-tight text-white">
                {formatMoney(kpis.latestNetPayroll)}
              </div>
              <button
                type="button"
                onClick={() => {
                  const withSlip = payrolls.find((p) => p.payslip_id);
                  if (withSlip?.payslip_id) {
                    setPreviewPayslipId(withSlip.payslip_id);
                  } else {
                    onNavigateTab?.('payroll');
                  }
                }}
                className="mt-2.5 text-xs font-semibold text-white underline-offset-2 hover:underline"
              >
                View Details
              </button>
            </div>
          </div>

          {/* 3. Pending Leave Approvals Accent Card */}
          <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#FF6B35] to-[#FE6733] p-5 text-white shadow-[0_12px_28px_-14px_rgba(255,107,53,0.55)] sm:col-span-5">
            <div>
              <h2 className="font-display text-sm font-semibold text-white">Leave Queue</h2>
              <p className="mt-0.5 text-xs text-white/90">
                {pendingLeaveItems.length > 0
                  ? `${pendingLeaveItems.length} request${pendingLeaveItems.length === 1 ? '' : 's'} awaiting review`
                  : 'All leave requests reviewed'}
              </p>
              <div className="mt-3 inline-flex rounded-lg bg-white/20 px-2.5 py-1 font-mono text-xs font-semibold text-white">
                {pendingLeaveItems[0]
                  ? `${pendingLeaveItems[0].first_name} · ${pendingLeaveItems[0].total_days}d`
                  : 'Queue Clear'}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <div className="font-mono text-2xl font-bold text-white">
                {kpis.pendingLeaves}
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab?.('attendance')}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#C94518] transition-transform hover:scale-105"
                aria-label="Review leave requests"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 4. Tax Brackets & Documents Card */}
          <div className="surface-card flex items-center justify-between gap-4 rounded-2xl p-5 sm:col-span-7">
            <div className="flex flex-1 flex-col justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-zinc-950">Tax Slabs</h2>
                <ul className="mt-3 space-y-1.5">
                  {taxSlabs.slice(0, 3).map((slab) => (
                    <li
                      key={slab.id}
                      className="flex items-center justify-between gap-2 text-xs text-zinc-700"
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#FF6B35]" />
                        <span className="truncate">{slab.slab_name}</span>
                      </span>
                      <span className="font-mono font-semibold text-zinc-950">
                        {Number(slab.tax_rate_percent)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => onNavigateTab?.('org')}
                  className="whitespace-nowrap rounded-xl bg-[#FF6B35] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#FE6733]"
                >
                  View All
                </button>
              </div>
            </div>

            {/* Warm Custom Inline SVG Document Graphic */}
            <div className="hidden shrink-0 sm:block" aria-hidden="true">
              <svg width="108" height="96" viewBox="0 0 108 96" fill="none">
                <rect x="8" y="14" width="52" height="66" rx="8" fill="#FAF8F5" stroke="#E5E2DC" />
                <rect x="24" y="6" width="54" height="72" rx="8" fill="#FFFFFF" stroke="#E5E2DC" />
                <rect x="34" y="18" width="26" height="5" rx="2.5" fill="#FFB86A" />
                <rect x="34" y="29" width="34" height="4" rx="2" fill="#E5E2DC" />
                <rect x="34" y="38" width="30" height="4" rx="2" fill="#E5E2DC" />
                <rect x="34" y="51" width="34" height="16" rx="4" fill="#FEE8E3" />
                <text
                  x="51"
                  y="62"
                  textAnchor="middle"
                  fill="#C94518"
                  fontSize="9"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  TAX
                </text>
                <circle cx="88" cy="24" r="10" fill="#FFB86A" />
                <path
                  d="M84 24.5L87 27.5L93 21.5"
                  stroke="#18181B"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* 5. Payroll Trend Smooth Area Chart */}
          <div className="surface-card rounded-2xl p-5 sm:col-span-12">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-zinc-950">
                  Monthly Payroll Trend
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Gross compensation and net disbursement curve
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={trendRange}
                  onChange={(e) => setTrendRange(e.target.value as 'all' | '6m')}
                  aria-label="Filter payroll trend range"
                  className="input-modern rounded-xl px-3 py-1.5 text-xs font-medium"
                >
                  <option value="all">All Cycles</option>
                  <option value="6m">Last 6 Months</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportTrend}
                  disabled={chartData.length === 0}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CDCED1] bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAF8F5] disabled:opacity-50"
                  title="Download trend CSV"
                >
                  <Download className="h-3.5 w-3.5 text-[#FF6B35]" />
                  Export
                </button>
              </div>
            </div>

            <div className="mt-4 h-64 w-full">
              {chartData.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 rounded-xl bg-[#FAF8F5] text-center">
                  <p className="text-sm text-zinc-500">
                    Generate a payroll run to view monthly trends.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTab?.('payroll')}
                    className="whitespace-nowrap rounded-xl bg-[#FF6B35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FE6733]"
                  >
                    Go to Payroll Cycle
                  </button>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="coralAreaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#FF6B35" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#FFB86A" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECE8E1" vertical={false} />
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
                    <Area
                      type="monotone"
                      dataKey="gross"
                      name="Gross Payroll"
                      stroke="#18181B"
                      strokeWidth={2}
                      fill="none"
                      dot={{ r: 3, fill: '#18181B' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="net"
                      name="Net Disbursed"
                      stroke="#FF6B35"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#coralAreaFill)"
                      dot={{ r: 4, fill: '#FF6B35', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Right Tall Panel: Interactive Calendar & Day Schedule */}
        <div className="lg:col-span-4">
          <DashboardCalendarPanel
            events={calendarEvents}
            actionLabel="Manage Attendance & Leaves"
            onActionClick={() => onNavigateTab?.('attendance')}
          />
        </div>
      </div>

      {/* Department Commitment Strip */}
      <div className="surface-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-zinc-950">
              Department Monthly Commitment
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Active base + allowance run-rate by department
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab?.('org')}
            className="text-xs font-semibold text-[#C94518] hover:underline"
          >
            Manage Departments
          </button>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {deptBreakdown.map((dept) => (
            <div
              key={dept.department}
              className="rounded-xl bg-[#FAF8F5] px-4 py-3"
            >
              <div className="truncate text-xs font-semibold text-zinc-950">
                {dept.department}
              </div>
              <div className="font-mono mt-1 text-base font-bold text-[#C94518]">
                {formatMoney(dept.monthlyCommitment)}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-500">
                {dept.headcount} active staff
              </div>
            </div>
          ))}
        </div>
      </div>

      <PayslipModal payslipId={previewPayslipId} onClose={() => setPreviewPayslipId(null)} />
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Plus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { ExportTable } from '../../services/exportTable';
import {
  AttendanceRecord,
  EmployeeRecord,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  PayslipDetail,
} from '../../types/api';
import {
  CalendarEventItem,
  DashboardCalendarPanel,
} from '../../components/DashboardCalendarPanel';
import { PayslipModal } from '../../components/PayslipModal';
import { StatusBadge } from '../../components/StatusBadge';

interface EmployeePortalPageProps {
  activeTab: string;
  onNavigateTab?: (tabId: string) => void;
}

export const EmployeePortalPage: React.FC<EmployeePortalPageProps> = ({
  activeTab,
  onNavigateTab,
}) => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<EmployeeRecord | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [payslips, setPayslips] = useState<PayslipDetail[]>([]);
  const [trendRange, setTrendRange] = useState<'all' | '6m'>('all');
  const [previewPayslipId, setPreviewPayslipId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [leaveForm, setLeaveForm] = useState({
    leaveTypeId: '1',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    totalDays: '1',
    reason: '',
  });

  const loadSelfData = useCallback(async () => {
    try {
      const [attRes, metaRes, lvRes, psRes] = await Promise.all([
        api.get<{ attendance: AttendanceRecord[] }>('/attendance'),
        api.get<{ leaveTypes: LeaveType[]; balances: LeaveBalance[] }>('/leaves/meta'),
        api.get<{ leaveRequests: LeaveRequest[] }>('/leaves'),
        api.get<{ payslips: PayslipDetail[] }>('/payslips'),
      ]);
      setAttendance(attRes.data.attendance || []);
      setLeaveTypes(metaRes.data.leaveTypes || []);
      setBalances(metaRes.data.balances || []);
      setLeaves(lvRes.data.leaveRequests || []);
      setPayslips(psRes.data.payslips || []);

      if (user?.employeeId) {
        const empRes = await api.get<{ employee: EmployeeRecord }>(
          `/employees/${user.employeeId}`
        );
        setProfile(empRes.data.employee);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, [user?.employeeId]);

  useEffect(() => {
    loadSelfData();
  }, [loadSelfData]);

  const handleSelfCheckIn = async () => {
    setError('');
    setNotice('');
    try {
      const now = new Date();
      await api.post('/attendance', {
        attendanceDate: now.toISOString().slice(0, 10),
        checkIn: now.toTimeString().slice(0, 8),
        status: 'present',
      });
      setNotice('Checked in for today.');
      await loadSelfData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/leaves', {
        leaveTypeId: Number(leaveForm.leaveTypeId),
        startDate: leaveForm.startDate,
        endDate: leaveForm.endDate,
        totalDays: Number(leaveForm.totalDays),
        reason: leaveForm.reason,
      });
      setLeaveForm((p) => ({ ...p, reason: '' }));
      setNotice('Leave application submitted.');
      await loadSelfData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleCancelLeave = async (id: number) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/leaves/${id}/cancel`);
      setNotice('Leave request cancelled.');
      await loadSelfData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const calendarEvents = useMemo<CalendarEventItem[]>(() => {
    const items: CalendarEventItem[] = [];

    for (const lv of leaves) {
      items.push({
        id: `emp-leave-${lv.id}`,
        date: lv.start_date,
        endDate: lv.end_date,
        title: lv.leave_type_name,
        subtitle: `${lv.status.toUpperCase()} · ${lv.total_days}d`,
        kind: 'leave',
      });
    }

    for (const att of attendance.slice(0, 40)) {
      items.push({
        id: `emp-att-${att.id}`,
        date: att.attendance_date,
        title: `Attendance · ${att.status}`,
        subtitle: `${att.check_in || '--'} - ${att.check_out || '--'}`,
        kind: 'attendance',
      });
    }

    for (const ps of payslips) {
      const key = `${ps.pay_year}-${String(ps.pay_month).padStart(2, '0')}`;
      const lastDay = new Date(ps.pay_year, ps.pay_month, 0).getDate();
      items.push({
        id: `emp-pay-${ps.payslip_id}`,
        date: `${key}-${String(lastDay).padStart(2, '0')}`,
        title: `Payslip ${ps.payslip_number}`,
        subtitle: `Net ${formatMoney(ps.net_salary)}`,
        kind: 'payroll',
      });
    }

    return items;
  }, [attendance, leaves, payslips]);

  // Leave balance donut calculations
  const totalAllocated = balances.reduce((acc, b) => acc + Number(b.allocated_days || 0), 0);
  const totalUsed = balances.reduce((acc, b) => acc + Number(b.used_days || 0), 0);
  const remainingDays = Math.max(0, totalAllocated - totalUsed);
  const availableRatio =
    totalAllocated > 0 ? Math.min(100, Math.round((remainingDays / totalAllocated) * 100)) : 0;

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (availableRatio / 100) * circumference;

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayAttendance = attendance.find((a) => a.attendance_date === todayStr);

  const historyRows = useMemo(() => {
    const ordered = [...payslips]
      .sort((a, b) =>
        a.pay_year !== b.pay_year ? a.pay_year - b.pay_year : a.pay_month - b.pay_month
      )
      .map((ps) => ({
        period: `${ps.pay_year}-${String(ps.pay_month).padStart(2, '0')}`,
        gross: Number(ps.gross_salary),
        net: Number(ps.net_salary),
        tax: Number(ps.tax_deduction),
      }));
    return trendRange === '6m' ? ordered.slice(-6) : ordered;
  }, [payslips, trendRange]);

  const handleExportCompensation = () => {
    ExportTable.toCsv({
      filename: `my-compensation-${new Date().toISOString().slice(0, 10)}.csv`,
      columns: [
        { header: 'Period', accessor: (r) => r.period },
        { header: 'Gross Salary', accessor: (r) => r.gross.toFixed(2) },
        { header: 'Net Pay', accessor: (r) => r.net.toFixed(2) },
        { header: 'Tax Deducted', accessor: (r) => r.tax.toFixed(2) },
      ],
      rows: historyRows,
    });
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {/* Bento Dashboard Overview */}
      {activeTab === 'dashboard' && (
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-12 lg:col-span-8">
            {/* 1. Leave Balance Donut Card */}
            <div className="surface-card flex flex-col items-center justify-between rounded-2xl p-5 sm:col-span-5">
              <div className="w-full text-center font-display text-sm font-semibold text-zinc-950">
                Leave Balance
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
                    {remainingDays}
                  </span>
                  <span className="text-[11px] font-medium text-zinc-500">
                    of {totalAllocated}d
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-center gap-4 text-xs text-zinc-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#FF6B35]" aria-hidden="true" />
                  Available ({remainingDays}d)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#FFB86A]" aria-hidden="true" />
                  Used ({totalUsed}d)
                </span>
              </div>
            </div>

            {/* 2. My Pay Stubs Split Wedge Card */}
            <div className="surface-card relative flex overflow-hidden rounded-2xl sm:col-span-7">
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <h2 className="font-display text-sm font-semibold text-zinc-950">
                    My Pay Stubs
                  </h2>
                  <div className="mt-0.5 text-[11px] text-zinc-500">Pay Periods</div>

                  <ul className="mt-3 space-y-2">
                    {payslips.length === 0 ? (
                      <li className="text-xs text-zinc-500">No finalized payslips yet.</li>
                    ) : (
                      payslips.slice(0, 3).map((ps) => (
                        <li
                          key={ps.payslip_id}
                          className="flex items-center gap-2 text-xs font-medium text-zinc-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#FF6B35]" />
                          <span className="truncate font-mono">
                            {ps.pay_year}-{String(ps.pay_month).padStart(2, '0')} ·{' '}
                            {formatMoney(ps.net_salary)}
                          </span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => onNavigateTab?.('payslips')}
                    className="whitespace-nowrap rounded-xl bg-[#FF6B35] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#FE6733]"
                  >
                    View All
                  </button>
                </div>
              </div>

              <div className="relative flex w-44 shrink-0 flex-col items-center justify-center rounded-l-[56px] bg-gradient-to-br from-[#FF6B35] to-[#FFB86A] px-4 py-5 text-center text-white sm:w-48">
                <div className="text-[11px] font-medium text-white/90">Latest Net Pay</div>
                <div className="font-mono mt-1 text-xl font-bold tracking-tight text-white">
                  {payslips[0] ? formatMoney(payslips[0].net_salary) : '$0.00'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (payslips[0]?.payslip_id) {
                      setPreviewPayslipId(payslips[0].payslip_id);
                    } else {
                      onNavigateTab?.('payslips');
                    }
                  }}
                  className="mt-2.5 text-xs font-semibold text-white underline-offset-2 hover:underline"
                >
                  View Details
                </button>
              </div>
            </div>

            {/* 3. Today's Attendance Action Accent Card */}
            <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#FF6B35] to-[#FE6733] p-5 text-white shadow-[0_12px_28px_-14px_rgba(255,107,53,0.55)] sm:col-span-5">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Today&apos;s Attendance
                </h2>
                <p className="mt-0.5 text-xs text-white/90">
                  {todayAttendance
                    ? `Checked in at ${todayAttendance.check_in || '--'}`
                    : 'Not checked in for today'}
                </p>
                <div className="mt-3 inline-flex rounded-lg bg-white/20 px-2.5 py-1 font-mono text-xs font-semibold text-white">
                  {profile ? profile.department_name : todayStr}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                {todayAttendance ? (
                  <>
                    <span className="font-mono text-sm font-semibold capitalize text-white">
                      {todayAttendance.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateTab?.('attendance')}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#C94518] transition-transform hover:scale-105"
                      aria-label="Open attendance history"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-xs font-medium text-white/90">Ready to log</span>
                    <button
                      type="button"
                      onClick={handleSelfCheckIn}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#C94518] transition-transform hover:scale-105"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Check In
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 4. Payslip Documents Card */}
            <div className="surface-card flex items-center justify-between gap-4 rounded-2xl p-5 sm:col-span-7">
              <div className="flex flex-1 flex-col justify-between">
                <div>
                  <h2 className="font-display text-sm font-semibold text-zinc-950">
                    Payslip Documents
                  </h2>
                  <ul className="mt-3 space-y-1.5">
                    {payslips.length === 0 ? (
                      <li className="text-xs text-zinc-500">No PDF slips available yet.</li>
                    ) : (
                      payslips.slice(0, 3).map((ps) => (
                        <li key={ps.payslip_id}>
                          <button
                            type="button"
                            onClick={() => setPreviewPayslipId(ps.payslip_id)}
                            className="flex w-full items-center justify-between gap-2 text-left text-xs text-zinc-700 hover:text-[#C94518]"
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-[#FF6B35]" />
                              <span className="truncate font-mono">{ps.payslip_number}</span>
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-zinc-500">
                              {String(ps.pay_month).padStart(2, '0')}/{ps.pay_year}
                            </span>
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => onNavigateTab?.('payslips')}
                    className="whitespace-nowrap rounded-xl bg-[#FF6B35] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#FE6733]"
                  >
                    View All
                  </button>
                </div>
              </div>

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
                    PDF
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

            {/* 5. Compensation History Area Chart */}
            <div className="surface-card rounded-2xl p-5 sm:col-span-12">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-zinc-950">
                    Compensation History
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Monthly gross earnings and net take-home pay
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={trendRange}
                    onChange={(e) => setTrendRange(e.target.value as 'all' | '6m')}
                    aria-label="Filter compensation history range"
                    className="input-modern rounded-xl px-3 py-1.5 text-xs font-medium"
                  >
                    <option value="all">All Cycles</option>
                    <option value="6m">Last 6 Months</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportCompensation}
                    disabled={historyRows.length === 0}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CDCED1] bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-[#FAF8F5] disabled:opacity-50"
                    title="Download compensation CSV"
                  >
                    <Download className="h-3.5 w-3.5 text-[#FF6B35]" />
                    Export
                  </button>
                </div>
              </div>

              <div className="mt-4 h-64 w-full">
                {historyRows.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 rounded-xl bg-[#FAF8F5] text-center">
                    <p className="text-sm text-zinc-500">
                      Finalized payslips will appear here once payroll runs are completed.
                    </p>
                    {profile && (
                      <span className="font-mono text-xs font-semibold text-[#C94518]">
                        Base Salary: {formatMoney(profile.basic_salary)}
                      </span>
                    )}
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={historyRows}>
                      <defs>
                        <linearGradient id="empCoralFill" x1="0" y1="0" x2="0" y2="1">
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
                        name="Gross Salary"
                        stroke="#18181B"
                        strokeWidth={2}
                        fill="none"
                        dot={{ r: 3, fill: '#18181B' }}
                      />
                      <Area
                        type="monotone"
                        dataKey="net"
                        name="Net Pay"
                        stroke="#FF6B35"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#empCoralFill)"
                        dot={{ r: 4, fill: '#FF6B35', stroke: '#FFFFFF', strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Right Tall Interactive Calendar Panel */}
          <div className="lg:col-span-4">
            <DashboardCalendarPanel
              events={calendarEvents}
              actionLabel="Request Leave"
              onActionClick={() => onNavigateTab?.('leaves')}
            />
          </div>
        </div>
      )}

      {/* Profile View */}
      {activeTab === 'profile' && profile && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-xs font-medium text-zinc-500">Current Basic Salary</div>
              <div className="font-mono mt-2 text-2xl font-semibold text-zinc-950">
                {formatMoney(profile.basic_salary)}
              </div>
              <div className="mt-1 text-xs text-zinc-500">
                {profile.department_name} · {profile.designation_title}
              </div>
            </div>
            <div className="surface-card rounded-2xl bg-gradient-to-br from-white to-[#FFF8F2] p-5">
              <div className="text-xs font-medium text-zinc-600">Latest Net Payslip</div>
              <div className="font-mono mt-2 text-2xl font-semibold text-[#C94518]">
                {payslips[0] ? formatMoney(payslips[0].net_salary) : '$0.00'}
              </div>
              <div className="mt-1 text-xs text-zinc-500">
                {payslips[0]
                  ? `${payslips[0].payslip_number} (${payslips[0].pay_month}/${payslips[0].pay_year})`
                  : 'No finalized payslips yet'}
              </div>
            </div>
            <div className="surface-card rounded-2xl p-5">
              <div className="text-xs font-medium text-zinc-500">Leave Remaining</div>
              <div className="font-mono mt-2 text-2xl font-semibold text-zinc-950">
                {`${remainingDays}d`}
              </div>
              <div className="mt-1 text-xs text-zinc-500">
                {profile.employee_code} · Bank {profile.bank_account_number || 'Direct Deposit'}
              </div>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-6">
            <h2 className="font-display text-sm font-semibold text-zinc-950">
              Employment &amp; Compensation Details
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl bg-[#FAF8F5] px-4 py-3">
                <dt className="text-zinc-500">Full Name</dt>
                <dd className="mt-1 font-semibold text-zinc-950">
                  {profile.first_name} {profile.last_name}
                </dd>
              </div>
              <div className="rounded-xl bg-[#FAF8F5] px-4 py-3">
                <dt className="text-zinc-500">Work Email</dt>
                <dd className="mt-1 font-medium text-zinc-950">{profile.email}</dd>
              </div>
              <div className="rounded-xl bg-[#FAF8F5] px-4 py-3">
                <dt className="text-zinc-500">Phone</dt>
                <dd className="mt-1 font-mono text-zinc-950">{profile.phone || '—'}</dd>
              </div>
              <div className="rounded-xl bg-[#FAF8F5] px-4 py-3">
                <dt className="text-zinc-500">Hire Date</dt>
                <dd className="mt-1 font-mono text-zinc-950">{profile.hire_date}</dd>
              </div>
              <div className="rounded-xl bg-[#FAF8F5] px-4 py-3">
                <dt className="text-zinc-500">Bank &amp; Account</dt>
                <dd className="mt-1 font-mono text-zinc-950">
                  {profile.bank_name || 'Bank'} · {profile.bank_account_number || 'Direct Deposit'}
                </dd>
              </div>
              <div className="rounded-xl bg-[#FAF8F5] px-4 py-3">
                <dt className="text-zinc-500">Total Monthly Allowances</dt>
                <dd className="mt-1 font-mono font-semibold text-[#C94518]">
                  {formatMoney(
                    Number(profile.housing_allowance || 0) +
                      Number(profile.transport_allowance || 0) +
                      Number(profile.medical_allowance || 0) +
                      Number(profile.other_allowances || 0)
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Attendance Tab */}
      {activeTab === 'attendance' && (
        <div className="surface-card overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-[#E5E2DC] px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-zinc-950">
              My Attendance History
            </h2>
            <button
              type="button"
              onClick={handleSelfCheckIn}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#FF6B35] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#FE6733]"
            >
              <Clock className="h-3.5 w-3.5" />
              Check In Today
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#FAF8F5] text-xs font-medium text-zinc-500">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Check In</th>
                  <th className="px-4 py-2.5">Check Out</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE8E1]">
                {attendance.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-6 text-center text-xs text-zinc-500">
                      No attendance records found.
                    </td>
                  </tr>
                ) : (
                  attendance.map((a) => (
                    <tr key={a.id} className="transition-colors hover:bg-[#FFF8F2]/60">
                      <td className="font-mono px-5 py-2.5 text-xs text-zinc-700">
                        {a.attendance_date}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-xs text-zinc-600">
                        {a.check_in || '--'}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-xs text-zinc-600">
                        {a.check_out || '--'}
                      </td>
                      <td className="px-5 py-2.5">
                        <StatusBadge status={a.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Leaves Tab */}
      {activeTab === 'leaves' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleApplyLeave}
            className="surface-card space-y-3 rounded-2xl p-5 lg:col-span-4"
          >
            <h2 className="font-display text-sm font-semibold text-zinc-950">Request Leave</h2>
            <div>
              <label className="mb-1 block text-xs text-zinc-600">Leave Type</label>
              <select
                value={leaveForm.leaveTypeId}
                onChange={(e) => setLeaveForm({ ...leaveForm, leaveTypeId: e.target.value })}
                className="input-modern w-full rounded-xl px-3 py-2 text-xs"
              >
                {leaveTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs text-zinc-600">Start</label>
                <input
                  type="date"
                  value={leaveForm.startDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-600">End</label>
                <input
                  type="date"
                  value={leaveForm.endDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-600">Total Days</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={leaveForm.totalDays}
                onChange={(e) => setLeaveForm({ ...leaveForm, totalDays: e.target.value })}
                className="input-modern font-mono w-full rounded-xl px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-600">Reason</label>
              <textarea
                required
                rows={2}
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                className="input-modern w-full rounded-xl px-3 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#FF6B35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FE6733]"
            >
              <Plus className="h-3.5 w-3.5" />
              Submit Leave Request
            </button>
          </form>

          <div className="surface-card overflow-hidden rounded-2xl lg:col-span-8">
            <div className="border-b border-[#E5E2DC] px-5 py-4">
              <h2 className="font-display text-sm font-semibold text-zinc-950">
                My Leave Applications
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E2DC] bg-[#FAF8F5] text-xs font-medium text-zinc-500">
                    <th className="px-5 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Dates</th>
                    <th className="px-4 py-2.5 text-right">Days</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE8E1]">
                  {leaves.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-xs text-zinc-500">
                        No leave applications submitted yet.
                      </td>
                    </tr>
                  ) : (
                    leaves.map((lv) => (
                      <tr key={lv.id} className="transition-colors hover:bg-[#FFF8F2]/60">
                        <td className="px-5 py-2.5 text-xs font-medium text-zinc-950">
                          {lv.leave_type_name}
                        </td>
                        <td className="font-mono px-4 py-2.5 text-xs text-zinc-600">
                          {lv.start_date} → {lv.end_date}
                        </td>
                        <td className="font-mono px-4 py-2.5 text-right text-xs text-zinc-800">
                          {lv.total_days}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={lv.status} />
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          {lv.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleCancelLeave(lv.id)}
                              className="text-xs font-medium text-red-700 hover:underline"
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Payslips Tab */}
      {activeTab === 'payslips' && (
        <div className="surface-card overflow-hidden rounded-2xl">
          <div className="border-b border-[#E5E2DC] px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-zinc-950">
              My Finalized Payslips
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#FAF8F5] text-xs font-medium text-zinc-500">
                  <th className="px-5 py-2.5">Payslip #</th>
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-4 py-2.5 text-right">Gross</th>
                  <th className="px-4 py-2.5 text-right">Net Pay</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE8E1]">
                {payslips.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-6 text-center text-xs text-zinc-500">
                      No payslips available yet.
                    </td>
                  </tr>
                ) : (
                  payslips.map((ps) => (
                    <tr key={ps.payslip_id} className="transition-colors hover:bg-[#FFF8F2]/60">
                      <td className="font-mono px-5 py-2.5 text-xs font-medium text-zinc-950">
                        {ps.payslip_number}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-xs text-zinc-600">
                        {String(ps.pay_month).padStart(2, '0')}/{ps.pay_year}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-right text-xs text-zinc-700">
                        {formatMoney(ps.gross_salary)}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-right text-xs font-semibold text-[#C94518]">
                        {formatMoney(ps.net_salary)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={ps.status} />
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewPayslipId(ps.payslip_id)}
                          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#C94518] hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          View &amp; Download PDF
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PayslipModal payslipId={previewPayslipId} onClose={() => setPreviewPayslipId(null)} />
    </div>
  );
};

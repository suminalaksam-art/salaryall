import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Coins,
  CreditCard,
  FileText,
  Landmark,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import {
  AttendanceRecord,
  EmployeeRecord,
  EmployeeSalaryStatus,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  NotificationRecord,
  PaymentRecord,
  PayslipDetail,
} from '../../types/api';
import { PayslipModal } from '../../components/PayslipModal';
import { StatusBadge } from '../../components/StatusBadge';
import { useLanguage } from '../../context/LanguageContext';
import { formatBsAdPeriod } from '../../utils/nepaliCalendar';
import { maskBankAccountNumber } from '../../utils/bankMask';

interface SalaryRevision {
  id: number;
  basic_salary: number;
  housing_allowance: number;
  transport_allowance: number;
  medical_allowance: number;
  other_allowances: number;
  provident_fund_percent: number;
  effective_from: string;
  is_current: number;
  previous_basic_salary?: number | null;
  previous_allowances_total?: number | null;
  updated_by_email?: string | null;
  updated_by_name?: string | null;
  change_remarks?: string | null;
}

interface EmployeePortalPageProps {
  activeTab: string;
  onNavigateTab?: (tabId: string) => void;
}

export const EmployeePortalPage: React.FC<EmployeePortalPageProps> = ({
  activeTab,
  onNavigateTab,
}) => {
  const { user } = useAuth();
  const { language, setLanguage, dateFormat, setDateFormat, t } = useLanguage();
  const [profile, setProfile] = useState<EmployeeRecord | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [payslips, setPayslips] = useState<PayslipDetail[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [salaryStatuses, setSalaryStatuses] = useState<EmployeeSalaryStatus[]>([]);
  const [salaryHistory, setSalaryHistory] = useState<SalaryRevision[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [changingPwd, setChangingPwd] = useState(false);

  const [yearFilter, setYearFilter] = useState('all');
  const [searchPayslip, setSearchPayslip] = useState('');
  const [selectedPayslipId, setSelectedPayslipId] = useState<number | null>(null);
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
      const [attRes, metaRes, lvRes, psRes, payRes, salRes, notifRes, disRes] = await Promise.all([
        api.get<{ attendance: AttendanceRecord[] }>('/attendance'),
        api.get<{ leaveTypes: LeaveType[]; balances: LeaveBalance[] }>('/leaves/meta'),
        api.get<{ leaveRequests: LeaveRequest[] }>('/leaves'),
        api.get<{ payslips: PayslipDetail[] }>('/payslips'),
        api.get<{ payments: PaymentRecord[] }>('/payments'),
        api.get<{ salaryStructures: SalaryRevision[] }>('/salary-structures'),
        api.get<{ notifications: NotificationRecord[] }>('/notifications?limit=15'),
        api.get<{ salaryStatuses?: EmployeeSalaryStatus[] }>('/disbursements'),
      ]);
      const slipList = psRes.data.payslips || [];
      setAttendance(attRes.data.attendance || []);
      setLeaveTypes(metaRes.data.leaveTypes || []);
      setBalances(metaRes.data.balances || []);
      setLeaves(lvRes.data.leaveRequests || []);
      setPayslips(slipList);
      setPayments(payRes.data.payments || []);
      setSalaryStatuses(disRes.data.salaryStatuses || []);
      setSalaryHistory(salRes.data.salaryStructures || []);
      setNotifications(notifRes.data.notifications || []);
      setSelectedPayslipId((prev) => {
        if (prev && slipList.some((p) => p.payslip_id === prev)) return prev;
        return slipList[0]?.payslip_id ?? null;
      });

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
    void loadSelfData();
  }, [loadSelfData, activeTab]);

  useEffect(() => {
    const onFocus = () => void loadSelfData();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadSelfData();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setChangingPwd(true);
    try {
      await api.put('/auth/change-password', {
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword,
      });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setNotice('Password updated successfully.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update password'));
    } finally {
      setChangingPwd(false);
    }
  };

  const totalAllocated = balances.reduce((acc, b) => acc + Number(b.allocated_days || 0), 0);
  const totalUsed = balances.reduce((acc, b) => acc + Number(b.used_days || 0), 0);
  const remainingDays = Math.max(0, totalAllocated - totalUsed);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayAttendance = attendance.find((a) => a.attendance_date === todayStr);

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(payslips.map((p) => String(p.pay_year))));
    return years.sort((a, b) => Number(b) - Number(a));
  }, [payslips]);

  const filteredPayslips = useMemo(() => {
    const q = searchPayslip.trim().toLowerCase();
    return payslips.filter((ps) => {
      if (yearFilter !== 'all' && String(ps.pay_year) !== yearFilter) return false;
      if (q) {
        const period = `${ps.pay_year}-${String(ps.pay_month).padStart(2, '0')}`;
        if (!ps.payslip_number.toLowerCase().includes(q) && !period.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [payslips, yearFilter, searchPayslip]);

  const selectedSlip = useMemo(() => {
    return (
      filteredPayslips.find((p) => p.payslip_id === selectedPayslipId) ||
      filteredPayslips[0] ||
      payslips[0] ||
      null
    );
  }, [filteredPayslips, payslips, selectedPayslipId]);

  const slipTax = Number(selectedSlip?.tax_deduction || 0);
  const slipLop = Number(selectedSlip?.unpaid_leave_deduction || 0);
  const slipOtherDed = Number(selectedSlip?.other_deductions || 0);

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#047857]">
          {notice}
        </div>
      )}

      {activeTab === 'dashboard' && notifications.length > 0 && (
        <div className="surface-card rounded-2xl p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-[#0F172A]">
              Recent Updates from Administration
            </h2>
            <span className="text-[11px] font-semibold text-[#047857]">
              {notifications.filter((n) => Number(n.is_read) === 0).length} unread
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {notifications.slice(0, 3).map((n) => {
              const targetMap: Record<string, string> = {
                leave: 'leaves',
                attendance: 'attendance',
                salary: 'salary',
                payslip: 'payslips',
                payment: 'payments',
                profile: 'profile',
              };
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onNavigateTab?.(targetMap[n.category] || 'dashboard')}
                  className={`rounded-xl border p-3 text-left text-xs transition-colors hover:border-[#A7F3D0] hover:bg-[#ECFDF5]/60 ${
                    Number(n.is_read) === 0
                      ? 'border-[#A7F3D0] bg-[#ECFDF5]/40'
                      : 'border-[#E2E8F0] bg-[#F8FAFC]'
                  }`}
                >
                  <div className="font-semibold text-[#0F172A]">{n.title}</div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{n.message}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          <div className="space-y-5 xl:col-span-8">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="surface-card flex items-start gap-3.5 rounded-2xl px-4 py-4">
                <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
                  <Wallet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-600">Basic Salary</div>
                  <div className="font-mono mt-0.5 truncate text-xl font-bold text-[#0F172A]">
                    {profile ? formatMoney(profile.basic_salary) : 'NPR 0'}
                  </div>
                  <div className="mt-1 truncate text-[11px] text-slate-500">
                    {profile ? profile.department_name : 'Monthly base'}
                  </div>
                </div>
              </div>

              <div className="surface-card flex items-start gap-3.5 rounded-2xl px-4 py-4">
                <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
                  <Coins className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-600">Latest Net Pay</div>
                  <div className="font-mono mt-0.5 truncate text-xl font-bold text-[#047857]">
                    {payslips[0] ? formatMoney(payslips[0].net_salary) : 'NPR 0'}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-[#047857]">
                    {payslips[0] ? payslips[0].payslip_number : 'No payslip yet'}
                  </div>
                </div>
              </div>

              <div className="surface-card flex items-start gap-3.5 rounded-2xl px-4 py-4">
                <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-600">Leave Balance</div>
                  <div className="font-mono mt-0.5 text-2xl font-bold text-[#0F172A]">
                    {remainingDays}d
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    of {totalAllocated} days allocated
                  </div>
                </div>
              </div>
            </div>

            {filteredPayslips.length === 0 ? (
              <div className="surface-card flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center">
                <p className="font-display text-base font-bold text-[#0F172A]">
                  No finalized payslips available yet
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Once payroll cycles are finalized by HR, your monthly payslip cards will appear
                  here.
                </p>
                <div className="mt-4 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigateTab?.('leaves')}
                    className="whitespace-nowrap rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
                  >
                    Request Leave
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab?.('profile')}
                    className="whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-[#F8FAFC]"
                  >
                    View Compensation
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredPayslips.map((ps) => {
                  const isSelected = selectedSlip?.payslip_id === ps.payslip_id;
                  const periodLabel = new Date(ps.pay_year, ps.pay_month - 1, 1).toLocaleString(
                    'en-US',
                    { month: 'long', year: 'numeric' }
                  );
                  return (
                    <div
                      key={ps.payslip_id}
                      onClick={() => setSelectedPayslipId(ps.payslip_id)}
                      className={`surface-card cursor-pointer rounded-2xl p-5 transition-all ${
                        isSelected
                          ? 'border-[#10B981] ring-2 ring-[#A7F3D0]'
                          : 'hover:border-[#A7F3D0]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 font-mono text-[11px] font-bold text-[#047857]">
                          {ps.payslip_number}
                        </span>
                        <StatusBadge status={ps.status} />
                      </div>

                      <div className="mt-3.5 flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                        <Calendar className="h-4 w-4 text-[#34D399]" />
                        <span>{periodLabel}</span>
                      </div>

                      <div className="mt-3 space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600">
                            Gross:{' '}
                            <strong className="font-mono text-[#0F172A]">
                              {formatMoney(ps.gross_salary)}
                            </strong>
                          </span>
                          <span className="text-slate-600">
                            Tax:{' '}
                            <strong className="font-mono text-[#0F172A]">
                              {formatMoney(ps.tax_deduction)}
                            </strong>
                          </span>
                        </div>
                        <div className="flex items-center justify-center gap-1.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1.5 text-[#047857]">
                          <span>Net Pay:</span>
                          <strong className="font-mono font-bold">
                            {formatMoney(ps.net_salary)}
                          </strong>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">{ps.department_name}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewPayslipId(ps.payslip_id);
                          }}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#047857] hover:bg-[#A7F3D0]/50"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                          View PDF
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="surface-card overflow-hidden rounded-2xl xl:col-span-4">
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-3.5 text-white">
              <h2 className="font-display text-sm font-bold tracking-wide uppercase">
                MY PAYSLIP SUMMARY
              </h2>
              {todayAttendance ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#A7F3D0]">
                  <Check className="h-3 w-3" />
                  Checked In
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleSelfCheckIn}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#059669]"
                >
                  <Clock className="h-3 w-3" />
                  Check In
                </button>
              )}
            </div>

            <div className="space-y-3.5 p-4">
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  aria-label="Filter payslips by year"
                  className="input-modern w-full rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">All Years</option>
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchPayslip}
                    onChange={(e) => setSearchPayslip(e.target.value)}
                    placeholder="Payslip #..."
                    aria-label="Search payslips"
                    className="input-modern font-mono w-full rounded-xl py-2 pl-8 pr-2.5 text-xs"
                  />
                </div>
              </div>

              {!selectedSlip ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Select a finalized payslip to view itemized earnings and deductions.
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5">
                    <div>
                      <span className="block text-xs font-semibold text-[#0F172A]">
                        Payslip Reference
                      </span>
                      <span className="text-[11px] text-slate-600">
                        {formatBsAdPeriod(
                          selectedSlip.pay_year,
                          selectedSlip.pay_month,
                          selectedSlip.bs_year,
                          selectedSlip.bs_month
                        )}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#047857]">
                      {selectedSlip.payslip_number}
                    </span>
                  </div>

                  <div className="space-y-2 pt-1 text-xs">
                    <div className="font-display text-xs font-bold text-[#0F172A]">
                      Earnings Summary
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Basic Salary</span>
                      <span className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(selectedSlip.basic_salary)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Allowances</span>
                      <span className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(selectedSlip.total_allowances)}
                      </span>
                    </div>
                    {Number(selectedSlip.overtime_hours || 0) > 0 ? (
                      <>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>
                            Overtime ({Number(selectedSlip.overtime_hours).toFixed(1)}h @{' '}
                            {formatMoney(selectedSlip.overtime_hourly_rate || 0)}/hr)
                          </span>
                          <span className="font-mono font-medium text-[#0F172A]">
                            {formatMoney(selectedSlip.overtime_pay)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Bonuses</span>
                          <span className="font-mono font-medium text-[#0F172A]">
                            {formatMoney(selectedSlip.total_bonuses)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Overtime &amp; Bonuses</span>
                        <span className="font-mono font-medium text-[#0F172A]">
                          {formatMoney(
                            Number(selectedSlip.overtime_pay || 0) +
                              Number(selectedSlip.total_bonuses || 0)
                          )}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2 font-bold text-[#0F172A]">
                      <span>Gross Salary</span>
                      <span className="font-mono">{formatMoney(selectedSlip.gross_salary)}</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1 text-xs">
                    <div className="font-display text-xs font-bold text-[#0F172A]">Deductions</div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Tax</span>
                      <span className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(slipTax)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Unpaid Leave (LOP)</span>
                      <span className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(slipLop)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>SSF / EPF / Other</span>
                      <span className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(slipOtherDed)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2">
                      <span className="font-display text-xs font-bold text-[#047857]">Net Pay</span>
                      <span className="font-mono text-sm font-bold text-[#047857]">
                        {formatMoney(selectedSlip.net_salary)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-2 text-slate-700">
                      <Landmark className="h-3.5 w-3.5 text-[#10B981]" />
                      <span className="font-mono truncate">
                        {selectedSlip.bank_name || 'Bank'} ·{' '}
                        {selectedSlip.bank_account_number
                          ? maskBankAccountNumber(selectedSlip.bank_account_number)
                          : 'Direct Deposit'}
                      </span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPreviewPayslipId(selectedSlip.payslip_id)}
                    className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#059669]"
                  >
                    <FileText className="h-4 w-4" />
                    Download Payslip PDF
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'profile' && profile && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-xs font-semibold text-slate-500 uppercase">
                Current Basic Salary
              </div>
              <div className="font-mono mt-2 text-2xl font-bold text-[#0F172A]">
                {formatMoney(profile.basic_salary)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {profile.department_name} · {profile.designation_title}
              </div>
            </div>
            <div className="surface-card rounded-2xl border-[#A7F3D0] bg-[#ECFDF5]/80 p-5">
              <div className="text-xs font-semibold text-[#047857] uppercase">
                Latest Net Payslip
              </div>
              <div className="font-mono mt-2 text-2xl font-bold text-[#047857]">
                {payslips[0] ? formatMoney(payslips[0].net_salary) : 'NPR 0'}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                {payslips[0]
                  ? `${payslips[0].payslip_number} (${payslips[0].pay_month}/${payslips[0].pay_year})`
                  : 'No finalized payslips yet'}
              </div>
            </div>
            <div className="surface-card rounded-2xl p-5">
              <div className="text-xs font-semibold text-slate-500 uppercase">Leave Remaining</div>
              <div className="font-mono mt-2 text-2xl font-bold text-[#0F172A]">
                {`${remainingDays}d`}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {profile.employee_code} · Bank{' '}
                {profile.bank_account_number
                  ? maskBankAccountNumber(profile.bank_account_number)
                  : 'Direct Deposit'}
              </div>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-6">
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              Employment &amp; Compensation Details
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl bg-[#F8FAFC] px-4 py-3">
                <dt className="text-slate-500">Full Name</dt>
                <dd className="mt-1 font-semibold text-[#0F172A]">
                  {profile.first_name} {profile.last_name}
                </dd>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] px-4 py-3">
                <dt className="text-slate-500">Work Email</dt>
                <dd className="mt-1 font-medium text-[#0F172A]">{profile.email}</dd>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] px-4 py-3">
                <dt className="text-slate-500">Phone</dt>
                <dd className="mt-1 font-mono text-[#0F172A]">{profile.phone || '—'}</dd>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] px-4 py-3">
                <dt className="text-slate-500">Hire Date</dt>
                <dd className="mt-1 font-mono text-[#0F172A]">{profile.hire_date}</dd>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] px-4 py-3">
                <dt className="text-slate-500">Bank &amp; Account (Masked)</dt>
                <dd className="mt-1 font-mono text-[#0F172A]">
                  {profile.bank_name || 'Bank'} ·{' '}
                  {profile.bank_account_number
                    ? maskBankAccountNumber(profile.bank_account_number)
                    : 'Direct Deposit'}
                </dd>
              </div>
              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3">
                <dt className="text-[#047857]">Total Monthly Allowances</dt>
                <dd className="mt-1 font-mono font-bold text-[#047857]">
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

      {activeTab === 'attendance' && (
        <div className="surface-card overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              My Attendance History
            </h2>
            <button
              type="button"
              onClick={handleSelfCheckIn}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#059669]"
            >
              <Clock className="h-3.5 w-3.5" />
              Check In Today
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-slate-600">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Check In</th>
                  <th className="px-4 py-2.5">Check Out</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {attendance.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-6 text-center text-xs text-slate-500">
                      No attendance records found.
                    </td>
                  </tr>
                ) : (
                  attendance.map((a) => (
                    <tr key={a.id} className="transition-colors hover:bg-[#ECFDF5]/40">
                      <td className="font-mono px-5 py-2.5 text-xs text-slate-700">
                        {a.attendance_date}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-xs text-slate-600">
                        {a.check_in || '--'}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-xs text-slate-600">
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

      {activeTab === 'leaves' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleApplyLeave}
            className="surface-card space-y-3 rounded-2xl p-5 lg:col-span-4"
          >
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">Request Leave</h2>
            <div>
              <label className="mb-1 block text-xs text-slate-600">Leave Type</label>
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
                <label className="mb-1 block text-xs text-slate-600">Start</label>
                <input
                  type="date"
                  value={leaveForm.startDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">End</label>
                <input
                  type="date"
                  value={leaveForm.endDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-600">Total Days</label>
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
              <label className="mb-1 block text-xs text-slate-600">Reason</label>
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
              className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
            >
              <Plus className="h-3.5 w-3.5" />
              Submit Leave Request
            </button>
          </form>

          <div className="surface-card overflow-hidden rounded-2xl lg:col-span-8">
            <div className="border-b border-[#E2E8F0] px-5 py-4">
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                My Leave Applications
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-slate-600">
                    <th className="px-5 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Dates</th>
                    <th className="px-3 py-2.5 text-right">Days</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Reviewer &amp; Date</th>
                    <th className="px-3 py-2.5">Remarks</th>
                    <th className="px-5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {leaves.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-6 text-center text-xs text-slate-500">
                        No leave applications submitted yet.
                      </td>
                    </tr>
                  ) : (
                    leaves.map((lv) => (
                      <tr key={lv.id} className="transition-colors hover:bg-[#ECFDF5]/40">
                        <td className="px-5 py-2.5 text-xs font-medium text-[#0F172A]">
                          {lv.leave_type_name}
                        </td>
                        <td className="font-mono px-3 py-2.5 text-xs text-slate-600">
                          {lv.start_date} → {lv.end_date}
                        </td>
                        <td className="font-mono px-3 py-2.5 text-right text-xs text-slate-800">
                          {lv.total_days}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge status={lv.status} />
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600">
                          {lv.reviewed_at ? (
                            <>
                              <div className="font-medium text-[#0F172A]">
                                {lv.reviewed_by_name || lv.reviewed_by_email || 'Admin'}
                              </div>
                              <div className="font-mono text-[10px] text-slate-500">
                                {lv.reviewed_at.slice(0, 10)}
                              </div>
                            </>
                          ) : (
                            <span className="text-slate-400">Pending</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-600">
                          {lv.review_remarks || '—'}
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

      {activeTab === 'payslips' && (
        <div className="surface-card overflow-hidden rounded-2xl">
          <div className="border-b border-[#E2E8F0] px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              My Finalized Payslips
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-slate-600">
                  <th className="px-5 py-2.5">Payslip #</th>
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-4 py-2.5 text-right">Gross</th>
                  <th className="px-4 py-2.5 text-right">Net Pay</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {payslips.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-6 text-center text-xs text-slate-500">
                      No payslips available yet.
                    </td>
                  </tr>
                ) : (
                  payslips.map((ps) => (
                    <tr key={ps.payslip_id} className="transition-colors hover:bg-[#ECFDF5]/40">
                      <td className="font-mono px-5 py-2.5 text-xs font-medium text-[#0F172A]">
                        {ps.payslip_number}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-xs text-slate-600">
                        {String(ps.pay_month).padStart(2, '0')}/{ps.pay_year}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-right text-xs text-slate-700">
                        {formatMoney(ps.gross_salary)}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-right text-xs font-bold text-[#047857]">
                        {formatMoney(ps.net_salary)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={ps.status} />
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewPayslipId(ps.payslip_id)}
                          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#047857] hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#10B981]" />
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

      {activeTab === 'salary' && profile && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="surface-card rounded-2xl p-5">
              <div className="text-xs font-medium text-slate-500">{t('basicSalary')}</div>
              <div className="font-mono mt-1.5 text-2xl font-bold text-[#0F172A]">
                {formatMoney(profile.basic_salary)}
              </div>
              <div className="mt-1 text-xs text-slate-500">Monthly contractual base</div>
            </div>
            <div className="surface-card rounded-2xl p-5">
              <div className="text-xs font-medium text-slate-500">Monthly Allowances</div>
              <div className="font-mono mt-1.5 text-2xl font-bold text-[#0F172A]">
                {formatMoney(
                  Number(profile.housing_allowance || 0) +
                    Number(profile.transport_allowance || 0) +
                    Number(profile.medical_allowance || 0) +
                    Number(profile.other_allowances || 0)
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">Housing, transport &amp; medical</div>
            </div>
            <div className="surface-card rounded-2xl border-[#A7F3D0] bg-[#ECFDF5]/80 p-5">
              <div className="text-xs font-semibold text-[#047857]">Gross Monthly CTC</div>
              <div className="font-mono mt-1.5 text-2xl font-bold text-[#047857]">
                {formatMoney(
                  Number(profile.basic_salary || 0) +
                    Number(profile.housing_allowance || 0) +
                    Number(profile.transport_allowance || 0) +
                    Number(profile.medical_allowance || 0) +
                    Number(profile.other_allowances || 0)
                )}
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Before TDS, SSF / EPF &amp; CIT
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="surface-card rounded-2xl p-5">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {t('salaryStructure')}
              </h2>
              <dl className="mt-4 divide-y divide-[#E2E8F0] text-xs">
                {[
                  ['Basic Salary', profile.basic_salary],
                  ['Housing Allowance', profile.housing_allowance],
                  ['Transport Allowance', profile.transport_allowance],
                  ['Medical Allowance', profile.medical_allowance],
                  ['Other Allowances', profile.other_allowances],
                ].map(([label, amount]) => (
                  <div key={String(label)} className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="font-mono font-semibold text-[#0F172A]">
                      {formatMoney(Number(amount || 0))}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="surface-card rounded-2xl p-5">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {t('statutoryDetails')}
              </h2>
              <dl className="mt-4 divide-y divide-[#E2E8F0] text-xs">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">PAN Number</dt>
                  <dd className="font-mono font-semibold text-[#0F172A]">
                    {profile.pan_number || profile.tax_id_number || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">Tax Marital Status</dt>
                  <dd className="font-semibold capitalize text-[#0F172A]">
                    {profile.marital_status || 'single'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">SSF Enrolled</dt>
                  <dd className="font-semibold text-[#047857]">
                    {Number(profile.enroll_ssf) === 1
                      ? `Yes${profile.ssf_number ? ` · ${profile.ssf_number}` : ''}`
                      : 'No'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">EPF Enrolled</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {Number(profile.enroll_epf) === 1
                      ? `Yes${profile.epf_number ? ` · ${profile.epf_number}` : ''}`
                      : 'No'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-600">Monthly CIT Contribution</dt>
                  <dd className="font-mono font-semibold text-[#0F172A]">
                    {formatMoney(Number(profile.cit_monthly_amount || 0))}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="surface-card overflow-hidden rounded-2xl">
            <div className="border-b border-[#E2E8F0] px-5 py-3.5">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Salary Revision History
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-slate-600">
                    <th className="px-5 py-2.5">Effective Date</th>
                    <th className="px-4 py-2.5 text-right">Basic (Prev → New)</th>
                    <th className="px-4 py-2.5 text-right">Allowances</th>
                    <th className="px-4 py-2.5">Updated By</th>
                    <th className="px-4 py-2.5">Remarks</th>
                    <th className="px-5 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {salaryHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-6 text-center text-slate-500">
                        No salary revision history recorded.
                      </td>
                    </tr>
                  ) : (
                    salaryHistory.map((rev) => (
                      <tr key={rev.id} className="hover:bg-[#ECFDF5]/40">
                        <td className="font-mono px-5 py-2.5 text-[#0F172A]">
                          {rev.effective_from}
                        </td>
                        <td className="font-mono px-4 py-2.5 text-right font-semibold text-[#0F172A]">
                          {rev.previous_basic_salary !== null &&
                          rev.previous_basic_salary !== undefined ? (
                            <span>
                              <span className="font-normal text-slate-400">
                                {formatMoney(rev.previous_basic_salary)}
                              </span>{' '}
                              → {formatMoney(rev.basic_salary)}
                            </span>
                          ) : (
                            formatMoney(rev.basic_salary)
                          )}
                        </td>
                        <td className="font-mono px-4 py-2.5 text-right text-slate-600">
                          {formatMoney(
                            Number(rev.housing_allowance || 0) +
                              Number(rev.transport_allowance || 0) +
                              Number(rev.medical_allowance || 0) +
                              Number(rev.other_allowances || 0)
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {rev.updated_by_name || rev.updated_by_email || 'Initial Setup'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {rev.change_remarks || '—'}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              Number(rev.is_current) === 1
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {Number(rev.is_current) === 1 ? 'Current' : 'Previous'}
                          </span>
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

      {activeTab === 'payments' && (
        <div className="space-y-4">
          <div className="surface-card overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0F172A]">
                  Salary Payment Status &amp; {t('navPaymentHistory')}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Track your finalized salary disbursement status, payment reference, and download
                  your payslip.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-medium text-slate-600">
                    <th className="px-5 py-2.5">Period</th>
                    <th className="px-4 py-2.5">Payment Status</th>
                    <th className="px-4 py-2.5">Payment Date</th>
                    <th className="px-4 py-2.5">Bank (Masked)</th>
                    <th className="px-4 py-2.5">Transaction Ref</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    <th className="px-5 py-2.5 text-right">Payslip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {salaryStatuses.length === 0 && payments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                        {t('noPaymentsYet')}
                      </td>
                    </tr>
                  ) : salaryStatuses.length > 0 ? (
                    salaryStatuses.map((item) => (
                      <tr key={item.payroll_id} className="hover:bg-[#ECFDF5]/40">
                        <td className="px-5 py-2.5">
                          <div className="font-semibold text-[#0F172A]">{item.period_label}</div>
                          {item.payment_method && (
                            <div className="text-[10px] capitalize text-slate-500">
                              {item.payment_method.replace(/_/g, ' ')}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={item.payment_status} />
                          {item.failure_reason && item.payment_status === 'failed' && (
                            <div className="mt-0.5 max-w-[160px] truncate text-[10px] text-red-600">
                              Payment delayed — HR notified
                            </div>
                          )}
                        </td>
                        <td className="font-mono px-4 py-2.5 text-[#0F172A]">
                          {item.payment_date || '—'}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="text-slate-700">{item.bank_name || '—'}</div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {item.bank_account_masked || '—'}
                          </div>
                        </td>
                        <td className="font-mono px-4 py-2.5 text-slate-700">
                          {item.transaction_reference || 'Pending disbursement'}
                        </td>
                        <td className="font-mono px-4 py-2.5 text-right font-bold text-[#047857]">
                          {formatMoney(item.amount)}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          {item.payslip_id ? (
                            <button
                              type="button"
                              onClick={() => setPreviewPayslipId(item.payslip_id || null)}
                              className="inline-flex items-center gap-1 font-semibold text-[#047857] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                              Download PDF
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    payments.map((pay) => (
                      <tr key={pay.id} className="hover:bg-[#ECFDF5]/40">
                        <td className="font-mono px-5 py-2.5 text-slate-600">
                          {formatBsAdPeriod(pay.pay_year, pay.pay_month, pay.bs_year, pay.bs_month)}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status="paid" />
                        </td>
                        <td className="font-mono px-4 py-2.5 text-[#0F172A]">{pay.payment_date}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-600">
                          {pay.bank_name || '—'} · {maskBankAccountNumber(pay.bank_account_number)}
                        </td>
                        <td className="font-mono px-4 py-2.5 text-slate-700">
                          {pay.transaction_reference}
                        </td>
                        <td className="font-mono px-4 py-2.5 text-right font-bold text-[#047857]">
                          {formatMoney(pay.amount_paid)}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          {pay.payslip_id ? (
                            <button
                              type="button"
                              onClick={() => setPreviewPayslipId(pay.payslip_id || null)}
                              className="inline-flex items-center gap-1 font-semibold text-[#047857] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                              Download PDF
                            </button>
                          ) : (
                            '—'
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

      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <form onSubmit={handleChangePassword} className="surface-card space-y-3.5 rounded-2xl p-6">
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              {t('changePassword')}
            </h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t('currentPassword')}
              </label>
              <input
                type="password"
                required
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                className="input-modern w-full rounded-xl px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t('newPassword')}
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                className="input-modern w-full rounded-xl px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t('confirmPassword')}
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={pwdForm.confirmPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                className="input-modern w-full rounded-xl px-3.5 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={changingPwd}
              className="rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669] disabled:opacity-50"
            >
              {changingPwd ? 'Updating...' : t('updatePassword')}
            </button>
          </form>

          <div className="surface-card space-y-4 rounded-2xl p-6">
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Preferences
            </h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t('languageLabel')}
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'ne')}
                className="input-modern w-full rounded-xl px-3.5 py-2 text-xs"
              >
                <option value="en">English</option>
                <option value="ne">नेपाली (Nepali)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t('dateFormatLabel')}
              </label>
              <select
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value as 'BS' | 'AD' | 'BOTH')}
                className="input-modern w-full rounded-xl px-3.5 py-2 text-xs"
              >
                <option value="BOTH">BS + AD (Both)</option>
                <option value="BS">Bikram Sambat (BS)</option>
                <option value="AD">Gregorian (AD)</option>
              </select>
            </div>
          </div>
        </div>
      )}

      <PayslipModal payslipId={previewPayslipId} onClose={() => setPreviewPayslipId(null)} />
    </div>
  );
};

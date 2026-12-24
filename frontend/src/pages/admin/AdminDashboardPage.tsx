import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Building2,
  Calculator,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Coins,
  FileText,
  Landmark,
  Play,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { PayslipModal } from '../../components/PayslipModal';
import { StatusBadge } from '../../components/StatusBadge';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import {
  AuditLog,
  EmployeeRecord,
  LeaveRequest,
  PayrollRecord,
  PayrollSettings,
} from '../../types/api';
import { formatBsAdPeriod } from '../../utils/nepaliCalendar';

interface DashboardData {
  kpis: {
    totalEmployees: number;
    activeEmployees: number;
    presentToday?: number;
    onLeaveToday?: number;
    pendingLeaves: number;
    latestPeriod: string;
    latestPayrollStatus?: 'none' | 'draft' | 'finalized' | 'paid';
    latestGrossPayroll: number;
    latestNetPayroll: number;
    latestTaxWithheld: number;
    latestSsfLiability: number;
    latestEpfLiability: number;
    latestCitLiability: number;
    activeAdvancesTotal: number;
  };
  settings?: PayrollSettings;
}

interface PayrollBatchCard {
  key: string;
  year: number;
  month: number;
  periodLabel: string;
  statusGroup: 'paid' | 'pending';
  statusLabel: string;
  rows: PayrollRecord[];
  gross: number;
  net: number;
  generatedLabel: string;
}

interface AdminDashboardPageProps {
  onSelectRoute?: (routeId: string) => void;
}

const ACTION_LABELS: Record<string, string> = {
  USER_LOGIN: 'Signed in to payroll workspace',
  ADMIN_BOOTSTRAPPED: 'Initialized organization administrator',
  EMPLOYEE_ONBOARDED: 'Added new employee profile',
  EMPLOYEE_UPDATED: 'Updated staff profile & statutory IDs',
  EMPLOYEE_STATUS_UPDATED: 'Updated staff employment status',
  SALARY_STRUCTURE_UPDATED: 'Updated employee salary structure',
  PAYROLL_GENERATED: 'Generated monthly payroll draft',
  PAYROLL_ADJUSTED: 'Adjusted draft payroll entry',
  PAYROLL_FINALIZED: 'Finalized payroll & issued payslips',
  PAYMENT_RECORDED: 'Disbursed employee salary',
  LEAVE_REVIEWED: 'Reviewed leave request',
  PAYROLL_SETTINGS_UPDATED: 'Updated Nepal payroll & statutory settings',
  TAX_SLAB_CREATED: 'Added IRD TDS tax slab',
  TAX_SLAB_UPDATED: 'Updated IRD TDS tax slab',
  DEPARTMENT_CREATED: 'Created department',
  DEPARTMENT_DELETED: 'Removed department',
  ADVANCE_CREATED: 'Issued Peski / staff advance',
};

function formatAuditTitle(log: AuditLog): string {
  if (ACTION_LABELS[log.action]) {
    return ACTION_LABELS[log.action];
  }
  const clean = (log.action || 'Activity').toLowerCase().replace(/_/g, ' ');
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function formatShortTimestamp(raw?: string | null): string {
  if (!raw) return 'Recently';
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return raw.slice(0, 16);
  const datePart = parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = parsed.toLocaleString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart} · ${timePart}`;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ onSelectRoute }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const now = new Date();
  const defaultPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [selectedPeriod, setSelectedPeriod] = useState<string>(defaultPeriod);
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'bank_transfer' | 'cash'>('bank_transfer');
  const [activeBatchKey, setActiveBatchKey] = useState<string | null>(null);
  const [detailsBatchKey, setDetailsBatchKey] = useState<string | null>(null);
  const [previewPayslipId, setPreviewPayslipId] = useState<number | null>(null);
  const [confirmActionOpen, setConfirmActionOpen] = useState<'finalize' | 'disburse' | null>(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [serverPreview, setServerPreview] = useState<{
    fiscalYear: string;
    count: number;
    totals: {
      basic: number;
      allowances: number;
      overtime: number;
      gross: number;
      tax: number;
      statutory: number;
      lopAndPeski: number;
      net: number;
    };
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [dashRes, payRes, empRes, lvRes, logsRes] = await Promise.all([
        api.get<DashboardData>('/reports/dashboard'),
        api.get<{ payrolls: PayrollRecord[] }>('/payroll'),
        api.get<{ employees: EmployeeRecord[] }>('/employees'),
        api.get<{ leaveRequests: LeaveRequest[] }>('/leaves'),
        api.get<{ logs: AuditLog[] }>('/audit-logs?limit=6'),
      ]);
      const rows = payRes.data.payrolls || [];
      setData(dashRes.data);
      setPayrolls(rows);
      setEmployees(empRes.data.employees || []);
      setLeaves(lvRes.data.leaveRequests || []);
      setAuditLogs(logsRes.data.logs || []);

      if (rows.length > 0) {
        const latestKey = `${rows[0].pay_year}-${String(rows[0].pay_month).padStart(2, '0')}`;
        setSelectedPeriod((prev) => {
          const hasExisting = rows.some(
            (r) => `${r.pay_year}-${String(r.pay_month).padStart(2, '0')}` === prev
          );
          return hasExisting ? prev : latestKey;
        });
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load payroll dashboard'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const batches = useMemo<PayrollBatchCard[]>(() => {
    const map = new Map<string, PayrollBatchCard>();

    for (const p of payrolls) {
      const statusGroup: 'paid' | 'pending' = p.status === 'paid' ? 'paid' : 'pending';
      const key = `${p.pay_year}-${String(p.pay_month).padStart(2, '0')}-${statusGroup}`;
      const existing = map.get(key);
      if (existing) {
        existing.rows.push(p);
        existing.gross += Number(p.gross_salary || 0);
        existing.net += Number(p.net_salary || 0);
      } else {
        map.set(key, {
          key,
          year: p.pay_year,
          month: p.pay_month,
          periodLabel: formatBsAdPeriod(p.pay_year, p.pay_month, p.bs_year, p.bs_month),
          statusGroup,
          statusLabel: statusGroup === 'paid' ? 'Paid' : 'Pending',
          rows: [p],
          gross: Number(p.gross_salary || 0),
          net: Number(p.net_salary || 0),
          generatedLabel: formatShortTimestamp(p.created_at),
        });
      }
    }

    const list = Array.from(map.values()).map((batch) => {
      if (batch.statusGroup === 'pending') {
        const allDraft = batch.rows.every((r) => r.status === 'draft');
        const allFinal = batch.rows.every((r) => r.status === 'finalized');
        return {
          ...batch,
          statusLabel: allDraft ? 'Draft' : allFinal ? 'Finalized' : 'Pending',
        };
      }
      return batch;
    });

    return list.sort((a, b) =>
      a.year !== b.year
        ? b.year - a.year
        : a.month !== b.month
          ? b.month - a.month
          : a.statusGroup === 'paid'
            ? -1
            : 1
    );
  }, [payrolls]);

  const periodOptions = useMemo(() => {
    const keys = new Set<string>();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    for (let offset = -3; offset <= 1; offset++) {
      const d = new Date(curYear, curMonth - 1 + offset, 1);
      keys.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    for (const p of payrolls) {
      keys.add(`${p.pay_year}-${String(p.pay_month).padStart(2, '0')}`);
    }
    return Array.from(keys)
      .sort((a, b) => (a < b ? 1 : -1))
      .map((key) => {
        const [y, m] = key.split('-').map(Number);
        const match = payrolls.find((p) => p.pay_year === y && p.pay_month === m);
        return { key, label: formatBsAdPeriod(y, m, match?.bs_year, match?.bs_month) };
      });
  }, [payrolls]);

  const [selYear, selMonth] = useMemo(() => {
    const parts = selectedPeriod.split('-').map(Number);
    return [parts[0] || now.getFullYear(), parts[1] || now.getMonth() + 1];
  }, [selectedPeriod]);

  const periodPayrolls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payrolls.filter((p) => {
      if (p.pay_year !== selYear || p.pay_month !== selMonth) return false;
      if (!q) return true;
      return (
        `${p.first_name} ${p.last_name}`.toLowerCase().includes(q) ||
        p.employee_code.toLowerCase().includes(q) ||
        p.department_name.toLowerCase().includes(q)
      );
    });
  }, [payrolls, selYear, selMonth, searchQuery]);

  useEffect(() => {
    if (loading || periodPayrolls.length > 0) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.post<{
          preview: {
            fiscalYear: string;
            count: number;
            totals: {
              basic: number;
              allowances: number;
              overtime: number;
              gross: number;
              tax: number;
              statutory: number;
              lopAndPeski: number;
              net: number;
            };
          };
        }>('/payroll/preview', {
          month: selMonth,
          year: selYear,
          workingDays: data?.settings?.working_days_per_month || 26,
          search: searchQuery,
        });
        if (active) setServerPreview(res.data.preview);
      } catch {
        // Keep previous preview visible during transient network hiccups
      }
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loading, periodPayrolls.length, selMonth, selYear, data?.settings?.working_days_per_month, searchQuery]);

  const panelSummary = useMemo(() => {
    if (periodPayrolls.length > 0) {
      const basic = periodPayrolls.reduce((s, r) => s + Number(r.basic_salary || 0), 0);
      const allowances = periodPayrolls.reduce((s, r) => s + Number(r.total_allowances || 0), 0);
      const overtime = periodPayrolls.reduce(
        (s, r) => s + Number(r.overtime_pay || 0) + Number(r.total_bonuses || 0),
        0
      );
      const gross = periodPayrolls.reduce((s, r) => s + Number(r.gross_salary || 0), 0);
      const tax = periodPayrolls.reduce((s, r) => s + Number(r.tax_deduction || 0), 0);
      const statutory = periodPayrolls.reduce(
        (s, r) =>
          s +
          Number(r.ssf_employee || 0) +
          Number(r.epf_employee || 0) +
          Number(r.cit_deduction || 0),
        0
      );
      const lopAndPeski = periodPayrolls.reduce(
        (s, r) => s + Number(r.unpaid_leave_deduction || 0) + Number(r.advance_deduction || 0),
        0
      );
      const otherDed = periodPayrolls.reduce((s, r) => s + Number(r.other_deductions || 0), 0);
      const displayStatutory = statutory > 0 ? statutory : otherDed;
      const net = periodPayrolls.reduce((s, r) => s + Number(r.net_salary || 0), 0);
      const draftIds = periodPayrolls.filter((r) => r.status === 'draft').map((r) => r.id);
      const finalizedRows = periodPayrolls.filter((r) => r.status === 'finalized');

      return {
        mode:
          draftIds.length > 0
            ? ('finalize' as const)
            : finalizedRows.length > 0
              ? ('disburse' as const)
              : ('paid' as const),
        count: periodPayrolls.length,
        basic,
        allowances,
        overtime,
        gross,
        tax,
        statutory: displayStatutory,
        lopAndPeski,
        net,
        draftIds,
        finalizedRows,
      };
    }

    return {
      mode: 'generate' as const,
      count: serverPreview?.count ?? 0,
      basic: serverPreview?.totals.basic ?? 0,
      allowances: serverPreview?.totals.allowances ?? 0,
      overtime: serverPreview?.totals.overtime ?? 0,
      gross: serverPreview?.totals.gross ?? 0,
      tax: serverPreview?.totals.tax ?? 0,
      statutory: serverPreview?.totals.statutory ?? 0,
      lopAndPeski: serverPreview?.totals.lopAndPeski ?? 0,
      net: serverPreview?.totals.net ?? 0,
      draftIds: [] as number[],
      finalizedRows: [] as PayrollRecord[],
    };
  }, [periodPayrolls, serverPreview]);

  const kpiMetrics = useMemo(() => {
    const activeRoster = employees.filter((e) => e.employment_status === 'active');
    const ssfEnrolledCount = activeRoster.filter((e) => Number(e.enroll_ssf) === 1).length;
    const epfEnrolledCount = activeRoster.filter((e) => Number(e.enroll_epf) === 1).length;
    const citEnrolledCount = activeRoster.filter(
      (e) => Number(e.cit_monthly_amount || 0) > 0
    ).length;
    const epfCitEnrolledCount = activeRoster.filter(
      (e) => Number(e.enroll_epf) === 1 || Number(e.cit_monthly_amount || 0) > 0
    ).length;

    const periodNetTotal = payrolls
      .filter((p) => p.pay_year === selYear && p.pay_month === selMonth)
      .reduce((s, p) => s + Number(p.net_salary || 0), 0);

    const monthlyTotal =
      periodNetTotal > 0
        ? periodNetTotal
        : Number(data?.kpis.latestNetPayroll || 0) || panelSummary.net;

    const pendingAmount = payrolls
      .filter((p) => p.status !== 'paid')
      .reduce((s, p) => s + Number(p.net_salary || 0), 0);

    const totalEmployees = data?.kpis.totalEmployees ?? employees.length;
    const activeEmployees = data?.kpis.activeEmployees ?? activeRoster.length;

    return {
      totalEmployees,
      activeEmployees,
      presentToday: Number(data?.kpis.presentToday ?? 0),
      onLeaveToday: Number(data?.kpis.onLeaveToday ?? 0),
      latestPayrollStatus: data?.kpis.latestPayrollStatus ?? 'none',
      pendingLeaves: leaves.filter((l) => l.status === 'pending').length,
      monthlyTotal,
      pendingAmount,
      ssfEnrolledCount,
      epfEnrolledCount,
      citEnrolledCount,
      epfCitEnrolledCount,
      latestSsfLiability: Number(data?.kpis.latestSsfLiability || 0),
      latestEpfCitLiability:
        Number(data?.kpis.latestEpfLiability || 0) + Number(data?.kpis.latestCitLiability || 0),
      periodLabel: formatBsAdPeriod(selYear, selMonth),
    };
  }, [data, employees, leaves, payrolls, selYear, selMonth, panelSummary.net]);

  const executeProcessPayrollAction = async () => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (panelSummary.mode === 'generate') {
        const res = await api.post<{ message: string }>('/payroll/generate', {
          month: selMonth,
          year: selYear,
          workingDays: data?.settings?.working_days_per_month || 26,
        });
        setNotice(res.data.message);
      } else if (panelSummary.mode === 'finalize') {
        const res = await api.patch<{ finalizedCount: number }>('/payroll/finalize', {
          payrollIds: panelSummary.draftIds,
        });
        setNotice(
          `Approved and finalized ${res.data.finalizedCount} payroll records for ${formatBsAdPeriod(
            selYear,
            selMonth
          )}.`
        );
      } else if (panelSummary.mode === 'disburse') {
        const today = new Date().toISOString().slice(0, 10);
        await Promise.all(
          panelSummary.finalizedRows.map((row) =>
            api.post('/payments', {
              payrollId: row.id,
              paymentMethod,
              transactionReference: `TXN-${row.pay_year}${String(row.pay_month).padStart(
                2,
                '0'
              )}-${row.id}`,
              paymentDate: today,
            })
          )
        );
        setNotice(
          `Disbursed salary for ${panelSummary.finalizedRows.length} employees via ${
            paymentMethod === 'bank_transfer' ? 'Bank Transfer' : 'Cash'
          }.`
        );
      } else {
        onSelectRoute?.('reports');
        return;
      }
      setConfirmActionOpen(null);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrimaryPanelClick = () => {
    if (panelSummary.mode === 'finalize' || panelSummary.mode === 'disburse') {
      setConfirmActionOpen(panelSummary.mode);
      return;
    }
    void executeProcessPayrollAction();
  };

  const detailsBatch = useMemo(
    () => batches.find((b) => b.key === detailsBatchKey) || null,
    [batches, detailsBatchKey]
  );

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((slot) => (
            <div key={slot} className="surface-card h-28 animate-pulse rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <div className="surface-card h-56 animate-pulse rounded-2xl" />
            <div className="surface-card h-64 animate-pulse rounded-2xl" />
          </div>
          <div className="surface-card h-[500px] animate-pulse rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Clean Page Heading */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            Payroll Dashboard
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            {data?.settings?.company_name || 'Organization'} · Fiscal Year{' '}
            {data?.settings?.fiscal_year || '2083/84'} · {kpiMetrics.periodLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectRoute?.('employees')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#047857]"
          >
            <Users className="h-3.5 w-3.5 text-[#10B981]" />
            Manage Employees
          </button>
          <button
            type="button"
            onClick={() => onSelectRoute?.('payroll')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#059669]"
          >
            <Play className="h-3.5 w-3.5" />
            Full Payroll Run
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#047857]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss notice">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Row 1: 4 Organized Summary Cards */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2 2xl:grid-cols-4">
        <div className="surface-card flex h-full min-w-0 items-start gap-3.5 rounded-2xl p-4 sm:p-5 2xl:p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
            <Users className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-slate-500">Total Employees</div>
            <div className="font-mono mt-1 text-xl font-bold leading-tight text-[#0F172A] xl:text-2xl 2xl:text-xl">
              {kpiMetrics.totalEmployees}
            </div>
            <div className="mt-1 break-words text-xs font-medium leading-snug text-[#047857]">
              {kpiMetrics.activeEmployees} active · {kpiMetrics.presentToday} present ·{' '}
              {kpiMetrics.onLeaveToday} leave
            </div>
          </div>
        </div>

        <div className="surface-card flex h-full min-w-0 items-start gap-3.5 rounded-2xl p-4 sm:p-5 2xl:p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
            <Coins className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-slate-500">Monthly Payroll</div>
            <div className="font-mono mt-1 break-words text-lg font-bold leading-tight text-[#047857] sm:text-xl xl:text-2xl 2xl:text-lg">
              {formatMoney(kpiMetrics.monthlyTotal)}
            </div>
            <div className="mt-1 flex items-start gap-1 text-xs leading-snug text-slate-500">
              {kpiMetrics.pendingAmount > 0 ? (
                <span className="inline-flex items-start gap-1 break-words font-medium text-amber-700">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{formatMoney(kpiMetrics.pendingAmount)} pending</span>
                </span>
              ) : (
                <span className="break-words">{kpiMetrics.periodLabel}</span>
              )}
            </div>
          </div>
        </div>

        <div className="surface-card flex h-full min-w-0 items-start gap-3.5 rounded-2xl p-4 sm:p-5 2xl:p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-slate-500">SSF Enrollment (31%)</div>
            <div className="font-mono mt-1 text-xl font-bold leading-tight text-[#0F172A] xl:text-2xl 2xl:text-xl">
              {kpiMetrics.ssfEnrolledCount}
              <span className="ml-1 text-xs font-medium text-slate-500">
                / {kpiMetrics.activeEmployees}
              </span>
            </div>
            <div className="mt-1 break-words text-xs leading-snug text-slate-500">
              {kpiMetrics.latestSsfLiability > 0
                ? `${formatMoney(kpiMetrics.latestSsfLiability)} latest period`
                : `${data?.settings?.ssf_employee_percent ?? 11}% staff + ${
                    data?.settings?.ssf_employer_percent ?? 20
                  }% employer`}
            </div>
          </div>
        </div>

        <div className="surface-card flex h-full min-w-0 items-start gap-3.5 rounded-2xl p-4 sm:p-5 2xl:p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
            <Landmark className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-slate-500">EPF &amp; CIT Enrollment</div>
            <div className="font-mono mt-1 text-xl font-bold leading-tight text-[#0F172A] xl:text-2xl 2xl:text-xl">
              {kpiMetrics.epfCitEnrolledCount}
            </div>
            <div className="mt-1 break-words text-xs leading-snug text-slate-500">
              {kpiMetrics.epfEnrolledCount} EPF · {kpiMetrics.citEnrolledCount} CIT
              {kpiMetrics.latestEpfCitLiability > 0
                ? ` · ${formatMoney(kpiMetrics.latestEpfCitLiability)}`
                : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Payroll Summaries & Recent Activities (Left) + Process Payroll Panel (Right) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {/* Section A: Payroll Summaries */}
          <section className="space-y-3" aria-label="Payroll summaries">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Payroll Summaries
              </h2>
              <button
                type="button"
                onClick={() => onSelectRoute?.('reports')}
                className="text-xs font-semibold text-[#047857] hover:underline"
              >
                Payslips &amp; Reports
              </button>
            </div>

            {batches.length > 0 ? (
              <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {batches.slice(0, 4).map((batch) => {
                  const isSelected = activeBatchKey === batch.key;
                  return (
                    <div
                      key={batch.key}
                      onClick={() => {
                        setActiveBatchKey(batch.key);
                        setSelectedPeriod(
                          `${batch.year}-${String(batch.month).padStart(2, '0')}`
                        );
                      }}
                      className={`surface-card flex h-full min-w-0 cursor-pointer flex-col justify-between rounded-2xl p-4 transition-all ${
                        isSelected
                          ? 'border-[#10B981] ring-2 ring-[#A7F3D0]'
                          : 'hover:border-[#A7F3D0]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start gap-1.5 text-sm font-semibold leading-snug text-[#0F172A]">
                              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                              <span className="break-words">{batch.periodLabel}</span>
                            </div>
                            <div className="mt-0.5 break-words text-[11px] leading-snug text-slate-500">
                              {batch.generatedLabel}
                            </div>
                          </div>
                          <div className="shrink-0">
                            <StatusBadge status={batch.statusLabel.toLowerCase()} />
                          </div>
                        </div>

                        <div className="mt-3.5 flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-y border-[#E2E8F0] py-3 text-xs">
                          <div className="shrink-0">
                            <div className="text-[11px] text-slate-500">Staff</div>
                            <div className="font-mono mt-0.5 text-[11.5px] font-semibold text-[#0F172A]">
                              {batch.rows.length}
                            </div>
                          </div>
                          <div className="shrink-0">
                            <div className="text-[11px] text-slate-500">Gross</div>
                            <div className="font-mono mt-0.5 whitespace-nowrap text-[11.5px] font-semibold text-[#0F172A]">
                              {formatMoney(batch.gross)}
                            </div>
                          </div>
                          <div className="shrink-0">
                            <div className="text-[11px] text-slate-500">Net Pay</div>
                            <div className="font-mono mt-0.5 whitespace-nowrap text-[11.5px] font-bold text-[#047857]">
                              {formatMoney(batch.net)}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] leading-snug text-slate-500">
                          Click card to inspect in calculator
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailsBatchKey(batch.key);
                          }}
                          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#047857] transition-colors hover:bg-[#A7F3D0]/50"
                        >
                          View Details
                          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="surface-card flex flex-col items-center justify-center rounded-2xl px-6 py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
                  <Calculator className="h-5 w-5" />
                </div>
                <h3 className="font-display mt-3 text-sm font-bold text-[#0F172A]">
                  No Payroll Runs Generated Yet
                </h3>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  {kpiMetrics.activeEmployees > 0
                    ? `${kpiMetrics.activeEmployees} active employee(s) are ready with an estimated monthly base of ${formatMoney(panelSummary.gross)}. Generate your first draft for ${kpiMetrics.periodLabel}.`
                    : 'Add active employees and salary structures first, then generate your monthly payroll draft.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  {kpiMetrics.activeEmployees === 0 ? (
                    <button
                      type="button"
                      onClick={() => onSelectRoute?.('employees')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Add First Employee
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void executeProcessPayrollAction()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669] disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Generate {kpiMetrics.periodLabel} Draft
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Section B: Recent Activities & Pending Approvals */}
          <section className="surface-card overflow-hidden rounded-2xl" aria-label="Recent activities">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#10B981]" />
                <h2 className="font-display text-sm font-bold text-[#0F172A]">
                  Recent Activities
                </h2>
              </div>
              {kpiMetrics.pendingLeaves > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectRoute?.('attendance')}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <Clock className="h-3 w-3" />
                  {kpiMetrics.pendingLeaves} pending leave{kpiMetrics.pendingLeaves === 1 ? '' : 's'}
                </button>
              )}
            </div>

            {auditLogs.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                No recent payroll or administrative activity recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-4 px-5 py-3 text-xs transition-colors hover:bg-[#ECFDF5]/35"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#0F172A]">
                        {formatAuditTitle(log)}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-500">
                        {log.actor_email || 'System'}
                        {log.entity_name ? ` · ${log.entity_name.replace(/_/g, ' ')}` : ''}
                      </div>
                    </div>
                    <span className="font-mono shrink-0 text-[11px] text-slate-500">
                      {formatShortTimestamp(log.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Process Payroll Quick Action Panel */}
        <div className="surface-card overflow-hidden rounded-2xl">
          <div className="flex items-center gap-2.5 bg-[#10B981] px-4 py-3.5 text-white">
            <Calculator className="h-4 w-4 shrink-0" />
            <h2 className="font-display text-sm font-bold tracking-wide">
              Process Payroll
            </h2>
          </div>

          <div className="space-y-3 p-4">
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#10B981]" />
              <select
                value={selectedPeriod}
                onChange={(e) => {
                  setSelectedPeriod(e.target.value);
                  setActiveBatchKey(null);
                }}
                aria-label="Select payroll month"
                className="input-modern w-full rounded-xl py-2 pl-9 pr-3 text-xs font-semibold"
              >
                {periodOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by employee or department..."
                aria-label="Search employee in payroll batch"
                className="input-modern w-full rounded-xl py-2 pl-9 pr-3 text-xs"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[#0F172A]">Selected Employees</span>
              <span className="font-mono text-sm font-bold text-[#047857]">
                {panelSummary.count}
              </span>
            </div>

            <div className="space-y-1.5 pt-1 text-xs">
              <div className="font-display text-xs font-bold text-[#0F172A]">
                Earnings Summary
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Basic Salary</span>
                <span className="font-mono font-medium text-[#0F172A]">
                  {formatMoney(panelSummary.basic)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Allowances</span>
                <span className="font-mono font-medium text-[#0F172A]">
                  {formatMoney(panelSummary.allowances)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Overtime &amp; Bonus</span>
                <span className="font-mono font-medium text-[#0F172A]">
                  {formatMoney(panelSummary.overtime)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2 font-bold text-[#0F172A]">
                <span>Gross Salary</span>
                <span className="font-mono">{formatMoney(panelSummary.gross)}</span>
              </div>
            </div>

            <div className="space-y-1.5 pt-1 text-xs">
              <div className="font-display text-xs font-bold text-[#0F172A]">Deductions</div>
              <div className="flex items-center justify-between text-slate-600">
                <span>IRD TDS Tax</span>
                <span className="font-mono font-medium text-[#0F172A]">
                  {formatMoney(panelSummary.tax)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>SSF / EPF / CIT</span>
                <span className="font-mono font-medium text-[#0F172A]">
                  {formatMoney(panelSummary.statutory)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>LOP &amp; Peski</span>
                <span className="font-mono font-medium text-[#0F172A]">
                  {formatMoney(panelSummary.lopAndPeski)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2">
                <span className="font-display text-xs font-bold text-[#047857]">Net Pay</span>
                <span className="font-mono text-sm font-bold text-[#047857]">
                  {formatMoney(panelSummary.net)}
                </span>
              </div>
            </div>

            <div className="pt-1">
              <div className="text-xs font-bold text-[#0F172A]">Payment Method</div>
              <div className="mt-2 flex items-center gap-4 text-xs font-medium text-slate-700">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="dashboardPaymentMethod"
                    checked={paymentMethod === 'bank_transfer'}
                    onChange={() => setPaymentMethod('bank_transfer')}
                    className="h-4 w-4 accent-[#10B981]"
                  />
                  <span>Bank Transfer</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="dashboardPaymentMethod"
                    checked={paymentMethod === 'cash'}
                    onChange={() => setPaymentMethod('cash')}
                    className="h-4 w-4 accent-[#10B981]"
                  />
                  <span>Cash</span>
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting || (panelSummary.mode === 'generate' && panelSummary.count === 0)}
              onClick={handlePrimaryPanelClick}
              className="mt-1 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#10B981] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#059669] disabled:opacity-50"
            >
              {panelSummary.mode === 'generate' && <Play className="h-4 w-4 fill-current" />}
              {(panelSummary.mode === 'finalize' || panelSummary.mode === 'disburse') && (
                <Check className="h-4 w-4 stroke-[2.5]" />
              )}
              {panelSummary.mode === 'paid' && <FileText className="h-4 w-4" />}
              {submitting
                ? 'Processing...'
                : panelSummary.mode === 'generate'
                  ? 'Generate Payroll'
                  : panelSummary.mode === 'finalize'
                    ? `Approve Payroll (${panelSummary.draftIds.length})`
                    : panelSummary.mode === 'disburse'
                      ? `Disburse Salary (${panelSummary.finalizedRows.length})`
                      : 'View Payslips & Reports'}
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Dialog for Finalize / Disburse */}
      {confirmActionOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  {confirmActionOpen === 'finalize'
                    ? 'Approve & Finalize Payroll?'
                    : 'Confirm Salary Disbursement?'}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {confirmActionOpen === 'finalize'
                    ? `This will lock ${panelSummary.draftIds.length} draft entries for ${kpiMetrics.periodLabel}, update active Peski advance balances, and issue official payslips.`
                    : `This will mark ${panelSummary.finalizedRows.length} finalized salaries totaling ${formatMoney(panelSummary.net)} as paid via ${paymentMethod === 'bank_transfer' ? 'Bank Transfer' : 'Cash'}.`}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmActionOpen(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void executeProcessPayrollAction()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669] disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting
                  ? 'Processing...'
                  : confirmActionOpen === 'finalize'
                    ? 'Approve & Finalize'
                    : 'Confirm Disbursement'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Breakdown Modal */}
      {detailsBatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-6 py-4 text-white">
              <div>
                <h3 className="font-display text-base font-bold">
                  Payroll Batch · {detailsBatch.periodLabel}
                </h3>
                <p className="text-xs text-[#A7F3D0]">
                  {detailsBatch.rows.length} employees · Net Total{' '}
                  <span className="font-mono font-bold">{formatMoney(detailsBatch.net)}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsBatchKey(null)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-[#1E293B] hover:text-white"
                aria-label="Close batch details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-5">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-600">
                    <th className="px-4 py-2.5">Employee</th>
                    <th className="px-3 py-2.5 text-right">Basic</th>
                    <th className="px-3 py-2.5 text-right">Allowances</th>
                    <th className="px-3 py-2.5 text-right">Gross</th>
                    <th className="px-3 py-2.5 text-right">TDS + Statutory</th>
                    <th className="px-3 py-2.5 text-right">Net Pay</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Payslip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {detailsBatch.rows.map((r) => {
                    const ded =
                      Number(r.tax_deduction || 0) +
                      Number(r.unpaid_leave_deduction || 0) +
                      Number(r.other_deductions || 0);
                    return (
                      <tr key={r.id} className="hover:bg-[#ECFDF5]/40">
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-[#0F172A]">
                            {r.first_name} {r.last_name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {r.employee_code} · {r.department_name}
                          </div>
                        </td>
                        <td className="font-mono px-3 py-2.5 text-right text-slate-700">
                          {formatMoney(r.basic_salary)}
                        </td>
                        <td className="font-mono px-3 py-2.5 text-right text-slate-700">
                          {formatMoney(r.total_allowances)}
                        </td>
                        <td className="font-mono px-3 py-2.5 text-right font-medium text-[#0F172A]">
                          {formatMoney(r.gross_salary)}
                        </td>
                        <td className="font-mono px-3 py-2.5 text-right text-slate-600">
                          -{formatMoney(ded)}
                        </td>
                        <td className="font-mono px-3 py-2.5 text-right font-bold text-[#047857]">
                          {formatMoney(r.net_salary)}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {r.payslip_id ? (
                            <button
                              type="button"
                              onClick={() => setPreviewPayslipId(r.payslip_id)}
                              className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[#047857] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                              PDF
                            </button>
                          ) : (
                            <span className="text-slate-400">Draft</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] px-6 py-3.5">
              <button
                type="button"
                onClick={() => setDetailsBatchKey(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setDetailsBatchKey(null);
                  onSelectRoute?.('payroll');
                }}
                className="rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
              >
                Open Payroll Run
              </button>
            </div>
          </div>
        </div>
      )}

      <PayslipModal payslipId={previewPayslipId} onClose={() => setPreviewPayslipId(null)} />
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  CreditCard,
  Download,
  FileText,
  Lock,
  Pause,
  Play,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { ExportTable } from '../../services/exportTable';
import {
  EmployeeRecord,
  PayrollRecord,
  PayrollSettings,
  SalaryAdvance,
  TaxSlab,
} from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { PayslipModal } from '../../components/PayslipModal';
import { BS_MONTHS, bsToAdPeriod, formatBsAdPeriod } from '../../utils/nepaliCalendar';

export const AdminPayrollPage: React.FC = () => {
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [advances, setAdvances] = useState<SalaryAdvance[]>([]);
  const [taxSlabs, setTaxSlabs] = useState<TaxSlab[]>([]);
  const [settings, setSettings] = useState<PayrollSettings | null>(null);

  const [bsYear, setBsYear] = useState(2083);
  const [bsMonth, setBsMonth] = useState(8); // Mangsir 2083
  const [workingDays, setWorkingDays] = useState(26);
  const [includeDashainBonus, setIncludeDashainBonus] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewPayslipId, setPreviewPayslipId] = useState<number | null>(null);

  const [confirmFinalizeOpen, setConfirmFinalizeOpen] = useState(false);
  const [confirmDeleteAdvance, setConfirmDeleteAdvance] = useState<SalaryAdvance | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<PayrollRecord | null>(null);
  const [adjustForm, setAdjustForm] = useState({
    overtimePay: '0',
    totalBonuses: '0',
    otherDeductions: '0',
  });

  const [paymentTarget, setPaymentTarget] = useState<PayrollRecord | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    paymentMethod: 'bank_transfer',
    transactionReference: `TXN-${Date.now()}`,
    paymentDate: new Date().toISOString().slice(0, 10),
  });

  const [bonusModalOpen, setBonusModalOpen] = useState(false);
  const [bonusForm, setBonusForm] = useState({
    type: 'bonus' as 'bonus' | 'deduction',
    employeeId: '',
    title: '',
    amount: '',
    date: new Date().toISOString().slice(0, 10),
  });

  const [advForm, setAdvForm] = useState({
    employeeId: '',
    title: 'Peski Salary Advance',
    advanceType: 'peski' as 'peski' | 'loan',
    totalAmount: '15000',
    monthlyInstallment: '5000',
    issueDate: new Date().toISOString().slice(0, 10),
  });

  const [calcForm, setCalcForm] = useState({
    maritalStatus: 'single' as 'single' | 'married',
    monthlyBasic: '60000',
    monthlyAllowances: '15000',
    enrollSsf: true,
    citMonthly: '5000',
  });

  const loadData = useCallback(async () => {
    try {
      const [payRes, empRes, advRes, slabRes, setRes] = await Promise.all([
        api.get<{ payrolls: PayrollRecord[] }>('/payroll'),
        api.get<{ employees: EmployeeRecord[] }>('/employees'),
        api.get<{ advances: SalaryAdvance[] }>('/advances'),
        api.get<{ taxSlabs: TaxSlab[] }>('/tax-slabs'),
        api.get<{ settings: PayrollSettings }>('/settings'),
      ]);
      setPayrolls(payRes.data.payrolls);
      setEmployees(empRes.data.employees);
      setAdvances(advRes.data.advances);
      setTaxSlabs(slabRes.data.taxSlabs);
      if (setRes.data.settings) {
        setSettings(setRes.data.settings);
        setBsYear(setRes.data.settings.current_bs_year || 2083);
        setBsMonth(setRes.data.settings.current_bs_month || 8);
        setWorkingDays(setRes.data.settings.working_days_per_month || 26);
      }
      if (empRes.data.employees.length > 0) {
        const firstId = String(empRes.data.employees[0].id);
        setBonusForm((prev) => (prev.employeeId ? prev : { ...prev, employeeId: firstId }));
        setAdvForm((prev) => (prev.employeeId ? prev : { ...prev, employeeId: firstId }));
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const draftIds = payrolls.filter((p) => p.status === 'draft').map((p) => p.id);
  const mappedAd = useMemo(() => bsToAdPeriod(bsYear, bsMonth), [bsYear, bsMonth]);
  const selectedBsMeta = BS_MONTHS[bsMonth - 1];

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await api.post<{ message: string }>('/payroll/generate', {
        month: mappedAd.adMonth,
        year: mappedAd.adYear,
        bsYear,
        bsMonth,
        workingDays,
        includeDashainBonus,
      });
      setNotice(`${selectedBsMeta?.name} ${bsYear}: ${res.data.message}`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleFinalizeAllDrafts = async () => {
    if (draftIds.length === 0) return;
    setError('');
    try {
      const res = await api.patch<{ finalizedCount: number }>('/payroll/finalize', {
        payrollIds: draftIds,
      });
      setConfirmFinalizeOpen(false);
      setNotice(
        `Finalized ${res.data.finalizedCount} payroll records, updated Peski balances, and issued payslips.`
      );
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleSaveAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setError('');
    try {
      await api.put(`/payroll/${adjustTarget.id}/adjust`, {
        overtimePay: Number(adjustForm.overtimePay),
        totalBonuses: Number(adjustForm.totalBonuses),
        otherDeductions: Number(adjustForm.otherDeductions),
      });
      setAdjustTarget(null);
      setNotice('Draft payroll line updated.');
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    setError('');
    try {
      await api.post('/payments', {
        payrollId: paymentTarget.id,
        ...paymentForm,
      });
      setPaymentTarget(null);
      setNotice(`Disbursement recorded for ${paymentTarget.first_name} ${paymentTarget.last_name}.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleAddAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const endpoint = bonusForm.type === 'bonus' ? '/bonuses' : '/deductions';
      await api.post(endpoint, {
        employeeId: Number(bonusForm.employeeId),
        title: bonusForm.title,
        amount: Number(bonusForm.amount),
        date: bonusForm.date,
      });
      setBonusModalOpen(false);
      setBonusForm((prev) => ({ ...prev, title: '', amount: '' }));
      setNotice(`Queued ${bonusForm.type} for the matching payroll cycle.`);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleCreateAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/advances', {
        ...advForm,
        employeeId: Number(advForm.employeeId),
        totalAmount: Number(advForm.totalAmount),
        monthlyInstallment: Number(advForm.monthlyInstallment),
      });
      setNotice('Peski / Staff Loan recorded and queued for automatic monthly recovery.');
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleAdvanceStatus = async (id: number, status: 'active' | 'paused' | 'settled') => {
    try {
      await api.patch(`/advances/${id}`, { status });
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDeleteAdvance = async () => {
    if (!confirmDeleteAdvance) return;
    setError('');
    try {
      await api.delete(`/advances/${confirmDeleteAdvance.id}`);
      setConfirmDeleteAdvance(null);
      setNotice('Peski / loan plan deleted.');
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDownloadCsv = () => {
    ExportTable.toCsv({
      filename: `salarypayroll-${bsYear}-${selectedBsMeta?.name || bsMonth}.csv`,
      columns: [
        {
          header: 'Period (BS / AD)',
          accessor: (p) => formatBsAdPeriod(p.pay_year, p.pay_month, p.bs_year, p.bs_month),
        },
        { header: 'Employee Code', accessor: (p) => p.employee_code },
        { header: 'Employee Name', accessor: (p) => `${p.first_name} ${p.last_name}` },
        { header: 'PAN', accessor: (p) => p.pan_number || p.tax_id_number || '' },
        { header: 'Basic Salary', accessor: (p) => Number(p.basic_salary || 0).toFixed(2) },
        { header: 'Allowances', accessor: (p) => Number(p.total_allowances || 0).toFixed(2) },
        {
          header: 'OT + Bonus',
          accessor: (p) => (Number(p.overtime_pay || 0) + Number(p.total_bonuses || 0)).toFixed(2),
        },
        { header: 'Gross Salary', accessor: (p) => Number(p.gross_salary || 0).toFixed(2) },
        { header: 'TDS Tax', accessor: (p) => Number(p.tax_deduction || 0).toFixed(2) },
        { header: 'SSF (Staff 11%)', accessor: (p) => Number(p.ssf_employee || 0).toFixed(2) },
        { header: 'Peski / Advance', accessor: (p) => Number(p.advance_deduction || 0).toFixed(2) },
        { header: 'Net Salary', accessor: (p) => Number(p.net_salary || 0).toFixed(2) },
        { header: 'Status', accessor: (p) => p.status },
      ],
      rows: payrolls,
    });
  };

  const tdsSimulation = useMemo(() => {
    const basic = Number(calcForm.monthlyBasic || 0);
    const allow = Number(calcForm.monthlyAllowances || 0);
    const grossMonthly = basic + allow;
    const ssfEmp = calcForm.enrollSsf ? basic * ((settings?.ssf_employee_percent ?? 11) / 100) : 0;
    const cit = Number(calcForm.citMonthly || 0);
    const annualCap = settings?.cit_max_annual_limit ?? 300000;
    const annualShield = Math.min(annualCap, (ssfEmp + cit) * 12);
    const annualTaxable = Math.max(0, grossMonthly * 12 - annualShield);

    const slabs = taxSlabs
      .filter((s) => Number(s.is_active) === 1 && s.marital_status === calcForm.maritalStatus)
      .sort((a, b) => Number(a.min_annual_income) - Number(b.min_annual_income));

    const breakdown: Array<{ name: string; taxable: number; rate: number; tax: number }> = [];
    let annualTax = 0;

    for (const s of slabs) {
      const min = Number(s.min_annual_income);
      const max = s.max_annual_income === null ? Infinity : Number(s.max_annual_income);
      let rate = Number(s.tax_rate_percent);
      if (calcForm.enrollSsf && min === 0 && rate <= 1) rate = 0;
      const lower = min > 0 ? Math.floor(min) : 0;
      const slice = annualTaxable > lower ? Math.max(0, Math.min(annualTaxable, max) - lower) : 0;
      const tax = (slice * rate) / 100;
      annualTax += tax;
      breakdown.push({ name: s.slab_name, taxable: slice, rate, tax });
    }

    return {
      grossMonthly,
      ssfEmp,
      annualShield,
      annualTaxable,
      annualTax,
      monthlyTds: annualTax / 12,
      breakdown,
    };
  }, [calcForm, taxSlabs, settings]);

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#047857]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* UNIFIED BS MONTHLY PAYROLL GENERATOR BAR */}
      <form
        onSubmit={handleGenerate}
        className="surface-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-end lg:justify-between"
      >
        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Nepali BS Month</label>
            <select
              value={bsMonth}
              onChange={(e) => {
                const m = Number(e.target.value);
                setBsMonth(m);
                if (m === (settings?.dashain_bonus_month_bs ?? 6)) {
                  setIncludeDashainBonus(Boolean(settings?.dashain_bonus_enabled ?? 1));
                }
              }}
              className="input-modern rounded-xl px-3 py-2 text-xs font-semibold"
            >
              {BS_MONTHS.map((m) => (
                <option key={m.bsMonth} value={m.bsMonth}>
                  {m.name} ({m.adHint})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">BS Year</label>
            <input
              type="number"
              min={2078}
              max={2100}
              value={bsYear}
              onChange={(e) => setBsYear(Number(e.target.value))}
              className="input-modern font-mono w-22 rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Working Days</label>
            <input
              type="number"
              min={1}
              max={31}
              value={workingDays}
              onChange={(e) => setWorkingDays(Number(e.target.value))}
              className="input-modern font-mono w-20 rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#047857]">
            <input
              type="checkbox"
              checked={includeDashainBonus}
              onChange={(e) => setIncludeDashainBonus(e.target.checked)}
              className="accent-[#10B981]"
            />
            Dashain Bonus (1 Mo)
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
          >
            <Play className="h-3.5 w-3.5" />
            1. Generate Draft ({selectedBsMeta?.name} {bsYear})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBonusModalOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <Plus className="h-3.5 w-3.5 text-[#10B981]" />
            Bonus / Deduction
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={payrolls.length === 0}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-[#10B981]" />
            Export CSV
          </button>
          {draftIds.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmFinalizeOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E293B]"
            >
              <Lock className="h-3.5 w-3.5 text-[#34D399]" />
              2. Finalize Drafts ({draftIds.length})
            </button>
          )}
        </div>
      </form>

      {/* UNIFIED MONTHLY PAYROLL RUN LEDGER */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Monthly Payroll Run Ledger ({payrolls.length})
            </h2>
            <p className="text-xs text-slate-500">
              Nepali BS cycles with automated IRD TDS, SSF (31%), EPF, CIT, LOP, and Peski deductions.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-600">
                <th className="px-5 py-3">Period &amp; Staff</th>
                <th className="px-3 py-3 text-right">Basic + Allow</th>
                <th className="px-3 py-3 text-right">OT + Bonus</th>
                <th className="px-3 py-3 text-right">Gross</th>
                <th className="px-3 py-3 text-right">TDS</th>
                <th className="px-3 py-3 text-right">SSF/EPF/CIT</th>
                <th className="px-3 py-3 text-right">LOP + Peski</th>
                <th className="px-3 py-3 text-right">Net Pay</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {payrolls.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-5 py-8 text-center text-sm text-slate-500">
                    No payroll cycles generated yet. Select a BS month above and click Generate Draft.
                  </td>
                </tr>
              ) : (
                payrolls.map((p) => {
                  const statDed =
                    Number(p.ssf_employee || 0) +
                    Number(p.epf_employee || 0) +
                    Number(p.cit_deduction || 0);
                  const lopPeski =
                    Number(p.unpaid_leave_deduction || 0) + Number(p.advance_deduction || 0);
                  return (
                    <tr key={p.id} className="hover:bg-[#ECFDF5]/40">
                      <td className="px-5 py-2.5">
                        <div className="font-semibold text-[#0F172A]">
                          {p.first_name} {p.last_name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {formatBsAdPeriod(p.pay_year, p.pay_month, p.bs_year, p.bs_month)} ·{' '}
                          {p.employee_code}
                        </div>
                      </td>
                      <td className="font-mono px-3 py-2.5 text-right text-slate-700">
                        {formatMoney(Number(p.basic_salary) + Number(p.total_allowances))}
                      </td>
                      <td className="font-mono px-3 py-2.5 text-right text-slate-700">
                        {formatMoney(Number(p.overtime_pay) + Number(p.total_bonuses))}
                      </td>
                      <td className="font-mono px-3 py-2.5 text-right font-semibold text-[#0F172A]">
                        {formatMoney(p.gross_salary)}
                      </td>
                      <td className="font-mono px-3 py-2.5 text-right text-slate-600">
                        -{formatMoney(p.tax_deduction)}
                      </td>
                      <td className="font-mono px-3 py-2.5 text-right text-slate-600">
                        -{formatMoney(statDed > 0 ? statDed : p.other_deductions)}
                      </td>
                      <td className="font-mono px-3 py-2.5 text-right text-slate-600">
                        -{formatMoney(lopPeski)}
                      </td>
                      <td className="font-mono px-3 py-2.5 text-right">
                        <span className="inline-block rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-bold text-[#047857]">
                          {formatMoney(p.net_salary)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {p.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustTarget(p);
                                setAdjustForm({
                                  overtimePay: String(p.overtime_pay),
                                  totalBonuses: String(p.total_bonuses),
                                  otherDeductions: String(p.other_deductions),
                                });
                              }}
                              className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                            >
                              Adjust
                            </button>
                          )}
                          {p.status === 'finalized' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentTarget(p);
                                setPaymentForm({
                                  paymentMethod: 'bank_transfer',
                                  transactionReference: `TXN-${p.pay_year}${String(
                                    p.pay_month
                                  ).padStart(2, '0')}-${p.id}`,
                                  paymentDate: new Date().toISOString().slice(0, 10),
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#059669]"
                            >
                              <CreditCard className="h-3 w-3" />
                              Disburse
                            </button>
                          )}
                          {p.payslip_id && (
                            <button
                              type="button"
                              onClick={() => setPreviewPayslipId(p.payslip_id)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                              Payslip
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* BOTTOM UNIFIED ROW: PESKI ADVANCES (7 COL) + TDS TAX SLAB SIMULATOR (5 COL) */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* Salary Advances & Deductions (Peski / Loans) */}
        <div className="surface-card overflow-hidden rounded-2xl lg:col-span-7">
          <div className="flex items-center justify-between bg-[#0F172A] px-5 py-3 text-white">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#34D399]" />
              <h2 className="font-display text-xs font-bold tracking-wide uppercase">
                Salary Advances &amp; Deductions (Peski / Loans)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#A7F3D0]">{advances.length} plans</span>
          </div>

          <form
            onSubmit={handleCreateAdvance}
            className="grid grid-cols-2 gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs sm:grid-cols-6"
          >
            <select
              value={advForm.employeeId}
              onChange={(e) => setAdvForm({ ...advForm, employeeId: e.target.value })}
              className="input-modern rounded-xl px-2.5 py-1.5 sm:col-span-2"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.employee_code} — {e.first_name} {e.last_name}
                </option>
              ))}
            </select>
            <select
              value={advForm.advanceType}
              onChange={(e) =>
                setAdvForm({ ...advForm, advanceType: e.target.value as 'peski' | 'loan' })
              }
              className="input-modern rounded-xl px-2 py-1.5"
            >
              <option value="peski">Peski</option>
              <option value="loan">Loan</option>
            </select>
            <input
              type="number"
              min="1"
              required
              value={advForm.totalAmount}
              onChange={(e) => setAdvForm({ ...advForm, totalAmount: e.target.value })}
              placeholder="Total NPR"
              className="input-modern font-mono rounded-xl px-2.5 py-1.5"
            />
            <input
              type="number"
              min="1"
              required
              value={advForm.monthlyInstallment}
              onChange={(e) => setAdvForm({ ...advForm, monthlyInstallment: e.target.value })}
              placeholder="EMI / mo"
              className="input-modern font-mono rounded-xl px-2.5 py-1.5"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#10B981] px-3 py-1.5 font-semibold text-white hover:bg-[#059669]"
            >
              <Plus className="h-3.5 w-3.5" />
              Issue
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-white font-semibold text-slate-600">
                  <th className="px-4 py-2.5">Staff &amp; Purpose</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-3 py-2.5 text-right">EMI / Mo</th>
                  <th className="px-3 py-2.5 text-right">Remaining</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {advances.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      No Peski advances or staff loans recorded.
                    </td>
                  </tr>
                ) : (
                  advances.map((a) => (
                    <tr key={a.id} className="hover:bg-[#ECFDF5]/40">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-[#0F172A]">
                          {a.first_name} {a.last_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {a.advance_type.toUpperCase()} · {a.title}
                        </div>
                      </td>
                      <td className="font-mono px-3 py-2.5 text-right text-slate-700">
                        {formatMoney(a.total_amount)}
                      </td>
                      <td className="font-mono px-3 py-2.5 text-right text-slate-700">
                        {formatMoney(a.monthly_installment)}
                      </td>
                      <td className="font-mono px-3 py-2.5 text-right font-bold text-[#047857]">
                        {formatMoney(a.remaining_balance)}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {a.status !== 'settled' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAdvanceStatus(a.id, a.status === 'active' ? 'paused' : 'active')
                              }
                              className="rounded-lg border border-[#E2E8F0] p-1 text-slate-600 hover:bg-[#F8FAFC]"
                              title={a.status === 'active' ? 'Pause deduction' : 'Resume'}
                            >
                              <Pause className="h-3 w-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAdvance(a)}
                            className="rounded-lg border border-[#E2E8F0] p-1 text-red-600 hover:bg-red-50"
                            title="Delete"
                            aria-label={`Delete ${a.title}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* TDS Tax Slab Calculator & Live Slab Review */}
        <div className="surface-card overflow-hidden rounded-2xl lg:col-span-5">
          <div className="flex items-center gap-2 bg-[#0F172A] px-5 py-3 text-white">
            <Calculator className="h-4 w-4 text-[#34D399]" />
            <h2 className="font-display text-xs font-bold tracking-wide uppercase">
              Nepal IRD TDS Tax Slab Calculator
            </h2>
          </div>
          <div className="space-y-3 p-4 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block font-medium text-slate-600">Marital Status</label>
                <select
                  value={calcForm.maritalStatus}
                  onChange={(e) =>
                    setCalcForm({
                      ...calcForm,
                      maritalStatus: e.target.value as 'single' | 'married',
                    })
                  }
                  className="input-modern w-full rounded-xl px-2.5 py-1.5"
                >
                  <option value="single">Single (5L Base)</option>
                  <option value="married">Married (6L Base)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-600">Monthly Basic (NPR)</label>
                <input
                  type="number"
                  value={calcForm.monthlyBasic}
                  onChange={(e) => setCalcForm({ ...calcForm, monthlyBasic: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-600">Allowances (NPR)</label>
                <input
                  type="number"
                  value={calcForm.monthlyAllowances}
                  onChange={(e) => setCalcForm({ ...calcForm, monthlyAllowances: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-600">Monthly CIT (NPR)</label>
                <input
                  type="number"
                  value={calcForm.citMonthly}
                  onChange={(e) => setCalcForm({ ...calcForm, citMonthly: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-2.5 py-1.5"
                />
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={calcForm.enrollSsf}
                onChange={(e) => setCalcForm({ ...calcForm, enrollSsf: e.target.checked })}
                className="accent-[#10B981]"
              />
              SSF Enrolled (11% deductible + 1% SST waived)
            </label>

            <div className="space-y-1 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3">
              <div className="flex justify-between text-slate-600">
                <span>Annual Taxable Income</span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {formatMoney(tdsSimulation.annualTaxable)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Retirement Shield (SSF + CIT)</span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  -{formatMoney(tdsSimulation.annualShield)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#A7F3D0] pt-1.5 text-sm font-bold text-[#047857]">
                <span>Monthly TDS Withholding</span>
                <span className="font-mono">{formatMoney(tdsSimulation.monthlyTds)}</span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-600">
                    <th className="px-3 py-2">Bracket</th>
                    <th className="px-2 py-2 text-right">Taxable</th>
                    <th className="px-2 py-2 text-right">Rate</th>
                    <th className="px-3 py-2 text-right">Annual Tax</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {tdsSimulation.breakdown.map((row) => (
                    <tr key={row.name}>
                      <td className="px-3 py-1.5 font-medium text-[#0F172A]">{row.name}</td>
                      <td className="font-mono px-2 py-1.5 text-right text-slate-600">
                        {formatMoney(row.taxable)}
                      </td>
                      <td className="font-mono px-2 py-1.5 text-right">{row.rate}%</td>
                      <td className="font-mono px-3 py-1.5 text-right font-semibold text-[#047857]">
                        {formatMoney(row.tax)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Confirm Finalize Modal */}
      {confirmFinalizeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Finalize Draft Payroll?
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              This will lock {draftIds.length} draft payroll entries, decrement active Peski advance
              balances, and issue immutable official payslips.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmFinalizeOpen(false)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleFinalizeAllDrafts}
                className="inline-flex items-center gap-1 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
              >
                <Check className="h-3.5 w-3.5" />
                Approve &amp; Lock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adjust Draft Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-4 text-white">
              <h3 className="font-display text-sm font-bold">
                Adjust Draft: {adjustTarget.first_name} {adjustTarget.last_name}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="rounded-lg p-1 text-slate-300 hover:bg-[#1E293B] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAdjust} className="space-y-3 px-5 py-4">
              <div>
                <label className="mb-1 block text-xs text-slate-600">Overtime Pay (NPR)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={adjustForm.overtimePay}
                  onChange={(e) => setAdjustForm({ ...adjustForm, overtimePay: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Total Bonuses (NPR)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={adjustForm.totalBonuses}
                  onChange={(e) => setAdjustForm({ ...adjustForm, totalBonuses: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Other Deductions (NPR)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={adjustForm.otherDeductions}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, otherDeductions: e.target.value })
                  }
                  className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
                >
                  Save Draft
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {paymentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-4 text-white">
              <h3 className="font-display text-sm font-bold">
                Disburse Salary ({formatMoney(paymentTarget.net_salary)})
              </h3>
              <button
                type="button"
                onClick={() => setPaymentTarget(null)}
                className="rounded-lg p-1 text-slate-300 hover:bg-[#1E293B] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-3 px-5 py-4">
              <div>
                <label className="mb-1 block text-xs text-slate-600">Payment Method</label>
                <select
                  value={paymentForm.paymentMethod}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })
                  }
                  className="input-modern w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cheque">Cheque</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Transaction Reference</label>
                <input
                  required
                  value={paymentForm.transactionReference}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, transactionReference: e.target.value })
                  }
                  className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Payment Date</label>
                <input
                  type="date"
                  required
                  value={paymentForm.paymentDate}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setPaymentTarget(null)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
                >
                  Disburse Salary
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bonus/Deduction Modal */}
      {bonusModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-4 text-white">
              <h3 className="font-display text-sm font-bold">Record One-Time Bonus or Deduction</h3>
              <button
                type="button"
                onClick={() => setBonusModalOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-[#1E293B] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddAdjustment} className="space-y-3 px-5 py-4">
              <div>
                <label className="mb-1 block text-xs text-slate-600">Type</label>
                <select
                  value={bonusForm.type}
                  onChange={(e) =>
                    setBonusForm({ ...bonusForm, type: e.target.value as 'bonus' | 'deduction' })
                  }
                  className="input-modern w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="bonus">Bonus / Allowance Addition</option>
                  <option value="deduction">Manual Deduction</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Employee</label>
                <select
                  value={bonusForm.employeeId}
                  onChange={(e) => setBonusForm({ ...bonusForm, employeeId: e.target.value })}
                  className="input-modern w-full rounded-xl px-3 py-2 text-sm"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employee_code} — {e.first_name} {e.last_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Title / Reason</label>
                <input
                  required
                  value={bonusForm.title}
                  onChange={(e) => setBonusForm({ ...bonusForm, title: e.target.value })}
                  placeholder="e.g. Dashain Bonus / Fine"
                  className="input-modern w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Amount (NPR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={bonusForm.amount}
                    onChange={(e) => setBonusForm({ ...bonusForm, amount: e.target.value })}
                    className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Effective Date</label>
                  <input
                    type="date"
                    required
                    value={bonusForm.date}
                    onChange={(e) => setBonusForm({ ...bonusForm, date: e.target.value })}
                    className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setBonusModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDeleteAdvance && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Delete Advance / Loan Plan?
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              Remove &ldquo;{confirmDeleteAdvance.title}&rdquo; for{' '}
              {confirmDeleteAdvance.first_name} {confirmDeleteAdvance.last_name}? This cannot be
              undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteAdvance(null)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAdvance}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <PayslipModal payslipId={previewPayslipId} onClose={() => setPreviewPayslipId(null)} />
    </div>
  );
};

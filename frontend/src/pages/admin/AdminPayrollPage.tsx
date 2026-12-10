import React, { useCallback, useEffect, useState } from 'react';
import { Check, CreditCard, Download, FileText, Lock, Play, Plus, X } from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { ExportTable } from '../../services/exportTable';
import { EmployeeRecord, PayrollRecord } from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { PayslipModal } from '../../components/PayslipModal';

export const AdminPayrollPage: React.FC = () => {
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [month, setMonth] = useState(12);
  const [year, setYear] = useState(2026);
  const [workingDays, setWorkingDays] = useState(22);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewPayslipId, setPreviewPayslipId] = useState<number | null>(null);

  const [confirmFinalizeOpen, setConfirmFinalizeOpen] = useState(false);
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

  const loadData = useCallback(async () => {
    try {
      const [payRes, empRes] = await Promise.all([
        api.get<{ payrolls: PayrollRecord[] }>('/payroll'),
        api.get<{ employees: EmployeeRecord[] }>('/employees'),
      ]);
      setPayrolls(payRes.data.payrolls);
      setEmployees(empRes.data.employees);
      setBonusForm((prev) =>
        prev.employeeId || empRes.data.employees.length === 0
          ? prev
          : { ...prev, employeeId: String(empRes.data.employees[0].id) }
      );
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const draftIds = payrolls.filter((p) => p.status === 'draft').map((p) => p.id);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await api.post<{ message: string }>('/payroll/generate', {
        month,
        year,
        workingDays,
      });
      setNotice(res.data.message);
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
      setNotice(`Finalized ${res.data.finalizedCount} payroll records and generated immutable payslips.`);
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
      setNotice(
        `Queued ${bonusForm.type} for inclusion when generating payroll for that month.`
      );
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDownloadCsv = () => {
    ExportTable.toCsv({
      filename: `salaryall-payroll-${year}-${String(month).padStart(2, '0')}.csv`,
      columns: [
        {
          header: 'Period',
          accessor: (p) => `${p.pay_year}-${String(p.pay_month).padStart(2, '0')}`,
        },
        { header: 'Employee Code', accessor: (p) => p.employee_code },
        { header: 'Employee Name', accessor: (p) => `${p.first_name} ${p.last_name}` },
        { header: 'Department', accessor: (p) => p.department_name },
        { header: 'Working Days', accessor: (p) => p.working_days },
        { header: 'Unpaid Leave Days', accessor: (p) => p.unpaid_leave_days },
        { header: 'Basic Salary', accessor: (p) => Number(p.basic_salary || 0).toFixed(2) },
        { header: 'Allowances', accessor: (p) => Number(p.total_allowances || 0).toFixed(2) },
        { header: 'Overtime Pay', accessor: (p) => Number(p.overtime_pay || 0).toFixed(2) },
        { header: 'Bonuses', accessor: (p) => Number(p.total_bonuses || 0).toFixed(2) },
        { header: 'Gross Salary', accessor: (p) => Number(p.gross_salary || 0).toFixed(2) },
        { header: 'Tax Deduction', accessor: (p) => Number(p.tax_deduction || 0).toFixed(2) },
        {
          header: 'Unpaid Leave Deduction',
          accessor: (p) => Number(p.unpaid_leave_deduction || 0).toFixed(2),
        },
        { header: 'Other Deductions', accessor: (p) => Number(p.other_deductions || 0).toFixed(2) },
        { header: 'Net Salary', accessor: (p) => Number(p.net_salary || 0).toFixed(2) },
        { header: 'Status', accessor: (p) => p.status },
        { header: 'Payslip Number', accessor: (p) => p.payslip_number || '' },
      ],
      rows: payrolls,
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

      {/* 3-Step Payroll Cycle Controls */}
      <form
        onSubmit={handleGenerate}
        className="surface-card flex flex-col gap-4 rounded-2xl p-5 lg:flex-row lg:items-end lg:justify-between"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Month</label>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="input-modern rounded-xl px-3 py-2 text-xs font-medium"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {new Date(2026, m - 1, 1).toLocaleString('en-US', { month: 'long' })}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Year</label>
            <input
              type="number"
              min={2020}
              max={2100}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="input-modern font-mono w-24 rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Working Days</label>
            <input
              type="number"
              min={1}
              max={31}
              value={workingDays}
              onChange={(e) => setWorkingDays(Number(e.target.value))}
              className="input-modern font-mono w-24 rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#FF6B35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FE6733]"
          >
            <Play className="h-3.5 w-3.5" />
            1. Generate Draft Payroll
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBonusModalOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CDCED1] bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-[#FAF8F5]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Bonus / Deduction
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={payrolls.length === 0}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CDCED1] bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-[#FAF8F5] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </button>
          {draftIds.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmFinalizeOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              <Lock className="h-3.5 w-3.5" />
              2. Finalize Drafts ({draftIds.length})
            </button>
          )}
        </div>
      </form>

      {/* Payroll Table */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#FAF8F5] text-xs font-medium text-zinc-500">
                <th className="px-5 py-3">Period &amp; Employee</th>
                <th className="px-4 py-3 text-right">Basic + Allow</th>
                <th className="px-4 py-3 text-right">OT + Bonus</th>
                <th className="px-4 py-3 text-right">Gross</th>
                <th className="px-4 py-3 text-right">Tax + LOP + PF</th>
                <th className="px-4 py-3 text-right">Net Pay</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8E1]">
              {payrolls.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-sm text-zinc-500">
                    No payroll cycles generated yet. Select a month and generate draft payroll.
                  </td>
                </tr>
              ) : (
                payrolls.map((p) => {
                  const totalDed =
                    Number(p.tax_deduction) +
                    Number(p.unpaid_leave_deduction) +
                    Number(p.other_deductions);
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-[#FFF8F2]/60">
                      <td className="px-5 py-3">
                        <div className="font-medium text-zinc-950">
                          {p.first_name} {p.last_name}
                        </div>
                        <div className="font-mono text-xs text-zinc-500">
                          {p.pay_year}-{String(p.pay_month).padStart(2, '0')} · {p.employee_code}
                        </div>
                      </td>
                      <td className="font-mono px-4 py-3 text-right text-xs text-zinc-700">
                        {formatMoney(Number(p.basic_salary) + Number(p.total_allowances))}
                      </td>
                      <td className="font-mono px-4 py-3 text-right text-xs text-zinc-700">
                        {formatMoney(Number(p.overtime_pay) + Number(p.total_bonuses))}
                      </td>
                      <td className="font-mono px-4 py-3 text-right text-xs font-medium text-zinc-950">
                        {formatMoney(p.gross_salary)}
                      </td>
                      <td className="font-mono px-4 py-3 text-right text-xs text-zinc-600">
                        -{formatMoney(totalDed)}
                      </td>
                      <td className="font-mono px-4 py-3 text-right text-sm font-semibold text-[#C94518]">
                        {formatMoney(p.net_salary)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-5 py-3 text-right">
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
                              className="whitespace-nowrap rounded-lg border border-[#CDCED1] bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-[#FAF8F5]"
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
                                  transactionReference: `TXN-${p.pay_year}${String(p.pay_month).padStart(2, '0')}-${p.id}`,
                                  paymentDate: new Date().toISOString().slice(0, 10),
                                });
                              }}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#FF6B35] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#FE6733]"
                            >
                              <CreditCard className="h-3 w-3" />
                              Pay
                            </button>
                          )}
                          {p.payslip_id && (
                            <button
                              type="button"
                              onClick={() => setPreviewPayslipId(p.payslip_id)}
                              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#C94518] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5" />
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

      {/* Confirm Finalize Modal */}
      {confirmFinalizeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <h3 className="font-display text-base font-semibold text-zinc-950">
              Finalize Draft Payroll?
            </h3>
            <p className="mt-2 text-xs text-zinc-600">
              This will lock {draftIds.length} draft payroll entries inside a database transaction
              and generate immutable official payslip numbers. Finalized figures cannot be altered
              by future salary structure updates.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmFinalizeOpen(false)}
                className="whitespace-nowrap rounded-xl border border-[#CDCED1] px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-[#F1F1F1]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleFinalizeAllDrafts}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-[#FF6B35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FE6733]"
              >
                <Check className="h-3.5 w-3.5" />
                Confirm &amp; Lock Payroll
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adjust Draft Modal */}
      {adjustTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E2DC] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] px-5 py-4">
              <h3 className="font-display text-sm font-semibold text-zinc-950">
                Adjust Draft: {adjustTarget.first_name} {adjustTarget.last_name}
              </h3>
              <button type="button" onClick={() => setAdjustTarget(null)} className="rounded-lg p-1 text-zinc-500 hover:bg-[#F1F1F1]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAdjust} className="space-y-3 px-5 py-4">
              <div>
                <label className="mb-1 block text-xs text-zinc-600">Overtime Pay</label>
                <input type="number" step="0.01" min="0" value={adjustForm.overtimePay} onChange={(e) => setAdjustForm({ ...adjustForm, overtimePay: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-600">Total Bonuses</label>
                <input type="number" step="0.01" min="0" value={adjustForm.totalBonuses} onChange={(e) => setAdjustForm({ ...adjustForm, totalBonuses: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-600">PF &amp; Other Deductions</label>
                <input type="number" step="0.01" min="0" value={adjustForm.otherDeductions} onChange={(e) => setAdjustForm({ ...adjustForm, otherDeductions: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E2DC] pt-3">
                <button type="button" onClick={() => setAdjustTarget(null)} className="whitespace-nowrap rounded-xl border border-[#CDCED1] px-3.5 py-2 text-xs text-zinc-700 hover:bg-[#F1F1F1]">Cancel</button>
                <button type="submit" className="whitespace-nowrap rounded-xl bg-[#FF6B35] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#FE6733]">Save Draft</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {paymentTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E2DC] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] px-5 py-4">
              <h3 className="font-display text-sm font-semibold text-zinc-950">
                Disburse Payment ({formatMoney(paymentTarget.net_salary)})
              </h3>
              <button type="button" onClick={() => setPaymentTarget(null)} className="rounded-lg p-1 text-zinc-500 hover:bg-[#F1F1F1]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-3 px-5 py-4">
              <div>
                <label className="mb-1 block text-xs text-zinc-600">Payment Method</label>
                <select value={paymentForm.paymentMethod} onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2 text-sm">
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cheque">Cheque</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-600">Transaction Reference</label>
                <input required value={paymentForm.transactionReference} onChange={(e) => setPaymentForm({ ...paymentForm, transactionReference: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-600">Payment Date</label>
                <input type="date" required value={paymentForm.paymentDate} onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E2DC] pt-3">
                <button type="button" onClick={() => setPaymentTarget(null)} className="whitespace-nowrap rounded-xl border border-[#CDCED1] px-3.5 py-2 text-xs text-zinc-700 hover:bg-[#F1F1F1]">Cancel</button>
                <button type="submit" className="whitespace-nowrap rounded-xl bg-[#FF6B35] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#FE6733]">Confirm Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bonus/Deduction Modal */}
      {bonusModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E2DC] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] px-5 py-4">
              <h3 className="font-display text-sm font-semibold text-zinc-950">Record Bonus or Deduction</h3>
              <button type="button" onClick={() => setBonusModalOpen(false)} className="rounded-lg p-1 text-zinc-500 hover:bg-[#F1F1F1]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddAdjustment} className="space-y-3 px-5 py-4">
              <div>
                <label className="mb-1 block text-xs text-zinc-600">Type</label>
                <select value={bonusForm.type} onChange={(e) => setBonusForm({ ...bonusForm, type: e.target.value as 'bonus' | 'deduction' })} className="input-modern w-full rounded-xl px-3 py-2 text-sm">
                  <option value="bonus">Bonus (Addition)</option>
                  <option value="deduction">Manual Deduction</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-600">Employee</label>
                <select value={bonusForm.employeeId} onChange={(e) => setBonusForm({ ...bonusForm, employeeId: e.target.value })} className="input-modern w-full rounded-xl px-3 py-2 text-sm">
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_code} — {e.first_name} {e.last_name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-600">Title / Reason</label>
                <input required value={bonusForm.title} onChange={(e) => setBonusForm({ ...bonusForm, title: e.target.value })} placeholder="e.g. Performance Bonus" className="input-modern w-full rounded-xl px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-600">Amount</label>
                  <input type="number" step="0.01" min="1" required value={bonusForm.amount} onChange={(e) => setBonusForm({ ...bonusForm, amount: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-600">Effective Date</label>
                  <input type="date" required value={bonusForm.date} onChange={(e) => setBonusForm({ ...bonusForm, date: e.target.value })} className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E2DC] pt-3">
                <button type="button" onClick={() => setBonusModalOpen(false)} className="whitespace-nowrap rounded-xl border border-[#CDCED1] px-3.5 py-2 text-xs text-zinc-700 hover:bg-[#F1F1F1]">Cancel</button>
                <button type="submit" className="whitespace-nowrap rounded-xl bg-[#FF6B35] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#FE6733]">Save Entry</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PayslipModal payslipId={previewPayslipId} onClose={() => setPreviewPayslipId(null)} />
    </div>
  );
};

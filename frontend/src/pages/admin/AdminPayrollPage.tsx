import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { ExportTable } from '../../services/exportTable';
import {
  EmployeeRecord,
  EsewaInitiateResponse,
  EsewaTransactionStatus,
  PayrollPeriodPreview,
  PayrollRecord,
  PayrollSettings,
  SalaryAdvance,
} from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { PayslipModal } from '../../components/PayslipModal';
import { BS_MONTHS, bsToAdPeriod, formatBsAdPeriod } from '../../utils/nepaliCalendar';
import { maskBankAccountNumber } from '../../utils/bankMask';

export const AdminPayrollPage: React.FC = () => {
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [advances, setAdvances] = useState<SalaryAdvance[]>([]);
  const [settings, setSettings] = useState<PayrollSettings | null>(null);

  const [bsYear, setBsYear] = useState(2083);
  const [bsMonth, setBsMonth] = useState(8); // Mangsir 2083
  const [workingDays, setWorkingDays] = useState(26);
  const [includeDashainBonus, setIncludeDashainBonus] = useState(false);
  const periodInitializedRef = useRef(false);

  const [periodPreview, setPeriodPreview] = useState<PayrollPeriodPreview | null>(null);
  const [selectionMode, setSelectionMode] = useState<'all' | 'specific'>('all');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<number[]>([]);
  const [showAllPeriods, setShowAllPeriods] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [correctionTarget, setCorrectionTarget] = useState<PayrollRecord | null>(null);
  const [correctionForm, setCorrectionForm] = useState({
    type: 'addition' as 'addition' | 'deduction',
    title: '',
    amount: '',
    effectiveDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });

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
  const [esewaInitiating, setEsewaInitiating] = useState(false);
  const [esewaError, setEsewaError] = useState('');
  const [pendingEsewaTx, setPendingEsewaTx] = useState<{
    transactionUuid: string;
    employeeName: string;
    amount: string;
    payrollId: number;
  } | null>(null);
  const esewaPopupRef = useRef<Window | null>(null);
  const esewaPollRef = useRef<number | null>(null);
  const esewaCheckingRef = useRef(false);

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
      const [payRes, empRes, advRes, setRes] = await Promise.all([
        api.get<{ payrolls: PayrollRecord[] }>('/payroll'),
        api.get<{ employees: EmployeeRecord[] }>('/employees'),
        api.get<{ advances: SalaryAdvance[] }>('/advances'),
        api.get<{ settings: PayrollSettings }>('/settings'),
      ]);
      setPayrolls(payRes.data.payrolls);
      setEmployees(empRes.data.employees);
      setAdvances(advRes.data.advances);
      if (setRes.data.settings) {
        setSettings(setRes.data.settings);
        if (!periodInitializedRef.current) {
          periodInitializedRef.current = true;
          const initMonth = setRes.data.settings.current_bs_month || 8;
          setBsYear(setRes.data.settings.current_bs_year || 2083);
          setBsMonth(initMonth);
          setWorkingDays(setRes.data.settings.working_days_per_month || 26);
          setIncludeDashainBonus(
            initMonth === (setRes.data.settings.dashain_bonus_month_bs ?? 6) &&
              Boolean(setRes.data.settings.dashain_bonus_enabled ?? 1)
          );
        }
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

  const mappedAd = useMemo(() => bsToAdPeriod(bsYear, bsMonth), [bsYear, bsMonth]);
  const selectedBsMeta = BS_MONTHS[bsMonth - 1];
  const selectedPeriodLabel = `${selectedBsMeta?.name || `Month ${bsMonth}`} ${bsYear}`;

  const loadPeriodPreview = useCallback(async () => {
    try {
      const res = await api.post<{ preview: PayrollPeriodPreview }>('/payroll/preview', {
        month: mappedAd.adMonth,
        year: mappedAd.adYear,
        bsYear,
        bsMonth,
        workingDays,
        includeDashainBonus,
        employeeIds:
          selectionMode === 'specific' && selectedEmployeeIds.length > 0
            ? selectedEmployeeIds
            : undefined,
      });
      setPeriodPreview(res.data.preview);
    } catch {
      // Keep previous summary visible during transient updates
    }
  }, [mappedAd.adMonth, mappedAd.adYear, bsYear, bsMonth, workingDays, includeDashainBonus, selectionMode, selectedEmployeeIds]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPeriodPreview();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loadPeriodPreview]);

  const displayedPayrolls = useMemo(() => {
    if (showAllPeriods) return payrolls;
    return payrolls.filter(
      (p) =>
        (p.bs_year && p.bs_month
          ? p.bs_year === bsYear && p.bs_month === bsMonth
          : p.pay_year === mappedAd.adYear && p.pay_month === mappedAd.adMonth)
    );
  }, [payrolls, showAllPeriods, bsYear, bsMonth, mappedAd.adYear, mappedAd.adMonth]);

  const draftIds = displayedPayrolls.filter((p) => p.status === 'draft').map((p) => p.id);

  const periodOtTotals = useMemo(() => {
    const list = periodPreview?.employees || [];
    const approved = list.reduce((s, e) => s + Number(e.approved_ot_hours || 0), 0);
    const pending = list.reduce((s, e) => s + Number(e.pending_ot_hours || 0), 0);
    return { approved, pending };
  }, [periodPreview]);

  const toggleEmployeeSelection = (empId: number) => {
    setSelectedEmployeeIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (selectionMode === 'specific' && selectedEmployeeIds.length === 0) {
      setError('Please select at least one eligible employee, or switch to All Employees.');
      return;
    }
    const targetBsYear = bsYear;
    const targetBsMonth = bsMonth;
    const targetAd = bsToAdPeriod(targetBsYear, targetBsMonth);
    const targetLabel = `${BS_MONTHS[targetBsMonth - 1]?.name || `Month ${targetBsMonth}`} ${targetBsYear}`;

    setGenerating(true);
    try {
      const res = await api.post<{ message: string; bsLabel?: string }>('/payroll/generate', {
        month: targetAd.adMonth,
        year: targetAd.adYear,
        bsYear: targetBsYear,
        bsMonth: targetBsMonth,
        workingDays,
        includeDashainBonus,
        employeeIds: selectionMode === 'specific' ? selectedEmployeeIds : undefined,
      });
      setShowAllPeriods(false);
      const serverLabel = res.data.bsLabel || targetLabel;
      setNotice(
        res.data.message.includes(serverLabel)
          ? res.data.message
          : `${serverLabel}: ${res.data.message}`
      );
      await Promise.all([loadData(), loadPeriodPreview()]);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setGenerating(false);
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
        `Finalized ${res.data.finalizedCount} payroll record(s) for ${selectedPeriodLabel}, updated Peski balances, and issued payslips.`
      );
      await Promise.all([loadData(), loadPeriodPreview()]);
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
      await Promise.all([loadData(), loadPeriodPreview()]);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionTarget) return;
    setError('');
    try {
      const res = await api.post<{ message: string }>(`/payroll/${correctionTarget.id}/correction`, {
        type: correctionForm.type,
        title: correctionForm.title,
        amount: Number(correctionForm.amount),
        effectiveDate: correctionForm.effectiveDate,
        reason: correctionForm.reason,
      });
      setCorrectionTarget(null);
      setCorrectionForm({
        type: 'addition',
        title: '',
        amount: '',
        effectiveDate: new Date().toISOString().slice(0, 10),
        reason: '',
      });
      setNotice(res.data.message);
      await Promise.all([loadData(), loadPeriodPreview()]);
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

  const stopEsewaWatcher = useCallback(() => {
    if (esewaPollRef.current !== null) {
      window.clearInterval(esewaPollRef.current);
      esewaPollRef.current = null;
    }
  }, []);

  const checkPendingEsewaStatus = useCallback(
    async (transactionUuid: string, fromReturn = false) => {
      if (esewaCheckingRef.current) return;
      esewaCheckingRef.current = true;
      try {
        const res = await api.get<{ transaction: EsewaTransactionStatus }>(
          `/payments/esewa/transactions/${encodeURIComponent(transactionUuid)}`
        );
        const tx = res.data.transaction;
        await loadData();

        if (tx.status === 'complete') {
          stopEsewaWatcher();
          setPendingEsewaTx(null);
          setEsewaError('');
          setPaymentTarget(null);
          setNotice(
            `eSewa Test Mode payment verified and recorded as paid (Ref: ${tx.ref_id || tx.transaction_uuid}).`
          );
        } else if (
          tx.status === 'failed' ||
          tx.status === 'cancelled' ||
          tx.status === 'verification_failed'
        ) {
          stopEsewaWatcher();
          setPendingEsewaTx(null);
          setEsewaError(
            tx.status === 'cancelled'
              ? 'eSewa Test Mode payment was cancelled. No salary was marked as paid.'
              : tx.status === 'verification_failed'
                ? 'eSewa payment verification failed. The salary remains finalized and unpaid.'
                : 'eSewa Test Mode payment failed. No salary was marked as paid.'
          );
        } else if (fromReturn) {
          setNotice(
            'Checked eSewa Test Mode status: payment is still pending. Complete or cancel it in the eSewa window, then return here.'
          );
        }
      } catch {
        // Keep silent during background polling; explicit refresh surfaces any real issue
      } finally {
        esewaCheckingRef.current = false;
      }
    },
    [loadData, stopEsewaWatcher]
  );

  useEffect(() => {
    if (!pendingEsewaTx) {
      stopEsewaWatcher();
      return;
    }

    const txUuid = pendingEsewaTx.transactionUuid;
    const handleMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; transactionUuid?: string } | null;
      if (!data || data.type !== 'esewa-payment-finished') return;
      if (data.transactionUuid && data.transactionUuid !== txUuid) return;
      void checkPendingEsewaStatus(txUuid, true);
    };
    const handleFocus = () => {
      void checkPendingEsewaStatus(txUuid, false);
    };

    window.addEventListener('message', handleMessage);
    window.addEventListener('focus', handleFocus);

    esewaPollRef.current = window.setInterval(() => {
      const popup = esewaPopupRef.current;
      if (popup && popup.closed) {
        esewaPopupRef.current = null;
        void checkPendingEsewaStatus(txUuid, true);
      }
    }, 1000);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('focus', handleFocus);
      stopEsewaWatcher();
    };
  }, [pendingEsewaTx, checkPendingEsewaStatus, stopEsewaWatcher]);

  useEffect(() => () => stopEsewaWatcher(), [stopEsewaWatcher]);

  const submitEsewaFormInPopup = (
    formUrl: string,
    fields: Record<string, string>,
    popup: Window | null
  ) => {
    const appendAndSubmit = (doc: Document, target?: string) => {
      const form = doc.createElement('form');
      form.method = 'POST';
      form.action = formUrl;
      if (target) form.target = target;
      form.style.display = 'none';
      for (const [key, value] of Object.entries(fields)) {
        const input = doc.createElement('input');
        input.type = 'hidden';
        input.name = key;
        input.value = String(value);
        form.appendChild(input);
      }
      doc.body.appendChild(form);
      form.submit();
      if (target) {
        doc.body.removeChild(form);
      }
    };

    if (popup && !popup.closed) {
      try {
        popup.document.title = 'Redirecting to eSewa Test Mode...';
        popup.document.body.replaceChildren();
        const msg = popup.document.createElement('p');
        msg.textContent = 'Connecting to eSewa ePay v2 (Test Mode)... Please wait.';
        msg.style.fontFamily = 'system-ui, sans-serif';
        msg.style.padding = '24px';
        msg.style.color = '#0F172A';
        popup.document.body.appendChild(msg);
        appendAndSubmit(popup.document);
        return;
      } catch {
        // Fallback below if popup document cannot be written
      }
    }
    appendAndSubmit(document, '_blank');
  };

  const handlePayWithEsewa = async () => {
    if (!paymentTarget || paymentTarget.status !== 'finalized') return;
    setError('');
    setEsewaError('');
    setNotice('');

    // Open the window synchronously on user click so browsers do not block the popup
    const popup = window.open(
      'about:blank',
      'esewa_checkout',
      'width=540,height=740,scrollbars=yes,resizable=yes'
    );
    esewaPopupRef.current = popup;
    if (popup && !popup.closed) {
      try {
        const msg = popup.document.createElement('p');
        msg.textContent = 'Preparing eSewa Test Mode payment...';
        msg.style.fontFamily = 'system-ui, sans-serif';
        msg.style.padding = '24px';
        msg.style.color = '#0F172A';
        popup.document.body.appendChild(msg);
      } catch {
        // Ignore if cross-origin restricted
      }
    }

    setEsewaInitiating(true);
    try {
      const res = await api.post<EsewaInitiateResponse>('/payments/esewa/initiate', {
        payrollId: paymentTarget.id,
      });
      const data = res.data;
      setPendingEsewaTx({
        transactionUuid: data.transactionUuid,
        employeeName: data.employeeName,
        amount: data.amount,
        payrollId: data.payrollId,
      });
      setNotice(
        `eSewa Test Mode window opened for ${data.employeeName} (NPR ${data.amount}). Complete or cancel the test payment there, then return here.`
      );
      submitEsewaFormInPopup(data.formUrl, data.fields, popup);
    } catch (err) {
      if (popup && !popup.closed) {
        popup.close();
      }
      esewaPopupRef.current = null;
      setEsewaError(extractErrorMessage(err, 'Unable to start eSewa Test Mode payment'));
    } finally {
      setEsewaInitiating(false);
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
      rows: displayedPayrolls,
    });
  };

  const [tdsSimulation, setTdsSimulation] = useState<{
    fiscalYear: string;
    grossMonthly: number;
    ssfEmp: number;
    annualShield: number;
    annualTaxable: number;
    annualTax: number;
    monthlyTds: number;
    netMonthly: number;
    breakdown: Array<{ name: string; taxable: number; rate: number; tax: number }>;
  }>({
    fiscalYear: '2083/84',
    grossMonthly: 0,
    ssfEmp: 0,
    annualShield: 0,
    annualTaxable: 0,
    annualTax: 0,
    monthlyTds: 0,
    netMonthly: 0,
    breakdown: [],
  });

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.post<{ simulation: typeof tdsSimulation }>(
          '/payroll/simulate-tds',
          {
            monthlyBasic: Number(calcForm.monthlyBasic || 0),
            monthlyAllowances: Number(calcForm.monthlyAllowances || 0),
            maritalStatus: calcForm.maritalStatus,
            enrollSsf: calcForm.enrollSsf,
            citMonthly: Number(calcForm.citMonthly || 0),
            fiscalYear: settings?.fiscal_year || undefined,
          }
        );
        if (active && res.data?.simulation) {
          setTdsSimulation(res.data.simulation);
        }
      } catch {
        // Keep last valid calculation visible on transient errors
      }
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [calcForm, settings?.fiscal_year]);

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
        className="surface-card space-y-3 rounded-2xl p-4"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Nepali BS Month</label>
              <select
                value={bsMonth}
                onChange={(e) => {
                  const m = Number(e.target.value);
                  setBsMonth(m);
                  setIncludeDashainBonus(
                    m === (settings?.dashain_bonus_month_bs ?? 6) &&
                      Boolean(settings?.dashain_bonus_enabled ?? 1)
                  );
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
              disabled={generating}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669] disabled:opacity-50"
            >
              {periodPreview && periodPreview.existingDraftCount > 0 ? (
                <RefreshCw className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {generating
                ? 'Processing...'
                : periodPreview && periodPreview.existingDraftCount > 0 && periodPreview.missingCount === 0
                  ? `1. Refresh Draft (${selectedPeriodLabel})`
                  : `1. Generate Draft (${selectedPeriodLabel})`}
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
              disabled={displayedPayrolls.length === 0}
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
        </div>

        {/* Payroll Summary & Employee Selection Scope */}
        <div className="border-t border-[#E2E8F0] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <div>
                <span className="text-slate-500">Selected Period: </span>
                <span className="font-semibold text-[#0F172A]">
                  {formatBsAdPeriod(mappedAd.adYear, mappedAd.adMonth, bsYear, bsMonth)}
                </span>
                {periodPreview?.fiscalYear && (
                  <span className="ml-1 font-mono text-[11px] text-slate-500">
                    (FY {periodPreview.fiscalYear})
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-500">Eligible: </span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {periodPreview?.eligibleCount ?? 0}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Existing: </span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {periodPreview?.existingCount ?? 0}
                </span>
                {periodPreview && periodPreview.existingCount > 0 && (
                  <span className="ml-1 text-[11px] text-slate-500">
                    ({periodPreview.existingDraftCount} draft · {periodPreview.existingFinalizedCount} finalized · {periodPreview.existingPaidCount} paid)
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-500">OT Hours: </span>
                <span className="font-mono font-semibold text-[#047857]">
                  {periodOtTotals.approved.toFixed(1)}h approved
                </span>
                {periodOtTotals.pending > 0 && (
                  <span className="ml-1 text-[11px] font-medium text-amber-700">
                    ({periodOtTotals.pending.toFixed(1)}h pending approval)
                  </span>
                )}
              </div>
              <div className="inline-flex items-center gap-1.5">
                <span className="text-slate-500">Status:</span>
                <StatusBadge status={periodPreview?.periodStatus || 'not_generated'} />
              </div>
            </div>

            <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setSelectionMode('all')}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  selectionMode === 'all'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-500 hover:text-[#0F172A]'
                }`}
              >
                All Employees
              </button>
              <button
                type="button"
                onClick={() => setSelectionMode('specific')}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  selectionMode === 'specific'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-500 hover:text-[#0F172A]'
                }`}
              >
                Select Specific ({selectedEmployeeIds.length})
              </button>
            </div>
          </div>

          {selectionMode === 'specific' && periodPreview && (
            <div className="mt-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-slate-600">
                  Choose eligible employees for {selectedPeriodLabel}:
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedEmployeeIds(
                        periodPreview.employees.filter((e) => e.eligible).map((e) => e.employee_id)
                      )
                    }
                    className="font-semibold text-[#047857] hover:underline"
                  >
                    Select all eligible
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEmployeeIds([])}
                    className="text-slate-500 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                {periodPreview.employees.map((emp) => {
                  const checked = selectedEmployeeIds.includes(emp.employee_id);
                  return (
                    <label
                      key={emp.employee_id}
                      className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                        emp.eligible
                          ? checked
                            ? 'cursor-pointer border-[#A7F3D0] bg-[#ECFDF5]'
                            : 'cursor-pointer border-[#E2E8F0] bg-white hover:bg-[#ECFDF5]/40'
                          : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!emp.eligible}
                        checked={checked}
                        onChange={() => toggleEmployeeSelection(emp.employee_id)}
                        className="mt-0.5 accent-[#10B981]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-[#0F172A]">
                          {emp.first_name} {emp.last_name} ({emp.employee_code})
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          {emp.eligible
                            ? [
                                emp.existing_status ? `Existing: ${emp.existing_status}` : 'Ready',
                                emp.approved_ot_hours > 0
                                  ? `OT ${emp.approved_ot_hours.toFixed(1)}h approved`
                                  : null,
                                emp.pending_ot_hours > 0
                                  ? `${emp.pending_ot_hours.toFixed(1)}h pending`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')
                            : emp.ineligible_reason}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </form>

      {/* UNIFIED MONTHLY PAYROLL RUN LEDGER */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-[#0F172A]">
            Monthly Payroll Runs —{' '}
            {showAllPeriods ? 'All Periods' : selectedPeriodLabel} ({displayedPayrolls.length})
          </h2>
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setShowAllPeriods(false)}
              className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                !showAllPeriods
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-500 hover:text-[#0F172A]'
              }`}
            >
              {selectedPeriodLabel}
            </button>
            <button
              type="button"
              onClick={() => setShowAllPeriods(true)}
              className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                showAllPeriods
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-500 hover:text-[#0F172A]'
              }`}
            >
              All Periods ({payrolls.length})
            </button>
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
              {displayedPayrolls.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-5 py-8 text-center text-sm text-slate-500">
                    {showAllPeriods
                      ? 'No payroll cycles generated yet. Select a BS month above and click Generate Draft.'
                      : `No payroll records found for ${selectedPeriodLabel}. Click Generate Draft (${selectedPeriodLabel}) above.`}
                  </td>
                </tr>
              ) : (
                displayedPayrolls.map((p) => {
                  const statDed =
                    Number(p.ssf_employee || 0) +
                    Number(p.epf_employee || 0) +
                    Number(p.cit_deduction || 0);
                  const lopPeski =
                    Number(p.unpaid_leave_deduction || 0) + Number(p.advance_deduction || 0);
                  const hasFailedPayment =
                    p.status === 'finalized' &&
                    (p.latest_esewa_status === 'failed' ||
                      p.latest_esewa_status === 'cancelled' ||
                      p.latest_esewa_status === 'verification_failed');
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
                        <div>{formatMoney(Number(p.overtime_pay) + Number(p.total_bonuses))}</div>
                        {Number(p.overtime_hours || 0) > 0 && (
                          <div className="text-[10px] font-normal text-[#047857]">
                            OT {Number(p.overtime_hours).toFixed(1)}h @{' '}
                            {formatMoney(p.overtime_hourly_rate || 0)}/hr
                          </div>
                        )}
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
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={p.status} />
                          {hasFailedPayment && (
                            <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                              Payment {p.latest_esewa_status === 'cancelled' ? 'cancelled' : 'failed'}
                            </span>
                          )}
                          {p.status === 'paid' && p.payment_method && (
                            <span className="text-[10px] capitalize text-slate-500">
                              {p.payment_method.replace('_', ' ')}
                              {p.payment_reference ? ` · ${p.payment_reference}` : ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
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
                                setEsewaError('');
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
                          {(p.status === 'finalized' || p.status === 'paid') && (
                            <button
                              type="button"
                              onClick={() => {
                                setCorrectionTarget(p);
                                setCorrectionForm({
                                  type: 'addition',
                                  title: '',
                                  amount: '',
                                  effectiveDate: new Date().toISOString().slice(0, 10),
                                  reason: '',
                                });
                              }}
                              className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-[#F8FAFC]"
                            >
                              Correction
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
                  <option value="single">Single</option>
                  <option value="married">Married</option>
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
              <div className="flex justify-between text-slate-600">
                <span>Monthly SSF / Net Pay</span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {formatMoney(tdsSimulation.ssfEmp)} / {formatMoney(tdsSimulation.netMonthly)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#A7F3D0] pt-1.5 text-sm font-bold text-[#047857]">
                <span>Monthly TDS Withholding (FY {tdsSimulation.fiscalYear})</span>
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
                <label className="mb-1 block text-xs text-slate-600">
                  Other Deductions incl. SSF/EPF/CIT/Peski (NPR)
                </label>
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

      {/* Controlled Correction Modal for Finalized / Paid Payroll */}
      {correctionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-4 text-white">
              <h3 className="font-display text-sm font-bold">
                Correction: {correctionTarget.first_name} {correctionTarget.last_name}
              </h3>
              <button
                type="button"
                onClick={() => setCorrectionTarget(null)}
                className="rounded-lg p-1 text-slate-300 hover:bg-[#1E293B] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCorrection} className="space-y-3 px-5 py-4">
              <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px] text-slate-600">
                Locked{' '}
                {formatBsAdPeriod(
                  correctionTarget.pay_year,
                  correctionTarget.pay_month,
                  correctionTarget.bs_year,
                  correctionTarget.bs_month
                )}{' '}
                payslip will not be modified. This queues an audited adjustment for the next open
                payroll cycle.
              </p>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Adjustment Type</label>
                <select
                  value={correctionForm.type}
                  onChange={(e) =>
                    setCorrectionForm({
                      ...correctionForm,
                      type: e.target.value as 'addition' | 'deduction',
                    })
                  }
                  className="input-modern w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="addition">Addition (Missed OT / Bonus)</option>
                  <option value="deduction">Deduction (Overpayment Recovery)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Title</label>
                <input
                  required
                  value={correctionForm.title}
                  onChange={(e) => setCorrectionForm({ ...correctionForm, title: e.target.value })}
                  placeholder="e.g. Missed 2h Overtime Adjustment"
                  className="input-modern w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Amount (NPR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={correctionForm.amount}
                    onChange={(e) =>
                      setCorrectionForm({ ...correctionForm, amount: e.target.value })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">Apply In Period Date</label>
                  <input
                    type="date"
                    required
                    value={correctionForm.effectiveDate}
                    onChange={(e) =>
                      setCorrectionForm({ ...correctionForm, effectiveDate: e.target.value })
                    }
                    className="input-modern font-mono w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Audit Reason</label>
                <input
                  required
                  minLength={3}
                  value={correctionForm.reason}
                  onChange={(e) => setCorrectionForm({ ...correctionForm, reason: e.target.value })}
                  placeholder="Explain why this adjustment is required"
                  className="input-modern w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setCorrectionTarget(null)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#059669]"
                >
                  Queue Correction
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
              <div className="space-y-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Employee</span>
                  <span className="font-semibold text-[#0F172A]">
                    {paymentTarget.first_name} {paymentTarget.last_name} ({paymentTarget.employee_code})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Bank</span>
                  <span className="font-medium text-[#0F172A]">
                    {paymentTarget.bank_name || 'Not provided'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Account (Masked)</span>
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {maskBankAccountNumber(paymentTarget.bank_account_number)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5">
                  <span className="font-semibold text-[#047857]">Final Net Salary</span>
                  <span className="font-mono font-bold text-[#047857]">
                    {formatMoney(paymentTarget.net_salary)}
                  </span>
                </div>
              </div>
              {paymentForm.paymentMethod === 'bank_transfer' &&
                (!paymentTarget.bank_name || !paymentTarget.bank_account_number) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                    Bank details are missing for this employee. Update their profile or choose
                    Cheque / Cash before disbursing.
                  </div>
                )}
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
                  onClick={() => {
                    setEsewaError('');
                    setPaymentTarget(null);
                  }}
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

            {paymentTarget.status === 'finalized' && (
              <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Or Pay Online (eSewa ePay v2)
                  </span>
                  <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                    Test Mode
                  </span>
                </div>

                {esewaError && (
                  <div className="mb-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {esewaError}
                  </div>
                )}

                {pendingEsewaTx && pendingEsewaTx.payrollId === paymentTarget.id && (
                  <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <span>
                      Waiting for eSewa Test Mode window ({pendingEsewaTx.transactionUuid}).
                    </span>
                    <button
                      type="button"
                      onClick={() => void checkPendingEsewaStatus(pendingEsewaTx.transactionUuid, true)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Refresh
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={esewaInitiating}
                  onClick={() => void handlePayWithEsewa()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#60BB46] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#4FA338] disabled:opacity-60"
                >
                  <Wallet className="h-4 w-4 shrink-0" />
                  {esewaInitiating ? 'Opening eSewa (Test Mode)...' : 'Pay with eSewa (Test Mode)'}
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </button>
                <p className="mt-2 text-[11px] leading-snug text-slate-500">
                  Opens eSewa sandbox in a new window so your login session stays active. No real
                  money is charged.
                </p>
              </div>
            )}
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

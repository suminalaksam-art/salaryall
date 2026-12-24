import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Landmark,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import {
  DisbursementBatch,
  DisbursementConfig,
  DisbursementRecord,
  ReadyDisbursementItem,
} from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { PayslipModal } from '../../components/PayslipModal';

type ActiveView = 'ready' | 'history' | 'batches';
type SimulateOutcome = 'success' | 'failed' | 'cancelled' | 'processing';

export const AdminDisbursementPage: React.FC = () => {
  const [view, setView] = useState<ActiveView>('ready');
  const [config, setConfig] = useState<DisbursementConfig | null>(null);
  const [readyItems, setReadyItems] = useState<ReadyDisbursementItem[]>([]);
  const [history, setHistory] = useState<DisbursementRecord[]>([]);
  const [batches, setBatches] = useState<DisbursementBatch[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchReady, setSearchReady] = useState('');
  const [selectedPayrollIds, setSelectedPayrollIds] = useState<number[]>([]);
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [batchFilterId, setBatchFilterId] = useState<number | null>(null);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Individual Disburse Confirmation Modal
  const [singleTarget, setSingleTarget] = useState<ReadyDisbursementItem | null>(null);
  const [singleForm, setSingleForm] = useState({
    paymentMethod: 'bank_transfer' as 'bank_transfer' | 'cheque' | 'cash',
    paymentDate: new Date().toISOString().slice(0, 10),
    simulateOutcome: 'success' as SimulateOutcome,
  });

  // Bulk Disburse Confirmation Modal
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    paymentMethod: 'bank_transfer' as 'bank_transfer' | 'cheque' | 'cash',
    paymentDate: new Date().toISOString().slice(0, 10),
    simulateOutcome: 'success' as SimulateOutcome,
  });

  // Retry Confirmation Modal
  const [retryTarget, setRetryTarget] = useState<DisbursementRecord | null>(null);
  const [retryForm, setRetryForm] = useState({
    paymentDate: new Date().toISOString().slice(0, 10),
    simulateOutcome: 'success' as SimulateOutcome,
  });

  const [previewPayslipId, setPreviewPayslipId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [readyRes, histRes, batchRes] = await Promise.all([
        api.get<{ items: ReadyDisbursementItem[]; config: DisbursementConfig }>(
          '/disbursements/ready'
        ),
        api.get<{ disbursements: DisbursementRecord[] }>('/disbursements'),
        api.get<{ batches: DisbursementBatch[] }>('/disbursements/batches'),
      ]);
      const items = readyRes.data.items || [];
      setReadyItems(items);
      setConfig(readyRes.data.config || null);
      setHistory(histRes.data.disbursements || []);
      setBatches(batchRes.data.batches || []);
      setSelectedPayrollIds((prev) =>
        prev.filter((id) =>
          items.some((item) => item.payroll_id === id && item.disbursement_status !== 'processing')
        )
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load salary disbursement data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredReady = useMemo(() => {
    const q = searchReady.trim().toLowerCase();
    if (!q) return readyItems;
    return readyItems.filter(
      (item) =>
        `${item.first_name} ${item.last_name}`.toLowerCase().includes(q) ||
        item.employee_code.toLowerCase().includes(q) ||
        (item.bank_name || '').toLowerCase().includes(q) ||
        item.period_label.toLowerCase().includes(q)
    );
  }, [readyItems, searchReady]);

  const selectableReady = useMemo(
    () => filteredReady.filter((item) => item.disbursement_status !== 'processing'),
    [filteredReady]
  );

  const selectedReadyItems = useMemo(
    () => readyItems.filter((item) => selectedPayrollIds.includes(item.payroll_id)),
    [readyItems, selectedPayrollIds]
  );

  const selectedTotal = useMemo(
    () => selectedReadyItems.reduce((sum, item) => sum + Number(item.net_salary || 0), 0),
    [selectedReadyItems]
  );

  const bulkInvalidBankItems = useMemo(() => {
    if (bulkForm.paymentMethod !== 'bank_transfer') return [];
    return selectedReadyItems.filter((item) => !item.bank_valid);
  }, [selectedReadyItems, bulkForm.paymentMethod]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return history.filter((row) => {
      if (historyStatusFilter !== 'all' && row.status !== historyStatusFilter) return false;
      if (batchFilterId !== null && Number(row.batch_id) !== batchFilterId) return false;
      if (q) {
        const hay = `${row.first_name} ${row.last_name} ${row.employee_code} ${row.transaction_reference} ${row.batch_reference || ''} ${row.bank_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [history, historyStatusFilter, batchFilterId, historySearch]);

  const stats = useMemo(() => {
    const readyCount = readyItems.filter((i) => i.disbursement_status === 'finalized').length;
    const readyAmount = readyItems
      .filter((i) => i.disbursement_status !== 'processing')
      .reduce((s, i) => s + Number(i.net_salary || 0), 0);
    const processingCount = history.filter((h) => h.status === 'processing').length;
    const paidRows = history.filter((h) => h.status === 'paid');
    const paidTotal = paidRows.reduce((s, h) => s + Number(h.amount || 0), 0);
    const failedCount = history.filter(
      (h) => h.status === 'failed' || h.status === 'cancelled'
    ).length;
    return { readyCount, readyAmount, processingCount, paidCount: paidRows.length, paidTotal, failedCount };
  }, [readyItems, history]);

  const toggleSelectPayroll = (payrollId: number) => {
    setSelectedPayrollIds((prev) =>
      prev.includes(payrollId) ? prev.filter((id) => id !== payrollId) : [...prev, payrollId]
    );
  };

  const toggleSelectAll = () => {
    if (selectableReady.length === 0) return;
    const allSelected = selectableReady.every((item) =>
      selectedPayrollIds.includes(item.payroll_id)
    );
    if (allSelected) {
      setSelectedPayrollIds([]);
    } else {
      setSelectedPayrollIds(selectableReady.map((item) => item.payroll_id));
    }
  };

  const openSingleModal = (item: ReadyDisbursementItem) => {
    setError('');
    setNotice('');
    setSingleTarget(item);
    setSingleForm({
      paymentMethod: 'bank_transfer',
      paymentDate: new Date().toISOString().slice(0, 10),
      simulateOutcome: 'success',
    });
  };

  const handleConfirmSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleTarget) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        payrollId: singleTarget.payroll_id,
        paymentMethod: singleForm.paymentMethod,
        paymentDate: singleForm.paymentDate,
      };
      if (config?.isSimulated) {
        payload.simulateOutcome = singleForm.simulateOutcome;
      }
      const res = await api.post<{
        message: string;
        disbursement: { status: string; failureReason?: string | null };
      }>('/disbursements/initiate', payload);

      setSingleTarget(null);
      if (res.data.disbursement.status === 'failed') {
        setError(res.data.message);
      } else {
        setNotice(res.data.message);
      }
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to initiate disbursement'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedReadyItems.length === 0) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const eligibleIds =
        bulkForm.paymentMethod === 'bank_transfer'
          ? selectedReadyItems.filter((i) => i.bank_valid).map((i) => i.payroll_id)
          : selectedReadyItems.map((i) => i.payroll_id);

      const payload: Record<string, unknown> = {
        payrollIds: eligibleIds,
        paymentMethod: bulkForm.paymentMethod,
        paymentDate: bulkForm.paymentDate,
      };
      if (config?.isSimulated) {
        payload.simulateOutcome = bulkForm.simulateOutcome;
      }
      const res = await api.post<{ message: string; summary: { failedCount: number } }>(
        '/disbursements/bulk',
        payload
      );
      setBulkModalOpen(false);
      setSelectedPayrollIds([]);
      if (res.data.summary.failedCount > 0) {
        setError(res.data.message);
      } else {
        setNotice(res.data.message);
      }
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Bulk disbursement failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRetry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retryTarget) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        paymentDate: retryForm.paymentDate,
      };
      if (config?.isSimulated) {
        payload.simulateOutcome = retryForm.simulateOutcome;
      }
      const res = await api.post<{
        message: string;
        disbursement: { status: string };
      }>(`/disbursements/${retryTarget.id}/retry`, payload);
      setRetryTarget(null);
      if (res.data.disbursement.status === 'failed') {
        setError(res.data.message);
      } else {
        setNotice(res.data.message);
      }
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Retry failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelProcessing = async (row: DisbursementRecord) => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await api.post<{ message: string }>(`/disbursements/${row.id}/cancel`);
      setNotice(res.data.message);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to cancel disbursement'));
    } finally {
      setSubmitting(false);
    }
  };

  const allSelectableChecked =
    selectableReady.length > 0 &&
    selectableReady.every((item) => selectedPayrollIds.includes(item.payroll_id));

  return (
    <div className="space-y-4">
      {/* Mode indicator bar */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-sm font-bold text-[#0F172A]">
                Salary Disbursement
              </h1>
              {config?.isSimulated ? (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                  Simulated Payment Mode
                </span>
              ) : (
                <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#047857]">
                  Live Bank API
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {config?.providerName || 'Checking payment provider...'} · Finalized payrolls only ·
              Account numbers masked for security
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-red-500 hover:text-red-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-xs font-semibold text-[#047857]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-[#047857]">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 4 KPI summary cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="surface-card rounded-2xl px-4 py-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Finalized &amp; Ready</span>
            <Send className="h-4 w-4 text-sky-600" />
          </div>
          <div className="font-mono mt-1 text-xl font-bold text-[#0F172A]">
            {formatMoney(stats.readyAmount)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {readyItems.length} unpaid finalized record{readyItems.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="surface-card rounded-2xl px-4 py-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Processing</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="font-mono mt-1 text-xl font-bold text-[#0F172A]">
            {stats.processingCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Awaiting bank confirmation</div>
        </div>

        <div className="surface-card rounded-2xl border-[#A7F3D0] bg-[#ECFDF5]/60 px-4 py-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#047857]">
            <span>Paid Total</span>
            <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
          </div>
          <div className="font-mono mt-1 text-xl font-bold text-[#047857]">
            {formatMoney(stats.paidTotal)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600">
            {stats.paidCount} settled payment{stats.paidCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="surface-card rounded-2xl px-4 py-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Failed / Cancelled</span>
            <XCircle className="h-4 w-4 text-red-600" />
          </div>
          <div className="font-mono mt-1 text-xl font-bold text-[#0F172A]">
            {stats.failedCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Available for safe retry</div>
        </div>
      </div>

      {/* View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setView('ready');
              setBatchFilterId(null);
            }}
            className={`rounded-lg px-3.5 py-1.5 font-semibold transition-colors ${
              view === 'ready'
                ? 'bg-[#0F172A] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Ready for Disbursement ({readyItems.length})
          </button>
          <button
            type="button"
            onClick={() => setView('history')}
            className={`rounded-lg px-3.5 py-1.5 font-semibold transition-colors ${
              view === 'history'
                ? 'bg-[#0F172A] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Payment History ({history.length})
          </button>
          <button
            type="button"
            onClick={() => setView('batches')}
            className={`rounded-lg px-3.5 py-1.5 font-semibold transition-colors ${
              view === 'batches'
                ? 'bg-[#0F172A] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#0F172A]'
            }`}
          >
            Bulk Batches ({batches.length})
          </button>
        </div>

        {view === 'ready' && selectedPayrollIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-xs">
            <span className="font-semibold text-[#047857]">
              {selectedPayrollIds.length} selected · Total{' '}
              <span className="font-mono font-bold">{formatMoney(selectedTotal)}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setBulkForm({
                  paymentMethod: 'bank_transfer',
                  paymentDate: new Date().toISOString().slice(0, 10),
                  simulateOutcome: 'success',
                });
                setBulkModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-1.5 font-semibold text-white hover:bg-[#059669]"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Disburse Selected ({selectedPayrollIds.length})
            </button>
          </div>
        )}
      </div>

      {/* READY FOR DISBURSEMENT TABLE */}
      {view === 'ready' && (
        <div className="surface-card overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Finalized Salaries Awaiting Disbursement
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchReady}
                onChange={(e) => setSearchReady(e.target.value)}
                placeholder="Search employee, ID, bank..."
                className="input-modern w-full rounded-xl py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-600">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allSelectableChecked}
                      disabled={selectableReady.length === 0}
                      onChange={toggleSelectAll}
                      aria-label="Select all finalized employees"
                      className="accent-[#10B981]"
                    />
                  </th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-3 py-3">Period</th>
                  <th className="px-3 py-3">Bank &amp; Masked Account</th>
                  <th className="px-3 py-3">Bank Check</th>
                  <th className="px-3 py-3 text-right">Final Net Salary</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-slate-500">
                      Loading finalized salaries...
                    </td>
                  </tr>
                ) : filteredReady.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                      No finalized unpaid salaries found. Finalize a payroll draft in Payroll Run
                      first to disburse salaries here.
                    </td>
                  </tr>
                ) : (
                  filteredReady.map((item) => {
                    const checked = selectedPayrollIds.includes(item.payroll_id);
                    const isProcessing = item.disbursement_status === 'processing';
                    return (
                      <tr key={item.payroll_id} className="hover:bg-[#ECFDF5]/40">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            disabled={isProcessing}
                            checked={checked}
                            onChange={() => toggleSelectPayroll(item.payroll_id)}
                            aria-label={`Select ${item.first_name} ${item.last_name}`}
                            className="accent-[#10B981]"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#0F172A]">
                            {item.first_name} {item.last_name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {item.employee_code} · {item.department_name}
                          </div>
                        </td>
                        <td className="font-mono px-3 py-3 text-slate-700">
                          {item.period_label}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-[#0F172A]">
                            {item.bank_name || 'Not provided'}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {item.bank_account_masked || '—'}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {item.bank_valid ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                              <ShieldCheck className="h-3 w-3" />
                              Valid
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800"
                              title={item.bank_errors.join(', ')}
                            >
                              <AlertTriangle className="h-3 w-3" />
                              {item.bank_errors[0] || 'Missing bank info'}
                            </span>
                          )}
                        </td>
                        <td className="font-mono px-3 py-3 text-right">
                          <span className="inline-block rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-bold text-[#047857]">
                            {formatMoney(item.net_salary)}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge status={item.disbursement_status} />
                            {item.latest_failure_reason &&
                              (item.disbursement_status === 'failed' ||
                                item.disbursement_status === 'cancelled') && (
                                <span
                                  className="max-w-[180px] truncate text-[10px] text-red-600"
                                  title={item.latest_failure_reason}
                                >
                                  {item.latest_failure_reason}
                                </span>
                              )}
                          </div>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => openSingleModal(item)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#059669] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              {isProcessing ? 'Processing' : 'Disburse'}
                            </button>
                            {item.payslip_id && (
                              <button
                                type="button"
                                onClick={() => setPreviewPayslipId(item.payslip_id)}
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
      )}

      {/* PAYMENT HISTORY TABLE */}
      {view === 'history' && (
        <div className="surface-card overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Disbursement &amp; Payment History
              </h2>
              {batchFilterId !== null && (
                <button
                  type="button"
                  onClick={() => setBatchFilterId(null)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#047857]"
                >
                  Batch #{batchFilterId} <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={historyStatusFilter}
                onChange={(e) => setHistoryStatusFilter(e.target.value)}
                className="input-modern rounded-xl px-2.5 py-1.5 text-xs font-medium"
                aria-label="Filter history by status"
              >
                <option value="all">All Statuses</option>
                <option value="processing">Processing</option>
                <option value="paid">Paid</option>
                <option value="failed">Failed</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <div className="relative w-56">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search ref, staff, batch..."
                  className="input-modern w-full rounded-xl py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-600">
                  <th className="px-5 py-3">Transaction Ref</th>
                  <th className="px-3 py-3">Employee &amp; Period</th>
                  <th className="px-3 py-3">Bank (Masked)</th>
                  <th className="px-3 py-3">Method / Mode</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                      No disbursement history records match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((row) => (
                    <tr key={`${row.source}-${row.id}`} className="hover:bg-[#ECFDF5]/40">
                      <td className="px-5 py-3">
                        <div className="font-mono font-semibold text-[#0F172A]">
                          {row.transaction_reference}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {row.batch_reference
                            ? `Batch: ${row.batch_reference}`
                            : `Attempt #${row.attempt_number}`}
                          {row.bank_details_ref ? ` · ${row.bank_details_ref}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-[#0F172A]">
                          {row.first_name} {row.last_name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {row.employee_code} · {row.period_label}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-slate-700">{row.bank_name || '—'}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {row.bank_account_masked || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="capitalize text-slate-700">
                          {row.payment_method.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[10px] uppercase text-slate-500">{row.mode}</div>
                      </td>
                      <td className="font-mono px-3 py-3 text-slate-600">{row.payment_date}</td>
                      <td className="font-mono px-3 py-3 text-right font-bold text-[#047857]">
                        {formatMoney(row.amount)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={row.status} />
                          {row.failure_reason && (
                            <span
                              className="max-w-[180px] truncate text-[10px] text-red-600"
                              title={row.failure_reason}
                            >
                              {row.failure_reason}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {row.can_retry && (
                            <button
                              type="button"
                              onClick={() => {
                                setError('');
                                setRetryTarget(row);
                                setRetryForm({
                                  paymentDate: new Date().toISOString().slice(0, 10),
                                  simulateOutcome: 'success',
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#059669]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Retry
                            </button>
                          )}
                          {row.can_cancel && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleCancelProcessing(row)}
                              className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          )}
                          {row.payslip_id && (
                            <button
                              type="button"
                              onClick={() => setPreviewPayslipId(row.payslip_id)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857] hover:underline"
                            >
                              <FileText className="h-3 w-3 text-[#10B981]" />
                              PDF
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BULK BATCHES TABLE */}
      {view === 'batches' && (
        <div className="surface-card overflow-hidden rounded-2xl">
          <div className="border-b border-[#E2E8F0] px-5 py-3.5">
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Bulk Disbursement Batches
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-600">
                  <th className="px-5 py-3">Batch Reference</th>
                  <th className="px-3 py-3">Provider / Mode</th>
                  <th className="px-3 py-3 text-right">Employees</th>
                  <th className="px-3 py-3 text-right">Total Amount</th>
                  <th className="px-3 py-3">Breakdown</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                      No bulk disbursement batches have been processed yet.
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => (
                    <tr key={b.id} className="hover:bg-[#ECFDF5]/40">
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setBatchFilterId(b.id);
                            setView('history');
                          }}
                          className="font-mono font-bold text-[#047857] hover:underline"
                        >
                          {b.batch_reference}
                        </button>
                      </td>
                      <td className="px-3 py-3">
                        <div className="text-slate-700">{b.provider_name}</div>
                        <div className="text-[10px] uppercase text-slate-500">{b.mode}</div>
                      </td>
                      <td className="font-mono px-3 py-3 text-right font-semibold text-[#0F172A]">
                        {b.total_employees}
                      </td>
                      <td className="font-mono px-3 py-3 text-right font-bold text-[#047857]">
                        {formatMoney(b.total_amount)}
                      </td>
                      <td className="px-3 py-3 text-[11px] text-slate-600">
                        {b.success_count} paid · {b.failed_count} failed · {b.cancelled_count}{' '}
                        cancelled · {b.processing_count} processing
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={b.status} />
                      </td>
                      <td className="font-mono px-5 py-3 text-right text-slate-500">
                        {b.created_at.slice(0, 16).replace('T', ' ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* INDIVIDUAL DISBURSEMENT CONFIRMATION MODAL */}
      {singleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-4 text-white">
              <div>
                <h3 className="font-display text-sm font-bold">Confirm Salary Disbursement</h3>
                <p className="text-[11px] text-slate-300">{singleTarget.period_label}</p>
              </div>
              <button
                type="button"
                onClick={() => setSingleTarget(null)}
                className="rounded-lg p-1 text-slate-300 hover:bg-[#1E293B] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSingle} className="space-y-3.5 px-5 py-4 text-xs">
              <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Employee</span>
                  <span className="font-semibold text-[#0F172A]">
                    {singleTarget.first_name} {singleTarget.last_name} ({singleTarget.employee_code})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Bank Name</span>
                  <span className="font-medium text-[#0F172A]">
                    {singleTarget.bank_name || 'Not provided'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Account Number (Masked)</span>
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {singleTarget.bank_account_masked || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2">
                  <span className="font-semibold text-[#047857]">Final Net Salary</span>
                  <span className="font-mono text-base font-bold text-[#047857]">
                    {formatMoney(singleTarget.net_salary)}
                  </span>
                </div>
              </div>

              {singleForm.paymentMethod === 'bank_transfer' && !singleTarget.bank_valid && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-red-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="font-semibold">Bank details incomplete</div>
                    <div className="text-[11px]">
                      {singleTarget.bank_errors.join(', ')}. Update the employee profile before
                      initiating a bank transfer, or choose Cheque/Cash.
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Payment Method</label>
                  <select
                    value={singleForm.paymentMethod}
                    onChange={(e) =>
                      setSingleForm({
                        ...singleForm,
                        paymentMethod: e.target.value as 'bank_transfer' | 'cheque' | 'cash',
                      })
                    }
                    className="input-modern w-full rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cheque">Cheque</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={singleForm.paymentDate}
                    onChange={(e) => setSingleForm({ ...singleForm, paymentDate: e.target.value })}
                    className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {config?.isSimulated && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-semibold text-amber-900">Simulated Mode (Dev Only)</span>
                    <span className="text-[10px] font-bold uppercase text-amber-700">No real money</span>
                  </div>
                  <select
                    value={singleForm.simulateOutcome}
                    onChange={(e) =>
                      setSingleForm({
                        ...singleForm,
                        simulateOutcome: e.target.value as SimulateOutcome,
                      })
                    }
                    className="input-modern w-full rounded-lg bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="success">Simulate Successful Payment (→ Paid)</option>
                    <option value="processing">Simulate Pending Settlement (→ Processing)</option>
                    <option value="failed">Simulate Bank Rejection (→ Failed, retryable)</option>
                    <option value="cancelled">Simulate Cancelled Transfer (→ Cancelled)</option>
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setSingleTarget(null)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    (singleForm.paymentMethod === 'bank_transfer' && !singleTarget.bank_valid)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submitting ? 'Processing...' : 'Confirm & Disburse'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BULK DISBURSEMENT CONFIRMATION MODAL */}
      {bulkModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-4 text-white">
              <div>
                <h3 className="font-display text-sm font-bold">
                  Confirm Bulk Salary Disbursement ({selectedReadyItems.length} Employees)
                </h3>
                <p className="text-[11px] text-slate-300">
                  Review individual amounts and masked bank details before submitting the batch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-[#1E293B] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmBulk} className="space-y-3.5 px-5 py-4 text-xs">
              <div className="max-h-56 overflow-y-auto rounded-xl border border-[#E2E8F0]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-[#F8FAFC] text-slate-600">
                    <tr className="border-b border-[#E2E8F0]">
                      <th className="px-3 py-2">Employee</th>
                      <th className="px-3 py-2">Bank (Masked)</th>
                      <th className="px-3 py-2 text-right">Net Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {selectedReadyItems.map((item) => (
                      <tr key={item.payroll_id}>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-[#0F172A]">
                            {item.first_name} {item.last_name}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {item.employee_code} · {item.period_label}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="text-slate-700">{item.bank_name || 'Missing'}</div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {item.bank_account_masked || '—'}
                          </div>
                          {bulkForm.paymentMethod === 'bank_transfer' && !item.bank_valid && (
                            <span className="text-[10px] font-semibold text-red-600">
                              Will be skipped ({item.bank_errors.join(', ')})
                            </span>
                          )}
                        </td>
                        <td className="font-mono px-3 py-2 text-right font-bold text-[#047857]">
                          {formatMoney(item.net_salary)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {bulkInvalidBankItems.length > 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="text-[11px]">
                    {bulkInvalidBankItems.length} selected employee(s) have incomplete bank details
                    and will be skipped for bank transfer.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3">
                <span className="font-semibold text-[#047857]">Total Batch Payment</span>
                <span className="font-mono text-lg font-bold text-[#047857]">
                  {formatMoney(
                    selectedReadyItems
                      .filter(
                        (i) => bulkForm.paymentMethod !== 'bank_transfer' || i.bank_valid
                      )
                      .reduce((s, i) => s + Number(i.net_salary || 0), 0)
                  )}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Payment Method</label>
                  <select
                    value={bulkForm.paymentMethod}
                    onChange={(e) =>
                      setBulkForm({
                        ...bulkForm,
                        paymentMethod: e.target.value as 'bank_transfer' | 'cheque' | 'cash',
                      })
                    }
                    className="input-modern w-full rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cheque">Cheque</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={bulkForm.paymentDate}
                    onChange={(e) => setBulkForm({ ...bulkForm, paymentDate: e.target.value })}
                    className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {config?.isSimulated && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-semibold text-amber-900">Simulated Mode (Dev Only)</span>
                    <span className="text-[10px] font-bold uppercase text-amber-700">No real money</span>
                  </div>
                  <select
                    value={bulkForm.simulateOutcome}
                    onChange={(e) =>
                      setBulkForm({
                        ...bulkForm,
                        simulateOutcome: e.target.value as SimulateOutcome,
                      })
                    }
                    className="input-modern w-full rounded-lg bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="success">Simulate All Paid</option>
                    <option value="processing">Simulate Pending Settlement (Processing)</option>
                    <option value="failed">Simulate Batch Failure (Retryable)</option>
                    <option value="cancelled">Simulate Cancelled Batch</option>
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    (bulkForm.paymentMethod === 'bank_transfer' &&
                      selectedReadyItems.every((i) => !i.bank_valid))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submitting ? 'Processing Batch...' : 'Confirm Batch Disbursement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RETRY FAILED / CANCELLED MODAL */}
      {retryTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-5 py-4 text-white">
              <h3 className="font-display text-sm font-bold">Retry Failed Disbursement</h3>
              <button
                type="button"
                onClick={() => setRetryTarget(null)}
                className="rounded-lg p-1 text-slate-300 hover:bg-[#1E293B] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmRetry} className="space-y-3.5 px-5 py-4 text-xs">
              <div className="space-y-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="flex justify-between">
                  <span className="text-slate-500">Employee</span>
                  <span className="font-semibold text-[#0F172A]">
                    {retryTarget.first_name} {retryTarget.last_name} ({retryTarget.employee_code})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Previous Ref</span>
                  <span className="font-mono text-slate-700">
                    {retryTarget.transaction_reference}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Amount</span>
                  <span className="font-mono font-bold text-[#047857]">
                    {formatMoney(retryTarget.amount)}
                  </span>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-600">Payment Date</label>
                <input
                  type="date"
                  required
                  value={retryForm.paymentDate}
                  onChange={(e) => setRetryForm({ ...retryForm, paymentDate: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              {config?.isSimulated && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <label className="mb-1 block font-semibold text-amber-900">
                    Simulated Mode Outcome
                  </label>
                  <select
                    value={retryForm.simulateOutcome}
                    onChange={(e) =>
                      setRetryForm({
                        ...retryForm,
                        simulateOutcome: e.target.value as SimulateOutcome,
                      })
                    }
                    className="input-modern w-full rounded-lg bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="success">Simulate Success (→ Paid)</option>
                    <option value="processing">Simulate Processing</option>
                    <option value="failed">Simulate Failure Again</option>
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                <button
                  type="button"
                  onClick={() => setRetryTarget(null)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {submitting ? 'Retrying...' : 'Retry Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PayslipModal payslipId={previewPayslipId} onClose={() => setPreviewPayslipId(null)} />
    </div>
  );
};

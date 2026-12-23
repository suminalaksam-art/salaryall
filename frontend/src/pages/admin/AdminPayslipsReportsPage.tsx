import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Download, FileDown, FileSpreadsheet, FileText, Landmark } from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { ExportTable } from '../../services/exportTable';
import { PayrollRecord } from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { PayslipModal } from '../../components/PayslipModal';
import { formatBsAdPeriod } from '../../utils/nepaliCalendar';

const NEPAL_BANKS = ['All Banks', 'Nepal SBI Bank', 'Nabil Bank', 'NIC Asia Bank', 'Global IME Bank'];

export const AdminPayslipsReportsPage: React.FC = () => {
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('ALL');
  const [bankFormat, setBankFormat] = useState<string>('All Banks');
  const [previewPayslipId, setPreviewPayslipId] = useState<number | null>(null);
  const [downloadingBulk, setDownloadingBulk] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    try {
      const res = await api.get<{ payrolls: PayrollRecord[] }>('/payroll');
      const rows = res.data.payrolls || [];
      setPayrolls(rows);
      if (rows.length > 0) {
        setSelectedPeriod((prev) =>
          prev === 'ALL' ? `${rows[0].pay_year}-${String(rows[0].pay_month).padStart(2, '0')}` : prev
        );
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load payslip and compliance data'));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const periodOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of payrolls) {
      const key = `${p.pay_year}-${String(p.pay_month).padStart(2, '0')}`;
      if (!map.has(key)) {
        map.set(key, formatBsAdPeriod(p.pay_year, p.pay_month, p.bs_year, p.bs_month));
      }
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [payrolls]);

  const filteredPayrolls = useMemo(() => {
    if (selectedPeriod === 'ALL') return payrolls;
    const [y, m] = selectedPeriod.split('-').map(Number);
    return payrolls.filter((p) => p.pay_year === y && p.pay_month === m);
  }, [payrolls, selectedPeriod]);

  const displayedRows = useMemo(() => {
    if (bankFormat === 'All Banks') return filteredPayrolls;
    const norm = bankFormat.toLowerCase().split(' ')[0];
    return filteredPayrolls.filter((p) => (p.bank_name || '').toLowerCase().includes(norm));
  }, [filteredPayrolls, bankFormat]);

  const finalizedPayslips = useMemo(
    () => displayedRows.filter((p) => p.payslip_id !== null),
    [displayedRows]
  );

  const handleBulkPdfDownload = async () => {
    setError('');
    setDownloadingBulk(true);
    try {
      const params: Record<string, number> = {};
      if (selectedPeriod !== 'ALL') {
        const [y, m] = selectedPeriod.split('-').map(Number);
        params.year = y;
        params.month = m;
      }
      const res = await api.get<ArrayBuffer>('/payslips/bulk/pdf', {
        params,
        responseType: 'arraybuffer',
      });
      const filename = `SalaryPayroll_Bulk_Payslips_${selectedPeriod}.pdf`;
      if (window.electronAPI) {
        await window.electronAPI.savePdfFile(filename, res.data);
      } else {
        const blob = new Blob([res.data], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'No finalized payslips available for bulk PDF download'));
    } finally {
      setDownloadingBulk(false);
    }
  };

  const handleDownloadBankSheet = () => {
    const formatSlug = bankFormat.toLowerCase().replace(/\s+/g, '-');
    ExportTable.toCsv({
      filename: `bank-transfer-${formatSlug}-${selectedPeriod}.csv`,
      columns: [
        { header: 'Bank Format', accessor: () => bankFormat },
        { header: 'Employee Code', accessor: (p) => p.employee_code },
        { header: 'Beneficiary Name', accessor: (p) => `${p.first_name} ${p.last_name}` },
        { header: 'Beneficiary Bank', accessor: (p) => p.bank_name || 'Not Assigned' },
        { header: 'Branch', accessor: (p) => p.bank_branch || 'Main Branch' },
        { header: 'Account Number', accessor: (p) => p.bank_account_number || '' },
        { header: 'Net Payable (NPR)', accessor: (p) => Number(p.net_salary || 0).toFixed(2) },
        {
          header: 'Payment Remarks',
          accessor: (p) =>
            `Salary ${formatBsAdPeriod(p.pay_year, p.pay_month, p.bs_year, p.bs_month)}`,
        },
      ],
      rows: displayedRows,
    });
  };

  const handleDownloadIrdTdsCsv = () => {
    ExportTable.toCsv({
      filename: `ird-tds-return-${selectedPeriod}.csv`,
      columns: [
        { header: 'PAN Number', accessor: (p) => p.pan_number || p.tax_id_number || 'MISSING' },
        { header: 'Employee Name', accessor: (p) => `${p.first_name} ${p.last_name}` },
        { header: 'Marital Status', accessor: (p) => p.marital_status || 'single' },
        {
          header: 'Pay Period',
          accessor: (p) => formatBsAdPeriod(p.pay_year, p.pay_month, p.bs_year, p.bs_month),
        },
        { header: 'Gross Remuneration (NPR)', accessor: (p) => Number(p.gross_salary || 0).toFixed(2) },
        { header: 'TDS Withheld (NPR)', accessor: (p) => Number(p.tax_deduction || 0).toFixed(2) },
      ],
      rows: filteredPayrolls,
    });
  };

  const handleDownloadSsfEreturnCsv = () => {
    ExportTable.toCsv({
      filename: `ssf-ereturn-${selectedPeriod}.csv`,
      columns: [
        { header: 'SSF Number', accessor: (p) => p.ssf_number || 'UNASSIGNED' },
        { header: 'Employee Code', accessor: (p) => p.employee_code },
        { header: 'Employee Name', accessor: (p) => `${p.first_name} ${p.last_name}` },
        { header: 'Basic Salary (NPR)', accessor: (p) => Number(p.basic_salary || 0).toFixed(2) },
        { header: 'Employee 11% (NPR)', accessor: (p) => Number(p.ssf_employee || 0).toFixed(2) },
        { header: 'Employer 20% (NPR)', accessor: (p) => Number(p.ssf_employer || 0).toFixed(2) },
        {
          header: 'Total SSF 31% (NPR)',
          accessor: (p) =>
            (Number(p.ssf_employee || 0) + Number(p.ssf_employer || 0)).toFixed(2),
        },
      ],
      rows: filteredPayrolls,
    });
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* UNIFIED 3-CARD EXPORT STRIP */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
        {/* Card 1: Bulk PDF Payslips */}
        <div className="surface-card flex h-full min-w-0 flex-col justify-between rounded-2xl p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0F172A] uppercase">Bulk PDF Payslips</div>
              <p className="mt-1 text-xs text-slate-500">
                {finalizedPayslips.length} finalized payslip(s) ready for multi-page PDF export.
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
              <FileDown className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="input-modern min-w-0 max-w-full flex-1 basis-[140px] rounded-xl px-2.5 py-2 text-xs font-semibold"
            >
              <option value="ALL">All Periods</option>
              {periodOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={downloadingBulk || finalizedPayslips.length === 0}
              onClick={handleBulkPdfDownload}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#059669] disabled:opacity-50"
            >
              <FileDown className="h-3.5 w-3.5 shrink-0" />
              {downloadingBulk ? 'Generating...' : 'Bulk PDF'}
            </button>
          </div>
        </div>

        {/* Card 2: Nepal Bank Transfer Sheets */}
        <div className="surface-card flex h-full min-w-0 flex-col justify-between rounded-2xl p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0F172A] uppercase">Bank Transfer Sheets</div>
              <p className="mt-1 text-xs text-slate-500">
                Nepal SBI, Nabil, NIC Asia &amp; Global IME Excel/CSV salary batches.
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
              <FileSpreadsheet className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              value={bankFormat}
              onChange={(e) => setBankFormat(e.target.value)}
              className="input-modern min-w-0 max-w-full flex-1 basis-[140px] rounded-xl px-2.5 py-2 text-xs font-semibold"
            >
              {NEPAL_BANKS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={displayedRows.length === 0}
              onClick={handleDownloadBankSheet}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
              Bank CSV
            </button>
          </div>
        </div>

        {/* Card 3: IRD TDS & SSF E-Return */}
        <div className="surface-card flex h-full min-w-0 flex-col justify-between rounded-2xl p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0F172A] uppercase">
                IRD TDS &amp; SSF E-Returns
              </div>
              <p className="mt-1 text-xs text-slate-500">
                PAN-wise E-TDS filing and 31% SSF portal contribution spreadsheets.
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#10B981]">
              <Landmark className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={filteredPayrolls.length === 0}
              onClick={handleDownloadIrdTdsCsv}
              className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#047857] hover:bg-[#A7F3D0]/40 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              IRD TDS CSV
            </button>
            <button
              type="button"
              disabled={filteredPayrolls.length === 0}
              onClick={handleDownloadSsfEreturnCsv}
              className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
            >
              <Landmark className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
              SSF 31% CSV
            </button>
          </div>
        </div>
      </div>

      {/* UNIFIED PAYSLIPS, BANK & STATUTORY REPORT TABLE */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-[#0F172A]">
            Payslips &amp; Statutory Summary ({displayedRows.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-600">
                <th className="px-5 py-3">Payslip &amp; Period</th>
                <th className="px-3 py-3">Employee &amp; PAN / SSF</th>
                <th className="px-3 py-3">Bank &amp; Account</th>
                <th className="px-3 py-3 text-right">Gross</th>
                <th className="px-3 py-3 text-right">IRD TDS</th>
                <th className="px-3 py-3 text-right">SSF 31%</th>
                <th className="px-3 py-3 text-right">Net Transfer</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-5 py-3 text-right">Payslip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-slate-500">
                    No payroll records found for this filter.
                  </td>
                </tr>
              ) : (
                displayedRows.map((p) => {
                  const totalSsf = Number(p.ssf_employee || 0) + Number(p.ssf_employer || 0);
                  return (
                    <tr key={p.id} className="hover:bg-[#ECFDF5]/40">
                      <td className="px-5 py-3">
                        <div className="font-mono font-semibold text-[#0F172A]">
                          {p.payslip_number || 'DRAFT'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatBsAdPeriod(p.pay_year, p.pay_month, p.bs_year, p.bs_month)}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-[#0F172A]">
                          {p.first_name} {p.last_name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          PAN: {p.pan_number || p.tax_id_number || '—'} · SSF:{' '}
                          {p.ssf_number || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="inline-flex items-center gap-1 font-medium text-[#0F172A]">
                          <Building2 className="h-3.5 w-3.5 text-[#34D399]" />
                          {p.bank_name || 'Unassigned'}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {p.bank_account_number || '—'}
                        </div>
                      </td>
                      <td className="font-mono px-3 py-3 text-right text-slate-700">
                        {formatMoney(p.gross_salary)}
                      </td>
                      <td className="font-mono px-3 py-3 text-right font-medium text-[#0F172A]">
                        {formatMoney(p.tax_deduction)}
                      </td>
                      <td className="font-mono px-3 py-3 text-right text-slate-700">
                        {formatMoney(totalSsf)}
                      </td>
                      <td className="font-mono px-3 py-3 text-right">
                        <span className="inline-block rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-bold text-[#047857]">
                          {formatMoney(p.net_salary)}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        {p.payslip_id ? (
                          <button
                            type="button"
                            onClick={() => setPreviewPayslipId(p.payslip_id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#047857] hover:bg-[#A7F3D0]/50"
                          >
                            <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                            Open PDF
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Finalize first</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PayslipModal payslipId={previewPayslipId} onClose={() => setPreviewPayslipId(null)} />
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../services/api';
import { PayslipDetail } from '../types/api';
import { formatBsAdPeriod } from '../utils/nepaliCalendar';

interface PayslipModalProps {
  payslipId: number | null;
  onClose: () => void;
}

export const PayslipModal: React.FC<PayslipModalProps> = ({ payslipId, onClose }) => {
  const [payslip, setPayslip] = useState<PayslipDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    if (!payslipId) return;
    setLoading(true);
    setError('');
    setSaveMessage('');
    api
      .get<{ payslip: PayslipDetail }>(`/payslips/${payslipId}`)
      .then((res) => setPayslip(res.data.payslip))
      .catch((err) => setError(extractErrorMessage(err, 'Unable to load payslip')))
      .finally(() => setLoading(false));
  }, [payslipId]);

  if (!payslipId) return null;

  const handleDownloadPdf = async () => {
    if (!payslip) return;
    setDownloading(true);
    setSaveMessage('');
    try {
      const response = await api.get<ArrayBuffer>(`/payslips/${payslip.payslip_id}/pdf`, {
        responseType: 'arraybuffer',
      });
      const filename = `${payslip.payslip_number}.pdf`;

      if (window.electronAPI) {
        const res = await window.electronAPI.savePdfFile(filename, response.data);
        if (res.saved) {
          setSaveMessage(`Saved to ${res.filePath}`);
        }
      } else {
        const blob = new Blob([response.data], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setSaveMessage('PDF downloaded.');
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to download PDF'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payslip-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-center justify-between rounded-t-2xl bg-[#0F172A] px-6 py-4 text-white">
          <div>
            <h2 id="payslip-modal-title" className="font-display text-base font-semibold text-white">
              Official Payslip Statement
            </h2>
            <p className="font-mono text-xs text-[#A7F3D0]">
              {payslip ? payslip.payslip_number : 'Loading...'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-[#1E293B] hover:text-white"
            aria-label="Close payslip preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto px-6 py-5">
          {loading && (
            <div className="py-10 text-center text-sm text-slate-500">Loading payslip...</div>
          )}
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {!loading && payslip && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm sm:grid-cols-3">
                <div>
                  <div className="text-xs text-slate-500">Employee</div>
                  <div className="font-semibold text-[#0F172A]">
                    {payslip.first_name} {payslip.last_name}
                  </div>
                  <div className="font-mono text-xs text-slate-500">
                    {payslip.employee_code}
                    {payslip.pan_number ? ` · PAN ${payslip.pan_number}` : ''}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Department &amp; Role</div>
                  <div className="font-medium text-[#0F172A]">{payslip.department_name}</div>
                  <div className="text-xs text-slate-500">{payslip.designation_title}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Pay Period</div>
                  <div className="font-mono font-medium text-[#0F172A]">
                    {formatBsAdPeriod(
                      payslip.pay_year,
                      payslip.pay_month,
                      payslip.bs_year,
                      payslip.bs_month
                    )}
                  </div>
                  <div className="text-xs capitalize text-slate-500">
                    Status: {payslip.status} · {payslip.working_days} working days
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div>
                  <h3 className="border-b border-[#E2E8F0] pb-2 text-xs font-semibold text-slate-600">
                    Earnings
                  </h3>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Basic Salary</dt>
                      <dd className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(payslip.basic_salary)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Allowances</dt>
                      <dd className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(payslip.total_allowances)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-600">
                        <span>Overtime Pay</span>
                        {Number(payslip.overtime_hours || 0) > 0 && (
                          <span className="block font-mono text-[11px] text-slate-500">
                            {Number(payslip.overtime_hours).toFixed(1)}h @{' '}
                            {formatMoney(payslip.overtime_hourly_rate || 0)}/hr
                          </span>
                        )}
                      </dt>
                      <dd className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(payslip.overtime_pay)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Bonuses</dt>
                      <dd className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(payslip.total_bonuses)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-[#E2E8F0] pt-2 font-semibold text-[#0F172A]">
                      <dt>Gross Salary</dt>
                      <dd className="font-mono">{formatMoney(payslip.gross_salary)}</dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <h3 className="border-b border-[#E2E8F0] pb-2 text-xs font-semibold text-slate-600">
                    Deductions
                  </h3>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-slate-600">TDS Income Tax</dt>
                      <dd className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(payslip.tax_deduction)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">
                        Unpaid Leave ({payslip.unpaid_leave_days}d)
                      </dt>
                      <dd className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(payslip.unpaid_leave_deduction)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-600">SSF / EPF / CIT / Peski</dt>
                      <dd className="font-mono font-medium text-[#0F172A]">
                        {formatMoney(
                          Number(payslip.ssf_employee || 0) +
                            Number(payslip.epf_employee || 0) +
                            Number(payslip.cit_deduction || 0) +
                            Number(payslip.advance_deduction || 0) ||
                            payslip.other_deductions
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1.5 font-semibold text-[#047857]">
                      <dt>Net Disbursement</dt>
                      <dd className="font-mono text-base">{formatMoney(payslip.net_salary)}</dd>
                    </div>
                  </dl>
                  {(Number(payslip.ssf_employer || 0) > 0 ||
                    Number(payslip.epf_employer || 0) > 0) && (
                    <div className="mt-2 rounded-lg bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] text-slate-500">
                      Employer Contributions (not deducted): SSF{' '}
                      {formatMoney(payslip.ssf_employer || 0)} · EPF{' '}
                      {formatMoney(payslip.epf_employer || 0)}
                    </div>
                  )}
                </div>
              </div>

              {saveMessage && (
                <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2 text-xs font-medium text-[#047857]">
                  {saveMessage}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-[#F8FAFC]"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!payslip || downloading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-[#059669] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? 'Generating PDF...' : 'Download Official PDF'}
          </button>
        </div>
      </div>
    </div>
  );
};

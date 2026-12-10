import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../services/api';
import { PayslipDetail } from '../types/api';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payslip-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[#E5E2DC] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E5E2DC] px-6 py-4">
          <div>
            <h2 id="payslip-modal-title" className="font-display text-base font-semibold text-zinc-950">
              Official Payslip Statement
            </h2>
            <p className="font-mono text-xs text-zinc-500">
              {payslip ? payslip.payslip_number : 'Loading...'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-[#F1F1F1] hover:text-zinc-900"
            aria-label="Close payslip preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto px-6 py-5">
          {loading && (
            <div className="py-10 text-center text-sm text-zinc-500">Loading payslip...</div>
          )}
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {!loading && payslip && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 rounded-xl bg-[#FAF8F5] p-4 text-sm sm:grid-cols-3">
                <div>
                  <div className="text-xs text-zinc-500">Employee</div>
                  <div className="font-semibold text-zinc-950">
                    {payslip.first_name} {payslip.last_name}
                  </div>
                  <div className="font-mono text-xs text-zinc-500">{payslip.employee_code}</div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">Department &amp; Role</div>
                  <div className="font-medium text-zinc-950">{payslip.department_name}</div>
                  <div className="text-xs text-zinc-500">{payslip.designation_title}</div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">Pay Period</div>
                  <div className="font-mono font-medium text-zinc-950">
                    {String(payslip.pay_month).padStart(2, '0')}/{payslip.pay_year}
                  </div>
                  <div className="text-xs capitalize text-zinc-500">
                    Status: {payslip.status} · {payslip.working_days} working days
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div>
                  <h3 className="border-b border-[#E5E2DC] pb-2 text-xs font-semibold text-zinc-600">
                    Earnings
                  </h3>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-zinc-600">Basic Salary</dt>
                      <dd className="font-mono font-medium text-zinc-950">
                        {formatMoney(payslip.basic_salary)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-zinc-600">Allowances</dt>
                      <dd className="font-mono font-medium text-zinc-950">
                        {formatMoney(payslip.total_allowances)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-zinc-600">Overtime Pay</dt>
                      <dd className="font-mono font-medium text-zinc-950">
                        {formatMoney(payslip.overtime_pay)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-zinc-600">Bonuses</dt>
                      <dd className="font-mono font-medium text-zinc-950">
                        {formatMoney(payslip.total_bonuses)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-[#E5E2DC] pt-2 font-semibold text-zinc-950">
                      <dt>Gross Salary</dt>
                      <dd className="font-mono">{formatMoney(payslip.gross_salary)}</dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <h3 className="border-b border-[#E5E2DC] pb-2 text-xs font-semibold text-zinc-600">
                    Deductions
                  </h3>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-zinc-600">Income Tax Withholding</dt>
                      <dd className="font-mono font-medium text-zinc-950">
                        {formatMoney(payslip.tax_deduction)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-zinc-600">
                        Unpaid Leave ({payslip.unpaid_leave_days}d)
                      </dt>
                      <dd className="font-mono font-medium text-zinc-950">
                        {formatMoney(payslip.unpaid_leave_deduction)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-zinc-600">PF &amp; Other Deductions</dt>
                      <dd className="font-mono font-medium text-zinc-950">
                        {formatMoney(payslip.other_deductions)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-[#E5E2DC] pt-2 font-semibold text-[#C94518]">
                      <dt>Net Disbursement</dt>
                      <dd className="font-mono text-base">{formatMoney(payslip.net_salary)}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              {saveMessage && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
                  {saveMessage}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[#E5E2DC] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-lg border border-[#CDCED1] bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-[#F1F1F1]"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!payslip || downloading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#FF6B35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FE6733] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? 'Generating PDF...' : 'Download Official PDF'}
          </button>
        </div>
      </div>
    </div>
  );
};

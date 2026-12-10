import React, { useCallback, useEffect, useState } from 'react';
import { Clock, FileText, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import {
  AttendanceRecord,
  EmployeeRecord,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  PayslipDetail,
} from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';
import { PayslipModal } from '../../components/PayslipModal';

interface EmployeePortalPageProps {
  activeTab: string;
}

export const EmployeePortalPage: React.FC<EmployeePortalPageProps> = ({ activeTab }) => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<EmployeeRecord | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [payslips, setPayslips] = useState<PayslipDetail[]>([]);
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
      setAttendance(attRes.data.attendance);
      setLeaveTypes(metaRes.data.leaveTypes);
      setBalances(metaRes.data.balances);
      setLeaves(lvRes.data.leaveRequests);
      setPayslips(psRes.data.payslips);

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
    try {
      await api.patch(`/leaves/${id}/cancel`);
      setNotice('Leave request cancelled.');
      await loadSelfData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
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

      {(activeTab === 'dashboard' || activeTab === 'profile') && profile && (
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
            <div className="text-xs font-medium text-zinc-500">Annual Leave Remaining</div>
            <div className="font-mono mt-2 text-2xl font-semibold text-zinc-950">
              {balances[0]
                ? `${Number(balances[0].allocated_days) - Number(balances[0].used_days)}d`
                : '—'}
            </div>
            <div className="mt-1 text-xs text-zinc-500">
              {profile.employee_code} · Bank {profile.bank_account_number || 'Direct Deposit'}
            </div>
          </div>
        </div>
      )}

      {(activeTab === 'dashboard' || activeTab === 'attendance') && (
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

      {(activeTab === 'dashboard' || activeTab === 'leaves') && (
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

      {(activeTab === 'dashboard' || activeTab === 'payslips') && (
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

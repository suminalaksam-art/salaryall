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
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {(activeTab === 'dashboard' || activeTab === 'profile') && profile && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="text-xs text-slate-500">Current Basic Salary</div>
            <div className="font-mono mt-2 text-2xl font-semibold text-slate-900">
              {formatMoney(profile.basic_salary)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {profile.department_name} · {profile.designation_title}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="text-xs text-slate-500">Latest Net Payslip</div>
            <div className="font-mono mt-2 text-2xl font-semibold text-teal-800">
              {payslips[0] ? formatMoney(payslips[0].net_salary) : '$0.00'}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {payslips[0]
                ? `${payslips[0].payslip_number} (${payslips[0].pay_month}/${payslips[0].pay_year})`
                : 'No finalized payslips yet'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="text-xs text-slate-500">Annual Leave Remaining</div>
            <div className="font-mono mt-2 text-2xl font-semibold text-slate-900">
              {balances[0]
                ? `${Number(balances[0].allocated_days) - Number(balances[0].used_days)}d`
                : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {profile.employee_code} · Bank {profile.bank_account_number || 'Direct Deposit'}
            </div>
          </div>
        </div>
      )}

      {(activeTab === 'dashboard' || activeTab === 'attendance') && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">My Attendance History</h2>
            <button
              type="button"
              onClick={handleSelfCheckIn}
              className="inline-flex items-center gap-1.5 rounded-md bg-teal-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-900"
            >
              <Clock className="h-3.5 w-3.5" />
              Check In Today
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Check In</th>
                  <th className="px-4 py-2.5">Check Out</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {attendance.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-6 text-center text-xs text-slate-500">
                      No attendance records found.
                    </td>
                  </tr>
                ) : (
                  attendance.map((a) => (
                    <tr key={a.id}>
                      <td className="font-mono px-5 py-2.5 text-xs">{a.attendance_date}</td>
                      <td className="font-mono px-4 py-2.5 text-xs">{a.check_in || '--'}</td>
                      <td className="font-mono px-4 py-2.5 text-xs">{a.check_out || '--'}</td>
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
            className="space-y-3 rounded-lg border border-slate-200 bg-white p-5 lg:col-span-4"
          >
            <h2 className="text-sm font-semibold text-slate-900">Request Leave</h2>
            <div>
              <label className="mb-1 block text-xs text-slate-600">Leave Type</label>
              <select
                value={leaveForm.leaveTypeId}
                onChange={(e) => setLeaveForm({ ...leaveForm, leaveTypeId: e.target.value })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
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
                  className="font-mono w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">End</label>
                <input
                  type="date"
                  value={leaveForm.endDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                  className="font-mono w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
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
                className="font-mono w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-600">Reason</label>
              <textarea
                required
                rows={2}
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-teal-800 px-4 py-2 text-xs font-medium text-white hover:bg-teal-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Submit Leave Request
            </button>
          </form>

          <div className="rounded-lg border border-slate-200 bg-white lg:col-span-8">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">My Leave Applications</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="px-5 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Dates</th>
                    <th className="px-4 py-2.5 text-right">Days</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {leaves.map((lv) => (
                    <tr key={lv.id}>
                      <td className="px-5 py-2.5 text-xs font-medium">{lv.leave_type_name}</td>
                      <td className="font-mono px-4 py-2.5 text-xs text-slate-600">
                        {lv.start_date} → {lv.end_date}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-right text-xs">{lv.total_days}</td>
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
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {(activeTab === 'dashboard' || activeTab === 'payslips') && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">My Finalized Payslips</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-5 py-2.5">Payslip #</th>
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-4 py-2.5 text-right">Gross</th>
                  <th className="px-4 py-2.5 text-right">Net Pay</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {payslips.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-6 text-center text-xs text-slate-500">
                      No payslips available yet.
                    </td>
                  </tr>
                ) : (
                  payslips.map((ps) => (
                    <tr key={ps.payslip_id}>
                      <td className="font-mono px-5 py-2.5 text-xs font-medium text-slate-900">
                        {ps.payslip_number}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-xs text-slate-600">
                        {String(ps.pay_month).padStart(2, '0')}/{ps.pay_year}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-right text-xs">
                        {formatMoney(ps.gross_salary)}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-right text-xs font-semibold text-teal-800">
                        {formatMoney(ps.net_salary)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={ps.status} />
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewPayslipId(ps.payslip_id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          View & Download PDF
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

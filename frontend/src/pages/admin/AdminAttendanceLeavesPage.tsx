import React, { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { api, extractErrorMessage } from '../../services/api';
import { AttendanceRecord, EmployeeRecord, LeaveRequest } from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';

export const AdminAttendanceLeavesPage: React.FC = () => {
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [attForm, setAttForm] = useState({
    employeeId: '',
    attendanceDate: new Date().toISOString().slice(0, 10),
    checkIn: '09:00',
    checkOut: '18:00',
    status: 'present',
    overtimeHours: '0',
    remarks: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [attRes, lvRes, empRes] = await Promise.all([
        api.get<{ attendance: AttendanceRecord[] }>('/attendance'),
        api.get<{ leaveRequests: LeaveRequest[] }>('/leaves'),
        api.get<{ employees: EmployeeRecord[] }>('/employees'),
      ]);
      setAttendance(attRes.data.attendance);
      setLeaves(lvRes.data.leaveRequests);
      setEmployees(empRes.data.employees);
      setAttForm((prev) =>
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

  const handleMarkAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/attendance', {
        ...attForm,
        employeeId: Number(attForm.employeeId),
        overtimeHours: Number(attForm.overtimeHours),
      });
      setNotice('Attendance recorded.');
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleReviewLeave = async (id: number, status: 'approved' | 'rejected') => {
    setError('');
    try {
      await api.patch(`/leaves/${id}/review`, { status });
      setNotice(`Leave request #${id} ${status}.`);
      await loadData();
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

      {/* Leave Requests */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="border-b border-[#E5E2DC] px-5 py-4">
          <h2 className="font-display text-sm font-semibold text-zinc-950">Leave Requests Queue</h2>
          <p className="text-xs text-zinc-500">
            Approving deducts leave balances inside a transaction; unpaid approved leaves feed into
            LOP payroll deductions.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E2DC] bg-[#FAF8F5] text-xs font-medium text-zinc-500">
                <th className="px-5 py-2.5">Employee</th>
                <th className="px-4 py-2.5">Leave Type</th>
                <th className="px-4 py-2.5">Dates</th>
                <th className="px-4 py-2.5 text-right">Days</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-5 py-2.5 text-right">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8E1]">
              {leaves.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-sm text-zinc-500">
                    No leave requests submitted.
                  </td>
                </tr>
              ) : (
                leaves.map((lv) => (
                  <tr key={lv.id} className="transition-colors hover:bg-[#FFF8F2]/60">
                    <td className="px-5 py-3">
                      <div className="font-medium text-zinc-950">
                        {lv.first_name} {lv.last_name}
                      </div>
                      <div className="text-xs text-zinc-500">{lv.reason}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-700">
                      {lv.leave_type_name} {lv.is_paid ? '' : '(Unpaid LOP)'}
                    </td>
                    <td className="font-mono px-4 py-3 text-xs text-zinc-600">
                      {lv.start_date} → {lv.end_date}
                    </td>
                    <td className="font-mono px-4 py-3 text-right text-xs font-medium text-zinc-950">
                      {lv.total_days}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={lv.status} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      {lv.status === 'pending' ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleReviewLeave(lv.id, 'approved')}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                          >
                            <Check className="h-3 w-3" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewLeave(lv.id, 'rejected')}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-red-300 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            <X className="h-3 w-3" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-zinc-400">Reviewed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attendance Marking + Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleMarkAttendance}
          className="surface-card space-y-3 rounded-2xl p-5 lg:col-span-4"
        >
          <h2 className="font-display text-sm font-semibold text-zinc-950">
            Record Attendance &amp; Overtime
          </h2>
          <div>
            <label className="mb-1 block text-xs text-zinc-600">Employee</label>
            <select
              value={attForm.employeeId}
              onChange={(e) => setAttForm({ ...attForm, employeeId: e.target.value })}
              className="input-modern w-full rounded-xl px-3 py-2 text-xs"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.employee_code} — {e.first_name} {e.last_name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-zinc-600">Date</label>
              <input
                type="date"
                value={attForm.attendanceDate}
                onChange={(e) => setAttForm({ ...attForm, attendanceDate: e.target.value })}
                className="input-modern font-mono w-full rounded-xl px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-600">Status</label>
              <select
                value={attForm.status}
                onChange={(e) => setAttForm({ ...attForm, status: e.target.value })}
                className="input-modern w-full rounded-xl px-2.5 py-1.5 text-xs"
              >
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="half_day">Half Day</option>
                <option value="absent">Absent</option>
                <option value="on_leave">On Leave</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs text-zinc-600">In</label>
              <input
                type="time"
                value={attForm.checkIn}
                onChange={(e) => setAttForm({ ...attForm, checkIn: e.target.value })}
                className="input-modern font-mono w-full rounded-xl px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-600">Out</label>
              <input
                type="time"
                value={attForm.checkOut}
                onChange={(e) => setAttForm({ ...attForm, checkOut: e.target.value })}
                className="input-modern font-mono w-full rounded-xl px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-600">OT Hours</label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={attForm.overtimeHours}
                onChange={(e) => setAttForm({ ...attForm, overtimeHours: e.target.value })}
                className="input-modern font-mono w-full rounded-xl px-2 py-1.5 text-xs"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full whitespace-nowrap rounded-xl bg-[#FF6B35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FE6733]"
          >
            Save Attendance Entry
          </button>
        </form>

        <div className="surface-card overflow-hidden rounded-2xl lg:col-span-8">
          <div className="border-b border-[#E5E2DC] px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-zinc-950">
              Recent Attendance Log
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#FAF8F5] text-xs font-medium text-zinc-500">
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-4 py-2.5">Check In / Out</th>
                  <th className="px-4 py-2.5 text-right">Overtime</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE8E1]">
                {attendance.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-xs text-zinc-500">
                      No attendance entries recorded yet.
                    </td>
                  </tr>
                ) : (
                  attendance.map((a) => (
                    <tr key={a.id} className="transition-colors hover:bg-[#FFF8F2]/60">
                      <td className="font-mono px-4 py-2.5 text-xs text-zinc-600">
                        {a.attendance_date}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium text-zinc-950">
                        {a.first_name} {a.last_name}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-xs text-zinc-600">
                        {a.check_in || '--'} – {a.check_out || '--'}
                      </td>
                      <td className="font-mono px-4 py-2.5 text-right text-xs text-zinc-800">
                        {Number(a.overtime_hours).toFixed(1)}h
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={a.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

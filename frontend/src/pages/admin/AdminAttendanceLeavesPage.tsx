import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, Clock, X } from 'lucide-react';
import { api, extractErrorMessage, formatMoney } from '../../services/api';
import { AttendanceRecord, EmployeeRecord, LeaveRequest } from '../../types/api';
import { StatusBadge } from '../../components/StatusBadge';

export const AdminAttendanceLeavesPage: React.FC = () => {
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reviewRemarks, setReviewRemarks] = useState<Record<number, string>>({});

  const [attForm, setAttForm] = useState({
    employeeId: '',
    attendanceDate: new Date().toISOString().slice(0, 10),
    checkIn: '09:30',
    checkOut: '17:30',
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
      const res = await api.post<{ message?: string }>('/attendance', {
        ...attForm,
        employeeId: Number(attForm.employeeId),
        overtimeHours: Number(attForm.overtimeHours),
      });
      setNotice(res.data?.message || 'Attendance & Overtime hours recorded.');
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleReviewOvertime = async (id: number, status: 'approved' | 'rejected') => {
    setError('');
    try {
      const res = await api.patch<{ message?: string }>(`/attendance/${id}/overtime`, { status });
      setNotice(res.data?.message || `Overtime ${status}.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleReviewLeave = async (id: number, status: 'approved' | 'rejected') => {
    setError('');
    try {
      const remarks = (reviewRemarks[id] || '').trim();
      await api.patch(`/leaves/${id}/review`, { status, remarks: remarks || undefined });
      setReviewRemarks((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setNotice(`Leave request #${id} ${status}. Employee has been notified.`);
      await loadData();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const otSummary = useMemo(() => {
    const totalOt = attendance.reduce((s, a) => s + Number(a.overtime_hours || 0), 0);
    const approvedOt = attendance
      .filter((a) => Number(a.overtime_hours || 0) > 0 && a.overtime_status === 'approved')
      .reduce((s, a) => s + Number(a.overtime_hours || 0), 0);
    const pendingOt = attendance
      .filter(
        (a) =>
          Number(a.overtime_hours || 0) > 0 &&
          (!a.overtime_status || a.overtime_status === 'pending' || a.overtime_status === 'none')
      )
      .reduce((s, a) => s + Number(a.overtime_hours || 0), 0);
    const unpaidApproved = leaves.filter((l) => l.status === 'approved' && !l.is_paid);
    const totalLopDays = unpaidApproved.reduce((s, l) => s + Number(l.total_days || 0), 0);
    return {
      totalOt,
      approvedOt,
      pendingOt,
      pendingLeaves: leaves.filter((l) => l.status === 'pending').length,
      totalLopDays,
    };
  }, [attendance, leaves]);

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

      {/* Single-Frame KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="surface-card rounded-2xl px-4 py-3.5">
          <div className="text-[11px] font-medium text-slate-500">Total Overtime (OT) Logged</div>
          <div className="font-mono mt-1 text-xl font-bold text-[#047857]">
            {otSummary.totalOt.toFixed(1)}h
          </div>
          {otSummary.totalOt > 0 && (
            <div className="mt-0.5 text-[11px] text-slate-500">
              {otSummary.approvedOt.toFixed(1)}h approved · {otSummary.pendingOt.toFixed(1)}h pending
            </div>
          )}
        </div>
        <div className="surface-card rounded-2xl px-4 py-3.5">
          <div className="text-[11px] font-medium text-slate-500">Pending Leave Approvals</div>
          <div className="font-mono mt-1 text-xl font-bold text-amber-700">
            {otSummary.pendingLeaves}
          </div>
        </div>
        <div className="surface-card rounded-2xl border-[#A7F3D0] bg-[#ECFDF5]/60 px-4 py-3.5">
          <div className="text-[11px] font-medium text-[#047857]">Approved Unpaid Leave (LOP)</div>
          <div className="font-mono mt-1 text-xl font-bold text-[#047857]">
            {otSummary.totalLopDays} days
          </div>
        </div>
      </div>

      {/* UNIFIED SINGLE FRAME: LOG ATTENDANCE + LEAVE APPROVALS + ATTENDANCE LOGS */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left 4 Cols: Attendance & OT Entry */}
        <form
          onSubmit={handleMarkAttendance}
          className="surface-card overflow-hidden rounded-2xl lg:col-span-4"
        >
          <div className="flex items-center gap-2 bg-[#0F172A] px-5 py-3.5 text-white">
            <Clock className="h-4 w-4 text-[#34D399]" />
            <h2 className="font-display text-xs font-bold tracking-wide uppercase">
              Log Attendance &amp; OT Hours
            </h2>
          </div>
          <div className="space-y-3 p-4">
            <div>
              <label className="mb-1 block text-xs text-slate-600">Employee</label>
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
                <label className="mb-1 block text-xs text-slate-600">Date</label>
                <input
                  type="date"
                  value={attForm.attendanceDate}
                  onChange={(e) => setAttForm({ ...attForm, attendanceDate: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Status</label>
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
                <label className="mb-1 block text-xs text-slate-600">Check In</label>
                <input
                  type="time"
                  value={attForm.checkIn}
                  onChange={(e) => setAttForm({ ...attForm, checkIn: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">Check Out</label>
                <input
                  type="time"
                  value={attForm.checkOut}
                  onChange={(e) => setAttForm({ ...attForm, checkOut: e.target.value })}
                  className="input-modern font-mono w-full rounded-xl px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-600">OT Hours</label>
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
              className="w-full whitespace-nowrap rounded-xl bg-[#10B981] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#059669]"
            >
              Save Attendance Entry
            </button>
          </div>
        </form>

        {/* Right 8 Cols: Leave Approvals (LOP) + Attendance Ledger */}
        <div className="space-y-4 lg:col-span-8">
          <div className="surface-card overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Leave Requests &amp; Unpaid Leave (LOP)
              </h2>
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#047857]">
                <CalendarDays className="h-3.5 w-3.5 text-[#10B981]" />
                {otSummary.totalLopDays}d LOP
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-600">
                    <th className="px-5 py-2.5">Employee &amp; Reason</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Dates</th>
                    <th className="px-3 py-2.5 text-right">Days</th>
                    <th className="px-3 py-2.5 text-right">Est. LOP</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {leaves.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-6 text-center text-slate-500">
                        No leave requests submitted.
                      </td>
                    </tr>
                  ) : (
                    leaves.map((lv) => {
                      const emp = employees.find((e) => e.id === lv.employee_id);
                      const estMonthly = emp
                        ? Number(emp.basic_salary || 0) +
                          Number(emp.housing_allowance || 0) +
                          Number(emp.transport_allowance || 0) +
                          Number(emp.medical_allowance || 0) +
                          Number(emp.other_allowances || 0)
                        : 0;
                      const estLop = lv.is_paid ? 0 : (estMonthly / 26) * Number(lv.total_days || 0);
                      return (
                        <tr key={lv.id} className="hover:bg-[#ECFDF5]/40">
                          <td className="px-5 py-2.5">
                            <div className="font-semibold text-[#0F172A]">
                              {lv.first_name} {lv.last_name}
                            </div>
                            <div className="text-[11px] text-slate-500">{lv.reason}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="font-medium text-[#0F172A]">{lv.leave_type_name}</span>
                            {!lv.is_paid && (
                              <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                LOP
                              </span>
                            )}
                          </td>
                          <td className="font-mono px-3 py-2.5 text-slate-600">
                            {lv.start_date} → {lv.end_date}
                          </td>
                          <td className="font-mono px-3 py-2.5 text-right font-semibold text-[#0F172A]">
                            {lv.total_days}
                          </td>
                          <td className="font-mono px-3 py-2.5 text-right text-slate-700">
                            {lv.is_paid ? 'Paid Leave' : `-${formatMoney(estLop)}`}
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge status={lv.status} />
                          </td>
                          <td className="px-5 py-2.5 text-right">
                            {lv.status === 'pending' ? (
                              <div className="flex flex-col items-end gap-1.5">
                                <input
                                  type="text"
                                  value={reviewRemarks[lv.id] || ''}
                                  onChange={(e) =>
                                    setReviewRemarks((prev) => ({
                                      ...prev,
                                      [lv.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Optional remarks..."
                                  aria-label={`Remarks for leave request ${lv.id}`}
                                  className="input-modern w-44 rounded-lg px-2 py-1 text-[11px]"
                                />
                                <div className="inline-flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleReviewLeave(lv.id, 'approved')}
                                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#10B981] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#059669]"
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
                              </div>
                            ) : (
                              <div className="text-right text-[11px] text-slate-500">
                                <div className="font-medium text-slate-700">
                                  {lv.reviewed_by_name || lv.reviewed_by_email || 'Reviewed'}
                                </div>
                                {lv.reviewed_at && (
                                  <div className="font-mono text-[10px] text-slate-400">
                                    {lv.reviewed_at.slice(0, 10)}
                                  </div>
                                )}
                                {lv.review_remarks && (
                                  <div className="mt-0.5 italic text-slate-600">
                                    &ldquo;{lv.review_remarks}&rdquo;
                                  </div>
                                )}
                              </div>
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

          <div className="surface-card overflow-hidden rounded-2xl">
            <div className="border-b border-[#E2E8F0] px-5 py-3.5">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Attendance &amp; Overtime (OT) Logs
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-600">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Employee</th>
                    <th className="px-4 py-2.5">Check In / Out</th>
                    <th className="px-4 py-2.5 text-right">Overtime</th>
                    <th className="px-4 py-2.5">OT Approval</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {attendance.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                        No attendance entries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    attendance.slice(0, 15).map((a) => {
                      const otHours = Number(a.overtime_hours || 0);
                      const otStatus =
                        otHours > 0
                          ? !a.overtime_status || a.overtime_status === 'none'
                            ? 'pending'
                            : a.overtime_status
                          : 'none';
                      const isLocked =
                        Boolean(a.overtime_payroll_id) &&
                        Boolean(a.overtime_payroll_status) &&
                        a.overtime_payroll_status !== 'draft';
                      return (
                        <tr key={a.id} className="hover:bg-[#ECFDF5]/40">
                          <td className="font-mono px-4 py-2 text-slate-600">
                            {a.attendance_date}
                          </td>
                          <td className="px-4 py-2 font-semibold text-[#0F172A]">
                            {a.first_name} {a.last_name}
                          </td>
                          <td className="font-mono px-4 py-2 text-slate-600">
                            {a.check_in || '--'} – {a.check_out || '--'}
                          </td>
                          <td className="font-mono px-4 py-2 text-right font-semibold text-[#047857]">
                            {otHours.toFixed(1)}h
                          </td>
                          <td className="px-4 py-2">
                            {otHours <= 0 ? (
                              <span className="text-[11px] text-slate-400">—</span>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <StatusBadge status={otStatus} />
                                {isLocked ? (
                                  <span className="text-[10px] font-medium text-slate-500 capitalize">
                                    Locked ({a.overtime_payroll_status})
                                  </span>
                                ) : (
                                  <>
                                    {otStatus !== 'approved' && (
                                      <button
                                        type="button"
                                        onClick={() => handleReviewOvertime(a.id, 'approved')}
                                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#10B981] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#059669]"
                                      >
                                        <Check className="h-3 w-3" />
                                        Approve
                                      </button>
                                    )}
                                    {otStatus !== 'rejected' && (
                                      <button
                                        type="button"
                                        onClick={() => handleReviewOvertime(a.id, 'rejected')}
                                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-red-300 px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
                                      >
                                        <X className="h-3 w-3" />
                                        Reject
                                      </button>
                                    )}
                                    {a.overtime_payroll_id && a.overtime_payroll_status === 'draft' && (
                                      <span className="text-[10px] text-[#047857]">In Draft</span>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2">
                            <StatusBadge status={a.status} />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

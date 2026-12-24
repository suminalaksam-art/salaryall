import { execute, queryAll } from '../config/db.js';

export async function listAttendance({ employeeId = null, month = null, year = null } = {}) {
  const conditions = [];
  const params = [];
  if (employeeId) {
    conditions.push('a.employee_id = ?');
    params.push(employeeId);
  }
  if (month && year) {
    conditions.push(
      "CAST(strftime('%m', a.attendance_date) AS INTEGER) = ? AND CAST(strftime('%Y', a.attendance_date) AS INTEGER) = ?"
    );
    params.push(Number(month), Number(year));
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return queryAll(
    `SELECT a.*, e.employee_code, e.first_name, e.last_name,
            ou.email AS overtime_approved_by_email,
            TRIM(COALESCE(oe.first_name, '') || ' ' || COALESCE(oe.last_name, '')) AS overtime_approved_by_name,
            op.status AS overtime_payroll_status,
            op.pay_month AS overtime_payroll_month,
            op.pay_year AS overtime_payroll_year
     FROM attendance a
     INNER JOIN employees e ON e.id = a.employee_id
     LEFT JOIN users ou ON ou.id = a.overtime_approved_by
     LEFT JOIN employees oe ON oe.user_id = a.overtime_approved_by
     LEFT JOIN payroll op ON op.id = a.overtime_payroll_id
     ${where}
     ORDER BY a.attendance_date DESC, a.id DESC`,
    params
  );
}

export async function upsertAttendance({
  tx = null,
  employeeId,
  attendanceDate,
  checkIn,
  checkOut,
  status,
  overtimeHours,
  remarks,
}) {
  const queryOneFn = tx ? tx.queryOne : (sql, params) => queryAll(sql, params)[0] || null;
  const execFn = tx ? tx.execute : execute;

  const requestedOt = Math.max(0, Number(overtimeHours || 0));
  const existing = queryOneFn(
    `SELECT a.*, p.status AS linked_payroll_status
     FROM attendance a
     LEFT JOIN payroll p ON p.id = a.overtime_payroll_id
     WHERE a.employee_id = ? AND a.attendance_date = ?`,
    [employeeId, attendanceDate]
  );

  if (!existing) {
    const initialOtStatus = requestedOt > 0 ? 'pending' : 'none';
    const res = execFn(
      `INSERT INTO attendance (
        employee_id, attendance_date, check_in, check_out, status,
        overtime_hours, overtime_status, remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employeeId,
        attendanceDate,
        checkIn || null,
        checkOut || null,
        status,
        requestedOt,
        initialOtStatus,
        remarks || null,
      ]
    );
    return {
      id: res.insertId,
      overtimeChanged: requestedOt > 0,
      previousDraftPayrollId: null,
    };
  }

  const prevOt = Number(existing.overtime_hours || 0);
  const otChanged = Math.abs(prevOt - requestedOt) > 0.0001;
  const isLocked =
    existing.overtime_payroll_id &&
    existing.linked_payroll_status &&
    existing.linked_payroll_status !== 'draft';

  if (otChanged && isLocked) {
    const err = new Error(
      `Overtime for ${attendanceDate} is already locked in a ${existing.linked_payroll_status} payroll and cannot be modified.`
    );
    err.status = 409;
    throw err;
  }

  const nextOtStatus = otChanged
    ? requestedOt > 0
      ? 'pending'
      : 'none'
    : requestedOt > 0 && (!existing.overtime_status || existing.overtime_status === 'none')
      ? 'pending'
      : existing.overtime_status || (requestedOt > 0 ? 'pending' : 'none');

  const nextApprovedBy = otChanged ? null : existing.overtime_approved_by;
  const nextApprovedAt = otChanged ? null : existing.overtime_approved_at;
  const nextOtRemarks = otChanged ? null : existing.overtime_remarks;
  const nextPayrollId = otChanged ? null : existing.overtime_payroll_id;
  const previousDraftPayrollId =
    otChanged && existing.overtime_payroll_id && existing.linked_payroll_status === 'draft'
      ? Number(existing.overtime_payroll_id)
      : null;

  execFn(
    `UPDATE attendance
     SET check_in = ?,
         check_out = ?,
         status = ?,
         overtime_hours = ?,
         overtime_status = ?,
         overtime_approved_by = ?,
         overtime_approved_at = ?,
         overtime_remarks = ?,
         overtime_payroll_id = ?,
         remarks = ?
     WHERE id = ?`,
    [
      checkIn || null,
      checkOut || null,
      status,
      requestedOt,
      nextOtStatus,
      nextApprovedBy,
      nextApprovedAt,
      nextOtRemarks,
      nextPayrollId,
      remarks || null,
      existing.id,
    ]
  );

  return {
    id: existing.id,
    overtimeChanged: otChanged,
    previousDraftPayrollId,
  };
}

export function reviewAttendanceOvertime({
  tx,
  attendanceId,
  status,
  reviewerUserId,
  remarks = null,
}) {
  const row = tx.queryOne(
    `SELECT a.*, e.user_id AS employee_user_id, e.first_name, e.last_name, e.employee_code,
            p.status AS linked_payroll_status
     FROM attendance a
     INNER JOIN employees e ON e.id = a.employee_id
     LEFT JOIN payroll p ON p.id = a.overtime_payroll_id
     WHERE a.id = ?`,
    [attendanceId]
  );
  if (!row) return null;

  if (Number(row.overtime_hours || 0) <= 0) {
    const err = new Error('This attendance entry has no overtime hours to review.');
    err.status = 400;
    throw err;
  }

  if (
    row.overtime_payroll_id &&
    row.linked_payroll_status &&
    row.linked_payroll_status !== 'draft'
  ) {
    const err = new Error(
      `Overtime is locked in a ${row.linked_payroll_status} payroll and can no longer be changed.`
    );
    err.status = 409;
    throw err;
  }

  const cleanRemarks =
    remarks && String(remarks).trim() ? String(remarks).trim().slice(0, 255) : null;

  tx.execute(
    `UPDATE attendance
     SET overtime_status = ?,
         overtime_approved_by = ?,
         overtime_approved_at = datetime('now'),
         overtime_remarks = ?,
         overtime_payroll_id = CASE WHEN ? = 'rejected' THEN NULL ELSE overtime_payroll_id END
     WHERE id = ?`,
    [status, reviewerUserId, cleanRemarks, status, attendanceId]
  );

  return {
    ...row,
    overtime_status: status,
    overtime_remarks: cleanRemarks,
  };
}

export async function listLeaveTypes() {
  return queryAll('SELECT * FROM leave_types ORDER BY id ASC');
}

export async function listLeaveBalances(employeeId, year = new Date().getFullYear()) {
  return queryAll(
    `SELECT lb.*, lt.name AS leave_type_name, lt.is_paid
     FROM leave_balances lb
     INNER JOIN leave_types lt ON lt.id = lb.leave_type_id
     WHERE lb.employee_id = ? AND lb.leave_year = ?
     ORDER BY lt.id ASC`,
    [employeeId, year]
  );
}

export async function listLeaveRequests({ employeeId = null } = {}) {
  const where = employeeId ? 'WHERE lr.employee_id = ?' : '';
  const params = employeeId ? [employeeId] : [];
  return queryAll(
    `SELECT lr.*, lt.name AS leave_type_name, lt.is_paid,
            e.employee_code, e.first_name, e.last_name,
            ru.email AS reviewed_by_email,
            TRIM(COALESCE(re.first_name, '') || ' ' || COALESCE(re.last_name, '')) AS reviewed_by_name
     FROM leave_requests lr
     INNER JOIN leave_types lt ON lt.id = lr.leave_type_id
     INNER JOIN employees e ON e.id = lr.employee_id
     LEFT JOIN users ru ON ru.id = lr.reviewed_by
     LEFT JOIN employees re ON re.user_id = lr.reviewed_by
     ${where}
     ORDER BY lr.id DESC`,
    params
  );
}

export async function createLeaveRequest({
  employeeId,
  leaveTypeId,
  startDate,
  endDate,
  totalDays,
  reason,
}) {
  const res = execute(
    `INSERT INTO leave_requests (employee_id, leave_type_id, start_date, end_date, total_days, reason, status)
     VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
    [employeeId, leaveTypeId, startDate, endDate, totalDays, reason]
  );
  return res.insertId;
}

export async function reviewLeaveRequest({
  tx,
  leaveRequestId,
  status,
  reviewerUserId,
  reviewRemarks = null,
}) {
  const reqRow = tx.queryOne(
    `SELECT lr.*, lt.name AS leave_type_name, lt.is_paid,
            e.user_id AS employee_user_id, e.first_name, e.last_name, e.employee_code
     FROM leave_requests lr
     INNER JOIN leave_types lt ON lt.id = lr.leave_type_id
     INNER JOIN employees e ON e.id = lr.employee_id
     WHERE lr.id = ?`,
    [leaveRequestId]
  );
  if (!reqRow) return null;
  if (reqRow.status !== 'pending') {
    const err = new Error(`Leave request is already ${reqRow.status}`);
    err.status = 409;
    throw err;
  }

  const cleanRemarks =
    reviewRemarks && String(reviewRemarks).trim() ? String(reviewRemarks).trim().slice(0, 500) : null;

  tx.execute(
    "UPDATE leave_requests SET status = ?, reviewed_by = ?, reviewed_at = datetime('now'), review_remarks = ? WHERE id = ?",
    [status, reviewerUserId, cleanRemarks, leaveRequestId]
  );

  if (status === 'approved') {
    const leaveYear = new Date(reqRow.start_date).getFullYear();
    const ltRow = tx.queryOne('SELECT default_days_per_year FROM leave_types WHERE id = ?', [
      reqRow.leave_type_id,
    ]);
    tx.execute(
      `INSERT OR IGNORE INTO leave_balances (employee_id, leave_type_id, leave_year, allocated_days, used_days)
       VALUES (?, ?, ?, ?, 0)`,
      [reqRow.employee_id, reqRow.leave_type_id, leaveYear, Number(ltRow?.default_days_per_year || 0)]
    );
    tx.execute(
      `UPDATE leave_balances
       SET used_days = used_days + ?
       WHERE employee_id = ? AND leave_type_id = ? AND leave_year = ?`,
      [reqRow.total_days, reqRow.employee_id, reqRow.leave_type_id, leaveYear]
    );
  }
  return { ...reqRow, status, review_remarks: cleanRemarks };
}

export async function cancelLeaveRequest({ leaveRequestId, employeeId }) {
  const res = execute(
    "UPDATE leave_requests SET status = 'cancelled' WHERE id = ? AND employee_id = ? AND status = 'pending'",
    [leaveRequestId, employeeId]
  );
  return res.affectedRows > 0;
}

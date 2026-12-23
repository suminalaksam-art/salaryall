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
    `SELECT a.*, e.employee_code, e.first_name, e.last_name
     FROM attendance a
     INNER JOIN employees e ON e.id = a.employee_id
     ${where}
     ORDER BY a.attendance_date DESC, a.id DESC`,
    params
  );
}

export async function upsertAttendance({
  employeeId,
  attendanceDate,
  checkIn,
  checkOut,
  status,
  overtimeHours,
  remarks,
}) {
  execute(
    `INSERT INTO attendance (employee_id, attendance_date, check_in, check_out, status, overtime_hours, remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(employee_id, attendance_date) DO UPDATE SET
       check_in = excluded.check_in,
       check_out = excluded.check_out,
       status = excluded.status,
       overtime_hours = excluded.overtime_hours,
       remarks = excluded.remarks`,
    [
      employeeId,
      attendanceDate,
      checkIn || null,
      checkOut || null,
      status,
      overtimeHours || 0,
      remarks || null,
    ]
  );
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

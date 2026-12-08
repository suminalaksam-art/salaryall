import { getMemoryStore, getPool, isUsingMemoryStore } from '../config/db.js';

export async function listAttendance({ employeeId = null, month = null, year = null } = {}) {
  if (!isUsingMemoryStore()) {
    const conditions = [];
    const params = [];
    if (employeeId) {
      conditions.push('a.employee_id = ?');
      params.push(employeeId);
    }
    if (month && year) {
      conditions.push('MONTH(a.attendance_date) = ? AND YEAR(a.attendance_date) = ?');
      params.push(month, year);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await getPool().execute(
      `SELECT a.*, e.employee_code, e.first_name, e.last_name
       FROM attendance a
       INNER JOIN employees e ON e.id = a.employee_id
       ${where}
       ORDER BY a.attendance_date DESC, a.id DESC`,
      params
    );
    return rows;
  }

  const mem = getMemoryStore();
  return mem.store.attendance
    .filter((a) => {
      if (employeeId && a.employee_id !== Number(employeeId)) return false;
      if (month && year) {
        const [y, m] = a.attendance_date.split('-').map(Number);
        if (m !== Number(month) || y !== Number(year)) return false;
      }
      return true;
    })
    .map((a) => {
      const emp = mem.store.employees.find((e) => e.id === a.employee_id);
      return {
        ...a,
        employee_code: emp?.employee_code || '',
        first_name: emp?.first_name || '',
        last_name: emp?.last_name || '',
      };
    })
    .sort((a, b) => b.attendance_date.localeCompare(a.attendance_date));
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
  if (!isUsingMemoryStore()) {
    await getPool().execute(
      `INSERT INTO attendance (employee_id, attendance_date, check_in, check_out, status, overtime_hours, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         check_in = VALUES(check_in),
         check_out = VALUES(check_out),
         status = VALUES(status),
         overtime_hours = VALUES(overtime_hours),
         remarks = VALUES(remarks)`,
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
    return;
  }

  const mem = getMemoryStore();
  const existing = mem.store.attendance.find(
    (a) => a.employee_id === Number(employeeId) && a.attendance_date === attendanceDate
  );
  if (existing) {
    existing.check_in = checkIn ?? existing.check_in;
    existing.check_out = checkOut ?? existing.check_out;
    existing.status = status;
    existing.overtime_hours = Number(overtimeHours ?? existing.overtime_hours ?? 0);
    existing.remarks = remarks ?? existing.remarks;
  } else {
    mem.store.attendance.push({
      id: mem.nextId('attendance'),
      employee_id: Number(employeeId),
      attendance_date: attendanceDate,
      check_in: checkIn || null,
      check_out: checkOut || null,
      status,
      overtime_hours: Number(overtimeHours || 0),
      remarks: remarks || null,
    });
  }
}

export async function listLeaveTypes() {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute('SELECT * FROM leave_types ORDER BY id ASC');
    return rows;
  }
  return [...getMemoryStore().store.leave_types];
}

export async function listLeaveBalances(employeeId, year = new Date().getFullYear()) {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      `SELECT lb.*, lt.name AS leave_type_name, lt.is_paid
       FROM leave_balances lb
       INNER JOIN leave_types lt ON lt.id = lb.leave_type_id
       WHERE lb.employee_id = ? AND lb.leave_year = ?
       ORDER BY lt.id ASC`,
      [employeeId, year]
    );
    return rows;
  }

  const mem = getMemoryStore();
  return mem.store.leave_balances
    .filter((b) => b.employee_id === Number(employeeId) && b.leave_year === Number(year))
    .map((b) => {
      const lt = mem.store.leave_types.find((t) => t.id === b.leave_type_id);
      return {
        ...b,
        leave_type_name: lt?.name || 'Leave',
        is_paid: lt?.is_paid ?? 1,
      };
    });
}

export async function listLeaveRequests({ employeeId = null } = {}) {
  if (!isUsingMemoryStore()) {
    const where = employeeId ? 'WHERE lr.employee_id = ?' : '';
    const params = employeeId ? [employeeId] : [];
    const [rows] = await getPool().execute(
      `SELECT lr.*, lt.name AS leave_type_name, lt.is_paid,
              e.employee_code, e.first_name, e.last_name
       FROM leave_requests lr
       INNER JOIN leave_types lt ON lt.id = lr.leave_type_id
       INNER JOIN employees e ON e.id = lr.employee_id
       ${where}
       ORDER BY lr.id DESC`,
      params
    );
    return rows;
  }

  const mem = getMemoryStore();
  return mem.store.leave_requests
    .filter((lr) => !employeeId || lr.employee_id === Number(employeeId))
    .map((lr) => {
      const emp = mem.store.employees.find((e) => e.id === lr.employee_id);
      const lt = mem.store.leave_types.find((t) => t.id === lr.leave_type_id);
      return {
        ...lr,
        leave_type_name: lt?.name || 'Leave',
        is_paid: lt?.is_paid ?? 1,
        employee_code: emp?.employee_code || '',
        first_name: emp?.first_name || '',
        last_name: emp?.last_name || '',
      };
    })
    .sort((a, b) => b.id - a.id);
}

export async function createLeaveRequest({ employeeId, leaveTypeId, startDate, endDate, totalDays, reason }) {
  if (!isUsingMemoryStore()) {
    const [res] = await getPool().execute(
      `INSERT INTO leave_requests (employee_id, leave_type_id, start_date, end_date, total_days, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [employeeId, leaveTypeId, startDate, endDate, totalDays, reason]
    );
    return res.insertId;
  }

  const mem = getMemoryStore();
  const id = mem.nextId('leave_requests');
  mem.store.leave_requests.unshift({
    id,
    employee_id: Number(employeeId),
    leave_type_id: Number(leaveTypeId),
    start_date: startDate,
    end_date: endDate,
    total_days: Number(totalDays),
    reason,
    status: 'pending',
    reviewed_by: null,
    reviewed_at: null,
    created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
  });
  return id;
}

export async function reviewLeaveRequest({ tx, leaveRequestId, status, reviewerUserId }) {
  if (tx.mode === 'mysql') {
    const conn = tx.connection;
    const [rows] = await conn.execute(
      'SELECT * FROM leave_requests WHERE id = ? FOR UPDATE',
      [leaveRequestId]
    );
    const reqRow = rows[0];
    if (!reqRow) return null;
    if (reqRow.status !== 'pending') {
      const err = new Error(`Leave request is already ${reqRow.status}`);
      err.status = 409;
      throw err;
    }
    await conn.execute(
      'UPDATE leave_requests SET status = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?',
      [status, reviewerUserId, leaveRequestId]
    );

    if (status === 'approved') {
      const leaveYear = new Date(reqRow.start_date).getFullYear();
      await conn.execute(
        `UPDATE leave_balances
         SET used_days = used_days + ?
         WHERE employee_id = ? AND leave_type_id = ? AND leave_year = ?`,
        [reqRow.total_days, reqRow.employee_id, reqRow.leave_type_id, leaveYear]
      );
    }
    return reqRow;
  }

  const mem = tx.memory;
  const reqRow = mem.store.leave_requests.find((r) => r.id === Number(leaveRequestId));
  if (!reqRow) return null;
  if (reqRow.status !== 'pending') {
    const err = new Error(`Leave request is already ${reqRow.status}`);
    err.status = 409;
    throw err;
  }
  reqRow.status = status;
  reqRow.reviewed_by = reviewerUserId;
  reqRow.reviewed_at = new Date().toISOString().slice(0, 19).replace('T', ' ');

  if (status === 'approved') {
    const leaveYear = new Date(reqRow.start_date).getFullYear();
    const bal = mem.store.leave_balances.find(
      (b) =>
        b.employee_id === reqRow.employee_id &&
        b.leave_type_id === reqRow.leave_type_id &&
        b.leave_year === leaveYear
    );
    if (bal) {
      bal.used_days = Number(bal.used_days) + Number(reqRow.total_days);
    }
  }
  return reqRow;
}

export async function cancelLeaveRequest({ leaveRequestId, employeeId }) {
  if (!isUsingMemoryStore()) {
    const [res] = await getPool().execute(
      "UPDATE leave_requests SET status = 'cancelled' WHERE id = ? AND employee_id = ? AND status = 'pending'",
      [leaveRequestId, employeeId]
    );
    return res.affectedRows > 0;
  }

  const mem = getMemoryStore();
  const row = mem.store.leave_requests.find(
    (r) => r.id === Number(leaveRequestId) && r.employee_id === Number(employeeId)
  );
  if (!row || row.status !== 'pending') return false;
  row.status = 'cancelled';
  return true;
}

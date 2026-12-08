import { getMemoryStore, getPool, isUsingMemoryStore } from '../config/db.js';
import { computePayrollBreakdown } from '../services/payrollService.js';

export async function listPayrollRuns({ month = null, year = null, employeeId = null } = {}) {
  if (!isUsingMemoryStore()) {
    const conditions = [];
    const params = [];
    if (month) {
      conditions.push('p.pay_month = ?');
      params.push(month);
    }
    if (year) {
      conditions.push('p.pay_year = ?');
      params.push(year);
    }
    if (employeeId) {
      conditions.push('p.employee_id = ?');
      params.push(employeeId);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await getPool().execute(
      `SELECT p.*, e.employee_code, e.first_name, e.last_name,
              d.name AS department_name, g.title AS designation_title,
              ps.id AS payslip_id, ps.payslip_number
       FROM payroll p
       INNER JOIN employees e ON e.id = p.employee_id
       INNER JOIN departments d ON d.id = e.department_id
       INNER JOIN designations g ON g.id = e.designation_id
       LEFT JOIN payslips ps ON ps.payroll_id = p.id
       ${where}
       ORDER BY p.pay_year DESC, p.pay_month DESC, p.id DESC`,
      params
    );
    return rows;
  }

  const mem = getMemoryStore();
  return mem.store.payroll
    .filter((p) => {
      if (month && p.pay_month !== Number(month)) return false;
      if (year && p.pay_year !== Number(year)) return false;
      if (employeeId && p.employee_id !== Number(employeeId)) return false;
      return true;
    })
    .map((p) => {
      const emp = mem.store.employees.find((e) => e.id === p.employee_id);
      const dept = mem.store.departments.find((d) => d.id === emp?.department_id);
      const desig = mem.store.designations.find((g) => g.id === emp?.designation_id);
      const ps = mem.store.payslips.find((s) => s.payroll_id === p.id);
      return {
        ...p,
        employee_code: emp?.employee_code || '',
        first_name: emp?.first_name || '',
        last_name: emp?.last_name || '',
        department_name: dept?.name || '',
        designation_title: desig?.title || '',
        payslip_id: ps?.id ?? null,
        payslip_number: ps?.payslip_number ?? null,
      };
    })
    .sort((a, b) => b.pay_year - a.pay_year || b.pay_month - a.pay_month || b.id - a.id);
}

export async function generateMonthlyPayroll({ tx, month, year, workingDays, generatedByUserId }) {
  if (tx.mode === 'mysql') {
    const conn = tx.connection;
    const [slabs] = await conn.execute('SELECT * FROM tax_slabs WHERE is_active = 1');
    const [activeEmployees] = await conn.execute(
      `SELECT e.id AS employee_id, ss.basic_salary, ss.housing_allowance, ss.transport_allowance,
              ss.medical_allowance, ss.other_allowances, ss.provident_fund_percent
       FROM employees e
       INNER JOIN salary_structures ss ON ss.employee_id = e.id AND ss.is_current = 1
       WHERE e.employment_status = 'active'`
    );

    const createdIds = [];
    for (const emp of activeEmployees) {
      const [existing] = await conn.execute(
        'SELECT id FROM payroll WHERE employee_id = ? AND pay_month = ? AND pay_year = ?',
        [emp.employee_id, month, year]
      );
      if (existing.length > 0) continue;

      const [unpaidRows] = await conn.execute(
        `SELECT COALESCE(SUM(lr.total_days), 0) AS unpaid_days
         FROM leave_requests lr
         INNER JOIN leave_types lt ON lt.id = lr.leave_type_id
         WHERE lr.employee_id = ? AND lr.status = 'approved' AND lt.is_paid = 0
           AND MONTH(lr.start_date) = ? AND YEAR(lr.start_date) = ?`,
        [emp.employee_id, month, year]
      );
      const [otRows] = await conn.execute(
        `SELECT COALESCE(SUM(overtime_hours), 0) AS ot_hours
         FROM attendance
         WHERE employee_id = ? AND MONTH(attendance_date) = ? AND YEAR(attendance_date) = ?`,
        [emp.employee_id, month, year]
      );
      const [bonusRows] = await conn.execute(
        `SELECT COALESCE(SUM(amount), 0) AS total_bonus
         FROM bonuses
         WHERE employee_id = ? AND payroll_id IS NULL
           AND MONTH(bonus_date) = ? AND YEAR(bonus_date) = ?`,
        [emp.employee_id, month, year]
      );
      const [dedRows] = await conn.execute(
        `SELECT COALESCE(SUM(amount), 0) AS total_ded
         FROM deductions
         WHERE employee_id = ? AND payroll_id IS NULL
           AND MONTH(deduction_date) = ? AND YEAR(deduction_date) = ?`,
        [emp.employee_id, month, year]
      );

      const calc = computePayrollBreakdown({
        structure: emp,
        workingDays,
        unpaidLeaveDays: Number(unpaidRows[0]?.unpaid_days || 0),
        overtimeHours: Number(otRows[0]?.ot_hours || 0),
        bonusesTotal: Number(bonusRows[0]?.total_bonus || 0),
        manualDeductionsTotal: Number(dedRows[0]?.total_ded || 0),
        taxSlabs: slabs,
      });

      const [res] = await conn.execute(
        `INSERT INTO payroll (
          employee_id, pay_month, pay_year, working_days, unpaid_leave_days,
          basic_salary, total_allowances, overtime_pay, total_bonuses,
          gross_salary, tax_deduction, unpaid_leave_deduction, other_deductions,
          net_salary, status, generated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
        [
          emp.employee_id,
          month,
          year,
          calc.workingDays,
          calc.unpaidLeaveDays,
          calc.basicSalary,
          calc.totalAllowances,
          calc.overtimePay,
          calc.totalBonuses,
          calc.grossSalary,
          calc.taxDeduction,
          calc.unpaidLeaveDeduction,
          calc.otherDeductions,
          calc.netSalary,
          generatedByUserId,
        ]
      );
      const payrollId = res.insertId;
      createdIds.push(payrollId);

      await conn.execute(
        `UPDATE bonuses SET payroll_id = ?
         WHERE employee_id = ? AND payroll_id IS NULL
           AND MONTH(bonus_date) = ? AND YEAR(bonus_date) = ?`,
        [payrollId, emp.employee_id, month, year]
      );
      await conn.execute(
        `UPDATE deductions SET payroll_id = ?
         WHERE employee_id = ? AND payroll_id IS NULL
           AND MONTH(deduction_date) = ? AND YEAR(deduction_date) = ?`,
        [payrollId, emp.employee_id, month, year]
      );
    }
    return createdIds;
  }

  const mem = tx.memory;
  const slabs = mem.store.tax_slabs.filter((s) => s.is_active === 1);
  const activeEmps = mem.store.employees.filter((e) => e.employment_status === 'active');
  const createdIds = [];

  for (const emp of activeEmps) {
    const exists = mem.store.payroll.some(
      (p) => p.employee_id === emp.id && p.pay_month === month && p.pay_year === year
    );
    if (exists) continue;

    const structure = mem.store.salary_structures.find(
      (s) => s.employee_id === emp.id && s.is_current === 1
    );
    if (!structure) continue;

    const unpaidLeaveDays = mem.store.leave_requests
      .filter((lr) => {
        if (lr.employee_id !== emp.id || lr.status !== 'approved') return false;
        const lt = mem.store.leave_types.find((t) => t.id === lr.leave_type_id);
        if (!lt || lt.is_paid === 1) return false;
        const [y, m] = lr.start_date.split('-').map(Number);
        return m === month && y === year;
      })
      .reduce((sum, lr) => sum + Number(lr.total_days || 0), 0);

    const overtimeHours = mem.store.attendance
      .filter((a) => {
        if (a.employee_id !== emp.id) return false;
        const [y, m] = a.attendance_date.split('-').map(Number);
        return m === month && y === year;
      })
      .reduce((sum, a) => sum + Number(a.overtime_hours || 0), 0);

    const matchingBonuses = mem.store.bonuses.filter((b) => {
      if (b.employee_id !== emp.id || b.payroll_id !== null) return false;
      const [y, m] = b.bonus_date.split('-').map(Number);
      return m === month && y === year;
    });
    const bonusesTotal = matchingBonuses.reduce((s, b) => s + Number(b.amount), 0);

    const matchingDeds = mem.store.deductions.filter((d) => {
      if (d.employee_id !== emp.id || d.payroll_id !== null) return false;
      const [y, m] = d.deduction_date.split('-').map(Number);
      return m === month && y === year;
    });
    const manualDeductionsTotal = matchingDeds.reduce((s, d) => s + Number(d.amount), 0);

    const calc = computePayrollBreakdown({
      structure,
      workingDays,
      unpaidLeaveDays,
      overtimeHours,
      bonusesTotal,
      manualDeductionsTotal,
      taxSlabs: slabs,
    });

    const id = mem.nextId('payroll');
    mem.store.payroll.unshift({
      id,
      employee_id: emp.id,
      pay_month: month,
      pay_year: year,
      working_days: calc.workingDays,
      unpaid_leave_days: calc.unpaidLeaveDays,
      basic_salary: calc.basicSalary,
      total_allowances: calc.totalAllowances,
      overtime_pay: calc.overtimePay,
      total_bonuses: calc.totalBonuses,
      gross_salary: calc.grossSalary,
      tax_deduction: calc.taxDeduction,
      unpaid_leave_deduction: calc.unpaidLeaveDeduction,
      other_deductions: calc.otherDeductions,
      net_salary: calc.netSalary,
      status: 'draft',
      generated_by: generatedByUserId,
      finalized_at: null,
      created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    });

    for (const b of matchingBonuses) b.payroll_id = id;
    for (const d of matchingDeds) d.payroll_id = id;
    createdIds.push(id);
  }

  return createdIds;
}

export async function adjustDraftPayroll({ payrollId, overtimePay, totalBonuses, otherDeductions }) {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute('SELECT * FROM payroll WHERE id = ?', [payrollId]);
    const row = rows[0];
    if (!row) return null;
    if (row.status !== 'draft') {
      const err = new Error('Only draft payroll records can be adjusted');
      err.status = 409;
      throw err;
    }
    const grossSalary =
      Number(row.basic_salary) +
      Number(row.total_allowances) +
      Number(overtimePay) +
      Number(totalBonuses);
    const netSalary = Math.max(
      0,
      grossSalary -
        Number(row.tax_deduction) -
        Number(row.unpaid_leave_deduction) -
        Number(otherDeductions)
    );
    await getPool().execute(
      `UPDATE payroll
       SET overtime_pay = ?, total_bonuses = ?, gross_salary = ?, other_deductions = ?, net_salary = ?
       WHERE id = ? AND status = 'draft'`,
      [overtimePay, totalBonuses, grossSalary, otherDeductions, netSalary, payrollId]
    );
    return true;
  }

  const mem = getMemoryStore();
  const row = mem.store.payroll.find((p) => p.id === Number(payrollId));
  if (!row) return null;
  if (row.status !== 'draft') {
    const err = new Error('Only draft payroll records can be adjusted');
    err.status = 409;
    throw err;
  }
  row.overtime_pay = Number(overtimePay);
  row.total_bonuses = Number(totalBonuses);
  row.other_deductions = Number(otherDeductions);
  row.gross_salary = Number(
    (
      Number(row.basic_salary) +
      Number(row.total_allowances) +
      row.overtime_pay +
      row.total_bonuses
    ).toFixed(2)
  );
  row.net_salary = Number(
    Math.max(
      0,
      row.gross_salary -
        Number(row.tax_deduction) -
        Number(row.unpaid_leave_deduction) -
        row.other_deductions
    ).toFixed(2)
  );
  return true;
}

export async function finalizePayrollRows({ tx, payrollIds }) {
  const finalized = [];

  if (tx.mode === 'mysql') {
    const conn = tx.connection;
    for (const id of payrollIds) {
      const [rows] = await conn.execute('SELECT * FROM payroll WHERE id = ? FOR UPDATE', [id]);
      const p = rows[0];
      if (!p || p.status !== 'draft') continue;

      await conn.execute(
        "UPDATE payroll SET status = 'finalized', finalized_at = NOW() WHERE id = ?",
        [id]
      );
      const payslipNumber = `PS-${p.pay_year}-${String(p.pay_month).padStart(2, '0')}-${String(id).padStart(4, '0')}`;
      await conn.execute(
        'INSERT IGNORE INTO payslips (payroll_id, payslip_number) VALUES (?, ?)',
        [id, payslipNumber]
      );
      finalized.push(id);
    }
    return finalized;
  }

  const mem = tx.memory;
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  for (const id of payrollIds) {
    const p = mem.store.payroll.find((row) => row.id === Number(id));
    if (!p || p.status !== 'draft') continue;
    p.status = 'finalized';
    p.finalized_at = now;
    const payslipNumber = `PS-${p.pay_year}-${String(p.pay_month).padStart(2, '0')}-${String(p.id).padStart(4, '0')}`;
    if (!mem.store.payslips.some((ps) => ps.payroll_id === p.id)) {
      mem.store.payslips.push({
        id: mem.nextId('payslips'),
        payroll_id: p.id,
        payslip_number: payslipNumber,
        pdf_file_path: null,
        generated_at: now,
      });
    }
    finalized.push(p.id);
  }
  return finalized;
}

export async function recordPayment({ tx, payrollId, paymentMethod, transactionReference, paymentDate, paidByUserId }) {
  if (tx.mode === 'mysql') {
    const conn = tx.connection;
    const [rows] = await conn.execute('SELECT * FROM payroll WHERE id = ? FOR UPDATE', [payrollId]);
    const p = rows[0];
    if (!p) {
      const err = new Error('Payroll record not found');
      err.status = 404;
      throw err;
    }
    if (p.status !== 'finalized') {
      const err = new Error('Payroll must be finalized before payment disbursement');
      err.status = 409;
      throw err;
    }
    const [res] = await conn.execute(
      `INSERT INTO payments (payroll_id, amount_paid, payment_method, transaction_reference, payment_date, paid_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [payrollId, p.net_salary, paymentMethod, transactionReference, paymentDate, paidByUserId]
    );
    await conn.execute("UPDATE payroll SET status = 'paid' WHERE id = ?", [payrollId]);
    return res.insertId;
  }

  const mem = tx.memory;
  const p = mem.store.payroll.find((row) => row.id === Number(payrollId));
  if (!p) {
    const err = new Error('Payroll record not found');
    err.status = 404;
    throw err;
  }
  if (p.status !== 'finalized') {
    const err = new Error('Payroll must be finalized before payment disbursement');
    err.status = 409;
    throw err;
  }
  const id = mem.nextId('payments');
  mem.store.payments.unshift({
    id,
    payroll_id: p.id,
    amount_paid: p.net_salary,
    payment_method: paymentMethod,
    transaction_reference: transactionReference,
    payment_date: paymentDate,
    paid_by: paidByUserId,
    created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
  });
  p.status = 'paid';
  return id;
}

export async function getPayslipById(payslipId) {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      `SELECT ps.id AS payslip_id, ps.payslip_number, ps.generated_at,
              p.*, e.employee_code, e.first_name, e.last_name, e.bank_name, e.bank_account_number,
              d.name AS department_name, g.title AS designation_title
       FROM payslips ps
       INNER JOIN payroll p ON p.id = ps.payroll_id
       INNER JOIN employees e ON e.id = p.employee_id
       INNER JOIN departments d ON d.id = e.department_id
       INNER JOIN designations g ON g.id = e.designation_id
       WHERE ps.id = ?
       LIMIT 1`,
      [payslipId]
    );
    return rows[0] || null;
  }

  const mem = getMemoryStore();
  const ps = mem.store.payslips.find((s) => s.id === Number(payslipId));
  if (!ps) return null;
  const p = mem.store.payroll.find((row) => row.id === ps.payroll_id);
  if (!p) return null;
  const emp = mem.store.employees.find((e) => e.id === p.employee_id);
  const dept = mem.store.departments.find((d) => d.id === emp?.department_id);
  const desig = mem.store.designations.find((g) => g.id === emp?.designation_id);
  return {
    ...p,
    payslip_id: ps.id,
    payslip_number: ps.payslip_number,
    generated_at: ps.generated_at,
    employee_code: emp?.employee_code || '',
    first_name: emp?.first_name || '',
    last_name: emp?.last_name || '',
    bank_name: emp?.bank_name || '',
    bank_account_number: emp?.bank_account_number || '',
    department_name: dept?.name || '',
    designation_title: desig?.title || '',
  };
}

export async function listPayslips({ employeeId = null } = {}) {
  if (!isUsingMemoryStore()) {
    const where = employeeId ? 'WHERE p.employee_id = ?' : '';
    const params = employeeId ? [employeeId] : [];
    const [rows] = await getPool().execute(
      `SELECT ps.id AS payslip_id, ps.payslip_number, ps.generated_at,
              p.id AS payroll_id, p.employee_id, p.pay_month, p.pay_year,
              p.gross_salary, p.tax_deduction, p.unpaid_leave_deduction, p.other_deductions, p.net_salary, p.status,
              e.employee_code, e.first_name, e.last_name, d.name AS department_name
       FROM payslips ps
       INNER JOIN payroll p ON p.id = ps.payroll_id
       INNER JOIN employees e ON e.id = p.employee_id
       INNER JOIN departments d ON d.id = e.department_id
       ${where}
       ORDER BY p.pay_year DESC, p.pay_month DESC, ps.id DESC`,
      params
    );
    return rows;
  }

  const mem = getMemoryStore();
  return mem.store.payslips
    .map((ps) => {
      const p = mem.store.payroll.find((row) => row.id === ps.payroll_id);
      if (!p) return null;
      if (employeeId && p.employee_id !== Number(employeeId)) return null;
      const emp = mem.store.employees.find((e) => e.id === p.employee_id);
      const dept = mem.store.departments.find((d) => d.id === emp?.department_id);
      return {
        payslip_id: ps.id,
        payslip_number: ps.payslip_number,
        generated_at: ps.generated_at,
        payroll_id: p.id,
        employee_id: p.employee_id,
        pay_month: p.pay_month,
        pay_year: p.pay_year,
        gross_salary: p.gross_salary,
        tax_deduction: p.tax_deduction,
        unpaid_leave_deduction: p.unpaid_leave_deduction,
        other_deductions: p.other_deductions,
        net_salary: p.net_salary,
        status: p.status,
        employee_code: emp?.employee_code || '',
        first_name: emp?.first_name || '',
        last_name: emp?.last_name || '',
        department_name: dept?.name || '',
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.pay_year - a.pay_year || b.pay_month - a.pay_month);
}

export async function addBonusOrDeduction({ type, employeeId, title, amount, date, remarks }) {
  const table = type === 'bonus' ? 'bonuses' : 'deductions';
  const dateCol = type === 'bonus' ? 'bonus_date' : 'deduction_date';

  if (!isUsingMemoryStore()) {
    const [res] = await getPool().execute(
      `INSERT INTO ${table} (employee_id, title, amount, ${dateCol}, remarks) VALUES (?, ?, ?, ?, ?)`,
      [employeeId, title, amount, date, remarks || null]
    );
    return res.insertId;
  }

  const mem = getMemoryStore();
  const id = mem.nextId(table);
  mem.store[table].unshift({
    id,
    employee_id: Number(employeeId),
    payroll_id: null,
    title,
    amount: Number(amount),
    [dateCol]: date,
    remarks: remarks || null,
  });
  return id;
}

export async function listBonusesAndDeductions() {
  if (!isUsingMemoryStore()) {
    const [bonuses] = await getPool().execute(
      `SELECT b.*, e.employee_code, e.first_name, e.last_name
       FROM bonuses b INNER JOIN employees e ON e.id = b.employee_id ORDER BY b.id DESC`
    );
    const [deductions] = await getPool().execute(
      `SELECT d.*, e.employee_code, e.first_name, e.last_name
       FROM deductions d INNER JOIN employees e ON e.id = d.employee_id ORDER BY d.id DESC`
    );
    return { bonuses, deductions };
  }
  const mem = getMemoryStore();
  const enrich = (row) => {
    const emp = mem.store.employees.find((e) => e.id === row.employee_id);
    return {
      ...row,
      employee_code: emp?.employee_code || '',
      first_name: emp?.first_name || '',
      last_name: emp?.last_name || '',
    };
  };
  return {
    bonuses: mem.store.bonuses.map(enrich),
    deductions: mem.store.deductions.map(enrich),
  };
}

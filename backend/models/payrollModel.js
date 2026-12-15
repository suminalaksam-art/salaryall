import { execute, queryAll, queryOne } from '../config/db.js';
import { adToBsPeriod } from '../services/nepaliCalendar.js';
import { computePayrollBreakdown, roundMoney } from '../services/payrollService.js';

export async function listPayrollRuns({ month = null, year = null, employeeId = null } = {}) {
  const conditions = [];
  const params = [];
  if (month) {
    conditions.push('p.pay_month = ?');
    params.push(Number(month));
  }
  if (year) {
    conditions.push('p.pay_year = ?');
    params.push(Number(year));
  }
  if (employeeId) {
    conditions.push('p.employee_id = ?');
    params.push(Number(employeeId));
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return queryAll(
    `SELECT p.*, e.employee_code, e.first_name, e.last_name,
            e.pan_number, e.tax_id_number, e.marital_status,
            e.ssf_number, e.epf_number, e.cit_number,
            e.bank_name, e.bank_branch, e.bank_account_number,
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
}

export async function generateMonthlyPayroll({
  tx,
  month,
  year,
  bsYear = null,
  bsMonth = null,
  workingDays,
  includeDashainBonus = false,
  generatedByUserId,
}) {
  const settings = tx.queryOne('SELECT * FROM payroll_settings WHERE id = 1') || {};
  const slabs = tx.queryAll('SELECT * FROM tax_slabs WHERE is_active = 1');

  const resolvedBs =
    bsYear && bsMonth
      ? { bsYear: Number(bsYear), bsMonth: Number(bsMonth) }
      : adToBsPeriod(year, month);

  const activeEmployees = tx.queryAll(
    `SELECT e.id AS employee_id, e.marital_status, e.enroll_ssf, e.enroll_epf, e.cit_monthly_amount,
            ss.basic_salary, ss.housing_allowance, ss.transport_allowance,
            ss.medical_allowance, ss.other_allowances, ss.provident_fund_percent
     FROM employees e
     INNER JOIN salary_structures ss ON ss.employee_id = e.id AND ss.is_current = 1
     WHERE e.employment_status = 'active'`
  );

  const createdIds = [];
  for (const emp of activeEmployees) {
    const existing = tx.queryOne(
      'SELECT id FROM payroll WHERE employee_id = ? AND pay_month = ? AND pay_year = ?',
      [emp.employee_id, month, year]
    );
    if (existing) continue;

    const unpaidRow = tx.queryOne(
      `SELECT COALESCE(SUM(lr.total_days), 0) AS unpaid_days
       FROM leave_requests lr
       INNER JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lr.employee_id = ? AND lr.status = 'approved' AND lt.is_paid = 0
         AND CAST(strftime('%m', lr.start_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', lr.start_date) AS INTEGER) = ?`,
      [emp.employee_id, month, year]
    );

    const otRow = tx.queryOne(
      `SELECT COALESCE(SUM(overtime_hours), 0) AS ot_hours
       FROM attendance
       WHERE employee_id = ?
         AND CAST(strftime('%m', attendance_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', attendance_date) AS INTEGER) = ?`,
      [emp.employee_id, month, year]
    );

    const bonusRow = tx.queryOne(
      `SELECT COALESCE(SUM(amount), 0) AS total_bonus
       FROM bonuses
       WHERE employee_id = ? AND payroll_id IS NULL
         AND CAST(strftime('%m', bonus_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', bonus_date) AS INTEGER) = ?`,
      [emp.employee_id, month, year]
    );

    const dedRow = tx.queryOne(
      `SELECT COALESCE(SUM(amount), 0) AS total_ded
       FROM deductions
       WHERE employee_id = ? AND payroll_id IS NULL
         AND CAST(strftime('%m', deduction_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', deduction_date) AS INTEGER) = ?`,
      [emp.employee_id, month, year]
    );

    // Active Salary Advances (Peski / Loans)
    const activeAdvances = tx.queryAll(
      `SELECT id, monthly_installment, remaining_balance
       FROM salary_advances
       WHERE employee_id = ? AND status = 'active' AND remaining_balance > 0`,
      [emp.employee_id]
    );
    const advanceInstallmentTotal = activeAdvances.reduce(
      (sum, adv) => sum + Math.min(Number(adv.monthly_installment || 0), Number(adv.remaining_balance || 0)),
      0
    );

    const calc = computePayrollBreakdown({
      structure: emp,
      settings,
      maritalStatus: emp.marital_status || 'single',
      enrollSsf: emp.enroll_ssf ?? 1,
      enrollEpf: emp.enroll_epf ?? 0,
      citMonthlyAmount: emp.cit_monthly_amount ?? 0,
      workingDays,
      unpaidLeaveDays: Number(unpaidRow?.unpaid_days || 0),
      overtimeHours: Number(otRow?.ot_hours || 0),
      bonusesTotal: Number(bonusRow?.total_bonus || 0),
      manualDeductionsTotal: Number(dedRow?.total_ded || 0),
      advanceInstallmentTotal,
      includeDashainBonus: Boolean(includeDashainBonus),
      taxSlabs: slabs,
    });

    const res = tx.execute(
      `INSERT INTO payroll (
        employee_id, pay_month, pay_year, bs_year, bs_month,
        working_days, unpaid_leave_days,
        basic_salary, total_allowances, overtime_pay, total_bonuses,
        gross_salary, tax_deduction, unpaid_leave_deduction,
        ssf_employee, ssf_employer, epf_employee, epf_employer,
        cit_deduction, advance_deduction, other_deductions,
        net_salary, status, generated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
      [
        emp.employee_id,
        month,
        year,
        resolvedBs.bsYear,
        resolvedBs.bsMonth,
        calc.workingDays,
        calc.unpaidLeaveDays,
        calc.basicSalary,
        calc.totalAllowances,
        calc.overtimePay,
        calc.totalBonuses,
        calc.grossSalary,
        calc.taxDeduction,
        calc.unpaidLeaveDeduction,
        calc.ssfEmployee,
        calc.ssfEmployer,
        calc.epfEmployee,
        calc.epfEmployer,
        calc.citDeduction,
        calc.advanceDeduction,
        calc.otherDeductions,
        calc.netSalary,
        generatedByUserId,
      ]
    );
    const payrollId = res.insertId;
    createdIds.push(payrollId);

    tx.execute(
      `UPDATE bonuses SET payroll_id = ?
       WHERE employee_id = ? AND payroll_id IS NULL
         AND CAST(strftime('%m', bonus_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', bonus_date) AS INTEGER) = ?`,
      [payrollId, emp.employee_id, month, year]
    );
    tx.execute(
      `UPDATE deductions SET payroll_id = ?
       WHERE employee_id = ? AND payroll_id IS NULL
         AND CAST(strftime('%m', deduction_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', deduction_date) AS INTEGER) = ?`,
      [payrollId, emp.employee_id, month, year]
    );
  }
  return createdIds;
}

export async function adjustDraftPayroll({
  payrollId,
  overtimePay,
  totalBonuses,
  otherDeductions,
}) {
  const row = queryOne('SELECT * FROM payroll WHERE id = ?', [payrollId]);
  if (!row) return null;
  if (row.status !== 'draft') {
    const err = new Error('Only draft payroll records can be adjusted');
    err.status = 409;
    throw err;
  }

  const grossSalary = roundMoney(
    Number(row.basic_salary) +
      Number(row.total_allowances) +
      Number(overtimePay) +
      Number(totalBonuses)
  );
  const netSalary = roundMoney(
    Math.max(
      0,
      grossSalary -
        Number(row.tax_deduction) -
        Number(row.unpaid_leave_deduction) -
        Number(otherDeductions)
    )
  );

  execute(
    `UPDATE payroll
     SET overtime_pay = ?, total_bonuses = ?, gross_salary = ?, other_deductions = ?, net_salary = ?
     WHERE id = ? AND status = 'draft'`,
    [
      roundMoney(overtimePay),
      roundMoney(totalBonuses),
      grossSalary,
      roundMoney(otherDeductions),
      netSalary,
      payrollId,
    ]
  );
  return true;
}

export async function finalizePayrollRows({ tx, payrollIds }) {
  const finalized = [];
  for (const id of payrollIds) {
    const p = tx.queryOne('SELECT * FROM payroll WHERE id = ?', [id]);
    if (!p || p.status !== 'draft') continue;

    // Deduct remaining Peski/loan balances when payroll is finalized
    if (Number(p.advance_deduction || 0) > 0) {
      let toRecover = Number(p.advance_deduction);
      const advances = tx.queryAll(
        `SELECT id, monthly_installment, remaining_balance
         FROM salary_advances
         WHERE employee_id = ? AND status = 'active' AND remaining_balance > 0
         ORDER BY id ASC`,
        [p.employee_id]
      );
      for (const adv of advances) {
        if (toRecover <= 0) break;
        const cap = Math.min(Number(adv.monthly_installment), Number(adv.remaining_balance), toRecover);
        const nextBalance = roundMoney(Math.max(0, Number(adv.remaining_balance) - cap));
        const nextStatus = nextBalance <= 0 ? 'settled' : 'active';
        tx.execute(
          'UPDATE salary_advances SET remaining_balance = ?, status = ? WHERE id = ?',
          [nextBalance, nextStatus, adv.id]
        );
        toRecover = roundMoney(toRecover - cap);
      }
    }

    tx.execute("UPDATE payroll SET status = 'finalized', finalized_at = datetime('now') WHERE id = ?", [
      id,
    ]);
    const payslipNumber = `PS-${p.pay_year}-${String(p.pay_month).padStart(2, '0')}-${String(id).padStart(4, '0')}`;
    tx.execute('INSERT OR IGNORE INTO payslips (payroll_id, payslip_number) VALUES (?, ?)', [
      id,
      payslipNumber,
    ]);
    finalized.push(id);
  }
  return finalized;
}

export async function recordPayment({
  tx,
  payrollId,
  paymentMethod,
  transactionReference,
  paymentDate,
  paidByUserId,
}) {
  const p = tx.queryOne('SELECT * FROM payroll WHERE id = ?', [payrollId]);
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

  const res = tx.execute(
    `INSERT INTO payments (payroll_id, amount_paid, payment_method, transaction_reference, payment_date, paid_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [payrollId, p.net_salary, paymentMethod, transactionReference, paymentDate, paidByUserId]
  );
  tx.execute("UPDATE payroll SET status = 'paid' WHERE id = ?", [payrollId]);
  return res.insertId;
}

export async function getPayslipById(payslipId) {
  return queryOne(
    `SELECT ps.id AS payslip_id, ps.payslip_number, ps.generated_at,
            p.*, e.employee_code, e.first_name, e.last_name,
            e.pan_number, e.tax_id_number, e.marital_status, e.ssf_number, e.epf_number,
            e.bank_name, e.bank_branch, e.bank_account_number,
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
}

export async function listPayslips({ employeeId = null, month = null, year = null } = {}) {
  const conditions = [];
  const params = [];
  if (employeeId) {
    conditions.push('p.employee_id = ?');
    params.push(Number(employeeId));
  }
  if (month) {
    conditions.push('p.pay_month = ?');
    params.push(Number(month));
  }
  if (year) {
    conditions.push('p.pay_year = ?');
    params.push(Number(year));
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return queryAll(
    `SELECT ps.id AS payslip_id, ps.payslip_number, ps.generated_at,
            p.*, e.employee_code, e.first_name, e.last_name,
            e.pan_number, e.tax_id_number, e.marital_status, e.ssf_number, e.epf_number,
            e.bank_name, e.bank_branch, e.bank_account_number,
            d.name AS department_name, g.title AS designation_title
     FROM payslips ps
     INNER JOIN payroll p ON p.id = ps.payroll_id
     INNER JOIN employees e ON e.id = p.employee_id
     INNER JOIN departments d ON d.id = e.department_id
     INNER JOIN designations g ON g.id = e.designation_id
     ${where}
     ORDER BY p.pay_year DESC, p.pay_month DESC, ps.id DESC`,
    params
  );
}

export async function addBonusOrDeduction({ type, employeeId, title, amount, date, remarks }) {
  const table = type === 'bonus' ? 'bonuses' : 'deductions';
  const dateCol = type === 'bonus' ? 'bonus_date' : 'deduction_date';
  const res = execute(
    `INSERT INTO ${table} (employee_id, title, amount, ${dateCol}, remarks) VALUES (?, ?, ?, ?, ?)`,
    [employeeId, title, amount, date, remarks || null]
  );
  return res.insertId;
}

export async function listBonusesAndDeductions() {
  const bonuses = queryAll(
    `SELECT b.*, e.employee_code, e.first_name, e.last_name
     FROM bonuses b INNER JOIN employees e ON e.id = b.employee_id ORDER BY b.id DESC`
  );
  const deductions = queryAll(
    `SELECT d.*, e.employee_code, e.first_name, e.last_name
     FROM deductions d INNER JOIN employees e ON e.id = d.employee_id ORDER BY d.id DESC`
  );
  return { bonuses, deductions };
}

export async function listSalaryAdvances() {
  return queryAll(
    `SELECT sa.*, e.employee_code, e.first_name, e.last_name, d.name AS department_name
     FROM salary_advances sa
     INNER JOIN employees e ON e.id = sa.employee_id
     INNER JOIN departments d ON d.id = e.department_id
     ORDER BY sa.id DESC`
  );
}

export async function createSalaryAdvance({
  employeeId,
  title,
  advanceType,
  totalAmount,
  monthlyInstallment,
  issueDate,
  remarks,
}) {
  const res = execute(
    `INSERT INTO salary_advances (
      employee_id, title, advance_type, total_amount, monthly_installment, remaining_balance, issue_date, status, remarks
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    [
      employeeId,
      title,
      advanceType || 'peski',
      Number(totalAmount),
      Number(monthlyInstallment),
      Number(totalAmount),
      issueDate,
      remarks || null,
    ]
  );
  return res.insertId;
}

export async function updateSalaryAdvanceStatus(id, status) {
  execute('UPDATE salary_advances SET status = ? WHERE id = ?', [status, id]);
}

export async function deleteSalaryAdvance(id) {
  execute('DELETE FROM salary_advances WHERE id = ?', [id]);
}

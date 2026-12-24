import { execute, queryAll, queryOne } from '../config/db.js';
import { adToBsPeriod, bsToAdPeriod, formatBsLabel, getFiscalYearForPeriod } from '../services/nepaliCalendar.js';
import { computePayrollBreakdown, roundMoney } from '../services/payrollService.js';

export async function listPayrollRuns({
  month = null,
  year = null,
  bsMonth = null,
  bsYear = null,
  employeeId = null,
} = {}) {
  const conditions = [];
  const params = [];
  if (bsMonth && bsYear) {
    conditions.push('( (p.bs_month = ? AND p.bs_year = ?) OR (p.bs_month IS NULL AND p.pay_month = ? AND p.pay_year = ?) )');
    const ad = bsToAdPeriod(bsYear, bsMonth);
    params.push(Number(bsMonth), Number(bsYear), ad.adMonth, ad.adYear);
  } else {
    if (month) {
      conditions.push('p.pay_month = ?');
      params.push(Number(month));
    }
    if (year) {
      conditions.push('p.pay_year = ?');
      params.push(Number(year));
    }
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
            ps.id AS payslip_id, ps.payslip_number,
            pay.id AS payment_id,
            pay.payment_method,
            pay.transaction_reference AS payment_reference,
            pay.payment_date,
            (
              SELECT et.status
              FROM esewa_transactions et
              WHERE et.payroll_id = p.id
              ORDER BY et.id DESC
              LIMIT 1
            ) AS latest_esewa_status,
            (
              SELECT et.ref_id
              FROM esewa_transactions et
              WHERE et.payroll_id = p.id
              ORDER BY et.id DESC
              LIMIT 1
            ) AS latest_esewa_ref_id
     FROM payroll p
     INNER JOIN employees e ON e.id = p.employee_id
     INNER JOIN departments d ON d.id = e.department_id
     INNER JOIN designations g ON g.id = e.designation_id
     LEFT JOIN payslips ps ON ps.payroll_id = p.id
     LEFT JOIN payments pay ON pay.payroll_id = p.id
     ${where}
     ORDER BY p.pay_year DESC, p.pay_month DESC, p.id DESC`,
    params
  );
}

/**
 * Selects active tax slabs stored for the given Nepal fiscal year (e.g. '2083/84').
 * Falls back to effective-dated slabs covering periodDate, then all active slabs.
 */
export function selectTaxSlabsForFiscalYear({ queryAllFn, fiscalYear, periodDate }) {
  let slabs = [];
  if (fiscalYear) {
    slabs = queryAllFn(
      `SELECT * FROM tax_slabs
       WHERE is_active = 1 AND fiscal_year = ?
       ORDER BY marital_status ASC, min_annual_income ASC`,
      [String(fiscalYear)]
    );
  }
  if (!slabs.length && periodDate) {
    slabs = queryAllFn(
      `SELECT * FROM tax_slabs
       WHERE is_active = 1
         AND (effective_from IS NULL OR effective_from <= ?)
         AND (effective_to IS NULL OR effective_to >= ?)
       ORDER BY marital_status ASC, min_annual_income ASC`,
      [periodDate, periodDate]
    );
  }
  if (!slabs.length) {
    slabs = queryAllFn(
      'SELECT * FROM tax_slabs WHERE is_active = 1 ORDER BY fiscal_year DESC, marital_status ASC, min_annual_income ASC'
    );
  }
  return slabs;
}

/**
 * Single shared calculation function used by BOTH the dashboard preview AND draft payroll generation.
 * Ensures TDS, SSF, LOP, Peski, and Net Pay are identical across every screen and export.
 */
function calculateEmployeePayrollsForPeriod({
  queryAllFn,
  queryOneFn,
  month,
  year,
  bsYear = null,
  bsMonth = null,
  workingDays,
  includeDashainBonus = false,
  search = '',
  employeeIds = null,
  skipExisting = false,
}) {
  const settings = queryOneFn('SELECT * FROM payroll_settings WHERE id = 1') || {};
  const resolvedBs =
    bsYear && bsMonth
      ? { bsYear: Number(bsYear), bsMonth: Number(bsMonth) }
      : adToBsPeriod(year, month);
  const resolvedAd = bsYear && bsMonth ? bsToAdPeriod(resolvedBs.bsYear, resolvedBs.bsMonth) : { adYear: Number(year), adMonth: Number(month) };
  const targetYear = resolvedAd.adYear;
  const targetMonth = resolvedAd.adMonth;

  const fiscalYear = getFiscalYearForPeriod(resolvedBs.bsYear, resolvedBs.bsMonth, targetYear, targetMonth);
  const periodDate = `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`;
  const slabs = selectTaxSlabsForFiscalYear({ queryAllFn, fiscalYear, periodDate });

  const lastDayOfMonth = new Date(targetYear, targetMonth, 0).getDate();
  const periodEndDate = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(lastDayOfMonth).padStart(2, '0')}`;
  const q = String(search || '').trim().toLowerCase();
  const selectedSet =
    Array.isArray(employeeIds) && employeeIds.length > 0
      ? new Set(employeeIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
      : null;

  const activeEmployees = queryAllFn(
    `SELECT e.id AS employee_id, e.employee_code, e.first_name, e.last_name,
            e.employment_status, e.marital_status, e.enroll_ssf, e.enroll_epf, e.cit_monthly_amount,
            d.name AS department_name
     FROM employees e
     INNER JOIN departments d ON d.id = e.department_id
     WHERE e.employment_status = 'active'`
  )
    .filter((emp) => {
      if (selectedSet && !selectedSet.has(Number(emp.employee_id))) return false;
      if (!q) return true;
      return (
        `${emp.first_name} ${emp.last_name}`.toLowerCase().includes(q) ||
        String(emp.employee_code || '').toLowerCase().includes(q) ||
        String(emp.department_name || '').toLowerCase().includes(q)
      );
    })
    .map((emp) => {
      let struct = queryOneFn(
        `SELECT basic_salary, housing_allowance, transport_allowance,
                medical_allowance, other_allowances, provident_fund_percent
         FROM salary_structures
         WHERE employee_id = ? AND effective_from <= ?
         ORDER BY effective_from DESC, id DESC
         LIMIT 1`,
        [emp.employee_id, periodEndDate]
      );
      if (!struct) {
        struct = queryOneFn(
          `SELECT basic_salary, housing_allowance, transport_allowance,
                  medical_allowance, other_allowances, provident_fund_percent
           FROM salary_structures
           WHERE employee_id = ? AND is_current = 1
           ORDER BY id DESC
           LIMIT 1`,
          [emp.employee_id]
        );
      }
      return struct ? { ...emp, ...struct } : null;
    })
    .filter(Boolean);

  const items = [];
  for (const emp of activeEmployees) {
    const existing = queryOneFn(
      'SELECT id, status FROM payroll WHERE employee_id = ? AND pay_month = ? AND pay_year = ?',
      [emp.employee_id, targetMonth, targetYear]
    );
    if (skipExisting && existing && existing.status !== 'draft') {
      continue;
    }

    const existingDraftId = existing?.status === 'draft' ? existing.id : null;

    const unpaidRow = queryOneFn(
      `SELECT COALESCE(SUM(lr.total_days), 0) AS unpaid_days
       FROM leave_requests lr
       INNER JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE lr.employee_id = ? AND lr.status = 'approved' AND lt.is_paid = 0
         AND CAST(strftime('%m', lr.start_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', lr.start_date) AS INTEGER) = ?`,
      [emp.employee_id, targetMonth, targetYear]
    );

    const otRow = fetchApprovedOvertimeSummary({
      queryOneFn,
      employeeId: emp.employee_id,
      month: targetMonth,
      year: targetYear,
      existingDraftPayrollId: existingDraftId,
    });

    const bonusRow = existingDraftId
      ? queryOneFn(
          `SELECT COALESCE(SUM(amount), 0) AS total_bonus
           FROM bonuses
           WHERE employee_id = ? AND (payroll_id IS NULL OR payroll_id = ?)
             AND CAST(strftime('%m', bonus_date) AS INTEGER) = ?
             AND CAST(strftime('%Y', bonus_date) AS INTEGER) = ?`,
          [emp.employee_id, existingDraftId, targetMonth, targetYear]
        )
      : queryOneFn(
          `SELECT COALESCE(SUM(amount), 0) AS total_bonus
           FROM bonuses
           WHERE employee_id = ? AND payroll_id IS NULL
             AND CAST(strftime('%m', bonus_date) AS INTEGER) = ?
             AND CAST(strftime('%Y', bonus_date) AS INTEGER) = ?`,
          [emp.employee_id, targetMonth, targetYear]
        );

    const dedRow = existingDraftId
      ? queryOneFn(
          `SELECT COALESCE(SUM(amount), 0) AS total_ded
           FROM deductions
           WHERE employee_id = ? AND (payroll_id IS NULL OR payroll_id = ?)
             AND CAST(strftime('%m', deduction_date) AS INTEGER) = ?
             AND CAST(strftime('%Y', deduction_date) AS INTEGER) = ?`,
          [emp.employee_id, existingDraftId, targetMonth, targetYear]
        )
      : queryOneFn(
          `SELECT COALESCE(SUM(amount), 0) AS total_ded
           FROM deductions
           WHERE employee_id = ? AND payroll_id IS NULL
             AND CAST(strftime('%m', deduction_date) AS INTEGER) = ?
             AND CAST(strftime('%Y', deduction_date) AS INTEGER) = ?`,
          [emp.employee_id, targetMonth, targetYear]
        );

    const activeAdvances = queryAllFn(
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
      workingDays: workingDays || settings.working_days_per_month || 26,
      unpaidLeaveDays: Number(unpaidRow?.unpaid_days || 0),
      overtimeHours: Number(otRow?.ot_hours || 0),
      bonusesTotal: Number(bonusRow?.total_bonus || 0),
      manualDeductionsTotal: Number(dedRow?.total_ded || 0),
      advanceInstallmentTotal,
      includeDashainBonus: Boolean(includeDashainBonus),
      taxSlabs: slabs,
    });

    items.push({ emp, calc, existingDraftId, existingStatus: existing?.status || null });
  }

  return { fiscalYear, resolvedBs, resolvedAd, items };
}

/**
 * Fetches total approved, unclaimed overtime hours for an employee in a period.
 * Only rows with overtime_status = 'approved' and either NULL overtime_payroll_id
 * or matching the specific draft payroll being recalculated are included.
 */
export function fetchApprovedOvertimeSummary({
  queryOneFn,
  employeeId,
  month,
  year,
  existingDraftPayrollId = null,
}) {
  if (existingDraftPayrollId) {
    return queryOneFn(
      `SELECT COALESCE(SUM(overtime_hours), 0) AS ot_hours
       FROM attendance
       WHERE employee_id = ?
         AND overtime_hours > 0
         AND overtime_status = 'approved'
         AND (overtime_payroll_id IS NULL OR overtime_payroll_id = ?)
         AND CAST(strftime('%m', attendance_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', attendance_date) AS INTEGER) = ?`,
      [employeeId, existingDraftPayrollId, month, year]
    );
  }
  return queryOneFn(
    `SELECT COALESCE(SUM(overtime_hours), 0) AS ot_hours
     FROM attendance
     WHERE employee_id = ?
       AND overtime_hours > 0
       AND overtime_status = 'approved'
       AND overtime_payroll_id IS NULL
       AND CAST(strftime('%m', attendance_date) AS INTEGER) = ?
       AND CAST(strftime('%Y', attendance_date) AS INTEGER) = ?`,
    [employeeId, month, year]
  );
}

/**
 * Re-links approved overtime attendance rows to a draft payroll inside a transaction,
 * clearing any stale links first so rejections or re-generations never double-count.
 */
function syncDraftOvertimeLinks({ tx, payrollId, employeeId, month, year }) {
  tx.execute('UPDATE attendance SET overtime_payroll_id = NULL WHERE overtime_payroll_id = ?', [
    payrollId,
  ]);
  tx.execute(
    `UPDATE attendance
     SET overtime_payroll_id = ?
     WHERE employee_id = ?
       AND overtime_hours > 0
       AND overtime_status = 'approved'
       AND overtime_payroll_id IS NULL
       AND CAST(strftime('%m', attendance_date) AS INTEGER) = ?
       AND CAST(strftime('%Y', attendance_date) AS INTEGER) = ?`,
    [payrollId, employeeId, month, year]
  );
}

/**
 * Recalculates a single existing DRAFT payroll row using latest approved overtime,
 * approved unpaid leave, active advances, bonuses, and deductions.
 * Never modifies finalized or paid payroll rows.
 */
export function recalculateDraftPayrollRow({ tx, payrollId, includeDashainBonus = null }) {
  const existing = tx.queryOne('SELECT * FROM payroll WHERE id = ?', [payrollId]);
  if (!existing || existing.status !== 'draft') return null;

  const settings = tx.queryOne('SELECT * FROM payroll_settings WHERE id = 1') || {};
  const resolvedBs =
    existing.bs_year && existing.bs_month
      ? { bsYear: Number(existing.bs_year), bsMonth: Number(existing.bs_month) }
      : adToBsPeriod(existing.pay_year, existing.pay_month);
  const fiscalYear = getFiscalYearForPeriod(
    resolvedBs.bsYear,
    resolvedBs.bsMonth,
    existing.pay_year,
    existing.pay_month
  );
  const periodDate = `${existing.pay_year}-${String(existing.pay_month).padStart(2, '0')}-01`;
  const lastDayOfMonth = new Date(existing.pay_year, existing.pay_month, 0).getDate();
  const periodEndDate = `${existing.pay_year}-${String(existing.pay_month).padStart(2, '0')}-${String(
    lastDayOfMonth
  ).padStart(2, '0')}`;
  const slabs = selectTaxSlabsForFiscalYear({
    queryAllFn: tx.queryAll,
    fiscalYear,
    periodDate,
  });

  const emp = tx.queryOne(
    `SELECT e.id AS employee_id, e.employee_code, e.first_name, e.last_name,
            e.marital_status, e.enroll_ssf, e.enroll_epf, e.cit_monthly_amount
     FROM employees e
     WHERE e.id = ?`,
    [existing.employee_id]
  );
  if (!emp) return null;

  let struct = tx.queryOne(
    `SELECT basic_salary, housing_allowance, transport_allowance,
            medical_allowance, other_allowances, provident_fund_percent
     FROM salary_structures
     WHERE employee_id = ? AND effective_from <= ?
     ORDER BY effective_from DESC, id DESC
     LIMIT 1`,
    [emp.employee_id, periodEndDate]
  );
  if (!struct) {
    struct = tx.queryOne(
      `SELECT basic_salary, housing_allowance, transport_allowance,
              medical_allowance, other_allowances, provident_fund_percent
       FROM salary_structures
       WHERE employee_id = ? AND is_current = 1
       ORDER BY id DESC
       LIMIT 1`,
      [emp.employee_id]
    );
  }
  if (!struct) return null;

  const fullEmp = { ...emp, ...struct };

  const unpaidRow = tx.queryOne(
    `SELECT COALESCE(SUM(lr.total_days), 0) AS unpaid_days
     FROM leave_requests lr
     INNER JOIN leave_types lt ON lt.id = lr.leave_type_id
     WHERE lr.employee_id = ? AND lr.status = 'approved' AND lt.is_paid = 0
       AND CAST(strftime('%m', lr.start_date) AS INTEGER) = ?
       AND CAST(strftime('%Y', lr.start_date) AS INTEGER) = ?`,
    [emp.employee_id, existing.pay_month, existing.pay_year]
  );

  // Unlink stale draft OT links first so rejected/edited rows are excluded cleanly
  tx.execute('UPDATE attendance SET overtime_payroll_id = NULL WHERE overtime_payroll_id = ?', [
    payrollId,
  ]);
  const otRow = fetchApprovedOvertimeSummary({
    queryOneFn: tx.queryOne,
    employeeId: emp.employee_id,
    month: existing.pay_month,
    year: existing.pay_year,
    existingDraftPayrollId: null,
  });

  const bonusRow = tx.queryOne(
    `SELECT COALESCE(SUM(amount), 0) AS total_bonus
     FROM bonuses
     WHERE employee_id = ? AND (payroll_id IS NULL OR payroll_id = ?)
       AND CAST(strftime('%m', bonus_date) AS INTEGER) = ?
       AND CAST(strftime('%Y', bonus_date) AS INTEGER) = ?`,
    [emp.employee_id, payrollId, existing.pay_month, existing.pay_year]
  );
  const dedRow = tx.queryOne(
    `SELECT COALESCE(SUM(amount), 0) AS total_ded
     FROM deductions
     WHERE employee_id = ? AND (payroll_id IS NULL OR payroll_id = ?)
       AND CAST(strftime('%m', deduction_date) AS INTEGER) = ?
       AND CAST(strftime('%Y', deduction_date) AS INTEGER) = ?`,
    [emp.employee_id, payrollId, existing.pay_month, existing.pay_year]
  );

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

  // Preserve Dashain festival bonus if caller didn't explicitly toggle it and it was previously applied
  const hadDashainLine = Boolean(
    tx.queryOne(
      "SELECT id FROM payroll_details WHERE payroll_id = ? AND component_code = 'BONUSES' AND remarks LIKE '%Dashain%'",
      [payrollId]
    )
  );
  const applyDashain = includeDashainBonus === null ? hadDashainLine : Boolean(includeDashainBonus);

  const calc = computePayrollBreakdown({
    structure: fullEmp,
    settings,
    maritalStatus: fullEmp.marital_status || 'single',
    enrollSsf: fullEmp.enroll_ssf ?? 1,
    enrollEpf: fullEmp.enroll_epf ?? 0,
    citMonthlyAmount: fullEmp.cit_monthly_amount ?? 0,
    workingDays: existing.working_days || settings.working_days_per_month || 26,
    unpaidLeaveDays: Number(unpaidRow?.unpaid_days || 0),
    overtimeHours: Number(otRow?.ot_hours || 0),
    bonusesTotal: Number(bonusRow?.total_bonus || 0),
    manualDeductionsTotal: Number(dedRow?.total_ded || 0),
    advanceInstallmentTotal,
    includeDashainBonus: applyDashain,
    taxSlabs: slabs,
  });

  tx.execute(
    `UPDATE payroll
     SET working_days = ?,
         unpaid_leave_days = ?,
         basic_salary = ?,
         total_allowances = ?,
         overtime_hours = ?,
         overtime_hourly_rate = ?,
         overtime_multiplier = ?,
         overtime_pay = ?,
         total_bonuses = ?,
         gross_salary = ?,
         tax_deduction = ?,
         unpaid_leave_deduction = ?,
         ssf_employee = ?,
         ssf_employer = ?,
         epf_employee = ?,
         epf_employer = ?,
         cit_deduction = ?,
         advance_deduction = ?,
         other_deductions = ?,
         net_salary = ?
     WHERE id = ? AND status = 'draft'`,
    [
      calc.workingDays,
      calc.unpaidLeaveDays,
      calc.basicSalary,
      calc.totalAllowances,
      calc.overtimeHours,
      calc.overtimeHourlyRate,
      calc.overtimeMultiplier,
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
      payrollId,
    ]
  );

  syncDraftOvertimeLinks({
    tx,
    payrollId,
    employeeId: emp.employee_id,
    month: existing.pay_month,
    year: existing.pay_year,
  });

  writePayrollDetailLines(tx, payrollId, calc, fullEmp);

  tx.execute(
    `UPDATE bonuses SET payroll_id = ?
     WHERE employee_id = ? AND payroll_id IS NULL
       AND CAST(strftime('%m', bonus_date) AS INTEGER) = ?
       AND CAST(strftime('%Y', bonus_date) AS INTEGER) = ?`,
    [payrollId, emp.employee_id, existing.pay_month, existing.pay_year]
  );
  tx.execute(
    `UPDATE deductions SET payroll_id = ?
     WHERE employee_id = ? AND payroll_id IS NULL
       AND CAST(strftime('%m', deduction_date) AS INTEGER) = ?
       AND CAST(strftime('%Y', deduction_date) AS INTEGER) = ?`,
    [payrollId, emp.employee_id, existing.pay_month, existing.pay_year]
  );

  return {
    payrollId,
    employeeId: emp.employee_id,
    overtimeHours: calc.overtimeHours,
    overtimeHourlyRate: calc.overtimeHourlyRate,
    overtimePay: calc.overtimePay,
    grossSalary: calc.grossSalary,
    netSalary: calc.netSalary,
  };
}

export async function previewMonthlyPayroll({
  month,
  year,
  bsYear = null,
  bsMonth = null,
  workingDays,
  includeDashainBonus = false,
  search = '',
  employeeIds = null,
}) {
  const { fiscalYear, resolvedBs, resolvedAd, items } = calculateEmployeePayrollsForPeriod({
    queryAllFn: queryAll,
    queryOneFn: queryOne,
    month,
    year,
    bsYear,
    bsMonth,
    workingDays,
    includeDashainBonus,
    search,
    employeeIds,
    skipExisting: false,
  });

  const targetMonth = resolvedAd.adMonth;
  const targetYear = resolvedAd.adYear;
  const bsLabel = formatBsLabel(resolvedBs.bsYear, resolvedBs.bsMonth, targetYear, targetMonth);

  // Full roster eligibility & OT overview for the selected period (ignoring employeeIds selection filter so admin can pick from all staff)
  const allStaffRows = queryAll(
    `SELECT e.id AS employee_id, e.employee_code, e.first_name, e.last_name,
            e.employment_status, d.name AS department_name
     FROM employees e
     INNER JOIN departments d ON d.id = e.department_id
     ORDER BY e.employee_code ASC, e.id ASC`
  );

  const calcByEmpId = new Map(items.map((entry) => [Number(entry.emp.employee_id), entry]));

  const employeeSummaries = allStaffRows.map((staff) => {
    const empId = Number(staff.employee_id);
    const hasStruct = Boolean(
      queryOne('SELECT id FROM salary_structures WHERE employee_id = ? LIMIT 1', [empId])
    );
    const existingPayroll = queryOne(
      'SELECT id, status, overtime_hours, overtime_pay, gross_salary, net_salary FROM payroll WHERE employee_id = ? AND pay_month = ? AND pay_year = ?',
      [empId, targetMonth, targetYear]
    );
    const otBreakdown = queryOne(
      `SELECT
         COALESCE(SUM(CASE WHEN overtime_status = 'approved' THEN overtime_hours ELSE 0 END), 0) AS approved_hours,
         COALESCE(SUM(CASE WHEN overtime_hours > 0 AND (overtime_status IS NULL OR overtime_status IN ('none', 'pending')) THEN overtime_hours ELSE 0 END), 0) AS pending_hours,
         COALESCE(SUM(CASE WHEN overtime_status = 'rejected' THEN overtime_hours ELSE 0 END), 0) AS rejected_hours
       FROM attendance
       WHERE employee_id = ?
         AND CAST(strftime('%m', attendance_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', attendance_date) AS INTEGER) = ?`,
      [empId, targetMonth, targetYear]
    );

    const eligible = staff.employment_status === 'active' && hasStruct;
    const ineligibleReason =
      staff.employment_status !== 'active'
        ? `Status: ${staff.employment_status.replace('_', ' ')}`
        : !hasStruct
          ? 'Missing salary structure'
          : null;

    const previewCalc = calcByEmpId.get(empId)?.calc || null;

    return {
      employee_id: empId,
      employee_code: staff.employee_code,
      first_name: staff.first_name,
      last_name: staff.last_name,
      department_name: staff.department_name,
      employment_status: staff.employment_status,
      has_salary_structure: hasStruct,
      eligible,
      ineligible_reason: ineligibleReason,
      existing_payroll_id: existingPayroll?.id || null,
      existing_status: existingPayroll?.status || null,
      approved_ot_hours: roundMoney(otBreakdown?.approved_hours || 0),
      pending_ot_hours: roundMoney(otBreakdown?.pending_hours || 0),
      rejected_ot_hours: roundMoney(otBreakdown?.rejected_hours || 0),
      est_overtime_hourly_rate: previewCalc ? previewCalc.overtimeHourlyRate : 0,
      est_overtime_pay: previewCalc ? previewCalc.overtimePay : 0,
      est_gross: previewCalc ? previewCalc.grossSalary : 0,
      est_net: previewCalc ? previewCalc.netSalary : 0,
    };
  });

  const eligibleEmployees = employeeSummaries.filter((e) => e.eligible);
  const existingPeriodRows = queryAll(
    'SELECT status FROM payroll WHERE pay_month = ? AND pay_year = ?',
    [targetMonth, targetYear]
  );
  const existingDraftCount = existingPeriodRows.filter((r) => r.status === 'draft').length;
  const existingFinalizedCount = existingPeriodRows.filter((r) => r.status === 'finalized').length;
  const existingPaidCount = existingPeriodRows.filter((r) => r.status === 'paid').length;
  const existingCount = existingPeriodRows.length;
  const missingCount = eligibleEmployees.filter((e) => !e.existing_payroll_id).length;

  let periodStatus = 'not_generated';
  if (existingCount > 0) {
    if (existingPaidCount === existingCount && missingCount === 0) periodStatus = 'paid';
    else if (existingFinalizedCount + existingPaidCount === existingCount && missingCount === 0) periodStatus = 'finalized';
    else if (existingDraftCount === existingCount && missingCount === 0) periodStatus = 'draft';
    else periodStatus = 'partial';
  }

  const totals = items.reduce(
    (acc, { calc }) => {
      acc.basic += Number(calc.basicSalary || 0);
      acc.allowances += Number(calc.totalAllowances || 0);
      acc.overtimePay += Number(calc.overtimePay || 0);
      acc.bonuses += Number(calc.totalBonuses || 0);
      acc.overtime += Number(calc.overtimePay || 0) + Number(calc.totalBonuses || 0);
      acc.gross += Number(calc.grossSalary || 0);
      acc.tax += Number(calc.taxDeduction || 0);
      acc.statutory +=
        Number(calc.ssfEmployee || 0) +
        Number(calc.epfEmployee || 0) +
        Number(calc.citDeduction || 0);
      acc.lopAndPeski +=
        Number(calc.unpaidLeaveDeduction || 0) + Number(calc.advanceDeduction || 0);
      acc.net += Number(calc.netSalary || 0);
      return acc;
    },
    {
      basic: 0,
      allowances: 0,
      overtimePay: 0,
      bonuses: 0,
      overtime: 0,
      gross: 0,
      tax: 0,
      statutory: 0,
      lopAndPeski: 0,
      net: 0,
    }
  );

  return {
    fiscalYear,
    bsYear: resolvedBs.bsYear,
    bsMonth: resolvedBs.bsMonth,
    bsLabel,
    adYear: targetYear,
    adMonth: targetMonth,
    periodStatus,
    eligibleCount: eligibleEmployees.length,
    existingCount,
    existingDraftCount,
    existingFinalizedCount,
    existingPaidCount,
    missingCount,
    count: items.length,
    totals: {
      basic: roundMoney(totals.basic),
      allowances: roundMoney(totals.allowances),
      overtimePay: roundMoney(totals.overtimePay),
      bonuses: roundMoney(totals.bonuses),
      overtime: roundMoney(totals.overtime),
      gross: roundMoney(totals.gross),
      tax: roundMoney(totals.tax),
      statutory: roundMoney(totals.statutory),
      lopAndPeski: roundMoney(totals.lopAndPeski),
      net: roundMoney(totals.net),
    },
    employees: employeeSummaries,
  };
}

export async function simulateEmployeeTds({
  monthlyBasic = 0,
  monthlyAllowances = 0,
  maritalStatus = 'single',
  enrollSsf = true,
  enrollEpf = false,
  citMonthly = 0,
  fiscalYear = null,
}) {
  const settings = queryOne('SELECT * FROM payroll_settings WHERE id = 1') || {};
  const targetFy =
    fiscalYear ||
    settings.fiscal_year ||
    getFiscalYearForPeriod(settings.current_bs_year, settings.current_bs_month);
  const slabs = selectTaxSlabsForFiscalYear({
    queryAllFn: queryAll,
    fiscalYear: targetFy,
    periodDate: null,
  });

  const calc = computePayrollBreakdown({
    structure: {
      basic_salary: Number(monthlyBasic || 0),
      housing_allowance: Number(monthlyAllowances || 0),
      transport_allowance: 0,
      medical_allowance: 0,
      other_allowances: 0,
      provident_fund_percent: 0,
    },
    settings,
    maritalStatus,
    enrollSsf: enrollSsf ? 1 : 0,
    enrollEpf: enrollEpf ? 1 : 0,
    citMonthlyAmount: Number(citMonthly || 0),
    workingDays: settings.working_days_per_month || 26,
    unpaidLeaveDays: 0,
    overtimeHours: 0,
    bonusesTotal: 0,
    manualDeductionsTotal: 0,
    advanceInstallmentTotal: 0,
    includeDashainBonus: false,
    taxSlabs: slabs,
  });

  return {
    fiscalYear: targetFy,
    grossMonthly: calc.grossSalary,
    ssfEmp: calc.ssfEmployee,
    epfEmp: calc.epfEmployee,
    citDeduction: calc.citDeduction,
    annualShield: roundMoney(calc.retirementTaxShield * 12),
    annualTaxable: calc.taxDetails.annualIncome,
    annualTax: calc.taxDetails.annualTax,
    monthlyTds: calc.taxDeduction,
    netMonthly: calc.netSalary,
    breakdown: calc.taxDetails.breakdown,
  };
}

export async function generateMonthlyPayroll({
  tx,
  month,
  year,
  bsYear = null,
  bsMonth = null,
  workingDays,
  includeDashainBonus = false,
  employeeIds = null,
  generatedByUserId,
}) {
  const { resolvedBs, resolvedAd, items } = calculateEmployeePayrollsForPeriod({
    queryAllFn: tx.queryAll,
    queryOneFn: tx.queryOne,
    month,
    year,
    bsYear,
    bsMonth,
    workingDays,
    includeDashainBonus,
    employeeIds,
    skipExisting: true,
  });

  const targetMonth = resolvedAd.adMonth;
  const targetYear = resolvedAd.adYear;
  const bsLabel = formatBsLabel(resolvedBs.bsYear, resolvedBs.bsMonth, targetYear, targetMonth);

  const createdIds = [];
  const updatedIds = [];
  for (const { emp, calc, existingDraftId } of items) {
    if (existingDraftId) {
      tx.execute(
        `UPDATE payroll
         SET bs_year = ?,
             bs_month = ?,
             working_days = ?,
             unpaid_leave_days = ?,
             basic_salary = ?,
             total_allowances = ?,
             overtime_hours = ?,
             overtime_hourly_rate = ?,
             overtime_multiplier = ?,
             overtime_pay = ?,
             total_bonuses = ?,
             gross_salary = ?,
             tax_deduction = ?,
             unpaid_leave_deduction = ?,
             ssf_employee = ?,
             ssf_employer = ?,
             epf_employee = ?,
             epf_employer = ?,
             cit_deduction = ?,
             advance_deduction = ?,
             other_deductions = ?,
             net_salary = ?
         WHERE id = ? AND status = 'draft'`,
        [
          resolvedBs.bsYear,
          resolvedBs.bsMonth,
          calc.workingDays,
          calc.unpaidLeaveDays,
          calc.basicSalary,
          calc.totalAllowances,
          calc.overtimeHours,
          calc.overtimeHourlyRate,
          calc.overtimeMultiplier,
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
          existingDraftId,
        ]
      );
      updatedIds.push(existingDraftId);

      syncDraftOvertimeLinks({
        tx,
        payrollId: existingDraftId,
        employeeId: emp.employee_id,
        month: targetMonth,
        year: targetYear,
      });
      writePayrollDetailLines(tx, existingDraftId, calc, emp);

      tx.execute(
        `UPDATE bonuses SET payroll_id = ?
         WHERE employee_id = ? AND payroll_id IS NULL
           AND CAST(strftime('%m', bonus_date) AS INTEGER) = ?
           AND CAST(strftime('%Y', bonus_date) AS INTEGER) = ?`,
        [existingDraftId, emp.employee_id, targetMonth, targetYear]
      );
      tx.execute(
        `UPDATE deductions SET payroll_id = ?
         WHERE employee_id = ? AND payroll_id IS NULL
           AND CAST(strftime('%m', deduction_date) AS INTEGER) = ?
           AND CAST(strftime('%Y', deduction_date) AS INTEGER) = ?`,
        [existingDraftId, emp.employee_id, targetMonth, targetYear]
      );
      continue;
    }

    const res = tx.execute(
      `INSERT INTO payroll (
        employee_id, pay_month, pay_year, bs_year, bs_month,
        working_days, unpaid_leave_days,
        basic_salary, total_allowances,
        overtime_hours, overtime_hourly_rate, overtime_multiplier, overtime_pay,
        total_bonuses, gross_salary, tax_deduction, unpaid_leave_deduction,
        ssf_employee, ssf_employer, epf_employee, epf_employer,
        cit_deduction, advance_deduction, other_deductions,
        net_salary, status, generated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
      [
        emp.employee_id,
        targetMonth,
        targetYear,
        resolvedBs.bsYear,
        resolvedBs.bsMonth,
        calc.workingDays,
        calc.unpaidLeaveDays,
        calc.basicSalary,
        calc.totalAllowances,
        calc.overtimeHours,
        calc.overtimeHourlyRate,
        calc.overtimeMultiplier,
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

    syncDraftOvertimeLinks({
      tx,
      payrollId,
      employeeId: emp.employee_id,
      month: targetMonth,
      year: targetYear,
    });

    // Record itemized payroll_details rows for full auditability
    writePayrollDetailLines(tx, payrollId, calc, emp);

    tx.execute(
      `UPDATE bonuses SET payroll_id = ?
       WHERE employee_id = ? AND payroll_id IS NULL
         AND CAST(strftime('%m', bonus_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', bonus_date) AS INTEGER) = ?`,
      [payrollId, emp.employee_id, targetMonth, targetYear]
    );
    tx.execute(
      `UPDATE deductions SET payroll_id = ?
       WHERE employee_id = ? AND payroll_id IS NULL
         AND CAST(strftime('%m', deduction_date) AS INTEGER) = ?
         AND CAST(strftime('%Y', deduction_date) AS INTEGER) = ?`,
      [payrollId, emp.employee_id, targetMonth, targetYear]
    );
  }
  return {
    createdIds,
    updatedIds,
    bsYear: resolvedBs.bsYear,
    bsMonth: resolvedBs.bsMonth,
    bsLabel,
    adYear: targetYear,
    adMonth: targetMonth,
  };
}

function writePayrollDetailLines(tx, payrollId, calc, emp = {}) {
  tx.execute('DELETE FROM payroll_details WHERE payroll_id = ?', [payrollId]);
  const overtimeRemarks =
    Number(calc.overtimeHours || 0) > 0
      ? `${Number(calc.overtimeHours).toFixed(1)}h @ NPR ${Number(
          calc.overtimeHourlyRate || 0
        ).toFixed(2)}/hr (${Number(calc.overtimeMultiplier || 1.5)}x)`
      : null;
  const bonusRemarks =
    Number(calc.dashainBonus || 0) > 0
      ? `Includes Dashain Festival Allowance (NPR ${Number(calc.dashainBonus).toFixed(2)})`
      : null;
  const lines = [
    ['BASIC', 'Basic Salary', 'earning', calc.basicSalary, null],
    ['HOUSING', 'Housing Allowance', 'earning', Number(emp.housing_allowance || 0), null],
    ['TRANSPORT', 'Transport Allowance', 'earning', Number(emp.transport_allowance || 0), null],
    ['MEDICAL', 'Medical Allowance', 'earning', Number(emp.medical_allowance || 0), null],
    ['OTHER_ALLOW', 'Other Allowances', 'earning', Number(emp.other_allowances || 0), null],
    ['OVERTIME', 'Overtime Pay', 'earning', calc.overtimePay, overtimeRemarks],
    ['BONUSES', 'Bonuses & Festival Allowance', 'earning', calc.totalBonuses, bonusRemarks],
    ['TDS', 'Income Tax (TDS)', 'deduction', calc.taxDeduction, null],
    ['SSF_EMP', 'SSF Employee Contribution', 'deduction', calc.ssfEmployee, null],
    ['EPF_EMP', 'EPF Employee Contribution', 'deduction', calc.epfEmployee, null],
    ['CIT', 'Citizen Investment Trust (CIT)', 'deduction', calc.citDeduction, null],
    ['LOP', 'Unpaid Leave Deduction (LOP)', 'deduction', calc.unpaidLeaveDeduction, null],
    ['ADVANCE', 'Salary Advance (Peski) Recovery', 'deduction', calc.advanceDeduction, null],
    ['OTHER_DED', 'Other Deductions', 'deduction', calc.otherDeductions, null],
    ['SSF_ER', 'SSF Employer Contribution', 'employer_contribution', calc.ssfEmployer, null],
    ['EPF_ER', 'EPF Employer Contribution', 'employer_contribution', calc.epfEmployer, null],
  ];

  for (const [code, name, type, amount, remarks] of lines) {
    const rounded = roundMoney(amount || 0);
    if (rounded > 0 || code === 'BASIC') {
      tx.execute(
        `INSERT INTO payroll_details (payroll_id, component_code, component_name, component_type, amount, remarks)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [payrollId, code, name, type, rounded, remarks]
      );
    }
  }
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
  // Note: row.other_deductions already includes SSF/EPF/CIT/Peski + manual deductions
  // (matching computePayrollBreakdown), so we must NOT subtract them a second time.
  const netSalary = roundMoney(
    Math.max(
      0,
      grossSalary -
        Number(row.tax_deduction || 0) -
        Number(row.unpaid_leave_deduction || 0) -
        Number(otherDeductions || 0)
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

  // Sync adjusted itemized earning/deduction lines in payroll_details
  execute(
    "DELETE FROM payroll_details WHERE payroll_id = ? AND component_code IN ('OVERTIME', 'BONUSES', 'OTHER_DED')",
    [payrollId]
  );
  if (roundMoney(overtimePay) > 0) {
    const otRemarks =
      Number(row.overtime_hours || 0) > 0
        ? `${Number(row.overtime_hours).toFixed(1)}h @ NPR ${Number(
            row.overtime_hourly_rate || 0
          ).toFixed(2)}/hr (${Number(row.overtime_multiplier || 1.5)}x)`
        : null;
    execute(
      `INSERT INTO payroll_details (payroll_id, component_code, component_name, component_type, amount, remarks)
       VALUES (?, 'OVERTIME', 'Overtime Pay', 'earning', ?, ?)`,
      [payrollId, roundMoney(overtimePay), otRemarks]
    );
  }
  if (roundMoney(totalBonuses) > 0) {
    execute(
      `INSERT INTO payroll_details (payroll_id, component_code, component_name, component_type, amount)
       VALUES (?, 'BONUSES', 'Bonuses & Festival Allowance', 'earning', ?)`,
      [payrollId, roundMoney(totalBonuses)]
    );
  }
  if (roundMoney(otherDeductions) > 0) {
    execute(
      `INSERT INTO payroll_details (payroll_id, component_code, component_name, component_type, amount)
       VALUES (?, 'OTHER_DED', 'Other Deductions', 'deduction', ?)`,
      [payrollId, roundMoney(otherDeductions)]
    );
  }
  return true;
}

/**
 * Controlled correction process for finalized or paid payroll records.
 * Keeps the original finalized payslip immutable and queues an auditable
 * bonus/addition or deduction entry for the next open payroll cycle.
 */
export function createControlledPayrollCorrection({
  tx,
  payrollId,
  type,
  title,
  amount,
  effectiveDate,
  reason,
}) {
  const row = tx.queryOne(
    `SELECT p.*, e.user_id AS employee_user_id, e.first_name, e.last_name, e.employee_code
     FROM payroll p
     INNER JOIN employees e ON e.id = p.employee_id
     WHERE p.id = ?
     LIMIT 1`,
    [payrollId]
  );
  if (!row) {
    const err = new Error('Payroll record not found');
    err.status = 404;
    throw err;
  }
  if (row.status === 'draft') {
    const err = new Error('Draft payroll records can be adjusted directly or recalculated.');
    err.status = 409;
    throw err;
  }

  const bsLabel = formatBsLabel(row.bs_year, row.bs_month, row.pay_year, row.pay_month);
  const cleanReason = String(reason || '').trim().slice(0, 200);
  const remark = `Correction for ${bsLabel} Payroll #${row.id}: ${cleanReason}`;
  const table = type === 'addition' ? 'bonuses' : 'deductions';
  const dateCol = type === 'addition' ? 'bonus_date' : 'deduction_date';

  const res = tx.execute(
    `INSERT INTO ${table} (employee_id, payroll_id, title, amount, ${dateCol}, remarks)
     VALUES (?, NULL, ?, ?, ?, ?)`,
    [row.employee_id, title, roundMoney(amount), effectiveDate, remark]
  );

  return {
    correctionId: res.insertId,
    table,
    payrollId: row.id,
    employeeId: row.employee_id,
    employeeUserId: row.employee_user_id || null,
    employeeName: `${row.first_name} ${row.last_name}`,
    sourcePeriodLabel: bsLabel,
    amount: roundMoney(amount),
    type,
    effectiveDate,
    remark,
  };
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
    const empUser = tx.queryOne('SELECT user_id FROM employees WHERE id = ? LIMIT 1', [p.employee_id]);
    finalized.push({
      id,
      employeeId: p.employee_id,
      userId: empUser?.user_id ?? null,
      payMonth: p.pay_month,
      payYear: p.pay_year,
      netSalary: p.net_salary,
      payslipNumber,
    });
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
  const existingPayment = tx.queryOne('SELECT id FROM payments WHERE payroll_id = ? LIMIT 1', [payrollId]);
  if (existingPayment) {
    const err = new Error('This salary has already been paid');
    err.status = 409;
    throw err;
  }

  const res = tx.execute(
    `INSERT INTO payments (payroll_id, amount_paid, payment_method, transaction_reference, payment_date, paid_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [payrollId, p.net_salary, paymentMethod, transactionReference, paymentDate, paidByUserId]
  );
  tx.execute("UPDATE payroll SET status = 'paid' WHERE id = ?", [payrollId]);
  const empUser = tx.queryOne('SELECT user_id FROM employees WHERE id = ? LIMIT 1', [p.employee_id]);
  return {
    paymentId: res.insertId,
    employeeId: p.employee_id,
    userId: empUser?.user_id ?? null,
    payMonth: p.pay_month,
    payYear: p.pay_year,
    amountPaid: p.net_salary,
  };
}

export function getPayrollForEsewaPayment({ tx, payrollId }) {
  return tx.queryOne(
    `SELECT p.id, p.employee_id, p.pay_month, p.pay_year, p.bs_month, p.bs_year,
            p.net_salary, p.status,
            e.employee_code, e.first_name, e.last_name
     FROM payroll p
     INNER JOIN employees e ON e.id = p.employee_id
     WHERE p.id = ?
     LIMIT 1`,
    [payrollId]
  );
}

export function createEsewaTransaction({
  tx,
  payrollId,
  transactionUuid,
  productCode,
  expectedAmount,
  initiatedByUserId,
}) {
  const res = tx.execute(
    `INSERT INTO esewa_transactions (
      payroll_id, transaction_uuid, product_code, expected_amount, status, initiated_by
    ) VALUES (?, ?, ?, ?, 'pending', ?)`,
    [payrollId, transactionUuid, productCode, Number(expectedAmount), initiatedByUserId]
  );
  return res.insertId;
}

export function getEsewaTransactionByUuid(transactionUuid, queryOneFn = queryOne) {
  return queryOneFn(
    `SELECT et.*, p.status AS payroll_status, p.net_salary AS payroll_net_salary,
            p.employee_id, p.pay_month, p.pay_year,
            e.first_name, e.last_name, e.employee_code
     FROM esewa_transactions et
     INNER JOIN payroll p ON p.id = et.payroll_id
     INNER JOIN employees e ON e.id = p.employee_id
     WHERE et.transaction_uuid = ?
     LIMIT 1`,
    [String(transactionUuid)]
  );
}

export function updateEsewaTransactionStatus({
  tx = null,
  transactionUuid,
  status,
  refId = null,
  esewaStatus = null,
  rawResponse = null,
  paymentId = null,
}) {
  const execFn = tx ? tx.execute : execute;
  const serializedRaw =
    rawResponse === null || rawResponse === undefined
      ? null
      : typeof rawResponse === 'string'
        ? rawResponse
        : JSON.stringify(rawResponse);
  execFn(
    `UPDATE esewa_transactions
     SET status = ?,
         ref_id = COALESCE(?, ref_id),
         esewa_status = COALESCE(?, esewa_status),
         raw_response = COALESCE(?, raw_response),
         payment_id = COALESCE(?, payment_id),
         updated_at = datetime('now')
     WHERE transaction_uuid = ?`,
    [status, refId, esewaStatus, serializedRaw, paymentId, String(transactionUuid)]
  );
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

export async function getPayrollOwnerById(payrollId) {
  return queryOne('SELECT id, employee_id FROM payroll WHERE id = ? LIMIT 1', [payrollId]);
}

export async function listPayrollDetails(payrollId) {
  return queryAll(
    `SELECT id, payroll_id, component_code, component_name, component_type, amount, remarks, created_at
     FROM payroll_details
     WHERE payroll_id = ?
     ORDER BY
       CASE component_type
         WHEN 'earning' THEN 1
         WHEN 'deduction' THEN 2
         ELSE 3
       END,
       id ASC`,
    [payrollId]
  );
}

export async function listPayments({ employeeId = null } = {}) {
  const where = employeeId ? 'WHERE p.employee_id = ?' : '';
  const params = employeeId ? [Number(employeeId)] : [];
  return queryAll(
    `SELECT pay.id, pay.payroll_id, pay.amount_paid, pay.payment_method,
            pay.transaction_reference, pay.payment_date, pay.created_at,
            p.pay_month, p.pay_year, p.bs_month, p.bs_year, p.status AS payroll_status,
            p.employee_id, e.employee_code, e.first_name, e.last_name,
            e.bank_name, e.bank_account_number,
            d.name AS department_name,
            ps.id AS payslip_id, ps.payslip_number,
            u.email AS paid_by_email
     FROM payments pay
     INNER JOIN payroll p ON p.id = pay.payroll_id
     INNER JOIN employees e ON e.id = p.employee_id
     INNER JOIN departments d ON d.id = e.department_id
     LEFT JOIN payslips ps ON ps.payroll_id = p.id
     LEFT JOIN users u ON u.id = pay.paid_by
     ${where}
     ORDER BY pay.payment_date DESC, pay.id DESC`,
    params
  );
}

export async function listSalaryComponents() {
  return queryAll(
    `SELECT id, code, name, component_type, calculation_mode, default_value, is_statutory, is_active
     FROM salary_components
     WHERE is_active = 1
     ORDER BY
       CASE component_type
         WHEN 'earning' THEN 1
         WHEN 'deduction' THEN 2
         ELSE 3
       END,
       id ASC`
  );
}

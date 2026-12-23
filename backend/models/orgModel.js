import { execute, queryAll, queryOne } from '../config/db.js';

export async function listDepartments() {
  return queryAll(
    `SELECT d.id, d.name, d.description, d.created_at,
            COUNT(e.id) AS employee_count
     FROM departments d
     LEFT JOIN employees e ON e.department_id = d.id AND e.employment_status = 'active'
     GROUP BY d.id
     ORDER BY d.name ASC`
  );
}

export async function createDepartment({ name, description }) {
  const res = execute('INSERT INTO departments (name, description) VALUES (?, ?)', [
    name,
    description || null,
  ]);
  return { id: res.insertId, name, description: description || null };
}

export async function deleteDepartment(id) {
  const inUse = queryOne('SELECT id FROM employees WHERE department_id = ? LIMIT 1', [id]);
  if (inUse) {
    const err = new Error('Cannot delete a department assigned to existing employees');
    err.status = 409;
    throw err;
  }
  execute('DELETE FROM departments WHERE id = ?', [id]);
}

export async function listDesignations() {
  return queryAll(
    'SELECT id, title, level_order, created_at FROM designations ORDER BY level_order ASC, title ASC'
  );
}

export async function createDesignation({ title, levelOrder }) {
  const res = execute('INSERT INTO designations (title, level_order) VALUES (?, ?)', [
    title,
    levelOrder,
  ]);
  return { id: res.insertId, title, level_order: levelOrder };
}

export async function listTaxSlabs({ fiscalYear = null } = {}) {
  const fy = fiscalYear && String(fiscalYear).trim() ? String(fiscalYear).trim() : null;
  if (fy) {
    return queryAll(
      `SELECT id, slab_name, marital_status, min_annual_income, max_annual_income,
              tax_rate_percent, fiscal_year, effective_from, effective_to, is_active
       FROM tax_slabs
       WHERE fiscal_year = ?
       ORDER BY fiscal_year DESC, marital_status ASC, min_annual_income ASC`,
      [fy]
    );
  }
  return queryAll(
    `SELECT id, slab_name, marital_status, min_annual_income, max_annual_income,
            tax_rate_percent, fiscal_year, effective_from, effective_to, is_active
     FROM tax_slabs
     ORDER BY fiscal_year DESC, marital_status ASC, min_annual_income ASC`
  );
}

export async function createTaxSlab({
  slabName,
  maritalStatus,
  minAnnualIncome,
  maxAnnualIncome,
  taxRatePercent,
  fiscalYear = '2083/84',
  effectiveFrom = '2026-07-17',
  effectiveTo = null,
  isActive = 1,
}) {
  const maxVal =
    maxAnnualIncome === null || maxAnnualIncome === '' || maxAnnualIncome === undefined
      ? null
      : Number(maxAnnualIncome);
  const toVal = effectiveTo && String(effectiveTo).trim() ? String(effectiveTo).trim() : null;
  const activeVal = isActive ? 1 : 0;

  const res = execute(
    `INSERT INTO tax_slabs (
      slab_name, marital_status, min_annual_income, max_annual_income,
      tax_rate_percent, fiscal_year, effective_from, effective_to, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      slabName,
      maritalStatus || 'single',
      Number(minAnnualIncome),
      maxVal,
      Number(taxRatePercent),
      fiscalYear || '2083/84',
      effectiveFrom || '2025-07-16',
      toVal,
      activeVal,
    ]
  );

  execute(
    `INSERT OR REPLACE INTO tax_rules (
      rule_code, rule_name, marital_status, fiscal_year, effective_from, effective_to,
      min_annual_income, max_annual_income, tax_rate_percent, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `SLAB-${res.insertId}`,
      slabName,
      maritalStatus || 'single',
      fiscalYear || '2083/84',
      effectiveFrom || '2025-07-16',
      toVal,
      Number(minAnnualIncome),
      maxVal,
      Number(taxRatePercent),
      activeVal,
    ]
  );

  return res.insertId;
}

export async function updateTaxSlab(id, fields) {
  const maxVal =
    fields.maxAnnualIncome === null ||
    fields.maxAnnualIncome === '' ||
    fields.maxAnnualIncome === undefined
      ? null
      : Number(fields.maxAnnualIncome);
  const toVal = fields.effectiveTo && String(fields.effectiveTo).trim() ? String(fields.effectiveTo).trim() : null;
  const fiscalYear = fields.fiscalYear || '2083/84';
  const effectiveFrom = fields.effectiveFrom || '2026-07-17';
  const activeVal = fields.isActive ? 1 : 0;

  execute(
    `UPDATE tax_slabs
     SET slab_name = ?, marital_status = ?, min_annual_income = ?, max_annual_income = ?,
         tax_rate_percent = ?, fiscal_year = ?, effective_from = ?, effective_to = ?, is_active = ?
     WHERE id = ?`,
    [
      fields.slabName,
      fields.maritalStatus || 'single',
      Number(fields.minAnnualIncome),
      maxVal,
      Number(fields.taxRatePercent),
      fiscalYear,
      effectiveFrom,
      toVal,
      activeVal,
      id,
    ]
  );

  execute(
    `INSERT OR REPLACE INTO tax_rules (
      rule_code, rule_name, marital_status, fiscal_year, effective_from, effective_to,
      min_annual_income, max_annual_income, tax_rate_percent, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      `SLAB-${id}`,
      fields.slabName,
      fields.maritalStatus || 'single',
      fiscalYear,
      effectiveFrom,
      toVal,
      Number(fields.minAnnualIncome),
      maxVal,
      Number(fields.taxRatePercent),
      activeVal,
    ]
  );
}

export async function deleteTaxSlab(id) {
  execute('DELETE FROM tax_slabs WHERE id = ?', [id]);
  execute('DELETE FROM tax_rules WHERE rule_code = ?', [`SLAB-${id}`]);
}

export async function getPayrollSettings() {
  let row = queryOne('SELECT * FROM payroll_settings WHERE id = 1');
  if (!row) {
    execute('INSERT OR IGNORE INTO payroll_settings (id) VALUES (1)');
    row = queryOne('SELECT * FROM payroll_settings WHERE id = 1');
  }
  return row;
}

export async function updatePayrollSettings(fields) {
  execute(
    `UPDATE payroll_settings
     SET company_name = ?, company_pan = ?, company_ssf_code = ?,
         fiscal_year = ?, calendar_mode = ?, current_bs_year = ?, current_bs_month = ?,
         working_days_per_month = ?, overtime_multiplier = ?,
         ssf_employee_percent = ?, ssf_employer_percent = ?,
         epf_employee_percent = ?, epf_employer_percent = ?,
         cit_max_annual_limit = ?,
         dashain_bonus_enabled = ?, dashain_bonus_month_bs = ?, dashain_bonus_multiplier = ?,
         default_allowance_housing = ?, default_allowance_transport = ?, default_allowance_medical = ?,
         default_bank_format = ?,
         language = ?, date_format = ?,
         updated_at = datetime('now')
     WHERE id = 1`,
    [
      fields.company_name,
      fields.company_pan,
      fields.company_ssf_code,
      fields.fiscal_year,
      fields.calendar_mode,
      Number(fields.current_bs_year),
      Number(fields.current_bs_month),
      Number(fields.working_days_per_month),
      Number(fields.overtime_multiplier),
      Number(fields.ssf_employee_percent),
      Number(fields.ssf_employer_percent),
      Number(fields.epf_employee_percent),
      Number(fields.epf_employer_percent),
      Number(fields.cit_max_annual_limit),
      fields.dashain_bonus_enabled ? 1 : 0,
      Number(fields.dashain_bonus_month_bs),
      Number(fields.dashain_bonus_multiplier),
      Number(fields.default_allowance_housing),
      Number(fields.default_allowance_transport),
      Number(fields.default_allowance_medical),
      fields.default_bank_format,
      fields.language === 'ne' ? 'ne' : 'en',
      ['BS', 'AD', 'BOTH'].includes(fields.date_format) ? fields.date_format : 'BOTH',
    ]
  );

  execute(
    `INSERT OR REPLACE INTO companies (id, name, pan_number, ssf_code, fiscal_year, currency_code, language, date_format, updated_at)
     VALUES (1, ?, ?, ?, ?, 'NPR', ?, ?, datetime('now'))`,
    [
      fields.company_name,
      fields.company_pan,
      fields.company_ssf_code,
      fields.fiscal_year,
      fields.language === 'ne' ? 'ne' : 'en',
      ['BS', 'AD', 'BOTH'].includes(fields.date_format) ? fields.date_format : 'BOTH',
    ]
  );
  return getPayrollSettings();
}

export async function listAuditLogs(limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  const rows = queryAll(
    `SELECT a.id, a.user_id, u.email AS actor_email, a.action, a.entity_name, a.entity_id, a.details, a.created_at
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.user_id
     ORDER BY a.id DESC
     LIMIT ?`,
    [safeLimit]
  );

  return rows.map((row) => {
    let parsedDetails = row.details;
    if (typeof row.details === 'string') {
      try {
        parsedDetails = JSON.parse(row.details);
      } catch {
        parsedDetails = row.details;
      }
    }
    return { ...row, details: parsedDetails };
  });
}

export async function getCompanyProfile() {
  return queryOne('SELECT * FROM companies WHERE id = 1 LIMIT 1');
}

export async function getTodayAttendanceCounts() {
  const row = queryOne(
    `SELECT
       SUM(CASE WHEN status IN ('present', 'late', 'half_day') THEN 1 ELSE 0 END) AS present_today,
       SUM(CASE WHEN status = 'on_leave' THEN 1 ELSE 0 END) AS on_leave_today
     FROM attendance
     WHERE attendance_date = date('now')`
  );
  const leaveRow = queryOne(
    `SELECT COUNT(DISTINCT employee_id) AS approved_leave_today
     FROM leave_requests
     WHERE status = 'approved'
       AND start_date <= date('now')
       AND end_date >= date('now')`
  );
  return {
    presentToday: Number(row?.present_today || 0),
    onLeaveToday: Math.max(Number(row?.on_leave_today || 0), Number(leaveRow?.approved_leave_today || 0)),
  };
}

export async function listPendingPasswordResets() {
  return queryAll(
    `SELECT pr.id, pr.identifier, pr.selected_role, pr.status, pr.requested_at,
            u.email AS matched_email, e.employee_code, e.first_name, e.last_name
     FROM password_reset_requests pr
     LEFT JOIN users u ON u.id = pr.user_id
     LEFT JOIN employees e ON e.user_id = u.id
     WHERE pr.status = 'pending'
     ORDER BY pr.id DESC
     LIMIT 25`
  );
}

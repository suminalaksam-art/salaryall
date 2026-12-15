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

export async function listTaxSlabs() {
  return queryAll(
    `SELECT id, slab_name, marital_status, min_annual_income, max_annual_income, tax_rate_percent, is_active
     FROM tax_slabs
     ORDER BY marital_status ASC, min_annual_income ASC`
  );
}

export async function createTaxSlab({
  slabName,
  maritalStatus,
  minAnnualIncome,
  maxAnnualIncome,
  taxRatePercent,
  isActive = 1,
}) {
  const res = execute(
    `INSERT INTO tax_slabs (slab_name, marital_status, min_annual_income, max_annual_income, tax_rate_percent, is_active)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      slabName,
      maritalStatus || 'single',
      Number(minAnnualIncome),
      maxAnnualIncome === null || maxAnnualIncome === '' || maxAnnualIncome === undefined
        ? null
        : Number(maxAnnualIncome),
      Number(taxRatePercent),
      isActive ? 1 : 0,
    ]
  );
  return res.insertId;
}

export async function updateTaxSlab(id, fields) {
  execute(
    `UPDATE tax_slabs
     SET slab_name = ?, marital_status = ?, min_annual_income = ?, max_annual_income = ?, tax_rate_percent = ?, is_active = ?
     WHERE id = ?`,
    [
      fields.slabName,
      fields.maritalStatus || 'single',
      Number(fields.minAnnualIncome),
      fields.maxAnnualIncome === null ||
      fields.maxAnnualIncome === '' ||
      fields.maxAnnualIncome === undefined
        ? null
        : Number(fields.maxAnnualIncome),
      Number(fields.taxRatePercent),
      fields.isActive ? 1 : 0,
      id,
    ]
  );
}

export async function deleteTaxSlab(id) {
  execute('DELETE FROM tax_slabs WHERE id = ?', [id]);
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

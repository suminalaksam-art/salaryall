import { execute, queryAll, queryOne } from '../config/db.js';

export async function listEmployees() {
  return queryAll(
    `SELECT e.id, e.user_id, e.employee_code, e.first_name, e.last_name, e.phone, e.address,
            e.date_of_birth, e.hire_date, e.department_id, e.designation_id, e.employment_status,
            e.marital_status, e.pan_number, e.ssf_number, e.epf_number, e.cit_number,
            e.enroll_ssf, e.enroll_epf, e.cit_monthly_amount,
            e.bank_name, e.bank_branch, e.bank_account_number, e.tax_id_number,
            u.email, u.role, u.is_active,
            d.name AS department_name, g.title AS designation_title,
            ss.basic_salary, ss.housing_allowance, ss.transport_allowance,
            ss.medical_allowance, ss.other_allowances, ss.provident_fund_percent
     FROM employees e
     INNER JOIN users u ON u.id = e.user_id
     INNER JOIN departments d ON d.id = e.department_id
     INNER JOIN designations g ON g.id = e.designation_id
     LEFT JOIN salary_structures ss ON ss.employee_id = e.id AND ss.is_current = 1
     ORDER BY e.id ASC`
  );
}

export async function getEmployeeById(employeeId) {
  return queryOne(
    `SELECT e.id, e.user_id, e.employee_code, e.first_name, e.last_name, e.phone, e.address,
            e.date_of_birth, e.hire_date, e.department_id, e.designation_id, e.employment_status,
            e.marital_status, e.pan_number, e.ssf_number, e.epf_number, e.cit_number,
            e.enroll_ssf, e.enroll_epf, e.cit_monthly_amount,
            e.bank_name, e.bank_branch, e.bank_account_number, e.tax_id_number,
            u.email, u.role, u.is_active,
            d.name AS department_name, g.title AS designation_title,
            ss.basic_salary, ss.housing_allowance, ss.transport_allowance,
            ss.medical_allowance, ss.other_allowances, ss.provident_fund_percent, ss.effective_from
     FROM employees e
     INNER JOIN users u ON u.id = e.user_id
     INNER JOIN departments d ON d.id = e.department_id
     INNER JOIN designations g ON g.id = e.designation_id
     LEFT JOIN salary_structures ss ON ss.employee_id = e.id AND ss.is_current = 1
     WHERE e.id = ?
     LIMIT 1`,
    [employeeId]
  );
}

export async function createEmployeeWithStructure({
  tx,
  email,
  passwordHash,
  role,
  employeeCode,
  firstName,
  lastName,
  phone,
  address,
  hireDate,
  departmentId,
  designationId,
  maritalStatus,
  panNumber,
  ssfNumber,
  epfNumber,
  citNumber,
  enrollSsf,
  enrollEpf,
  citMonthlyAmount,
  bankName,
  bankBranch,
  bankAccountNumber,
  taxIdNumber,
  salary,
}) {
  const year = new Date().getFullYear();

  const userRes = tx.execute(
    'INSERT INTO users (email, password_hash, role, is_active) VALUES (?, ?, ?, 1)',
    [email.trim().toLowerCase(), passwordHash, role || 'employee']
  );
  const userId = userRes.insertId;

  const normalizedPan = panNumber || taxIdNumber || null;

  const empRes = tx.execute(
    `INSERT INTO employees (
      user_id, employee_code, first_name, last_name, phone, address, hire_date,
      department_id, designation_id, employment_status,
      marital_status, pan_number, ssf_number, epf_number, cit_number,
      enroll_ssf, enroll_epf, cit_monthly_amount,
      bank_name, bank_branch, bank_account_number, tax_id_number
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      employeeCode.trim(),
      firstName.trim(),
      lastName.trim(),
      phone || null,
      address || null,
      hireDate,
      departmentId,
      designationId,
      maritalStatus || 'single',
      normalizedPan,
      ssfNumber || null,
      epfNumber || null,
      citNumber || null,
      enrollSsf ? 1 : 0,
      enrollEpf ? 1 : 0,
      Number(citMonthlyAmount || 0),
      bankName || null,
      bankBranch || null,
      bankAccountNumber || null,
      normalizedPan,
    ]
  );
  const employeeId = empRes.insertId;

  tx.execute(
    `INSERT INTO salary_structures (
      employee_id, basic_salary, housing_allowance, transport_allowance,
      medical_allowance, other_allowances, provident_fund_percent, effective_from, is_current
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      employeeId,
      salary.basicSalary,
      salary.housingAllowance,
      salary.transportAllowance,
      salary.medicalAllowance,
      salary.otherAllowances,
      salary.providentFundPercent,
      hireDate,
    ]
  );

  const leaveTypes = tx.queryAll('SELECT id, default_days_per_year FROM leave_types');
  for (const lt of leaveTypes) {
    tx.execute(
      `INSERT INTO leave_balances (employee_id, leave_type_id, leave_year, allocated_days, used_days)
       VALUES (?, ?, ?, ?, 0)`,
      [employeeId, lt.id, year, lt.default_days_per_year]
    );
  }

  return { employeeId, userId };
}

export async function updateEmployeeProfile(employeeId, fields) {
  const normalizedPan = fields.panNumber ?? fields.taxIdNumber ?? null;
  execute(
    `UPDATE employees
     SET first_name = ?, last_name = ?, phone = ?, address = ?,
         department_id = ?, designation_id = ?,
         marital_status = ?, pan_number = ?, ssf_number = ?, epf_number = ?, cit_number = ?,
         enroll_ssf = ?, enroll_epf = ?, cit_monthly_amount = ?,
         bank_name = ?, bank_branch = ?, bank_account_number = ?, tax_id_number = ?,
         updated_at = datetime('now')
     WHERE id = ?`,
    [
      fields.firstName,
      fields.lastName,
      fields.phone || null,
      fields.address || null,
      fields.departmentId,
      fields.designationId,
      fields.maritalStatus || 'single',
      normalizedPan,
      fields.ssfNumber || null,
      fields.epfNumber || null,
      fields.citNumber || null,
      fields.enrollSsf ? 1 : 0,
      fields.enrollEpf ? 1 : 0,
      Number(fields.citMonthlyAmount || 0),
      fields.bankName || null,
      fields.bankBranch || null,
      fields.bankAccountNumber || null,
      normalizedPan,
      employeeId,
    ]
  );
}

export async function setEmployeeActiveStatus({ tx, employeeId, isActive }) {
  const status = isActive ? 'active' : 'terminated';
  tx.execute("UPDATE employees SET employment_status = ?, updated_at = datetime('now') WHERE id = ?", [
    status,
    employeeId,
  ]);
  tx.execute(
    "UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = (SELECT user_id FROM employees WHERE id = ?)",
    [isActive ? 1 : 0, employeeId]
  );
}

export async function listSalaryStructures(employeeId = null) {
  const baseQuery = `SELECT ss.*, e.employee_code, e.first_name, e.last_name,
                            uu.email AS updated_by_email,
                            TRIM(COALESCE(ue.first_name, '') || ' ' || COALESCE(ue.last_name, '')) AS updated_by_name
     FROM salary_structures ss
     INNER JOIN employees e ON e.id = ss.employee_id
     LEFT JOIN users uu ON uu.id = ss.updated_by
     LEFT JOIN employees ue ON ue.user_id = ss.updated_by`;
  if (employeeId) {
    return queryAll(
      `${baseQuery} WHERE ss.employee_id = ? ORDER BY ss.is_current DESC, ss.effective_from DESC, ss.id DESC`,
      [employeeId]
    );
  }
  return queryAll(`${baseQuery} ORDER BY ss.is_current DESC, ss.effective_from DESC, ss.id DESC`);
}

export async function updateSalaryStructure({ tx, employeeId, salary, updatedByUserId = null, changeRemarks = null }) {
  const prev = tx.queryOne(
    `SELECT basic_salary, housing_allowance, transport_allowance, medical_allowance, other_allowances
     FROM salary_structures
     WHERE employee_id = ? AND is_current = 1
     ORDER BY id DESC
     LIMIT 1`,
    [employeeId]
  );
  const prevBasic = prev ? Number(prev.basic_salary || 0) : null;
  const prevAllowances = prev
    ? Number(prev.housing_allowance || 0) +
      Number(prev.transport_allowance || 0) +
      Number(prev.medical_allowance || 0) +
      Number(prev.other_allowances || 0)
    : null;

  tx.execute('UPDATE salary_structures SET is_current = 0 WHERE employee_id = ?', [employeeId]);
  const res = tx.execute(
    `INSERT INTO salary_structures (
      employee_id, basic_salary, housing_allowance, transport_allowance,
      medical_allowance, other_allowances, provident_fund_percent, effective_from, is_current,
      updated_by, previous_basic_salary, previous_allowances_total, change_remarks
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
    [
      employeeId,
      salary.basicSalary,
      salary.housingAllowance,
      salary.transportAllowance,
      salary.medicalAllowance,
      salary.otherAllowances,
      salary.providentFundPercent,
      salary.effectiveFrom,
      updatedByUserId,
      prevBasic,
      prevAllowances,
      changeRemarks || null,
    ]
  );
  return {
    id: res.insertId,
    previousBasic: prevBasic,
    previousAllowances: prevAllowances,
  };
}

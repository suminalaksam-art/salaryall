import { getMemoryStore, getPool, isUsingMemoryStore } from '../config/db.js';

export async function listEmployees() {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      `SELECT e.id, e.user_id, e.employee_code, e.first_name, e.last_name, e.phone, e.address,
              e.date_of_birth, e.hire_date, e.department_id, e.designation_id, e.employment_status,
              e.bank_name, e.bank_account_number, e.tax_id_number,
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
    return rows;
  }

  const mem = getMemoryStore();
  return mem.store.employees.map((e) => {
    const u = mem.store.users.find((usr) => usr.id === e.user_id);
    const d = mem.store.departments.find((dep) => dep.id === e.department_id);
    const g = mem.store.designations.find((des) => des.id === e.designation_id);
    const ss = mem.store.salary_structures.find((s) => s.employee_id === e.id && s.is_current === 1);
    return {
      ...e,
      email: u?.email || '',
      role: u?.role || 'employee',
      is_active: u?.is_active ?? 1,
      department_name: d?.name || 'Unassigned',
      designation_title: g?.title || 'Staff',
      basic_salary: ss?.basic_salary ?? 0,
      housing_allowance: ss?.housing_allowance ?? 0,
      transport_allowance: ss?.transport_allowance ?? 0,
      medical_allowance: ss?.medical_allowance ?? 0,
      other_allowances: ss?.other_allowances ?? 0,
      provident_fund_percent: ss?.provident_fund_percent ?? 5,
    };
  });
}

export async function getEmployeeById(employeeId) {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      `SELECT e.id, e.user_id, e.employee_code, e.first_name, e.last_name, e.phone, e.address,
              e.date_of_birth, e.hire_date, e.department_id, e.designation_id, e.employment_status,
              e.bank_name, e.bank_account_number, e.tax_id_number,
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
    return rows[0] || null;
  }

  const all = await listEmployees();
  return all.find((e) => e.id === Number(employeeId)) || null;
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
  bankName,
  bankAccountNumber,
  taxIdNumber,
  salary,
}) {
  const year = new Date().getFullYear();

  if (tx.mode === 'mysql') {
    const conn = tx.connection;
    const [userRes] = await conn.execute(
      'INSERT INTO users (email, password_hash, role, is_active) VALUES (?, ?, ?, 1)',
      [email.toLowerCase(), passwordHash, role || 'employee']
    );
    const userId = userRes.insertId;

    const [empRes] = await conn.execute(
      `INSERT INTO employees (
        user_id, employee_code, first_name, last_name, phone, address, hire_date,
        department_id, designation_id, employment_status, bank_name, bank_account_number, tax_id_number
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
      [
        userId,
        employeeCode,
        firstName,
        lastName,
        phone || null,
        address || null,
        hireDate,
        departmentId,
        designationId,
        bankName || null,
        bankAccountNumber || null,
        taxIdNumber || null,
      ]
    );
    const employeeId = empRes.insertId;

    await conn.execute(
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

    const [leaveTypes] = await conn.execute('SELECT id, default_days_per_year FROM leave_types');
    for (const lt of leaveTypes) {
      await conn.execute(
        `INSERT INTO leave_balances (employee_id, leave_type_id, leave_year, allocated_days, used_days)
         VALUES (?, ?, ?, ?, 0)`,
        [employeeId, lt.id, year, lt.default_days_per_year]
      );
    }

    return { employeeId, userId };
  }

  const mem = tx.memory;
  if (mem.store.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    const err = new Error('Email is already registered');
    err.status = 409;
    throw err;
  }
  if (mem.store.employees.some((e) => e.employee_code === employeeCode)) {
    const err = new Error('Employee code already exists');
    err.status = 409;
    throw err;
  }
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const userId = mem.nextId('users');
  mem.store.users.push({
    id: userId,
    email: email.toLowerCase(),
    password_hash: passwordHash,
    role: role || 'employee',
    is_active: 1,
    last_login: null,
    created_at: now,
    updated_at: now,
  });

  const employeeId = mem.nextId('employees');
  mem.store.employees.push({
    id: employeeId,
    user_id: userId,
    employee_code: employeeCode,
    first_name: firstName,
    last_name: lastName,
    phone: phone || '',
    address: address || '',
    date_of_birth: null,
    hire_date: hireDate,
    department_id: Number(departmentId),
    designation_id: Number(designationId),
    employment_status: 'active',
    bank_name: bankName || '',
    bank_account_number: bankAccountNumber || '',
    tax_id_number: taxIdNumber || '',
    created_at: now,
    updated_at: now,
  });

  mem.store.salary_structures.push({
    id: mem.nextId('salary_structures'),
    employee_id: employeeId,
    basic_salary: Number(salary.basicSalary),
    housing_allowance: Number(salary.housingAllowance),
    transport_allowance: Number(salary.transportAllowance),
    medical_allowance: Number(salary.medicalAllowance),
    other_allowances: Number(salary.otherAllowances),
    provident_fund_percent: Number(salary.providentFundPercent),
    effective_from: hireDate,
    is_current: 1,
    created_at: now,
  });

  for (const lt of mem.store.leave_types) {
    mem.store.leave_balances.push({
      id: mem.nextId('leave_balances'),
      employee_id: employeeId,
      leave_type_id: lt.id,
      leave_year: year,
      allocated_days: lt.default_days_per_year,
      used_days: 0,
    });
  }

  return { employeeId, userId };
}

export async function updateEmployeeProfile(employeeId, fields) {
  if (!isUsingMemoryStore()) {
    await getPool().execute(
      `UPDATE employees
       SET first_name = ?, last_name = ?, phone = ?, address = ?,
           department_id = ?, designation_id = ?, bank_name = ?,
           bank_account_number = ?, tax_id_number = ?
       WHERE id = ?`,
      [
        fields.firstName,
        fields.lastName,
        fields.phone || null,
        fields.address || null,
        fields.departmentId,
        fields.designationId,
        fields.bankName || null,
        fields.bankAccountNumber || null,
        fields.taxIdNumber || null,
        employeeId,
      ]
    );
    return;
  }

  const mem = getMemoryStore();
  const emp = mem.store.employees.find((e) => e.id === Number(employeeId));
  if (emp) {
    emp.first_name = fields.firstName;
    emp.last_name = fields.lastName;
    emp.phone = fields.phone || '';
    emp.address = fields.address || '';
    emp.department_id = Number(fields.departmentId);
    emp.designation_id = Number(fields.designationId);
    emp.bank_name = fields.bankName || '';
    emp.bank_account_number = fields.bankAccountNumber || '';
    emp.tax_id_number = fields.taxIdNumber || '';
    emp.updated_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
  }
}

export async function setEmployeeActiveStatus({ tx, employeeId, isActive }) {
  const status = isActive ? 'active' : 'terminated';
  if (tx.mode === 'mysql') {
    const conn = tx.connection;
    await conn.execute('UPDATE employees SET employment_status = ? WHERE id = ?', [
      status,
      employeeId,
    ]);
    await conn.execute(
      'UPDATE users u INNER JOIN employees e ON e.user_id = u.id SET u.is_active = ? WHERE e.id = ?',
      [isActive ? 1 : 0, employeeId]
    );
    return;
  }
  const mem = tx.memory;
  const emp = mem.store.employees.find((e) => e.id === Number(employeeId));
  if (emp) {
    emp.employment_status = status;
    const usr = mem.store.users.find((u) => u.id === emp.user_id);
    if (usr) usr.is_active = isActive ? 1 : 0;
  }
}

export async function listSalaryStructures(employeeId = null) {
  if (!isUsingMemoryStore()) {
    const baseQuery = `SELECT ss.*, e.employee_code, e.first_name, e.last_name
       FROM salary_structures ss
       INNER JOIN employees e ON e.id = ss.employee_id`;
    if (employeeId) {
      const [rows] = await getPool().execute(
        `${baseQuery} WHERE ss.employee_id = ? ORDER BY ss.is_current DESC, ss.id DESC`,
        [employeeId]
      );
      return rows;
    }
    const [rows] = await getPool().execute(
      `${baseQuery} ORDER BY ss.is_current DESC, ss.id DESC`
    );
    return rows;
  }

  const mem = getMemoryStore();
  return mem.store.salary_structures
    .filter((ss) => !employeeId || ss.employee_id === Number(employeeId))
    .map((ss) => {
      const emp = mem.store.employees.find((e) => e.id === ss.employee_id);
      return {
        ...ss,
        employee_code: emp?.employee_code || '',
        first_name: emp?.first_name || '',
        last_name: emp?.last_name || '',
      };
    })
    .sort((a, b) => b.is_current - a.is_current || b.id - a.id);
}

export async function updateSalaryStructure({ tx, employeeId, salary }) {
  if (tx.mode === 'mysql') {
    const conn = tx.connection;
    await conn.execute('UPDATE salary_structures SET is_current = 0 WHERE employee_id = ?', [
      employeeId,
    ]);
    const [res] = await conn.execute(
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
        salary.effectiveFrom,
      ]
    );
    return res.insertId;
  }

  const mem = tx.memory;
  for (const s of mem.store.salary_structures) {
    if (s.employee_id === Number(employeeId)) {
      s.is_current = 0;
    }
  }
  const id = mem.nextId('salary_structures');
  mem.store.salary_structures.push({
    id,
    employee_id: Number(employeeId),
    basic_salary: Number(salary.basicSalary),
    housing_allowance: Number(salary.housingAllowance),
    transport_allowance: Number(salary.transportAllowance),
    medical_allowance: Number(salary.medicalAllowance),
    other_allowances: Number(salary.otherAllowances),
    provident_fund_percent: Number(salary.providentFundPercent),
    effective_from: salary.effectiveFrom,
    is_current: 1,
    created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
  });
  return id;
}

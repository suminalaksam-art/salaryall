import { getMemoryStore, getPool, isUsingMemoryStore } from '../config/db.js';

export async function hasAnyAdminUser() {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'admin'"
    );
    return Number(rows[0]?.count || 0) > 0;
  }
  const mem = getMemoryStore();
  return mem.store.users.some((u) => u.role === 'admin');
}

export async function findUserByEmail(email) {
  const normalized = String(email).trim().toLowerCase();
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      `SELECT u.id, u.email, u.password_hash, u.role, u.is_active, u.last_login,
              e.id AS employee_id, e.first_name, e.last_name, e.employee_code
       FROM users u
       LEFT JOIN employees e ON e.user_id = u.id
       WHERE LOWER(u.email) = ?
       LIMIT 1`,
      [normalized]
    );
    return rows[0] || null;
  }
  const mem = getMemoryStore();
  const user = mem.store.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) return null;
  const emp = mem.store.employees.find((e) => e.user_id === user.id);
  return {
    ...user,
    employee_id: emp?.id ?? null,
    first_name: emp?.first_name ?? null,
    last_name: emp?.last_name ?? null,
    employee_code: emp?.employee_code ?? null,
  };
}

export async function findUserById(userId) {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      `SELECT u.id, u.email, u.password_hash, u.role, u.is_active, u.last_login,
              e.id AS employee_id, e.first_name, e.last_name, e.employee_code
       FROM users u
       LEFT JOIN employees e ON e.user_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
      [userId]
    );
    return rows[0] || null;
  }
  const mem = getMemoryStore();
  const user = mem.store.users.find((u) => u.id === Number(userId));
  if (!user) return null;
  const emp = mem.store.employees.find((e) => e.user_id === user.id);
  return {
    ...user,
    employee_id: emp?.id ?? null,
    first_name: emp?.first_name ?? null,
    last_name: emp?.last_name ?? null,
    employee_code: emp?.employee_code ?? null,
  };
}

export async function updateUserLastLogin(userId) {
  if (!isUsingMemoryStore()) {
    await getPool().execute('UPDATE users SET last_login = NOW() WHERE id = ?', [userId]);
    return;
  }
  const mem = getMemoryStore();
  const user = mem.store.users.find((u) => u.id === Number(userId));
  if (user) {
    user.last_login = new Date().toISOString().slice(0, 19).replace('T', ' ');
  }
}

export async function updateUserPasswordHash(userId, passwordHash) {
  if (!isUsingMemoryStore()) {
    await getPool().execute('UPDATE users SET password_hash = ? WHERE id = ?', [
      passwordHash,
      userId,
    ]);
    return;
  }
  const mem = getMemoryStore();
  const user = mem.store.users.find((u) => u.id === Number(userId));
  if (user) {
    user.password_hash = passwordHash;
    user.updated_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
  }
}

export async function createBootstrapAdmin({ tx, email, passwordHash, firstName, lastName }) {
  const normalized = String(email).trim().toLowerCase();
  if (tx.mode === 'mysql') {
    const conn = tx.connection;
    const [existing] = await conn.execute(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'admin'"
    );
    if (Number(existing[0]?.count || 0) > 0) {
      return null;
    }
    const [userRes] = await conn.execute(
      "INSERT INTO users (email, password_hash, role, is_active) VALUES (?, ?, 'admin', 1)",
      [normalized, passwordHash]
    );
    const userId = userRes.insertId;
    const [deptRows] = await conn.execute('SELECT id FROM departments ORDER BY id ASC LIMIT 1');
    const [desigRows] = await conn.execute('SELECT id FROM designations ORDER BY id ASC LIMIT 1');
    const deptId = deptRows[0]?.id || 1;
    const desigId = desigRows[0]?.id || 1;

    const [empRes] = await conn.execute(
      `INSERT INTO employees (
        user_id, employee_code, first_name, last_name, hire_date,
        department_id, designation_id, employment_status
      ) VALUES (?, 'EMP-001', ?, ?, CURDATE(), ?, ?, 'active')`,
      [userId, firstName, lastName, deptId, desigId]
    );

    return { userId, employeeId: empRes.insertId, email: normalized, role: 'admin' };
  }

  const mem = tx.memory;
  if (mem.store.users.some((u) => u.role === 'admin')) {
    return null;
  }
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const userId = mem.nextId('users');
  mem.store.users.unshift({
    id: userId,
    email: normalized,
    password_hash: passwordHash,
    role: 'admin',
    is_active: 1,
    last_login: now,
    created_at: now,
    updated_at: now,
  });
  const empId = mem.nextId('employees');
  mem.store.employees.unshift({
    id: empId,
    user_id: userId,
    employee_code: 'EMP-001',
    first_name: firstName,
    last_name: lastName,
    phone: '',
    address: '',
    date_of_birth: null,
    hire_date: now.slice(0, 10),
    department_id: mem.store.departments[0]?.id || 1,
    designation_id: mem.store.designations[0]?.id || 1,
    employment_status: 'active',
    bank_name: '',
    bank_account_number: '',
    tax_id_number: '',
    created_at: now,
    updated_at: now,
  });
  return { userId, employeeId: empId, email: normalized, role: 'admin' };
}

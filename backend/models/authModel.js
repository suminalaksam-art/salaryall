import { execute, queryOne } from '../config/db.js';

export async function hasAnyAdminUser() {
  const row = queryOne("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'");
  return Number(row?.count || 0) > 0;
}

export async function findUserByEmail(email) {
  const normalized = String(email).trim().toLowerCase();
  return queryOne(
    `SELECT u.id, u.email, u.password_hash, u.role, u.is_active, u.last_login,
            e.id AS employee_id, e.first_name, e.last_name, e.employee_code
     FROM users u
     LEFT JOIN employees e ON e.user_id = u.id
     WHERE LOWER(u.email) = ?
     LIMIT 1`,
    [normalized]
  );
}

export async function findUserById(userId) {
  return queryOne(
    `SELECT u.id, u.email, u.password_hash, u.role, u.is_active, u.last_login,
            e.id AS employee_id, e.first_name, e.last_name, e.employee_code
     FROM users u
     LEFT JOIN employees e ON e.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );
}

export async function updateUserLastLogin(userId) {
  execute("UPDATE users SET last_login = datetime('now'), updated_at = datetime('now') WHERE id = ?", [
    userId,
  ]);
}

export async function updateUserPasswordHash(userId, passwordHash) {
  execute("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?", [
    passwordHash,
    userId,
  ]);
}

export async function createBootstrapAdmin({ tx, email, passwordHash, firstName, lastName }) {
  const normalized = String(email).trim().toLowerCase();
  const existing = tx.queryOne("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'");
  if (Number(existing?.count || 0) > 0) {
    return null;
  }

  const userRes = tx.execute(
    "INSERT INTO users (email, password_hash, role, is_active, last_login) VALUES (?, ?, 'admin', 1, datetime('now'))",
    [normalized, passwordHash]
  );
  const userId = userRes.insertId;

  const deptRow = tx.queryOne('SELECT id FROM departments ORDER BY id ASC LIMIT 1');
  const desigRow = tx.queryOne('SELECT id FROM designations ORDER BY id ASC LIMIT 1');
  const deptId = deptRow?.id || 1;
  const desigId = desigRow?.id || 1;

  const empRes = tx.execute(
    `INSERT INTO employees (
      user_id, employee_code, first_name, last_name, hire_date,
      department_id, designation_id, employment_status
    ) VALUES (?, 'EMP-001', ?, ?, date('now'), ?, ?, 'active')`,
    [userId, firstName, lastName, deptId, desigId]
  );

  return { userId, employeeId: empRes.insertId, email: normalized, role: 'admin' };
}

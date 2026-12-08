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
    'SELECT id, slab_name, min_annual_income, max_annual_income, tax_rate_percent, is_active FROM tax_slabs ORDER BY min_annual_income ASC'
  );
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

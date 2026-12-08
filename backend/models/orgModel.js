import { getMemoryStore, getPool, isUsingMemoryStore } from '../config/db.js';

export async function listDepartments() {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      `SELECT d.id, d.name, d.description, d.created_at,
              COUNT(e.id) AS employee_count
       FROM departments d
       LEFT JOIN employees e ON e.department_id = d.id AND e.employment_status = 'active'
       GROUP BY d.id
       ORDER BY d.name ASC`
    );
    return rows;
  }
  const mem = getMemoryStore();
  return mem.store.departments
    .map((d) => ({
      ...d,
      employee_count: mem.store.employees.filter(
        (e) => e.department_id === d.id && e.employment_status === 'active'
      ).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createDepartment({ name, description }) {
  if (!isUsingMemoryStore()) {
    const [res] = await getPool().execute(
      'INSERT INTO departments (name, description) VALUES (?, ?)',
      [name, description || null]
    );
    return { id: res.insertId, name, description: description || null };
  }
  const mem = getMemoryStore();
  if (mem.store.departments.some((d) => d.name.toLowerCase() === name.toLowerCase())) {
    const err = new Error('Department already exists');
    err.status = 409;
    throw err;
  }
  const item = {
    id: mem.nextId('departments'),
    name,
    description: description || null,
    created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
  };
  mem.store.departments.push(item);
  return item;
}

export async function deleteDepartment(id) {
  if (!isUsingMemoryStore()) {
    await getPool().execute('DELETE FROM departments WHERE id = ?', [id]);
    return;
  }
  const mem = getMemoryStore();
  const inUse = mem.store.employees.some((e) => e.department_id === Number(id));
  if (inUse) {
    const err = new Error('Cannot delete a department assigned to existing employees');
    err.status = 409;
    throw err;
  }
  mem.store.departments = mem.store.departments.filter((d) => d.id !== Number(id));
}

export async function listDesignations() {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      'SELECT id, title, level_order, created_at FROM designations ORDER BY level_order ASC, title ASC'
    );
    return rows;
  }
  const mem = getMemoryStore();
  return [...mem.store.designations].sort(
    (a, b) => a.level_order - b.level_order || a.title.localeCompare(b.title)
  );
}

export async function createDesignation({ title, levelOrder }) {
  if (!isUsingMemoryStore()) {
    const [res] = await getPool().execute(
      'INSERT INTO designations (title, level_order) VALUES (?, ?)',
      [title, levelOrder]
    );
    return { id: res.insertId, title, level_order: levelOrder };
  }
  const mem = getMemoryStore();
  const item = {
    id: mem.nextId('designations'),
    title,
    level_order: levelOrder,
    created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
  };
  mem.store.designations.push(item);
  return item;
}

export async function listTaxSlabs() {
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      'SELECT id, slab_name, min_annual_income, max_annual_income, tax_rate_percent, is_active FROM tax_slabs ORDER BY min_annual_income ASC'
    );
    return rows;
  }
  const mem = getMemoryStore();
  return [...mem.store.tax_slabs].sort((a, b) => a.min_annual_income - b.min_annual_income);
}

export async function listAuditLogs(limit = 100) {
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
  if (!isUsingMemoryStore()) {
    const [rows] = await getPool().execute(
      `SELECT a.id, a.user_id, u.email AS actor_email, a.action, a.entity_name, a.entity_id, a.details, a.created_at
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       ORDER BY a.id DESC
       LIMIT ?`,
      [safeLimit]
    );
    return rows;
  }
  const mem = getMemoryStore();
  return mem.store.audit_logs.slice(0, safeLimit).map((a) => {
    const actor = mem.store.users.find((u) => u.id === a.user_id);
    return {
      ...a,
      actor_email: actor?.email ?? 'system',
    };
  });
}

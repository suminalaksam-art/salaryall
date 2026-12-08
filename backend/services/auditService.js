import { getMemoryStore, getPool, isUsingMemoryStore } from '../config/db.js';

export async function logAudit({ userId = null, action, entityName, entityId = null, details = null, tx = null }) {
  const payload = details ? JSON.stringify(details) : null;

  if (!isUsingMemoryStore()) {
    const executor = tx?.connection ?? getPool();
    await executor.execute(
      'INSERT INTO audit_logs (user_id, action, entity_name, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [userId, action, entityName, entityId, payload]
    );
    return;
  }

  const mem = tx?.memory ?? getMemoryStore();
  mem.store.audit_logs.unshift({
    id: mem.nextId('audit_logs'),
    user_id: userId,
    action,
    entity_name: entityName,
    entity_id: entityId,
    details,
    created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
  });
}

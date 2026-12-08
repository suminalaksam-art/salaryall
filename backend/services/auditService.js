import { execute } from '../config/db.js';

export async function logAudit({
  userId = null,
  action,
  entityName,
  entityId = null,
  details = null,
  tx = null,
}) {
  const payload = details ? JSON.stringify(details) : null;
  const run = tx?.execute ?? execute;
  run(
    'INSERT INTO audit_logs (user_id, action, entity_name, entity_id, details) VALUES (?, ?, ?, ?, ?)',
    [userId, action, entityName, entityId, payload]
  );
}

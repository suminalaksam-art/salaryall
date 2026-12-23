import { execute, queryAll, queryOne } from '../config/db.js';

/**
 * Persists a notification targeted at a specific user_id or role ('admin' | 'employee' | 'all').
 * Always uses parameterized SQL and supports running inside an active DB transaction.
 */
export function createNotification({
  userId = null,
  targetRole = null,
  title,
  message,
  category = 'general',
  entityType = null,
  entityId = null,
  createdBy = null,
  tx = null,
}) {
  const execFn = tx ? tx.execute : execute;
  const res = execFn(
    `INSERT INTO notifications (
      user_id, target_role, title, message, category, entity_type, entity_id, is_read, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      userId,
      targetRole,
      String(title || '').slice(0, 140),
      String(message || '').slice(0, 500),
      category,
      entityType,
      entityId,
      createdBy,
    ]
  );
  return res.insertId;
}

export function listNotificationsForUser({ userId, role, limit = 30 }) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
  if (role === 'admin') {
    return queryAll(
      `SELECT id, user_id, target_role, title, message, category, entity_type, entity_id, is_read, created_at
       FROM notifications
       WHERE user_id = ? OR target_role IN ('admin', 'all')
       ORDER BY is_read ASC, id DESC
       LIMIT ?`,
      [userId, safeLimit]
    );
  }
  return queryAll(
    `SELECT id, user_id, target_role, title, message, category, entity_type, entity_id, is_read, created_at
     FROM notifications
     WHERE user_id = ? OR (user_id IS NULL AND target_role IN ('employee', 'all'))
     ORDER BY is_read ASC, id DESC
     LIMIT ?`,
    [userId, safeLimit]
  );
}

export function markNotificationReadForUser({ notificationId, userId, role }) {
  const row = queryOne('SELECT id, user_id, target_role FROM notifications WHERE id = ? LIMIT 1', [
    notificationId,
  ]);
  if (!row) return { found: false, allowed: false };

  const isOwner =
    Number(row.user_id) === Number(userId) ||
    (row.user_id === null &&
      (row.target_role === 'all' ||
        (role === 'admin' && row.target_role === 'admin') ||
        (role === 'employee' && row.target_role === 'employee')));

  if (!isOwner) return { found: true, allowed: false };

  execute('UPDATE notifications SET is_read = 1 WHERE id = ?', [notificationId]);
  return { found: true, allowed: true };
}

export function markAllNotificationsReadForUser({ userId, role }) {
  if (role === 'admin') {
    execute(
      "UPDATE notifications SET is_read = 1 WHERE is_read = 0 AND (user_id = ? OR target_role IN ('admin', 'all'))",
      [userId]
    );
    return;
  }
  execute(
    "UPDATE notifications SET is_read = 1 WHERE is_read = 0 AND (user_id = ? OR (user_id IS NULL AND target_role IN ('employee', 'all')))",
    [userId]
  );
}

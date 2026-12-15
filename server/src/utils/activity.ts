import { db } from '../db.js';

export function logActivity(
  userId: number | null,
  userName: string,
  action: string,
  entityType: string,
  details: string
): void {
  try {
    db.prepare(
      `INSERT INTO activity_logs (user_id, user_name, action, entity_type, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(userId, userName, action, entityType, details, new Date().toISOString());
  } catch (err) {
    console.error('[activity] Error registrando actividad:', err);
  }
}

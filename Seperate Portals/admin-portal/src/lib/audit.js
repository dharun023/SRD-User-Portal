import { query } from './db.js';

/**
 * Appends an immutable audit event to audit_logs.
 * Optionally participates in an open DB transaction via `client`.
 */
export async function recordAuditEvent({
  staffUserId = null,
  submissionId = null,
  action,
  details = {},
  client = null,
}) {
  const sql = `
    INSERT INTO audit_logs (staff_user_id, submission_id, action, details)
    VALUES ($1, $2, $3, $4::jsonb)
    RETURNING id, created_at;
  `;
  const params = [
    staffUserId,
    submissionId,
    action,
    JSON.stringify(details || {}),
  ];

  if (client) {
    return client.query(sql, params);
  }
  return query(sql, params);
}

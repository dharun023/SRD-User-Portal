import { normalizeMobileNumber } from './reference.js';
import { SUBMISSION_STATUSES } from './validation.js';

/**
 * Builds parameterized SQL WHERE clauses for searching & filtering submissions.
 * Shared across list, dashboard, and export endpoints.
 */
export function buildSubmissionFilterSql({ q = '', status = '', dateFrom = '', dateTo = '' }) {
  const conditions = ['s.archived_at IS NULL'];
  const params = [];

  if (status && SUBMISSION_STATUSES.includes(status)) {
    params.push(status);
    conditions.push(`s.status = $${params.length}`);
  }

  if (dateFrom) {
    params.push(dateFrom);
    conditions.push(`s.created_at >= ($${params.length}::date)::timestamptz`);
  }

  if (dateTo) {
    params.push(dateTo);
    conditions.push(`s.created_at < (($${params.length}::date + INTERVAL '1 day'))::timestamptz`);
  }

  const trimmedQ = String(q || '').trim();
  if (trimmedQ) {
    const likePattern = `%${trimmedQ}%`;
    const normalizedDigits = normalizeMobileNumber(trimmedQ);

    params.push(likePattern);
    const patternIdx = params.length;

    if (normalizedDigits.length >= 3) {
      params.push(`%${normalizedDigits}%`);
      const mobileIdx = params.length;
      conditions.push(`(
        s.reference_number ILIKE $${patternIdx}
        OR s.full_name ILIKE $${patternIdx}
        OR s.service_name ILIKE $${patternIdx}
        OR s.slip_number ILIKE $${patternIdx}
        OR s.mobile_number ILIKE $${patternIdx}
        OR s.normalized_mobile LIKE $${mobileIdx}
      )`);
    } else {
      conditions.push(`(
        s.reference_number ILIKE $${patternIdx}
        OR s.full_name ILIKE $${patternIdx}
        OR s.service_name ILIKE $${patternIdx}
        OR s.slip_number ILIKE $${patternIdx}
        OR s.mobile_number ILIKE $${patternIdx}
      )`);
    }
  }

  return {
    whereClause: conditions.join(' AND '),
    params,
  };
}

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { query } from './db.js';
import {
  SESSION_COOKIE_NAME,
  getSessionTtlSeconds,
  hashPassword,
  verifyPassword,
  createSessionToken,
  verifySessionToken,
} from './auth-core.js';

export {
  SESSION_COOKIE_NAME,
  getSessionTtlSeconds,
  hashPassword,
  verifyPassword,
  createSessionToken,
  verifySessionToken,
};

export function attachSessionCookie(response, token) {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: getSessionTtlSeconds(),
  });
  return response;
}

export function clearSessionCookie(response) {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}

/**
 * Reads and validates the active staff session against PostgreSQL so deactivated
 * accounts or role changes take effect immediately.
 */
export async function getSessionStaff(request = null) {
  let token = null;
  if (request && typeof request.cookies?.get === 'function') {
    token = request.cookies.get(SESSION_COOKIE_NAME)?.value || null;
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value || null;
  }

  const decoded = await verifySessionToken(token);
  if (!decoded) return null;

  const result = await query(
    `
    SELECT id, username, full_name, role, is_active, last_login_at
    FROM staff_users
    WHERE id = $1
    LIMIT 1;
    `,
    [decoded.id]
  );

  const staff = result.rows[0];
  if (!staff || !staff.is_active) {
    return null;
  }

  return {
    id: staff.id,
    username: staff.username,
    fullName: staff.full_name || staff.username,
    role: staff.role,
    isActive: staff.is_active,
    lastLoginAt: staff.last_login_at,
  };
}

/**
 * Route-handler authorization guard.
 */
export async function requireStaff(request, { roles = null } = {}) {
  const staff = await getSessionStaff(request);
  if (!staff) {
    return {
      staff: null,
      errorResponse: NextResponse.json(
        { error: 'Authentication required. Please sign in.' },
        { status: 401 }
      ),
    };
  }

  if (Array.isArray(roles) && roles.length > 0 && !roles.includes(staff.role)) {
    return {
      staff: null,
      errorResponse: NextResponse.json(
        { error: 'Forbidden. You do not have permission for this action.' },
        { status: 403 }
      ),
    };
  }

  return { staff, errorResponse: null };
}

import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import {
  attachSessionCookie,
  createSessionToken,
  verifyPassword,
} from '@/lib/auth.js';
import { checkRateLimit, getClientIp, hashClientIp } from '@/lib/rate-limit.js';
import { staffLoginSchema } from '@/lib/validation.js';
import { recordAuditEvent } from '@/lib/audit.js';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const maxAttempts = Number(process.env.RATE_LIMIT_LOGIN_MAX || 10);
    const limit = checkRateLimit('staff-login', ip, maxAttempts, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please wait a minute and try again.' },
        {
          status: 429,
          headers: { 'Retry-After': String(limit.retryAfterSec) },
        }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = staffLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid credentials.' },
        { status: 400 }
      );
    }

    const { username, password } = parsed.data;
    const result = await query(
      `
      SELECT id, username, full_name, password_hash, role, is_active
      FROM staff_users
      WHERE LOWER(username) = LOWER($1)
      LIMIT 1;
      `,
      [username]
    );

    const user = result.rows[0];
    if (!user) {
      return NextResponse.json(
        { error: 'Invalid username or password.' },
        { status: 401 }
      );
    }

    const passwordValid = await verifyPassword(password, user.password_hash);
    if (!passwordValid) {
      await recordAuditEvent({
        staffUserId: user.id,
        action: 'STAFF_LOGIN_FAILED',
        details: { username: user.username, ipHash: hashClientIp(ip) },
      }).catch(() => {});

      return NextResponse.json(
        { error: 'Invalid username or password.' },
        { status: 401 }
      );
    }

    if (!user.is_active) {
      await recordAuditEvent({
        staffUserId: user.id,
        action: 'STAFF_LOGIN_BLOCKED_INACTIVE',
        details: { username: user.username, ipHash: hashClientIp(ip) },
      }).catch(() => {});

      return NextResponse.json(
        { error: 'This staff account is deactivated. Contact an administrator.' },
        { status: 403 }
      );
    }

    await query(`UPDATE staff_users SET last_login_at = NOW() WHERE id = $1;`, [
      user.id,
    ]);

    await recordAuditEvent({
      staffUserId: user.id,
      action: 'STAFF_LOGIN',
      details: {
        username: user.username,
        role: user.role,
        ipHash: hashClientIp(ip),
      },
    });

    const token = await createSessionToken(user);
    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.full_name || user.username,
        role: user.role,
      },
    });

    return attachSessionCookie(response, token);
  } catch (err) {
    console.error('Staff login error:', err);
    return NextResponse.json(
      { error: 'Unable to sign in right now. Check server configuration.' },
      { status: 500 }
    );
  }
}

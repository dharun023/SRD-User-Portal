import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { hashPassword, requireStaff } from '@/lib/auth.js';
import { createStaffSchema } from '@/lib/validation.js';
import { recordAuditEvent } from '@/lib/audit.js';

export async function GET(request) {
  const { errorResponse } = await requireStaff(request, { roles: ['Admin'] });
  if (errorResponse) return errorResponse;

  try {
    const res = await query(`
      SELECT
        id,
        username,
        full_name,
        role,
        is_active,
        created_at,
        last_login_at
      FROM staff_users
      ORDER BY created_at DESC;
    `);

    return NextResponse.json({ staff: res.rows });
  } catch (err) {
    console.error('List staff error:', err);
    return NextResponse.json({ error: 'Failed to load staff accounts.' }, { status: 500 });
  }
}

export async function POST(request) {
  const { staff: actor, errorResponse } = await requireStaff(request, { roles: ['Admin'] });
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json().catch(() => null);
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid staff details.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { username, fullName, password, role } = parsed.data;
    const existing = await query(
      `SELECT id FROM staff_users WHERE LOWER(username) = LOWER($1) LIMIT 1;`,
      [username]
    );
    if (existing.rowCount > 0) {
      return NextResponse.json(
        { error: 'A staff account with this username already exists.' },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const insertRes = await query(
      `
      INSERT INTO staff_users (username, full_name, password_hash, role, is_active)
      VALUES ($1, $2, $3, $4, TRUE)
      RETURNING id, username, full_name, role, is_active, created_at;
      `,
      [username, fullName, passwordHash, role]
    );

    const created = insertRes.rows[0];
    await recordAuditEvent({
      staffUserId: actor.id,
      action: 'STAFF_ACCOUNT_CREATED',
      details: {
        createdStaffId: created.id,
        createdUsername: created.username,
        role: created.role,
      },
    });

    return NextResponse.json({ success: true, staff: created }, { status: 201 });
  } catch (err) {
    console.error('Create staff error:', err);
    return NextResponse.json({ error: 'Failed to create staff account.' }, { status: 500 });
  }
}

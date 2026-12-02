import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { hashPassword, requireStaff } from '@/lib/auth.js';
import { updateStaffSchema } from '@/lib/validation.js';
import { recordAuditEvent } from '@/lib/audit.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request, context) {
  const { staff: actor, errorResponse } = await requireStaff(request, { roles: ['Admin'] });
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid staff ID.' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => null);
    const parsed = updateStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid staff update payload.' },
        { status: 400 }
      );
    }

    const updates = parsed.data;
    if (actor.id === id && updates.isActive === false) {
      return NextResponse.json(
        { error: 'You cannot deactivate your own active administrator account.' },
        { status: 400 }
      );
    }

    const existingRes = await query(
      `SELECT id, username, full_name, role, is_active FROM staff_users WHERE id = $1 LIMIT 1;`,
      [id]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      return NextResponse.json({ error: 'Staff account not found.' }, { status: 404 });
    }

    const nextFullName = updates.fullName ?? existing.full_name;
    const nextRole = updates.role ?? existing.role;
    const nextActive = updates.isActive !== undefined ? updates.isActive : existing.is_active;

    let updatedRes;
    if (updates.password) {
      const nextHash = await hashPassword(updates.password);
      updatedRes = await query(
        `
        UPDATE staff_users
        SET full_name = $2, role = $3, is_active = $4, password_hash = $5
        WHERE id = $1
        RETURNING id, username, full_name, role, is_active, created_at, last_login_at;
        `,
        [id, nextFullName, nextRole, nextActive, nextHash]
      );
    } else {
      updatedRes = await query(
        `
        UPDATE staff_users
        SET full_name = $2, role = $3, is_active = $4
        WHERE id = $1
        RETURNING id, username, full_name, role, is_active, created_at, last_login_at;
        `,
        [id, nextFullName, nextRole, nextActive]
      );
    }

    await recordAuditEvent({
      staffUserId: actor.id,
      action: 'STAFF_ACCOUNT_UPDATED',
      details: {
        targetStaffId: id,
        targetUsername: existing.username,
        role: nextRole,
        isActive: nextActive,
        passwordReset: Boolean(updates.password),
      },
    });

    return NextResponse.json({ success: true, staff: updatedRes.rows[0] });
  } catch (err) {
    console.error('Update staff error:', err);
    return NextResponse.json({ error: 'Failed to update staff account.' }, { status: 500 });
  }
}

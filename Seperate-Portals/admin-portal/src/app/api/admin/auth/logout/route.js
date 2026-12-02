import { NextResponse } from 'next/server';
import { clearSessionCookie, getSessionStaff } from '@/lib/auth.js';
import { recordAuditEvent } from '@/lib/audit.js';

export async function POST(request) {
  const staff = await getSessionStaff(request).catch(() => null);
  if (staff) {
    await recordAuditEvent({
      staffUserId: staff.id,
      action: 'STAFF_LOGOUT',
      details: { username: staff.username },
    }).catch(() => {});
  }

  const response = NextResponse.json({ success: true });
  return clearSessionCookie(response);
}

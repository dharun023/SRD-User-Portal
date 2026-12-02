import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { destroyStoredAsset } from '@/lib/cloudinary.js';
import { recordAuditEvent } from '@/lib/audit.js';

export async function POST(request) {
  const { staff, errorResponse } = await requireStaff(request, { roles: ['Admin'] });
  if (errorResponse) return errorResponse;

  try {
    const expired = await query(
      `
      SELECT id, storage_asset_id, storage_provider
      FROM pending_uploads
      WHERE status IN ('signed', 'uploaded') AND expires_at < NOW()
      LIMIT 100;
      `
    );

    let cleaned = 0;
    for (const row of expired.rows) {
      await destroyStoredAsset(row.storage_asset_id, row.storage_provider).catch(() => {});
      await query(`UPDATE pending_uploads SET status = 'deleted' WHERE id = $1;`, [row.id]);
      cleaned += 1;
    }

    await recordAuditEvent({
      staffUserId: staff.id,
      action: 'ABANDONED_UPLOADS_CLEANED',
      details: { cleanedCount: cleaned },
    });

    return NextResponse.json({ success: true, cleanedCount: cleaned });
  } catch (err) {
    console.error('Cleanup abandoned uploads error:', err);
    return NextResponse.json(
      { error: 'Failed to clean up abandoned uploads.' },
      { status: 500 }
    );
  }
}

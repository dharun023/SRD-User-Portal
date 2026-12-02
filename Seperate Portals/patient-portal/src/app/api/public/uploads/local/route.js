import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { resolveStorageProvider, saveLocalProtectedFile } from '@/lib/cloudinary.js';

export async function POST(request) {
  try {
    if (resolveStorageProvider() !== 'local') {
      return NextResponse.json(
        { error: 'Local upload endpoint is disabled when Cloudinary storage is active.' },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const uploadToken = String(formData.get('uploadToken') || '');
    const storageAssetId = String(formData.get('storageAssetId') || '');
    const file = formData.get('file');

    if (!uploadToken || !storageAssetId || !file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json(
        { error: 'Missing file or upload authorization fields.' },
        { status: 400 }
      );
    }

    const pendingRes = await query(
      `
      SELECT id, status, expires_at
      FROM pending_uploads
      WHERE upload_token = $1 AND storage_asset_id = $2 AND storage_provider = 'local'
      LIMIT 1;
      `,
      [uploadToken, storageAssetId]
    );

    const pending = pendingRes.rows[0];
    if (!pending) {
      return NextResponse.json({ error: 'Invalid upload authorization.' }, { status: 403 });
    }
    if (pending.status !== 'signed') {
      return NextResponse.json({ error: 'Upload token has already been used.' }, { status: 409 });
    }
    if (new Date(pending.expires_at).getTime() < Date.now()) {
      await query(`UPDATE pending_uploads SET status = 'expired' WHERE id = $1;`, [pending.id]);
      return NextResponse.json({ error: 'Upload authorization expired. Please try again.' }, { status: 410 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await saveLocalProtectedFile(storageAssetId, buffer);

    await query(
      `
      UPDATE pending_uploads
      SET status = 'uploaded', mime_type = $2, file_size_bytes = $3
      WHERE id = $1;
      `,
      [pending.id, saved.detectedMime, saved.fileSizeBytes]
    );

    return NextResponse.json({
      success: true,
      slipAssetId: storageAssetId,
      mimeType: saved.detectedMime,
      fileSizeBytes: saved.fileSizeBytes,
    });
  } catch (err) {
    console.error('Local upload error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to store uploaded slip image.' },
      { status: 400 }
    );
  }
}

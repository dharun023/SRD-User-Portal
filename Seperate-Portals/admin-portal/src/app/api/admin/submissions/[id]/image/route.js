import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import {
  fetchProtectedImageBuffer,
  generateShortLivedSignedUrl,
} from '@/lib/cloudinary.js';
import { recordAuditEvent } from '@/lib/audit.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request, context) {
  const { staff, errorResponse } = await requireStaff(request);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid submission ID.' }, { status: 400 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode');
    const fileId = searchParams.get('fileId');

    if (fileId && !UUID_REGEX.test(fileId)) {
      return NextResponse.json({ error: 'Invalid file ID.' }, { status: 400 });
    }

    const fileRes = fileId
      ? await query(
          `
          SELECT
            sf.id,
            sf.storage_asset_id,
            sf.storage_provider,
            sf.original_filename,
            sf.mime_type,
            sf.file_size_bytes,
            s.reference_number
          FROM submission_files sf
          JOIN submissions s ON s.id = sf.submission_id
          WHERE sf.submission_id = $1 AND sf.id = $2 AND s.archived_at IS NULL
          LIMIT 1;
          `,
          [id, fileId]
        )
      : await query(
          `
          SELECT
            sf.id,
            sf.storage_asset_id,
            sf.storage_provider,
            sf.original_filename,
            sf.mime_type,
            sf.file_size_bytes,
            s.reference_number
          FROM submission_files sf
          JOIN submissions s ON s.id = sf.submission_id
          WHERE sf.submission_id = $1 AND s.archived_at IS NULL
          ORDER BY sf.uploaded_at ASC
          LIMIT 1;
          `,
          [id]
        );

    const file = fileRes.rows[0];
    if (!file) {
      return NextResponse.json({ error: 'Slip image not found.' }, { status: 404 });
    }

    await recordAuditEvent({
      staffUserId: staff.id,
      submissionId: id,
      action: 'SLIP_IMAGE_VIEWED',
      details: {
        referenceNumber: file.reference_number,
        fileId: file.id,
        mode: mode === 'json' ? 'signed-url' : 'stream',
      },
    });

    if (mode === 'json') {
      if (file.storage_provider === 'cloudinary') {
        const signed = generateShortLivedSignedUrl(
          file.storage_asset_id,
          file.mime_type
        );
        return NextResponse.json({
          provider: 'cloudinary',
          fileId: file.id,
          mimeType: file.mime_type,
          originalFilename: file.original_filename,
          ...signed,
        });
      }

      return NextResponse.json({
        provider: 'local',
        fileId: file.id,
        mimeType: file.mime_type,
        originalFilename: file.original_filename,
        signedUrl: `/api/admin/submissions/${id}/image?fileId=${file.id}`,
        ttlSeconds: 120,
      });
    }

    const imageBuffer = await fetchProtectedImageBuffer(
      file.storage_asset_id,
      file.storage_provider,
      file.mime_type
    );

    return new NextResponse(imageBuffer, {
      status: 200,
      headers: {
        'Content-Type': file.mime_type,
        'Content-Length': String(imageBuffer.length),
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': `inline; filename="${file.reference_number}-slip"`,
      },
    });
  } catch (err) {
    console.error('Protected slip image error:', err);
    return NextResponse.json(
      { error: 'Unable to load protected slip image.' },
      { status: 500 }
    );
  }
}

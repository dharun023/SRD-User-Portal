import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { fetchProtectedImageBuffer } from '@/lib/cloudinary.js';
import { extractSlipOcr } from '@/lib/ocr.js';
import { recordAuditEvent } from '@/lib/audit.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request, context) {
  const { staff, errorResponse } = await requireStaff(request);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid submission ID.' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const fileId = body?.fileId || null;
    if (fileId && !UUID_REGEX.test(fileId)) {
      return NextResponse.json({ error: 'Invalid file ID.' }, { status: 400 });
    }

    const fileRes = fileId
      ? await query(
          `
          SELECT sf.id, sf.storage_asset_id, sf.storage_provider, sf.mime_type, sf.original_filename
          FROM submission_files sf
          JOIN submissions s ON s.id = sf.submission_id
          WHERE sf.submission_id = $1 AND sf.id = $2 AND s.archived_at IS NULL
          LIMIT 1;
          `,
          [id, fileId]
        )
      : await query(
          `
          SELECT sf.id, sf.storage_asset_id, sf.storage_provider, sf.mime_type, sf.original_filename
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

    const imageBuffer = await fetchProtectedImageBuffer(
      file.storage_asset_id,
      file.storage_provider,
      file.mime_type
    );

    const ocr = await extractSlipOcr({
      imageBuffer,
      mimeType: file.mime_type,
      filename: file.original_filename,
    });

    const insertRes = await query(
      `
      INSERT INTO ocr_results (submission_id, extracted_data, confidence_score, review_status)
      VALUES ($1, $2::jsonb, $3, $4)
      RETURNING *;
      `,
      [
        id,
        JSON.stringify(ocr.extractedData),
        ocr.confidenceScore,
        ocr.reviewStatus,
      ]
    );

    await recordAuditEvent({
      staffUserId: staff.id,
      submissionId: id,
      action: 'OCR_EXTRACTION_RUN',
      details: {
        configured: ocr.configured,
        confidenceScore: ocr.confidenceScore,
        reviewStatus: ocr.reviewStatus,
      },
    });

    return NextResponse.json({
      success: true,
      configured: ocr.configured,
      ocrResult: insertRes.rows[0],
    });
  } catch (err) {
    console.error('OCR route error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to run OCR extraction.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request, context) {
  const { staff, errorResponse } = await requireStaff(request);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid submission ID.' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { ocrResultId, reviewStatus } = body;
    if (!['pending', 'reviewed', 'applied', 'dismissed'].includes(reviewStatus)) {
      return NextResponse.json({ error: 'Invalid OCR review status.' }, { status: 400 });
    }

    const res = await query(
      `
      UPDATE ocr_results
      SET review_status = $3
      WHERE id = $1 AND submission_id = $2
      RETURNING *;
      `,
      [ocrResultId, id, reviewStatus]
    );

    if (res.rowCount === 0) {
      return NextResponse.json({ error: 'OCR result not found.' }, { status: 404 });
    }

    await recordAuditEvent({
      staffUserId: staff.id,
      submissionId: id,
      action: 'OCR_REVIEW_UPDATED',
      details: { ocrResultId, reviewStatus },
    });

    return NextResponse.json({ success: true, ocrResult: res.rows[0] });
  } catch (err) {
    console.error('OCR review update error:', err);
    return NextResponse.json({ error: 'Failed to update OCR review.' }, { status: 500 });
  }
}

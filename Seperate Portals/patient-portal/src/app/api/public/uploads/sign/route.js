import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import {
  createSignedUploadAuthorization,
  destroyStoredAsset,
} from '@/lib/cloudinary.js';
import { generateSecureToken } from '@/lib/reference.js';
import { checkRateLimit, getClientIp, hashClientIp } from '@/lib/rate-limit.js';
import { getUploadLimits, uploadSignSchema } from '@/lib/validation.js';

async function cleanupExpiredUploadsBatch() {
  const expired = await query(
    `
    SELECT id, storage_asset_id, storage_provider
    FROM pending_uploads
    WHERE status IN ('signed', 'uploaded') AND expires_at < NOW()
    LIMIT 10;
    `
  );

  for (const row of expired.rows) {
    await destroyStoredAsset(row.storage_asset_id, row.storage_provider).catch(() => {});
    await query(
      `UPDATE pending_uploads SET status = 'expired' WHERE id = $1;`,
      [row.id]
    ).catch(() => {});
  }
}

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const maxReq = Number(process.env.RATE_LIMIT_SIGN_MAX || 15);
    const limit = checkRateLimit('upload-sign', ip, maxReq, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many upload requests. Please wait a moment and try again.' },
        {
          status: 429,
          headers: { 'Retry-After': String(limit.retryAfterSec) },
        }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = uploadSignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid image metadata.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { filename, mimeType, fileSizeBytes, width, height } = parsed.data;
    const limits = getUploadLimits();

    if ((width && width > limits.maxWidth) || (height && height > limits.maxHeight)) {
      return NextResponse.json(
        {
          error: `Image dimensions must not exceed ${limits.maxWidth}x${limits.maxHeight}px.`,
        },
        { status: 400 }
      );
    }

    const ttlSeconds = Math.max(
      60,
      Number(process.env.UPLOAD_SIGNATURE_TTL_SECONDS || 300)
    );
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const uploadToken = generateSecureToken(24);
    const signed = createSignedUploadAuthorization({ uploadToken });

    await query(
      `
      INSERT INTO pending_uploads (
        upload_token,
        storage_asset_id,
        storage_provider,
        original_filename,
        mime_type,
        file_size_bytes,
        status,
        ip_hash,
        expires_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'signed', $7, $8);
      `,
      [
        uploadToken,
        signed.storageAssetId,
        signed.provider,
        filename,
        mimeType,
        fileSizeBytes,
        hashClientIp(ip),
        expiresAt.toISOString(),
      ]
    );

    // Non-blocking opportunistic cleanup of abandoned uploads
    cleanupExpiredUploadsBatch().catch(() => {});

    return NextResponse.json({
      uploadToken,
      slipAssetId: signed.storageAssetId,
      provider: signed.provider,
      uploadUrl: signed.uploadUrl,
      formFields: signed.formFields,
      expiresAt: expiresAt.toISOString(),
      maxFileSizeBytes: limits.maxFileSizeBytes,
    });
  } catch (err) {
    console.error('Upload sign error:', err);
    return NextResponse.json(
      { error: 'Unable to authorize image upload right now. Please try again.' },
      { status: 500 }
    );
  }
}

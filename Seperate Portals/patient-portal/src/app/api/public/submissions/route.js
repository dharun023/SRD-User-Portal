import { NextResponse } from 'next/server';
import { query, withTransaction } from '@/lib/db.js';
import { destroyStoredAsset, verifyStoredAsset } from '@/lib/cloudinary.js';
import {
  generateReferenceNumber,
  normalizeMobileNumber,
} from '@/lib/reference.js';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit.js';
import { publicSubmissionSchema } from '@/lib/validation.js';
import { recordAuditEvent } from '@/lib/audit.js';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const maxReq = Number(process.env.RATE_LIMIT_SUBMIT_MAX || 10);
    const limit = checkRateLimit('submit', ip, maxReq, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many submissions from this network. Please wait a moment.' },
        {
          status: 429,
          headers: { 'Retry-After': String(limit.retryAfterSec) },
        }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = publicSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Please check your form entries.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const normalizedMobile = normalizeMobileNumber(data.mobileNumber);

    // 1. Verify all upload authorizations exist, are fresh, and have not been attached
    const verifiedItems = [];
    for (const item of data.slipFiles) {
      const pendingRes = await query(
        `
        SELECT id, storage_asset_id, storage_provider, original_filename, status, expires_at
        FROM pending_uploads
        WHERE upload_token = $1 AND storage_asset_id = $2
        LIMIT 1;
        `,
        [item.uploadToken, item.slipAssetId]
      );

      const pending = pendingRes.rows[0];
      if (!pending) {
        return NextResponse.json(
          { error: 'One or more slip uploads could not be verified. Please re-upload your slip photos.' },
          { status: 400 }
        );
      }

      if (pending.status === 'attached') {
        return NextResponse.json(
          { error: 'One of these slip uploads has already been submitted.' },
          { status: 409 }
        );
      }

      if (
        pending.status === 'expired' ||
        pending.status === 'deleted' ||
        new Date(pending.expires_at).getTime() < Date.now()
      ) {
        return NextResponse.json(
          { error: 'An upload session expired. Please re-upload your slip photos.' },
          { status: 410 }
        );
      }

      // 2. Verify actual stored image format, size, and dimensions in Cloudinary / protected storage
      let verifiedAsset;
      try {
        verifiedAsset = await verifyStoredAsset(
          pending.storage_asset_id,
          pending.storage_provider
        );
      } catch (verifyErr) {
        return NextResponse.json(
          { error: verifyErr.message || 'Uploaded slip failed validation.' },
          { status: 400 }
        );
      }

      verifiedItems.push({ pending, verifiedAsset });
    }

    // 3. Duplicate-submission protection (same normalized mobile + full name within window)
    const duplicateWindowSeconds = Math.max(
      15,
      Number(process.env.DUPLICATE_WINDOW_SECONDS || 120)
    );
    const dupCheck = await query(
      `
      SELECT reference_number, created_at
      FROM submissions
      WHERE archived_at IS NULL
        AND normalized_mobile = $1
        AND LOWER(full_name) = LOWER($2)
        AND created_at >= NOW() - ($3::integer * INTERVAL '1 second')
      ORDER BY created_at DESC
      LIMIT 1;
      `,
      [normalizedMobile, data.fullName, duplicateWindowSeconds]
    );

    if (dupCheck.rowCount > 0) {
      for (const { pending } of verifiedItems) {
        await destroyStoredAsset(pending.storage_asset_id, pending.storage_provider).catch(() => {});
        await query(`UPDATE pending_uploads SET status = 'deleted' WHERE id = $1;`, [pending.id]).catch(() => {});
      }
      return NextResponse.json(
        {
          error: `A submission for ${data.fullName} with this mobile number was just received. Your reference number is ${dupCheck.rows[0].reference_number}.`,
          duplicate: true,
          referenceNumber: dupCheck.rows[0].reference_number,
        },
        { status: 409 }
      );
    }

    // 4. Atomically insert submission, all private file metadata rows, claim uploads, and write audit event
    const pendingIds = verifiedItems.map((v) => v.pending.id);
    const created = await withTransaction(async (client) => {
      const claimRes = await client.query(
        `
        UPDATE pending_uploads
        SET status = 'attached'
        WHERE id = ANY($1::uuid[]) AND status IN ('signed', 'uploaded')
        RETURNING id;
        `,
        [pendingIds]
      );

      if (claimRes.rowCount !== pendingIds.length) {
        throw new Error('UPLOAD_ALREADY_CLAIMED');
      }

      let submissionRow = null;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const refNumber = generateReferenceNumber(8);
        try {
          const insertSub = await client.query(
            `
            INSERT INTO submissions (
              reference_number,
              full_name,
              age,
              date_of_birth,
              gender,
              mobile_number,
              normalized_mobile,
              notes,
              status,
              consent_accepted,
              consent_accepted_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'New', TRUE, NOW())
            RETURNING id, reference_number, created_at;
            `,
            [
              refNumber,
              data.fullName,
              data.age ?? null,
              data.dateOfBirth ?? null,
              data.gender,
              data.mobileNumber,
              normalizedMobile,
              data.notes || '',
            ]
          );
          submissionRow = insertSub.rows[0];
          break;
        } catch (err) {
          if (err.code === '23505' && attempt < 4) {
            continue;
          }
          throw err;
        }
      }

      for (const { pending, verifiedAsset } of verifiedItems) {
        await client.query(
          `
          INSERT INTO submission_files (
            submission_id,
            storage_asset_id,
            storage_provider,
            original_filename,
            mime_type,
            file_size_bytes,
            width,
            height
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8);
          `,
          [
            submissionRow.id,
            pending.storage_asset_id,
            pending.storage_provider,
            pending.original_filename,
            verifiedAsset.mimeType,
            verifiedAsset.fileSizeBytes,
            verifiedAsset.width,
            verifiedAsset.height,
          ]
        );
      }

      await recordAuditEvent({
        staffUserId: null,
        submissionId: submissionRow.id,
        action: 'SUBMISSION_CREATED',
        details: {
          referenceNumber: submissionRow.reference_number,
          fileCount: verifiedItems.length,
          files: verifiedItems.map(({ pending, verifiedAsset }) => ({
            storageProvider: pending.storage_provider,
            mimeType: verifiedAsset.mimeType,
            fileSizeBytes: verifiedAsset.fileSizeBytes,
          })),
        },
        client,
      });

      return submissionRow;
    });

    return NextResponse.json(
      {
        success: true,
        referenceNumber: created.reference_number,
        fileCount: verifiedItems.length,
        submittedAt: created.created_at,
        message: 'Your details have been submitted successfully. Please wait until you are called.',
      },
      { status: 201 }
    );
  } catch (err) {
    if (err.message === 'UPLOAD_ALREADY_CLAIMED') {
      return NextResponse.json(
        { error: 'One or more slip uploads have already been used for a submission.' },
        { status: 409 }
      );
    }
    console.error('Public submission error:', err);
    return NextResponse.json(
      { error: 'Could not complete your submission. Please try again.' },
      { status: 500 }
    );
  }
}

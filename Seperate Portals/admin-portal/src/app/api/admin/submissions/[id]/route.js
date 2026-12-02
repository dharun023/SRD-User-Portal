import { NextResponse } from 'next/server';
import { query, withTransaction } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { adminSubmissionPatchSchema } from '@/lib/validation.js';
import { normalizeMobileNumber } from '@/lib/reference.js';
import { recordAuditEvent } from '@/lib/audit.js';
import { destroyStoredAsset } from '@/lib/cloudinary.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request, context) {
  const { staff, errorResponse } = await requireStaff(request);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid submission ID.' }, { status: 400 });
  }

  try {
    const subRes = await query(
      `
      SELECT
        s.*,
        st.username AS assigned_staff_username,
        st.full_name AS assigned_staff_full_name
      FROM submissions s
      LEFT JOIN staff_users st ON st.id = s.assigned_staff_id
      WHERE s.id = $1 AND s.archived_at IS NULL
      LIMIT 1;
      `,
      [id]
    );

    const submission = subRes.rows[0];
    if (!submission) {
      return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
    }

    const filesRes = await query(
      `
      SELECT id, original_filename, mime_type, file_size_bytes, width, height, uploaded_at
      FROM submission_files
      WHERE submission_id = $1
      ORDER BY uploaded_at ASC;
      `,
      [id]
    );

    const ocrRes = await query(
      `
      SELECT id, extracted_data, confidence_score, review_status, created_at
      FROM ocr_results
      WHERE submission_id = $1
      ORDER BY created_at DESC;
      `,
      [id]
    );

    const auditRes = await query(
      `
      SELECT
        a.id,
        a.action,
        a.details,
        a.created_at,
        u.username AS staff_username,
        u.role AS staff_role
      FROM audit_logs a
      LEFT JOIN staff_users u ON u.id = a.staff_user_id
      WHERE a.submission_id = $1
      ORDER BY a.created_at DESC
      LIMIT 50;
      `,
      [id]
    );

    const staffListRes = await query(
      `
      SELECT id, username, full_name, role
      FROM staff_users
      WHERE is_active = TRUE
      ORDER BY username ASC;
      `
    );

    await recordAuditEvent({
      staffUserId: staff.id,
      submissionId: id,
      action: 'SUBMISSION_VIEWED',
      details: { referenceNumber: submission.reference_number },
    });

    return NextResponse.json({
      submission,
      files: filesRes.rows.map((f) => ({
        ...f,
        viewerUrl: `/api/admin/submissions/${id}/image?fileId=${f.id}`,
      })),
      ocrResults: ocrRes.rows,
      auditLogs: auditRes.rows,
      staffOptions: staffListRes.rows,
    });
  } catch (err) {
    console.error('Get submission detail error:', err);
    return NextResponse.json(
      { error: 'Failed to retrieve submission details.' },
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
    const body = await request.json().catch(() => null);
    const parsed = adminSubmissionPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid update fields.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updates = parsed.data;

    const updated = await withTransaction(async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM submissions WHERE id = $1 AND archived_at IS NULL FOR UPDATE;`,
        [id]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        return null;
      }

      const nextAge = updates.age !== undefined ? updates.age : existing.age;
      const nextDob =
        updates.dateOfBirth !== undefined
          ? updates.dateOfBirth
          : existing.date_of_birth
            ? new Date(existing.date_of_birth).toISOString().slice(0, 10)
            : null;

      if (nextAge === null && !nextDob) {
        throw new Error('AGE_OR_DOB_REQUIRED');
      }

      const nextMobile = updates.mobileNumber ?? existing.mobile_number;
      const nextNormalizedMobile = normalizeMobileNumber(nextMobile);

      const nextValues = {
        full_name: updates.fullName ?? existing.full_name,
        age: nextAge,
        date_of_birth: nextDob,
        gender: updates.gender ?? existing.gender,
        mobile_number: nextMobile,
        normalized_mobile: nextNormalizedMobile,
        notes: updates.notes ?? existing.notes,
        service_name: updates.serviceName ?? existing.service_name,
        slip_number: updates.slipNumber ?? existing.slip_number,
        status: updates.status ?? existing.status,
        staff_remarks: updates.staffRemarks ?? existing.staff_remarks,
        assigned_staff_id:
          updates.assignedStaffId !== undefined
            ? updates.assignedStaffId
            : existing.assigned_staff_id,
      };

      const changedFields = {};
      for (const [col, nextVal] of Object.entries(nextValues)) {
        const prevVal =
          col === 'date_of_birth' && existing[col]
            ? new Date(existing[col]).toISOString().slice(0, 10)
            : existing[col];
        if (prevVal !== nextVal) {
          changedFields[col] = { from: prevVal, to: nextVal };
        }
      }

      const updateRes = await client.query(
        `
        UPDATE submissions
        SET
          full_name = $2,
          age = $3,
          date_of_birth = $4,
          gender = $5,
          mobile_number = $6,
          normalized_mobile = $7,
          notes = $8,
          service_name = $9,
          slip_number = $10,
          status = $11,
          staff_remarks = $12,
          assigned_staff_id = $13
        WHERE id = $1
        RETURNING *;
        `,
        [
          id,
          nextValues.full_name,
          nextValues.age,
          nextValues.date_of_birth,
          nextValues.gender,
          nextValues.mobile_number,
          nextValues.normalized_mobile,
          nextValues.notes,
          nextValues.service_name,
          nextValues.slip_number,
          nextValues.status,
          nextValues.staff_remarks,
          nextValues.assigned_staff_id,
        ]
      );

      if (Object.keys(changedFields).length > 0) {
        const action = changedFields.status
          ? 'SUBMISSION_STATUS_CHANGED'
          : 'SUBMISSION_UPDATED';
        await recordAuditEvent({
          staffUserId: staff.id,
          submissionId: id,
          action,
          details: {
            referenceNumber: existing.reference_number,
            changes: changedFields,
          },
          client,
        });
      }

      return updateRes.rows[0];
    });

    if (!updated) {
      return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, submission: updated });
  } catch (err) {
    if (err.message === 'AGE_OR_DOB_REQUIRED') {
      return NextResponse.json(
        { error: 'Either age or date of birth must remain populated.' },
        { status: 400 }
      );
    }
    console.error('Update submission error:', err);
    return NextResponse.json(
      { error: 'Failed to update submission.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request, context) {
  const { staff, errorResponse } = await requireStaff(request, { roles: ['Admin'] });
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Invalid submission ID.' }, { status: 400 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const softDeleteOnly = process.env.SOFT_DELETE_ONLY !== 'false';
    const permanentRequested = searchParams.get('permanent') === 'true' && !softDeleteOnly;

    const existingRes = await query(
      `SELECT id, reference_number, archived_at FROM submissions WHERE id = $1 LIMIT 1;`,
      [id]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
    }

    if (permanentRequested) {
      const filesRes = await query(
        `SELECT storage_asset_id, storage_provider FROM submission_files WHERE submission_id = $1;`,
        [id]
      );

      await withTransaction(async (client) => {
        await recordAuditEvent({
          staffUserId: staff.id,
          submissionId: id,
          action: 'SUBMISSION_PERMANENTLY_DELETED',
          details: { referenceNumber: existing.reference_number },
          client,
        });
        await client.query(`DELETE FROM submissions WHERE id = $1;`, [id]);
      });

      for (const file of filesRes.rows) {
        await destroyStoredAsset(file.storage_asset_id, file.storage_provider).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        mode: 'deleted',
        message: 'Submission and slip file permanently deleted.',
      });
    }

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE submissions SET archived_at = NOW() WHERE id = $1 AND archived_at IS NULL;`,
        [id]
      );
      await recordAuditEvent({
        staffUserId: staff.id,
        submissionId: id,
        action: 'SUBMISSION_ARCHIVED',
        details: { referenceNumber: existing.reference_number },
        client,
      });
    });

    return NextResponse.json({
      success: true,
      mode: 'archived',
      message: 'Submission archived according to retention policy.',
    });
  } catch (err) {
    console.error('Delete/archive submission error:', err);
    return NextResponse.json(
      { error: 'Failed to archive or delete submission.' },
      { status: 500 }
    );
  }
}

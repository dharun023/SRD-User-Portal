import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { adminSubmissionQuerySchema } from '@/lib/validation.js';
import { buildSubmissionFilterSql } from '@/lib/submission-queries.js';

export async function GET(request) {
  const { errorResponse } = await requireStaff(request);
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const parsed = adminSubmissionQuerySchema.safeParse({
      q: searchParams.get('q') || '',
      status: searchParams.get('status') || '',
      dateFrom: searchParams.get('dateFrom') || '',
      dateTo: searchParams.get('dateTo') || '',
      page: searchParams.get('page') || 1,
      pageSize: searchParams.get('pageSize') || 20,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid search or filter parameters.' },
        { status: 400 }
      );
    }

    const { q, status, dateFrom, dateTo, page, pageSize } = parsed.data;
    const { whereClause, params } = buildSubmissionFilterSql({
      q,
      status,
      dateFrom,
      dateTo,
    });

    const countRes = await query(
      `SELECT COUNT(*)::int AS total FROM submissions s WHERE ${whereClause};`,
      params
    );
    const totalCount = countRes.rows[0]?.total || 0;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    const listParams = [...params, pageSize, offset];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const rowsRes = await query(
      `
      SELECT
        s.id,
        s.reference_number,
        s.full_name,
        s.age,
        s.date_of_birth,
        s.gender,
        s.mobile_number,
        s.service_name,
        s.slip_number,
        s.status,
        s.staff_remarks,
        s.assigned_staff_id,
        st.username AS assigned_staff_username,
        s.created_at,
        s.updated_at,
        (
          SELECT COUNT(*)::int FROM submission_files sf WHERE sf.submission_id = s.id
        ) AS slip_file_count,
        EXISTS (
          SELECT 1 FROM submission_files sf WHERE sf.submission_id = s.id
        ) AS has_slip_image
      FROM submissions s
      LEFT JOIN staff_users st ON st.id = s.assigned_staff_id
      WHERE ${whereClause}
      ORDER BY s.created_at DESC
      LIMIT $${limitIdx} OFFSET $${offsetIdx};
      `,
      listParams
    );

    return NextResponse.json({
      items: rowsRes.rows,
      pagination: {
        page: safePage,
        pageSize,
        totalCount,
        totalPages,
      },
    });
  } catch (err) {
    console.error('List submissions error:', err);
    return NextResponse.json(
      { error: 'Failed to load submissions.' },
      { status: 500 }
    );
  }
}

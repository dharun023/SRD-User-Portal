import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { adminSubmissionQuerySchema } from '@/lib/validation.js';
import { buildSubmissionFilterSql } from '@/lib/submission-queries.js';
import { buildCsvBuffer, buildExcelBuffer } from '@/lib/export.js';
import { recordAuditEvent } from '@/lib/audit.js';

export async function GET(request) {
  const allowStaffExport = process.env.ALLOW_STAFF_EXPORT !== 'false';
  const { staff, errorResponse } = await requireStaff(request, {
    roles: allowStaffExport ? ['Admin', 'Staff'] : ['Admin'],
  });
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const format = (searchParams.get('format') || 'csv').toLowerCase();
    if (format !== 'csv' && format !== 'xlsx') {
      return NextResponse.json(
        { error: 'Export format must be csv or xlsx.' },
        { status: 400 }
      );
    }

    const parsed = adminSubmissionQuerySchema.safeParse({
      q: searchParams.get('q') || '',
      status: searchParams.get('status') || '',
      dateFrom: searchParams.get('dateFrom') || '',
      dateTo: searchParams.get('dateTo') || '',
      page: 1,
      pageSize: 100,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid export filter parameters.' },
        { status: 400 }
      );
    }

    const { q, status, dateFrom, dateTo } = parsed.data;
    const { whereClause, params } = buildSubmissionFilterSql({
      q,
      status,
      dateFrom,
      dateTo,
    });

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
        s.notes,
        s.service_name,
        s.slip_number,
        s.status,
        s.staff_remarks,
        s.created_at,
        st.username AS assigned_staff_username
      FROM submissions s
      LEFT JOIN staff_users st ON st.id = s.assigned_staff_id
      WHERE ${whereClause}
      ORDER BY s.created_at DESC
      LIMIT 5000;
      `,
      params
    );

    await recordAuditEvent({
      staffUserId: staff.id,
      action: 'SUBMISSIONS_EXPORTED',
      details: {
        format,
        rowCount: rowsRes.rowCount,
        filters: { q, status, dateFrom, dateTo },
      },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'xlsx') {
      const buffer = await buildExcelBuffer(rowsRes.rows);
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="srd-submissions-${stamp}.xlsx"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const csvBuffer = buildCsvBuffer(rowsRes.rows);
    return new NextResponse(csvBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="srd-submissions-${stamp}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Export submissions error:', err);
    return NextResponse.json(
      { error: 'Failed to export submissions.' },
      { status: 500 }
    );
  }
}

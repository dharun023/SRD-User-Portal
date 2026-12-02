import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';

export async function GET(request) {
  const { errorResponse } = await requireStaff(request, { roles: ['Admin'] });
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get('pageSize') || 30)));
    const actionFilter = (searchParams.get('action') || '').trim();
    const q = (searchParams.get('q') || '').trim();

    const conditions = ['1=1'];
    const params = [];

    if (actionFilter) {
      params.push(actionFilter);
      conditions.push(`a.action = $${params.length}`);
    }

    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(`(
        a.action ILIKE $${idx}
        OR COALESCE(u.username, '') ILIKE $${idx}
        OR COALESCE(s.reference_number, '') ILIKE $${idx}
        OR a.details::text ILIKE $${idx}
      )`);
    }

    const whereClause = conditions.join(' AND ');
    const countRes = await query(
      `
      SELECT COUNT(*)::int AS total
      FROM audit_logs a
      LEFT JOIN staff_users u ON u.id = a.staff_user_id
      LEFT JOIN submissions s ON s.id = a.submission_id
      WHERE ${whereClause};
      `,
      params
    );

    const totalCount = countRes.rows[0]?.total || 0;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    const listParams = [...params, pageSize, offset];
    const rowsRes = await query(
      `
      SELECT
        a.id,
        a.action,
        a.details,
        a.created_at,
        a.staff_user_id,
        u.username AS staff_username,
        u.role AS staff_role,
        a.submission_id,
        s.reference_number
      FROM audit_logs a
      LEFT JOIN staff_users u ON u.id = a.staff_user_id
      LEFT JOIN submissions s ON s.id = a.submission_id
      WHERE ${whereClause}
      ORDER BY a.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2};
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
    console.error('Audit logs error:', err);
    return NextResponse.json(
      { error: 'Failed to load audit logs.' },
      { status: 500 }
    );
  }
}

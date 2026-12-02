import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';

export async function GET(request) {
  const { errorResponse } = await requireStaff(request);
  if (errorResponse) return errorResponse;

  try {
    const countsRes = await query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'New')::int AS new_count,
        COUNT(*) FILTER (WHERE status = 'Verified')::int AS verified_count,
        COUNT(*) FILTER (WHERE status = 'In Progress')::int AS in_progress_count,
        COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed_count,
        COUNT(*) FILTER (WHERE status = 'Issue / Needs Attention')::int AS issue_count,
        COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('day', NOW()))::int AS today_count
      FROM submissions
      WHERE archived_at IS NULL;
    `);

    const dailyRes = await query(`
      SELECT
        TO_CHAR(day::date, 'YYYY-MM-DD') AS date,
        COALESCE(COUNT(s.id), 0)::int AS count
      FROM generate_series(
        DATE_TRUNC('day', NOW()) - INTERVAL '6 days',
        DATE_TRUNC('day', NOW()),
        INTERVAL '1 day'
      ) AS day
      LEFT JOIN submissions s
        ON s.archived_at IS NULL
        AND s.created_at >= day
        AND s.created_at < day + INTERVAL '1 day'
      GROUP BY day
      ORDER BY day ASC;
    `);

    const stats = countsRes.rows[0] || {
      total: 0,
      new_count: 0,
      verified_count: 0,
      in_progress_count: 0,
      completed_count: 0,
      issue_count: 0,
      today_count: 0,
    };

    return NextResponse.json({
      counts: {
        total: stats.total,
        new: stats.new_count,
        verified: stats.verified_count,
        inProgress: stats.in_progress_count,
        completed: stats.completed_count,
        issues: stats.issue_count,
        today: stats.today_count,
      },
      dailySeries: dailyRes.rows,
    });
  } catch (err) {
    console.error('Dashboard stats error:', err);
    return NextResponse.json(
      { error: 'Failed to load dashboard statistics.' },
      { status: 500 }
    );
  }
}

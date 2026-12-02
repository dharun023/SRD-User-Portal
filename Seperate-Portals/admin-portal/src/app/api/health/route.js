import { NextResponse } from 'next/server';
import { query } from '@/lib/db.js';
import { isCloudinaryConfigured } from '@/lib/cloudinary.js';

export async function GET() {
  try {
    await query('SELECT 1 AS ok;');
    return NextResponse.json({
      ok: true,
      database: 'connected',
      cloudinaryConfigured: isCloudinaryConfigured(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        database: 'error',
        error: process.env.NODE_ENV === 'production' ? 'Database unreachable' : err.message,
      },
      { status: 503 }
    );
  }
}

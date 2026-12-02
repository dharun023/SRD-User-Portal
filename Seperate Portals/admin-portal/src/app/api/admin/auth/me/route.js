import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth.js';

export async function GET(request) {
  const { staff, errorResponse } = await requireStaff(request);
  if (errorResponse) return errorResponse;

  return NextResponse.json({ user: staff });
}

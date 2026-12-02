import { redirect } from 'next/navigation';
import { getSessionStaff } from '@/lib/auth.js';

export const dynamic = 'force-dynamic';

export default async function AdminRootPage() {
  const staff = await getSessionStaff().catch(() => null);
  if (staff) {
    redirect('/dashboard');
  }
  redirect('/login');
}

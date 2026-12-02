import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSessionStaff } from '@/lib/auth.js';
import AdminSidebar from '@/components/AdminSidebar.js';
import StaffManagementClient from './StaffManagementClient.js';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Staff Accounts — SRD Administration',
};

export default async function StaffPage() {
  const staff = await getSessionStaff();
  if (!staff) {
    redirect('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminSidebar user={staff} />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {staff.role !== 'Admin' ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
              <h1 className="text-lg font-bold text-amber-900">Administrator access required</h1>
              <p className="mt-1 text-sm text-amber-800">
                Only Admin accounts can create or manage staff credentials.
              </p>
              <Link
                href="/dashboard"
                className="mt-4 inline-block text-sm font-semibold text-slate-900 underline"
              >
                Return to dashboard
              </Link>
            </div>
          ) : (
            <StaffManagementClient currentUserId={staff.id} />
          )}
        </div>
      </main>
    </div>
  );
}

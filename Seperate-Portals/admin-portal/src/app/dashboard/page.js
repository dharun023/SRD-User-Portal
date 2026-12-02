import { redirect } from 'next/navigation';
import { getSessionStaff } from '@/lib/auth.js';
import AdminSidebar from '@/components/AdminSidebar.js';
import DashboardClient from './DashboardClient.js';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'SRD Administration — Dashboard',
};

export default async function AdminDashboardPage() {
  const staff = await getSessionStaff();
  if (!staff) {
    redirect('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminSidebar user={staff} />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <DashboardClient user={staff} />
        </div>
      </main>
    </div>
  );
}

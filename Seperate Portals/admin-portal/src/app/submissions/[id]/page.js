import { redirect } from 'next/navigation';
import { getSessionStaff } from '@/lib/auth.js';
import AdminSidebar from '@/components/AdminSidebar.js';
import SubmissionDetailClient from './SubmissionDetailClient.js';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Submission Details — SRD Administration',
};

export default async function SubmissionDetailPage({ params }) {
  const staff = await getSessionStaff();
  if (!staff) {
    redirect('/login');
  }

  const { id } = await params;

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminSidebar user={staff} />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <SubmissionDetailClient submissionId={id} currentUser={staff} />
        </div>
      </main>
    </div>
  );
}

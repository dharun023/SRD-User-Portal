import { redirect } from 'next/navigation';
import { getSessionStaff } from '@/lib/auth.js';
import AdminSidebar from '@/components/AdminSidebar.js';
import QrGeneratorClient from './QrGeneratorClient.js';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'QR Code Generator — SRD Administration',
};

export default async function AdminQrPage() {
  const staff = await getSessionStaff();
  if (!staff) {
    redirect('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminSidebar user={staff} />
      <main className="lg:pl-64 print:pl-0">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
          <QrGeneratorClient />
        </div>
      </main>
    </div>
  );
}

import CustomerForm from '@/components/CustomerForm.js';

export const metadata = {
  title: 'SRD Customer Registration',
};

export default function SubmitPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100">
      <CustomerForm />
    </main>
  );
}

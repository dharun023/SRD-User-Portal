import Link from 'next/link';
import { CheckCircle2, Clock, PlusCircle } from 'lucide-react';
import CopyReferenceButton from './CopyReferenceButton.js';

export const metadata = {
  title: 'Submission Confirmed — SRD Customer Portal',
};

export default async function ConfirmationPage({ searchParams }) {
  const params = await searchParams;
  const referenceNumber = params?.ref || '';
  const customerName = params?.name || '';

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 via-white to-slate-100 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-8 ring-emerald-50/60">
          <CheckCircle2 className="h-9 w-9 text-emerald-600" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Details Submitted
        </h1>
        {customerName && (
          <p className="mt-1 text-sm font-medium text-slate-600">
            Thank you, {customerName}
          </p>
        )}

        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Your reference number
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tracking-wider text-slate-900 sm:text-3xl">
            {referenceNumber || 'SRD-CONFIRMED'}
          </p>
          {referenceNumber && (
            <div className="mt-3 flex justify-center">
              <CopyReferenceButton value={referenceNumber} />
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-center gap-2 rounded-2xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-sm font-semibold text-teal-900">
          <Clock className="h-4 w-4 shrink-0 text-teal-700" />
          <span>Please wait until you are called.</span>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Keep this reference number ready in case office staff ask to verify your slip.
        </p>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <Link
            href="/submit"
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            <PlusCircle className="h-4 w-4" />
            Submit another customer
          </Link>
        </div>
      </div>
    </main>
  );
}

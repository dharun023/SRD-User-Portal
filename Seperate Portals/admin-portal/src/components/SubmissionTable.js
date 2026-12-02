'use client';

import Link from 'next/link';
import { Image as ImageIcon, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import StatusBadge from './StatusBadge.js';

function formatTimestamp(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatAgeOrDob(row) {
  if (row.age !== null && row.age !== undefined) {
    return `${row.age} yrs`;
  }
  if (row.date_of_birth) {
    return new Date(row.date_of_birth).toISOString().slice(0, 10);
  }
  return '—';
}

export default function SubmissionTable({
  items,
  loading,
  pagination,
  onPageChange,
}) {
  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading submissions...
      </div>
    );
  }

  if (!items || items.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-sm font-semibold text-slate-800">No submissions found</p>
        <p className="mt-1 text-xs text-slate-500">
          Try clearing your search or selecting a different status or date filter.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Reference</th>
              <th className="px-4 py-3">Submitted</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Age / DOB</th>
              <th className="px-4 py-3">Gender</th>
              <th className="px-4 py-3">Mobile</th>
              <th className="px-4 py-3">Slip</th>
              <th className="px-4 py-3">Service</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {items.map((row) => (
              <tr key={row.id} className="transition hover:bg-slate-50/80">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-slate-900">
                  {row.reference_number}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                  {formatTimestamp(row.created_at)}
                </td>
                <td className="px-4 py-3 font-semibold text-slate-900">
                  {row.full_name}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                  {formatAgeOrDob(row)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                  {row.gender}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-700">
                  {row.mobile_number}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  {row.has_slip_image ? (
                    <Link
                      href={`/submissions/${row.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-teal-700" />
                      <span>
                        {row.slip_file_count > 1
                          ? `${row.slip_file_count} images`
                          : 'Preview'}
                      </span>
                    </Link>
                  ) : (
                    <span className="text-xs text-slate-400">None</span>
                  )}
                </td>
                <td className="max-w-[160px] truncate px-4 py-3 text-xs text-slate-600">
                  {row.service_name || <span className="text-slate-400">Unassigned</span>}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge status={row.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <Link
                    href={`/submissions/${row.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
                  >
                    View details
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="divide-y divide-slate-100 md:hidden">
        {items.map((row) => (
          <Link
            key={row.id}
            href={`/submissions/${row.id}`}
            className="block p-4 transition hover:bg-slate-50"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-bold text-slate-500">
                  {row.reference_number}
                </p>
                <p className="mt-0.5 text-base font-bold text-slate-900">
                  {row.full_name}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {formatAgeOrDob(row)} · {row.gender} · {row.mobile_number}
                </p>
              </div>
              <StatusBadge status={row.status} />
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500">
              <span>{formatTimestamp(row.created_at)}</span>
              <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                View details <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </Link>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
        <span>
          Page <strong>{pagination.page}</strong> of{' '}
          <strong>{pagination.totalPages}</strong> ({pagination.totalCount} records)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => onPageChange(pagination.page - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => onPageChange(pagination.page + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

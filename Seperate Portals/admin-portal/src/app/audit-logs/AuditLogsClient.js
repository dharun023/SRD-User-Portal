'use client';

import { useCallback, useEffect, useState } from 'react';
import { Search, Trash2, ChevronLeft, ChevronRight, ShieldAlert } from 'lucide-react';

export default function AuditLogsClient() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalCount: 0 });
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [cleanupMsg, setCleanupMsg] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '30' });
      if (q.trim()) params.set('q', q.trim());
      if (action) params.set('action', action);

      const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok) {
        setItems(data.items || []);
        setPagination(data.pagination);
      }
    } finally {
      setLoading(false);
    }
  }, [q, action, page]);

  useEffect(() => {
    const timer = setTimeout(loadLogs, 180);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  async function handleCleanupAbandoned() {
    setCleanupMsg('');
    const res = await fetch('/api/admin/uploads/cleanup', { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setCleanupMsg(`Cleaned ${data.cleanedCount} expired abandoned upload(s).`);
      loadLogs();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <ShieldAlert className="h-6 w-6 text-teal-700" />
            Immutable Audit Logs
          </h1>
          <p className="text-sm text-slate-600">
            Append-only accountability trail of submissions, image views, edits, exports, and staff actions.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCleanupAbandoned}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clean abandoned uploads
        </button>
      </div>

      {cleanupMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {cleanupMsg}
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search username, reference number, action, or details..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
        >
          <option value="">All actions</option>
          <option value="SUBMISSION_CREATED">SUBMISSION_CREATED</option>
          <option value="SUBMISSION_VIEWED">SUBMISSION_VIEWED</option>
          <option value="SLIP_IMAGE_VIEWED">SLIP_IMAGE_VIEWED</option>
          <option value="SUBMISSION_UPDATED">SUBMISSION_UPDATED</option>
          <option value="SUBMISSION_STATUS_CHANGED">SUBMISSION_STATUS_CHANGED</option>
          <option value="SUBMISSIONS_EXPORTED">SUBMISSIONS_EXPORTED</option>
          <option value="SUBMISSION_ARCHIVED">SUBMISSION_ARCHIVED</option>
          <option value="STAFF_LOGIN">STAFF_LOGIN</option>
          <option value="STAFF_ACCOUNT_CREATED">STAFF_ACCOUNT_CREATED</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Staff</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Loading audit logs...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No matching audit events.
                  </td>
                </tr>
              ) : (
                items.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-slate-900">
                      {log.action}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {log.staff_username ? `@${log.staff_username}` : 'Public'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-teal-700">
                      {log.reference_number || '—'}
                    </td>
                    <td className="max-w-md truncate px-4 py-3 font-mono text-[11px] text-slate-600">
                      {JSON.stringify(log.details)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <span>
            Page <strong>{pagination.page}</strong> of{' '}
            <strong>{pagination.totalPages}</strong> ({pagination.totalCount} events)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

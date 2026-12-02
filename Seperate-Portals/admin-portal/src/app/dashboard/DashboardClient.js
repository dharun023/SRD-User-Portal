'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Download,
  RefreshCw,
  FileSpreadsheet,
  Calendar,
} from 'lucide-react';
import SubmissionTable from '@/components/SubmissionTable.js';

const STATUS_TABS = [
  { label: 'All statuses', value: '' },
  { label: 'New', value: 'New' },
  { label: 'Verified', value: 'Verified' },
  { label: 'In Progress', value: 'In Progress' },
  { label: 'Completed', value: 'Completed' },
  { label: 'Issue', value: 'Issue / Needs Attention' },
];

export default function DashboardClient() {
  const [counts, setCounts] = useState({
    total: 0,
    new: 0,
    verified: 0,
    inProgress: 0,
    completed: 0,
    issues: 0,
    today: 0,
  });
  const [dailySeries, setDailySeries] = useState([]);

  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 20,
    totalCount: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboardStats = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/dashboard', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setCounts(data.counts);
        setDailySeries(data.dailySeries || []);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '20',
      });
      if (q.trim()) params.set('q', q.trim());
      if (status) params.set('status', status);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const res = await fetch(`/api/admin/submissions?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load submissions.');
      }

      setItems(data.items || []);
      setPagination(data.pagination);
    } catch (err) {
      setError(err.message || 'Unable to load submissions.');
    } finally {
      setLoading(false);
    }
  }, [q, status, dateFrom, dateTo, page]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/dashboard', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setCounts(data.counts);
          setDailySeries(data.dailySeries || []);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSubmissions();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadSubmissions]);

  function buildExportUrl(format) {
    const params = new URLSearchParams({ format });
    if (q.trim()) params.set('q', q.trim());
    if (status) params.set('status', status);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    return `/api/admin/submissions/export?${params.toString()}`;
  }

  function applyTodayFilter() {
    const today = new Date().toISOString().slice(0, 10);
    setDateFrom(today);
    setDateTo(today);
    setPage(1);
  }

  function clearFilters() {
    setQ('');
    setStatus('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  const maxDaily = Math.max(1, ...dailySeries.map((d) => d.count));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            SRD Administration
          </h1>
          <p className="text-sm text-slate-600">
            Review incoming customer slips, verify details, and track request status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              loadDashboardStats();
              loadSubmissions();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <a
            href={buildExportUrl('csv')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
          <a
            href={buildExportUrl('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel
          </a>
        </div>
      </div>

      {/* Live Statistics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Total submissions" value={counts.total} sub={`${counts.today} today`} />
        <StatCard label="New" value={counts.new} tone="sky" />
        <StatCard label="Verified" value={counts.verified} tone="emerald" />
        <StatCard label="In Progress" value={counts.inProgress} tone="amber" />
        <StatCard label="Completed" value={counts.completed} tone="teal" />
        <StatCard label="Issues" value={counts.issues} tone="rose" />
      </div>

      {/* 7-day volume bar */}
      {dailySeries.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Last 7 days submissions
            </p>
            <span className="text-xs text-slate-500">Today: {counts.today}</span>
          </div>
          <div className="grid grid-cols-7 items-end gap-2 pt-2">
            {dailySeries.map((day) => {
              const heightPct = Math.max(8, Math.round((day.count / maxDaily) * 100));
              return (
                <div key={day.date} className="flex flex-col items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-700">
                    {day.count}
                  </span>
                  <div className="flex h-14 w-full items-end rounded-lg bg-slate-100 p-1">
                    <div
                      className="w-full rounded-md bg-teal-600 transition-all"
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-500">{day.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search reference (SRD-...), customer name, mobile, slip # or service..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter from date"
                className="text-xs text-slate-700 focus:outline-none"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter to date"
                className="text-xs text-slate-700 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={applyTodayFilter}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Today
            </button>
            {(q || status || dateFrom || dateTo) && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-xl px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Status pills */}
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = status === tab.value;
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => {
                  setStatus(tab.value);
                  setPage(1);
                }}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Submission table */}
      <SubmissionTable
        items={items}
        loading={loading}
        pagination={pagination}
        onPageChange={(nextPage) => setPage(nextPage)}
      />
    </div>
  );
}

function StatCard({ label, value, sub = '', tone = 'slate' }) {
  const toneClasses = {
    slate: 'border-slate-200 text-slate-900',
    sky: 'border-sky-200/80 text-sky-900',
    emerald: 'border-emerald-200/80 text-emerald-900',
    amber: 'border-amber-200/80 text-amber-900',
    teal: 'border-teal-200/80 text-teal-900',
    rose: 'border-rose-200/80 text-rose-900',
  };

  return (
    <div
      className={`rounded-2xl border bg-white p-4 shadow-2xs ${
        toneClasses[tone] || toneClasses.slate
      }`}
    >
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1.5 text-2xl font-bold tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-slate-500">{sub}</p>}
    </div>
  );
}

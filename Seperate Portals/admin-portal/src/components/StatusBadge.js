'use client';

const STATUS_STYLES = {
  New: 'bg-sky-50 text-sky-700 ring-sky-200',
  Verified: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'In Progress': 'bg-amber-50 text-amber-800 ring-amber-200',
  Completed: 'bg-teal-50 text-teal-800 ring-teal-200',
  'Issue / Needs Attention': 'bg-rose-50 text-rose-700 ring-rose-200',
};

const DOT_STYLES = {
  New: 'bg-sky-500',
  Verified: 'bg-emerald-500',
  'In Progress': 'bg-amber-500',
  Completed: 'bg-teal-600',
  'Issue / Needs Attention': 'bg-rose-500',
};

export default function StatusBadge({ status }) {
  const pillClass =
    STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-200';
  const dotClass = DOT_STYLES[status] || 'bg-slate-400';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${pillClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
      {status}
    </span>
  );
}

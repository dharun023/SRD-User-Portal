'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  QrCode,
  ShieldAlert,
  Users,
  LogOut,
  ExternalLink,
  Menu,
  X,
  FileCheck2,
} from 'lucide-react';

const PATIENT_PORTAL_URL =
  process.env.NEXT_PUBLIC_PATIENT_PORTAL_URL || 'http://localhost:3000/submit';

export default function AdminSidebar({ user }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = [
    {
      href: '/dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      adminOnly: false,
    },
    {
      href: '/qr',
      label: 'QR Code & Print',
      icon: QrCode,
      adminOnly: false,
    },
    {
      href: '/audit-logs',
      label: 'Audit Logs',
      icon: ShieldAlert,
      adminOnly: true,
    },
    {
      href: '/staff',
      label: 'Staff Accounts',
      icon: Users,
      adminOnly: true,
    },
  ].filter((item) => !item.adminOnly || user?.role === 'Admin');

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch('/api/admin/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-900 text-slate-100">
      <div>
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
            <FileCheck2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">SRD Admin</p>
            <p className="text-[11px] text-slate-400">Slip & Intake Desk</p>
          </div>
        </div>

        <nav className="space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-teal-600/20 text-teal-300 ring-1 ring-inset ring-teal-500/30'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="my-3 border-t border-slate-800 pt-3">
            <a
              href={PATIENT_PORTAL_URL}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
            >
              <span>Patient Slip Portal</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </nav>
      </div>

      <div className="border-t border-slate-800 p-4">
        <div className="mb-3 rounded-xl bg-slate-800/70 px-3 py-2.5">
          <p className="truncate text-sm font-semibold text-white">
            {user?.fullName || user?.username}
          </p>
          <p className="text-xs text-slate-400">
            @{user?.username} ·{' '}
            <span className="font-semibold text-teal-400">{user?.role}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{loggingOut ? 'Signing out...' : 'Sign out'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white lg:hidden print:hidden">
        <div className="flex items-center gap-2">
          <FileCheck2 className="h-5 w-5 text-teal-400" />
          <span className="text-sm font-bold">SRD Administration</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden print:hidden">
          <div className="w-64 shadow-xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col print:hidden">
        {sidebarContent}
      </aside>
    </>
  );
}

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  MessageSquare,
  Kanban,
  Megaphone,
  Settings,
  Plus,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { TenantProvider, useTenant } from '@/context/TenantContext';
import { KonektaLogo } from '@/components/KonektaLogo';
import { createClient } from '@/lib/supabase/client';

function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const { tenant, role, workspaces, switchWorkspace, userEmail, loading } = useTenant();

  if (loading || !tenant) {
    return (
      <div className="min-h-screen bg-[#0B0D11] flex items-center justify-center text-xs text-slate-400">
        Memuat konteks workspace & kebijakan RLS...
      </div>
    );
  }

  const navItems = [
    { href: '/dashboard', label: 'Overview & SLA', icon: LayoutDashboard },
    { href: '/dashboard/inbox', label: 'Omnichannel Inbox', icon: MessageSquare },
    { href: '/dashboard/crm', label: 'Kanban Sales CRM', icon: Kanban },
    { href: '/dashboard/broadcast', label: 'WA Broadcast', icon: Megaphone },
    { href: '/dashboard/settings', label: 'Settings & Billing', icon: Settings },
  ];

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  return (
    <div className="min-h-screen bg-[#0B0D11] text-slate-100 flex flex-col md:flex-row">
      <aside className="w-full md:w-60 bg-[#13161C] border-b md:border-b-0 md:border-r border-white/10 flex flex-col justify-between shrink-0">
        <div className="p-4 space-y-5">
          <div className="flex items-center justify-between">
            <KonektaLogo size={32} />
            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-white/5 text-slate-300 border border-white/10">
              {tenant.plan_tier}
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Active Workspace
            </label>
            <select
              value={tenant.id}
              onChange={(e) => {
                if (e.target.value === '__NEW__') {
                  router.push('/onboarding');
                } else {
                  switchWorkspace(e.target.value);
                }
              }}
              className="w-full px-2.5 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs font-medium text-white focus:outline-none focus:border-red-500"
            >
              {workspaces.map((w) => (
                <option key={w.tenant.id} value={w.tenant.id}>
                  {w.tenant.name} ({w.role})
                </option>
              ))}
              <option value="__NEW__">+ Create New Workspace</option>
            </select>
          </div>

          <nav className="flex md:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                    active
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden md:block p-4 border-t border-white/10 space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="truncate">{userEmail}</span>
            <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" /> {role}
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => router.push('/onboarding')}
              className="flex-1 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Workspace
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-300"
              title="Keluar"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 flex flex-col">{children}</main>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <TenantProvider>
      <DashboardShell>{children}</DashboardShell>
    </TenantProvider>
  );
}

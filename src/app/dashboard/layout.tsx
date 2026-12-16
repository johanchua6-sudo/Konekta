'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BarChart3, ChevronDown, Kanban, LogOut, Megaphone, MessagesSquare, Plus, Settings } from 'lucide-react';
import { TenantProvider, useTenant } from '@/context/TenantContext';
import { KonektaLogo } from '@/components/KonektaLogo';
import { createClient } from '@/lib/supabase/client';
import { useActiveBox } from '@/lib/motion';

const NAV_ITEMS = [
  { href: '/dashboard/inbox', label: 'Inbox', icon: MessagesSquare },
  { href: '/dashboard/crm', label: 'Sales CRM', icon: Kanban },
  { href: '/dashboard/broadcast', label: 'Kontak & broadcast', icon: Megaphone },
  { href: '/dashboard', label: 'Analitik', icon: BarChart3 },
  { href: '/dashboard/settings', label: 'Pengaturan', icon: Settings },
];

/** Menu row where the active surface and the red cut glide to the selected page. */
function NavRow({ pathname, unread, className }: { pathname: string; unread: number; className: string }) {
  const { ref, box } = useActiveBox<HTMLElement>('[aria-current]', pathname);

  return (
    <nav ref={ref} aria-label="Navigasi utama" className={`relative w-max gap-1 ${className}`}>
      {box && (
        <>
          <span
            aria-hidden="true"
            className="glide absolute inset-0 bg-nav-raised"
            style={{ clipPath: `inset(0 ${box.right}px 0 ${box.left}px round 8px)` }}
          />
          <span aria-hidden="true" className="glide pointer-events-none absolute bottom-0 left-0" style={{ transform: `translateX(${box.center - 10}px)` }}>
            <span className="block h-1 w-5 -skew-x-[18deg] bg-brand" />
          </span>
        </>
      )}
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`relative flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium transition-colors duration-150 ${
              active ? 'text-white' : 'text-nav-muted hover:text-white'
            }`}
          >
            <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
            {label}
            {href === '/dashboard/inbox' && unread > 0 && (
              <span key={unread} className="anim-pop rounded bg-brand px-1.5 text-xs font-medium tabular-nums leading-5 text-white">
                {unread}
                <span className="sr-only"> pesan belum dibaca</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const { tenant, role, workspaces, switchWorkspace, userEmail } = useTenant();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const tenantId = tenant?.id;

  // Keep the active item visible in the horizontally scrolling mobile menu.
  useEffect(() => {
    document
      .querySelector('#mobile-nav [aria-current]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [pathname, tenantId]);

  const loadUnread = useCallback(async () => {
    if (!tenantId) return;
    const { data } = await supabase
      .from('conversations')
      .select('unread_count')
      .eq('tenant_id', tenantId)
      .gt('unread_count', 0);
    setUnread((data || []).reduce((sum, row) => sum + row.unread_count, 0));
  }, [supabase, tenantId]);

  useEffect(() => {
    if (!tenantId) return;
    loadUnread();
    const channel = supabase
      .channel(`tenant-nav-${tenantId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations', filter: `tenant_id=eq.${tenantId}` },
        () => loadUnread()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadUnread, supabase, tenantId]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  if (!tenant) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-[13px] text-ink-2">
        <KonektaLogo size={40} showWordmark={false} />
        Memuat workspace
      </div>
    );
  }

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  return (
    <div className="flex h-dvh flex-col">
      <header className="z-30 shrink-0 bg-nav text-white">
        <div className="flex h-14 items-center justify-between gap-4 px-4 md:px-6">
          <Link href="/dashboard/inbox" aria-label="Konekta, buka inbox">
            <KonektaLogo on="dark" />
          </Link>

          <NavRow pathname={pathname} unread={unread} className="hidden lg:flex" />

          <div className="relative min-w-0">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="true"
              onClick={() => setMenuOpen(!menuOpen)}
              className="flex h-9 max-w-[176px] items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors duration-150 hover:bg-white/5"
            >
              <span className="truncate">{tenant.name}</span>
              <ChevronDown size={16} strokeWidth={1.5} className="shrink-0 text-nav-muted" aria-hidden="true" />
            </button>

            {menuOpen && (
              <>
                <button type="button" aria-label="Tutup menu" tabIndex={-1} onClick={() => setMenuOpen(false)} className="fixed inset-0 z-40 cursor-default" />
                <div className="anim-pop absolute right-0 top-11 z-50 w-72 origin-top-right rounded-xl border border-line bg-white p-2 text-ink shadow-float">
                  <div className="px-2 pb-2 pt-1">
                    <div className="truncate text-[13px] font-medium">{userEmail}</div>
                    <div className="mt-0.5 text-xs capitalize text-ink-3">
                      {role}, paket {tenant.plan_tier}
                    </div>
                  </div>
                  <div className="border-t border-line py-2">
                    <div className="px-2 pb-1 text-xs text-ink-3">Workspace</div>
                    <div className="max-h-56 overflow-y-auto">
                      {workspaces.map((w) => (
                        <button
                          key={w.tenant.id}
                          type="button"
                          onClick={() => {
                            switchWorkspace(w.tenant.id);
                            setMenuOpen(false);
                          }}
                          className={`flex h-9 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-[13px] hover:bg-raised ${
                            w.tenant.id === tenant.id ? 'bg-raised font-medium' : 'text-ink-2'
                          }`}
                        >
                          <span className="truncate">{w.tenant.name}</span>
                          <span className="text-xs font-normal capitalize text-ink-3">{w.role}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="border-t border-line pt-2">
                    <Link href="/onboarding" className="flex h-9 items-center gap-2 rounded-lg px-2 text-[13px] text-ink-2 hover:bg-raised hover:text-ink">
                      <Plus size={16} strokeWidth={1.5} aria-hidden="true" /> Workspace baru
                    </Link>
                    <button type="button" onClick={handleLogout} className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-[13px] text-ink-2 hover:bg-raised hover:text-ink">
                      <LogOut size={16} strokeWidth={1.5} aria-hidden="true" /> Keluar
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
        <div id="mobile-nav" className="overflow-x-auto border-t border-white/10 px-2 py-2 lg:hidden">
          <NavRow pathname={pathname} unread={unread} className="flex" />
        </div>
      </header>

      {/* The key restarts the entrance and the scroll position on every page. */}
      <main key={`${tenant.id}${pathname}`} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {children}
      </main>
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

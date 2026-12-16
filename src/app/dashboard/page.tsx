'use client';

import React, { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useTenant } from '@/context/TenantContext';
import { useMembers } from '@/lib/use-members';
import { CHANNELS, STAGES, formatIdr, formatIdrShort, isOpenStage } from '@/lib/crm';
import { ChannelLabel, Notice, PageHeader, Stat } from '@/components/ui';

interface ConversationRow {
  status: string;
  channel_type: string;
  sla_deadline: string | null;
  assigned_to: string | null;
}

interface DealRow {
  value: number;
  stage: string;
  assigned_to: string | null;
}

const SUBSCRIPTION_LABELS: Record<string, string> = {
  trialing: 'masa trial',
  active: 'aktif',
  past_due: 'menunggu pembayaran',
  canceled: 'berhenti',
};

export default function AnalyticsPage() {
  const [supabase] = useState(() => createClient());
  const { tenant } = useTenant();
  const members = useMembers(tenant?.id);

  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [deals, setDeals] = useState<DealRow[]>([]);
  const [contactCount, setContactCount] = useState(0);
  const [loadedAt, setLoadedAt] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!tenant) return;
    let cancelled = false;
    Promise.all([
      supabase.from('conversations').select('status, channel_type, sla_deadline, assigned_to').eq('tenant_id', tenant.id),
      supabase.from('deals').select('value, stage, assigned_to').eq('tenant_id', tenant.id),
      supabase.from('contacts').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id),
    ]).then(([conversationResult, dealResult, contactResult]) => {
      if (cancelled) return;
      const failed = conversationResult.error || dealResult.error || contactResult.error;
      if (failed) setError(`Sebagian data gagal dimuat: ${failed.message}`);
      setConversations(conversationResult.data || []);
      setDeals((dealResult.data || []).map((d) => ({ ...d, value: Number(d.value) || 0 })));
      setContactCount(contactResult.count || 0);
      setLoadedAt(Date.now());
    });
    return () => {
      cancelled = true;
    };
  }, [supabase, tenant]);

  const sum = (rows: DealRow[]) => rows.reduce((total, d) => total + d.value, 0);
  const openChats = conversations.filter((c) => c.status !== 'resolved');
  const lateChats = openChats.filter((c) => c.sla_deadline && new Date(c.sla_deadline).getTime() < loadedAt);
  const openDeals = deals.filter((d) => isOpenStage(d.stage));
  const wonDeals = deals.filter((d) => d.stage === 'closed_won');

  const stages = STAGES.map((s) => {
    const rows = deals.filter((d) => d.stage === s.id);
    return { ...s, count: rows.length, total: sum(rows) };
  });
  const maxStage = Math.max(...stages.map((s) => s.total), 1);
  const topOpen = stages.filter((s) => isOpenStage(s.id) && s.total > 0).sort((a, b) => b.total - a.total)[0];

  const channels = CHANNELS.map((c) => ({ ...c, count: conversations.filter((x) => x.channel_type === c.id).length })).sort(
    (a, b) => b.count - a.count
  );

  const team = [...members.map((m) => ({ id: m.id as string | null, name: m.name })), { id: null, name: 'Belum ditugaskan' }].map((m) => ({
    ...m,
    chats: openChats.filter((c) => c.assigned_to === m.id).length,
    deals: openDeals.filter((d) => d.assigned_to === m.id).length,
    value: sum(openDeals.filter((d) => d.assigned_to === m.id)),
  }));

  return (
    <div className="stagger space-y-5 p-4 md:p-6">
      <PageHeader
        title="Analitik"
        note={
          <>
            {tenant?.name}, paket <span className="capitalize">{tenant?.plan_tier}</span> {SUBSCRIPTION_LABELS[tenant?.subscription_status || ''] || ''}
          </>
        }
      />

      {error && (
        <Notice tone="error" onClose={() => setError('')}>
          {error}
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Percakapan aktif" value={openChats.length} note={`${contactCount} kontak tersimpan`} />
        <Stat
          label="Lewat batas balas"
          value={lateChats.length}
          note={openChats.length ? `Dari ${openChats.length} percakapan aktif` : 'Tidak ada percakapan aktif'}
        />
        <Stat label="Pipeline aktif" value={sum(openDeals)} format={formatIdr} note={`${openDeals.length} prospek berjalan`} />
        <Stat label="Deal menang" value={sum(wonDeals)} format={formatIdr} note={`${wonDeals.length} deal`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card flex flex-col p-5 lg:col-span-2">
          <h2 className="text-base font-semibold">Nilai pipeline per tahap</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            {topOpen ? `Nilai terbesar yang masih berjalan ada di tahap ${topOpen.label}` : 'Belum ada deal yang berjalan'}
          </p>
          <ul className="mt-6 grid h-64 grid-cols-6 gap-2 border-b border-line sm:gap-4">
            {stages.map((s, i) => (
              <li
                key={s.id}
                tabIndex={0}
                aria-label={`${s.label}: ${formatIdr(s.total)} dari ${s.count} deal`}
                className="group relative flex h-full flex-col items-center justify-end rounded-t-lg focus-visible:outline-offset-0"
              >
                <span className="pointer-events-none absolute inset-x-0 -top-2 z-10 mx-auto w-max max-w-[160px] rounded-lg bg-nav px-3 py-2 text-center text-xs leading-4 text-white opacity-0 shadow-float transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                  {formatIdr(s.total)}
                  <span className="block text-nav-muted">{s.count} deal</span>
                </span>
                <span key={`label-${loadedAt}`} className="anim-fade mb-2 whitespace-nowrap text-[11px] tabular-nums text-ink-2 sm:text-xs">{s.total ? formatIdrShort(s.total) : '0'}</span>
                <span
                  key={`bar-${loadedAt}`}
                  className={`anim-grow-y w-full max-w-14 rounded-t transition-opacity duration-150 group-hover:opacity-80 ${
                    s.id === topOpen?.id ? 'bg-brand' : 'bg-[#aab1bd]'
                  }`}
                  style={{ height: `${(s.total / maxStage) * 80}%`, minHeight: s.total ? 4 : 0, animationDelay: `${i * 50}ms` }}
                />
              </li>
            ))}
          </ul>
          <div aria-hidden="true" className="mt-2 grid grid-cols-6 gap-2 text-center text-[11px] leading-4 text-ink-3 sm:gap-4 sm:text-xs">
            {stages.map((s) => (
              <span key={s.id} className="truncate sm:whitespace-normal" title={s.label}>
                {s.label}
              </span>
            ))}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-base font-semibold">Asal percakapan</h2>
          <p className="mt-1 text-[13px] text-ink-2">{conversations.length} percakapan</p>
          <ul className="mt-6 space-y-5">
            {channels.map((c) => {
              const share = conversations.length ? Math.round((c.count / conversations.length) * 100) : 0;
              return (
                <li key={c.id}>
                  <div className="flex items-center justify-between">
                    <ChannelLabel channel={c.id} />
                    <span className="text-xs tabular-nums text-ink-3">
                      <span className="font-medium text-ink">{c.count}</span> ({share}%)
                    </span>
                  </div>
                  <div className="mt-2 h-1 rounded bg-raised">
                    <div key={loadedAt} className="anim-grow-x h-full rounded bg-ink" style={{ width: `${share}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className="card overflow-hidden">
        <h2 className="border-b border-line p-4 text-base font-semibold">Beban kerja tim</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-line">
              <tr>
                <th className="th">Anggota</th>
                <th className="th text-right">Percakapan aktif</th>
                <th className="th text-right">Deal berjalan</th>
                <th className="th text-right">Nilai deal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {team.map((m) => (
                <tr key={m.id || 'none'}>
                  <td className={`td ${m.id ? 'font-medium text-ink' : ''}`}>{m.name}</td>
                  <td className="td text-right tabular-nums">{m.chats}</td>
                  <td className="td text-right tabular-nums">{m.deals}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{formatIdr(m.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

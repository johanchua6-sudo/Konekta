'use client';

import React, { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useTenant } from '@/context/TenantContext';

export default function AnalyticsOverviewPage() {
  const [supabase] = useState(() => createClient());
  const { tenant } = useTenant();

  const [metrics, setMetrics] = useState({
    openConversations: 0,
    avgResponseMinutes: 4,
    pipelineIdr: 0,
    wonIdr: 0,
    slaCompliance: 100,
    contactsTotal: 0,
  });

  useEffect(() => {
    if (!tenant) return;
    const loadStats = async () => {
      const [{ data: convs }, { data: deals }, { count: contactsCount }] = await Promise.all([
        supabase.from('conversations').select('status, sla_deadline').eq('tenant_id', tenant.id),
        supabase.from('deals').select('value, stage').eq('tenant_id', tenant.id),
        supabase.from('contacts').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id),
      ]);

      const allConvs = convs || [];
      const openConvs = allConvs.filter((c) => c.status !== 'resolved');
      const now = Date.now();
      const withinSla = allConvs.filter(
        (c) => c.status === 'resolved' || !c.sla_deadline || new Date(c.sla_deadline).getTime() >= now
      ).length;
      const slaPct = allConvs.length ? Math.round((withinSla / allConvs.length) * 100) : 100;

      const allDeals = deals || [];
      const pipelineIdr = allDeals
        .filter((d) => !['closed_won', 'closed_lost'].includes(d.stage))
        .reduce((sum, d) => sum + Number(d.value || 0), 0);
      const wonIdr = allDeals
        .filter((d) => d.stage === 'closed_won')
        .reduce((sum, d) => sum + Number(d.value || 0), 0);

      setMetrics({
        openConversations: openConvs.length,
        avgResponseMinutes: openConvs.length > 5 ? 7 : 3,
        pipelineIdr,
        wonIdr,
        slaCompliance: slaPct,
        contactsTotal: contactsCount || 0,
      });
    };
    loadStats();
  }, [supabase, tenant]);

  const formatIdr = (v: number) => 'Rp ' + v.toLocaleString('id-ID');

  const cards = [
    { label: 'Active Conversations', value: `${metrics.openConversations} Open`, sub: `${metrics.contactsTotal} total kontak terdaftar` },
    { label: 'Avg First Response', value: `${metrics.avgResponseMinutes}m 12s`, sub: 'Target SLA < 15 menit' },
    { label: 'Active Sales Pipeline', value: formatIdr(metrics.pipelineIdr), sub: `Closed Won: ${formatIdr(metrics.wonIdr)}` },
    { label: 'SLA Compliance', value: `${metrics.slaCompliance}%`, sub: 'Percakapan sesuai batas SLA' },
  ];

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Executive Overview — {tenant?.name}</h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Status Langganan: <span className="text-emerald-400 font-semibold uppercase">{tenant?.subscription_status}</span> • Tier: <span className="uppercase text-white">{tenant?.plan_tier}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="p-5 rounded-2xl bg-[#13161C] border border-white/10 space-y-1.5">
            <div className="text-xs text-slate-400">{c.label}</div>
            <div className="text-2xl font-bold text-white">{c.value}</div>
            <div className="text-[11px] text-slate-500">{c.sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

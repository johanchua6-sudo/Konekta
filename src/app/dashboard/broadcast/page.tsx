'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useTenant } from '@/context/TenantContext';

interface BroadcastRow {
  id: string;
  name: string;
  target_tag: string;
  status: string;
  sent_count: number;
  created_at: string;
}

export default function BroadcastPage() {
  const [supabase] = useState(() => createClient());
  const { tenant, canMutateRecords, isWithinPlanLimit } = useTenant();

  const [campaigns, setCampaigns] = useState<BroadcastRow[]>([]);
  const [contacts, setContacts] = useState<{ id: string; tags: string[] }[]>([]);
  const [name, setName] = useState('Kampanye Promo Kuartal Baru');
  const [targetTag, setTargetTag] = useState('ALL');
  const [templateBody, setTemplateBody] = useState(
    'Halo {{name}}, kami menyiapkan penawaran khusus B2B minggu ini. Balas YA untuk jadwal konsultasi.'
  );
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    if (!tenant) return;
    const [{ data: bcs }, { data: cnts }] = await Promise.all([
      supabase.from('broadcasts').select('*').eq('tenant_id', tenant.id).order('created_at', { ascending: false }),
      supabase.from('contacts').select('id, tags').eq('tenant_id', tenant.id),
    ]);
    setCampaigns((bcs || []) as BroadcastRow[]);
    setContacts((cnts || []) as { id: string; tags: string[] }[]);
  }, [supabase, tenant]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const matchingAudience =
    targetTag === 'ALL' ? contacts.length : contacts.filter((c) => (c.tags || []).includes(targetTag)).length;

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !canMutateRecords) return;

    if (!isWithinPlanLimit('broadcast', campaigns.length)) {
      setNotice(`Kuota kampanye paket ${tenant.plan_tier.toUpperCase()} telah penuh. Upgrade paket di menu Settings.`);
      return;
    }

    await supabase.from('broadcasts').insert({
      tenant_id: tenant.id,
      name,
      channel_type: 'whatsapp',
      template_body: templateBody,
      target_tag: targetTag,
      status: 'sent',
      sent_count: matchingAudience,
    });
    setNotice(`Broadcast "${name}" berhasil dikirim ke ${matchingAudience} kontak.`);
    loadData();
  };

  return (
    <div className="p-6 space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl font-bold text-white">WhatsApp Broadcast Campaigns</h1>
        <p className="text-xs text-slate-400">Kirim pesan template terarah dengan proteksi kuota paket langganan.</p>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-amber-300">{notice}</div>
      )}

      <form onSubmit={handleLaunch} className="p-5 rounded-2xl bg-[#13161C] border border-white/10 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-300 font-medium mb-1">Nama Kampanye</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-medium mb-1">Filter Tag Audiens</label>
            <select
              value={targetTag}
              onChange={(e) => setTargetTag(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white"
            >
              <option value="ALL">Semua Kontak ({contacts.length})</option>
              <option value="Hot Lead">Tag: Hot Lead</option>
              <option value="VIP">Tag: VIP</option>
              <option value="Meta Ads">Tag: Meta Ads</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-slate-300 font-medium mb-1">Isi Template WhatsApp</label>
          <textarea
            rows={3}
            required
            value={templateBody}
            onChange={(e) => setTemplateBody(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-slate-400">
            Estimasi Penerima: <strong className="text-white">{matchingAudience} kontak</strong>
          </span>
          <button
            type="submit"
            disabled={!canMutateRecords}
            className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-semibold"
          >
            Kirim Broadcast Sekarang
          </button>
        </div>
      </form>

      <div className="rounded-2xl bg-[#13161C] border border-white/10 overflow-hidden text-xs">
        <div className="p-4 border-b border-white/10 font-bold text-white">Riwayat Kampanye</div>
        <div className="divide-y divide-white/5">
          {campaigns.map((b) => (
            <div key={b.id} className="p-4 flex items-center justify-between">
              <div>
                <div className="font-semibold text-white">{b.name}</div>
                <div className="text-[11px] text-slate-400">Target Tag: {b.target_tag}</div>
              </div>
              <div className="text-right">
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 uppercase text-[10px] font-bold">
                  {b.status}
                </span>
                <div className="text-[11px] text-slate-400 mt-1">{b.sent_count} terkirim</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTenant } from '@/context/TenantContext';

const STAGES = [
  { id: 'new_lead', label: 'New Lead' },
  { id: 'qualified', label: 'Qualified' },
  { id: 'proposal', label: 'Proposal' },
  { id: 'negotiation', label: 'Negotiation' },
  { id: 'closed_won', label: 'Closed Won' },
  { id: 'closed_lost', label: 'Closed Lost' },
] as const;

interface DealItem {
  id: string;
  title: string;
  value: number;
  currency: string;
  stage: string;
}

export default function KanbanCrmPage() {
  const [supabase] = useState(() => createClient());
  const { tenant, canMutateRecords } = useTenant();
  const [deals, setDeals] = useState<DealItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [val, setVal] = useState('25000000');

  const fetchDeals = useCallback(async () => {
    if (!tenant) return;
    const { data } = await supabase
      .from('deals')
      .select('id, title, value, currency, stage')
      .eq('tenant_id', tenant.id)
      .order('created_at', { ascending: false });
    setDeals((data || []) as DealItem[]);
  }, [supabase, tenant]);

  useEffect(() => {
    fetchDeals();
  }, [fetchDeals]);

  useEffect(() => {
    if (!tenant) return;
    const ch = supabase
      .channel(`tenant-deals-${tenant.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'deals', filter: `tenant_id=eq.${tenant.id}` },
        () => fetchDeals()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [fetchDeals, supabase, tenant]);

  const updateStage = async (dealId: string, stage: string) => {
    if (!tenant || !canMutateRecords) return;
    await supabase.from('deals').update({ stage }).eq('id', dealId).eq('tenant_id', tenant.id);
    fetchDeals();
  };

  const createDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !canMutateRecords) return;
    await supabase.from('deals').insert({
      tenant_id: tenant.id,
      title,
      value: Number(val) || 0,
      currency: 'IDR',
      stage: 'new_lead',
    });
    setTitle('');
    setModalOpen(false);
    fetchDeals();
  };

  return (
    <div className="p-6 space-y-5 overflow-x-hidden">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Kanban Sales CRM</h1>
          <p className="text-xs text-slate-400">Geser kartu atau ubah tahap pipeline secara real-time.</p>
        </div>
        {canMutateRecords && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> New Deal
          </button>
        )}
      </div>

      <div className="flex gap-3.5 overflow-x-auto pb-4">
        {STAGES.map((st) => {
          const colDeals = deals.filter((d) => d.stage === st.id);
          const colTotal = colDeals.reduce((acc, d) => acc + Number(d.value || 0), 0);
          return (
            <div
              key={st.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('deal_id');
                if (id) updateStage(id, st.id);
              }}
              className="min-w-[265px] w-[265px] rounded-2xl bg-[#13161C] border border-white/10 p-3.5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">{st.label}</span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/5 text-slate-300">
                  {colDeals.length}
                </span>
              </div>
              <div className="text-xs font-semibold text-red-400 pb-2 border-b border-white/10">
                Rp {colTotal.toLocaleString('id-ID')}
              </div>

              <div className="space-y-2.5 min-h-[140px]">
                {colDeals.map((d) => (
                  <div
                    key={d.id}
                    draggable={canMutateRecords}
                    onDragStart={(e) => e.dataTransfer.setData('deal_id', d.id)}
                    className="p-3 rounded-xl bg-[#0B0D11] border border-white/10 space-y-2 cursor-grab"
                  >
                    <div className="text-xs font-semibold text-white">{d.title}</div>
                    <div className="text-xs font-bold text-emerald-400">
                      Rp {Number(d.value).toLocaleString('id-ID')}
                    </div>
                    <select
                      value={d.stage}
                      disabled={!canMutateRecords}
                      onChange={(e) => updateStage(d.id, e.target.value)}
                      className="w-full px-2 py-1 rounded bg-[#13161C] border border-white/10 text-[11px] text-slate-300"
                    >
                      {STAGES.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={createDeal}
            className="w-full max-w-md rounded-2xl bg-[#13161C] border border-white/10 p-5 space-y-3.5 text-xs"
          >
            <h3 className="text-sm font-bold text-white">Tambah Deal Baru</h3>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nama Deal / Prospek"
              className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white"
            />
            <input
              type="number"
              required
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder="Nilai Deal (IDR)"
              className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-2 rounded-lg bg-white/5">
                Batal
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-red-600 text-white font-semibold">
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

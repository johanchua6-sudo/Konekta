'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Download, Plus, Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTenant } from '@/context/TenantContext';
import { useMembers } from '@/lib/use-members';
import { CHANNELS, STAGES, formatIdr, isOpenStage, stageLabel } from '@/lib/crm';
import { downloadCsv } from '@/lib/csv';
import { withViewTransition } from '@/lib/motion';
import { ChannelLabel, Modal, Notice, PageHeader, Segmented, Stat } from '@/components/ui';

interface DealItem {
  id: string;
  title: string;
  value: number;
  stage: string;
  contact_id: string | null;
  assigned_to: string | null;
  contacts: { full_name: string; source_channel: string } | null;
}

interface DealForm {
  id?: string;
  title: string;
  value: string;
  stage: string;
  contact_id: string;
  assigned_to: string;
}

const EMPTY_FORM: DealForm = { title: '', value: '', stage: 'new_lead', contact_id: '', assigned_to: '' };

const VIEWS = [
  { id: 'kanban', label: 'Kanban' },
  { id: 'table', label: 'Tabel' },
] as const;

export default function CrmPage() {
  const [supabase] = useState(() => createClient());
  const { tenant, canMutateRecords, canManageTeam } = useTenant();
  const members = useMembers(tenant?.id);

  const [deals, setDeals] = useState<DealItem[]>([]);
  const [contacts, setContacts] = useState<{ id: string; full_name: string }[]>([]);
  const [view, setView] = useState<'kanban' | 'table'>('kanban');
  const [search, setSearch] = useState('');
  const [picFilter, setPicFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [dropStage, setDropStage] = useState('');
  const [form, setForm] = useState<DealForm | null>(null);
  const [error, setError] = useState('');

  const fetchDeals = useCallback(async () => {
    if (!tenant) return;
    const { data, error: loadError } = await supabase
      .from('deals')
      .select('id, title, value, stage, contact_id, assigned_to, contacts(full_name, source_channel)')
      .eq('tenant_id', tenant.id)
      .order('created_at', { ascending: false });
    if (loadError) setError(`Deal gagal dimuat: ${loadError.message}`);
    setDeals(
      ((data || []) as unknown as DealItem[]).map((d) => ({
        ...d,
        value: Number(d.value) || 0,
        contacts: Array.isArray(d.contacts) ? d.contacts[0] : d.contacts,
      }))
    );
  }, [supabase, tenant]);

  useEffect(() => {
    if (!tenant) return;
    fetchDeals();
    supabase
      .from('contacts')
      .select('id, full_name')
      .eq('tenant_id', tenant.id)
      .order('full_name')
      .then(({ data }) => setContacts(data || []));

    const channel = supabase
      .channel(`tenant-deals-${tenant.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deals', filter: `tenant_id=eq.${tenant.id}` }, () => fetchDeals())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchDeals, supabase, tenant]);

  const memberName = (id: string | null) => members.find((m) => m.id === id)?.name || 'Belum ada PIC';

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return deals.filter((d) => {
      if (picFilter !== 'all' && d.assigned_to !== picFilter) return false;
      if (channelFilter !== 'all' && d.contacts?.source_channel !== channelFilter) return false;
      return !query || `${d.title} ${d.contacts?.full_name || ''}`.toLowerCase().includes(query);
    });
  }, [channelFilter, deals, picFilter, search]);

  const open = visible.filter((d) => isOpenStage(d.stage));
  const won = visible.filter((d) => d.stage === 'closed_won');
  const closedCount = visible.length - open.length;
  const sum = (rows: DealItem[]) => rows.reduce((total, d) => total + d.value, 0);
  const forecast = open.reduce((total, d) => total + (d.value * (STAGES.find((s) => s.id === d.stage)?.probability || 0)) / 100, 0);

  const updateStage = async (dealId: string, stage: string) => {
    if (!tenant || !canMutateRecords) return;
    withViewTransition(() => setDeals((rows) => rows.map((d) => (d.id === dealId ? { ...d, stage } : d))));
    const { error: saveError } = await supabase.from('deals').update({ stage }).eq('id', dealId).eq('tenant_id', tenant.id);
    if (saveError) setError(`Tahap gagal diubah: ${saveError.message}`);
    fetchDeals();
  };

  const saveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !form || !canMutateRecords) return;
    const payload = {
      title: form.title.trim(),
      value: Number(form.value) || 0,
      stage: form.stage,
      contact_id: form.contact_id || null,
      assigned_to: form.assigned_to || null,
    };
    const { error: saveError } = form.id
      ? await supabase.from('deals').update(payload).eq('id', form.id).eq('tenant_id', tenant.id)
      : await supabase.from('deals').insert({ ...payload, tenant_id: tenant.id, currency: 'IDR' });
    setForm(null);
    setError(saveError ? `Deal gagal disimpan: ${saveError.message}` : '');
    fetchDeals();
  };

  const deleteDeal = async () => {
    if (!tenant || !form?.id || !window.confirm(`Hapus deal "${form.title}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    const { error: deleteError } = await supabase.from('deals').delete().eq('id', form.id).eq('tenant_id', tenant.id);
    setForm(null);
    setError(deleteError ? `Deal gagal dihapus: ${deleteError.message}` : '');
    fetchDeals();
  };

  const editDeal = (d: DealItem) =>
    setForm({
      id: d.id,
      title: d.title,
      value: String(d.value),
      stage: d.stage,
      contact_id: d.contact_id || '',
      assigned_to: d.assigned_to || '',
    });

  const exportDeals = () =>
    downloadCsv('konekta-deals.csv', [
      ['Nama deal', 'Pelanggan', 'Nilai (Rp)', 'Tahap', 'Sumber', 'PIC'],
      ...visible.map((d) => [
        d.title,
        d.contacts?.full_name,
        d.value,
        stageLabel(d.stage),
        CHANNELS.find((c) => c.id === d.contacts?.source_channel)?.label,
        memberName(d.assigned_to),
      ]),
    ]);

  return (
    <div className="stagger space-y-5 p-4 md:p-6">
      <PageHeader title="Sales CRM" note="Pantau setiap prospek dari chat pertama sampai closing">
        <Segmented options={VIEWS} value={view} onChange={setView} label="Tampilan" />
        <button type="button" onClick={exportDeals} disabled={visible.length === 0} className="btn-secondary">
          <Download size={16} strokeWidth={1.5} aria-hidden="true" /> Ekspor CSV
        </button>
        {canMutateRecords && (
          <button type="button" onClick={() => setForm(EMPTY_FORM)} className="btn-primary">
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" /> Tambah deal
          </button>
        )}
      </PageHeader>

      {error && (
        <Notice tone="error" onClose={() => setError('')}>
          {error}
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pipeline aktif" value={sum(open)} format={formatIdr} note={`${open.length} prospek berjalan`} />
        <Stat label="Perkiraan closing" value={forecast} format={formatIdr} note="Nilai dikali peluang tiap tahap" />
        <Stat label="Deal menang" value={sum(won)} format={formatIdr} note={`${won.length} deal`} />
        <Stat
          label="Rasio menang"
          value={closedCount ? (won.length / closedCount) * 100 : null}
          format={(v) => `${v}%`}
          note={closedCount ? `Dari ${closedCount} deal yang ditutup` : 'Belum ada deal yang ditutup'}
        />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} strokeWidth={1.5} className="pointer-events-none absolute left-3 top-2.5 text-ink-3" aria-hidden="true" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Cari deal" placeholder="Cari deal atau pelanggan" className="field pl-9" />
        </div>
        <select value={picFilter} onChange={(e) => setPicFilter(e.target.value)} aria-label="Filter PIC" className="field sm:w-44">
          <option value="all">Semua PIC</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)} aria-label="Filter sumber" className="field sm:w-44">
          <option value="all">Semua sumber</option>
          {CHANNELS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {view === 'kanban' ? (
        <div key="kanban" className="-mx-4 flex items-start gap-3 overflow-x-auto px-4 pb-4 md:-mx-6 md:px-6">
          {STAGES.map((stage, index) => {
            const items = visible.filter((d) => d.stage === stage.id);
            const previous = STAGES[index - 1];
            const next = STAGES[index + 1];
            return (
              <section
                key={stage.id}
                aria-label={stage.label}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dropStage !== stage.id) setDropStage(stage.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropStage('');
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropStage('');
                  const id = e.dataTransfer.getData('deal_id');
                  if (id) updateStage(id, stage.id);
                }}
                className={`w-[264px] shrink-0 rounded-xl border p-2 transition-colors duration-150 xl:w-auto xl:min-w-[208px] xl:flex-1 ${
                  dropStage === stage.id ? 'border-ink bg-[#e6e9ee]' : 'border-transparent bg-[#eceef2]'
                }`}
              >
                <div className="px-2 pb-3 pt-1">
                  <div className="flex items-center justify-between text-[13px]">
                    <h2 className="font-medium">{stage.label}</h2>
                    <span className="tabular-nums text-ink-3">{items.length}</span>
                  </div>
                  <div className="mt-1 text-xs tabular-nums text-ink-2">{formatIdr(sum(items))}</div>
                </div>
                <div className="min-h-24 space-y-2">
                  {items.map((d) => (
                    <article
                      key={d.id}
                      style={{ viewTransitionName: `deal-${d.id}` }}
                      draggable={canMutateRecords}
                      onDragStart={(e) => e.dataTransfer.setData('deal_id', d.id)}
                      className={`rounded-lg border border-line bg-white p-3 shadow-card transition-colors duration-150 hover:border-[#cdd1d9] ${
                        canMutateRecords ? 'cursor-grab' : ''
                      }`}
                    >
                      <button type="button" disabled={!canMutateRecords} onClick={() => editDeal(d)} className="block w-full text-left text-[13px] font-medium leading-5 hover:underline disabled:opacity-100">
                        {d.title}
                      </button>
                      <div className="mt-1 text-sm font-semibold tabular-nums">{formatIdr(d.value)}</div>
                      <div className="mt-2 text-xs leading-4 text-ink-2">{d.contacts?.full_name || 'Tanpa kontak'}</div>
                      <div className="mt-1 text-xs leading-4 text-ink-3">{memberName(d.assigned_to)}</div>
                      <div className="mt-3 flex h-7 items-center justify-between border-t border-line pt-2">
                        {d.contact_id ? (
                          <Link href={`/dashboard/inbox?contact=${d.contact_id}`} className="text-xs font-medium text-ink-2 hover:text-ink hover:underline">
                            Buka chat
                          </Link>
                        ) : (
                          <span />
                        )}
                        {canMutateRecords && (
                          <span className="-mr-1 flex">
                            {previous && (
                              <button type="button" onClick={() => updateStage(d.id, previous.id)} aria-label={`Pindahkan ke ${previous.label}`} title={previous.label} className="rounded p-1 text-ink-3 hover:bg-raised hover:text-ink">
                                <ChevronLeft size={16} strokeWidth={1.5} />
                              </button>
                            )}
                            {next && (
                              <button type="button" onClick={() => updateStage(d.id, next.id)} aria-label={`Pindahkan ke ${next.label}`} title={next.label} className="rounded p-1 text-ink-3 hover:bg-raised hover:text-ink">
                                <ChevronRight size={16} strokeWidth={1.5} />
                              </button>
                            )}
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div key="table" className="card overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-line">
              <tr>
                <th className="th">Deal</th>
                <th className="th">Pelanggan</th>
                <th className="th text-right">Nilai</th>
                <th className="th">Tahap</th>
                <th className="th">Sumber</th>
                <th className="th">PIC</th>
                <th className="th" aria-label="Aksi" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((d) => (
                <tr key={d.id} className="hover:bg-canvas">
                  <td className="td min-w-48 font-medium text-ink">{d.title}</td>
                  <td className="td">{d.contacts?.full_name || '-'}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums text-ink">{formatIdr(d.value)}</td>
                  <td className="td">
                    <select value={d.stage} disabled={!canMutateRecords} onChange={(e) => updateStage(d.id, e.target.value)} aria-label={`Tahap ${d.title}`} className="field w-36 px-2">
                      {STAGES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="td">{d.contacts ? <ChannelLabel channel={d.contacts.source_channel} /> : '-'}</td>
                  <td className="td">{memberName(d.assigned_to)}</td>
                  <td className="td text-right">
                    {canMutateRecords && (
                      <button type="button" onClick={() => editDeal(d)} className="btn-quiet">
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 && <p className="py-12 text-center text-[13px] text-ink-3">Tidak ada deal yang cocok</p>}
        </div>
      )}

      {form && (
        <Modal title={form.id ? 'Edit deal' : 'Tambah deal'} onClose={() => setForm(null)}>
          <form onSubmit={saveDeal} className="space-y-4">
            <label className="block">
              <span className="label">Nama deal</span>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="field" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">Nilai (Rp)</span>
                <input required type="number" min={0} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="field tabular-nums" />
              </label>
              <label className="block">
                <span className="label">Tahap</span>
                <select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })} className="field">
                  {STAGES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="label">Pelanggan</span>
              <select value={form.contact_id} onChange={(e) => setForm({ ...form, contact_id: e.target.value })} className="field">
                <option value="">Tanpa kontak</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">PIC</span>
              <select value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} className="field">
                <option value="">Belum ada PIC</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-2">
              {form.id && canManageTeam && (
                <button type="button" onClick={deleteDeal} className="btn-quiet text-brand hover:text-brand-dark">
                  Hapus
                </button>
              )}
              <button type="button" onClick={() => setForm(null)} className="btn-secondary ml-auto">
                Batal
              </button>
              <button type="submit" className="btn-primary">
                Simpan
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

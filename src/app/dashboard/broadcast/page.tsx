'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, Search, Upload, UserPlus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTenant } from '@/context/TenantContext';
import { CHANNELS, CONTACT_TAGS, formatDay, formatTime, initials } from '@/lib/crm';
import { downloadCsv, parseCsv } from '@/lib/csv';
import { ChannelLabel, Modal, Notice, PageHeader, Tag } from '@/components/ui';

interface BroadcastRow {
  id: string;
  name: string;
  target_tag: string;
  status: string;
  sent_count: number;
  created_at: string;
}

interface ContactRow {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  source_channel: string;
  tags: string[];
}

interface ContactForm {
  id?: string;
  full_name: string;
  phone: string;
  email: string;
  tags: string[];
}

const TEMPLATES = [
  { id: 'promo', label: 'Penawaran', body: 'Halo {{name}}, kami menyiapkan penawaran khusus untuk bisnis Anda minggu ini. Balas YA untuk jadwal konsultasi.' },
  { id: 'followup', label: 'Follow-up prospek', body: 'Halo {{name}}, terima kasih sudah mengisi formulir kami. Kapan waktu yang nyaman untuk kami hubungi?' },
  { id: 'reminder', label: 'Pengingat jadwal', body: 'Halo {{name}}, kami mengingatkan jadwal Anda bersama tim kami besok. Balas OK untuk konfirmasi.' },
];

const STATUS_LABELS: Record<string, string> = { draft: 'Draf', scheduled: 'Terjadwal', sent: 'Tercatat' };

const digits = (value: string) => value.replace(/\D/g, '');

export default function BroadcastPage() {
  const [supabase] = useState(() => createClient());
  const { tenant, canMutateRecords, isWithinPlanLimit } = useTenant();

  const [campaigns, setCampaigns] = useState<BroadcastRow[]>([]);
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [name, setName] = useState('');
  const [targetTag, setTargetTag] = useState('ALL');
  const [body, setBody] = useState(TEMPLATES[0].body);
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('ALL');
  const [form, setForm] = useState<ContactForm | null>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const loadData = useCallback(async () => {
    if (!tenant) return;
    const [broadcasts, people] = await Promise.all([
      supabase.from('broadcasts').select('*').eq('tenant_id', tenant.id).order('created_at', { ascending: false }),
      supabase
        .from('contacts')
        .select('id, full_name, phone, email, source_channel, tags')
        .eq('tenant_id', tenant.id)
        .order('created_at', { ascending: false }),
    ]);
    const error = broadcasts.error || people.error;
    if (error) setNotice({ tone: 'error', text: `Data gagal dimuat: ${error.message}` });
    setCampaigns((broadcasts.data || []) as BroadcastRow[]);
    setContacts((people.data || []) as ContactRow[]);
  }, [supabase, tenant]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const allTags = useMemo(() => Array.from(new Set([...CONTACT_TAGS, ...contacts.flatMap((c) => c.tags || [])])), [contacts]);
  const audience = targetTag === 'ALL' ? contacts : contacts.filter((c) => (c.tags || []).includes(targetTag));
  const reachable = audience.filter((c) => c.phone);
  const sample = reachable[0]?.full_name.replace(/\s*\(.*?\)/g, '') || 'Nama pelanggan';

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (tagFilter !== 'ALL' && !(c.tags || []).includes(tagFilter)) return false;
      return !query || `${c.full_name} ${c.phone || ''} ${c.email || ''}`.toLowerCase().includes(query);
    });
  }, [contacts, search, tagFilter]);

  const insertName = () => {
    const field = bodyRef.current;
    const start = field?.selectionStart ?? body.length;
    const end = field?.selectionEnd ?? body.length;
    setBody(`${body.slice(0, start)}{{name}}${body.slice(end)}`);
    field?.focus();
  };

  // Delivery to WhatsApp is not built yet, so campaigns are stored as drafts.
  const saveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !canMutateRecords) return;
    if (!isWithinPlanLimit('broadcast', campaigns.length)) {
      setNotice({ tone: 'error', text: `Kuota kampanye paket ${tenant.plan_tier} sudah penuh. Naikkan paket di Pengaturan.` });
      return;
    }
    const { error } = await supabase.from('broadcasts').insert({
      tenant_id: tenant.id,
      name: name.trim(),
      channel_type: 'whatsapp',
      template_body: body,
      target_tag: targetTag,
      status: 'draft',
      sent_count: 0,
    });
    if (error) {
      setNotice({ tone: 'error', text: `Kampanye gagal disimpan: ${error.message}` });
      return;
    }
    setNotice({ tone: 'info', text: `Draf "${name.trim()}" tersimpan untuk ${reachable.length} penerima. Belum ada pesan yang dikirim.` });
    setName('');
    loadData();
  };

  const saveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !form || !canMutateRecords) return;
    const payload = {
      full_name: form.full_name.trim(),
      phone: digits(form.phone) || null,
      email: form.email.trim() || null,
      tags: form.tags,
    };
    const { error } = form.id
      ? await supabase.from('contacts').update(payload).eq('id', form.id).eq('tenant_id', tenant.id)
      : await supabase.from('contacts').insert({ ...payload, tenant_id: tenant.id, source_channel: 'whatsapp' });
    setForm(null);
    setNotice(error ? { tone: 'error', text: `Kontak gagal disimpan: ${error.message}` } : null);
    loadData();
  };

  const importContacts = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !tenant || !canMutateRecords) return;

    const [header = [], ...rows] = parseCsv(await file.text());
    const column = (...names: string[]) => header.findIndex((h) => names.includes(h.toLowerCase()));
    const nameCol = column('nama', 'name', 'full_name');
    const phoneCol = column('telepon', 'phone', 'phone_number', 'nomor', 'whatsapp');
    const emailCol = column('email');
    const tagCol = column('tag', 'tags');
    if (nameCol < 0 || phoneCol < 0) {
      setNotice({ tone: 'error', text: 'File CSV perlu kolom "nama" dan "telepon" di baris pertama.' });
      return;
    }

    const known = new Set(contacts.map((c) => c.phone).filter(Boolean));
    const fresh = [];
    for (const row of rows) {
      const phone = digits(row[phoneCol] || '');
      if (!row[nameCol] || !phone || known.has(phone)) continue;
      known.add(phone);
      fresh.push({
        tenant_id: tenant.id,
        full_name: row[nameCol],
        phone,
        email: (emailCol >= 0 && row[emailCol]) || null,
        source_channel: 'whatsapp',
        tags: tagCol >= 0 ? (row[tagCol] || '').split(/[|;,]/).map((t) => t.trim()).filter(Boolean) : [],
      });
    }
    if (fresh.length > 0) {
      const { error } = await supabase.from('contacts').insert(fresh);
      if (error) {
        setNotice({ tone: 'error', text: `Impor gagal: ${error.message}` });
        return;
      }
    }
    const skipped = rows.length - fresh.length;
    setNotice({ tone: 'info', text: `${fresh.length} kontak diimpor${skipped ? `, ${skipped} baris dilewati karena tidak lengkap atau sudah ada` : ''}.` });
    loadData();
  };

  const exportContacts = () =>
    downloadCsv('konekta-kontak.csv', [
      ['nama', 'telepon', 'email', 'channel', 'tag'],
      ...visible.map((c) => [c.full_name, c.phone, c.email, CHANNELS.find((x) => x.id === c.source_channel)?.label || c.source_channel, (c.tags || []).join('|')]),
    ]);

  return (
    <div className="stagger space-y-5 p-4 md:p-6">
      <PageHeader title="Kontak & broadcast" note="Kelompokkan kontak dengan tag, lalu siapkan pesan WhatsApp untuk mereka">
        {canMutateRecords && (
          <label className="btn-secondary cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand">
            <Upload size={16} strokeWidth={1.5} aria-hidden="true" /> Impor CSV
            <input type="file" accept=".csv,text/csv" onChange={importContacts} className="sr-only" />
          </label>
        )}
        <button type="button" onClick={exportContacts} disabled={visible.length === 0} className="btn-secondary">
          <Download size={16} strokeWidth={1.5} aria-hidden="true" /> Ekspor CSV
        </button>
        {canMutateRecords && (
          <button type="button" onClick={() => setForm({ full_name: '', phone: '', email: '', tags: [] })} className="btn-primary">
            <UserPlus size={16} strokeWidth={1.5} aria-hidden="true" /> Tambah kontak
          </button>
        )}
      </PageHeader>

      {notice && (
        <Notice tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <form onSubmit={saveCampaign} className="card flex flex-col gap-4 p-5 lg:col-span-7">
          <h2 className="text-base font-semibold">Kampanye baru</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Nama kampanye</span>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Promo akhir tahun" className="field" />
            </label>
            <label className="block">
              <span className="label">Penerima</span>
              <select value={targetTag} onChange={(e) => setTargetTag(e.target.value)} className="field">
                <option value="ALL">Semua kontak</option>
                {allTags.map((t) => (
                  <option key={t} value={t}>
                    Tag {t}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-1 flex-col">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2">
              <label htmlFor="broadcast-body" className="text-[13px] font-medium text-ink-2">
                Isi pesan
              </label>
              <div className="-mr-2 flex flex-wrap">
                {TEMPLATES.map((t) => (
                  <button key={t.id} type="button" onClick={() => setBody(t.body)} className="btn-quiet font-normal">
                    {t.label}
                  </button>
                ))}
                <button type="button" onClick={insertName} className="btn-quiet">
                  Sisipkan nama
                </button>
              </div>
            </div>
            <textarea id="broadcast-body" ref={bodyRef} required rows={5} value={body} onChange={(e) => setBody(e.target.value)} className="field flex-1 resize-none" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-[13px] text-ink-2">
              <span className="font-semibold tabular-nums text-ink">{reachable.length} penerima</span>
              {audience.length > reachable.length && `, ${audience.length - reachable.length} kontak tanpa nomor dilewati`}
            </p>
            <button type="submit" disabled={!canMutateRecords} className="btn-primary">
              Simpan draf
            </button>
          </div>
        </form>

        {/* The one rich moment on this page: what the customer will see. */}
        <figure className="overflow-hidden rounded-xl border border-line shadow-card lg:col-span-5">
          <div className="flex h-16 items-center gap-3 bg-[#075e54] px-4 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-xs font-medium">{initials(tenant?.name || 'K')}</span>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium leading-5">{tenant?.name}</div>
              <div className="text-xs text-white/75">Akun bisnis</div>
            </div>
          </div>
          <div className="flex min-h-[200px] flex-col justify-between bg-[#ece5dd] p-4 lg:h-[calc(100%-64px)]">
            <div className="max-w-[88%] rounded-lg rounded-tl-none bg-white px-3 py-2 text-[#111b21] shadow-card">
              <p className="whitespace-pre-wrap break-words text-sm leading-5">{body.replace(/\{\{name\}\}/g, sample) || 'Tulis isi pesan untuk melihat pratinjau'}</p>
              <p className="mt-1 text-right text-xs text-[#667781]">09.41</p>
            </div>
            <figcaption className="mt-4 text-center text-xs text-[#54656f]">Pratinjau di WhatsApp pelanggan</figcaption>
          </div>
        </figure>
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-col justify-between gap-3 border-b border-line p-4 md:flex-row md:items-center">
          <h2 className="text-base font-semibold">
            Kontak <span className="font-normal tabular-nums text-ink-3">{contacts.length}</span>
          </h2>
          <div className="flex gap-2">
            <div className="relative flex-1 md:w-60">
              <Search size={16} strokeWidth={1.5} className="pointer-events-none absolute left-3 top-2.5 text-ink-3" aria-hidden="true" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Cari kontak" placeholder="Cari" className="field pl-9" />
            </div>
            <select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} aria-label="Filter tag" className="field w-36 shrink-0">
              <option value="ALL">Semua tag</option>
              {allTags.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-line">
              <tr>
                <th className="th">Nama</th>
                <th className="th">Telepon</th>
                <th className="th">Channel</th>
                <th className="th">Tag</th>
                <th className="th" aria-label="Aksi" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((c) => (
                <tr key={c.id} className="hover:bg-canvas">
                  <td className="td">
                    <div className="font-medium text-ink">{c.full_name}</div>
                    {c.email && <div className="mt-0.5 text-xs text-ink-3">{c.email}</div>}
                  </td>
                  <td className="td tabular-nums">{c.phone || '-'}</td>
                  <td className="td">
                    <ChannelLabel channel={c.source_channel} />
                  </td>
                  <td className="td">
                    <div className="flex flex-wrap gap-1">
                      {(c.tags || []).map((t) => (
                        <Tag key={t}>{t}</Tag>
                      ))}
                    </div>
                  </td>
                  <td className="td whitespace-nowrap text-right">
                    <Link href={`/dashboard/inbox?contact=${c.id}`} className="btn-quiet">
                      Chat
                    </Link>
                    {canMutateRecords && (
                      <button
                        type="button"
                        onClick={() => setForm({ id: c.id, full_name: c.full_name, phone: c.phone || '', email: c.email || '', tags: c.tags || [] })}
                        className="btn-quiet"
                      >
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 && (
            <p className="py-12 text-center text-[13px] text-ink-3">
              {contacts.length === 0 ? 'Belum ada kontak. Tambahkan satu per satu atau impor dari CSV.' : 'Tidak ada kontak yang cocok'}
            </p>
          )}
        </div>
      </section>

      <section className="card">
        <h2 className="border-b border-line p-4 text-base font-semibold">Riwayat kampanye</h2>
        <div className="divide-y divide-line">
          {campaigns.map((b) => (
            <div key={b.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium">{b.name}</div>
                <div className="mt-0.5 text-xs text-ink-3">{b.target_tag === 'ALL' ? 'Semua kontak' : `Tag ${b.target_tag}`}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[13px] text-ink-2">{STATUS_LABELS[b.status] || b.status}</div>
                <div className="mt-0.5 text-xs tabular-nums text-ink-3">
                  {formatDay(b.created_at)}, {formatTime(b.created_at)}
                </div>
              </div>
            </div>
          ))}
          {campaigns.length === 0 && <p className="py-8 text-center text-[13px] text-ink-3">Belum ada kampanye</p>}
        </div>
      </section>

      {form && (
        <Modal title={form.id ? 'Edit kontak' : 'Tambah kontak'} onClose={() => setForm(null)}>
          <form onSubmit={saveContact} className="space-y-4">
            <label className="block">
              <span className="label">Nama</span>
              <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="field" />
            </label>
            <label className="block">
              <span className="label">Nomor WhatsApp, diawali 62</span>
              <input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="6281234567890" className="field tabular-nums" />
            </label>
            <label className="block">
              <span className="label">Email</span>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="field" />
            </label>
            <fieldset>
              <legend className="label">Tag</legend>
              <div className="flex flex-wrap gap-2">
                {Array.from(new Set([...allTags, ...form.tags])).map((t) => (
                  <label key={t} className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-line px-2 text-xs text-ink-2">
                    <input
                      type="checkbox"
                      checked={form.tags.includes(t)}
                      onChange={(e) => setForm({ ...form, tags: e.target.checked ? [...form.tags, t] : form.tags.filter((x) => x !== t) })}
                      className="accent-ink"
                    />
                    {t}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} className="btn-secondary">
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

'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { PLAN_LIMITS, useTenant, PlanTier, MemberRole } from '@/context/TenantContext';
import { Notice, PageHeader, Segmented } from '@/components/ui';

interface MemberItem {
  id: string;
  role: string;
  status: string;
  invited_email: string | null;
  profiles?: { email: string } | { email: string }[] | null;
}

const TABS = [
  { id: 'channels', label: 'Channel' },
  { id: 'team', label: 'Tim' },
  { id: 'billing', label: 'Paket' },
] as const;

const PLANS = [
  { tier: 'starter', name: 'Starter', price: 'Rp 499.000', features: ['3 anggota tim', '3 kampanye broadcast'] },
  { tier: 'pro', name: 'Pro', price: 'Rp 1.490.000', features: ['15 anggota tim', '50 kampanye broadcast', 'draf balasan AI'] },
  { tier: 'enterprise', name: 'Enterprise', price: 'Rp 4.990.000', features: ['500 anggota tim', '10.000 kampanye broadcast', 'draf balasan AI'] },
] as const;

const MEMBER_STATUS: Record<string, string> = { active: 'Aktif', invited: 'Menunggu pendaftaran' };

export default function SettingsPage() {
  const [supabase] = useState(() => createClient());
  const { tenant, canManageTeam, canManageBilling, refreshWorkspaces } = useTenant();

  const [tab, setTab] = useState<'channels' | 'team' | 'billing'>('channels');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [aiAutoReply, setAiAutoReply] = useState(true);
  const [channelId, setChannelId] = useState('');

  const [members, setMembers] = useState<MemberItem[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<MemberRole>('agent');
  const [notice, setNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const report = (error: { message: string } | null, success: string) =>
    setNotice(error ? { tone: 'error', text: `Gagal disimpan: ${error.message}` } : { tone: 'info', text: success });

  const loadSettings = useCallback(async () => {
    if (!tenant) return;
    const [{ data: ch }, { data: mems }] = await Promise.all([
      supabase.from('channels').select('*').eq('tenant_id', tenant.id).eq('type', 'whatsapp').limit(1).maybeSingle(),
      supabase
        .from('tenant_members')
        .select('id, role, status, invited_email, profiles(email)')
        .eq('tenant_id', tenant.id),
    ]);

    if (ch) {
      setChannelId(ch.id);
      const creds = (ch.credentials_json || {}) as Record<string, unknown>;
      setPhoneNumberId(String(creds.phone_number_id || ''));
      setAccessToken(String(creds.access_token || ''));
      setAiAutoReply(Boolean(creds.ai_auto_reply ?? true));
    }
    setMembers((mems || []) as unknown as MemberItem[]);
  }, [supabase, tenant]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const saveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !canManageTeam) return;
    const payload = {
      tenant_id: tenant.id,
      type: 'whatsapp',
      name: 'WhatsApp Cloud API',
      credentials_json: {
        phone_number_id: phoneNumberId,
        access_token: accessToken,
        ai_auto_reply: aiAutoReply,
      },
      is_active: true,
    };
    const { error } = channelId
      ? await supabase.from('channels').update(payload).eq('id', channelId)
      : await supabase.from('channels').insert(payload);
    report(error, 'Koneksi WhatsApp tersimpan.');
    loadSettings();
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !canManageTeam || !inviteEmail.trim()) return;
    const { error } = await supabase.from('tenant_members').insert({
      tenant_id: tenant.id,
      invited_email: inviteEmail.trim().toLowerCase(),
      role: inviteRole,
      status: 'invited',
    });
    if (!error) setInviteEmail('');
    report(error, 'Undangan tercatat. Minta rekan Anda mendaftar dengan email tersebut, akunnya akan aktif otomatis.');
    loadSettings();
  };

  const handleUpgradePlan = async (nextTier: PlanTier, gateway: 'Midtrans' | 'Xendit') => {
    if (!tenant || !canManageBilling) return;
    const { error } = await supabase
      .from('tenants')
      .update({ plan_tier: nextTier, subscription_status: 'active' })
      .eq('id', tenant.id);
    report(error, `Simulasi pembayaran ${gateway} selesai. Paket sekarang ${PLANS.find((p) => p.tier === nextTier)?.name}.`);
    await refreshWorkspaces();
  };

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const webhooks = [
    { label: 'Webhook WhatsApp', value: `${appOrigin}/api/webhooks/whatsapp` },
    { label: 'Webhook Meta Leads', value: `${appOrigin}/api/webhooks/meta-leads?tenant_id=${tenant?.id}` },
    { label: 'Header wajib Meta Leads', value: 'x-webhook-secret' },
  ];
  const seatLimit = tenant ? PLAN_LIMITS[tenant.plan_tier].seats : 0;

  return (
    <div className="stagger mx-auto max-w-5xl space-y-5 p-4 md:p-6">
      <PageHeader title="Pengaturan">
        <Segmented options={TABS} value={tab} onChange={setTab} label="Bagian pengaturan" />
      </PageHeader>

      {notice && (
        <Notice tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}

      {tab === 'channels' && (
        <>
          <form onSubmit={saveChannel} className="card space-y-5 p-5">
            <div>
              <h2 className="text-base font-semibold">WhatsApp Cloud API</h2>
              <p className="mt-1 text-[13px] text-ink-2">Ambil kedua nilai ini dari Meta Developer Portal</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">Phone number ID</span>
                <input value={phoneNumberId} disabled={!canManageTeam} onChange={(e) => setPhoneNumberId(e.target.value)} className="field tabular-nums" />
              </label>
              <label className="block">
                <span className="label">Permanent access token</span>
                <input type="password" autoComplete="off" value={accessToken} disabled={!canManageTeam} onChange={(e) => setAccessToken(e.target.value)} className="field" />
              </label>
            </div>
            <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-5">
              <input type="checkbox" checked={aiAutoReply} disabled={!canManageTeam} onChange={(e) => setAiAutoReply(e.target.checked)} className="mt-0.5 h-4 w-4 accent-ink" />
              <span>
                Balas pesan masuk otomatis dengan AI
                <span className="block text-ink-3">Gemini menulis dan mengirim balasan tanpa menunggu tim</span>
              </span>
            </label>
            <div className="flex justify-end border-t border-line pt-4">
              <button type="submit" disabled={!canManageTeam} className="btn-primary">
                Simpan koneksi
              </button>
            </div>
          </form>

          <section className="card">
            <h2 className="border-b border-line p-5 text-base font-semibold">Alamat webhook</h2>
            <dl className="divide-y divide-line">
              {webhooks.map((item) => (
                <div key={item.label} className="gap-4 px-5 py-3 text-[13px] sm:flex">
                  <dt className="shrink-0 text-ink-3 sm:w-48">{item.label}</dt>
                  <dd className="mt-1 select-all break-all sm:mt-0">{item.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </>
      )}

      {tab === 'team' && (
        <section key="team" className="card">
          <div className="flex items-center justify-between border-b border-line p-5">
            <h2 className="text-base font-semibold">Anggota tim</h2>
            <span className="text-[13px] tabular-nums text-ink-3">
              {members.length} dari {seatLimit}
            </span>
          </div>
          {canManageTeam && (
            <form onSubmit={handleInvite} className="flex flex-col gap-2 border-b border-line p-5 sm:flex-row">
              <input required type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} aria-label="Email rekan" placeholder="nama@perusahaan.co.id" className="field" />
              <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as MemberRole)} aria-label="Peran" className="field sm:w-36">
                <option value="admin">Admin</option>
                <option value="agent">Agent</option>
                <option value="viewer">Viewer</option>
              </select>
              <button type="submit" className="btn-primary">
                Undang
              </button>
            </form>
          )}
          <div className="divide-y divide-line">
            {members.map((m) => {
              const profile = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
              return (
                <div key={m.id} className="flex items-center justify-between gap-4 px-5 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium">{profile?.email || m.invited_email || 'Anggota'}</div>
                    <div className="mt-0.5 text-xs text-ink-3">{MEMBER_STATUS[m.status] || m.status}</div>
                  </div>
                  <span className="text-[13px] capitalize text-ink-2">{m.role}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'billing' && (
        <>
          <Notice>Pembayaran masih simulasi. Memilih paket langsung mengubah workspace tanpa menagih biaya.</Notice>
          <section className="card divide-y divide-line">
            {PLANS.map((plan) => {
              const current = tenant?.plan_tier === plan.tier;
              return (
                <div key={plan.tier} className="relative flex flex-col gap-4 p-5 md:flex-row md:items-center">
                  {current && <span className="cut left-2 top-6 h-5" />}
                  <div className="md:w-48">
                    <h2 className="text-base font-semibold">{plan.name}</h2>
                    <div className="mt-1 text-[13px] tabular-nums text-ink-2">{plan.price} per bulan</div>
                  </div>
                  <p className="flex-1 text-[13px] leading-5 text-ink-2">{plan.features.join(', ')}</p>
                  {current && tenant?.subscription_status === 'active' ? (
                    <span className="text-[13px] font-medium">Paket saat ini</span>
                  ) : (
                    <div className="flex items-center gap-2">
                      {current && <span className="mr-2 text-[13px] text-ink-3">Masa trial</span>}
                      {(['Midtrans', 'Xendit'] as const).map((gateway) => (
                        <button key={gateway} type="button" disabled={!canManageBilling} onClick={() => handleUpgradePlan(plan.tier, gateway)} className="btn-secondary">
                          {gateway}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}

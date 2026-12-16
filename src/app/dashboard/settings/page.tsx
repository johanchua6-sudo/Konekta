'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useTenant, PlanTier, MemberRole } from '@/context/TenantContext';

interface MemberItem {
  id: string;
  role: string;
  status: string;
  invited_email: string | null;
  profiles?: { email: string } | { email: string }[] | null;
}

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
  const [statusMsg, setStatusMsg] = useState('');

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
    if (channelId) {
      await supabase.from('channels').update(payload).eq('id', channelId);
    } else {
      await supabase.from('channels').insert(payload);
    }
    setStatusMsg('Konfigurasi channel WhatsApp berhasil disimpan.');
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !canManageTeam || !inviteEmail.trim()) return;
    await supabase.from('tenant_members').insert({
      tenant_id: tenant.id,
      invited_email: inviteEmail.trim().toLowerCase(),
      role: inviteRole,
      status: 'invited',
    });
    setInviteEmail('');
    setStatusMsg('Undangan anggota tim tercatat. Akun akan aktif otomatis saat email tersebut mendaftar.');
    loadSettings();
  };

  const handleUpgradePlan = async (nextTier: PlanTier, gateway: 'Midtrans' | 'Xendit') => {
    if (!tenant || !canManageBilling) return;
    await supabase
      .from('tenants')
      .update({ plan_tier: nextTier, subscription_status: 'active' })
      .eq('id', tenant.id);
    setStatusMsg(`Simulasi checkout ${gateway} berhasil! Paket workspace diperbarui ke ${nextTier.toUpperCase()}.`);
    await refreshWorkspaces();
  };

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.com';

  return (
    <div className="p-6 space-y-6 max-w-5xl text-xs">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-bold text-white">Workspace Settings & RBAC</h1>
        <div className="inline-flex rounded-xl bg-[#13161C] border border-white/10 p-1 gap-1">
          {(['channels', 'team', 'billing'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg font-semibold capitalize ${
                tab === t ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
          {statusMsg}
        </div>
      )}

      {tab === 'channels' && (
        <form onSubmit={saveChannel} className="p-5 rounded-2xl bg-[#13161C] border border-white/10 space-y-4">
          <div className="p-3.5 rounded-xl bg-[#0B0D11] border border-white/10 space-y-1.5 font-mono text-[11px]">
            <div className="text-slate-400 font-sans font-semibold">Webhook Endpoints Tenant Ini:</div>
            <div className="text-emerald-400">WhatsApp: {appOrigin}/api/webhooks/whatsapp</div>
            <div className="text-sky-400">
              Meta Leads: {appOrigin}/api/webhooks/meta-leads?tenant_id={tenant?.id}
            </div>
            <div className="text-slate-400">Header wajib Meta Leads: x-webhook-secret</div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">WhatsApp Phone Number ID</label>
              <input
                type="text"
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Meta Permanent Access Token</label>
              <input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white font-mono"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={aiAutoReply}
              onChange={(e) => setAiAutoReply(e.target.checked)}
            />
            <span>Aktifkan Auto-Chatbot Gemini AI (`gemini-3.5-flash-lite`) saat pesan WhatsApp masuk</span>
          </label>

          <button
            type="submit"
            disabled={!canManageTeam}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-semibold"
          >
            Simpan Kredensial Channel
          </button>
        </form>
      )}

      {tab === 'team' && (
        <div className="space-y-4">
          {canManageTeam && (
            <form
              onSubmit={handleInvite}
              className="p-5 rounded-2xl bg-[#13161C] border border-white/10 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="email.rekan@perusahaan.co.id"
                className="flex-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as MemberRole)}
                className="px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white"
              >
                <option value="admin">Admin</option>
                <option value="agent">Agent</option>
                <option value="viewer">Viewer</option>
              </select>
              <button type="submit" className="px-4 py-2 rounded-lg bg-red-600 text-white font-semibold">
                Invite Member
              </button>
            </form>
          )}

          <div className="rounded-2xl bg-[#13161C] border border-white/10 divide-y divide-white/5">
            {members.map((m) => {
              const prof = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
              return (
                <div key={m.id} className="p-4 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-white">
                      {prof?.email || m.invited_email || 'Member'}
                    </div>
                    <div className="text-[11px] text-slate-400">Status: {m.status}</div>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10 uppercase font-bold text-[10px]">
                    {m.role}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-[#13161C] border border-white/10 space-y-2">
            <div className="text-sm font-bold text-white">
              Paket Aktif: <span className="uppercase text-red-400">{tenant?.plan_tier}</span> ({tenant?.subscription_status})
            </div>
            <div className="text-slate-400">
              Kapasitas Kursi Tim Terpakai: {members.length} kursi
            </div>
            <div className="w-full h-2 rounded-full bg-[#0B0D11] overflow-hidden">
              <div
                className="h-full bg-red-500"
                style={{ width: `${Math.min(100, (members.length / 15) * 100)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                { tier: 'starter', name: 'Starter', price: 'Rp 499.000 / bln', desc: '3 Seats • 3 Broadcasts' },
                { tier: 'pro', name: 'Pro', price: 'Rp 1.490.000 / bln', desc: '15 Seats • Gemini AI Draft & Bot' },
                { tier: 'enterprise', name: 'Enterprise', price: 'Rp 4.990.000 / bln', desc: '500 Seats • Custom SLA' },
              ] as const
            ).map((p) => (
              <div key={p.tier} className="p-5 rounded-2xl bg-[#13161C] border border-white/10 space-y-3">
                <div className="text-sm font-bold text-white">{p.name}</div>
                <div className="text-lg font-bold text-red-400">{p.price}</div>
                <div className="text-slate-400">{p.desc}</div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    disabled={!canManageBilling}
                    onClick={() => handleUpgradePlan(p.tier, 'Midtrans')}
                    className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-semibold"
                  >
                    Midtrans
                  </button>
                  <button
                    type="button"
                    disabled={!canManageBilling}
                    onClick={() => handleUpgradePlan(p.tier, 'Xendit')}
                    className="flex-1 py-2 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white font-semibold"
                  >
                    Xendit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

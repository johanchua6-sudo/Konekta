'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KonektaLogo } from '@/components/KonektaLogo';

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [planTier, setPlanTier] = useState<'starter' | 'pro' | 'enterprise'>('pro');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleNameChange = (val: string) => {
    setName(val);
    setSlug(
      val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');

    const res = await fetch('/api/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, slug, planTier, phoneNumberId, accessToken }),
    });
    const data = await res.json();
    setBusy(false);

    if (!res.ok) {
      setError(data.error || 'Gagal membuat workspace');
      return;
    }

    if (typeof window !== 'undefined' && data.tenant?.id) {
      window.localStorage.setItem('konekta_tenant_id', data.tenant.id);
    }
    router.push('/dashboard');
  };

  return (
    <main className="min-h-screen bg-[#0B0D11] flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#13161C] border border-white/10 rounded-2xl p-7 space-y-6">
        <div className="flex items-center justify-between">
          <KonektaLogo />
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-red-500/15 text-red-300 border border-red-500/30 font-medium">
            14-Day Pro Trial Active
          </span>
        </div>

        <div>
          <h1 className="text-xl font-bold text-white">Siapkan Workspace Perusahaan Anda</h1>
          <p className="text-xs text-slate-400 mt-1">
            Setiap workspace terisolasi penuh dengan PostgreSQL Row-Level Security (RLS).
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-medium mb-1">Nama Perusahaan / Brand</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="PT Nusantara Digital"
                className="w-full px-3 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-medium mb-1">Workspace Slug</label>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="pt-nusantara-digital"
                className="w-full px-3 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-slate-300 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-medium mb-1.5">Pilih Paket Langganan</label>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'starter', title: 'Starter', price: 'Rp 499rb/bln', sub: '3 Agen • Tanpa AI' },
                  { id: 'pro', title: 'Pro (Trial 14 Hr)', price: 'Rp 1,49jt/bln', sub: '15 Agen • Gemini AI' },
                  { id: 'enterprise', title: 'Enterprise', price: 'Rp 4,99jt/bln', sub: 'Unlimited • Custom SLA' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlanTier(p.id)}
                  className={`p-3 rounded-xl border text-left transition ${
                    planTier === p.id
                      ? 'bg-red-500/10 border-red-500 text-white'
                      : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:border-white/25'
                  }`}
                >
                  <div className="font-bold text-xs">{p.title}</div>
                  <div className="text-[11px] text-slate-200 mt-0.5">{p.price}</div>
                  <div className="text-[10px] text-slate-500 mt-1">{p.sub}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0B0D11] border border-white/10 space-y-3">
            <div className="font-semibold text-slate-200">
              Opsional: Koneksi Awal WhatsApp Cloud API (Bisa diisi nanti di menu Settings)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="Meta Phone Number ID"
                className="px-3 py-2 rounded-lg bg-[#13161C] border border-white/10 text-white font-mono"
              />
              <input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder="Meta Permanent Access Token"
                className="px-3 py-2 rounded-lg bg-[#13161C] border border-white/10 text-white font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-semibold transition"
          >
            {busy ? 'Menyiapkan Database Tenant...' : 'Buat Workspace & Buka Dashboard'}
          </button>
        </form>
      </div>
    </main>
  );
}

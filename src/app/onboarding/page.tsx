'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KonektaLogo } from '@/components/KonektaLogo';
import { Notice } from '@/components/ui';

const PLANS = [
  { id: 'starter', name: 'Starter', price: 'Rp 499.000', note: '3 anggota, tanpa AI' },
  { id: 'pro', name: 'Pro', price: 'Rp 1.490.000', note: '15 anggota, draf balasan AI' },
  { id: 'enterprise', name: 'Enterprise', price: 'Rp 4.990.000', note: '500 anggota, draf balasan AI' },
] as const;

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
    <main className="stagger mx-auto min-h-dvh max-w-xl px-4 py-8 sm:py-12">
      <KonektaLogo />
      <h1 className="mt-10 text-[28px] font-semibold leading-9">Siapkan workspace</h1>
      <p className="mt-2 text-sm leading-[22px] text-ink-2">Semua paket dimulai dengan trial 14 hari dan bisa diganti kapan saja</p>

      <form onSubmit={handleCreate} className="mt-8 space-y-8">
        {error && <Notice tone="error">{error}</Notice>}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Nama perusahaan</span>
            <input required value={name} onChange={(e) => handleNameChange(e.target.value)} placeholder="PT Nusantara Digital" className="field h-11" />
          </label>
          <label className="block">
            <span className="label">Alamat workspace</span>
            <input required value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="pt-nusantara-digital" className="field h-11" />
          </label>
        </div>

        <fieldset>
          <legend className="label">Paket</legend>
          <div className="card divide-y divide-line overflow-hidden">
            {PLANS.map((p) => {
              const on = planTier === p.id;
              return (
                <label key={p.id} className={`relative flex cursor-pointer items-center gap-3 px-5 py-4 transition-colors duration-150 ${on ? 'bg-raised' : 'hover:bg-canvas'}`}>
                  {on && <span className="cut left-2 top-1/2 -mt-2.5 h-5" />}
                  <input type="radio" name="plan" checked={on} onChange={() => setPlanTier(p.id)} className="h-4 w-4 accent-ink" />
                  <span className="flex-1">
                    <span className="block text-sm font-medium">{p.name}</span>
                    <span className="mt-0.5 block text-xs text-ink-3">{p.note}</span>
                  </span>
                  <span className="text-right text-[13px] font-medium tabular-nums">
                    {p.price}
                    <span className="block text-xs font-normal text-ink-3">per bulan</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium">Hubungkan WhatsApp (opsional)</legend>
          <p className="mt-1 text-[13px] text-ink-2">Bisa diisi nanti di Pengaturan</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Phone number ID</span>
              <input value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} className="field h-11 tabular-nums" />
            </label>
            <label className="block">
              <span className="label">Permanent access token</span>
              <input type="password" autoComplete="off" value={accessToken} onChange={(e) => setAccessToken(e.target.value)} className="field h-11" />
            </label>
          </div>
        </fieldset>

        <button type="submit" disabled={busy} className="btn-primary h-11 w-full">
          {busy ? 'Menyiapkan workspace' : 'Buat workspace'}
        </button>
      </form>
    </main>
  );
}

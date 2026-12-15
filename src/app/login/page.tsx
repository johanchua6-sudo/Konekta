'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { KonektaLogo } from '@/components/KonektaLogo';

export default function LoginPage() {
  const [supabase] = useState(() => createClient());
  const router = useRouter();

  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);

    if (isSignUp) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      setBusy(false);
      if (error) return setErrorMsg(error.message);
      if (!data.session) {
        setInfoMsg(
          'Akun dibuat! Cek kotak masuk email Anda untuk konfirmasi, ATAU matikan "Confirm email" di Supabase Dashboard -> Authentication -> Providers -> Email lalu login.'
        );
        setIsSignUp(false);
        return;
      }
      router.push('/onboarding');
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) return setErrorMsg(error.message);
      router.push('/dashboard');
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[#0B0D11]">
      <div className="w-full max-w-md rounded-2xl bg-[#13161C] border border-white/10 p-7 space-y-6 shadow-2xl">
        <div className="space-y-2">
          <KonektaLogo size={38} />
          <h1 className="text-xl font-bold text-white pt-2">
            {isSignUp ? 'Buat Akun Konekta Cloud' : 'Masuk ke Workspace Anda'}
          </h1>
          <p className="text-xs text-slate-400">
            Platform Omnichannel Inbox, WhatsApp Cloud API, dan Sales CRM Multi-Tenant.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            {infoMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {isSignUp && (
            <div>
              <label className="block text-slate-300 font-medium mb-1">Nama Lengkap</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Budi Santoso"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-white focus:outline-none focus:border-red-500"
              />
            </div>
          )}
          <div>
            <label className="block text-slate-300 font-medium mb-1">Email Bisnis</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@perusahaan.co.id"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-white focus:outline-none focus:border-red-500"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-medium mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-white focus:outline-none focus:border-red-500"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-semibold transition"
          >
            {busy ? 'Memproses...' : isSignUp ? 'Daftar & Mulai Free Trial 14 Hari' : 'Masuk ke Konekta'}
          </button>
        </form>

        <div className="text-center text-xs text-slate-400">
          {isSignUp ? 'Sudah punya akun?' : 'Belum punya workspace?'}{' '}
          <button
            type="button"
            onClick={() => setIsSignUp(!isSignUp)}
            className="text-red-400 hover:text-red-300 font-semibold"
          >
            {isSignUp ? 'Login di sini' : 'Daftar gratis'}
          </button>
        </div>
      </div>
    </main>
  );
}

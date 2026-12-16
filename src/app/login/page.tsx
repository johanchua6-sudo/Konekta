'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { KonektaLogo } from '@/components/KonektaLogo';
import { Notice } from '@/components/ui';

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
          'Akun dibuat. Buka email konfirmasi yang kami kirim, lalu masuk di sini.'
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
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <KonektaLogo />
        <div className="stagger mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 key={`title-${isSignUp}`} className="text-[28px] font-semibold leading-9">{isSignUp ? 'Buat akun' : 'Masuk ke workspace'}</h1>
          <p key={`note-${isSignUp}`} className="mt-2 text-sm leading-[22px] text-ink-2">
            {isSignUp ? 'Coba gratis 14 hari, lalu pilih paket yang sesuai' : 'Balas pelanggan dan lanjutkan deal dari tempat terakhir'}
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            {errorMsg && <Notice tone="error">{errorMsg}</Notice>}
            {infoMsg && <Notice>{infoMsg}</Notice>}
            {isSignUp && (
              <label className="anim-rise block">
                <span className="label">Nama lengkap</span>
                <input required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="field h-11" />
              </label>
            )}
            <label className="block">
              <span className="label">Email kerja</span>
              <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@perusahaan.co.id" className="field h-11" />
            </label>
            <label className="block">
              <span className="label">Password</span>
              <input
                required
                type="password"
                minLength={6}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field h-11"
              />
              {isSignUp && <span className="mt-1 block text-xs text-ink-3">Minimal 6 karakter</span>}
            </label>
            <button type="submit" disabled={busy} className="btn-primary h-11 w-full">
              {busy ? 'Memproses' : isSignUp ? 'Buat akun' : 'Masuk'}
            </button>
          </form>

          <p className="mt-6 text-[13px] text-ink-2">
            {isSignUp ? 'Sudah punya akun?' : 'Belum punya akun?'}{' '}
            <button
              type="button"
              onClick={() => {
                setIsSignUp(!isSignUp);
                setErrorMsg('');
              }}
              className="font-medium text-ink underline decoration-brand decoration-2 underline-offset-4"
            >
              {isSignUp ? 'Masuk' : 'Daftar'}
            </button>
          </p>
        </div>
      </div>

      {/* Product preview: one chat turning into one deal. */}
      <div aria-hidden="true" className="relative hidden overflow-hidden bg-nav text-white lg:flex lg:flex-col lg:justify-center">
        <span className="cut -top-10 bottom-[-40px] right-[18%] !w-16 opacity-90 anim-cut" />
        <div className="relative mx-auto w-full max-w-md space-y-3 px-8">
          <div className="anim-rise max-w-[85%] rounded-xl rounded-tl bg-white px-4 py-3 text-ink shadow-float" style={{ animationDelay: '250ms' }}>
            <div className="flex justify-between text-xs text-ink-3">
              <span>Nadia Pratama</span>
              <span>09.41</span>
            </div>
            <p className="mt-1 text-sm leading-[22px]">Kami tertarik paket untuk 12 cabang. Boleh minta proposalnya?</p>
          </div>
          <div className="anim-rise ml-auto max-w-[85%] rounded-xl rounded-tr border border-white/10 bg-nav-raised px-4 py-3 shadow-float" style={{ animationDelay: '550ms' }}>
            <div className="flex justify-between text-xs text-nav-muted">
              <span>Tim sales</span>
              <span>09.43</span>
            </div>
            <p className="mt-1 text-sm leading-[22px]">Siap Bu Nadia, proposalnya kami kirim siang ini.</p>
          </div>
          <div className="anim-rise !mt-8 rounded-xl bg-white p-4 text-ink shadow-float" style={{ animationDelay: '900ms' }}>
            <div className="flex justify-between text-xs text-ink-3">
              <span>Deal baru</span>
              <span>Negosiasi</span>
            </div>
            <div className="mt-2 text-sm font-medium">Lisensi tahunan 12 cabang</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">Rp 48.000.000</div>
          </div>
        </div>
      </div>
    </main>
  );
}

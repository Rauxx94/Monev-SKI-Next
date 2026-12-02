'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, User, AlertCircle, Loader2, Eye, EyeOff, ShieldCheck } from 'lucide-react';

const demoAccounts = [
  { label: 'Administrator', username: 'admin' },
  { label: 'PIC Keuangan', username: 'keuangan' },
  { label: 'PIC Perencanaan', username: 'perencanaan' },
  { label: 'PIC Kepegawaian', username: 'kepegawaian' },
  { label: 'Anggota SKI', username: 'anggota' },
  { label: 'Ketua SKI', username: 'ketua' },
  { label: 'Pimpinan', username: 'pimpinan' },
  { label: 'Auditor Itjen', username: 'itjen' },
];

export default function LoginPage() {
  const router = useRouter();
  const [nipUsername, setNipUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [demoUsername, setDemoUsername] = useState('');

  const submitLogin = async (username: string, loginPassword: string) => {
    setLoading(true);
    setErrorMessage('');

    try {
      const res = await fetch('http://localhost:3001/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nip_username: username,
          password: loginPassword,
        }),
      });

      const data: {
        message?: string;
        access_token?: string;
        user?: Record<string, unknown>;
      } = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Login gagal. Periksa kembali NIP/Username dan kata sandi.');
      }

      if (!data.access_token || !data.user) {
        throw new Error('Respons login tidak lengkap. Silakan coba kembali.');
      }

      localStorage.setItem('monev_token', data.access_token);
      localStorage.setItem('monev_user', JSON.stringify(data.user));
      router.push('/');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Login gagal. Silakan coba kembali.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    return submitLogin(nipUsername, password);
  };

  const handleDemoLogin = (username: string) => {
    setNipUsername(username);
    setPassword('password123');
    return submitLogin(username, 'password123');
  };

  return (
    <main className="min-h-screen min-h-[100dvh] grid bg-[#087066] text-slate-900 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section className="flex min-h-[min(260px,40svh)] flex-col justify-center px-5 py-7 text-white md:min-h-screen md:px-8 lg:px-14 md:py-10">
        <div className="mx-auto mb-5 flex items-center gap-3.5 md:mx-0 md:mb-8">
          <div className="grid h-[60px] w-[60px] shrink-0 place-items-center rounded-full border-[8px] border-white/15 bg-white text-[14px] font-extrabold text-[#075e57] shadow-sm">
            BBPK
          </div>
          <div className="leading-tight">
            <p className="text-[19px] font-bold">BBPK Jakarta</p>
            <p className="mt-0.5 text-sm opacity-85">Balai Besar Pelatihan Kesehatan</p>
          </div>
        </div>

        <div className="text-center md:text-left">
          <h1 className="m-0 text-[34px] font-extrabold leading-none tracking-[-1.5px] md:text-[clamp(40px,6vw,68px)]">
            MONEV SKI
          </h1>
          <div className="mx-auto my-4 h-[5px] w-20 rounded-full bg-[#5eead4] md:mx-0 md:my-5" />
          <p className="mx-auto max-w-[460px] text-[14px] leading-[1.55] md:mx-0 md:text-[18px]">
            Monitoring kepatuhan internal BBPK Jakarta.
          </p>
          <div className="mx-auto my-4 h-px max-w-[520px] bg-white/25 md:mx-0 md:my-5" />
          <p className="text-[11px] opacity-85 md:text-xs">
            Sekretariat Jenderal, Kementerian Kesehatan RI · (021) 7657625
          </p>
        </div>
      </section>

      <section className="flex items-center justify-center bg-[#087066] px-3.5 pb-8 pt-4 md:px-7 md:py-7">
        <div className="w-full max-w-[420px] rounded-[20px] bg-white p-5 shadow-[0_8px_24px_rgba(0,0,0,.12)] md:p-6 lg:p-8">
          <h2 className="mb-1 text-[26px] font-bold tracking-tight text-[#075e57] md:text-[28px]">
            Masuk Sistem
          </h2>
          <p className="mb-[18px] text-sm text-slate-500">
            Masuk dengan akun BBPK Jakarta.
          </p>

          {errorMessage && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleLogin}>
            <label className="block text-xs font-semibold text-slate-500">
              Username / NIP
            </label>
            <div className="relative mb-3.5 mt-1.5">
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#0a8f83]">
                <User className="h-[18px] w-[18px]" />
              </span>
              <input
                type="text"
                required
                value={nipUsername}
                onChange={(e) => setNipUsername(e.target.value)}
                placeholder="Username atau NIP"
                className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-11 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0d9488] focus:bg-white focus:ring-2 focus:ring-[#0d9488]/10"
              />
            </div>

            <label className="block text-xs font-semibold text-slate-500">
              Kata Sandi
            </label>
            <div className="relative mb-4 mt-1.5">
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#0a8f83]">
                <Lock className="h-[18px] w-[18px]" />
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-11 py-3 pr-11 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0d9488] focus:bg-white focus:ring-2 focus:ring-[#0d9488]/10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute right-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-slate-500 hover:bg-slate-100"
              >
                {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0a8f83] px-4 text-[15px] font-semibold text-white shadow-[0_2px_6px_rgba(10,143,131,.25)] transition hover:-translate-y-px hover:bg-[#087066] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-[18px] w-[18px]" />
                  <span>Masuk ke Sistem</span>
                </>
              )}
            </button>
          </form>

          {process.env.NODE_ENV !== 'production' && (
            <section className="mt-5 border-t border-slate-200 pt-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-700">Akses Cepat Pengujian</h3>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                  Lokal
                </span>
              </div>
              <label htmlFor="demoAccount" className="sr-only">
                Pilih akun pengujian
              </label>
              <select
                id="demoAccount"
                value={demoUsername}
                disabled={loading}
                onChange={(event) => {
                  const username = event.target.value;
                  setDemoUsername(username);
                  if (username) void handleDemoLogin(username);
                }}
                className="h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 outline-none transition focus:border-[#0d9488] focus:bg-white focus:ring-2 focus:ring-[#0d9488]/10 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">Pilih akun untuk langsung masuk</option>
                {demoAccounts.map((account) => (
                  <option key={account.username} value={account.username}>
                    {account.label}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-[10px] leading-4 text-slate-500">
                Menggunakan akun uji dari seed lokal. Shortcut ini hanya tampil di mode non-produksi.
              </p>
            </section>
          )}

          <div className="my-4 h-px bg-slate-200" />
          <p className="m-0 text-center text-xs text-slate-500">
            Bantuan:{' '}
            <a
              href="https://portal.bbpkjakarta.or.id"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#0a8f83]"
            >
              Portal BBPK
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}
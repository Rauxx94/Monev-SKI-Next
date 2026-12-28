'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Lock, User, AlertCircle, Loader2, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import { LanguageSwitch } from '@/components/layout/LanguageSwitch';

export default function LoginPage() {
  const router = useRouter();
  const { tr } = useLang();
  const [nipUsername, setNipUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const submitLogin = async (username: string, loginPassword: string) => {
    setLoading(true);
    setErrorMessage('');

    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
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

  return (
    <main className="min-h-screen min-h-[100dvh] flex flex-col bg-[#f4f8f7] text-slate-900 md:grid md:grid-cols-2">
      {/* Left Hero Panel with Gradient & Decorative Accents */}
      <section
        className="relative flex shrink-0 flex-col justify-center overflow-hidden px-5 py-6 text-white md:min-h-screen md:px-12 md:py-10 lg:px-16"
        style={{
          background:
            'linear-gradient(135deg, #0d9488 0%, #075e57 62%, #064e48 100%)',
        }}
      >
        {/* Decorative Circle & Dot-Grid Accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-[2px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-24 h-72 w-72 rounded-full bg-teal-300/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-10 bottom-10 h-40 w-40 rounded-full border border-white/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />

        <div className="relative z-10 mx-auto w-full max-w-[520px] md:mx-0">
          <div className="mb-3 flex items-center gap-3 md:mb-8 md:gap-3.5">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/30 bg-white p-1.5 shadow-md md:h-[54px] md:w-[54px] md:rounded-2xl">
              <Image
                src="/assets/images/logo-kemenkes-bbpk.png"
                alt="Logo BBPK Jakarta"
                width={42}
                height={42}
                className="h-full w-full object-contain"
                priority
              />
            </div>
            <div className="leading-tight">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-teal-100/90 md:text-[11px]">
                Kementerian Kesehatan RI
              </p>
              <p className="mt-0.5 text-base font-extrabold tracking-tight text-white md:text-lg">
                BBPK JAKARTA
              </p>
            </div>
          </div>

          <h1 className="m-0 text-[26px] font-extrabold leading-tight tracking-[-0.6px] text-white md:text-[44px] md:tracking-[-0.8px]">
            MONEV SKI
          </h1>

          <div className="mt-4 hidden flex-wrap gap-2 md:flex">
            {[
              tr('Jadwal Pengawasan', 'Supervision Schedule'),
              tr('Unggah & Tindak Lanjut', 'Upload & Follow-Up'),
              tr('Reviu & Persetujuan', 'Review & Approval'),
              tr('Jejak Audit', 'Audit Trail'),
            ].map((pill) => (
              <span
                key={pill}
                className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11.5px] font-semibold text-white backdrop-blur-xs"
              >
                {pill}
              </span>
            ))}
          </div>

          <p className="mt-2 max-w-[460px] text-[13px] leading-relaxed text-teal-50/95 md:mt-5 md:text-[15.5px]">
            {tr(
              'Pemantauan reviu, tindak lanjut, dan repositori eviden Satuan Kepatuhan Internal dalam satu tempat.',
              'Monitor reviews, follow-ups, and Internal Compliance Unit evidence repository in one place.',
            )}
          </p>

          <div className="my-5 hidden h-px max-w-[460px] bg-white/20 md:block" />
          <p className="hidden text-xs text-teal-100/80 md:block">
            {tr(
              'Sekretariat Jenderal, Kementerian Kesehatan RI · (021) 7657625',
              'Secretariat General, Ministry of Health RI · (021) 7657625',
            )}
          </p>
        </div>
      </section>

      {/* Right Login Card Panel */}
      <section className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#f4f8f7] px-4 py-6 md:px-8 md:py-10">
        <div className="absolute right-4 top-4 z-20 md:right-6 md:top-6">
          <LanguageSwitch />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-teal-500/5"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-16 h-64 w-64 rounded-full bg-emerald-500/5"
        />

        <div className="relative z-10 w-full max-w-[400px] rounded-[20px] border border-slate-200/80 bg-white p-6 shadow-[0_14px_40px_rgba(15,23,42,0.08)] md:p-8">
          <h2 className="mb-1 text-[23px] font-bold tracking-tight text-slate-900">
            {tr('Masuk MONEV SKI', 'Sign In to MONEV SKI')}
          </h2>
          <p className="mb-5 text-[13px] text-slate-500">
            {tr('Gunakan akun pegawai penugasan BBPK Jakarta.', 'Use your assigned BBPK Jakarta employee account.')}
          </p>

          {errorMessage && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleLogin}>
            <label className="block text-xs font-semibold text-slate-600">
              {tr('NIP / Nama Pengguna', 'NIP / Username')}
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
                placeholder={tr('Nama pengguna atau NIP', 'Username or NIP')}
                className="h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-11 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0d9488] focus:bg-white focus:ring-2 focus:ring-[#0d9488]/10"
              />
            </div>

            <label className="block text-xs font-semibold text-slate-600">
              {tr('Kata Sandi', 'Password')}
            </label>
            <div className="relative mb-5 mt-1.5">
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
                  <span>{tr('Memverifikasi...', 'Verifying...')}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-[18px] w-[18px]" />
                  <span>{tr('Masuk ke Sistem', 'Sign In')}</span>
                </>
              )}
            </button>
          </form>

          <p className="mt-4 text-center text-[11.5px] text-slate-500">
            {tr('Belum punya akses? Hubungi admin SKI.', 'Need access? Contact SKI admin.')} ·{' '}
            <a
              href="https://portal.bbpkjakarta.or.id"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#0a8f83] hover:underline"
            >
              Portal BBPK ↗
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}
'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Camera,
  Check,
  Eye,
  EyeOff,
  Lock,
  Save,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useAppProfile } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { useLang } from '@/lib/i18n';

interface ProfileResponse {
  id_user: string;
  nama_lengkap: string;
  nip_username: string;
  role: string;
  unit: string | null;
}

const ROLE_LABELS: Record<string, string> = {
  'role-adm': 'Admin',
  'role-pic': 'PIC',
  'role-ang': 'Anggota SKI',
  'role-ket': 'Ketua SKI',
  'role-pim': 'Pimpinan',
  'role-itj': 'Itjen',
};

export default function ProfilePage() {
  const { tr } = useLang();
  const sessionProfile = useAppProfile();
  const [idUser, setIdUser] = useState(sessionProfile?.id_user ?? '');
  const [namaLengkap, setNamaLengkap] = useState(sessionProfile?.nama_lengkap ?? '');
  const [nipUsername, setNipUsername] = useState(sessionProfile?.nip_username ?? '');
  const [role, setRole] = useState(sessionProfile?.role ?? '');
  const [unit, setUnit] = useState<string | null>(sessionProfile?.unit ?? null);

  const [passwordLama, setPasswordLama] = useState('');
  const [passwordBaru, setPasswordBaru] = useState('');
  const [konfirmasiPassword, setKonfirmasiPassword] = useState('');

  const [showCurPass, setShowCurPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfPass, setShowConfPass] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [photoHint, setPhotoHint] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<ProfileResponse>('/auth/profile')
      .then((data) => {
        if (!active) return;
        setIdUser(data.id_user);
        setNamaLengkap(data.nama_lengkap);
        setNipUsername(data.nip_username);
        setRole(data.role);
        setUnit(data.unit);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat profil pengguna.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const isAdmin = role === 'role-adm' || role.toLowerCase() === 'admin';
  const humanRole = ROLE_LABELS[role] ?? role;
  const initials = (namaLengkap || 'AK')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('')
    .toUpperCase();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (passwordBaru && passwordBaru !== konfirmasiPassword) {
      setErrorMessage('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setSaving(true);
    try {
      const payload: {
        nama_lengkap: string;
        nip_username: string;
        password_lama?: string;
        password_baru?: string;
      } = {
        nama_lengkap: namaLengkap.trim(),
        nip_username: nipUsername.trim(),
      };

      if (passwordBaru) {
        payload.password_lama = passwordLama;
        payload.password_baru = passwordBaru;
      }

      const result = await apiRequest<{ message: string; user: ProfileResponse }>(
        '/auth/profile',
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        },
      );

      localStorage.setItem('monev_user', JSON.stringify(result.user));
      setPasswordLama('');
      setPasswordBaru('');
      setKonfirmasiPassword('');
      setSuccessMessage('Profil dan kredensial akun berhasil diperbarui.');
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memperbarui profil.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-stack">
      {/* Navigation / Status Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <Link href="/" className="btn o sm" style={{ textDecoration: 'none' }}>
          <ArrowLeft size={14} /> {tr('Kembali ke Dasbor', 'Back to Dashboard')}
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="tag ok" style={{ fontWeight: 700, fontSize: 12 }}>
            {tr('Akun Aktif Terverifikasi', 'Verified Active Account')}
          </span>
          <span className="tag" style={{ fontWeight: 700, fontSize: 12 }}>
            {humanRole}
          </span>
        </div>
      </div>

      {errorMessage && (
        <p className="notice" role="alert">
          {errorMessage}
        </p>
      )}
      {successMessage && (
        <p className="tag ok" role="status">
          {successMessage}
        </p>
      )}

      {/* 2-Column Responsive Grid Layout */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* KOLOM KIRI: Kartu Ringkasan Akun */}
        <div
          style={{
            background: '#ffffff',
            border: '1px solid var(--bd)',
            borderRadius: 18,
            padding: 24,
            boxShadow: '0 4px 20px rgba(0,0,0,.04)',
            textAlign: 'center',
          }}
        >
          <div style={{ position: 'relative', width: 96, height: 96, margin: '0 auto 16px' }}>
            <div
              style={{
                width: 96,
                height: 96,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #0d9488, #075e57)',
                color: '#ffffff',
                display: 'grid',
                placeItems: 'center',
                fontSize: 32,
                fontWeight: 800,
                letterSpacing: 1,
                boxShadow: '0 8px 24px rgba(10,143,131,.3)',
                border: '3px solid #ffffff',
              }}
            >
              {initials}
            </div>
            <span
              style={{
                position: 'absolute',
                bottom: 4,
                right: 4,
                width: 16,
                height: 16,
                borderRadius: '50%',
                background: '#16a34a',
                border: '2.5px solid #ffffff',
                boxShadow: '0 2px 6px rgba(0,0,0,.15)',
              }}
              title="Status Akun: Aktif"
            />
          </div>

          <h3 style={{ margin: '0 0 4px', fontSize: 18, color: '#0f172a', fontWeight: 700 }}>
            {namaLengkap || 'Pengguna'}
          </h3>
          <div style={{ fontSize: 12.5, color: '#64748b', marginBottom: 12 }}>
            NIP / Username: <b style={{ color: '#0f172a' }}>{nipUsername}</b>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: '#e6f4f1',
              color: '#006a55',
              padding: '5px 12px',
              borderRadius: 99,
              fontSize: 12,
              fontWeight: 700,
              marginBottom: 16,
            }}
          >
            <ShieldCheck size={13} /> {humanRole}
          </div>

          <div
            style={{
              background: '#f8fafc',
              border: '1px dashed var(--bd)',
              borderRadius: 14,
              padding: 14,
              marginBottom: 18,
            }}
          >
            <button
              type="button"
              className="btn o sm"
              onClick={() => setPhotoHint(true)}
              style={{
                width: '100%',
                justifyContent: 'center',
                fontSize: 12.5,
                padding: '8px 12px',
                borderRadius: 10,
              }}
            >
              <Camera size={15} /> Ganti Foto Profil
            </button>
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 8, lineHeight: 1.4 }}>
              Format berkas foto: JPG / PNG, maksimal 2MB.
              <br />
              <span style={{ color: '#d97706', fontWeight: 600 }}>
                {photoHint
                  ? 'Fitur unggah foto profil kustom sedang disiapkan.'
                  : '*) Fitur unggah foto kustom sedang disiapkan.'}
              </span>
            </div>
          </div>

          <div
            style={{
              textAlign: 'left',
              borderTop: '1px solid var(--bd)',
              paddingTop: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              fontSize: 12.5,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ color: '#64748b' }}>Unit Kerja:</span>
              <b style={{ color: '#0f172a', textAlign: 'right' }}>
                {unit || 'Internal SKI / Pimpinan'}
              </b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ color: '#64748b' }}>ID Akun:</span>
              <code
                style={{
                  fontSize: 11,
                  background: '#f1f5f9',
                  padding: '2px 6px',
                  borderRadius: 4,
                  color: '#475569',
                }}
              >
                {idUser}
              </code>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ color: '#64748b' }}>Instansi:</span>
              <span style={{ fontWeight: 600, color: '#0f172a' }}>
                BBPK Jakarta - Kemenkes RI
              </span>
            </div>
          </div>
        </div>

        {/* KOLOM KANAN: Formulir Pembaruan Profil & Keamanan Password */}
        <form
          onSubmit={handleSubmit}
          style={{
            background: '#ffffff',
            border: '1px solid var(--bd)',
            borderRadius: 18,
            padding: '26px 28px',
            boxShadow: '0 4px 20px rgba(0,0,0,.04)',
          }}
        >
          <div style={{ borderBottom: '1px solid var(--bd)', paddingBottom: 14, marginBottom: 20 }}>
            <h3
              style={{
                margin: '0 0 4px',
                fontSize: 17,
                color: '#0f172a',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <UserRound size={18} color="#006a55" />
              Perbarui Informasi Akun &amp; Keamanan
            </h3>
            <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>
              Kelola nama lengkap kedinasan Anda dan ganti kata sandi secara berkala untuk menjaga keamanan akun.
            </p>
          </div>

          {/* 1. DATA IDENTITAS */}
          <div style={{ marginBottom: 22 }}>
            <h4
              style={{
                margin: '0 0 12px',
                fontSize: 13.5,
                color: '#006a55',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <CalendarDays size={15} />
              1. Data Diri Pegawai
            </h4>

            <div className="field" style={{ marginBottom: 16 }}>
              <label htmlFor="prof-nama">
                Nama Lengkap &amp; Gelar <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                id="prof-nama"
                type="text"
                required
                value={namaLengkap}
                onChange={(e) => setNamaLengkap(e.target.value)}
                placeholder="Contoh: Dr. Budi Prasetyo, S.Kom., M.M."
              />
              <small style={{ color: '#64748b', fontSize: 11.5 }}>
                Gunakan nama resmi kedinasan yang akan tertera pada jejak audit dan lembar eviden pengawasan.
              </small>
            </div>

            <div className="field">
              <label htmlFor="prof-nip">
                NIP / Username Login <span style={{ color: '#ef4444' }}>*</span>
              </label>
              {isAdmin ? (
                <>
                  <input
                    id="prof-nip"
                    type="text"
                    required
                    value={nipUsername}
                    onChange={(e) => setNipUsername(e.target.value)}
                    style={{ borderColor: '#0d9488' }}
                  />
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: 12,
                      color: '#006a55',
                      fontWeight: 600,
                    }}
                  >
                    <Check size={13} />
                    Hak Akses Administrator: Anda berhak mengubah NIP / Username akun ini.
                  </div>
                </>
              ) : (
                <>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="prof-nip"
                      type="text"
                      value={nipUsername}
                      readOnly
                      style={{
                        paddingRight: 38,
                        background: '#f8fafc',
                        cursor: 'not-allowed',
                        color: '#64748b',
                      }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        right: 12,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: '#64748b',
                      }}
                      title="Terkunci"
                    >
                      <Lock size={15} />
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      color: '#b91c1c',
                      background: '#fef2f2',
                      border: '1px solid #fee2e2',
                      padding: '6px 12px',
                      borderRadius: 8,
                    }}
                  >
                    <AlertCircle size={14} style={{ flexShrink: 0 }} />
                    NIP / Username terkunci. Sesuai kebijakan tata kelola sistem, hanya Administrator yang berwenang mengubah NIP/Username.
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 2. KEAMANAN & UBAH KATA SANDI */}
          <div style={{ borderTop: '1px solid var(--bd)', paddingTop: 20, marginBottom: 24 }}>
            <h4
              style={{
                margin: '0 0 6px',
                fontSize: 13.5,
                color: '#006a55',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Lock size={15} />
              {tr('2. Ubah Kata Sandi (Opsional)', '2. Change Password (Optional)')}
            </h4>
            <p style={{ margin: '0 0 14px', fontSize: 12, color: '#64748b' }}>
              {tr(
                'Kosongkan seluruh kolom kata sandi di bawah jika Anda tidak ingin mengubah kata sandi akun saat ini.',
                'Leave all password fields below empty if you do not want to change your current password.',
              )}
            </p>

            <div className="field" style={{ marginBottom: 14 }}>
              <label htmlFor="prof-cur-pass">{tr('Kata Sandi Saat Ini', 'Current Password')}</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  id="prof-cur-pass"
                  type={showCurPass ? 'text' : 'password'}
                  value={passwordLama}
                  onChange={(e) => setPasswordLama(e.target.value)}
                  placeholder="Masukkan kata sandi saat ini..."
                />
                <button
                  type="button"
                  className="btn o sm"
                  onClick={() => setShowCurPass((v) => !v)}
                  style={{ padding: '0 12px' }}
                  aria-label="Lihat kata sandi saat ini"
                >
                  {showCurPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                gap: 12,
              }}
            >
              <div className="field">
                <label htmlFor="prof-new-pass">Kata Sandi Baru</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    id="prof-new-pass"
                    type={showNewPass ? 'text' : 'password'}
                    value={passwordBaru}
                    onChange={(e) => setPasswordBaru(e.target.value)}
                    placeholder="Minimal 6 karakter..."
                  />
                  <button
                    type="button"
                    className="btn o sm"
                    onClick={() => setShowNewPass((v) => !v)}
                    style={{ padding: '0 12px' }}
                    aria-label="Lihat kata sandi baru"
                  >
                    {showNewPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div className="field">
                <label htmlFor="prof-conf-pass">Konfirmasi Kata Sandi Baru</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    id="prof-conf-pass"
                    type={showConfPass ? 'text' : 'password'}
                    value={konfirmasiPassword}
                    onChange={(e) => setKonfirmasiPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru..."
                  />
                  <button
                    type="button"
                    className="btn o sm"
                    onClick={() => setShowConfPass((v) => !v)}
                    style={{ padding: '0 12px' }}
                    aria-label="Lihat konfirmasi kata sandi"
                  >
                    {showConfPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: 12,
              borderTop: '1px solid var(--bd)',
              paddingTop: 20,
            }}
          >
            <Link href="/" className="btn o" style={{ textDecoration: 'none' }}>
              Batal / Kembali
            </Link>
            <button type="submit" className="btn" disabled={saving}>
              <Save size={16} />
              {saving ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

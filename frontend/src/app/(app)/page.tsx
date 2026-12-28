'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  ShieldAlert,
} from 'lucide-react';
import { useAppProfile } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import {
  formatAuditAction,
  formatAuditRole,
  formatAuditTarget,
  splitAuditDateTimeWib,
} from '@/lib/audit-format';
import { useLang, type Lang } from '@/lib/i18n';

interface DashboardModuleProgress {
  id_modul: string;
  nama_modul: string;
  id_unit: string;
  nama_unit: string;
  total_indikator: number;
  terpenuhi: number;
  pct: number;
  tenggat_unggah: string | null;
  nama_periode: string | null;
}

interface DashboardResponse {
  role: string;
  itjen_summary: {
    total_files: number;
    modules_with_evidence: number;
    latest_upload_at: string | null;
  } | null;
  progress_metrics: {
    active_modules_count: number;
    total_units: number;
    total_indicators: number;
    fulfilled_indicators: number;
    completion_pct: number;
    revision_count: number;
    queue_review_count: number;
    verified_count: number;
    overdue_count: number;
    earliest_deadline: string | null;
    earliest_module_id: string | null;
    modules: DashboardModuleProgress[];
  } | null;
  activity_logs: Array<{
    id_log: string;
    nama_lengkap: string;
    role_saat_aksi: string;
    jenis_aksi: string;
    objek_target: string;
    timestamp_aktivitas: string;
  }>;
}

function formatDateLocalized(iso: string | null, locale: string): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function getWibGreeting(nama: string, lang: Lang): string {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
  const hour = Number(hourStr);
  const sapaan =
    lang === 'en'
      ? hour < 12
        ? 'Good morning'
        : hour < 17
          ? 'Good afternoon'
          : 'Good evening'
      : hour < 11
        ? 'Selamat pagi'
        : hour < 15
          ? 'Selamat siang'
          : hour < 18
            ? 'Selamat sore'
            : 'Selamat malam';
  return `${sapaan}, ${nama}`;
}

interface DashboardActivityLog {
  id_log: string;
  nama_lengkap: string;
  role_saat_aksi: string;
  jenis_aksi: string;
  objek_target: string;
  timestamp_aktivitas: string;
}

function DashboardActivityPanel({
  logs,
  title,
  canViewAudit,
}: {
  logs: DashboardActivityLog[];
  title: string;
  canViewAudit?: boolean;
}) {
  const { tr, dateLocale } = useLang();
  const [tab, setTab] = useState<'all' | 'upload' | 'activity'>('all');

  const filtered = logs.filter((log) => {
    const act = log.jenis_aksi.toLowerCase();
    const isUpload =
      act.includes('upload') ||
      act.includes('unggah') ||
      act.includes('hapus') ||
      act.includes('eviden');
    if (tab === 'upload') return isUpload;
    if (tab === 'activity') return !isUpload;
    return true;
  });

  const uniqueUsers = Array.from(
    new Map(logs.map((l) => [l.nama_lengkap, l])).values(),
  );

  return (
    <aside className="dash-activity-aside">
      <div className="upl-side-tabs">
        {(
          [
            ['all', tr('Semua', 'All')],
            ['upload', tr('Unggahan', 'Uploads')],
            ['activity', tr('Aktivitas', 'Activity')],
          ] as const
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            className={`upl-side-tab-btn ${tab === tabKey ? 'active' : ''}`}
            onClick={() => setTab(tabKey)}
          >
            {label}
          </button>
        ))}
      </div>

      <div>
        <div className="upl-sec-subtitle">{tr('PENGGUNA TERLIBAT', 'ACTIVE USERS')}</div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>
          {tr('Terlihat pada aktivitas terbaru', 'Seen in recent activity')}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div className="upl-avatar-stack">
            {uniqueUsers.slice(0, 5).map((u, idx) => (
              <div
                key={u.nama_lengkap}
                className="upl-avatar-circle"
                style={{
                  background:
                    idx % 3 === 0 ? '#d97706' : idx % 3 === 1 ? '#006a55' : '#0284c7',
                }}
                title={`${u.nama_lengkap} (${u.role_saat_aksi})`}
              >
                {u.nama_lengkap.slice(0, 1).toUpperCase()}
              </div>
            ))}
          </div>
          <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
            {uniqueUsers.length} {tr('Pengguna Terlibat', 'Active Users')}
          </span>
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}>
          <div className="upl-sec-subtitle" style={{ marginBottom: 0 }}>{title}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>
              {filtered.length} {tr('aktivitas', 'activities')}
            </span>
            {canViewAudit && (
              <Link href="/audit" style={{ fontSize: 11, fontWeight: 700, color: '#0a8f83', textDecoration: 'none' }}>
                {tr('Semua →', 'All →')}
              </Link>
            )}
          </div>
        </div>
        <div className="upl-timeline-wrap" style={{ gap: 8 }}>
          {filtered.length === 0 ? (
            <div style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic' }}>
              {tr('Belum ada aktivitas tercatat.', 'No activity recorded yet.')}
            </div>
          ) : (
            filtered.slice(0, 12).map((log) => {
              const { date, time } = splitAuditDateTimeWib(log.timestamp_aktivitas, dateLocale, false);
              return (
                <div
                  key={log.id_log}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 transition hover:border-teal-600/30 hover:bg-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-bold leading-snug text-slate-900">
                      {formatAuditAction(log.jenis_aksi, tr)}
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-teal-200/80 bg-teal-50 px-1.5 py-0.5 text-[10.5px] font-bold text-[#075e57]">
                      <Clock size={10} />
                      {time}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700">{log.nama_lengkap}</span>
                    <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {formatAuditRole(log.role_saat_aksi, tr)}
                    </span>
                    <span>· {date}</span>
                  </div>
                  {log.objek_target && (
                    <div
                      className="mt-1.5 line-clamp-2 rounded-md border border-slate-200/80 bg-white px-2 py-1 text-[11px] text-slate-600"
                      title={formatAuditTarget(log.objek_target, tr)}
                    >
                      {formatAuditTarget(log.objek_target, tr)}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}

export default function DashboardPage() {
  const profile = useAppProfile();
  const { lang, tr, dateLocale } = useLang();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<DashboardResponse>('/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat dashboard.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="card">
        <p style={{ margin: 0, color: '#64748b' }}>Memuat ringkasan pengawasan...</p>
      </div>
    );
  }

  if (errorMessage) {
    return <p className="notice" role="alert">{errorMessage}</p>;
  }

  if (!data || !profile) {
    return null;
  }

  // =========================================================
  // DASHBOARD KHUSUS ITJEN (RF-25: TANPA METRIK PROGRES)
  // =========================================================
  if (data.role === 'role-itj' && data.itjen_summary) {
    return (
      <div className="page-stack">
        <header className="hero">
          <div>
            <h1>{tr('Dasbor Audit Independen (Itjen)', 'Independent Audit Dashboard (Inspectorate)')}</h1>
            <p>
              {tr(
                'Akses baca repositori dokumen eviden dan jejak audit sistem MONEV SKI BBPK Jakarta.',
                'Read-only access to the evidence repository and audit trail of MONEV SKI BBPK Jakarta.',
              )}
            </p>
          </div>
          <Link className="btn" href="/repository">
            <FolderOpen size={16} /> {tr('Buka Repositori Eviden', 'Open Evidence Repository')}
          </Link>
        </header>

        <div className="dash-member-layout">
          <div className="dash-member-left">
            <div className="dash-member-kpis">
              <Link href="/repository" className="dash-kpi-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Total Berkas Eviden</div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                    {data.itjen_summary.total_files}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>dokumen di repositori</div>
                </div>
                <FileText size={20} color="#2563eb" />
              </Link>

              <Link href="/repository" className="dash-kpi-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Modul Berisi Berkas</div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#059669', marginTop: 4 }}>
                    {data.itjen_summary.modules_with_evidence}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>modul tersedia untuk uji petik</div>
                </div>
                <FolderOpen size={20} color="#059669" />
              </Link>

              <div className="dash-kpi-card" style={{ cursor: 'default' }}>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Unggahan Terbaru</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                    {formatDateLocalized(data.itjen_summary.latest_upload_at, dateLocale)}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>waktu unggah terakhir</div>
                </div>
                <Clock size={20} color="#9333ea" />
              </div>
            </div>

            <div className="card">
              <h2 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                {tr('Mode Akses Baca Saja Itjen', 'Inspectorate Read-Only Access')}
              </h2>
              <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.6 }}>
                {tr(
                  'Sesuai ketentuan tata kelola pengawasan, akun Inspektorat Jenderal memiliki akses baca penuh pada ',
                  'In accordance with supervision governance, the Inspectorate General account has full read access to ',
                )}
                <Link href="/repository" style={{ color: '#006a55', fontWeight: 700 }}>
                  {tr('Repositori Eviden', 'Evidence Repository')}
                </Link>{' '}
                {tr(
                  'dan Jejak Audit tanpa menampilkan metrik progres atau status persetujuan internal.',
                  'and Audit Trail without displaying internal progress metrics or approval statuses.',
                )}
              </p>
            </div>
          </div>

          <DashboardActivityPanel
            logs={data.activity_logs}
            title={tr('RIWAYAT AKTIVITAS SISTEM', 'SYSTEM ACTIVITY LOG')}
            canViewAudit={profile.permissions.aud?.can_view}
          />
        </div>
      </div>
    );
  }

  // =========================================================
  // DASHBOARD PIC, ANGGOTA SKI, KETUA SKI, PIMPINAN, ADMIN
  // =========================================================
  const metrics = data.progress_metrics;
  if (!metrics) return null;

  const isPic = data.role === 'role-pic';
  const isAnggota = data.role === 'role-ang';
  const isPimpinan = data.role === 'role-pim';

  const moduleTargetHref = isPic ? '/evidence' : isAnggota ? '/reviews' : '/monitoring';

  const donutRadius = 42;
  const donutCirc = 2 * Math.PI * donutRadius;
  const donutOffset =
    donutCirc - (Math.min(100, metrics.completion_pct) / 100) * donutCirc;

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0a8f83', marginBottom: 2 }}>
            {getWibGreeting(profile.nama_lengkap, lang)}
          </div>
          <h1>{tr('Dasbor Pengawasan', 'Supervision Dashboard')}</h1>
          <p>
            {tr(
              'Pantau kelengkapan eviden, progres modul, dan tenggat pengawasan secara langsung.',
              'Monitor evidence completeness, module progress, and supervision deadlines in real time.',
            )}
          </p>
        </div>
      </header>

      <div className="dash-member-layout">
        <div className="dash-member-left">
          {/* 4 KPI Cards sesuai Role (Tanpa Status Approval) */}
          <div className="dash-member-kpis">
            {isPic ? (
              <>
                <Link href="/evidence" className="dash-kpi-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{tr('Modul Unit Saya', 'My Unit Modules')}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                      {metrics.active_modules_count}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>{tr('modul aktif terjadwal', 'scheduled active modules')}</div>
                  </div>
                  <FolderOpen size={20} color="#2563eb" />
                </Link>
                <Link href="/evidence" className="dash-kpi-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{tr('Indikator Terpenuhi', 'Fulfilled Indicators')}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: '#059669', marginTop: 4 }}>
                      {metrics.fulfilled_indicators} / {metrics.total_indicators}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#059669' }}>{metrics.completion_pct}% {tr('selesai', 'completed')}</div>
                  </div>
                  <CheckCircle2 size={20} color="#059669" />
                </Link>
                <Link href="/evidence" className="dash-kpi-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{tr('Perlu Tindak Lanjut', 'Needs Follow-Up')}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: metrics.revision_count > 0 ? '#dc2626' : '#0f172a', marginTop: 4 }}>
                      {metrics.revision_count}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                      {metrics.revision_count > 0
                        ? tr('berkas perlu perbaikan', 'files need revision')
                        : tr('semua eviden aman', 'all evidence clear')}
                    </div>
                  </div>
                  <AlertCircle size={20} color="#dc2626" />
                </Link>
                <Link href="/evidence" className="dash-kpi-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{tr('Tenggat Terdekat', 'Nearest Deadline')}</div>
                    <div style={{ fontSize: 17, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                      {formatDateLocalized(metrics.earliest_deadline, dateLocale)}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>{tr('batas unggah WIB', 'upload deadline WIB')}</div>
                  </div>
                  <Clock size={20} color="#9333ea" />
                </Link>
              </>
            ) : (
              <>
                <div className="dash-kpi-card" style={{ cursor: 'default' }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                      {isPimpinan ? tr('Unit Kerja Terpantau', 'Monitored Work Units') : tr('Modul Terjadwal', 'Scheduled Modules')}
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                      {isPimpinan ? `${metrics.total_units} ${tr('Unit', 'Units')}` : metrics.active_modules_count}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                      {isPimpinan ? tr('satker BBPK Jakarta', 'BBPK Jakarta units') : `${metrics.total_indicators} ${tr('total indikator', 'total indicators')}`}
                    </div>
                  </div>
                  <Building2 size={20} color="#2563eb" />
                </div>

                <div className="dash-kpi-card" style={{ cursor: 'default' }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{tr('Capaian Indikator', 'Indicator Achievement')}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: '#059669', marginTop: 4 }}>
                      {metrics.completion_pct}%
                    </div>
                    <div style={{ fontSize: 11.5, color: '#059669' }}>
                      {metrics.fulfilled_indicators} / {metrics.total_indicators} {tr('terpenuhi', 'fulfilled')}
                    </div>
                  </div>
                  <CheckCircle2 size={20} color="#059669" />
                </div>

                <Link
                  href={isAnggota ? '/reviews' : '/monitoring'}
                  className="dash-kpi-card"
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div>
                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{tr('Antrean Evaluasi', 'Evaluation Queue')}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                      {metrics.queue_review_count}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>{tr('berkas menunggu telaah', 'files awaiting review')}</div>
                  </div>
                  <FileText size={20} color="#9333ea" />
                </Link>

                <div className="dash-kpi-card" style={{ cursor: 'default' }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{tr('Lewat Tenggat', 'Overdue')}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: metrics.overdue_count > 0 ? '#dc2626' : '#0f172a', marginTop: 4 }}>
                      {metrics.overdue_count}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>{tr('modul belum lengkap', 'incomplete modules')}</div>
                  </div>
                  <ShieldAlert size={20} color="#dc2626" />
                </div>
              </>
            )}
          </div>

          {/* Grid Modul / Unit */}
          <section className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                {isPic
                  ? tr('Daftar Modul Unit Kerja', 'Work Unit Modules')
                  : tr('Kepatuhan Pengumpulan per Modul', 'Submission Compliance by Module')}
              </h2>
              <span style={{ fontSize: 11.5, color: '#64748b' }}>
                {metrics.modules.length} {tr('modul aktif', 'active modules')}
              </span>
            </div>
            {metrics.modules.length === 0 ? (
              <p className="empty-state">{tr('Belum ada modul pengawasan aktif terjadwal.', 'No active scheduled supervision modules.')}</p>
            ) : (
              <div className="dash-member-unit-grid">
                {metrics.modules.map((m) => (
                  <Link key={m.id_modul} href={moduleTargetHref} className="dash-member-unit-card">
                    <div style={{ minWidth: 0 }}>
                      <div className="dash-member-unit-name">{m.nama_modul}</div>
                      <div className="dash-member-unit-meta">
                        {m.nama_unit} • {tr('Batas:', 'Due:')} {formatDateLocalized(m.tenggat_unggah, dateLocale)}
                      </div>
                    </div>
                    <span className={`dash-member-unit-badge ${m.terpenuhi === 0 ? 'pending' : ''}`}>
                      {m.terpenuhi === 0 ? tr('Belum Isi', 'Empty') : `${m.pct}%`}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Bottom Grid: Donut + Progres Bar */}
          <div className="dash-member-bottom">
            <section className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                {tr('Capaian Kelengkapan', 'Completion Rate')}
              </div>
              <svg width="112" height="112" viewBox="0 0 112 112">
                <circle cx="56" cy="56" r={donutRadius} fill="none" stroke="#e2e8f0" strokeWidth="10" />
                <circle
                  cx="56"
                  cy="56"
                  r={donutRadius}
                  fill="none"
                  stroke="#087066"
                  strokeWidth="10"
                  strokeDasharray={donutCirc}
                  strokeDashoffset={donutOffset}
                  strokeLinecap="round"
                  transform="rotate(-90 56 56)"
                />
                <text x="56" y="61" textAnchor="middle" fontSize="20" fontWeight="800" fill="#0f172a">
                  {metrics.completion_pct}%
                </text>
              </svg>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '4px 14px', fontSize: 12 }}>
                <span>
                  <strong style={{ color: '#059669' }}>{metrics.fulfilled_indicators}</strong> {tr('Terpenuhi', 'Fulfilled')}
                </span>
                <span>
                  <strong style={{ color: '#2563eb' }}>{metrics.queue_review_count}</strong> {tr('Antre', 'Queued')}
                </span>
                <span>
                  <strong style={{ color: '#dc2626' }}>{metrics.revision_count}</strong> {tr('Revisi', 'Revision')}
                </span>
              </div>
            </section>

            <section className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                  {tr('Progres Pemenuhan Modul', 'Module Fulfillment Progress')}
                </h2>
                <Link href={moduleTargetHref} style={{ fontSize: 12, fontWeight: 700, color: '#006a55', textDecoration: 'none' }}>
                  {tr('Buka Semua →', 'View All →')}
                </Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {metrics.modules.slice(0, 6).map((m) => (
                  <div key={m.id_modul}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                      <span style={{ fontWeight: 600, color: '#1e293b' }}>{m.nama_modul}</span>
                      <span style={{ color: '#64748b' }}>
                        {m.terpenuhi}/{m.total_indikator} ({m.pct}%)
                      </span>
                    </div>
                    <div style={{ height: 7, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
                      <div style={{ width: `${m.pct}%`, height: '100%', background: '#087066' }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>

        <DashboardActivityPanel
          logs={data.activity_logs}
          title={tr('RIWAYAT AKTIVITAS', 'ACTIVITY LOG')}
          canViewAudit={profile.permissions.aud?.can_view}
        />
      </div>
    </div>
  );
}

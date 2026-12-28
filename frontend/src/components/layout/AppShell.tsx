'use client';

import {
  createContext,
  useEffect,
  useRef,
  useState,
  useContext,
  type ReactNode,
} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Bell,
  Building2,
  CalendarDays,
  ClipboardCheck,
  ExternalLink,
  FileText,
  FolderOpen,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  ShieldCheck,
  Upload,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import { LanguageSwitch } from '@/components/layout/LanguageSwitch';

const MENU_KEYS = [
  'dash',
  'mod',
  'upl',
  'jdw',
  'mon',
  'rep',
  'rev',
  'apm',
  'exp',
  'aud',
  'usr',
  'hak',
] as const;

type MenuKey = (typeof MENU_KEYS)[number];

interface PermissionFlags {
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_download: boolean;
  can_approve: boolean;
}

type PermissionMap = Record<MenuKey, PermissionFlags>;

export interface SessionProfile {
  id_user: string;
  nip_username: string;
  nama_lengkap: string;
  role: string;
  unit: string | null;
  permissions: PermissionMap;
}

const AppProfileContext = createContext<SessionProfile | null>(null);

export function useAppProfile() {
  return useContext(AppProfileContext);
}

interface AppShellProps {
  children: ReactNode;
}

interface UpcomingDeadlineItem {
  id_modul: string;
  nama_modul: string;
  nama_unit: string;
  nama_periode: string;
  tenggat_unggah: string;
  days_left: number;
  is_overdue: boolean;
  is_locked: boolean;
  done_count: number;
  total_count: number;
  pending_count: number;
}

interface NotificationsSummary {
  pending_review_count: number;
  pending_deferred_count?: number;
  pending_approval_count: number;
  pending_revision_count: number;
  unuploaded_count: number;
  upload_action_count: number;
  upcoming_deadline_count: number;
  upcoming_deadlines: UpcomingDeadlineItem[];
}

interface MenuItem {
  key: MenuKey;
  label: string;
  labelEn: string;
  href: string | null;
  icon: LucideIcon;
}

interface MenuGroup {
  title: string;
  titleEn: string;
  items: MenuItem[];
}

const MENU_GROUPS: MenuGroup[] = [
  {
    title: 'Utama',
    titleEn: 'Main',
    items: [{ key: 'dash', label: 'Dasbor', labelEn: 'Dashboard', href: '/', icon: LayoutDashboard }],
  },
  {
    title: 'Pengawasan',
    titleEn: 'Supervision',
    items: [
      { key: 'mod', label: 'Master Modul & Format Acuan', labelEn: 'Master Modules & Templates', href: '/modules', icon: Layers },
      { key: 'jdw', label: 'Periode Pengawasan', labelEn: 'Supervision Periods', href: '/periods', icon: CalendarDays },
      { key: 'upl', label: 'Unggah Eviden', labelEn: 'Upload Evidence', href: '/evidence', icon: Upload },
      { key: 'mon', label: 'Pemantauan Unggahan', labelEn: 'Upload Monitoring', href: '/monitoring', icon: Monitor },
      { key: 'rep', label: 'Repositori Eviden', labelEn: 'Evidence Repository', href: '/repository', icon: FolderOpen },
    ],
  },
  {
    title: 'Verifikasi',
    titleEn: 'Verification',
    items: [
      { key: 'rev', label: 'Reviu & Persetujuan', labelEn: 'Review & Approval', href: '/reviews', icon: ClipboardCheck },
      { key: 'apm', label: 'Persetujuan Pimpinan', labelEn: 'Leader Approval', href: '/approvals', icon: ShieldCheck },
    ],
  },
  {
    title: 'Pelaporan',
    titleEn: 'Reporting',
    items: [{ key: 'exp', label: 'Ekspor Laporan', labelEn: 'Export Reports', href: '/reports', icon: FileText }],
  },
  {
    title: 'Sistem',
    titleEn: 'System',
    items: [
      { key: 'aud', label: 'Jejak Audit', labelEn: 'Audit Trail', href: '/audit', icon: Activity },
      { key: 'usr', label: 'Unit Kerja', labelEn: 'Work Units', href: '/units', icon: Building2 },
      { key: 'usr', label: 'Pengguna & Peran', labelEn: 'Users & Roles', href: '/users', icon: Users },
      { key: 'hak', label: 'Hak Akses', labelEn: 'Access Rights', href: '/permissions', icon: KeyRound },
    ],
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPermissionFlags(value: unknown): value is PermissionFlags {
  return (
    isRecord(value) &&
    typeof value.can_view === 'boolean' &&
    typeof value.can_create === 'boolean' &&
    typeof value.can_edit === 'boolean' &&
    typeof value.can_delete === 'boolean' &&
    typeof value.can_download === 'boolean' &&
    typeof value.can_approve === 'boolean'
  );
}

function isPermissionMap(value: unknown): value is PermissionMap {
  return (
    isRecord(value) &&
    MENU_KEYS.every((key) => isPermissionFlags(value[key]))
  );
}

function isSessionProfile(value: unknown): value is SessionProfile {
  return (
    isRecord(value) &&
    typeof value.id_user === 'string' &&
    typeof value.nip_username === 'string' &&
    typeof value.nama_lengkap === 'string' &&
    typeof value.role === 'string' &&
    (typeof value.unit === 'string' || value.unit === null) &&
    isPermissionMap(value.permissions)
  );
}

function getPagePermission(pathname: string): MenuKey | null {
  if (pathname === '/') return 'dash';
  if (pathname.startsWith('/modules')) return 'mod';
  if (pathname.startsWith('/evidence')) return 'upl';
  if (pathname.startsWith('/reviews')) return 'rev';
  if (pathname.startsWith('/approvals')) return 'apm';
  if (pathname.startsWith('/monitoring')) return 'mon';
  if (pathname.startsWith('/repository')) return 'rep';
  if (pathname.startsWith('/reports')) return 'exp';
  if (pathname.startsWith('/audit')) return 'aud';
  if (pathname.startsWith('/permissions')) return 'hak';
  if (pathname.startsWith('/units') || pathname.startsWith('/users')) return 'usr';
  if (pathname.startsWith('/periods') || pathname.startsWith('/schedules')) {
    return 'jdw';
  }
  return null;
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}

export default function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, tr, dateLocale } = useLang();
  const [profile, setProfile] = useState<SessionProfile | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifications, setNotifications] = useState<NotificationsSummary | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('monev_token');

    if (!token) {
      router.replace('/login');
      return () => {
        active = false;
      };
    }

    fetch(`${API_BASE_URL}/auth/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem('monev_token');
          localStorage.removeItem('monev_user');
          router.replace('/login');
          return;
        }
        if (!response.ok) {
          throw new Error('Gagal memuat profil dan izin pengguna.');
        }

        const data: unknown = await response.json();
        if (!isSessionProfile(data)) {
          throw new Error('Respons profil dari server tidak sesuai.');
        }
        if (active) {
          setProfile(data);
          setStatus('ready');
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Terjadi kesalahan saat memuat sesi.',
          );
          setStatus('error');
        }
      });

    return () => {
      active = false;
    };
  }, [retry, router]);

  useEffect(() => {
    if (status !== 'ready' || !profile) return;
    if (profile.role === 'role-itj' || !profile.permissions.dash?.can_view) return;
    const token = localStorage.getItem('monev_token');
    if (!token) return;

    let active = true;
    fetch(`${API_BASE_URL}/dashboard/notifications`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as NotificationsSummary;
        if (active) {
          setNotifications(data);
        }
      })
      .catch(() => { });

    return () => {
      active = false;
    };
  }, [status, profile, pathname]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        notifWrapRef.current &&
        event.target instanceof Node &&
        !notifWrapRef.current.contains(event.target)
      ) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [notifOpen]);

  const handleLogout = () => {
    localStorage.removeItem('monev_token');
    localStorage.removeItem('monev_user');
    router.replace('/login');
  };

  if (status === 'loading') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f2f7f6] text-sm font-medium text-[#075e57]">
        Memuat sesi MONEV SKI...
      </main>
    );
  }

  if (status === 'error' || !profile) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f2f7f6] px-5">
        <section className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-semibold text-rose-800">{errorMessage}</p>
          <button
            type="button"
            onClick={() => {
              setErrorMessage('');
              setStatus('loading');
              setRetry((value) => value + 1);
            }}
            className="mt-4 rounded-lg bg-[#087066] px-4 py-2 text-sm font-semibold text-white hover:bg-[#075e57]"
          >
            Coba lagi
          </button>
        </section>
      </main>
    );
  }

  const requiredPermission = getPagePermission(pathname);
  const canViewCurrentPage =
    pathname.startsWith('/profile') ||
    (requiredPermission !== null &&
      profile.permissions[requiredPermission].can_view);

  const roleLabelMap: Record<string, string> = {
    'role-adm': tr('Admin', 'Admin'),
    'role-pic': 'PIC',
    'role-ang': tr('Anggota SKI', 'SKI Member'),
    'role-ket': tr('Ketua SKI', 'SKI Chair'),
    'role-pim': tr('Pimpinan', 'Leader'),
    'role-itj': tr('Itjen', 'Inspectorate'),
  };
  const humanRole = roleLabelMap[profile.role] ?? profile.role;

  return (
    <AppProfileContext.Provider value={profile}>
      <div className={`app${sidebarCollapsed ? ' side-collapsed' : ''}`}>
        <button
          type="button"
          aria-label="Tutup navigasi"
          aria-hidden={!mobileOpen}
          tabIndex={mobileOpen ? 0 : -1}
          className={`mobile-overlay${mobileOpen ? ' open' : ''}`}
          onClick={() => setMobileOpen(false)}
        />
        <aside id="app-navigation" className={`side${mobileOpen ? ' mobile-open' : ''}${sidebarCollapsed ? ' collapsed' : ''}`}>
          <button
            type="button"
            className="side-collapse-btn"
            aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            onClick={() => setSidebarCollapsed((v) => !v)}
            title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          >
            {sidebarCollapsed ? '›' : '‹'}
          </button>
          <div className="side-header">
            <div className="brand-logo-card">
              <Image
                src="/assets/images/logo-kemenkes.webp"
                alt="Logo Kementerian Kesehatan"
                width={44}
                height={44}
                priority
              />
            </div>
            <div className="side-brand-info">
              <strong>Kemenkes</strong>
              <span>BBPK Jakarta</span>
            </div>
          </div>

          <nav aria-label="Navigasi utama" className="side-nav-body">
            {MENU_GROUPS.map((group) => {
              const visibleItems = group.items.filter(
                (item) => profile.permissions[item.key].can_view,
              );
              if (visibleItems.length === 0) return null;

              return (
                <section className="nav-group" key={group.title}>
                  <h2 className="nav-group-title">{lang === 'en' ? group.titleEn : group.title}</h2>
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const itemLabel = lang === 'en' ? item.labelEn : item.label;
                    const active =
                      item.href === '/'
                        ? pathname === '/'
                        : item.href !== null &&
                        (pathname === item.href ||
                          pathname.startsWith(`${item.href}/`));

                    if (item.href === null) {
                      return (
                        <div
                          aria-disabled="true"
                          className="nav"
                          key={`${item.key}-${item.label}`}
                          title={tr('Fitur ini belum tersedia', 'This feature is not yet available')}
                        >
                          <span className="nav-icon"><Icon size={19} /></span>
                          <span className="nav-txt">{itemLabel}</span>
                          <span className="nav-state">{tr('Belum tersedia', 'Unavailable')}</span>
                        </div>
                      );
                    }

                    const badgeCount =
                      item.key === 'rev'
                        ? (notifications?.pending_review_count ?? 0)
                        : item.key === 'apm'
                          ? (notifications?.pending_approval_count ?? 0)
                          : item.key === 'upl'
                            ? (notifications?.upload_action_count ?? 0)
                            : 0;

                    return (
                      <Link
                        href={item.href}
                        aria-label={itemLabel}
                        aria-current={active ? 'page' : undefined}
                        className={`nav${active ? ' on' : ''}`}
                        key={`${item.key}-${item.label}`}
                        onClick={() => setMobileOpen(false)}
                      >
                        <span className="nav-icon"><Icon size={19} /></span>
                        <span className="nav-txt">{itemLabel}</span>
                        {badgeCount > 0 ? (
                          <span className="nav-badge">{badgeCount}</span>
                        ) : null}
                      </Link>
                    );
                  })}
                </section>
              );
            })}
          </nav>

          <div className="side-footer">
            <Link
              href="/profile"
              aria-label="Profil"
              className={`nav${pathname.startsWith('/profile') ? ' on' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              <span className="nav-icon"><UserRound size={19} /></span>
              <span className="nav-txt">Profil</span>
            </Link>
          </div>
        </aside>

        <div className="mw">
          <header className="hd">
            <button
              type="button"
              className="mobile-menu-button"
              aria-label={mobileOpen ? 'Tutup menu' : 'Buka menu'}
              aria-expanded={mobileOpen}
              aria-controls="app-navigation"
              onClick={() => setMobileOpen((value) => !value)}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="hd-brand">
              Monev SKI
              <small>{tr('Satuan Kepatuhan Internal · BBPK Jakarta', 'Internal Compliance Unit · BBPK Jakarta')}</small>
            </div>
            <div className="ua">
              <LanguageSwitch />
              {profile.role !== 'role-itj' && profile.permissions.dash?.can_view ? (
                <div className="hd-notif-wrap" ref={notifWrapRef}>
                  {(() => {
                    const totalAlerts =
                      (profile.permissions.rev?.can_view
                        ? (notifications?.pending_review_count ?? 0)
                        : 0) +
                      (profile.permissions.apm?.can_view
                        ? (notifications?.pending_approval_count ?? 0)
                        : 0) +
                      (profile.permissions.upl?.can_view
                        ? (notifications?.upload_action_count ?? 0)
                        : 0) +
                      (notifications?.upcoming_deadline_count ?? 0);

                    return (
                      <>
                        <button
                          type="button"
                          className="hd-notif-btn"
                          aria-label="Notifikasi pengawasan"
                          aria-expanded={notifOpen}
                          onClick={() => setNotifOpen((value) => !value)}
                        >
                          <Bell size={17} />
                          {totalAlerts > 0 ? (
                            <span className="hd-notif-count">
                              {totalAlerts > 99 ? '99+' : totalAlerts}
                            </span>
                          ) : null}
                        </button>
                        {notifOpen ? (
                          <div className="hd-notif-pop" role="dialog" aria-label={tr('Ringkasan Notifikasi', 'Notification Summary')}>
                            <div className="hd-notif-head">
                              <strong>{tr('Notifikasi Pengawasan', 'Supervision Notifications')}</strong>
                              <span>
                                {totalAlerts > 0
                                  ? `${totalAlerts} ${tr('perlu perhatian', 'need attention')}`
                                  : tr('Semua aman', 'All clear')}
                              </span>
                            </div>
                            <div className="hd-notif-body">
                              <div className="hd-notif-section">{tr('Antrean Berkas & Penilaian', 'Files & Assessment Queue')}</div>
                              {profile.permissions.rev?.can_view &&
                                (notifications?.pending_review_count ?? 0) > 0 ? (
                                <Link
                                  href="/reviews"
                                  className="hd-notif-item"
                                  onClick={() => setNotifOpen(false)}
                                >
                                  <div>
                                    <div className="hd-notif-item-title">
                                      {tr('Eviden Belum Dinilai SKI', 'Evidence Pending SKI Review')}
                                    </div>
                                    <div className="hd-notif-item-sub">
                                      {tr('Menunggu reviu & persetujuan indikator', 'Awaiting indicator review & approval')}
                                      {(notifications?.pending_deferred_count ?? 0) > 0
                                        ? ` (${notifications?.pending_deferred_count} ${tr('tertunda', 'pending')})`
                                        : ''}
                                    </div>
                                  </div>
                                  <span className="hd-notif-pill">
                                    {notifications?.pending_review_count} {tr('berkas', 'files')}
                                  </span>
                                </Link>
                              ) : null}
                              {profile.permissions.apm?.can_view &&
                                (notifications?.pending_approval_count ?? 0) > 0 ? (
                                <Link
                                  href="/approvals"
                                  className="hd-notif-item"
                                  onClick={() => setNotifOpen(false)}
                                >
                                  <div>
                                    <div className="hd-notif-item-title">
                                      {tr('Menunggu Persetujuan', 'Awaiting Approval')}
                                    </div>
                                    <div className="hd-notif-item-sub">
                                      {tr('Berkas siap diverifikasi / diputuskan', 'Files ready for verification / decision')}
                                    </div>
                                  </div>
                                  <span className="hd-notif-pill warn">
                                    {notifications?.pending_approval_count} {tr('berkas', 'files')}
                                  </span>
                                </Link>
                              ) : null}
                              {profile.permissions.upl?.can_view &&
                                (notifications?.upload_action_count ?? 0) > 0 ? (
                                <Link
                                  href="/evidence"
                                  className="hd-notif-item"
                                  onClick={() => setNotifOpen(false)}
                                >
                                  <div>
                                    <div className="hd-notif-item-title">
                                      {tr('Tagihan & Tindak Lanjut PIC', 'PIC Requirements & Follow-Up')}
                                    </div>
                                    <div className="hd-notif-item-sub">
                                      {notifications?.pending_revision_count ?? 0} {tr('revisi', 'revisions')} ·{' '}
                                      {notifications?.unuploaded_count ?? 0} {tr('belum diunggah', 'not uploaded')}
                                    </div>
                                  </div>
                                  <span className="hd-notif-pill">
                                    {notifications?.upload_action_count} {tr('butir', 'items')}
                                  </span>
                                </Link>
                              ) : null}
                              {!((profile.permissions.rev?.can_view &&
                                (notifications?.pending_review_count ?? 0) > 0) ||
                                (profile.permissions.apm?.can_view &&
                                  (notifications?.pending_approval_count ?? 0) > 0) ||
                                (profile.permissions.upl?.can_view &&
                                  (notifications?.upload_action_count ?? 0) > 0)) ? (
                                <div className="hd-notif-item-sub">
                                  {tr('Tidak ada antrean berkas yang menunggu aksi Anda.', 'No files currently awaiting your action.')}
                                </div>
                              ) : null}

                              <div className="hd-notif-section">{tr('Tenggat Unggah Modul', 'Module Upload Deadlines')}</div>
                              {(notifications?.upcoming_deadlines.length ?? 0) > 0 ? (
                                notifications?.upcoming_deadlines.map((dl) => {
                                  const pillClass =
                                    dl.is_overdue || dl.days_left <= 3
                                      ? 'hd-notif-pill'
                                      : dl.days_left <= 14
                                        ? 'hd-notif-pill warn'
                                        : 'hd-notif-pill info';
                                  const pillText = dl.is_overdue
                                    ? `${tr('Lewat', 'Overdue')} ${Math.abs(dl.days_left)} ${tr('hr', 'd')}`
                                    : dl.days_left === 0
                                      ? tr('Hari ini', 'Today')
                                      : `D-${dl.days_left}`;

                                  return (
                                    <Link
                                      key={dl.id_modul}
                                      href={profile.role === 'role-pic' ? '/evidence' : '/periods'}
                                      className="hd-notif-item"
                                      onClick={() => setNotifOpen(false)}
                                    >
                                      <div>
                                        <div className="hd-notif-item-title">{dl.nama_modul}</div>
                                        <div className="hd-notif-item-sub">
                                          {dl.nama_unit} · {tr('Tenggat', 'Due')} {new Intl.DateTimeFormat(dateLocale, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date(dl.tenggat_unggah))} ({dl.done_count}/{dl.total_count})
                                        </div>
                                      </div>
                                      <span className={pillClass}>{pillText}</span>
                                    </Link>
                                  );
                                })
                              ) : (
                                <div className="hd-notif-empty">
                                  {tr('Tidak ada modul yang mendekati tenggat unggah.', 'No modules approaching upload deadline.')}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
              ) : null}
              <a
                href="https://portal.bbpkjakarta.or.id/"
                target="_blank"
                rel="noopener noreferrer"
                className="hd-portal-link"
                aria-label="Portal BBPK"
              >
                <span>Portal BBPK ↗</span>
                <ExternalLink size={17} aria-hidden="true" />
              </a>
              <Link href="/profile" aria-label={`Profil ${profile.nama_lengkap}`} className="usr" style={{ textDecoration: 'none', color: 'inherit' }}>
                <span className="usr-avatar">{getInitials(profile.nama_lengkap)}</span>
                <span className="usr-name">
                  <strong>{profile.nama_lengkap}</strong>
                  <small>
                    {humanRole}{profile.unit ? ` · ${profile.unit}` : ''}
                  </small>
                </span>
              </Link>
              <button type="button" className="hd-logout-btn" onClick={handleLogout}>
                <LogOut size={15} />
                {tr('Keluar', 'Sign Out')}
              </button>
            </div>
          </header>

          <main className="main">
            {canViewCurrentPage ? (
              children
            ) : (
              <section className="card">
                <h1 className="text-base font-bold text-slate-800">
                  {tr('Akses tidak tersedia', 'Access unavailable')}
                </h1>
                <p className="mt-2 text-sm text-slate-600">
                  {tr(
                    'Peran Anda belum memiliki izin untuk membuka halaman ini.',
                    'Your role does not have permission to view this page.',
                  )}
                </p>
              </section>
            )}
          </main>
        </div>
      </div>
    </AppProfileContext.Provider>
  );
}

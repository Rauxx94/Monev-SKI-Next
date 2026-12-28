export function splitAuditDateTimeWib(
  iso: string,
  locale: string,
  includeSeconds = true,
): { date: string; time: string } {
  try {
    const d = new Date(iso);
    const date = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    }).format(d);
    const time = new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      ...(includeSeconds ? { second: '2-digit' } : {}),
      hour12: false,
      timeZone: 'Asia/Jakarta',
    })
      .format(d)
      .replace(/\./g, ':');
    return { date, time: `${time} WIB` };
  } catch {
    return { date: iso, time: '' };
  }
}

export function formatAuditRole(
  rawRole: string,
  tr: (id: string, en: string) => string,
): string {
  const map: Record<string, [string, string]> = {
    'role-adm': ['Admin', 'Admin'],
    'role-pic': ['PIC Unit', 'PIC Unit'],
    'role-ang': ['Anggota SKI', 'SKI Member'],
    'role-ket': ['Ketua SKI', 'SKI Chair'],
    'role-pim': ['Pimpinan', 'Leader'],
    'role-itj': ['Itjen', 'Inspectorate'],
    Admin: ['Admin', 'Admin'],
    PIC: ['PIC Unit', 'PIC Unit'],
    'Anggota SKI': ['Anggota SKI', 'SKI Member'],
    'Ketua SKI': ['Ketua SKI', 'SKI Chair'],
    Pimpinan: ['Pimpinan', 'Leader'],
    Itjen: ['Itjen', 'Inspectorate'],
  };
  const found = map[rawRole];
  return found ? tr(found[0], found[1]) : rawRole;
}

export function formatAuditAction(
  rawAction: string,
  tr: (id: string, en: string) => string,
): string {
  const upper = rawAction.trim().toUpperCase();
  if (upper === 'POST') return tr('Menambah Data', 'Added Data');
  if (upper === 'PUT' || upper === 'PATCH') return tr('Memperbarui Data', 'Updated Data');
  if (upper === 'DELETE') return tr('Menghapus Data', 'Deleted Data');
  if (upper === 'GET') return tr('Melihat Data', 'Viewed Data');
  return rawAction;
}

export function formatAuditTarget(
  rawTarget: string,
  tr: (id: string, en: string) => string,
): string {
  const trimmed = rawTarget.trim();
  if (!trimmed) return '-';
  if (trimmed.startsWith('/')) {
    const clean = trimmed.replace(/^\/api/, '').toLowerCase();
    if (clean.startsWith('/evidence')) return tr('Berkas Eviden Unit', 'Unit Evidence File');
    if (clean.startsWith('/modules')) return tr('Modul Pengawasan', 'Supervision Module');
    if (clean.startsWith('/schedules')) return tr('Jadwal Pengawasan', 'Supervision Schedule');
    if (clean.startsWith('/periods')) return tr('Periode Pengawasan', 'Supervision Period');
    if (clean.startsWith('/reviews')) return tr('Reviu & Penilaian SKI', 'SKI Review & Evaluation');
    if (clean.startsWith('/approvals')) return tr('Persetujuan Pimpinan', 'Leader Approval');
    if (clean.startsWith('/users')) return tr('Data Akun Pegawai', 'Employee Account Data');
    if (clean.startsWith('/units')) return tr('Data Unit Kerja', 'Work Unit Data');
    if (clean.startsWith('/permissions')) return tr('Pengaturan Hak Akses', 'Access Rights Settings');
    if (clean.startsWith('/auth')) return tr('Sesi Masuk / Profil', 'Login Session / Profile');
    return tr('Data Sistem MONEV', 'MONEV System Data');
  }
  return trimmed;
}

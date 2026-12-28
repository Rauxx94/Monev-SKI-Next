'use client';

import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import { apiRequest } from '@/lib/api';
import { useLang } from '@/lib/i18n';

interface AuditLogRow {
  id_log: string;
  id_user: string;
  nama_lengkap: string;
  nip_username: string;
  role_saat_aksi: string;
  jenis_aksi: string;
  objek_target: string;
  ip_address: string;
  timestamp_aktivitas: string;
}

function formatDateIndo(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function AuditPage() {
  const { tr } = useLang();
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (roleFilter !== 'all') params.set('role', roleFilter);
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    const qs = params.toString();

    apiRequest<AuditLogRow[]>(`/audit-logs${qs ? `?${qs}` : ''}`)
      .then((res) => {
        if (active) setLogs(res);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat audit trail.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dateFrom, dateTo, roleFilter, searchQuery]);

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>{tr('Jejak Audit Sistem (Baca Saja)', 'System Audit Trail (Read-Only)')}</h1>
          <p>{tr('Rekam jejak aktivitas pengguna yang bersifat tetap untuk integritas pengawasan.', 'Immutable user activity log for supervision integrity.')}</p>
        </div>
        <BackButton />
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}

      <div className="rev-toolbar filter-toolbar">
        <div className="rev-search-box">
          <Search size={15} color="#94a3b8" />
          <input
            type="text"
            placeholder={tr('Cari pengguna, aksi, atau target...', 'Search user, action, or target...')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <select
          className="rev-select"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="all">Semua Peran</option>
          <option value="Admin">Admin</option>
          <option value="PIC">PIC</option>
          <option value="Anggota SKI">Anggota SKI</option>
          <option value="Ketua SKI">Ketua SKI</option>
          <option value="Pimpinan">Pimpinan</option>
          <option value="Itjen">Itjen</option>
        </select>
        <input
          type="date"
          className="rev-select"
          aria-label="Dari tanggal"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
        />
        <input
          type="date"
          className="rev-select"
          aria-label="Sampai tanggal"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
        />
      </div>

      <section className="card">
        {loading ? (
          <p className="empty-state">Memuat log audit...</p>
        ) : logs.length === 0 ? (
          <p className="empty-state">Belum ada catatan aktivitas yang sesuai filter.</p>
        ) : (
          <>
            <div className="flex flex-col gap-2.5 md:hidden">
              {logs.map((log) => (
                <div
                  key={log.id_log}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900">{log.nama_lengkap}</div>
                      <div className="text-xs text-slate-500">
                        {log.nip_username} · {log.role_saat_aksi}
                      </div>
                    </div>
                    <span className="tag shrink-0">{log.jenis_aksi}</span>
                  </div>
                  <div className="mt-2 break-words text-xs text-slate-700">
                    {log.objek_target}
                  </div>
                  <div className="mt-2 text-[11px] text-slate-400">
                    {formatDateIndo(log.timestamp_aktivitas)}
                  </div>
                </div>
              ))}
            </div>

            <div className="table-wrap hidden md:block">
              <table className="data-table">
              <thead>
                <tr>
                  <th>Waktu Aktivitas (WIB)</th>
                  <th>Pengguna</th>
                  <th>Peran Saat Aksi</th>
                  <th>Jenis Aksi</th>
                  <th>Objek Target</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id_log}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                      {formatDateIndo(log.timestamp_aktivitas)}
                    </td>
                    <td>
                      <strong>{log.nama_lengkap}</strong>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        {log.nip_username}
                      </div>
                    </td>
                    <td>{log.role_saat_aksi}</td>
                    <td>
                      <span className="tag">{log.jenis_aksi}</span>
                    </td>
                    <td style={{ fontSize: 12.5 }}>{log.objek_target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
    </div>
  );
}

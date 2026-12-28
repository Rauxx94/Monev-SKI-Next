'use client';

import { useEffect, useState } from 'react';
import { Clock, Search } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import { apiRequest } from '@/lib/api';
import {
  formatAuditAction,
  formatAuditRole,
  formatAuditTarget,
  splitAuditDateTimeWib,
} from '@/lib/audit-format';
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

export default function AuditPage() {
  const { tr, dateLocale } = useLang();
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
            error instanceof Error
              ? error.message
              : tr('Gagal memuat catatan aktivitas.', 'Failed to load activity log.'),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dateFrom, dateTo, roleFilter, searchQuery, tr]);

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>{tr('Jejak Audit Sistem', 'System Audit Trail')}</h1>
          <p>
            {tr(
              'Catatan riwayat aktivitas pengguna yang tersimpan otomatis beserta waktu kejadiannya.',
              'Automatically recorded user activity history with exact timestamps.',
            )}
          </p>
        </div>
        <BackButton />
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}

      <div className="rev-toolbar filter-toolbar">
        <div className="rev-search-box">
          <Search size={15} color="#94a3b8" />
          <input
            type="text"
            placeholder={tr('Cari nama pegawai, aktivitas, atau dokumen...', 'Search employee, activity, or document...')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <select
          className="rev-select"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="all">{tr('Semua Peran', 'All Roles')}</option>
          <option value="Admin">Admin</option>
          <option value="PIC">PIC</option>
          <option value="Anggota SKI">{tr('Anggota SKI', 'SKI Member')}</option>
          <option value="Ketua SKI">{tr('Ketua SKI', 'SKI Chair')}</option>
          <option value="Pimpinan">{tr('Pimpinan', 'Leader')}</option>
          <option value="Itjen">{tr('Itjen', 'Inspectorate')}</option>
        </select>
        <input
          type="date"
          className="rev-select"
          aria-label={tr('Dari tanggal', 'From date')}
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
        />
        <input
          type="date"
          className="rev-select"
          aria-label={tr('Sampai tanggal', 'To date')}
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
        />
      </div>

      <section className="card">
        {loading ? (
          <p className="empty-state">{tr('Memuat catatan aktivitas...', 'Loading activity log...')}</p>
        ) : logs.length === 0 ? (
          <p className="empty-state">{tr('Belum ada catatan aktivitas yang sesuai filter.', 'No activity records match your filter.')}</p>
        ) : (
          <>
            <div className="flex flex-col gap-2.5 md:hidden">
              {logs.map((log) => {
                const { date, time } = splitAuditDateTimeWib(log.timestamp_aktivitas, dateLocale);
                return (
                  <div
                    key={log.id_log}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                  >
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <div className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-[#075e57] border border-teal-200/70">
                        <Clock size={12} className="shrink-0" />
                        <span>{date}</span>
                        <span className="text-teal-700">· {time}</span>
                      </div>
                      <span className="tag shrink-0">{formatAuditAction(log.jenis_aksi, tr)}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900">{log.nama_lengkap}</div>
                      <div className="text-xs text-slate-500">
                        {log.nip_username} · {formatAuditRole(log.role_saat_aksi, tr)}
                      </div>
                    </div>
                    <div className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 break-words text-xs text-slate-700">
                      {formatAuditTarget(log.objek_target, tr)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="table-wrap hidden md:block">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{tr('Tanggal & Jam (WIB)', 'Date & Time (WIB)')}</th>
                    <th>{tr('Pelaku / Pegawai', 'Employee')}</th>
                    <th>{tr('Peran', 'Role')}</th>
                    <th>{tr('Aktivitas', 'Activity')}</th>
                    <th>{tr('Keterangan / Dokumen', 'Details / Document')}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => {
                    const { date, time } = splitAuditDateTimeWib(log.timestamp_aktivitas, dateLocale);
                    return (
                      <tr key={log.id_log}>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div className="inline-flex flex-col gap-0.5 rounded-lg border border-teal-200/80 bg-teal-50/80 px-2.5 py-1.5">
                            <span className="text-xs font-bold text-slate-800">{date}</span>
                            <span className="inline-flex items-center gap-1 text-[11.5px] font-extrabold text-[#075e57]">
                              <Clock size={11} />
                              {time}
                            </span>
                          </div>
                        </td>
                        <td>
                          <strong>{log.nama_lengkap}</strong>
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            {log.nip_username}
                          </div>
                        </td>
                        <td>{formatAuditRole(log.role_saat_aksi, tr)}</td>
                        <td>
                          <span className="tag">{formatAuditAction(log.jenis_aksi, tr)}</span>
                        </td>
                        <td style={{ fontSize: 12.5 }}>{formatAuditTarget(log.objek_target, tr)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

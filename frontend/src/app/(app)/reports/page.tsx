'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import { useAppProfile } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';

interface ReportModuleRow {
  id_modul: string;
  nama_modul: string;
  nama_unit: string;
  total_indikator: number;
  filled_count: number;
  evidence_count: number;
  is_approved: boolean;
  is_waiting_pimpinan: boolean;
  poin_rekomendasi: string | null;
  keputusan_pimpinan: string | null;
}

interface ReportSummaryModalData {
  id_modul: string;
  nama_modul: string;
  nama_unit: string;
  rekomendasi: {
    poin_rekomendasi: string;
    keputusan_pimpinan: string | null;
    catatan_disposisi: string | null;
    nama_ketua: string;
    nama_pimpinan: string | null;
  } | null;
  rows: Array<{
    nomor_urut: number;
    deskripsi_indikator: string;
    nama_file: string;
    versi: number;
    status_eviden: string;
    nama_pic: string;
    catatan_temuan: string;
  }>;
}

const API_BASE_URL = 'http://localhost:3001';

export default function ReportsPage() {
  const canDownload = Boolean(useAppProfile()?.permissions.exp.can_download);
  const [modules, setModules] = useState<ReportModuleRow[]>([]);
  const [tab, setTab] = useState<'all' | 'ready' | 'empty'>('all');
  const [summaryModal, setSummaryModal] =
    useState<ReportSummaryModalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<ReportModuleRow[]>('/reports/modules')
      .then((res) => {
        if (active) setModules(res);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat daftar laporan.',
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

  const counts = useMemo(() => {
    const ready = modules.filter((m) => m.is_approved).length;
    const empty = modules.filter((m) => m.evidence_count === 0).length;
    return { total: modules.length, ready, empty };
  }, [modules]);

  const filtered = useMemo(() => {
    if (tab === 'ready') return modules.filter((m) => m.is_approved);
    if (tab === 'empty') return modules.filter((m) => m.evidence_count === 0);
    return modules;
  }, [modules, tab]);

  const handleOpenSummary = async (idModul: string) => {
    setErrorMessage('');
    try {
      const data = await apiRequest<ReportSummaryModalData>(
        `/reports/modules/${idModul}/summary`,
      );
      setSummaryModal(data);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat pratinjau laporan.',
      );
    }
  };

  const handleDownloadCsv = async (mod: ReportModuleRow) => {
    setErrorMessage('');
    try {
      const token = localStorage.getItem('monev_token');
      const res = await fetch(`${API_BASE_URL}/reports/modules/${mod.id_modul}/csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Gagal mengekspor CSV.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `Laporan_${mod.nama_modul.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengekspor CSV.',
      );
    }
  };

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>Ekspor Laporan Akhir</h1>
          <p>Pratinjau laporan kepatuhan per modul, cetak PDF, atau ekspor matriks CSV.</p>
        </div>
        <BackButton />
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 12 }}>
        <div className="card">
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Total Modul Pengawasan</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
            {counts.total} <span style={{ fontSize: 13, fontWeight: 500, color: '#64748b' }}>modul</span>
          </div>
        </div>
        <div className="card" style={{ background: '#f0fdf4', borderColor: '#bbf7d0' }}>
          <div style={{ fontSize: 12, color: '#15803d', fontWeight: 600 }}>Modul Selesai Disetujui</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#16a34a', marginTop: 4 }}>
            {counts.ready} <span style={{ fontSize: 13, fontWeight: 500, color: '#15803d' }}>modul tuntas</span>
          </div>
        </div>
        <div className="card" style={{ background: '#fffbeb', borderColor: '#fde68a' }}>
          <div style={{ fontSize: 12, color: '#b45309', fontWeight: 600 }}>Belum Ada Berkas Eviden</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#d97706', marginTop: 4 }}>
            {counts.empty} <span style={{ fontSize: 13, fontWeight: 500, color: '#b45309' }}>modul</span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn sm ${tab === 'all' ? '' : 'o'}`}
          onClick={() => setTab('all')}
        >
          Semua Modul ({counts.total})
        </button>
        <button
          type="button"
          className={`btn sm ${tab === 'ready' ? '' : 'o'}`}
          onClick={() => setTab('ready')}
        >
          Selesai Disetujui ({counts.ready})
        </button>
        <button
          type="button"
          className={`btn sm ${tab === 'empty' ? '' : 'o'}`}
          onClick={() => setTab('empty')}
        >
          Belum Ada Eviden ({counts.empty})
        </button>
      </div>

      <section className="card">
        {loading ? (
          <p className="empty-state">Memuat data laporan...</p>
        ) : filtered.length === 0 ? (
          <p className="empty-state">Tidak ada modul pada filter ini.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nama Modul &amp; Satker PIC</th>
                  <th>Indikator</th>
                  <th>Status Evaluasi</th>
                  <th>Kelengkapan</th>
                  <th style={{ textAlign: 'right' }}>Ekspor</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => {
                  const pct =
                    m.total_indikator > 0
                      ? Math.round((m.filled_count / m.total_indikator) * 100)
                      : 0;
                  return (
                    <tr key={m.id_modul}>
                      <td>
                        <strong>{m.nama_modul}</strong>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>
                          PIC: {m.nama_unit}
                        </div>
                      </td>
                      <td>{m.total_indikator} Indikator</td>
                      <td>
                        <span className={`tag ${m.is_approved ? 'ok' : m.is_waiting_pimpinan ? 'warn' : ''}`}>
                          {m.is_approved
                            ? 'Selesai (Disetujui)'
                            : m.is_waiting_pimpinan
                              ? 'Menunggu Pimpinan'
                              : m.evidence_count > 0
                                ? `${m.evidence_count} eviden (Proses SKI)`
                                : 'Belum ada'}
                        </span>
                      </td>
                      <td>
                        <strong>
                          {m.filled_count} / {m.total_indikator}
                        </strong>{' '}
                        ({pct}%)
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {m.evidence_count > 0 ? (
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn o sm"
                              onClick={() => void handleOpenSummary(m.id_modul)}
                            >
                              <Printer size={13} /> Pratinjau / PDF
                            </button>
                            {canDownload && (
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() => void handleDownloadCsv(m)}
                              >
                                <Download size={13} /> CSV
                              </button>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: 12, color: '#94a3b8' }}>Belum ada eviden</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {summaryModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 840 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
                  Laporan Kepatuhan: {summaryModal.nama_modul}
                </h3>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Unit PIC: {summaryModal.nama_unit}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn sm" onClick={() => window.print()}>
                  <Printer size={14} /> Cetak / Simpan PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryModal(null)}
                  style={{ border: 0, background: 'none', cursor: 'pointer' }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {summaryModal.rekomendasi && (
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: 12, marginBottom: 14, fontSize: 12.5 }}>
                <strong>Rekomendasi Ketua SKI ({summaryModal.rekomendasi.nama_ketua}):</strong>
                <div>{summaryModal.rekomendasi.poin_rekomendasi}</div>
                {summaryModal.rekomendasi.keputusan_pimpinan && (
                  <div style={{ marginTop: 6 }}>
                    <strong>Keputusan Pimpinan:</strong> {summaryModal.rekomendasi.keputusan_pimpinan}
                  </div>
                )}
              </div>
            )}

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Indikator</th>
                    <th>Berkas Eviden</th>
                    <th>Versi</th>
                    <th>Status</th>
                    <th>Catatan SKI</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryModal.rows.map((r) => (
                    <tr key={r.nomor_urut}>
                      <td>{r.nomor_urut}</td>
                      <td>{r.deskripsi_indikator}</td>
                      <td>{r.nama_file}</td>
                      <td>{r.versi > 0 ? `v${r.versi}` : '-'}</td>
                      <td>{r.status_eviden}</td>
                      <td>{r.catatan_temuan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

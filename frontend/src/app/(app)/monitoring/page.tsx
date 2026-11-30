'use client';

import { useEffect, useState } from 'react';
import { Eye, Search } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import EvidencePreviewModal from '@/components/evidence/EvidencePreviewModal';
import { apiRequest } from '@/lib/api';
import type { EvidenceItem } from '@/types/evidence';

interface MonitoringRow extends EvidenceItem {
  nama_modul: string;
  nama_unit: string;
  deskripsi_indikator: string;
}

function formatDateIndo(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function MonitoringPage() {
  const [rows, setRows] = useState<MonitoringRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [previewTarget, setPreviewTarget] = useState<EvidenceItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<MonitoringRow[]>('/monitoring')
      .then((res) => {
        if (active) setRows(res);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat monitoring upload.',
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

  const filtered = rows.filter((r) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      r.nama_file.toLowerCase().includes(q) ||
      r.nama_modul.toLowerCase().includes(q) ||
      r.nama_unit.toLowerCase().includes(q) ||
      r.nama_pic.toLowerCase().includes(q)
    );
  });

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>Monitoring Upload Eviden</h1>
          <p>Pantau seluruh berkas eviden yang masuk dari unit kerja PIC secara terpusat.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <BackButton />
          <div className="rev-search-box">
            <Search size={15} color="#94a3b8" />
            <input
            type="text"
            placeholder="Cari berkas, modul, atau unit..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        </div>
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}

      <section className="card">
        {loading ? (
          <p className="empty-state">Memuat data monitoring...</p>
        ) : filtered.length === 0 ? (
          <p className="empty-state">Belum ada berkas eviden yang diunggah.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nama Berkas</th>
                  <th>Modul Pengawasan</th>
                  <th>PIC &amp; Unit</th>
                  <th>Waktu Unggah</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id_eviden}>
                    <td>
                      <button
                        type="button"
                        onClick={() => setPreviewTarget(row)}
                        style={{ border: 0, background: 'none', padding: 0, color: '#006a55', fontWeight: 700, cursor: 'pointer', textAlign: 'left' }}
                      >
                        {row.nama_file}
                      </button>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        v{row.versi} ·{' '}
                        {/^https?:\/\//i.test(row.path_file)
                          ? `Tautan ${row.format_file.toUpperCase()}`
                          : `${row.ukuran_file_mb.toFixed(2)} MB`}
                      </div>
                    </td>
                    <td>
                      <strong>{row.nama_modul}</strong>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>
                        {row.deskripsi_indikator}
                      </div>
                    </td>
                    <td>
                      {row.nama_pic}
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{row.nama_unit}</div>
                    </td>
                    <td>{formatDateIndo(row.waktu_unggah)}</td>
                    <td>
                      <span className="tag">{row.status_eviden.toUpperCase()}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn o sm"
                        onClick={() => setPreviewTarget(row)}
                      >
                        <Eye size={13} /> Detail &amp; Pratinjau
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {previewTarget && (
        <EvidencePreviewModal
          evidence={previewTarget}
          canDownload={true}
          versionsEndpoint={`/monitoring/evidence/${previewTarget.id_eviden}/versions`}
          downloadEndpointBase="/monitoring/evidence"
          onClose={() => setPreviewTarget(null)}
        />
      )}
    </div>
  );
}

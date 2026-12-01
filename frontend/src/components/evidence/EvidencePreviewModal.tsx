'use client';

import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Download,
  ExternalLink,
  History,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import DocumentPreviewBody from '@/components/common/DocumentPreviewBody';
import { apiRequest } from '@/lib/api';
import { classifyReviewNote } from '@/lib/review-notes';
import type { EvidenceItem, EvidenceVersionItem } from '@/types/evidence';

interface EvidencePreviewModalProps {
  evidence: EvidenceItem;
  canDownload: boolean;
  versionsEndpoint?: string;
  downloadEndpointBase?: string;
  onClose: () => void;
}

const API_BASE_URL = 'http://localhost:3001';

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

export default function EvidencePreviewModal({
  evidence,
  canDownload,
  versionsEndpoint,
  downloadEndpointBase = '/evidence',
  onClose,
}: EvidencePreviewModalProps) {
  const [versions, setVersions] = useState<EvidenceVersionItem[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [showSidebar, setShowSidebar] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const isExternalLink = /^https?:\/\//i.test(evidence.path_file);

  useEffect(() => {
    let active = true;
    const url = versionsEndpoint ?? `${downloadEndpointBase}/${evidence.id_eviden}/versions`;
    apiRequest<EvidenceVersionItem[]>(url)
      .then((data) => {
        if (active) setVersions(data);
      })
      .catch(() => {
        if (active) setVersions([]);
      })
      .finally(() => {
        if (active) setLoadingVersions(false);
      });

    return () => {
      active = false;
    };
  }, [downloadEndpointBase, evidence.id_eviden, versionsEndpoint]);

  const handleDownload = async (item: {
    id_eviden: string;
    nama_file: string;
    path_file: string;
    format_file: string;
  }) => {
    if (/^https?:\/\//i.test(item.path_file)) {
      window.open(item.path_file, '_blank', 'noopener,noreferrer');
      return;
    }

    setDownloadingId(item.id_eviden);
    setErrorMessage('');
    try {
      const token = localStorage.getItem('monev_token');
      const res = await fetch(`${API_BASE_URL}${downloadEndpointBase}/${item.id_eviden}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error('Gagal mengunduh berkas eviden.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const ext = item.format_file.toLowerCase();
      anchor.download = item.nama_file.toLowerCase().endsWith(`.${ext}`)
        ? item.nama_file
        : `${item.nama_file}.${ext}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengunduh berkas.',
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="fpv-overlay" role="dialog" aria-modal="true">
      <header className="fpv-topbar">
        <div className="fpv-topbar-left">
          <button type="button" className="fpv-btn-back" onClick={onClose}>
            <ChevronLeft size={16} /> Kembali
          </button>
          <div className="fpv-file-info">
            <span className="fpv-file-name" title={evidence.nama_file}>
              {evidence.nama_file}
            </span>
            <span className="fpv-pill">v{evidence.versi}</span>
            <span className="fpv-badge-status">Eviden</span>
          </div>
        </div>
        <div className="fpv-topbar-right">
          {canDownload && (
            <button
              type="button"
              className="fpv-btn-cta"
              disabled={downloadingId === evidence.id_eviden}
              onClick={() => handleDownload(evidence)}
            >
              {isExternalLink ? <ExternalLink size={14} /> : <Download size={14} />}
              {isExternalLink ? 'Buka Tautan' : 'Unduh Berkas'}
            </button>
          )}
          <button
            type="button"
            className="fpv-btn-toggle-sidebar"
            onClick={() => setShowSidebar((prev) => !prev)}
          >
            {showSidebar ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
            {showSidebar ? 'Tutup Panel' : 'Info Panel'}
          </button>
        </div>
      </header>

      <div className="fpv-workspace">
        <div className="fpv-canvas">
          <div className="fpv-canvas-toolbar">
            <div className="fpv-toolbar-left">
              <span className="fpv-format-badge">
                {evidence.format_file.toUpperCase()}
              </span>
              <span>Pratinjau dokumen eviden di dalam aplikasi</span>
            </div>
          </div>
          <div className="fpv-canvas-body">
            {errorMessage && (
              <div style={{ padding: 12 }}>
                <p className="notice" role="alert" style={{ margin: 0 }}>
                  {errorMessage}
                </p>
              </div>
            )}
            {evidence.path_file === '#' ? (
              <div
                style={{
                  margin: 'auto',
                  background: '#ffffff',
                  borderRadius: 12,
                  padding: 32,
                  textAlign: 'center',
                  color: '#475569',
                  fontSize: 13,
                }}
              >
                Indikator ini berisi data isian terstruktur tanpa lampiran dokumen.
              </div>
            ) : (
              <DocumentPreviewBody
                fileName={evidence.nama_file}
                format={evidence.format_file}
                downloadPath={
                  !isExternalLink && canDownload
                    ? `${downloadEndpointBase}/${evidence.id_eviden}/download`
                    : undefined
                }
                externalUrl={isExternalLink ? evidence.path_file : undefined}
                onDownload={canDownload ? () => void handleDownload(evidence) : undefined}
              />
            )}
          </div>
        </div>

        {showSidebar && (
          <aside className="fpv-sidebar">
            <div className="fpv-card">
              <div className="fpv-card-title">Status &amp; Metadata</div>
              <div className="fpv-meta-grid">
                <div className="fpv-meta-item" style={{ gridColumn: 'span 2' }}>
                  <span className="fpv-meta-label">Nama Berkas</span>
                  <div className="fpv-meta-value">{evidence.nama_file}</div>
                </div>
                <div className="fpv-meta-item">
                  <span className="fpv-meta-label">Pengunggah</span>
                  <div className="fpv-meta-value">{evidence.nama_pic}</div>
                </div>
                <div className="fpv-meta-item">
                  <span className="fpv-meta-label">Format</span>
                  <div className="fpv-meta-value">
                    {evidence.format_file.toUpperCase()}
                  </div>
                </div>
                <div className="fpv-meta-item" style={{ gridColumn: 'span 2' }}>
                  <span className="fpv-meta-label">Waktu Unggah (WIB)</span>
                  <div className="fpv-meta-value">
                    {formatDateIndo(evidence.waktu_unggah)}
                  </div>
                </div>
              </div>
              {(() => {
                const note = classifyReviewNote(evidence.catatan_temuan);
                if (!note) return null;
                const isPim = note.source === 'pimpinan';
                return (
                  <div
                    style={{
                      marginTop: 10,
                      background: isPim ? '#fffbeb' : '#fff1f2',
                      borderLeft: `3px solid ${isPim ? '#f59e0b' : '#f43f5e'}`,
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontSize: 12,
                      color: isPim ? '#92400e' : '#9f1239',
                    }}
                  >
                    <strong>{note.label}:</strong> {note.text}
                  </div>
                );
              })()}
            </div>

            <div className="fpv-card">
              <div
                className="fpv-card-title"
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <History size={13} /> Riwayat Versi (Non-Destruktif)
              </div>
              {loadingVersions ? (
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Memuat riwayat versi...
                </div>
              ) : versions.length === 0 ? (
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Belum ada riwayat versi.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {versions.map((ver) => (
                    <div
                      key={ver.id_eviden}
                      style={{
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: 8,
                        padding: '8px 10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                          Versi {ver.versi}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          {formatDateIndo(ver.waktu_unggah)}
                        </div>
                      </div>
                      {canDownload && ver.path_file !== '#' && (
                        <button
                          type="button"
                          className="btn o sm"
                          disabled={downloadingId === ver.id_eviden}
                          onClick={() => handleDownload(ver)}
                        >
                          Unduh
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

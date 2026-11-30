'use client';

import { useState } from 'react';
import { ChevronLeft, Download, PanelRightClose, PanelRightOpen } from 'lucide-react';
import DocumentPreviewBody from './DocumentPreviewBody';

interface TemplatePreviewModalProps {
  previewEndpoint: string;
  downloadEndpoint: string;
  nama: string;
  onClose: () => void;
}

const API_BASE_URL = 'http://localhost:3001';

export default function TemplatePreviewModal({
  downloadEndpoint,
  nama,
  onClose,
}: TemplatePreviewModalProps) {
  const [errorMessage, setErrorMessage] = useState('');
  const [showSidebar, setShowSidebar] = useState(true);
  const extMatch = nama.match(/\.([a-z0-9]+)$/i);
  const urlMatch = downloadEndpoint.match(/\.([a-z0-9]+)(?:[&#?]|$)/i);
  const format = (extMatch?.[1] ?? urlMatch?.[1] ?? 'pdf').toLowerCase();

  const handleDownload = async () => {
    setErrorMessage('');
    try {
      const token = localStorage.getItem('monev_token');
      const res = await fetch(`${API_BASE_URL}${downloadEndpoint}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Gagal mengunduh berkas.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = nama;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengunduh berkas.',
      );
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
            <span className="fpv-file-name" title={nama}>
              {nama}
            </span>
            <span className="fpv-pill">Acuan</span>
            <span className="fpv-badge-status">Format Acuan SKI</span>
          </div>
        </div>
        <div className="fpv-topbar-right">
          <button type="button" className="fpv-btn-cta" onClick={() => void handleDownload()}>
            <Download size={14} /> Unduh Berkas
          </button>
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
              <span className="fpv-format-badge">{format.toUpperCase()}</span>
              <span>Pratinjau format acuan hanya baca di dalam aplikasi</span>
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
            <DocumentPreviewBody
              fileName={nama}
              format={format}
              downloadPath={downloadEndpoint}
              onDownload={() => void handleDownload()}
            />
          </div>
        </div>

        {showSidebar && (
          <aside className="fpv-sidebar">
            <div className="fpv-card">
              <div className="fpv-card-title">Status Dokumen</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Jenis dokumen</div>
              <strong style={{ fontSize: 13, color: '#0f766e' }}>
                Format Baku Acuan SKI
              </strong>
            </div>

            <div className="fpv-card">
              <div className="fpv-card-title">Metadata Berkas</div>
              <div className="fpv-meta-grid">
                <div className="fpv-meta-item" style={{ gridColumn: 'span 2' }}>
                  <span className="fpv-meta-label">Nama Berkas</span>
                  <div className="fpv-meta-value">{nama}</div>
                </div>
                <div className="fpv-meta-item">
                  <span className="fpv-meta-label">Sumber</span>
                  <div className="fpv-meta-value">Tim SKI</div>
                </div>
                <div className="fpv-meta-item">
                  <span className="fpv-meta-label">Format</span>
                  <div className="fpv-meta-value">{format.toUpperCase()}</div>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

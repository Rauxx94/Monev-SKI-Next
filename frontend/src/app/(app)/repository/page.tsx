'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  History,
  List,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAppProfile } from '@/components/layout/AppShell';
import EvidencePreviewModal from '@/components/evidence/EvidencePreviewModal';
import { apiRequest, trackActivity } from '@/lib/api';
import type { EvidenceItem } from '@/types/evidence';

interface RepositoryRow extends EvidenceItem {
  id_modul: string;
  nama_modul: string;
  nama_unit: string;
  deskripsi_indikator: string;
  nomor_urut?: number;
  folder_label?: string | null;
  version_count?: number;
  versions?: EvidenceItem[];
}

interface ModuleFolder {
  id_modul: string;
  nama_modul: string;
  nama_unit: string;
  files: RepositoryRow[];
  indicatorsCount: number;
}

interface IndicatorFolder {
  id_indikator: string;
  nomor_urut: number;
  deskripsi_indikator: string;
  files: RepositoryRow[];
  subLabels: string[];
}

const API_BASE_URL = 'http://localhost:3001';

function formatDateIndo(iso: string) {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function RepositoryPage() {
  const repPerms = useAppProfile()?.permissions.rep;
  const canDownload = Boolean(repPerms?.can_download);
  const canDelete = Boolean(repPerms?.can_delete);
  const [rows, setRows] = useState<RepositoryRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'folder' | 'all'>('folder');
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [selectedIndicatorId, setSelectedIndicatorId] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<EvidenceItem | null>(null);
  const [historyTarget, setHistoryTarget] = useState<RepositoryRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadRepository = useCallback(async () => {
    try {
      const res = await apiRequest<RepositoryRow[]>('/repository');
      setRows(res);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat repositori eviden.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<RepositoryRow[]>('/repository')
      .then((res) => {
        if (active) setRows(res);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat repositori eviden.',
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

  const handleDelete = async (row: RepositoryRow | EvidenceItem, scope: 'slot' | 'single') => {
    const versionCount = 'version_count' in row ? (row.version_count ?? 1) : 1;
    const confirmText =
      scope === 'slot' && versionCount > 1
        ? `Hapus berkas "${row.nama_file}" beserta seluruh ${versionCount} versinya dari repositori?`
        : `Hapus berkas "${row.nama_file}" (v${row.versi}) dari repositori?`;
    if (!window.confirm(confirmText)) return;
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const query = scope === 'slot' ? '?scope=slot' : '';
      const res = await apiRequest<{ message: string }>(
        `/repository/evidence/${row.id_eviden}${query}`,
        { method: 'DELETE' },
      );
      setSuccessMessage(res.message);
      setHistoryTarget(null);
      await loadRepository();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menghapus berkas dari repositori.',
      );
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.nama_file.toLowerCase().includes(q) ||
        r.nama_modul.toLowerCase().includes(q) ||
        r.nama_unit.toLowerCase().includes(q) ||
        r.deskripsi_indikator.toLowerCase().includes(q) ||
        (r.folder_label?.toLowerCase().includes(q) ?? false),
    );
  }, [rows, searchQuery]);

  const moduleFolders = useMemo<ModuleFolder[]>(() => {
    const map = new Map<string, ModuleFolder>();
    for (const row of filtered) {
      let folder = map.get(row.id_modul);
      if (!folder) {
        folder = {
          id_modul: row.id_modul,
          nama_modul: row.nama_modul,
          nama_unit: row.nama_unit,
          files: [],
          indicatorsCount: 0,
        };
        map.set(row.id_modul, folder);
      }
      folder.files.push(row);
    }
    for (const folder of map.values()) {
      folder.indicatorsCount = new Set(folder.files.map((f) => f.id_indikator)).size;
    }
    return Array.from(map.values()).sort((a, b) =>
      a.nama_modul.localeCompare(b.nama_modul),
    );
  }, [filtered]);

  const activeModule = useMemo(
    () => moduleFolders.find((m) => m.id_modul === selectedModuleId) ?? null,
    [moduleFolders, selectedModuleId],
  );

  const indicatorFolders = useMemo<IndicatorFolder[]>(() => {
    if (!activeModule) return [];
    const map = new Map<string, IndicatorFolder>();
    for (const file of activeModule.files) {
      let folder = map.get(file.id_indikator);
      if (!folder) {
        folder = {
          id_indikator: file.id_indikator,
          nomor_urut: file.nomor_urut ?? 0,
          deskripsi_indikator: file.deskripsi_indikator,
          files: [],
          subLabels: [],
        };
        map.set(file.id_indikator, folder);
      }
      folder.files.push(file);
    }
    for (const folder of map.values()) {
      folder.subLabels = Array.from(
        new Set(
          folder.files
            .map((f) => f.folder_label)
            .filter((label): label is string => Boolean(label)),
        ),
      );
    }
    return Array.from(map.values()).sort((a, b) => a.nomor_urut - b.nomor_urut);
  }, [activeModule]);

  const activeIndicator = useMemo(
    () =>
      indicatorFolders.find((i) => i.id_indikator === selectedIndicatorId) ?? null,
    [indicatorFolders, selectedIndicatorId],
  );

  const handleDownload = async (row: EvidenceItem) => {
    if (/^https?:\/\//i.test(row.path_file)) {
      window.open(row.path_file, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      const token = localStorage.getItem('monev_token');
      const res = await fetch(
        `${API_BASE_URL}/repository/evidence/${row.id_eviden}/download`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (!res.ok) throw new Error('Gagal mengunduh berkas.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = row.nama_file;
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

  const renderFileTable = (items: RepositoryRow[], showModuleColumn: boolean) => (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Nama Berkas</th>
            {showModuleColumn && <th>Modul &amp; Indikator</th>}
            {!showModuleColumn && <th>Kategori / Sub-folder</th>}
            <th>Format</th>
            <th>Ukuran</th>
            <th>Diunggah</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {items.map((row) => {
            const isLink = /^https?:\/\//i.test(row.path_file);
            const versionCount = row.version_count ?? 1;
            return (
              <tr key={row.id_eviden}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <FileText size={16} color="#006a55" />
                    <div>
                      <strong>{row.nama_file}</strong>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        Versi terbaru: v{row.versi} • {row.nama_pic}
                      </div>
                    </div>
                  </div>
                </td>
                {showModuleColumn ? (
                  <td>
                    <div style={{ fontWeight: 600 }}>{row.nama_modul}</div>
                    <small style={{ color: '#64748b' }}>
                      {row.nama_unit} • {row.deskripsi_indikator}
                    </small>
                  </td>
                ) : (
                  <td>
                    {row.folder_label ? (
                      <span className="tag">{row.folder_label}</span>
                    ) : (
                      <span style={{ fontSize: 12, color: '#94a3b8' }}>Umum</span>
                    )}
                  </td>
                )}
                <td>
                  <span className="tag">{row.format_file.toUpperCase()}</span>
                </td>
                <td>{isLink ? 'Tautan Awan' : `${row.ukuran_file_mb.toFixed(2)} MB`}</td>
                <td>{formatDateIndo(row.waktu_unggah)}</td>
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button
                      type="button"
                      className="btn o sm"
                      onClick={() => setPreviewTarget(row)}
                    >
                      <Eye size={13} /> Pratinjau
                    </button>
                    {canDownload && (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => void handleDownload(row)}
                      >
                        <Download size={13} /> Unduh
                      </button>
                    )}
                    {versionCount > 1 && (
                      <button
                        type="button"
                        className="btn o sm"
                        onClick={() => setHistoryTarget(row)}
                      >
                        <History size={13} /> Riwayat ({versionCount})
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        className="btn d sm"
                        onClick={() => void handleDelete(row, 'slot')}
                      >
                        <Trash2 size={13} /> Hapus
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>Repositori Eviden (Read-Only)</h1>
          <p>Penelusuran arsip dokumen bukti kepatuhan internal lintas modul dan unit kerja.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="upl-view-tabs">
            <button
              type="button"
              className={`upl-view-btn ${viewMode === 'folder' ? 'on' : ''}`}
              onClick={() => setViewMode('folder')}
            >
              <Folder size={14} /> Folder per Modul
            </button>
            <button
              type="button"
              className={`upl-view-btn ${viewMode === 'all' ? 'on' : ''}`}
              onClick={() => setViewMode('all')}
            >
              <List size={14} /> Semua File
            </button>
          </div>
          <div className="rev-search-box">
            <Search size={15} color="#94a3b8" />
            <input
              type="text"
              placeholder="Cari berkas, modul, kategori..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      {viewMode === 'folder' && !loading && (
        <nav
          aria-label="Breadcrumb Repositori"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            fontSize: 13,
            fontWeight: 600,
            color: '#475569',
          }}
        >
          {(activeModule || activeIndicator) && (
            <button
              type="button"
              className="btn o sm"
              onClick={() => {
                if (activeIndicator) {
                  setSelectedIndicatorId(null);
                } else {
                  setSelectedModuleId(null);
                }
              }}
            >
              <ChevronLeft size={14} /> Kembali
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSelectedModuleId(null);
              setSelectedIndicatorId(null);
            }}
            style={{
              background: 'none',
              border: 0,
              padding: '2px 4px',
              cursor: 'pointer',
              color: !activeModule ? '#006a55' : '#475569',
              fontWeight: !activeModule ? 800 : 600,
            }}
          >
            Repositori
          </button>
          {activeModule && (
            <>
              <ChevronRight size={14} color="#94a3b8" />
              <button
                type="button"
                onClick={() => setSelectedIndicatorId(null)}
                style={{
                  background: 'none',
                  border: 0,
                  padding: '2px 4px',
                  cursor: 'pointer',
                  color: !activeIndicator ? '#006a55' : '#475569',
                  fontWeight: !activeIndicator ? 800 : 600,
                }}
              >
                {activeModule.nama_modul}
              </button>
            </>
          )}
          {activeIndicator && (
            <>
              <ChevronRight size={14} color="#94a3b8" />
              <span style={{ color: '#006a55', fontWeight: 800 }}>
                {activeIndicator.nomor_urut ? `${activeIndicator.nomor_urut}. ` : ''}
                {activeIndicator.deskripsi_indikator}
              </span>
            </>
          )}
        </nav>
      )}

      <section className="card">
        {loading ? (
          <p className="empty-state">Memuat repositori eviden...</p>
        ) : filtered.length === 0 ? (
          <p className="empty-state">Belum ada dokumen di repositori.</p>
        ) : viewMode === 'all' ? (
          renderFileTable(filtered, true)
        ) : !activeModule ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
              gap: 14,
            }}
          >
            {moduleFolders.map((mod) => (
              <button
                key={mod.id_modul}
                type="button"
                onClick={() => {
                  setSelectedModuleId(mod.id_modul);
                  setSelectedIndicatorId(null);
                  void trackActivity('Membaca & Melihat Modul', mod.nama_modul);
                }}
                style={{
                  textAlign: 'left',
                  padding: 16,
                  borderRadius: 14,
                  border: '1px solid #e2e8f0',
                  background: '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                }}
              >
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 12,
                    background: '#e8f8f6',
                    color: '#006a55',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Folder size={22} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                    {mod.nama_modul}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    {mod.nama_unit}
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                    <span className="tag ok">{mod.files.length} berkas</span>
                    <span className="tag">{mod.indicatorsCount} indikator</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : !activeIndicator ? (
          <div className="page-stack" style={{ gap: 10 }}>
            {indicatorFolders.map((ind) => (
              <button
                key={ind.id_indikator}
                type="button"
                onClick={() => setSelectedIndicatorId(ind.id_indikator)}
                style={{
                  textAlign: 'left',
                  padding: '14px 16px',
                  borderRadius: 12,
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <FolderOpen size={20} color="#006a55" />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                      {ind.nomor_urut ? `${ind.nomor_urut}. ` : ''}
                      {ind.deskripsi_indikator}
                    </div>
                    {ind.subLabels.length > 0 && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                        {ind.subLabels.map((lbl) => (
                          <span key={lbl} className="tag" style={{ fontSize: 10.5 }}>
                            {lbl}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <span className="tag ok" style={{ flexShrink: 0 }}>
                  {ind.files.length} berkas
                </span>
              </button>
            ))}
          </div>
        ) : (
          renderFileTable(activeIndicator.files, false)
        )}
      </section>

      {previewTarget && (
        <EvidencePreviewModal
          evidence={previewTarget}
          canDownload={canDownload}
          versionsEndpoint={`/repository/evidence/${previewTarget.id_eviden}/versions`}
          downloadEndpointBase="/repository/evidence"
          onClose={() => setPreviewTarget(null)}
        />
      )}

      {historyTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Riwayat Versi Berkas"
        >
          <div className="modal-card" style={{ maxWidth: 680 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Riwayat Versi Berkas</h2>
                <p className="modal-subtitle">{historyTarget.nama_file}</p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Tutup riwayat"
                onClick={() => setHistoryTarget(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Versi</th>
                    <th>Pengunggah</th>
                    <th>Tanggal</th>
                    <th>Ukuran</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {(historyTarget.versions ?? [historyTarget]).map((ver) => {
                    const isLink = /^https?:\/\//i.test(ver.path_file);
                    return (
                      <tr key={ver.id_eviden}>
                        <td>
                          <span className="tag ok">v{ver.versi}</span>
                        </td>
                        <td>{ver.nama_pic}</td>
                        <td>{formatDateIndo(ver.waktu_unggah)}</td>
                        <td>
                          {isLink ? 'Tautan Awan' : `${ver.ukuran_file_mb.toFixed(2)} MB`}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn o sm"
                              onClick={() => setPreviewTarget(ver)}
                            >
                              <Eye size={13} /> Pratinjau
                            </button>
                            {canDownload && (
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() => void handleDownload(ver)}
                              >
                                <Download size={13} /> Unduh
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                className="btn d sm"
                                onClick={() => void handleDelete(ver, 'single')}
                              >
                                <Trash2 size={13} /> Hapus
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

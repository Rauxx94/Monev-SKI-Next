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
import ConfirmModal, { type ConfirmDialogState } from '@/components/common/ConfirmModal';
import EvidencePreviewModal from '@/components/evidence/EvidencePreviewModal';
import { API_BASE_URL, apiRequest, trackActivity } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import type { EvidenceItem } from '@/types/evidence';

interface RepositoryRow extends EvidenceItem {
  id_modul: string;
  nama_modul: string;
  nama_unit: string;
  id_periode?: string;
  nama_periode?: string;
  siklus?: string;
  tahun?: number;
  tenggat_unggah?: string | null;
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
  periodsCount: number;
  indicatorsCount: number;
}

interface PeriodFolder {
  id_jadwal: string;
  nama_periode: string;
  siklus: string;
  tahun: number | null;
  tenggat_unggah: string | null;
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
  const { tr } = useLang();
  const repPerms = useAppProfile()?.permissions.rep;
  const canDownload = Boolean(repPerms?.can_download);
  const canDelete = Boolean(repPerms?.can_delete);
  const [rows, setRows] = useState<RepositoryRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'folder' | 'all'>('folder');
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null);
  const [selectedIndicatorId, setSelectedIndicatorId] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<EvidenceItem | null>(null);
  const [historyTarget, setHistoryTarget] = useState<RepositoryRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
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

  const handleDelete = (row: RepositoryRow | EvidenceItem, scope: 'slot' | 'single') => {
    const versionCount = 'version_count' in row ? (row.version_count ?? 1) : 1;
    const confirmText =
      scope === 'slot' && versionCount > 1
        ? `Hapus berkas "${row.nama_file}" beserta seluruh ${versionCount} versinya dari repositori?`
        : `Hapus berkas "${row.nama_file}" (v${row.versi}) dari repositori?`;
    setConfirmDialog({
      title: 'Hapus Berkas Repositori',
      message: confirmText,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmLoading(true);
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
          setConfirmDialog(null);
          await loadRepository();
        } catch (error: unknown) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal menghapus berkas dari repositori.',
          );
          setConfirmDialog(null);
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.nama_file.toLowerCase().includes(q) ||
        r.nama_modul.toLowerCase().includes(q) ||
        r.nama_unit.toLowerCase().includes(q) ||
        (r.nama_periode?.toLowerCase().includes(q) ?? false) ||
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
          periodsCount: 0,
          indicatorsCount: 0,
        };
        map.set(row.id_modul, folder);
      }
      folder.files.push(row);
    }
    for (const folder of map.values()) {
      folder.periodsCount = new Set(folder.files.map((f) => f.id_jadwal)).size;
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

  const periodFolders = useMemo<PeriodFolder[]>(() => {
    if (!activeModule) return [];
    const map = new Map<string, PeriodFolder>();
    for (const file of activeModule.files) {
      let folder = map.get(file.id_jadwal);
      if (!folder) {
        folder = {
          id_jadwal: file.id_jadwal,
          nama_periode: file.nama_periode ?? 'Periode Penilaian',
          siklus: file.siklus ?? '',
          tahun: file.tahun ?? null,
          tenggat_unggah: file.tenggat_unggah ?? null,
          files: [],
          indicatorsCount: 0,
        };
        map.set(file.id_jadwal, folder);
      }
      folder.files.push(file);
    }
    for (const folder of map.values()) {
      folder.indicatorsCount = new Set(folder.files.map((f) => f.id_indikator)).size;
    }
    return Array.from(map.values()).sort((a, b) =>
      (b.tenggat_unggah ?? '').localeCompare(a.tenggat_unggah ?? ''),
    );
  }, [activeModule]);

  const activePeriod = useMemo(
    () => periodFolders.find((p) => p.id_jadwal === selectedScheduleId) ?? null,
    [periodFolders, selectedScheduleId],
  );

  const indicatorFolders = useMemo<IndicatorFolder[]>(() => {
    if (!activePeriod) return [];
    const map = new Map<string, IndicatorFolder>();
    for (const file of activePeriod.files) {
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
  }, [activePeriod]);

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
    <>
      <div className="flex flex-col gap-3 md:hidden">
        {items.map((row) => {
          const isLink = /^https?:\/\//i.test(row.path_file);
          const versionCount = row.version_count ?? 1;
          return (
            <div
              key={row.id_eviden}
              className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
            >
              <div className="flex items-start gap-2.5">
                <FileText size={16} color="#006a55" className="mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="break-all text-sm font-bold text-slate-900">
                    {row.nama_file}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    v{row.versi} • {row.nama_pic}
                  </div>
                </div>
                <span className="tag shrink-0">{row.format_file.toUpperCase()}</span>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-600">
                {showModuleColumn ? (
                  <div className="col-span-2">
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Modul &amp; Indikator
                    </span>
                    <div className="font-semibold text-slate-800">{row.nama_modul}</div>
                    <div className="text-[11px] text-slate-500">
                      {row.nama_unit} • {row.deskripsi_indikator}
                    </div>
                  </div>
                ) : (
                  <div>
                    <span className="text-[11px] font-medium text-slate-400 block">
                      Kategori
                    </span>
                    <span className="font-semibold text-slate-700">
                      {row.folder_label || 'Umum'}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-[11px] font-medium text-slate-400 block">
                    Ukuran
                  </span>
                  <span>
                    {isLink ? 'Tautan Awan' : `${row.ukuran_file_mb.toFixed(2)} MB`}
                  </span>
                </div>
                <div className={showModuleColumn ? '' : 'col-span-2'}>
                  <span className="text-[11px] font-medium text-slate-400 block">
                    Diunggah
                  </span>
                  <span>{formatDateIndo(row.waktu_unggah)}</span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  className="btn o sm flex-1 justify-center"
                  onClick={() => setPreviewTarget(row)}
                >
                  <Eye size={13} /> Pratinjau
                </button>
                {canDownload && (
                  <button
                    type="button"
                    className="btn sm flex-1 justify-center"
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
            </div>
          );
        })}
      </div>

      <div className="table-wrap hidden md:block">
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
    </>
  );

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>{tr('Repositori Eviden (Baca Saja)', 'Evidence Repository (Read-Only)')}</h1>
          <p>{tr('Penelusuran arsip dokumen bukti kepatuhan internal lintas modul dan unit kerja.', 'Browse internal compliance evidence archives across modules and work units.')}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="upl-view-tabs">
            <button
              type="button"
              className={`upl-view-btn ${viewMode === 'folder' ? 'on' : ''}`}
              onClick={() => setViewMode('folder')}
            >
              <Folder size={14} /> {tr('Folder per Modul', 'Folders by Module')}
            </button>
            <button
              type="button"
              className={`upl-view-btn ${viewMode === 'all' ? 'on' : ''}`}
              onClick={() => setViewMode('all')}
            >
              <List size={14} /> {tr('Semua Berkas', 'All Files')}
            </button>
          </div>
          <div className="rev-search-box">
            <Search size={15} color="#94a3b8" />
            <input
              type="text"
              placeholder={tr('Cari berkas, modul, kategori...', 'Search files, modules, categories...')}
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
          {(activeModule || activePeriod || activeIndicator) && (
            <button
              type="button"
              className="btn o sm"
              onClick={() => {
                if (activeIndicator) {
                  setSelectedIndicatorId(null);
                } else if (activePeriod) {
                  setSelectedScheduleId(null);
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
              setSelectedScheduleId(null);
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
                onClick={() => {
                  setSelectedScheduleId(null);
                  setSelectedIndicatorId(null);
                }}
                style={{
                  background: 'none',
                  border: 0,
                  padding: '2px 4px',
                  cursor: 'pointer',
                  color: !activePeriod ? '#006a55' : '#475569',
                  fontWeight: !activePeriod ? 800 : 600,
                }}
              >
                {activeModule.nama_modul}
              </button>
            </>
          )}
          {activePeriod && (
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
                {activePeriod.nama_periode}
                {activePeriod.tahun ? ` ${activePeriod.tahun}` : ''}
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
                  setSelectedScheduleId(null);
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
                    <span className="tag">{mod.periodsCount} periode</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : !activePeriod ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))',
              gap: 14,
            }}
          >
            {periodFolders.map((per) => (
              <button
                key={per.id_jadwal}
                type="button"
                onClick={() => {
                  setSelectedScheduleId(per.id_jadwal);
                  setSelectedIndicatorId(null);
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
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Folder size={20} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                    {per.nama_periode}
                    {per.tahun ? ` ${per.tahun}` : ''}
                  </div>
                  {per.siklus && (
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                      Siklus {per.siklus}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                    <span className="tag ok">{per.files.length} berkas</span>
                    <span className="tag">{per.indicatorsCount} indikator</span>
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
            <div className="flex flex-col gap-2.5 md:hidden">
              {(historyTarget.versions ?? [historyTarget]).map((ver) => {
                const isLink = /^https?:\/\//i.test(ver.path_file);
                return (
                  <div
                    key={ver.id_eviden}
                    className="rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="tag ok">v{ver.versi}</span>
                      <span className="text-xs text-slate-500">
                        {isLink ? 'Tautan Awan' : `${ver.ukuran_file_mb.toFixed(2)} MB`}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-slate-800">
                      {ver.nama_pic}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatDateIndo(ver.waktu_unggah)}
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2 border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        className="btn o sm flex-1 justify-center"
                        onClick={() => setPreviewTarget(ver)}
                      >
                        <Eye size={13} /> Pratinjau
                      </button>
                      {canDownload && (
                        <button
                          type="button"
                          className="btn sm flex-1 justify-center"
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
                  </div>
                );
              })}
            </div>

            <div className="table-wrap hidden md:block">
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
      <ConfirmModal
        dialog={confirmDialog}
        loading={confirmLoading}
        onClose={() => setConfirmDialog(null)}
      />
    </div>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Search } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import { useAppProfile } from '@/components/layout/AppShell';
import EvidencePreviewModal from '@/components/evidence/EvidencePreviewModal';
import ReviewEvalModal from '@/components/reviews/ReviewEvalModal';
import { apiRequest, trackActivity } from '@/lib/api';
import { classifyReviewNote } from '@/lib/review-notes';
import type { EvidenceItem } from '@/types/evidence';
import type { ReviewQueueItem, ReviewQueueResponse } from '@/types/review';

type ReviewTab =
  | 'pending'
  | 'deferred'
  | 'waiting_pim'
  | 'pim_approved'
  | 'selesai'
  | 'revisi'
  | 'all';

const TAB_LABELS: Record<ReviewTab, string> = {
  pending: 'Antrean Review',
  deferred: 'Pending',
  waiting_pim: 'Menunggu Pimpinan',
  pim_approved: 'Disetujui Pimpinan',
  selesai: 'Selesai',
  revisi: 'Perlu Revisi',
  all: 'Semua Berkas',
};

function formatDateIndo(iso: string | null | undefined): string {
  if (!iso) return 'Sesuai Jadwal';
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

function getReviewStatusMeta(statusEviden: string): {
  label: string;
  bg: string;
  color: string;
} {
  if (statusEviden === 'f') {
    return { label: 'Selesai (Disetujui)', bg: '#dcfce7', color: '#166534' };
  }
  if (statusEviden === 'p') {
    return { label: 'Disetujui Pimpinan', bg: '#dcfce7', color: '#166534' };
  }
  if (statusEviden === 'a') {
    return { label: 'Menunggu Pimpinan', bg: '#f3e8ff', color: '#7e22ce' };
  }
  if (statusEviden === 'r') {
    return { label: 'Perlu Revisi PIC', bg: '#ffe4e6', color: '#9f1239' };
  }
  if (statusEviden === 't') {
    return { label: 'Pending (Review Berikutnya)', bg: '#fef3c7', color: '#92400e' };
  }
  return { label: 'Menunggu Review SKI', bg: '#dbeafe', color: '#1e40af' };
}

function toEvidenceItem(item: ReviewQueueItem): EvidenceItem {
  return {
    id_eviden: item.id_eviden,
    id_jadwal: item.id_jadwal,
    id_indikator: item.id_indikator,
    id_user_pic: item.id_user_pic,
    nama_pic: item.nama_pic,
    nama_file: item.nama_file,
    path_file: item.path_file,
    ukuran_file_mb: item.ukuran_file_mb,
    format_file: item.format_file,
    versi: item.versi,
    status_eviden: item.status_eviden,
    waktu_unggah: item.waktu_unggah,
    nilai_isian: item.nilai_isian,
    catatan_temuan: item.catatan_temuan,
    status_kesesuaian: item.status_kesesuaian,
    nama_reviewer: item.nama_reviewer,
  };
}

export default function ReviewsPage() {
  const profile = useAppProfile();
  const perms = profile?.permissions.rev;
  const canEdit = Boolean(perms?.can_edit);
  const canApproveFinal = Boolean(perms?.can_approve);

  const [data, setData] = useState<ReviewQueueResponse>({
    moduls: [],
    units: [],
    items: [],
  });
  const [activeTab, setActiveTab] = useState<ReviewTab>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [modFilter, setModFilter] = useState('all');
  const [unitFilter, setUnitFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [evalTarget, setEvalTarget] = useState<ReviewQueueItem | null>(null);
  const [previewTarget, setPreviewTarget] = useState<EvidenceItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [submittingBulk, setSubmittingBulk] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadQueue = useCallback(async () => {
    try {
      const res = await apiRequest<ReviewQueueResponse>('/reviews/queue');
      setData(res);
      setSelectedIds(new Set());
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat antrean review.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<ReviewQueueResponse>('/reviews/queue')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat antrean review.',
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
    const pending = data.items.filter((e) => e.status_eviden === 'u');
    const deferred = data.items.filter((e) => e.status_eviden === 't');
    const waitingPim = data.items.filter((e) => e.status_eviden === 'a');
    const pimApproved = data.items.filter((e) => e.status_eviden === 'p');
    const selesai = data.items.filter((e) => e.status_eviden === 'f');
    const revisi = data.items.filter((e) => e.status_eviden === 'r');
    return {
      pending,
      deferred,
      waitingPim,
      pimApproved,
      selesai,
      revisi,
      all: data.items,
    };
  }, [data.items]);

  const filteredList = useMemo(() => {
    let base = counts.all;
    if (activeTab === 'pending') base = counts.pending;
    else if (activeTab === 'deferred') base = counts.deferred;
    else if (activeTab === 'waiting_pim') base = counts.waitingPim;
    else if (activeTab === 'pim_approved') base = counts.pimApproved;
    else if (activeTab === 'selesai') base = counts.selesai;
    else if (activeTab === 'revisi') base = counts.revisi;

    const q = searchQuery.trim().toLowerCase();
    return base.filter((e) => {
      if (modFilter !== 'all' && e.id_modul !== modFilter) return false;
      if (unitFilter !== 'all' && e.id_unit !== unitFilter) return false;
      if (!q) return true;
      return (
        e.nama_modul.toLowerCase().includes(q) ||
        e.deskripsi_indikator.toLowerCase().includes(q) ||
        e.nama_file.toLowerCase().includes(q) ||
        e.nama_pic.toLowerCase().includes(q) ||
        e.nama_unit.toLowerCase().includes(q)
      );
    });
  }, [activeTab, counts, modFilter, searchQuery, unitFilter]);

  const visibleModuls = useMemo(() => {
    return data.moduls.filter((m) => {
      if (modFilter !== 'all' && m.id_modul !== modFilter) return false;
      if (unitFilter !== 'all' && m.id_unit_pic !== unitFilter) return false;
      return filteredList.some((e) => e.id_modul === m.id_modul);
    });
  }, [data.moduls, filteredList, modFilter, unitFilter]);

  const pendingFilteredIds = useMemo(
    () =>
      filteredList
        .filter((e) => e.status_eviden === 'u')
        .map((e) => e.id_eviden),
    [filteredList],
  );

  const selectedCanPim = useMemo(
    () =>
      data.items.filter(
        (e) =>
          selectedIds.has(e.id_eviden) &&
          ['u', 'o', 'r', 't'].includes(e.status_eviden),
      ),
    [data.items, selectedIds],
  );

  const selectedCanFinalize = useMemo(
    () =>
      data.items.filter(
        (e) => selectedIds.has(e.id_eviden) && e.status_eviden === 'p',
      ),
    [data.items, selectedIds],
  );

  const toggleItemSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleModuleSelection = (idModul: string, checked: boolean) => {
    const modItemIds = filteredList
      .filter((e) => e.id_modul === idModul)
      .map((e) => e.id_eviden);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of modItemIds) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const submitBulk = async (
    ids: string[],
    status: 'ok' | 'final',
    catatan: string,
    confirmText: string,
  ) => {
    if (ids.length === 0 || !window.confirm(confirmText)) return;
    setSubmittingBulk(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await apiRequest<{ message: string }>('/reviews', {
        method: 'POST',
        body: JSON.stringify({
          reviews: ids.map((id_eviden) => ({ id_eviden, status, catatan })),
        }),
      });
      setSuccessMessage(res.message);
      await loadQueue();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memproses evaluasi massal.',
      );
    } finally {
      setSubmittingBulk(false);
    }
  };

  const handleFinalizeModule = async (idModul: string, namaModul: string) => {
    if (
      !window.confirm(
        `Pimpinan telah menyetujui berkas untuk '${namaModul}'. Nyatakan seluruh berkas dalam modul ini SELESAI?`,
      )
    ) {
      return;
    }
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await apiRequest<{ message: string }>(
        `/reviews/modules/${idModul}/finalize`,
        { method: 'POST' },
      );
      setSuccessMessage(res.message);
      await loadQueue();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menyelesaikan modul.',
      );
    }
  };

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>Review &amp; Cross-Check SKI</h1>
          <p>
            Telaah kesesuaian berkas eviden unit kerja, berikan catatan temuan, atau ajukan ke Meja Pimpinan.
          </p>
        </div>
        <BackButton />
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      {/* Toolbar Legacy */}
      <div className="rev-toolbar">
        <div className="rev-tabs">
          {(
            [
              ['pending', counts.pending.length],
              ['deferred', counts.deferred.length],
              ['waiting_pim', counts.waitingPim.length],
              ['pim_approved', counts.pimApproved.length],
              ['selesai', counts.selesai.length],
              ['revisi', counts.revisi.length],
              ['all', counts.all.length],
            ] as const
          ).map(([tabKey, count]) => (
            <button
              key={tabKey}
              type="button"
              className={`rev-tab-btn ${activeTab === tabKey ? 'on' : ''}`}
              onClick={() => setActiveTab(tabKey)}
            >
              {TAB_LABELS[tabKey]} ({count})
            </button>
          ))}
        </div>

        <div className="rev-filter-group">
          <div className="rev-search-box">
            <Search size={15} color="#94a3b8" />
            <input
              type="text"
              placeholder="Cari modul, indikator, berkas, PIC..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <select
            className="rev-select"
            value={modFilter}
            onChange={(e) => setModFilter(e.target.value)}
          >
            <option value="all">Semua Modul</option>
            {data.moduls.map((m) => (
              <option key={m.id_modul} value={m.id_modul}>
                {m.nama_modul}
              </option>
            ))}
          </select>

          <select
            className="rev-select"
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
          >
            <option value="all">Semua Unit</option>
            {data.units.map((u) => (
              <option key={u.id_unit} value={u.id_unit}>
                {u.nama_unit}
              </option>
            ))}
          </select>

          {canEdit &&
            pendingFilteredIds.length > 0 &&
            (activeTab === 'pending' || activeTab === 'all') && (
              <button
                type="button"
                className="rev-btn-bulk"
                disabled={submittingBulk}
                onClick={() =>
                  void submitBulk(
                    pendingFilteredIds,
                    'ok',
                    'Disetujui secara massal setelah review dan cross-check SKI.',
                    `Setujui dan ajukan semua ${pendingFilteredIds.length} berkas antrean ke Pimpinan?`,
                  )
                }
              >
                Setujui Semua Antrean ({pendingFilteredIds.length})
              </button>
            )}

          {canEdit && counts.pending.length > 0 && (
            <button
              type="button"
              className="rev-btn-bulk"
              disabled={submittingBulk || selectedCanPim.length === 0}
              onClick={() =>
                void submitBulk(
                  selectedCanPim.map((e) => e.id_eviden),
                  'ok',
                  'Diajukan ke Pimpinan setelah review SKI.',
                  `Ajukan ${selectedCanPim.length} berkas terpilih ke Meja Pimpinan?`,
                )
              }
            >
              Ajukan Terpilih ke Pimpinan ({selectedCanPim.length})
            </button>
          )}

          {canApproveFinal && counts.pimApproved.length > 0 && (
            <button
              type="button"
              className="rev-btn-bulk"
              disabled={submittingBulk || selectedCanFinalize.length === 0}
              onClick={() =>
                void submitBulk(
                  selectedCanFinalize.map((e) => e.id_eviden),
                  'final',
                  'Diselesaikan oleh Ketua SKI setelah persetujuan Pimpinan.',
                  `Nyatakan ${selectedCanFinalize.length} berkas terpilih SELESAI?`,
                )
              }
            >
              Selesaikan Terpilih ({selectedCanFinalize.length})
            </button>
          )}
        </div>
      </div>

      {/* Current View Banner */}
      <div className="rev-current-view">
        <div className="rev-current-view-label">
          <span>Daftar yang sedang dibuka:</span>
          <b>{TAB_LABELS[activeTab]}</b>
        </div>
        <span className="rev-current-view-count">
          {filteredList.length} berkas ditampilkan
        </span>
      </div>

      {loading ? (
        <div className="card">
          <p className="empty-state">Memuat antrean review SKI...</p>
        </div>
      ) : visibleModuls.length === 0 ? (
        <div
          className="card"
          style={{ padding: '48px 24px', textAlign: 'center', color: '#64748b' }}
        >
          <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a', marginBottom: 4 }}>
            Tidak ada berkas pada tab {TAB_LABELS[activeTab]}
          </div>
          <div style={{ fontSize: 13 }}>
            Coba pilih tab status lain atau ubah filter pencarian di atas.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {visibleModuls.map((m) => {
            const allModEvidens = data.items.filter(
              (e) => e.id_modul === m.id_modul,
            );
            const modItemsToShow = filteredList.filter(
              (e) => e.id_modul === m.id_modul,
            );
            const totalInd = m.total_indikator || 1;
            const selesaiCount = allModEvidens.filter(
              (e) => e.status_eviden === 'f',
            ).length;
            const pimApprovedModCount = allModEvidens.filter(
              (e) => e.status_eviden === 'p',
            ).length;
            const pctDone = Math.min(
              100,
              Math.round((selesaiCount / totalInd) * 100),
            );
            const allModChecked =
              modItemsToShow.length > 0 &&
              modItemsToShow.every((e) => selectedIds.has(e.id_eviden));

            return (
              <div
                key={m.id_modul}
                style={{
                  background: '#ffffff',
                  border: '1px solid #ccfbf1',
                  borderRadius: 18,
                  padding: 20,
                  boxShadow: '0 4px 16px rgba(0,106,85,0.04)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 16,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: 12,
                    paddingBottom: 12,
                    borderBottom: '1px solid #f0fdfa',
                  }}
                >
                  <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
                      <span
                        style={{
                          background: '#006a55',
                          color: '#ffffff',
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 6,
                        }}
                      >
                        MODUL PENGAWASAN
                      </span>
                      <span className="tag">{m.nama_unit}</span>
                      <span className={`tag ${m.is_locked ? 'warn' : 'ok'}`}>
                        {m.is_locked ? 'Terkunci' : 'Aktif'}
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 4px', fontSize: 16.5, fontWeight: 800, color: '#006a55' }}>
                      {m.nama_modul}
                    </h3>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      Tenggat Unggah: <b>{formatDateIndo(m.tenggat_unggah)}</b> · Putaran Review:{' '}
                      <b>{m.review_ke ?? 1} / {m.jumlah_review ?? 1}</b>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', width: 'min(100%, 210px)' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                      {selesaiCount} / {totalInd} Indikator Selesai ({pctDone}%)
                    </div>
                    <div
                      style={{
                        width: '100%',
                        height: 6,
                        background: '#e2e8f0',
                        borderRadius: 4,
                        overflow: 'hidden',
                        marginTop: 6,
                      }}
                    >
                      <div
                        style={{
                          width: `${pctDone}%`,
                          height: '100%',
                          background: '#10b981',
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ width: 36 }}>
                          <input
                            type="checkbox"
                            checked={allModChecked}
                            onChange={(e) =>
                              toggleModuleSelection(m.id_modul, e.target.checked)
                            }
                            aria-label={`Pilih semua berkas ${m.nama_modul}`}
                          />
                        </th>
                        <th>BUTIR INDIKATOR</th>
                        <th>DOKUMEN EVIDEN</th>
                        <th>PENGUNGGAH &amp; WAKTU</th>
                        <th>STATUS &amp; TEMUAN</th>
                        <th style={{ textAlign: 'right' }}>AKSI EVALUASI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modItemsToShow.map((item) => {
                        const statusMeta = getReviewStatusMeta(item.status_eviden);
                        return (
                          <tr key={item.id_eviden}>
                            <td>
                              <input
                                type="checkbox"
                                checked={selectedIds.has(item.id_eviden)}
                                onChange={() => toggleItemSelection(item.id_eviden)}
                              />
                            </td>
                            <td>
                              <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                                {item.deskripsi_indikator}
                              </div>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                                <span className="tag" style={{ fontSize: 10 }}>
                                  {item.nama_unit}
                                </span>
                                <span
                                  className="tag"
                                  style={{
                                    fontSize: 10,
                                    background: '#eff6ff',
                                    color: '#1d4ed8',
                                    borderColor: '#bfdbfe',
                                  }}
                                >
                                  {(item.review_count ?? 0) > 0
                                    ? `Review ke-${item.review_ke ?? item.review_count}/${item.target_review ?? 1}`
                                    : `Belum Direview (0/${item.target_review ?? 1})`}
                                </span>
                              </div>
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <button
                                  type="button"
                                  onClick={() => setPreviewTarget(toEvidenceItem(item))}
                                  style={{
                                    border: 0,
                                    background: 'none',
                                    padding: 0,
                                    color: '#006a55',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                  }}
                                >
                                  {item.nama_file}
                                </button>
                                <button
                                  type="button"
                                  className="btn o sm"
                                  style={{ padding: '3px 8px', fontSize: 11 }}
                                  onClick={() => setPreviewTarget(toEvidenceItem(item))}
                                >
                                  <Eye size={12} /> Lihat
                                </button>
                              </div>
                              <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                                {/^https?:\/\//i.test(item.path_file)
                                  ? `Tautan ${item.format_file.toUpperCase()}`
                                  : `${item.ukuran_file_mb.toFixed(2)} MB`}{' '}
                                · Versi {item.versi}
                              </div>
                            </td>
                            <td>
                              <strong>{item.nama_pic}</strong>
                              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                                {formatDateIndo(item.waktu_unggah)}
                              </div>
                            </td>
                            <td>
                              <span
                                style={{
                                  background: statusMeta.bg,
                                  color: statusMeta.color,
                                  padding: '3px 9px',
                                  borderRadius: 6,
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  display: 'inline-block',
                                }}
                              >
                                {statusMeta.label}
                              </span>
                              {(() => {
                                const note = classifyReviewNote(item.catatan_temuan);
                                if (!note) return null;
                                const isPim = note.source === 'pimpinan';
                                return (
                                  <div
                                    style={{
                                      marginTop: 5,
                                      fontSize: 11.5,
                                      color: isPim ? '#92400e' : '#9f1239',
                                      background: isPim ? '#fffbeb' : '#fff1f2',
                                      borderLeft: `3px solid ${isPim ? '#f59e0b' : '#f43f5e'}`,
                                      padding: '4px 8px',
                                      borderRadius: 6,
                                    }}
                                  >
                                    <strong>{isPim ? 'Catatan Pimpinan:' : 'Temuan SKI:'}</strong>{' '}
                                    {note.text}
                                  </div>
                                );
                              })()}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                <button
                                  type="button"
                                  className="btn o sm"
                                  onClick={() => setPreviewTarget(toEvidenceItem(item))}
                                >
                                  Lihat Berkas
                                </button>
                                {item.status_eviden === 'p' && canApproveFinal && (
                                  <button
                                    type="button"
                                    className="rev-btn-quick-ok"
                                    onClick={() =>
                                      void submitBulk(
                                        [item.id_eviden],
                                        'final',
                                        'Diselesaikan setelah persetujuan Pimpinan.',
                                        `Nyatakan "${item.nama_file}" SELESAI?`,
                                      )
                                    }
                                  >
                                    Selesai
                                  </button>
                                )}
                                {canEdit &&
                                  !['f', 'p', 'a'].includes(item.status_eviden) && (
                                    <button
                                      type="button"
                                      className="rev-btn-eval"
                                      onClick={() => {
                                        void trackActivity(
                                          'Membaca & Memeriksa Modul',
                                          item.nama_modul,
                                        );
                                        setEvalTarget(item);
                                      }}
                                    >
                                      {item.status_eviden === 'u'
                                        ? 'Tinjau & Nilai'
                                        : 'Tinjau'}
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

                {pimApprovedModCount > 0 && canApproveFinal && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 10,
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderRadius: 12,
                      padding: '12px 16px',
                    }}
                  >
                    <div>
                      <strong style={{ color: '#166534', fontSize: 13 }}>
                        ✓ {pimApprovedModCount} Berkas Telah Disetujui Pimpinan
                      </strong>
                      <div style={{ color: '#15803d', fontSize: 12 }}>
                        Silakan tekan tombol Selesai untuk mengonfirmasi status akhir modul ini.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => void handleFinalizeModule(m.id_modul, m.nama_modul)}
                    >
                      Selesaikan Seluruh Berkas Modul Ini (Selesai)
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {evalTarget && (
        <ReviewEvalModal
          item={evalTarget}
          canApproveFinal={canApproveFinal}
          onPreview={() => setPreviewTarget(toEvidenceItem(evalTarget))}
          onClose={() => setEvalTarget(null)}
          onSuccess={async (msg) => {
            setEvalTarget(null);
            setSuccessMessage(msg);
            await loadQueue();
          }}
        />
      )}

      {previewTarget && (
        <EvidencePreviewModal
          evidence={previewTarget}
          canDownload={true}
          versionsEndpoint={`/reviews/evidence/${previewTarget.id_eviden}/versions`}
          downloadEndpointBase="/reviews/evidence"
          onClose={() => setPreviewTarget(null)}
        />
      )}
    </div>
  );
}

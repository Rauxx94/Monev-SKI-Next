'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, Search } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import { useAppProfile } from '@/components/layout/AppShell';
import LeaderDecisionModal from '@/components/approvals/LeaderDecisionModal';
import EvidencePreviewModal from '@/components/evidence/EvidencePreviewModal';
import { apiRequest } from '@/lib/api';
import { classifyReviewNote } from '@/lib/review-notes';
import type { ApprovalQueueItem, LeaderQueueResponse } from '@/types/approval';
import type { EvidenceItem } from '@/types/evidence';

type ApprovalTab = 'pending' | 'approved' | 'revision';

function formatDateIndo(iso: string): string {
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

function toEvidenceItem(item: ApprovalQueueItem): EvidenceItem {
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

export default function ApprovalsPage() {
  const profile = useAppProfile();
  const canApprove = Boolean(profile?.permissions.apm.can_approve);

  const [data, setData] = useState<LeaderQueueResponse>({
    items: [],
    recommendations: [],
  });
  const [activeTab, setActiveTab] = useState<ApprovalTab>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [decisionTarget, setDecisionTarget] = useState<ApprovalQueueItem | null>(
    null,
  );
  const [previewTarget, setPreviewTarget] = useState<EvidenceItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [submittingBulk, setSubmittingBulk] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadQueue = useCallback(async () => {
    try {
      const res = await apiRequest<LeaderQueueResponse>('/approvals/leader/queue');
      setData(res);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat antrean approval.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<LeaderQueueResponse>('/approvals/leader/queue')
      .then((res) => {
        if (!active) return;
        setData(res);
        // Tandai otomatis rekomendasi yang belum dilihat pimpinan
        for (const rec of res.recommendations) {
          if (!rec.is_dilihat_pimpinan) {
            void apiRequest(`/approvals/recommendations/${rec.id_rekomendasi}/seen`, {
              method: 'PATCH',
            }).catch(() => {});
          }
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat antrean approval.',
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
    const pending = data.items.filter((e) => e.status_eviden === 'a');
    const approved = data.items.filter(
      (e) => e.status_eviden === 'p' || e.status_eviden === 'f',
    );
    const revision = data.items.filter((e) => e.status_eviden === 'r');
    return { pending, approved, revision };
  }, [data.items]);

  const filteredItems = useMemo(() => {
    const base =
      activeTab === 'pending'
        ? counts.pending
        : activeTab === 'approved'
          ? counts.approved
          : counts.revision;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (e) =>
        e.nama_modul.toLowerCase().includes(q) ||
        e.nama_unit.toLowerCase().includes(q) ||
        e.nama_file.toLowerCase().includes(q),
    );
  }, [activeTab, counts, searchQuery]);

  const handleBulkApproveAll = async () => {
    const ids = counts.pending.map((e) => e.id_eviden);
    if (
      ids.length === 0 ||
      !window.confirm(
        `Setujui seluruh ${ids.length} berkas yang menunggu dan kembalikan ke SKI untuk penyelesaian akhir?`,
      )
    ) {
      return;
    }
    setSubmittingBulk(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const res = await apiRequest<{ message: string }>('/approvals/leader/bulk', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      });
      setSuccessMessage(res.message);
      await loadQueue();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menyetujui berkas massal.',
      );
    } finally {
      setSubmittingBulk(false);
    }
  };

  return (
    <div className="apm-shell">
      <header className="hero" style={{ marginBottom: 4 }}>
        <div>
          <h1>Approval &amp; Disposisi Pimpinan</h1>
          <p>
            Tinjau eviden hasil verifikasi Tim SKI, berikan persetujuan, atau kirim instruksi disposisi.
          </p>
        </div>
        <BackButton />
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      <div className="apm-toolbar">
        <div className="apm-tabs">
          <button
            type="button"
            className={`apm-tab ${activeTab === 'pending' ? 'active' : ''}`}
            onClick={() => setActiveTab('pending')}
          >
            <span>Menunggu Approval</span>
            <span className="apm-count">{counts.pending.length}</span>
          </button>
          <button
            type="button"
            className={`apm-tab ${activeTab === 'approved' ? 'active' : ''}`}
            onClick={() => setActiveTab('approved')}
          >
            <span>Telah Disetujui</span>
            <span className="apm-count">{counts.approved.length}</span>
          </button>
          <button
            type="button"
            className={`apm-tab ${activeTab === 'revision' ? 'active' : ''}`}
            onClick={() => setActiveTab('revision')}
          >
            <span>Perlu Revisi PIC</span>
            <span className="apm-count revision">{counts.revision.length}</span>
          </button>
        </div>

        <label className="apm-search-wrap">
          <Search className="apm-search-icon" color="#94a3b8" />
          <input
            className="apm-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari modul / unit..."
          />
        </label>
      </div>

      <div className="apm-content">
        {activeTab === 'pending' && filteredItems.length > 0 && canApprove && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 12,
            }}
          >
            <span style={{ fontSize: 12.5, color: '#64748b' }}>
              Berkas yang menunggu keputusan pimpinan
            </span>
            <button
              type="button"
              className="btn sm"
              disabled={submittingBulk}
              onClick={() => void handleBulkApproveAll()}
            >
              Setujui Semua ({counts.pending.length})
            </button>
          </div>
        )}

        {loading ? (
          <div className="apm-empty">
            <span className="apm-empty-message">Memuat daftar persetujuan...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="apm-empty">
            <FileText size={34} color="#94a3b8" />
            <b className="apm-empty-title">
              {searchQuery.trim()
                ? 'Tidak ada berkas yang cocok dengan pencarian.'
                : activeTab === 'pending'
                  ? 'Tidak ada berkas menunggu approval'
                  : activeTab === 'approved'
                    ? 'Belum ada berkas disetujui'
                    : 'Tidak ada berkas perlu revisi'}
            </b>
            <span className="apm-empty-message">
              {activeTab === 'pending'
                ? 'Seluruh berkas yang diajukan telah selesai dievaluasi.'
                : activeTab === 'approved'
                  ? 'Dokumen yang telah disetujui akan tampil di sini.'
                  : 'Seluruh dokumen unit kerja telah memenuhi standar kelengkapan SKI.'}
            </span>
          </div>
        ) : (
          <div>
            {filteredItems.map((item) => {
              const statusLabel =
                activeTab === 'pending'
                  ? 'Menunggu Approval'
                  : activeTab === 'approved'
                    ? 'Disetujui'
                    : 'Perlu Revisi PIC';
              const statusColor =
                activeTab === 'pending'
                  ? '#b45309'
                  : activeTab === 'approved'
                    ? '#15803d'
                    : '#be123c';
              const statusBg =
                activeTab === 'pending'
                  ? '#fffbeb'
                  : activeTab === 'approved'
                    ? '#f0fdf4'
                    : '#fff1f2';
              const statusBorder =
                activeTab === 'pending'
                  ? '#fde68a'
                  : activeTab === 'approved'
                    ? '#bbf7d0'
                    : '#fecdd3';

              return (
                <article
                  key={item.id_eviden}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    padding: '15px 4px',
                    borderBottom: '1px solid #eef2f7',
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 11,
                      display: 'grid',
                      placeItems: 'center',
                      background: '#f1f5f9',
                      color: '#006a55',
                      flexShrink: 0,
                    }}
                  >
                    <FileText size={20} />
                  </div>

                  <div style={{ minWidth: 0, flex: '1 1 16rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 13.5, color: '#1e293b' }}>
                        {item.nama_modul}
                      </strong>
                      <span
                        style={{
                          border: `1px solid ${statusBorder}`,
                          background: statusBg,
                          color: statusColor,
                          borderRadius: 6,
                          padding: '2px 8px',
                          fontSize: 10.5,
                          fontWeight: 700,
                        }}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div style={{ fontSize: 12.5, color: '#475569', marginTop: 4 }}>
                      {item.deskripsi_indikator}
                    </div>

                    <div style={{ display: 'flex', gap: '6px 14px', flexWrap: 'wrap', fontSize: 11.5, color: '#64748b', marginTop: 6 }}>
                      <span>
                        Unit: <strong style={{ color: '#334155' }}>{item.nama_unit}</strong>
                      </span>
                      <span>
                        PIC: <strong style={{ color: '#334155' }}>{item.nama_pic}</strong>
                      </span>
                      <span>
                        {/^https?:\/\//i.test(item.path_file)
                          ? `Tautan ${item.format_file.toUpperCase()}`
                          : `${item.ukuran_file_mb.toFixed(2)} MB`}{' '}
                        · Versi {item.versi}
                      </span>
                      <span>Diunggah: {formatDateIndo(item.waktu_unggah)}</span>
                    </div>

                    {(() => {
                      const note = classifyReviewNote(item.catatan_temuan);
                      if (!note) return null;
                      const isPim = note.source === 'pimpinan';
                      return (
                        <div
                          style={{
                            fontSize: 11.5,
                            color: isPim ? '#92400e' : '#9f1239',
                            background: isPim ? '#fffbeb' : '#fff1f2',
                            borderLeft: `3px solid ${isPim ? '#f59e0b' : '#f43f5e'}`,
                            borderRadius: 6,
                            padding: '6px 8px',
                            marginTop: 8,
                          }}
                        >
                          <strong>{isPim ? 'Catatan Pimpinan:' : 'Catatan Evaluasi SKI:'}</strong>{' '}
                          {note.text}
                        </div>
                      );
                    })()}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn o sm"
                      onClick={() => setPreviewTarget(toEvidenceItem(item))}
                    >
                      Lihat Berkas
                    </button>
                    {activeTab === 'pending' && canApprove && (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => setDecisionTarget(item)}
                      >
                        Tinjau &amp; Keputusan
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {decisionTarget && (
        <LeaderDecisionModal
          item={decisionTarget}
          onPreview={() => setPreviewTarget(toEvidenceItem(decisionTarget))}
          onClose={() => setDecisionTarget(null)}
          onSuccess={async (msg) => {
            setDecisionTarget(null);
            setSuccessMessage(msg);
            await loadQueue();
          }}
        />
      )}

      {previewTarget && (
        <EvidencePreviewModal
          evidence={previewTarget}
          canDownload={true}
          versionsEndpoint={`/approvals/evidence/${previewTarget.id_eviden}/versions`}
          downloadEndpointBase="/approvals/evidence"
          onClose={() => setPreviewTarget(null)}
        />
      )}
    </div>
  );
}

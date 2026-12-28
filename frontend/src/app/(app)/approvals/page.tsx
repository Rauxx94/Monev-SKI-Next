'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, Search } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import ConfirmModal, { type ConfirmDialogState } from '@/components/common/ConfirmModal';
import { useAppProfile } from '@/components/layout/AppShell';
import LeaderDecisionModal from '@/components/approvals/LeaderDecisionModal';
import EvidencePreviewModal from '@/components/evidence/EvidencePreviewModal';
import { apiRequest } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import { classifyReviewNote } from '@/lib/review-notes';
import { getStageStatusMeta } from '@/lib/stage-status';
import type {
  ApprovalQueueItem,
  LeaderQueueResponse,
  RecommendationItem,
} from '@/types/approval';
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
  const { lang, tr } = useLang();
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
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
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

  const groupedByModule = useMemo(() => {
    const recByModule = new Map<string, RecommendationItem>();
    for (const rec of data.recommendations) {
      if (!recByModule.has(rec.id_modul)) {
        recByModule.set(rec.id_modul, rec);
      }
    }

    const groups = new Map<
      string,
      {
        id_modul: string;
        nama_modul: string;
        nama_unit: string;
        items: ApprovalQueueItem[];
        recommendation: RecommendationItem | null;
      }
    >();

    for (const item of filteredItems) {
      const existing = groups.get(item.id_modul);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.set(item.id_modul, {
          id_modul: item.id_modul,
          nama_modul: item.nama_modul,
          nama_unit: item.nama_unit,
          items: [item],
          recommendation: recByModule.get(item.id_modul) ?? null,
        });
      }
    }

    return Array.from(groups.values());
  }, [filteredItems, data.recommendations]);

  const handleBulkApproveModule = (
    moduleName: string,
    moduleItems: ApprovalQueueItem[],
  ) => {
    const ids = moduleItems.map((e) => e.id_eviden);
    if (ids.length === 0) return;
    setConfirmDialog({
      title: 'Setujui Berkas Modul',
      message: `Setujui ${ids.length} berkas pada modul "${moduleName}" dan kembalikan ke SKI untuk penyelesaian tahap?`,
      confirmLabel: `Ya, Setujui (${ids.length})`,
      variant: 'primary',
      onConfirm: async () => {
        setSubmittingBulk(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
          const res = await apiRequest<{ message: string }>('/approvals/leader/bulk', {
            method: 'POST',
            body: JSON.stringify({ ids }),
          });
          setSuccessMessage(res.message);
          setConfirmDialog(null);
          await loadQueue();
        } catch (error: unknown) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal menyetujui berkas modul.',
          );
          setConfirmDialog(null);
        } finally {
          setSubmittingBulk(false);
        }
      },
    });
  };

  const handleBulkApproveAll = () => {
    const ids = counts.pending.map((e) => e.id_eviden);
    if (ids.length === 0) return;
    setConfirmDialog({
      title: 'Setujui Seluruh Berkas',
      message: `Setujui seluruh ${ids.length} berkas yang menunggu dan kembalikan ke SKI untuk penyelesaian tahap?`,
      confirmLabel: `Ya, Setujui Semua (${ids.length})`,
      variant: 'primary',
      onConfirm: async () => {
        setSubmittingBulk(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
          const res = await apiRequest<{ message: string }>('/approvals/leader/bulk', {
            method: 'POST',
            body: JSON.stringify({ ids }),
          });
          setSuccessMessage(res.message);
          setConfirmDialog(null);
          await loadQueue();
        } catch (error: unknown) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal menyetujui berkas massal.',
          );
          setConfirmDialog(null);
        } finally {
          setSubmittingBulk(false);
        }
      },
    });
  };

  return (
    <div className="apm-shell">
      <header className="hero" style={{ marginBottom: 4 }}>
        <div>
          <h1>{tr('Persetujuan & Disposisi Pimpinan', 'Leader Approval & Disposition')}</h1>
          <p>
            {tr(
              'Tinjau eviden hasil verifikasi Tim SKI, berikan persetujuan, atau kirim instruksi disposisi.',
              'Review SKI-verified evidence, grant approval, or send disposition instructions.',
            )}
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
            <span>{tr('Menunggu Persetujuan', 'Awaiting Approval')}</span>
            <span className="apm-count">{counts.pending.length}</span>
          </button>
          <button
            type="button"
            className={`apm-tab ${activeTab === 'approved' ? 'active' : ''}`}
            onClick={() => setActiveTab('approved')}
          >
            <span>{tr('Telah Disetujui', 'Approved')}</span>
            <span className="apm-count">{counts.approved.length}</span>
          </button>
          <button
            type="button"
            className={`apm-tab ${activeTab === 'revision' ? 'active' : ''}`}
            onClick={() => setActiveTab('revision')}
          >
            <span>{tr('Perlu Revisi PIC', 'Needs PIC Revision')}</span>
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
            placeholder={tr('Cari modul / unit...', 'Search module / unit...')}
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {groupedByModule.map((group) => {
              const firstItem = group.items[0];
              const groupMeta = getStageStatusMeta({
                statusEviden: firstItem?.status_eviden,
                tahapAktif: firstItem?.tahap_aktif,
                targetTahap: firstItem?.target_tahap,
                jadwalTahapan: firstItem?.jadwal_tahapan,
              });
              return (
                <section
                  key={group.id_modul}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: 14,
                    background: '#ffffff',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                      padding: '14px 16px',
                      background: '#f8fafc',
                      borderBottom: '1px solid #e2e8f0',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: '1 1 18rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                          {group.nama_modul}
                        </h2>
                        <span className="tag">{group.nama_unit}</span>
                        <span
                          className="tag"
                          style={{
                            background: '#eff6ff',
                            color: '#1d4ed8',
                            borderColor: '#bfdbfe',
                          }}
                        >
                          Tahap {group.items[0]?.tahap_aktif ?? 1} / {group.items[0]?.target_tahap ?? 1}
                          {(group.items[0]?.tahap_aktif ?? 1) === (group.items[0]?.target_tahap ?? 1) &&
                          (group.items[0]?.target_tahap ?? 1) > 1
                            ? ' (Final)'
                            : ''}
                        </span>
                        <span
                          style={{
                            border: `1px solid ${groupMeta.border}`,
                            background: groupMeta.bg,
                            color: groupMeta.color,
                            borderRadius: 99,
                            padding: '2px 9px',
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        >
                          {group.items.length} berkas
                        </span>
                      </div>
                      {group.recommendation?.poin_rekomendasi ? (
                        <p style={{ margin: '6px 0 0', fontSize: 12, color: '#075e57' }}>
                          <strong>Rekomendasi Ketua SKI:</strong> {group.recommendation.poin_rekomendasi}
                        </p>
                      ) : null}
                    </div>

                    {activeTab === 'pending' && canApprove && (
                      <button
                        type="button"
                        className="btn sm w-full justify-center sm:w-auto"
                        disabled={submittingBulk}
                        onClick={() => void handleBulkApproveModule(group.nama_modul, group.items)}
                      >
                        Setujui Modul Ini ({group.items.length})
                      </button>
                    )}
                  </div>

                  <div style={{ padding: '0 16px' }}>
                    {group.items.map((item, idx) => {
                      const itemMeta = getStageStatusMeta({
                        statusEviden: item.status_eviden,
                        tahapAktif: item.tahap_aktif,
                        targetTahap: item.target_tahap,
                        jadwalTahapan: item.jadwal_tahapan,
                        lang,
                      });
                      return (
                      <article
                        key={item.id_eviden}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 14,
                          padding: '14px 0',
                          borderBottom:
                            idx < group.items.length - 1 ? '1px solid #eef2f7' : 'none',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 10,
                            display: 'grid',
                            placeItems: 'center',
                            background: '#f1f5f9',
                            color: '#006a55',
                            flexShrink: 0,
                          }}
                        >
                          <FileText size={19} />
                        </div>

                        <div style={{ minWidth: 0, flex: '1 1 16rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13.5, color: '#1e293b' }}>
                              {item.deskripsi_indikator}
                            </strong>
                            <span
                              style={{
                                border: `1px solid ${itemMeta.border}`,
                                background: itemMeta.bg,
                                color: itemMeta.color,
                                borderRadius: 6,
                                padding: '2px 8px',
                                fontSize: 10.5,
                                fontWeight: 700,
                              }}
                            >
                              {itemMeta.label}
                            </span>
                            {itemMeta.detail && (
                              <span style={{ fontSize: 11, color: '#64748b' }}>
                                ({itemMeta.detail})
                              </span>
                            )}
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              gap: '6px 14px',
                              flexWrap: 'wrap',
                              fontSize: 11.5,
                              color: '#64748b',
                              marginTop: 6,
                            }}
                          >
                            <span>
                              Berkas: <strong className="break-all text-slate-700">{item.nama_file}</strong>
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

                        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                          <button
                            type="button"
                            className="btn o sm flex-1 justify-center sm:flex-initial"
                            onClick={() => setPreviewTarget(toEvidenceItem(item))}
                          >
                            Lihat Berkas
                          </button>
                          {activeTab === 'pending' && canApprove && (
                            <button
                              type="button"
                              className="btn sm flex-1 justify-center sm:flex-initial"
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
                </section>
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

      <ConfirmModal
        dialog={confirmDialog}
        loading={submittingBulk}
        onClose={() => setConfirmDialog(null)}
      />
    </div>
  );
}

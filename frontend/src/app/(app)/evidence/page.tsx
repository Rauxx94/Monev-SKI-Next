'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronLeft,
  Clock,
  Download,
  Eye,
  FileText,
  Folder,
  List,
  MoreVertical,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAppProfile } from '@/components/layout/AppShell';
import ConfirmModal, { type ConfirmDialogState } from '@/components/common/ConfirmModal';
import TemplatePreviewModal from '@/components/common/TemplatePreviewModal';
import EvidencePreviewModal from '@/components/evidence/EvidencePreviewModal';
import EvidenceUploadModal from '@/components/evidence/EvidenceUploadModal';
import { API_BASE_URL, apiRequest, trackActivity } from '@/lib/api';
import {
  formatAuditAction,
  formatAuditRole,
  formatAuditTarget,
  splitAuditDateTimeWib,
} from '@/lib/audit-format';
import { useLang } from '@/lib/i18n';
import { classifyReviewNote } from '@/lib/review-notes';
import { getStageStatusMeta } from '@/lib/stage-status';
import type {
  EvidenceCatalogModule,
  EvidenceItem,
  EvidenceModuleDetail,
  EvidenceScheduleSummary,
} from '@/types/evidence';
import type { TemplateItem } from '@/types/master-data';

function formatDateIndo(iso: string | undefined): string {
  if (!iso) return '-';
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

function buildLatestEvidenceMap(evidens: EvidenceItem[]): Map<string, EvidenceItem> {
  const map = new Map<string, EvidenceItem>();
  for (const ev of evidens) {
    if (!map.has(ev.id_indikator)) {
      map.set(ev.id_indikator, ev);
    }
  }
  return map;
}

function getModuleStats(mod: EvidenceCatalogModule) {
  const totalInd = mod.indikators.length;
  const evMap = buildLatestEvidenceMap(mod.evidens);

  const fulfilled = mod.indikators.filter((ind) => {
    const ev = evMap.get(ind.id_indikator);
    return (
      ev &&
      ev.status_eviden !== 'n' &&
      ev.status_eviden !== 'r' &&
      ev.status_eviden !== 't'
    );
  }).length;

  const hasRevisi = mod.indikators.some((ind) => {
    const ev = evMap.get(ind.id_indikator);
    return ev && ev.status_eviden === 'r';
  });

  const hasPendingStage = mod.indikators.some((ind) => {
    const ev = evMap.get(ind.id_indikator);
    return ev && ev.status_eviden === 't';
  });

  const allSelesai =
    totalInd > 0 &&
    mod.indikators.every((ind) => {
      const ev = evMap.get(ind.id_indikator);
      return ev && (ev.status_eviden === 'f' || ev.status_eviden === 's');
    });

  const tahapAktif = mod.active_schedule?.tahap_aktif ?? 1;
  const targetTahap = mod.active_schedule?.target_tahap ?? 1;

  let statusKey: 'revisi' | 'belum' | 'review' | 'selesai' = 'belum';
  let badgeText = 'Belum Selesai';
  let badgeClass = 'belum';

  if (allSelesai) {
    statusKey = 'selesai';
    badgeText = 'Selesai Final';
    badgeClass = 'selesai';
  } else if (
    mod.rekomendasi?.keputusan_pimpinan === 'Disetujui' &&
    tahapAktif < targetTahap
  ) {
    statusKey = 'review';
    badgeText = `Selesai Tahap ${tahapAktif}/${targetTahap}`;
    badgeClass = 'review';
  } else if (mod.rekomendasi?.keputusan_pimpinan === 'Disetujui') {
    statusKey = 'selesai';
    badgeText = 'Selesai';
    badgeClass = 'selesai';
  } else if (hasRevisi) {
    statusKey = 'revisi';
    badgeText = 'Perlu Revisi';
    badgeClass = 'revisi';
  } else if (hasPendingStage) {
    statusKey = 'belum';
    badgeText = `Tahap ${tahapAktif}/${targetTahap} (Kirim Eviden)`;
    badgeClass = 'belum';
  } else if (fulfilled > 0) {
    statusKey = 'review';
    badgeText = 'Menunggu Review';
    badgeClass = 'review';
  }

  const pct = totalInd > 0 ? Math.round((fulfilled / totalInd) * 100) : 0;
  const firstRevisi = mod.evidens.find((e) => e.status_eviden === 'r' && e.catatan_temuan);

  return {
    totalInd,
    fulfilled,
    pct,
    statusKey,
    badgeText,
    badgeClass,
    revisiNote: firstRevisi?.catatan_temuan ?? null,
  };
}

function getStatusBadge(
  ev: EvidenceItem | undefined,
  schedule?: EvidenceScheduleSummary | null,
): {
  label: string;
  bg: string;
  color: string;
  border: string;
} {
  return getStageStatusMeta({
    statusEviden: ev?.status_eviden ?? 'n',
    tahapAktif: schedule?.tahap_aktif,
    targetTahap: schedule?.target_tahap,
    jadwalTahapan: schedule?.jadwal_tahapan,
    mulaiPenilaian: schedule?.mulai_penilaian,
  });
}

export default function EvidencePage() {
  const { tr, dateLocale } = useLang();
  const profile = useAppProfile();
  const perms = profile?.permissions.upl;
  const canEditModule = Boolean(profile?.permissions.mod.can_edit);

  const [catalog, setCatalog] = useState<EvidenceCatalogModule[]>([]);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(null);
  const [detail, setDetail] = useState<EvidenceModuleDetail | null>(null);

  const [catSearch, setCatSearch] = useState('');
  const [catTab, setCatTab] = useState<'all' | 'revisi' | 'belum_selesai' | 'selesai'>('all');
  const [catPeriodId, setCatPeriodId] = useState<string>('all');

  const [detailSearch, setDetailSearch] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'folder' | 'daftar'>('folder');
  const [workspaceSection, setWorkspaceSection] = useState<'files' | 'notes_ski' | 'notes_pimpinan'>('files');
  const [activityTab, setActivityTab] = useState<'all' | 'upload' | 'activity'>('all');

  const [uploadTarget, setUploadTarget] = useState<{
    idJadwal: string;
    idIndikator: string;
    namaModul: string;
    deskripsiIndikator: string;
    inputType: string;
    catatanTemuan?: string | null;
    existingEvidence?: EvidenceItem | null;
    isChangeMode: boolean;
  } | null>(null);
  const [previewTarget, setPreviewTarget] = useState<EvidenceItem | null>(null);
  const [templatePreviewTarget, setTemplatePreviewTarget] =
    useState<TemplateItem | null>(null);
  const [editModModalOpen, setEditModModalOpen] = useState(false);
  const [editModName, setEditModName] = useState('');
  const [savingMod, setSavingMod] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [uploadingTemplate, setUploadingTemplate] = useState(false);
  const [editIndTarget, setEditIndTarget] = useState<{
    id_indikator: string;
    deskripsi_indikator: string;
  } | null>(null);
  const [savingInd, setSavingInd] = useState(false);
  const [indDetailTarget, setIndDetailTarget] = useState<{
    nomor: string;
    fileLabel: string;
    ind: EvidenceModuleDetail['indikators'][number];
    ev: EvidenceItem | undefined;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadCatalog = useCallback(async () => {
    try {
      const data = await apiRequest<EvidenceCatalogModule[]>('/evidence/catalog');
      setCatalog(data);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat katalog tugas eviden.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(
    async (idModul: string, overrideJadwalId?: string | null) => {
      const targetJadwal =
        overrideJadwalId !== undefined ? overrideJadwalId : selectedScheduleId;
      const qs = targetJadwal ? `?id_jadwal=${encodeURIComponent(targetJadwal)}` : '';
      try {
        const data = await apiRequest<EvidenceModuleDetail>(
          `/evidence/modules/${idModul}${qs}`,
        );
        setDetail(data);
      } catch (error: unknown) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Gagal memuat detail modul eviden.',
        );
      }
    },
    [selectedScheduleId],
  );

  useEffect(() => {
    let active = true;
    apiRequest<EvidenceCatalogModule[]>('/evidence/catalog')
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'Gagal memuat katalog tugas eviden.',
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

  useEffect(() => {
    if (!selectedModuleId) return;
    let active = true;
    const qs = selectedScheduleId
      ? `?id_jadwal=${encodeURIComponent(selectedScheduleId)}`
      : '';
    apiRequest<EvidenceModuleDetail>(`/evidence/modules/${selectedModuleId}${qs}`)
      .then((data) => {
        if (!active) return;
        setDetail(data);
        void trackActivity('Membaca & Melihat Modul', data.modul.nama_modul).then(
          (res) => {
            if (active && res?.tracked) {
              void apiRequest<EvidenceModuleDetail>(
                `/evidence/modules/${selectedModuleId}${qs}`,
              )
                .then((updated) => {
                  if (active) setDetail(updated);
                })
                .catch(() => undefined);
            }
          },
        );
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'Gagal memuat detail modul eviden.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [selectedModuleId, selectedScheduleId]);

  const periodOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const mod of catalog) {
      for (const sch of mod.schedules) {
        map.set(sch.id_periode, `${sch.nama_periode} - ${sch.siklus}`);
      }
    }
    return Array.from(map.entries());
  }, [catalog]);

  const catalogStats = useMemo(() => {
    let revisiCount = 0;
    let selesaiCount = 0;
    const statsMap = new Map<string, ReturnType<typeof getModuleStats>>();
    for (const mod of catalog) {
      const st = getModuleStats(mod);
      statsMap.set(mod.id_modul, st);
      if (st.statusKey === 'revisi') revisiCount++;
      if (st.statusKey === 'selesai') selesaiCount++;
    }
    return {
      totalCount: catalog.length,
      revisiCount,
      selesaiCount,
      belumSelesaiCount: catalog.length - selesaiCount,
      statsMap,
    };
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    return catalog.filter((mod) => {
      const st = catalogStats.statsMap.get(mod.id_modul);
      if (!st) return false;
      if (catTab === 'revisi' && st.statusKey !== 'revisi') return false;
      if (catTab === 'belum_selesai' && st.statusKey === 'selesai') return false;
      if (catTab === 'selesai' && st.statusKey !== 'selesai') return false;
      if (
        catPeriodId !== 'all' &&
        !mod.schedules.some((s) => s.id_periode === catPeriodId)
      ) {
        return false;
      }
      if (q) {
        const matchName = mod.nama_modul.toLowerCase().includes(q);
        const matchUnit = mod.nama_unit.toLowerCase().includes(q);
        const matchInd = mod.indikators.some((ind) =>
          ind.deskripsi_indikator.toLowerCase().includes(q),
        );
        if (!matchName && !matchUnit && !matchInd) return false;
      }
      return true;
    });
  }, [catPeriodId, catSearch, catTab, catalog, catalogStats.statsMap]);

  const handleDeleteEvidence = (ev: EvidenceItem) => {
    setConfirmDialog({
      title: 'Hapus Berkas Eviden',
      message: `Hapus berkas "${ev.nama_file}"?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmLoading(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
          await apiRequest(`/evidence/${ev.id_eviden}`, { method: 'DELETE' });
          setSuccessMessage('Berkas eviden berhasil dihapus.');
          setConfirmDialog(null);
          if (selectedModuleId) {
            await loadDetail(selectedModuleId);
          }
          await loadCatalog();
        } catch (error: unknown) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal menghapus berkas eviden.',
          );
          setConfirmDialog(null);
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const handleDownloadTemplate = async (idModul: string, tpl: TemplateItem) => {
    try {
      const token = localStorage.getItem('monev_token');
      const res = await fetch(
        `${API_BASE_URL}/evidence/modules/${idModul}/template/download?file=${encodeURIComponent(tpl.file)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (!res.ok) throw new Error('Gagal mengunduh template acuan.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = tpl.nama || tpl.file;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      if (detail) {
        void trackActivity(
          'Unduh Template Acuan',
          `${detail.modul.nama_modul} - Template: ${tpl.nama || tpl.file}`,
        );
      }
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengunduh template.',
      );
    }
  };

  if (loading) {
    return (
      <div className="card">
        <p style={{ margin: 0, color: '#64748b' }}>Memuat daftar tugas eviden...</p>
      </div>
    );
  }

  // =========================================================
  // VIEW 2: DETAIL WORKSPACE MODUL EVIDEN (PERSIS LEGACY-V3)
  // =========================================================
  if (selectedModuleId && detail) {
    const evMap = buildLatestEvidenceMap(detail.evidens);
    const totalInd = detail.indikators.length;
    const fulfilledInds = detail.indikators.filter((ind) => {
      const ev = evMap.get(ind.id_indikator);
      return (
        ev &&
        ev.status_eviden !== 'n' &&
        ev.status_eviden !== 'r' &&
        ev.status_eviden !== 't'
      );
    });
    const missingInds = detail.indikators.filter((ind) => {
      const ev = evMap.get(ind.id_indikator);
      return (
        !ev ||
        ev.status_eviden === 'n' ||
        ev.status_eviden === 'r' ||
        ev.status_eviden === 't'
      );
    });
    const pct = totalInd > 0 ? Math.round((fulfilledInds.length / totalInd) * 100) : 0;

    const q = detailSearch.trim().toLowerCase();
    const displayInds = detail.indikators.filter((ind) => {
      if (!q) return true;
      const ev = evMap.get(ind.id_indikator);
      return (
        ind.deskripsi_indikator.toLowerCase().includes(q) ||
        (ev?.nama_file ?? '').toLowerCase().includes(q)
      );
    });

    const isLocked = Boolean(detail.schedule.is_effective_locked);
    const hasAnggotaReview = detail.indikators.some(
      (ind) => evMap.get(ind.id_indikator)?.status_eviden === 'u',
    );
    const hasKetuaReview = detail.indikators.some(
      (ind) => evMap.get(ind.id_indikator)?.status_eviden === 'o',
    );
    const hasPimpinanReview = detail.indikators.some((ind) => {
      const st = evMap.get(ind.id_indikator)?.status_eviden;
      return st === 'a' || st === 'p';
    });
    const allApproved =
      totalInd > 0 &&
      fulfilledInds.length === totalInd &&
      detail.indikators.every((ind) => {
        const st = evMap.get(ind.id_indikator)?.status_eviden;
        return st === 'f' || st === 's';
      });

    const picDone = totalInd > 0 && fulfilledInds.length === totalInd;
    let angStatus: 'done' | 'active' | 'pending' = 'pending';
    let ketStatus: 'done' | 'active' | 'pending' = 'pending';
    let pimStatus: 'done' | 'active' | 'pending' = 'pending';

    if (
      allApproved ||
      (detail.rekomendasi?.keputusan_pimpinan === 'Disetujui' && picDone)
    ) {
      angStatus = 'done';
      ketStatus = 'done';
      pimStatus = 'done';
    } else if (hasPimpinanReview) {
      angStatus = 'done';
      ketStatus = 'done';
      pimStatus = 'active';
    } else if (hasKetuaReview) {
      angStatus = 'done';
      ketStatus = 'active';
    } else if (hasAnggotaReview) {
      angStatus = 'active';
    }

    const filteredLogs = detail.activity_logs.filter((log) => {
      const act = log.jenis_aksi.toLowerCase();
      const isUpload =
        act.includes('upload') ||
        act.includes('unggah') ||
        act.includes('hapus') ||
        act.includes('evidence') ||
        act.includes('eviden');
      if (activityTab === 'upload') return isUpload;
      if (activityTab === 'activity') return !isUpload;
      return true;
    });

    const handleSaveModuleName = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!editModName.trim()) return;
      setSavingMod(true);
      setErrorMessage('');
      setSuccessMessage('');
      try {
        await apiRequest(`/modules/${detail.modul.id_modul}`, {
          method: 'PATCH',
          body: JSON.stringify({ nama_modul: editModName.trim() }),
        });
        setEditModModalOpen(false);
        setSuccessMessage('Nama modul pengawasan berhasil diperbarui.');
        await loadDetail(detail.modul.id_modul);
        await loadCatalog();
      } catch (error: unknown) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Gagal memperbarui nama modul.',
        );
      } finally {
        setSavingMod(false);
      }
    };

    const handleUploadTemplate = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!templateFile) return;
      setUploadingTemplate(true);
      setErrorMessage('');
      setSuccessMessage('');
      try {
        const formData = new FormData();
        formData.append('template_file', templateFile);
        const token =
          typeof window !== 'undefined' ? localStorage.getItem('monev_token') : null;
        const res = await fetch(
          `${API_BASE_URL}/modules/${detail.modul.id_modul}/template`,
          {
            method: 'POST',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            body: formData,
          },
        );
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { message?: string } | null;
          throw new Error(body?.message || 'Gagal mengunggah berkas template.');
        }
        setTemplateModalOpen(false);
        setTemplateFile(null);
        setSuccessMessage('Berkas template acuan berhasil ditambahkan.');
        await loadDetail(detail.modul.id_modul);
      } catch (error: unknown) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Gagal mengunggah template.',
        );
      } finally {
        setUploadingTemplate(false);
      }
    };

    const handleDeleteTemplate = (tpl: TemplateItem) => {
      setConfirmDialog({
        title: 'Hapus Berkas Template',
        message: `Hapus berkas template "${tpl.nama}"?`,
        confirmLabel: 'Ya, Hapus',
        variant: 'danger',
        onConfirm: async () => {
          setConfirmLoading(true);
          setErrorMessage('');
          setSuccessMessage('');
          try {
            await apiRequest(
              `/modules/${detail.modul.id_modul}/template?file=${encodeURIComponent(tpl.file)}`,
              { method: 'DELETE' },
            );
            setSuccessMessage(`Template "${tpl.nama}" berhasil dihapus.`);
            setConfirmDialog(null);
            await loadDetail(detail.modul.id_modul);
          } catch (error: unknown) {
            setErrorMessage(
              error instanceof Error ? error.message : 'Gagal menghapus template.',
            );
            setConfirmDialog(null);
          } finally {
            setConfirmLoading(false);
          }
        },
      });
    };

    const handleSaveIndicator = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!editIndTarget || !editIndTarget.deskripsi_indikator.trim()) return;
      setSavingInd(true);
      setErrorMessage('');
      setSuccessMessage('');
      try {
        await apiRequest(`/indicators/${editIndTarget.id_indikator}`, {
          method: 'PATCH',
          body: JSON.stringify({
            deskripsi_indikator: editIndTarget.deskripsi_indikator.trim(),
          }),
        });
        setEditIndTarget(null);
        setSuccessMessage('Butir indikator berhasil diperbarui.');
        await loadDetail(detail.modul.id_modul);
      } catch (error: unknown) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Gagal memperbarui indikator.',
        );
      } finally {
        setSavingInd(false);
      }
    };

    return (
      <div className="upl-container">
        {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
        {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

        {/* Secondary Toolbar */}
        <div className="upl-sub-bar">
          <div className="upl-breadcrumb">
            <button
              type="button"
              className="btn o sm"
              onClick={() => {
                setSelectedModuleId(null);
                setDetail(null);
              }}
              style={{ borderRadius: 10, padding: '5px 12px', fontSize: 12.5, fontWeight: 700 }}
            >
              <ChevronLeft size={14} /> Daftar Modul
            </button>
            <span className="upl-crumb-sep">/</span>
            <span
              className="upl-crumb-root"
              onClick={() => {
                setSelectedModuleId(null);
                setSelectedScheduleId(null);
                setDetail(null);
              }}
            >
              {profile?.role === 'role-adm'
                ? tr('Admin Eviden', 'Evidence Admin')
                : tr('Eviden PIC', 'PIC Evidence')}
            </span>
            <span className="upl-crumb-sep">›</span>
            <select
              className="upl-modul-select"
              value={selectedModuleId}
              onChange={(e) => {
                setSelectedScheduleId(null);
                setSelectedModuleId(e.target.value);
              }}
            >
              {catalog.map((m) => (
                <option key={m.id_modul} value={m.id_modul}>
                  {m.nama_modul}
                  {profile?.role === 'role-adm' ? ` [${m.nama_unit}]` : ''}
                </option>
              ))}
            </select>
            {detail.schedules && detail.schedules.length > 1 && (
              <>
                <span className="upl-crumb-sep">›</span>
                <select
                  aria-label="Pilih periode jadwal"
                  className="upl-modul-select"
                  value={detail.schedule.id_jadwal}
                  onChange={(e) => setSelectedScheduleId(e.target.value)}
                >
                  {detail.schedules.map((schItem, idx) => (
                    <option key={schItem.id_jadwal} value={schItem.id_jadwal}>
                      {schItem.nama_periode} {schItem.tahun}
                      {idx === 0 ? ' (Terbaru)' : ''}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="upl-tools-right">
            <div className="upl-search-wrap">
              <Search size={15} className="upl-search-icon" />
              <input
                type="text"
                className="upl-search-input"
                placeholder={tr('Cari berkas atau indikator...', 'Search files or indicators...')}
                value={detailSearch}
                onChange={(e) => setDetailSearch(e.target.value)}
              />
            </div>
            <div className="upl-view-tabs">
              <button
                type="button"
                className={`upl-view-btn ${viewMode === 'folder' ? 'on' : ''}`}
                onClick={() => setViewMode('folder')}
              >
                <Folder size={14} /> Folder
              </button>
              <button
                type="button"
                className={`upl-view-btn ${viewMode === 'daftar' ? 'on' : ''}`}
                onClick={() => setViewMode('daftar')}
              >
                <List size={14} /> {tr('Daftar', 'List')}
              </button>
            </div>
          </div>
        </div>

        {/* Workspace 2-Column Layout */}
        <div className="upl-workspace-layout">
          <div className="upl-main-col">
            {/* Hero Progress Card */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 20,
                padding: 22,
                boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#0f172a' }}>
                    {detail.modul.nama_modul}
                  </h2>
                  {canEditModule && (
                    <button
                      type="button"
                      className="btn o sm"
                      style={{ padding: '4px 8px' }}
                      title="Ubah nama modul"
                      aria-label="Ubah nama modul"
                      onClick={() => {
                        setEditModName(detail.modul.nama_modul);
                        setEditModModalOpen(true);
                      }}
                    >
                      <Pencil size={13} />
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {(detail.schedule.target_tahap ?? 1) > 1 && (
                    <span
                      style={{
                        borderRadius: 9999,
                        padding: '4px 12px',
                        fontSize: 12,
                        fontWeight: 700,
                        background: '#eff6ff',
                        color: '#1d4ed8',
                        border: '1px solid #bfdbfe',
                      }}
                    >
                      Tahap {detail.schedule.tahap_aktif ?? 1} / {detail.schedule.target_tahap}
                    </span>
                  )}
                  <span
                    style={{
                      borderRadius: 9999,
                      padding: '4px 14px',
                      fontSize: 12,
                      fontWeight: 700,
                      background: isLocked ? '#f1f5f9' : '#dcfce7',
                      color: isLocked ? '#475569' : '#166534',
                    }}
                  >
                    {isLocked ? 'Terkunci' : 'Bebas diubah'}
                  </span>
                </div>
              </div>

              {detail.schedules && detail.schedules.length > 1 && (() => {
                const chronological = [...detail.schedules].reverse();
                const activeIdx = chronological.findIndex(
                  (s) => s.id_jadwal === detail.schedule.id_jadwal,
                );
                const activeNumber = activeIdx >= 0 ? activeIdx + 1 : chronological.length;
                return (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      padding: 12,
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: 14,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a' }}>
                        Progres Semua Periode Penilaian
                      </span>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 800,
                          padding: '3px 10px',
                          borderRadius: 99,
                          background: '#006a55',
                          color: '#ffffff',
                        }}
                      >
                        Sedang di Periode ke-{activeNumber} dari {chronological.length}
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
                        gap: 8,
                      }}
                    >
                      {chronological.map((schItem, idx) => {
                        const periodNum = idx + 1;
                        const isSelected = schItem.id_jadwal === detail.schedule.id_jadwal;
                        const isNewest = idx === chronological.length - 1;
                        const itemPct = schItem.pct ?? 0;
                        const itemDone = Boolean(schItem.is_completed);
                        const itemFilled = schItem.filled_count ?? 0;
                        const itemTotal = schItem.total_indikator ?? detail.indikators.length;
                        const tAktif = schItem.tahap_aktif ?? 1;
                        const tTarget = schItem.target_tahap ?? 1;
                        return (
                          <button
                            key={schItem.id_jadwal}
                            type="button"
                            onClick={() => setSelectedScheduleId(schItem.id_jadwal)}
                            style={{
                              textAlign: 'left',
                              padding: '10px 12px',
                              borderRadius: 12,
                              cursor: 'pointer',
                              border: isSelected
                                ? '2px solid #006a55'
                                : itemDone
                                  ? '1px solid #86efac'
                                  : '1px solid #cbd5e1',
                              background: isSelected
                                ? '#ecfdf5'
                                : itemDone
                                  ? '#f0fdf4'
                                  : '#ffffff',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 6,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 6,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 800,
                                  color: isSelected ? '#006a55' : '#475569',
                                  letterSpacing: '0.03em',
                                }}
                              >
                                PERIODE {periodNum}
                                {isNewest ? ' (AKTIF)' : ''}
                              </span>
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  padding: '1px 7px',
                                  borderRadius: 99,
                                  background: itemDone
                                    ? '#dcfce7'
                                    : itemPct > 0
                                      ? '#dbeafe'
                                      : '#fef3c7',
                                  color: itemDone
                                    ? '#166534'
                                    : itemPct > 0
                                      ? '#1e40af'
                                      : '#92400e',
                                }}
                              >
                                {itemDone
                                  ? 'Selesai Final'
                                  : `${itemFilled}/${itemTotal} (${itemPct}%)`}
                              </span>
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                              {schItem.nama_periode} {schItem.tahun}
                            </div>
                            <div
                              style={{
                                height: 5,
                                borderRadius: 99,
                                background: '#e2e8f0',
                                overflow: 'hidden',
                              }}
                            >
                              <div
                                style={{
                                  width: `${itemPct}%`,
                                  height: '100%',
                                  background: itemDone ? '#16a34a' : '#006a55',
                                }}
                              />
                            </div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>
                              {tTarget > 1 ? `Tahap ${tAktif}/${tTarget} · ` : ''}
                              Tenggat {formatDateIndo(schItem.tenggat_unggah)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {(detail.schedule.target_tahap ?? 1) > 1 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    padding: '10px 12px',
                  }}
                >
                  {Array.from(
                    { length: detail.schedule.target_tahap ?? 1 },
                    (_, i) => i + 1,
                  ).map((t) => {
                    const aktif = detail.schedule.tahap_aktif ?? 1;
                    const total = detail.schedule.target_tahap ?? 1;
                    const isDone = t < aktif;
                    const isCurrent = t === aktif;
                    const stageSchedule = detail.schedule.jadwal_tahapan?.find(
                      (s) => s.tahap === t,
                    );
                    return (
                      <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '4px 10px',
                            borderRadius: 9999,
                            fontSize: 11.5,
                            fontWeight: 700,
                            background: isDone
                              ? '#dcfce7'
                              : isCurrent
                                ? '#087066'
                                : '#ffffff',
                            color: isDone
                              ? '#166534'
                              : isCurrent
                                ? '#ffffff'
                                : '#64748b',
                            border: `1px solid ${isDone ? '#bbf7d0' : isCurrent ? '#087066' : '#cbd5e1'
                              }`,
                          }}
                        >
                          {isDone ? <Check size={12} /> : null}
                          Tahap {t}
                          {t === total ? ' (Final)' : ''}
                          {stageSchedule?.tenggat_unggah
                            ? ` · ${formatDateIndo(stageSchedule.tenggat_unggah)}`
                            : ''}
                        </span>
                        {t < total && (
                          <span style={{ color: '#94a3b8', fontSize: 12 }}>→</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div style={{ fontSize: 13, color: '#64748b' }}>
                <strong style={{ color: '#0f172a' }}>
                  {fulfilledInds.length} Indikator Terpenuhi
                </strong>{' '}
                • Batas Waktu: {formatDateIndo(detail.schedule.tenggat_unggah)} (WIB)
              </div>

              <div style={{ height: 10, borderRadius: 9999, background: '#e2e8f0', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    borderRadius: 9999,
                    background: '#059669',
                    width: `${pct}%`,
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12.5 }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Yang masih kurang:</span>
                {missingInds.length > 0 ? (
                  missingInds.map((mi) => (
                    <span
                      key={mi.id_indikator}
                      style={{
                        background: '#fee2e2',
                        color: '#991b1b',
                        padding: '3px 10px',
                        borderRadius: 9999,
                        fontSize: 11.5,
                        fontWeight: 600,
                      }}
                    >
                      {mi.deskripsi_indikator}
                    </span>
                  ))
                ) : (
                  <span
                    style={{
                      background: '#dcfce7',
                      color: '#166534',
                      border: '1px solid #bbf7d0',
                      padding: '4px 14px',
                      borderRadius: 9999,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    Semua butir tagihan indikator telah terpenuhi
                  </span>
                )}
              </div>

              {/* 4-Step Pipeline Stepper */}
              <div className="upl-pipeline-row">
                <div className={`upl-pipeline-step ${picDone ? 'done' : 'active'}`}>
                  {picDone && <Check size={13} />} PIC
                </div>
                <span className="upl-pipeline-arrow">→</span>
                <div className={`upl-pipeline-step ${angStatus}`}>
                  {angStatus === 'done' && <Check size={13} />} Anggota SKI
                </div>
                <span className="upl-pipeline-arrow">→</span>
                <div className={`upl-pipeline-step ${ketStatus}`}>
                  {ketStatus === 'done' && <Check size={13} />} Ketua SKI
                </div>
                <span className="upl-pipeline-arrow">→</span>
                <div className={`upl-pipeline-step ${pimStatus}`}>
                  {pimStatus === 'done' && <Check size={13} />} Pimpinan
                </div>
              </div>

              {/* Template Acuan Row (Multi-Template Support) */}
              {(() => {
                const tplList: TemplateItem[] =
                  detail.modul.templates && detail.modul.templates.length > 0
                    ? detail.modul.templates
                    : detail.modul.file_referensi
                      ? [{ id: 'tpl-1', nama: detail.modul.file_referensi, file: detail.modul.file_referensi }]
                      : [];
                return (
                  <div
                    style={{
                      background: '#f8fafc',
                      padding: '14px 16px',
                      borderRadius: 14,
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Paperclip size={18} color="#006a55" />
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span
                              style={{
                                background: tplList.length > 0 ? '#dcfce7' : '#f1f5f9',
                                color: tplList.length > 0 ? '#166534' : '#475569',
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 6,
                                border: `1px solid ${tplList.length > 0 ? '#bbf7d0' : '#cbd5e1'}`,
                              }}
                            >
                              {tplList.length > 0
                                ? `Template Tersedia (${tplList.length} Berkas)`
                                : 'Belum Ada Template Acuan'}
                            </span>
                            <span style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                              {tplList.length > 0
                                ? 'Template Format Acuan dari SKI'
                                : 'Format Bebas'}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                            {tplList.length > 0
                              ? 'Pratinjau atau unduh seluruh dokumen format acuan resmi dari Tim SKI:'
                              : 'Tim SKI belum melampirkan berkas format acuan resmi.'}
                          </div>
                        </div>
                      </div>
                      {canEditModule && (
                        <button
                          type="button"
                          className="btn o sm"
                          onClick={() => {
                            setTemplateFile(null);
                            setTemplateModalOpen(true);
                          }}
                        >
                          <Plus size={13} /> Tambah / Ganti Template
                        </button>
                      )}
                    </div>

                    {tplList.length > 0 && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 270px), 1fr))', gap: 10 }}>
                        {tplList.map((tpl) => (
                          <div
                            key={tpl.id}
                            style={{
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              borderRadius: 10,
                              padding: '10px 12px',
                              display: 'flex',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              justifyContent: 'space-between',
                              gap: 8,
                            }}
                          >
                            <div style={{ minWidth: 0, flex: '1 1 12rem' }}>
                              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', wordBreak: 'break-word' }} title={tpl.nama}>
                                {tpl.nama}
                              </div>
                              <div style={{ fontSize: 11, color: '#64748b', wordBreak: 'break-all' }}>
                                {tpl.file}
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="btn o sm"
                                style={{ padding: '4px 8px', fontSize: 11.5 }}
                                onClick={() => setTemplatePreviewTarget(tpl)}
                              >
                                <Eye size={13} /> Pratinjau
                              </button>
                              <button
                                type="button"
                                className="upl-btn-unduh"
                                style={{ padding: '5px 10px', fontSize: 11.5, borderRadius: 8 }}
                                onClick={() => handleDownloadTemplate(detail.modul.id_modul, tpl)}
                              >
                                <Download size={13} /> Unduh
                              </button>
                              {canEditModule && (
                                <button
                                  type="button"
                                  className="btn d-o sm"
                                  style={{ padding: '4px 8px' }}
                                  title="Hapus template"
                                  aria-label={`Hapus template ${tpl.nama}`}
                                  onClick={() => void handleDeleteTemplate(tpl)}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Tab Pemisah: Berkas vs Catatan SKI vs Catatan Pimpinan */}
            {(() => {
              const skiNotes = detail.indikators
                .map((ind) => {
                  const ev = evMap.get(ind.id_indikator);
                  const note = classifyReviewNote(ev?.catatan_temuan);
                  return ev && note?.source === 'ski'
                    ? { ind, ev, text: note.text }
                    : null;
                })
                .filter((x): x is NonNullable<typeof x> => x !== null);

              const pimNotes = detail.indikators
                .map((ind) => {
                  const ev = evMap.get(ind.id_indikator);
                  const note = classifyReviewNote(ev?.catatan_temuan);
                  return ev && note?.source === 'pimpinan'
                    ? { ind, ev, text: note.text }
                    : null;
                })
                .filter((x): x is NonNullable<typeof x> => x !== null);

              const skiCount =
                skiNotes.length + (detail.rekomendasi?.poin_rekomendasi ? 1 : 0);
              const pimCount =
                pimNotes.length + (detail.rekomendasi?.catatan_disposisi ? 1 : 0);

              return (
                <>
                  <div className="upl-view-tabs" style={{ alignSelf: 'flex-start' }}>
                    <button
                      type="button"
                      className={`upl-view-btn ${workspaceSection === 'files' ? 'on' : ''}`}
                      onClick={() => setWorkspaceSection('files')}
                    >
                      Berkas &amp; Indikator
                    </button>
                    <button
                      type="button"
                      className={`upl-view-btn ${workspaceSection === 'notes_ski' ? 'on' : ''}`}
                      onClick={() => setWorkspaceSection('notes_ski')}
                    >
                      Catatan SKI ({skiCount})
                    </button>
                    <button
                      type="button"
                      className={`upl-view-btn ${workspaceSection === 'notes_pimpinan' ? 'on' : ''}`}
                      onClick={() => setWorkspaceSection('notes_pimpinan')}
                    >
                      Catatan Pimpinan ({pimCount})
                    </button>
                  </div>

                  {workspaceSection === 'notes_ski' && (
                    <div className="page-stack" style={{ gap: 12 }}>
                      {detail.rekomendasi?.poin_rekomendasi && (
                        <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 14, padding: 16 }}>
                          <div style={{ fontSize: 12, fontWeight: 800, color: '#0f766e', marginBottom: 4 }}>
                            Rekomendasi Ketua SKI
                          </div>
                          <div style={{ fontSize: 13, color: '#0f172a', whiteSpace: 'pre-wrap' }}>
                            {detail.rekomendasi.poin_rekomendasi}
                          </div>
                        </div>
                      )}
                      {skiNotes.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: 32, color: '#64748b', background: '#fff', borderRadius: 16, border: '1px dashed #cbd5e1' }}>
                          Belum ada catatan temuan dari Tim SKI pada modul ini.
                        </div>
                      ) : (
                        skiNotes.map(({ ind, ev, text }) => (
                          <div
                            key={ind.id_indikator}
                            style={{
                              background: '#fff',
                              border: '1px solid #fecdd3',
                              borderLeft: '4px solid #f43f5e',
                              borderRadius: 14,
                              padding: 16,
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'flex-start',
                              gap: 12,
                              flexWrap: 'wrap',
                            }}
                          >
                            <div style={{ flex: 1, minWidth: 220 }}>
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                                {ind.deskripsi_indikator}
                              </div>
                              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                Berkas: {ev.nama_file} (v{ev.versi})
                                {ev.nama_reviewer ? ` • Reviewer SKI: ${ev.nama_reviewer}` : ''}
                              </div>
                              <div style={{ fontSize: 12.5, color: '#9f1239', marginTop: 8 }}>
                                <strong>Catatan SKI:</strong> {text}
                              </div>
                            </div>
                            {ev.status_eviden === 'r' && perms?.can_create && (
                              <button
                                type="button"
                                className="btn d sm"
                                onClick={() =>
                                  setUploadTarget({
                                    idJadwal: detail.schedule.id_jadwal,
                                    idIndikator: ind.id_indikator,
                                    namaModul: detail.modul.nama_modul,
                                    deskripsiIndikator: ind.deskripsi_indikator,
                                    inputType: ind.input_type || 'file',
                                    catatanTemuan: ev.catatan_temuan,
                                    existingEvidence: ev,
                                    isChangeMode: false,
                                  })
                                }
                              >
                                Tindak Lanjut
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {workspaceSection === 'notes_pimpinan' && (
                    <div className="page-stack" style={{ gap: 12 }}>
                      {(detail.rekomendasi?.keputusan_pimpinan || detail.rekomendasi?.catatan_disposisi) && (
                        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 14, padding: 16 }}>
                          <div style={{ fontSize: 12, fontWeight: 800, color: '#b45309', marginBottom: 4 }}>
                            Keputusan &amp; Disposisi Pimpinan
                            {detail.rekomendasi?.keputusan_pimpinan
                              ? ` (${detail.rekomendasi.keputusan_pimpinan})`
                              : ''}
                          </div>
                          <div style={{ fontSize: 13, color: '#0f172a', whiteSpace: 'pre-wrap' }}>
                            {detail.rekomendasi?.catatan_disposisi || 'Tidak ada catatan disposisi tambahan.'}
                          </div>
                        </div>
                      )}
                      {pimNotes.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: 32, color: '#64748b', background: '#fff', borderRadius: 16, border: '1px dashed #cbd5e1' }}>
                          Belum ada catatan atau instruksi disposisi dari Pimpinan pada modul ini.
                        </div>
                      ) : (
                        pimNotes.map(({ ind, ev, text }) => (
                          <div
                            key={ind.id_indikator}
                            style={{
                              background: '#fff',
                              border: '1px solid #fde68a',
                              borderLeft: '4px solid #f59e0b',
                              borderRadius: 14,
                              padding: 16,
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'flex-start',
                              gap: 12,
                              flexWrap: 'wrap',
                            }}
                          >
                            <div style={{ flex: 1, minWidth: 220 }}>
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                                {ind.deskripsi_indikator}
                              </div>
                              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                Berkas: {ev.nama_file} (v{ev.versi})
                              </div>
                              <div style={{ fontSize: 12.5, color: '#92400e', marginTop: 8 }}>
                                <strong>Catatan Pimpinan:</strong> {text}
                              </div>
                            </div>
                            {ev.status_eviden === 'r' && perms?.can_create && (
                              <button
                                type="button"
                                className="btn d sm"
                                onClick={() =>
                                  setUploadTarget({
                                    idJadwal: detail.schedule.id_jadwal,
                                    idIndikator: ind.id_indikator,
                                    namaModul: detail.modul.nama_modul,
                                    deskripsiIndikator: ind.deskripsi_indikator,
                                    inputType: ind.input_type || 'file',
                                    catatanTemuan: ev.catatan_temuan,
                                    existingEvidence: ev,
                                    isChangeMode: false,
                                  })
                                }
                              >
                                Tindak Lanjut
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </>
              );
            })()}

            {/* Folder vs Daftar View */}
            {workspaceSection === 'files' && (viewMode === 'folder' ? (
              <div className="upl-grid">
                {displayInds.length === 0 ? (
                  <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: 36, color: '#64748b', background: '#fff', borderRadius: 16, border: '1px dashed #cbd5e1' }}>
                    Tidak ada indikator yang sesuai dengan pencarian.
                  </div>
                ) : (
                  displayInds.map((ind, idx) => {
                    const ev = evMap.get(ind.id_indikator);
                    const badge = getStatusBadge(ev, detail.schedule);
                    const canReviseOnLock = ev?.status_eviden === 'r' && !detail.schedule.is_locked;
                    const lockAction = isLocked && !canReviseOnLock;

                    return (
                      <div
                        key={ind.id_indikator}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: 18,
                          padding: 18,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 12,
                          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <div>
                            <div style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                              1.{idx + 1}
                            </div>
                            <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                              File {idx + 1}
                              {ind.is_mandatory && (
                                <span style={{ color: '#ef4444', fontWeight: 700 }}> • Wajib</span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn o sm"
                            style={{ padding: '4px 6px', borderRadius: 8 }}
                            title="Lihat detail lengkap indikator, deskripsi & komentar"
                            aria-label={`Detail indikator 1.${idx + 1}`}
                            onClick={() =>
                              setIndDetailTarget({
                                nomor: `1.${idx + 1}`,
                                fileLabel: `File ${idx + 1}`,
                                ind,
                                ev,
                              })
                            }
                          >
                            <MoreVertical size={15} />
                          </button>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: '#334155', lineHeight: 1.4, flex: 1 }}>
                            {ind.deskripsi_indikator}
                          </div>
                          {canEditModule && (
                            <button
                              type="button"
                              className="btn o sm"
                              style={{ padding: '3px 7px', flexShrink: 0 }}
                              title="Ubah indikator"
                              aria-label="Ubah indikator"
                              onClick={() =>
                                setEditIndTarget({
                                  id_indikator: ind.id_indikator,
                                  deskripsi_indikator: ind.deskripsi_indikator,
                                })
                              }
                            >
                              <Pencil size={12} />
                            </button>
                          )}
                        </div>

                        {!ev ? (
                          <div style={{ minHeight: 64, border: '1.5px dashed #cbd5e1', background: '#f8fafc', borderRadius: 14, display: 'grid', placeItems: 'center', color: '#94a3b8', fontSize: 12.5 }}>
                            Belum diisi / diunggah
                          </div>
                        ) : (
                          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 14, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
                            <FileText size={24} color="#006a55" style={{ flexShrink: 0 }} />
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <button
                                type="button"
                                onClick={() => setPreviewTarget(ev)}
                                style={{
                                  border: 0,
                                  background: 'none',
                                  padding: 0,
                                  font: 'inherit',
                                  fontSize: 12.5,
                                  fontWeight: 700,
                                  color: '#0f172a',
                                  cursor: 'pointer',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  display: 'block',
                                  maxWidth: '100%',
                                }}
                                title={ev.nama_file}
                              >
                                {ev.nama_file}
                              </button>
                              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                                v{ev.versi} • {formatDateIndo(ev.waktu_unggah)}
                              </div>
                            </div>
                            {!lockAction &&
                              perms?.can_create &&
                              !['a', 'p', 'f', 's'].includes(ev.status_eviden) && (
                                <button
                                  type="button"
                                  className={ev.status_eviden === 't' ? 'btn sm' : 'btn warn-o sm'}
                                  style={{ flexShrink: 0, fontSize: 11.5, padding: '4px 10px' }}
                                  onClick={() =>
                                    setUploadTarget({
                                      idJadwal: detail.schedule.id_jadwal,
                                      idIndikator: ind.id_indikator,
                                      namaModul: detail.modul.nama_modul,
                                      deskripsiIndikator: ind.deskripsi_indikator,
                                      inputType: ind.input_type || 'file',
                                      catatanTemuan: ev.catatan_temuan,
                                      existingEvidence: ev,
                                      isChangeMode: ev.status_eviden !== 't' && ev.status_eviden !== 'r',
                                    })
                                  }
                                >
                                  {ev.status_eviden === 't'
                                    ? `Kirim Tahap ${detail.schedule.tahap_aktif ?? 2}`
                                    : 'Ubah File'}
                                </button>
                              )}
                          </div>
                        )}

                        {(() => {
                          const note = classifyReviewNote(ev?.catatan_temuan);
                          if (!note) return null;
                          const isPim = note.source === 'pimpinan';
                          return (
                            <div
                              style={{
                                background: isPim ? '#fffbeb' : '#fff1f2',
                                color: isPim ? '#92400e' : '#9f1239',
                                borderLeft: `3px solid ${isPim ? '#f59e0b' : '#f43f5e'}`,
                                borderRadius: 8,
                                padding: '6px 10px',
                                fontSize: 11.5,
                              }}
                            >
                              <strong>{isPim ? 'Catatan Pimpinan:' : 'Catatan SKI:'}</strong>{' '}
                              {note.text}
                            </div>
                          );
                        })()}

                        <div>
                          <span
                            style={{
                              background: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                              borderRadius: 8,
                              padding: '3.5px 10px',
                              fontSize: 11.5,
                              fontWeight: 700,
                              display: 'inline-block',
                            }}
                          >
                            {badge.label}
                          </span>
                        </div>

                        <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          {lockAction ? (
                            <span className="tag">Terkunci (Jatuh Tempo)</span>
                          ) : !ev && perms?.can_create ? (
                            <button
                              type="button"
                              className="btn sm"
                              onClick={() =>
                                setUploadTarget({
                                  idJadwal: detail.schedule.id_jadwal,
                                  idIndikator: ind.id_indikator,
                                  namaModul: detail.modul.nama_modul,
                                  deskripsiIndikator: ind.deskripsi_indikator,
                                  inputType: ind.input_type || 'file',
                                  isChangeMode: false,
                                })
                              }
                            >
                              Isi / Unggah
                            </button>
                          ) : ev?.status_eviden === 'r' && perms?.can_create ? (
                            <button
                              type="button"
                              className="btn warn sm"
                              onClick={() =>
                                setUploadTarget({
                                  idJadwal: detail.schedule.id_jadwal,
                                  idIndikator: ind.id_indikator,
                                  namaModul: detail.modul.nama_modul,
                                  deskripsiIndikator: ind.deskripsi_indikator,
                                  inputType: ind.input_type || 'file',
                                  catatanTemuan: ev.catatan_temuan,
                                  existingEvidence: ev,
                                  isChangeMode: false,
                                })
                              }
                            >
                              Tindak Lanjut
                            </button>
                          ) : ev && !['a', 'p', 'f', 's'].includes(ev.status_eviden) ? (
                            <>
                              {perms?.can_create && (
                                <button
                                  type="button"
                                  className={ev.status_eviden === 't' ? 'btn sm' : 'btn warn-o sm'}
                                  onClick={() =>
                                    setUploadTarget({
                                      idJadwal: detail.schedule.id_jadwal,
                                      idIndikator: ind.id_indikator,
                                      namaModul: detail.modul.nama_modul,
                                      deskripsiIndikator: ind.deskripsi_indikator,
                                      inputType: ind.input_type || 'file',
                                      existingEvidence: ev,
                                      isChangeMode: ev.status_eviden !== 't' && ev.status_eviden !== 'r',
                                    })
                                  }
                                >
                                  {ev.status_eviden === 't'
                                    ? `Kirim Tahap ${detail.schedule.tahap_aktif ?? 2}`
                                    : 'Ubah File'}
                                </button>
                              )}
                              {perms?.can_delete && (
                                <button
                                  type="button"
                                  className="btn d-o sm"
                                  onClick={() => handleDeleteEvidence(ev)}
                                >
                                  <Trash2 size={13} /> Hapus
                                </button>
                              )}
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="card">
                {/* Mobile Compact Cards (when list mode is active on < 768px) */}
                <div className="flex flex-col gap-3 md:hidden">
                  {displayInds.map((ind, idx) => {
                    const ev = evMap.get(ind.id_indikator);
                    const badge = getStatusBadge(ev, detail.schedule);
                    const canReviseOnLock =
                      ev?.status_eviden === 'r' && !detail.schedule.is_locked;
                    const lockAction = isLocked && !canReviseOnLock;
                    const note = classifyReviewNote(ev?.catatan_temuan);

                    return (
                      <div
                        key={ind.id_indikator}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 text-sm font-bold text-slate-900">
                            <span className="mr-1.5 text-teal-700">{idx + 1}.</span>
                            {ind.deskripsi_indikator}
                          </div>
                          <span
                            className="shrink-0"
                            style={{
                              background: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                              borderRadius: 8,
                              padding: '3px 8px',
                              fontSize: 11,
                              fontWeight: 700,
                            }}
                          >
                            {badge.label}
                          </span>
                        </div>

                        {note && (
                          <div
                            className="mt-2 rounded-lg p-2 text-xs"
                            style={{
                              background: note.source === 'pimpinan' ? '#fffbeb' : '#fff1f2',
                              color: note.source === 'pimpinan' ? '#b45309' : '#e11d48',
                            }}
                          >
                            <strong>
                              {note.source === 'pimpinan' ? 'Catatan Pimpinan:' : 'Catatan SKI:'}
                            </strong>{' '}
                            {note.text}
                          </div>
                        )}

                        <div className="mt-2.5 flex flex-col gap-1 text-xs text-slate-600">
                          <div>
                            <span className="text-slate-400">Eviden: </span>
                            {ev ? (
                              <button
                                type="button"
                                onClick={() => setPreviewTarget(ev)}
                                className="break-all text-left font-semibold text-[#006a55] hover:underline"
                              >
                                {ev.nama_file}
                              </button>
                            ) : (
                              <span className="text-slate-400">Belum ada</span>
                            )}
                          </div>
                          {ev && (
                            <div className="flex items-center justify-between text-[11px] text-slate-500">
                              <span>Versi v{ev.versi}</span>
                              <span>{formatDateIndo(ev.waktu_unggah)}</span>
                            </div>
                          )}
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                          {lockAction ? (
                            <span className="tag">Terkunci</span>
                          ) : !ev && perms?.can_create ? (
                            <button
                              type="button"
                              className="btn sm w-full justify-center"
                              onClick={() =>
                                setUploadTarget({
                                  idJadwal: detail.schedule.id_jadwal,
                                  idIndikator: ind.id_indikator,
                                  namaModul: detail.modul.nama_modul,
                                  deskripsiIndikator: ind.deskripsi_indikator,
                                  inputType: ind.input_type || 'file',
                                  isChangeMode: false,
                                })
                              }
                            >
                              Isi
                            </button>
                          ) : ev?.status_eviden === 'r' && perms?.can_create ? (
                            <button
                              type="button"
                              className="btn warn sm w-full justify-center"
                              onClick={() =>
                                setUploadTarget({
                                  idJadwal: detail.schedule.id_jadwal,
                                  idIndikator: ind.id_indikator,
                                  namaModul: detail.modul.nama_modul,
                                  deskripsiIndikator: ind.deskripsi_indikator,
                                  inputType: ind.input_type || 'file',
                                  catatanTemuan: ev.catatan_temuan,
                                  existingEvidence: ev,
                                  isChangeMode: false,
                                })
                              }
                            >
                              Tindak lanjut
                            </button>
                          ) : ev && !['a', 'p', 'f', 's'].includes(ev.status_eviden) ? (
                            <>
                              {perms?.can_create && (
                                <button
                                  type="button"
                                  className="btn warn-o sm flex-1 justify-center"
                                  onClick={() =>
                                    setUploadTarget({
                                      idJadwal: detail.schedule.id_jadwal,
                                      idIndikator: ind.id_indikator,
                                      namaModul: detail.modul.nama_modul,
                                      deskripsiIndikator: ind.deskripsi_indikator,
                                      inputType: ind.input_type || 'file',
                                      existingEvidence: ev,
                                      isChangeMode: true,
                                    })
                                  }
                                >
                                  Ubah
                                </button>
                              )}
                              {perms?.can_delete && (
                                <button
                                  type="button"
                                  className="btn d sm flex-1 justify-center"
                                  onClick={() => handleDeleteEvidence(ev)}
                                >
                                  Hapus
                                </button>
                              )}
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="table-wrap hidden md:block">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>No</th>
                        <th>Indikator Tagihan</th>
                        <th>Eviden Terunggah</th>
                        <th>Versi</th>
                        <th>Waktu Unggah</th>
                        <th>Status</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayInds.map((ind, idx) => {
                        const ev = evMap.get(ind.id_indikator);
                        const badge = getStatusBadge(ev, detail.schedule);
                        const canReviseOnLock =
                          ev?.status_eviden === 'r' && !detail.schedule.is_locked;
                        const lockAction = isLocked && !canReviseOnLock;

                        return (
                          <tr key={ind.id_indikator}>
                            <td><strong>{idx + 1}</strong></td>
                            <td>
                              <strong>{ind.deskripsi_indikator}</strong>
                              {(() => {
                                const note = classifyReviewNote(ev?.catatan_temuan);
                                if (!note) return null;
                                const isPim = note.source === 'pimpinan';
                                return (
                                  <div
                                    style={{
                                      color: isPim ? '#b45309' : '#e11d48',
                                      fontSize: 11.5,
                                      marginTop: 3,
                                    }}
                                  >
                                    <strong>{isPim ? 'Catatan Pimpinan:' : 'Catatan SKI:'}</strong>{' '}
                                    {note.text}
                                  </div>
                                );
                              })()}
                            </td>
                            <td>
                              {ev ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewTarget(ev)}
                                  style={{ border: 0, background: 'none', padding: 0, color: '#006a55', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
                                >
                                  {ev.nama_file}
                                </button>
                              ) : (
                                <span style={{ color: '#94a3b8' }}>Belum ada</span>
                              )}
                            </td>
                            <td>{ev ? `v${ev.versi}` : '-'}</td>
                            <td>{ev ? formatDateIndo(ev.waktu_unggah) : '-'}</td>
                            <td>
                              <span
                                style={{
                                  background: badge.bg,
                                  color: badge.color,
                                  border: `1px solid ${badge.border}`,
                                  borderRadius: 8,
                                  padding: '3px 8px',
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                }}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td>
                              {lockAction ? (
                                <span className="tag">Terkunci</span>
                              ) : !ev && perms?.can_create ? (
                                <button
                                  type="button"
                                  className="btn sm"
                                  onClick={() =>
                                    setUploadTarget({
                                      idJadwal: detail.schedule.id_jadwal,
                                      idIndikator: ind.id_indikator,
                                      namaModul: detail.modul.nama_modul,
                                      deskripsiIndikator: ind.deskripsi_indikator,
                                      inputType: ind.input_type || 'file',
                                      isChangeMode: false,
                                    })
                                  }
                                >
                                  Isi
                                </button>
                              ) : ev?.status_eviden === 'r' && perms?.can_create ? (
                                <button
                                  type="button"
                                  className="btn warn sm"
                                  onClick={() =>
                                    setUploadTarget({
                                      idJadwal: detail.schedule.id_jadwal,
                                      idIndikator: ind.id_indikator,
                                      namaModul: detail.modul.nama_modul,
                                      deskripsiIndikator: ind.deskripsi_indikator,
                                      inputType: ind.input_type || 'file',
                                      catatanTemuan: ev.catatan_temuan,
                                      existingEvidence: ev,
                                      isChangeMode: false,
                                    })
                                  }
                                >
                                  Tindak lanjut
                                </button>
                              ) : ev && !['a', 'p', 'f', 's'].includes(ev.status_eviden) ? (
                                <div style={{ display: 'flex', gap: 6 }}>
                                  {perms?.can_create && (
                                    <button
                                      type="button"
                                      className="btn warn-o sm"
                                      onClick={() =>
                                        setUploadTarget({
                                          idJadwal: detail.schedule.id_jadwal,
                                          idIndikator: ind.id_indikator,
                                          namaModul: detail.modul.nama_modul,
                                          deskripsiIndikator: ind.deskripsi_indikator,
                                          inputType: ind.input_type || 'file',
                                          existingEvidence: ev,
                                          isChangeMode: true,
                                        })
                                      }
                                    >
                                      Ubah
                                    </button>
                                  )}
                                  {perms?.can_delete && (
                                    <button
                                      type="button"
                                      className="btn d sm"
                                      onClick={() => handleDeleteEvidence(ev)}
                                    >
                                      Hapus
                                    </button>
                                  )}
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>

          {/* Right Side Panel: Aktivitas Modul */}
          <aside className="upl-side-panel">
            <div className="upl-side-tabs">
              {(
                [
                  ['all', 'Semua'],
                  ['upload', 'Upload'],
                  ['activity', 'Aktivitas'],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  className={`upl-side-tab-btn ${activityTab === tabKey ? 'active' : ''}`}
                  onClick={() => setActivityTab(tabKey)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div>
              <div className="upl-sec-subtitle">PENGGUNA AKTIF</div>
              <div className="upl-sec-title">Siapa saja yang terlibat?</div>
              <div className="upl-avatar-stack">
                {(() => {
                  const uniqueUsers = Array.from(
                    new Map(
                      detail.activity_logs.map((l) => [l.nama_lengkap, l]),
                    ).values(),
                  );
                  const shown = uniqueUsers.slice(0, 5);
                  if (shown.length === 0 && profile) {
                    return (
                      <div
                        className="upl-avatar-circle"
                        style={{ background: '#006a55' }}
                        title={profile.nama_lengkap}
                      >
                        {profile.nama_lengkap.slice(0, 2).toUpperCase()}
                      </div>
                    );
                  }
                  return shown.map((u, idx) => (
                    <div
                      key={u.nama_lengkap}
                      className="upl-avatar-circle"
                      style={{
                        background:
                          idx % 3 === 0
                            ? '#006a55'
                            : idx % 3 === 1
                              ? '#0284c7'
                              : '#d97706',
                      }}
                      title={`${u.nama_lengkap} (${u.role_saat_aksi})`}
                    >
                      {u.nama_lengkap.slice(0, 2).toUpperCase()}
                    </div>
                  ));
                })()}
              </div>
              <div className="upl-avatar-more-text">
                Unit: {detail.modul.nama_unit}
              </div>
            </div>

            <div>
              <div className="upl-sec-subtitle">{tr('RIWAYAT AKTIVITAS', 'ACTIVITY LOG')}</div>
              <div className="upl-timeline-wrap" style={{ gap: 8 }}>
                {filteredLogs.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic' }}>
                    {tr('Belum ada riwayat aktivitas pada modul ini.', 'No activity recorded for this module.')}
                  </div>
                ) : (
                  filteredLogs.slice(0, 12).map((log) => {
                    const { date, time } = splitAuditDateTimeWib(log.timestamp_aktivitas, dateLocale, false);
                    return (
                      <div
                        key={log.id_log}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 transition hover:border-teal-600/30 hover:bg-white"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-bold leading-snug text-slate-900">
                            {formatAuditAction(log.jenis_aksi, tr)}
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-teal-200/80 bg-teal-50 px-1.5 py-0.5 text-[10.5px] font-bold text-[#075e57]">
                            <Clock size={10} />
                            {time}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-700">{log.nama_lengkap}</span>
                          <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {formatAuditRole(log.role_saat_aksi, tr)}
                          </span>
                          <span>· {date}</span>
                        </div>
                        {log.objek_target && (
                          <div
                            className="mt-1.5 line-clamp-2 rounded-md border border-slate-200/80 bg-white px-2 py-1 text-[11px] text-slate-600"
                            title={formatAuditTarget(log.objek_target, tr)}
                          >
                            {formatAuditTarget(log.objek_target, tr)}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </aside>
        </div>

        {uploadTarget && (
          <EvidenceUploadModal
            {...uploadTarget}
            onClose={() => setUploadTarget(null)}
            onSuccess={async (msg) => {
              setUploadTarget(null);
              setSuccessMessage(msg);
              await loadDetail(selectedModuleId);
              await loadCatalog();
            }}
          />
        )}

        {previewTarget && (
          <EvidencePreviewModal
            evidence={previewTarget}
            canDownload={Boolean(perms?.can_download)}
            onClose={() => setPreviewTarget(null)}
          />
        )}

        {templatePreviewTarget && (
          <TemplatePreviewModal
            nama={templatePreviewTarget.nama}
            previewEndpoint={`/evidence/modules/${detail.modul.id_modul}/template/preview?file=${encodeURIComponent(templatePreviewTarget.file)}`}
            downloadEndpoint={`/evidence/modules/${detail.modul.id_modul}/template/download?file=${encodeURIComponent(templatePreviewTarget.file)}`}
            onClose={() => setTemplatePreviewTarget(null)}
          />
        )}

        {editModModalOpen && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="modal-card" style={{ maxWidth: 480 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                  Ubah Nama Modul Pengawasan
                </h3>
                <button
                  type="button"
                  onClick={() => setEditModModalOpen(false)}
                  style={{ border: 0, background: 'none', cursor: 'pointer', color: '#64748b' }}
                >
                  <X size={18} />
                </button>
              </div>
              <form className="page-stack" style={{ gap: 12 }} onSubmit={handleSaveModuleName}>
                <div className="field">
                  <label htmlFor="inline-mod-name">Nama Modul</label>
                  <input
                    id="inline-mod-name"
                    required
                    maxLength={150}
                    value={editModName}
                    onChange={(e) => setEditModName(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn o" onClick={() => setEditModModalOpen(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn" disabled={savingMod}>
                    {savingMod ? 'Menyimpan...' : 'Simpan Nama'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {templateModalOpen && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="modal-card" style={{ maxWidth: 480 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                  Tambah / Ganti Template Acuan
                </h3>
                <button
                  type="button"
                  onClick={() => setTemplateModalOpen(false)}
                  style={{ border: 0, background: 'none', cursor: 'pointer', color: '#64748b' }}
                >
                  <X size={18} />
                </button>
              </div>
              <form className="page-stack" style={{ gap: 12 }} onSubmit={handleUploadTemplate}>
                <div className="field">
                  <label htmlFor="inline-tpl-file">Pilih Berkas Template (PDF / Excel / Word)</label>
                  <input
                    id="inline-tpl-file"
                    type="file"
                    required
                    accept=".pdf,.xls,.xlsx,.doc,.docx"
                    onChange={(e) => setTemplateFile(e.target.files?.[0] ?? null)}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn o" onClick={() => setTemplateModalOpen(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn" disabled={uploadingTemplate || !templateFile}>
                    {uploadingTemplate ? 'Mengunggah...' : 'Unggah Template'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {editIndTarget && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="modal-card" style={{ maxWidth: 520 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                  Ubah Butir Indikator
                </h3>
                <button
                  type="button"
                  onClick={() => setEditIndTarget(null)}
                  style={{ border: 0, background: 'none', cursor: 'pointer', color: '#64748b' }}
                >
                  <X size={18} />
                </button>
              </div>
              <form className="page-stack" style={{ gap: 12 }} onSubmit={handleSaveIndicator}>
                <div className="field">
                  <label htmlFor="inline-ind-desc">Deskripsi Indikator</label>
                  <textarea
                    id="inline-ind-desc"
                    rows={3}
                    required
                    value={editIndTarget.deskripsi_indikator}
                    onChange={(e) =>
                      setEditIndTarget((prev) =>
                        prev ? { ...prev, deskripsi_indikator: e.target.value } : prev,
                      )
                    }
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn o" onClick={() => setEditIndTarget(null)}>
                    Batal
                  </button>
                  <button type="submit" className="btn" disabled={savingInd}>
                    {savingInd ? 'Menyimpan...' : 'Simpan Indikator'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {indDetailTarget && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="modal-card" style={{ maxWidth: 600 }}>
              {(() => {
                const { nomor, fileLabel, ind, ev } = indDetailTarget;
                const badge = getStatusBadge(ev, detail.schedule);
                const note = classifyReviewNote(ev?.catatan_temuan);
                const isPim = note?.source === 'pimpinan';
                return (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                            Indikator {nomor}
                          </h3>
                          <span className="tag">{fileLabel}</span>
                          {ind.is_mandatory && (
                            <span className="tag" style={{ background: '#fee2e2', color: '#991b1b', borderColor: '#fecaca' }}>
                              Wajib
                            </span>
                          )}
                          <span
                            style={{
                              background: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                              borderRadius: 99,
                              padding: '2px 10px',
                              fontSize: 11.5,
                              fontWeight: 700,
                            }}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                          {detail.modul.nama_modul}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIndDetailTarget(null)}
                        style={{ border: 0, background: 'none', cursor: 'pointer', color: '#64748b' }}
                        aria-label="Tutup detail indikator"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <div className="page-stack" style={{ gap: 12 }}>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '12px 14px' }}>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>
                          Deskripsi Lengkap Indikator
                        </div>
                        <div style={{ fontSize: 13.5, color: '#0f172a', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                          {ind.deskripsi_indikator}
                        </div>
                        {ind.guide_notes && (
                          <div style={{ fontSize: 12, color: '#475569', marginTop: 8, paddingTop: 8, borderTop: '1px dashed #cbd5e1' }}>
                            <strong>Panduan Pengisian:</strong> {ind.guide_notes}
                          </div>
                        )}
                      </div>

                      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '12px 14px' }}>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: 6 }}>
                          Berkas Eviden Terunggah
                        </div>
                        {!ev ? (
                          <div style={{ fontSize: 12.5, color: '#94a3b8' }}>
                            Belum ada berkas atau tautan yang diunggah untuk indikator ini.
                          </div>
                        ) : (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <div style={{ minWidth: 0, flex: '1 1 14rem' }}>
                              <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', wordBreak: 'break-word' }}>
                                {ev.nama_file}
                              </div>
                              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                                Versi {ev.versi} •{' '}
                                {/^https?:\/\//i.test(ev.path_file)
                                  ? `Tautan ${ev.format_file.toUpperCase()}`
                                  : `${Number(ev.ukuran_file_mb).toFixed(2)} MB`}{' '}
                                • Diunggah {formatDateIndo(ev.waktu_unggah)}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="btn o sm"
                              onClick={() => {
                                setIndDetailTarget(null);
                                setPreviewTarget(ev);
                              }}
                            >
                              <Eye size={13} /> Pratinjau Berkas
                            </button>
                          </div>
                        )}
                      </div>

                      <div
                        style={{
                          background: note ? (isPim ? '#fffbeb' : '#fff1f2') : '#f8fafc',
                          border: `1px solid ${note ? (isPim ? '#fde68a' : '#fecdd3') : '#e2e8f0'}`,
                          borderLeft: note ? `4px solid ${isPim ? '#f59e0b' : '#f43f5e'}` : '1px solid #e2e8f0',
                          borderRadius: 12,
                          padding: '12px 14px',
                        }}
                      >
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: note ? (isPim ? '#92400e' : '#9f1239') : '#64748b', textTransform: 'uppercase', marginBottom: 4 }}>
                          {note ? (isPim ? 'Komentar / Disposisi Pimpinan' : 'Komentar Revisi / Catatan SKI') : 'Komentar Revisi / Catatan Evaluasi'}
                        </div>
                        {note ? (
                          <>
                            <div style={{ fontSize: 13, color: '#0f172a', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                              {note.text}
                            </div>
                            {ev?.nama_reviewer && (
                              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 6 }}>
                                Penelaah: <strong>{ev.nama_reviewer}</strong>
                              </div>
                            )}
                          </>
                        ) : (
                          <div style={{ fontSize: 12.5, color: '#64748b' }}>
                            Belum ada komentar revisi atau catatan evaluasi pada indikator ini.
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                        {perms?.can_create &&
                          (!isLocked || ev?.status_eviden === 'r') &&
                          (!ev || !['a', 'p', 'f', 's'].includes(ev.status_eviden)) && (
                            <button
                              type="button"
                              className="btn o sm"
                              onClick={() => {
                                setIndDetailTarget(null);
                                setUploadTarget({
                                  idJadwal: detail.schedule.id_jadwal,
                                  idIndikator: ind.id_indikator,
                                  namaModul: detail.modul.nama_modul,
                                  deskripsiIndikator: ind.deskripsi_indikator,
                                  inputType: ind.input_type || 'file',
                                  catatanTemuan: ev?.catatan_temuan,
                                  existingEvidence: ev ?? null,
                                  isChangeMode: Boolean(ev) && ev?.status_eviden !== 't' && ev?.status_eviden !== 'r',
                                });
                              }}
                            >
                              <Upload size={13} />{' '}
                              {ev?.status_eviden === 't'
                                ? `Kirim Eviden Tahap ${detail.schedule.tahap_aktif ?? 2}`
                                : ev
                                  ? tr('Ubah / Unggah Folder & Tautan Google Drive', 'Change / Upload Folder & Google Drive Link')
                                  : tr('Unggah Folder / Berkas / Tautan Google Drive', 'Upload Folder / File / Google Drive Link')}
                            </button>
                          )}
                        {canEditModule && (
                          <button
                            type="button"
                            className="btn o sm"
                            onClick={() => {
                              setIndDetailTarget(null);
                              setEditIndTarget({
                                id_indikator: ind.id_indikator,
                                deskripsi_indikator: ind.deskripsi_indikator,
                              });
                            }}
                          >
                            <Pencil size={13} /> {tr('Ubah Indikator', 'Edit Indicator')}
                          </button>
                        )}
                        <button type="button" className="btn sm" onClick={() => setIndDetailTarget(null)}>
                          {tr('Tutup', 'Close')}
                        </button>
                      </div>
                    </div>
                  </>
                );
              })()}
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

  // =========================================================
  // VIEW 1: KATALOG MODUL TUGAS EVIDEN (PERSIS LEGACY-V3)
  // =========================================================
  return (
    <div className="upl-cat-wrap">
      <div className="upl-cat-header">
        <div className="upl-cat-crumb">Daftar Tugas / Laporan Eviden</div>
        <h1 className="upl-cat-title">Daftar Modul Tugas Eviden</h1>
      </div>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      <div className="upl-cat-toolbar">
        <div className="upl-cat-left">
          <div className="upl-cat-search-box">
            <Search size={15} className="upl-cat-search-icon" />
            <input
              type="text"
              className="upl-cat-search-input"
              placeholder="Cari berkas atau indikator..."
              value={catSearch}
              onChange={(e) => setCatSearch(e.target.value)}
            />
          </div>

          <div className="upl-cat-tabs">
            <button
              type="button"
              className={`upl-cat-tab-btn ${catTab === 'all' ? 'active' : ''}`}
              onClick={() => setCatTab('all')}
            >
              Semua ({catalogStats.totalCount})
            </button>
            <button
              type="button"
              className={`upl-cat-tab-btn ${catTab === 'revisi' ? 'active' : ''}`}
              onClick={() => setCatTab('revisi')}
            >
              Perlu Revisi ({catalogStats.revisiCount})
            </button>
            <button
              type="button"
              className={`upl-cat-tab-btn ${catTab === 'belum_selesai' ? 'active' : ''}`}
              onClick={() => setCatTab('belum_selesai')}
            >
              Belum Selesai ({catalogStats.belumSelesaiCount})
            </button>
            <button
              type="button"
              className={`upl-cat-tab-btn ${catTab === 'selesai' ? 'active' : ''}`}
              onClick={() => setCatTab('selesai')}
            >
              Selesai ({catalogStats.selesaiCount})
            </button>
          </div>
        </div>

        <select
          className="upl-modul-select"
          aria-label="Pilih periode pengawasan"
          value={catPeriodId}
          onChange={(e) => setCatPeriodId(e.target.value)}
        >
          <option value="all">Semua Periode Pengawasan</option>
          {periodOptions.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {filteredCatalog.length === 0 ? (
        <div style={{ background: '#fff', border: '1px dashed #cbd5e1', borderRadius: 14, padding: '48px 20px', textAlign: 'center', color: '#64748b' }}>
          <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>
            Tidak Ada Modul Tugas Ditemukan
          </div>
          <div style={{ fontSize: 13 }}>
            Coba ubah kata kunci pencarian atau ganti filter tab di atas.
          </div>
        </div>
      ) : (
        <div className="upl-cat-grid">
          {filteredCatalog.map((mod) => {
            const st = catalogStats.statsMap.get(mod.id_modul)!;
            const isSelesai = st.statusKey === 'selesai';
            const tenggat = formatDateIndo(mod.active_schedule?.tenggat_unggah);

            return (
              <div key={mod.id_modul} className="upl-task-card">
                <div>
                  <div className="upl-task-top">
                    <div className="upl-task-titles">
                      <div className="upl-task-title">{mod.nama_modul}</div>
                      <div className="upl-task-code">{mod.nama_unit}</div>
                    </div>
                    <span className={`upl-task-badge ${st.badgeClass}`}>
                      {st.badgeText}
                    </span>
                  </div>

                  <div className="upl-task-prog-sec">
                    <div className="upl-task-prog-labels">
                      <span>
                        {st.fulfilled}/{st.totalInd} Eviden Terpenuhi
                      </span>
                      <span>{st.pct}%</span>
                    </div>
                    <div className="upl-task-prog-track">
                      <div
                        className="upl-task-prog-fill"
                        style={{ width: `${st.pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="upl-task-deadline">
                    Tenggat: {tenggat}
                    {mod.schedules.length > 1 ? ` · ${mod.schedules.length} Periode` : ''}
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    className={`upl-task-btn ${isSelesai ? 'selesai' : ''}`}
                    onClick={() => {
                      setSelectedScheduleId(null);
                      setSelectedModuleId(mod.id_modul);
                    }}
                  >
                    Buka Tugas
                  </button>
                  {st.revisiNote && (
                    <div className="upl-task-rev-note">{st.revisiNote}</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

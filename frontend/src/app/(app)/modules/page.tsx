'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import ModuleFormPage from '@/components/modules/ModuleFormPage';
import ConfirmModal, { type ConfirmDialogState } from '@/components/common/ConfirmModal';
import {
  ChevronLeft,
  Download,
  Eye,
  LayoutGrid,
  Paperclip,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import ModuleSchedules from '@/components/modules/ModuleSchedules';
import { useAppProfile } from '@/components/layout/AppShell';
import TemplatePreviewModal from '@/components/common/TemplatePreviewModal';
import { API_BASE_URL, apiRequest } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import type {
  IndicatorRecord,
  ModuleRecord,
  TemplateItem,
  UnitRecord,
} from '@/types/master-data';

function parseModuleTemplates(raw: string | null | undefined): TemplateItem[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (item): item is Record<string, unknown> =>
              typeof item === 'object' && item !== null,
          )
          .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id ? item.id : `tpl-${idx + 1}`,
            nama:
              typeof item.nama === 'string' && item.nama
                ? item.nama
                : typeof item.file === 'string'
                  ? item.file
                  : 'Template',
            file: typeof item.file === 'string' ? item.file : '',
          }))
          .filter((item) => item.file !== '');
      }
    } catch {
      // fallback
    }
  }
  return [{ id: 'tpl-1', nama: trimmed, file: trimmed }];
}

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

export default function ModulesPage() {
  const { tr } = useLang();
  const createDialog = useRef<HTMLDialogElement>(null);
  const [creating, setCreating] = useState(false);
  const [creatingBusy, setCreatingBusy] = useState(false);
  const profile = useAppProfile();
  const permissions = profile?.permissions.mod;
  const [modules, setModules] = useState<ModuleRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [selectedModule, setSelectedModule] = useState<ModuleRecord | null>(null);
  const [indicators, setIndicators] = useState<IndicatorRecord[]>([]);

  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'terbit' | 'draf'>('all');
  const [unitFilter, setUnitFilter] = useState<string>('all');

  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [templatePreviewTarget, setTemplatePreviewTarget] =
    useState<TemplateItem | null>(null);

  const [indicatorText, setIndicatorText] = useState('');
  const [indicatorNotes, setIndicatorNotes] = useState('');
  const [indicatorMandatory, setIndicatorMandatory] = useState(true);
  const [indicatorEditId, setIndicatorEditId] = useState<string | null>(null);
  const [showIndicatorForm, setShowIndicatorForm] = useState(false);

  const [editModuleName, setEditModuleName] = useState('');
  const [editModuleUnitId, setEditModuleUnitId] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadModules = useCallback(async () => {
    try {
      const moduleData = await apiRequest<ModuleRecord[]>('/modules');
      setModules(moduleData);
      setSelectedModule((prev) =>
        prev ? moduleData.find((m) => m.id_modul === prev.id_modul) ?? null : null,
      );
      return moduleData;
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat master modul.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadIndicators = useCallback(async (moduleId: string) => {
    try {
      setIndicators(
        await apiRequest<IndicatorRecord[]>(
          `/indicators?id_modul=${encodeURIComponent(moduleId)}`,
        ),
      );
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat indikator modul.',
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<ModuleRecord[]>('/modules'),
      apiRequest<UnitRecord[]>('/modules/reference/units'),
    ])
      .then(([moduleData, unitData]) => {
        if (!active) return;
        setModules(moduleData);
        setUnits(unitData);
        const createdModuleId = sessionStorage.getItem('monev_created_module_id');
        if (createdModuleId) {
          const createdModule = moduleData.find(
            (item) => item.id_modul === createdModuleId,
          );
          if (createdModule) {
            setEditModuleName(createdModule.nama_modul);
            setEditModuleUnitId(createdModule.id_unit_pic);
            setSelectedModule(createdModule);
          }
          sessionStorage.removeItem('monev_created_module_id');
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat master modul.',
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
    if (!selectedModule) return;
    let active = true;
    apiRequest<IndicatorRecord[]>(
      `/indicators?id_modul=${encodeURIComponent(selectedModule.id_modul)}`,
    )
      .then((data) => {
        if (active) setIndicators(data);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat indikator modul.',
          );
        }
      });

    return () => {
      active = false;
    };
  }, [selectedModule]);

  const openModuleWorkspace = (module: ModuleRecord) => {
    setIndicators([]);
    setEditModuleName(module.nama_modul);
    setEditModuleUnitId(module.id_unit_pic);
    setSelectedModule(module);
  };

  const saveModuleMetadata = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedModule) return;
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await apiRequest(`/modules/${selectedModule.id_modul}`, {
        method: 'PATCH',
        body: JSON.stringify({
          nama_modul: editModuleName.trim(),
          id_unit_pic: editModuleUnitId,
        }),
      });
      setSuccessMessage('Informasi modul berhasil diperbarui.');
      await loadModules();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memperbarui informasi modul.',
      );
    } finally {
      setSaving(false);
    }
  };

  const counts = useMemo(() => {
    const terbit = modules.filter((m) => m.status_template === 'terbit').length;
    const draf = modules.filter((m) => m.status_template !== 'terbit').length;
    return { total: modules.length, terbit, draf };
  }, [modules]);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return modules.filter((m) => {
      if (statusFilter !== 'all' && m.status_template !== statusFilter) return false;
      if (unitFilter !== 'all' && m.id_unit_pic !== unitFilter) return false;
      if (q) {
        const matchName = m.nama_modul.toLowerCase().includes(q);
        const matchUnit = (m.units?.nama_unit ?? '').toLowerCase().includes(q);
        if (!matchName && !matchUnit) return false;
      }
      return true;
    });
  }, [modules, searchQuery, statusFilter, unitFilter]);

  const toggleStatus = async (module: ModuleRecord) => {
    const nextStatus = module.status_template === 'terbit' ? 'draf' : 'terbit';
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await apiRequest(`/modules/${module.id_modul}`, {
        method: 'PATCH',
        body: JSON.stringify({ status_template: nextStatus }),
      });
      setSuccessMessage(
        nextStatus === 'terbit'
          ? `Modul "${module.nama_modul}" berhasil diterbitkan.`
          : `Modul "${module.nama_modul}" ditarik ke draf.`,
      );
      await loadModules();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengubah status modul.',
      );
    }
  };

  const [deleteTarget, setDeleteTarget] = useState<ModuleRecord | null>(null);
  const [deletingModule, setDeletingModule] = useState(false);

  const removeModule = (module: ModuleRecord) => {
    setDeleteTarget(module);
  };

  const confirmDeleteModule = async () => {
    if (!deleteTarget) return;
    setDeletingModule(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await apiRequest<ModuleRecord>(
        `/modules/${deleteTarget.id_modul}?force=true`,
        {
          method: 'DELETE',
        },
      );
      if (selectedModule?.id_modul === deleteTarget.id_modul) {
        setSelectedModule(null);
        setIndicators([]);
      }
      const deletedName = deleteTarget.nama_modul;
      setDeleteTarget(null);
      setSuccessMessage(
        `Modul "${deletedName}" beserta seluruh berkas dan indikatornya berhasil dihapus.`,
      );
      await loadModules();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menghapus modul.',
      );
    } finally {
      setDeletingModule(false);
    }
  };

  const uploadTemplate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedModule || !templateFile) return;
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    const data = new FormData();
    data.append('template_file', templateFile);
    try {
      const updated = await apiRequest<
        Pick<ModuleRecord, 'file_referensi' | 'templates'>
      >(
        `/modules/${selectedModule.id_modul}/template`,
        { method: 'POST', body: data },
      );
      setTemplateFile(null);
      setSelectedModule({
        ...selectedModule,
        file_referensi: updated.file_referensi,
        templates: updated.templates,
      });
      setSuccessMessage('Template modul berhasil diunggah.');
      await loadModules();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengunggah template.',
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteTemplate = (idModul: string, tpl: TemplateItem) => {
    setConfirmDialog({
      title: 'Hapus Template Acuan',
      message: `Hapus template "${tpl.nama}"?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmLoading(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
          const updated = await apiRequest<
            Pick<ModuleRecord, 'file_referensi' | 'templates'>
          >(
            `/modules/${idModul}/template?file=${encodeURIComponent(tpl.file)}`,
            { method: 'DELETE' },
          );
          if (selectedModule?.id_modul === idModul) {
            setSelectedModule({
              ...selectedModule,
              file_referensi: updated.file_referensi,
              templates: updated.templates,
            });
          }
          setSuccessMessage('Template acuan berhasil dihapus.');
          setConfirmDialog(null);
          await loadModules();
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

  const downloadTemplate = async (
    idModul: string,
    tpl: TemplateItem,
  ) => {
    setErrorMessage('');
    try {
      const token = localStorage.getItem('monev_token');
      const res = await fetch(
        `${API_BASE_URL}/modules/${idModul}/template/download?file=${encodeURIComponent(tpl.file)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (!res.ok) throw new Error('Gagal mengambil berkas template.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = tpl.nama || tpl.file;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengunduh template.',
      );
    }
  };

  const clearAllIndicators = (idModul: string) => {
    setConfirmDialog({
      title: 'Kosongkan Seluruh Indikator',
      message: 'Kosongkan seluruh butir indikator pada modul ini?',
      confirmLabel: 'Ya, Kosongkan',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmLoading(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
          await apiRequest(`/modules/${idModul}/indicators`, { method: 'DELETE' });
          setIndicators([]);
          setSuccessMessage('Seluruh butir indikator berhasil dikosongkan.');
          setConfirmDialog(null);
          await loadModules();
        } catch (error: unknown) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal mengosongkan indikator.',
          );
          setConfirmDialog(null);
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const updateIndicatorInput = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setIndicatorText(event.target.value);
  };

  const submitIndicator = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedModule) return;
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const path = indicatorEditId
        ? `/indicators/${indicatorEditId}`
        : '/indicators';
      await apiRequest<IndicatorRecord>(path, {
        method: indicatorEditId ? 'PATCH' : 'POST',
        body: JSON.stringify(
          indicatorEditId
            ? {
              deskripsi_indikator: indicatorText.trim(),
              guide_notes: indicatorNotes.trim() || null,
              is_mandatory: indicatorMandatory,
            }
            : {
              id_modul: selectedModule.id_modul,
              deskripsi_indikator: indicatorText.trim(),
              guide_notes: indicatorNotes.trim() || undefined,
              is_mandatory: indicatorMandatory,
            },
        ),
      });
      setIndicatorText('');
      setIndicatorNotes('');
      setIndicatorMandatory(true);
      setIndicatorEditId(null);
      setSuccessMessage(
        indicatorEditId ? 'Indikator berhasil diperbarui.' : 'Indikator berhasil ditambahkan.',
      );
      await loadIndicators(selectedModule.id_modul);
      await loadModules();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menyimpan indikator.',
      );
    } finally {
      setSaving(false);
    }
  };

  const removeIndicator = (indicator: IndicatorRecord) => {
    setConfirmDialog({
      title: 'Hapus Butir Indikator',
      message: 'Hapus butir indikator ini?',
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmLoading(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
          await apiRequest<IndicatorRecord>(`/indicators/${indicator.id_indikator}`, {
            method: 'DELETE',
          });
          setSuccessMessage('Indikator berhasil dihapus.');
          setConfirmDialog(null);
          if (selectedModule) {
            await loadIndicators(selectedModule.id_modul);
            await loadModules();
          }
        } catch (error: unknown) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal menghapus indikator.',
          );
          setConfirmDialog(null);
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  // ==========================================================
  // WORKSPACE DETAIL MODUL (PERSIS LEGACY-V3)
  // ==========================================================
  if (selectedModule) {
    const templates =
      selectedModule.templates ??
      parseModuleTemplates(selectedModule.file_referensi);
    const mandCount = indicators.filter((i) => Boolean(i.is_mandatory)).length;
    const optCount = indicators.length - mandCount;

    return (
      <div className="page-stack">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#64748b' }}>
            <button
              type="button"
              className="btn o sm"
              onClick={() => {
                setSelectedModule(null);
                setIndicators([]);
              }}
            >
              <ChevronLeft size={15} /> Katalog Modul
            </button>
            <span>/</span>
            <span>{selectedModule.units?.nama_unit ?? '-'}</span>
            <span>/</span>
            <strong style={{ color: '#0f172a' }}>{selectedModule.nama_modul}</strong>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {permissions?.can_edit && (
              <button
                type="button"
                className="btn o sm"
                onClick={() => void toggleStatus(selectedModule)}
              >
                {selectedModule.status_template === 'terbit' ? 'Tarik ke Draf' : 'Terbitkan'}
              </button>
            )}
            {permissions?.can_delete && (
              <button
                type="button"
                className="btn danger sm"
                onClick={() => void removeModule(selectedModule)}
              >
                <Trash2 size={14} /> Hapus Modul
              </button>
            )}
          </div>
        </div>

        {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
        {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

        {permissions?.can_edit && (
          <section className="card">
            <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
              Pengaturan Informasi Modul
            </h2>
            <form className="form-grid" onSubmit={saveModuleMetadata}>
              <div className="field">
                <label htmlFor="edit-mod-name">Nama Modul Pengawasan</label>
                <input
                  id="edit-mod-name"
                  type="text"
                  required
                  value={editModuleName}
                  onChange={(e) => setEditModuleName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-mod-unit">Unit Kerja PIC</label>
                <select
                  id="edit-mod-unit"
                  value={editModuleUnitId}
                  onChange={(e) => setEditModuleUnitId(e.target.value)}
                  required
                >
                  {units.map((u) => (
                    <option key={u.id_unit} value={u.id_unit}>
                      {u.nama_unit}
                    </option>
                  ))}
                </select>
              </div>
              <button className="btn" disabled={saving} type="submit">
                Simpan Perubahan Modul
              </button>
            </form>
          </section>
        )}

        {/* Berkas Format Acuan SKI */}
        <section className="card page-stack">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: templates.length > 0 ? '#ecfdf5' : '#fef3c7', color: templates.length > 0 ? '#006a55' : '#d97706', display: 'grid', placeItems: 'center' }}>
                <Paperclip size={18} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                  Berkas Format Acuan SKI ({templates.length} Template)
                </h2>
                <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                  Format acuan resmi dari SKI untuk pedoman unit kerja PIC.
                </p>
              </div>
            </div>
          </div>

          {templates.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))', gap: 12 }}>
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 12rem' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={tpl.nama}>
                      {tpl.nama}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {tpl.file}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn o sm"
                      onClick={() => setTemplatePreviewTarget(tpl)}
                      title="Pratinjau dokumen"
                    >
                      <Eye size={13} /> Pratinjau
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => void downloadTemplate(selectedModule.id_modul, tpl)}
                      title="Unduh"
                    >
                      <Download size={13} /> Unduh
                    </button>
                    {permissions?.can_edit && (
                      <button
                        type="button"
                        className="btn danger sm"
                        onClick={() => void deleteTemplate(selectedModule.id_modul, tpl)}
                        title="Hapus template"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 12, padding: 14, fontSize: 12.5, color: '#64748b' }}>
              Belum ada berkas template format acuan. Unggah template di bawah ini.
            </div>
          )}

          {permissions?.can_edit && (
            <form className="form-grid" onSubmit={uploadTemplate}>
              <div className="field">
                <label htmlFor="template-file">Tambah / Unggah File Template (maks. 35 MB)</label>
                <input
                  id="template-file"
                  accept=".xlsx,.xls,.docx,.doc,.pdf,.csv,.zip,.pptx"
                  onChange={(event) => setTemplateFile(event.target.files?.[0] ?? null)}
                  required
                  type="file"
                />
              </div>
              <button className="btn" disabled={!templateFile || saving} type="submit">
                <Upload size={15} /> Unggah Template
              </button>
            </form>
          )}
        </section>

        {/* Statistik Indikator */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 16,
            padding: '16px 22px',
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>
              Total Indikator
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
              {indicators.length} Tugas Berkas
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>Wajib</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#0d9488' }}>
                {mandCount}
              </div>
            </div>
            <div style={{ width: 1, height: 32, background: '#e2e8f0' }} />
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>Opsional</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                {optCount}
              </div>
            </div>
          </div>
        </div>

        {/* Butir Indikator */}
        <section
          className="card page-stack"
          style={{ borderRadius: 16, padding: '18px 22px', gap: 14 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
              Daftar Butir Tagihan{' '}
              <span style={{ color: '#94a3b8', fontWeight: 500 }}>
                ({indicators.length})
              </span>
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {permissions?.can_delete && indicators.length > 0 && (
                <button
                  type="button"
                  onClick={() => void clearAllIndicators(selectedModule.id_modul)}
                  style={{
                    background: 'transparent',
                    border: 0,
                    padding: '6px 8px',
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#64748b',
                    cursor: 'pointer',
                  }}
                >
                  Kosongkan
                </button>
              )}
              {(permissions?.can_create || permissions?.can_edit) && (
                <button
                  type="button"
                  className="btn"
                  style={{
                    borderRadius: 10,
                    padding: '8px 16px',
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                  onClick={() => {
                    setIndicatorEditId(null);
                    setIndicatorText('');
                    setIndicatorNotes('');
                    setIndicatorMandatory(true);
                    setShowIndicatorForm((prev) => !prev);
                  }}
                >
                  <Plus size={15} /> Tambah Butir
                </button>
              )}
            </div>
          </div>

          {showIndicatorForm && (permissions?.can_create || permissions?.can_edit) && (
            <div
              className="modal-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label={indicatorEditId ? 'Edit Butir Tagihan' : 'Tambah Butir Tagihan'}
            >
              <div className="modal-card" style={{ maxWidth: 540 }}>
                <div className="modal-header">
                  <div>
                    <h2 className="modal-title">
                      {indicatorEditId ? 'Edit Butir Tagihan' : 'Tambah Butir Tagihan'}
                    </h2>
                    <p className="modal-subtitle">{selectedModule.nama_modul}</p>
                  </div>
                  <button
                    type="button"
                    className="modal-close"
                    aria-label="Tutup form"
                    onClick={() => {
                      setShowIndicatorForm(false);
                      setIndicatorEditId(null);
                      setIndicatorText('');
                      setIndicatorNotes('');
                      setIndicatorMandatory(true);
                    }}
                  >
                    <X size={18} />
                  </button>
                </div>

                <form
                  className="page-stack"
                  onSubmit={async (e) => {
                    await submitIndicator(e);
                    setShowIndicatorForm(false);
                  }}
                >
                  <div className="field">
                    <label htmlFor="indicator-text">Uraian indikator</label>
                    <textarea
                      id="indicator-text"
                      required
                      rows={3}
                      value={indicatorText}
                      onChange={updateIndicatorInput}
                      placeholder="Tuliskan uraian butir tagihan / indikator..."
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="indicator-notes">Catatan panduan (Opsional)</label>
                    <textarea
                      id="indicator-notes"
                      maxLength={255}
                      rows={2}
                      value={indicatorNotes}
                      onChange={(event) => setIndicatorNotes(event.target.value)}
                      placeholder="Instruksi atau format dokumen yang diharapkan..."
                    />
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                    <input
                      checked={indicatorMandatory}
                      onChange={(event) => setIndicatorMandatory(event.target.checked)}
                      type="checkbox"
                      style={{ width: 16, height: 16, accentColor: 'var(--p)' }}
                    />
                    Indikator wajib
                  </label>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                    <button
                      className="btn o"
                      onClick={() => {
                        setShowIndicatorForm(false);
                        setIndicatorEditId(null);
                        setIndicatorText('');
                        setIndicatorNotes('');
                        setIndicatorMandatory(true);
                      }}
                      type="button"
                    >
                      Batal
                    </button>
                    <button
                      className="btn"
                      disabled={saving || (indicatorEditId ? !permissions?.can_edit : !permissions?.can_create)}
                      type="submit"
                    >
                      {saving ? 'Menyimpan...' : indicatorEditId ? 'Simpan Perubahan' : 'Simpan Butir'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {indicators.length === 0 ? (
            <p className="empty-state">Belum ada indikator pada modul ini.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {indicators.map((indicator) => (
                <div
                  key={indicator.id_indikator}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    padding: '14px 4px',
                    borderTop: '1px solid #f1f5f9',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: '1 1 220px' }}>
                    <span
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: '#f1f5f9',
                        color: '#475569',
                        fontSize: 12.5,
                        fontWeight: 700,
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {indicator.nomor_urut}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 14, fontWeight: 600, color: '#0f172a' }}>
                          {indicator.deskripsi_indikator}
                        </span>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '2px 9px',
                            borderRadius: 999,
                            background: indicator.is_mandatory ? '#ffe4e6' : '#f1f5f9',
                            color: indicator.is_mandatory ? '#e11d48' : '#64748b',
                          }}
                        >
                          {indicator.is_mandatory ? tr('Wajib', 'Required') : tr('Opsional', 'Optional')}
                        </span>
                      </div>
                      {indicator.guide_notes && (
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                          {indicator.guide_notes}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
                    {permissions?.can_edit && (
                      <button
                        type="button"
                        onClick={() => {
                          setIndicatorEditId(indicator.id_indikator);
                          setIndicatorText(indicator.deskripsi_indikator);
                          setIndicatorNotes(indicator.guide_notes ?? '');
                          setIndicatorMandatory(Boolean(indicator.is_mandatory ?? true));
                          setShowIndicatorForm(true);
                        }}
                        style={{
                          background: 'transparent',
                          border: 0,
                          padding: '4px 6px',
                          fontSize: 12.5,
                          fontWeight: 600,
                          color: '#475569',
                          cursor: 'pointer',
                        }}
                      >
                        {tr('Ubah', 'Edit')}
                      </button>
                    )}
                    {permissions?.can_delete && (
                      <button
                        type="button"
                        aria-label={`Hapus indikator ${indicator.deskripsi_indikator}`}
                        onClick={() => void removeIndicator(indicator)}
                        style={{
                          background: 'transparent',
                          border: 0,
                          padding: 4,
                          color: '#64748b',
                          cursor: 'pointer',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {profile?.permissions.jdw?.can_view && (
          <ModuleSchedules key={selectedModule.id_modul} moduleId={selectedModule.id_modul} />
        )}

        {templatePreviewTarget && (
          <TemplatePreviewModal
            nama={templatePreviewTarget.nama}
            previewEndpoint={`/modules/${selectedModule.id_modul}/template/preview?file=${encodeURIComponent(templatePreviewTarget.file)}`}
            downloadEndpoint={`/modules/${selectedModule.id_modul}/template/download?file=${encodeURIComponent(templatePreviewTarget.file)}`}
            onClose={() => setTemplatePreviewTarget(null)}
          />
        )}

        <ConfirmModal
          dialog={confirmDialog}
          loading={confirmLoading}
          onClose={() => setConfirmDialog(null)}
        />
      </div>
    );
  }

  // ==========================================================
  // CATALOG VIEW (CARD & TABLE SWITCHER PERSIS LEGACY-V3)
  // ==========================================================
  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>{tr('Master Modul & Format Acuan', 'Master Modules & Templates')}</h1>
          <p>{tr('Kelola modul pengawasan, indikator, format acuan, dan status publikasi.', 'Manage supervision modules, indicators, reference templates, and publication status.')}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="upl-view-tabs">
            <button
              type="button"
              className={`upl-view-btn ${viewMode === 'card' ? 'on' : ''}`}
              onClick={() => setViewMode('card')}
            >
              <LayoutGrid size={14} /> {tr('Kartu', 'Card')}
            </button>
            <button
              type="button"
              className={`upl-view-btn ${viewMode === 'table' ? 'on' : ''}`}
              onClick={() => setViewMode('table')}
            >
              <Table2 size={14} /> {tr('Tabel', 'Table')}
            </button>
          </div>
          {permissions?.can_create && profile?.permissions.jdw?.can_create && profile.permissions.jdw.can_view && (
            <button className="btn" type="button" aria-haspopup="dialog" onClick={() => {
              setCreating(true);
              createDialog.current?.showModal();
            }}>
              <Plus size={16} /> {tr('Tambah Modul Baru', 'Add New Module')}
            </button>
          )}
        </div>
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      <dialog
        ref={createDialog}
        className="module-create-dialog"
        aria-label="Tambah Modul Pengawasan Baru"
        onCancel={(event) => {
          if (creatingBusy) event.preventDefault();
          else void loadModules();
        }}
        onClose={() => {
          setCreating(false);
          setCreatingBusy(false);
        }}
      >
        {creating && (
          <ModuleFormPage
            onBusyChange={setCreatingBusy}
            onDismiss={(savedId) => {
              createDialog.current?.close();
              if (savedId) void loadModules();
            }}
            onSaved={async (saved) => {
              const refreshed = await loadModules();
              createDialog.current?.close();
              openModuleWorkspace(refreshed?.find((item) => item.id_modul === saved.id_modul) ?? saved);
            }}
          />
        )}
      </dialog>

      <div className="mod-toolbar-card">
        <div className="mod-toolbar-left">
          <div className="mod-search-box">
            <Search size={15} className="mod-search-icon" />
            <input
              type="text"
              className="mod-search-input"
              placeholder={tr('Cari modul atau unit PIC...', 'Search module or PIC unit...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="mod-filter-tabs">
            <button
              type="button"
              className={`mod-filter-btn ${statusFilter === 'all' ? 'on' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              {tr('Semua Modul', 'All Modules')} ({counts.total})
            </button>
            <button
              type="button"
              className={`mod-filter-btn ${statusFilter === 'terbit' ? 'on' : ''}`}
              onClick={() => setStatusFilter('terbit')}
            >
              {tr('Terbit', 'Published')} ({counts.terbit})
            </button>
            <button
              type="button"
              className={`mod-filter-btn ${statusFilter === 'draf' ? 'on' : ''}`}
              onClick={() => setStatusFilter('draf')}
            >
              {tr('Draf', 'Draft')} ({counts.draf})
            </button>
          </div>

          <select
            className="upl-modul-select"
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
          >
            <option value="all">{tr('Semua Unit Kerja PIC', 'All PIC Work Units')}</option>
            {units.map((u) => (
              <option key={u.id_unit} value={u.id_unit}>
                {u.nama_unit}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="card">
          <p className="empty-state">Memuat daftar modul...</p>
        </div>
      ) : filteredModules.length === 0 ? (
        <div className="card">
          <p className="empty-state">Belum ada modul pengawasan yang sesuai filter.</p>
        </div>
      ) : viewMode === 'card' ? (
        <div className="mod-grid">
          {filteredModules.map((module) => {
            const templates =
              module.templates ?? parseModuleTemplates(module.file_referensi);
            const inds = module.indikators ?? [];
            const mandCount = inds.filter((i) => Boolean(i.is_mandatory)).length;
            const optCount = inds.length - mandCount;
            const latestSch = module.jadwal_moduls?.[0];

            return (
              <div key={module.id_modul} className="mod-card">
                <div className="mod-card-top">
                  <div className="mod-badge-group">
                    <span
                      className={`mod-badge-status ${module.status_template === 'terbit' ? 'terbit' : 'draf'
                        }`}
                    >
                      {module.status_template === 'terbit' ? 'TERBIT' : 'DRAF'}
                    </span>
                    <span className="mod-badge-type">Dokumen Eviden</span>
                  </div>
                  <div className="mod-top-actions">
                    {permissions?.can_delete && (
                      <button
                        type="button"
                        className="mod-icon-btn danger"
                        onClick={() => void removeModule(module)}
                        title="Hapus Modul"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="mod-card-title-text">{module.nama_modul}</h3>
                  <span className="mod-card-unit-badge">
                    Unit PIC: {module.units?.nama_unit ?? '-'}
                  </span>
                </div>

                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                  {latestSch ? (
                    <>
                      <strong style={{ color: '#0f766e' }}>
                        {latestSch.periodes.nama_periode}
                      </strong>{' '}
                      · {latestSch.periodes.siklus} · Tenggat PIC:{' '}
                      {formatDateIndo(latestSch.tenggat_unggah)}
                    </>
                  ) : (
                    'Jadwal belum diatur'
                  )}
                </div>

                <div className="mod-req-stats">
                  <div className="mod-req-col">
                    <div className="mod-req-text">
                      <span className="mod-req-num">{mandCount} Dokumen</span>
                      <span className="mod-req-label">Wajib</span>
                    </div>
                  </div>
                  <div className="mod-req-col">
                    <div className="mod-req-text">
                      <span className="mod-req-num">{optCount} Dokumen</span>
                      <span className="mod-req-label">Opsional</span>
                    </div>
                  </div>
                </div>

                <div className="mod-format-box">
                  {templates.length > 0 ? (
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      Template: <strong>{templates[0].nama}</strong>
                      {templates.length > 1 ? ` (+${templates.length - 1})` : ''}
                    </span>
                  ) : (
                    <span style={{ color: '#94a3b8' }}>Belum ada format acuan</span>
                  )}
                  <button
                    type="button"
                    className="mod-icon-btn"
                    onClick={() => openModuleWorkspace(module)}
                    title="Kelola Template"
                  >
                    <Plus size={13} />
                  </button>
                </div>

                <div className="mod-card-main-actions">
                  <button
                    type="button"
                    className="mod-card-btn-primary"
                    onClick={() => openModuleWorkspace(module)}
                  >
                    {tr('Kelola Modul', 'Manage Module')}
                  </button>
                  {permissions?.can_edit && (
                    <button
                      type="button"
                      className="mod-card-btn-outline"
                      onClick={() => void toggleStatus(module)}
                    >
                      {module.status_template === 'terbit' ? tr('Tarik Draf', 'Unpublish') : tr('Terbitkan', 'Publish')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <section className="card">
          {/* Mobile Compact Cards (when Tabel mode is active on < 768px) */}
          <div className="flex flex-col gap-3 md:hidden">
            {filteredModules.map((module) => {
              const templates =
                module.templates ?? parseModuleTemplates(module.file_referensi);
              const latestSch = module.jadwal_moduls?.[0];
              return (
                <div
                  key={module.id_modul}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      className="text-left text-sm font-bold text-[#075e57] underline-offset-2 hover:underline"
                      onClick={() => openModuleWorkspace(module)}
                      type="button"
                    >
                      {module.nama_modul}
                    </button>
                    <span
                      className={`tag shrink-0${
                        module.status_template === 'terbit' ? ' ok' : ' warn'
                      }`}
                    >
                      {module.status_template}
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-slate-600">
                    <div>
                      <span className="text-[11px] font-medium text-slate-400 block">
                        Unit PIC
                      </span>
                      <span className="font-semibold text-slate-800">
                        {module.units?.nama_unit ?? '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] font-medium text-slate-400 block">
                        Indikator
                      </span>
                      <span className="font-semibold text-slate-800">
                        {module._count?.indikators ?? 0} butir
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[11px] font-medium text-slate-400 block">
                        Jadwal Terbaru
                      </span>
                      <span className="text-slate-700">
                        {latestSch
                          ? `${latestSch.periodes.nama_periode} (${formatDateIndo(latestSch.tenggat_unggah)})`
                          : '-'}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[11px] font-medium text-slate-400 block">
                        Template
                      </span>
                      <span className="break-words text-slate-700">
                        {templates.length > 0 ? templates[0].nama : 'Belum ada'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      className="btn sm flex-1 justify-center"
                      onClick={() => openModuleWorkspace(module)}
                    >
                      Kelola
                    </button>
                    {permissions?.can_edit && (
                      <button
                        type="button"
                        className="btn o sm flex-1 justify-center"
                        onClick={() => void toggleStatus(module)}
                      >
                        {module.status_template === 'terbit' ? 'Tarik Draf' : 'Terbitkan'}
                      </button>
                    )}
                    {permissions?.can_delete && (
                      <button
                        className="btn danger sm"
                        onClick={() => void removeModule(module)}
                        type="button"
                      >
                        Hapus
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
                  <th>Nama Modul</th>
                  <th>Unit PIC</th>
                  <th>Status</th>
                  <th>Jadwal</th>
                  <th>Indikator</th>
                  <th>Template</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {filteredModules.map((module) => {
                  const templates =
                    module.templates ?? parseModuleTemplates(module.file_referensi);
                  const latestSch = module.jadwal_moduls?.[0];
                  return (
                    <tr key={module.id_modul}>
                      <td>
                        <button
                          className="font-semibold text-[#075e57] underline-offset-2 hover:underline"
                          onClick={() => openModuleWorkspace(module)}
                          type="button"
                        >
                          {module.nama_modul}
                        </button>
                      </td>
                      <td>{module.units?.nama_unit ?? '-'}</td>
                      <td>
                        <span
                          className={`tag${module.status_template === 'terbit' ? ' ok' : ' warn'
                            }`}
                        >
                          {module.status_template}
                        </span>
                      </td>
                      <td>
                        {latestSch
                          ? `${latestSch.periodes.nama_periode} (${formatDateIndo(latestSch.tenggat_unggah)})`
                          : '-'}
                      </td>
                      <td>{module._count?.indikators ?? 0}</td>
                      <td>
                        {templates.length > 0 ? templates[0].nama : 'Belum ada'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => openModuleWorkspace(module)}
                          >
                            Kelola
                          </button>
                          {permissions?.can_edit && (
                            <button
                              type="button"
                              className="btn o sm"
                              onClick={() => void toggleStatus(module)}
                            >
                              {module.status_template === 'terbit' ? 'Tarik Draf' : 'Terbitkan'}
                            </button>
                          )}
                          {permissions?.can_delete && (
                            <button
                              className="btn danger sm"
                              onClick={() => void removeModule(module)}
                              type="button"
                            >
                              Hapus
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
        </section>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 480 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: '#991b1b' }}>
                Konfirmasi Hapus Modul
              </h2>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingModule}
                style={{ border: 0, background: 'none', cursor: 'pointer', color: '#64748b' }}
                aria-label="Tutup konfirmasi hapus"
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
              Yakin modul &ldquo;{deleteTarget.nama_modul}&rdquo; dihapus?
            </p>

            <div
              style={{
                background: '#fff1f2',
                border: '1px solid #fecdd3',
                borderLeft: '4px solid #e11d48',
                borderRadius: 10,
                padding: '10px 12px',
                fontSize: 12.5,
                color: '#9f1239',
                lineHeight: 1.5,
                marginBottom: 16,
              }}
            >
              <strong>Peringatan :</strong> Seluruh indikator, jadwal pengawasan, riwayat review, rekomendasi approval, serta semua file dan berkas modul yang terkait akan ikut terhapus secara permanen dan tidak dapat dikembalikan.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn o"
                disabled={deletingModule}
                onClick={() => setDeleteTarget(null)}
              >
                Tidak
              </button>
              <button
                type="button"
                className="btn danger"
                disabled={deletingModule}
                onClick={() => void confirmDeleteModule()}
              >
                <Trash2 size={14} />
                {deletingModule ? 'Menghapus...' : 'Ya, Hapus Modul'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, FileUp, Save, X } from 'lucide-react';
import { useAppProfile } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import type { ModuleRecord, PeriodRecord, UnitRecord } from '@/types/master-data';

import ScheduleFields, { EMPTY_SCHEDULE } from './ScheduleFields';

interface DraftIndicator {
  key: number;
  deskripsi_indikator: string;
  guide_notes: string;
  is_mandatory: boolean;
}

interface ModuleForm {
  nama_modul: string;
  id_unit_pic: string;
  module_type: string;
  status_template: 'draf' | 'terbit';
  scoring_threshold: string;
}

const INITIAL_FORM: ModuleForm = {
  nama_modul: '',
  id_unit_pic: '',
  module_type: 'document_verification',
  status_template: 'draf',
  scoring_threshold: '80',
};

const ALLOWED_EXTENSIONS = new Set([
  '.xlsx',
  '.xls',
  '.docx',
  '.doc',
  '.pdf',
  '.csv',
  '.zip',
  '.pptx',
]);

interface ModuleFormPageProps {
  moduleId?: string;
  onDismiss?: (savedId: string | null) => void;
  onSaved?: (module: ModuleRecord) => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
}

export default function ModuleFormPage({ moduleId, onDismiss, onSaved, onBusyChange }: ModuleFormPageProps) {
  const router = useRouter();
  const profile = useAppProfile();
  const permissions = profile?.permissions.mod;
  const canSchedule = Boolean(profile?.permissions.jdw?.can_create && profile.permissions.jdw.can_view);
  const [indicators, setIndicators] = useState<DraftIndicator[]>([]);
  const updateIndicator = (key: number, changes: Partial<Omit<DraftIndicator, 'key'>>) => {
    setIndicators((items) => items.map((item) => item.key === key ? { ...item, ...changes } : item));
  };
  const [schedule, setSchedule] = useState(EMPTY_SCHEDULE);
  const [periods, setPeriods] = useState<PeriodRecord[]>([]);
  const [periodError, setPeriodError] = useState('');
  useEffect(() => {
    if (moduleId || !canSchedule) return;
    let active = true;
    apiRequest<PeriodRecord[]>('/periods')
      .then((items) => { if (active) setPeriods(items); })
      .catch((error: unknown) => {
        if (active) setPeriodError(error instanceof Error ? error.message : 'Gagal memuat periode.');
      });
    return () => { active = false; };
  }, [moduleId, canSchedule]);
  const isEditing = Boolean(moduleId);
  const [form, setForm] = useState<ModuleForm>(INITIAL_FORM);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [existingTemplate, setExistingTemplate] = useState<string | null>(null);
  const [createdModuleId, setCreatedModuleId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;
    const moduleRequest = moduleId
      ? apiRequest<ModuleRecord[]>('/modules')
      : Promise.resolve([]);

    Promise.all([
      apiRequest<UnitRecord[]>('/modules/reference/units'),
      moduleRequest,
    ])
      .then(([unitData, moduleData]) => {
        if (!active) return;
        setUnits(unitData);
        if (moduleId) {
          const existingModule = moduleData.find(
            (item) => item.id_modul === moduleId,
          );
          if (!existingModule) {
            setErrorMessage('Modul pengawasan tidak ditemukan.');
          } else {
            setForm({
              nama_modul: existingModule.nama_modul,
              id_unit_pic: existingModule.id_unit_pic,
              module_type: existingModule.module_type ?? 'checklist',
              status_template: existingModule.status_template,
              scoring_threshold:
                existingModule.scoring_threshold === null
                  ? ''
                  : String(existingModule.scoring_threshold),
            });
            setExistingTemplate(existingModule.file_referensi);
          }
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat data modul.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [moduleId]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setTemplateFile(null);
      return;
    }

    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      setErrorMessage('Format template tidak didukung.');
      event.target.value = '';
      setTemplateFile(null);
      return;
    }
    if (file.size > 35 * 1024 * 1024) {
      setErrorMessage('Ukuran template maksimal 35 MB.');
      event.target.value = '';
      setTemplateFile(null);
      return;
    }

    setErrorMessage('');
    setTemplateFile(file);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!moduleId && !createdModuleId && (!schedule.id_periode || !schedule.tenggat_unggah || !schedule.mulai_penilaian)) {
      setErrorMessage('Lengkapi periode, tenggat unggah, dan tanggal mulai penilaian.');
      return;
    }
    if (!moduleId && !createdModuleId && indicators.some((item) => !item.deskripsi_indikator.trim())) {
      setErrorMessage('Isi deskripsi setiap butir tagihan atau hapus butir yang kosong.');
      return;
    }
    setSaving(true);
    onBusyChange?.(true);
    setErrorMessage('');

    const body = {
      ...(!moduleId && !createdModuleId ? {
        jadwal: schedule,
        indikators: indicators.map(({ deskripsi_indikator, guide_notes, is_mandatory }) => ({
          deskripsi_indikator, guide_notes, is_mandatory,
        })),
      } : {}),
      nama_modul: form.nama_modul.trim(),
      id_unit_pic: form.id_unit_pic,
      module_type: form.module_type,
      ...(form.scoring_threshold.trim()
        ? { scoring_threshold: Number(form.scoring_threshold) }
        : isEditing
          ? { scoring_threshold: null }
          : {}),
      ...(isEditing ? { status_template: form.status_template } : {}),
    };

    let moduleSaved = false;
    try {
      const currentId = moduleId ?? createdModuleId;
      const saved = await apiRequest<ModuleRecord>(
        currentId ? `/modules/${currentId}` : '/modules',
        {
          method: currentId ? 'PATCH' : 'POST',
          body: JSON.stringify(body),
        },
      );
      moduleSaved = true;
      setCreatedModuleId(saved.id_modul);

      if (templateFile) {
        const upload = new FormData();
        upload.append('template_file', templateFile);
        const updated = await apiRequest<Pick<ModuleRecord, 'file_referensi'>>(
          `/modules/${saved.id_modul}/template`,
          { method: 'POST', body: upload },
        );
        setExistingTemplate(updated.file_referensi);
      }

      if (onSaved) {
        await onSaved(saved);
      } else {
        sessionStorage.setItem('monev_created_module_id', saved.id_modul);
        router.push('/modules');
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak diketahui.';
      setErrorMessage(
        moduleSaved
          ? `Perubahan modul tersimpan, tetapi proses unggah template gagal: ${message}`
          : message,
      );
    } finally {
      setSaving(false);
      onBusyChange?.(false);
    }
  };

  const canSubmit = isEditing
    ? permissions?.can_edit
    : permissions?.can_create && canSchedule;

  if (loading) {
    return <p className="empty-state">Memuat formulir modul...</p>;
  }

  if (!canSubmit) {
    return (
      <section className="card">
        <h1 className="text-base font-bold text-slate-800">Akses tidak tersedia</h1>
        <p className="mt-2 text-sm text-slate-600">
          {isEditing ? 'Anda tidak memiliki izin untuk mengubah modul.' : 'Pembuatan modul memerlukan izin membuat modul dan jadwal serta melihat periode.'}
        </p>
        <Link className="btn o mt-4" href="/modules">
          <ArrowLeft size={15} /> Kembali ke daftar modul
        </Link>
      </section>
    );
  }

  return (
    <div className="module-form-page">
      {!onDismiss && <div className="module-form-breadcrumb">
        <Link href="/modules">
          <ArrowLeft size={15} />
          Katalog Modul
        </Link>
        <span>/</span>
        <strong>{isEditing ? 'Ubah Modul Pengawasan' : 'Tambah Modul Pengawasan Baru'}</strong>
      </div>}

      <header className="module-form-heading">
        <div>
          {!onDismiss && <span className="module-form-eyebrow">MASTER MODUL &amp; TEMPLATE</span>}
          <h1>{isEditing ? 'Ubah Modul Pengawasan' : 'Tambah Modul Pengawasan Baru'}</h1>
          {!onDismiss && <p>
            {isEditing
              ? 'Perbarui informasi modul, unit PIC, status, atau format acuan.'
              : 'Lengkapi informasi modul pengawasan dan tautkan format acuan untuk unit PIC.'}
          </p>}
        </div>
        <span className={`tag${isEditing && form.status_template === 'terbit' ? ' ok' : ' warn'}`}>
          {isEditing ? form.status_template.toUpperCase() : 'DRAF'}
        </span>
        {onDismiss && (
          <button type="button" className="btn o sm" aria-label="Tutup formulir"
            disabled={saving} onClick={() => onDismiss(createdModuleId)}>
            <X size={16} />
          </button>
        )}
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}

      <form className="module-form-card" onSubmit={submit}>
        <div className="module-form-body">
        <section className="module-form-section">
          <div className="module-form-section-heading">
            <span className="module-form-step">1</span>
            <div>
              <h2>Informasi Modul</h2>
              {!onDismiss && <p>Data dasar modul dan unit kerja PIC pengisi dokumen.</p>}
            </div>
          </div>

          <div className="module-form-fields">
            <div className="field">
              <label htmlFor="module-name">Nama Modul Pengawasan <span>*</span></label>
              <input
                autoFocus
                id="module-name"
                maxLength={150}
                minLength={2}
                placeholder="mis. Pengendalian Gratifikasi (UPG)"
                required
                value={form.nama_modul}
                onChange={(event) =>
                  setForm({ ...form, nama_modul: event.target.value })
                }
              />
            </div>

            <div className="field">
              <label htmlFor="module-unit">Unit PIC Pengisi Dokumen <span>*</span></label>
              <select
                id="module-unit"
                required
                value={form.id_unit_pic}
                onChange={(event) =>
                  setForm({ ...form, id_unit_pic: event.target.value })
                }
              >
                <option value="">-- Pilih Unit Kerja PIC --</option>
                {units.map((unit) => (
                  <option key={unit.id_unit} value={unit.id_unit}>
                    {unit.nama_unit}
                  </option>
                ))}
              </select>
            </div>

            {isEditing && (
              <div className="field">
                <label htmlFor="module-status">Status Template</label>
                <select
                  id="module-status"
                  value={form.status_template}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      status_template: event.target.value as ModuleForm['status_template'],
                    })
                  }
                >
                  <option value="draf">Draf</option>
                  <option value="terbit">Terbit</option>
                </select>
              </div>
            )}
          </div>
        </section>

        {!isEditing && canSchedule && !createdModuleId && (
          <section className="module-form-section">
            <h2>Jadwal Modul</h2>
            {periodError && <p className="notice" role="alert">{periodError}</p>}
            <div className="form-grid">
              <ScheduleFields form={schedule} periods={periods} onChange={setSchedule} />
            </div>
            {!periodError && periods.length === 0 && (
              <p className="notice">Periode pengawasan diperlukan untuk membuat modul.</p>
            )}
          </section>
        )}

        <section className="module-form-section">
          <div className="module-form-section-heading">
            <span className="module-form-step">2</span>
            <div>
              <h2>Format Acuan SKI{onDismiss && ' (opsional)'}</h2>
              {!onDismiss && <p>Unggah template yang digunakan PIC sebagai pedoman penyusunan eviden.</p>}
            </div>
          </div>

          {permissions?.can_edit ? (
            <>
              {existingTemplate && (
                <p className="module-form-current-file">
                  Template saat ini: <strong>{existingTemplate}</strong>
                </p>
              )}

              <label className="module-template-dropzone" htmlFor="module-template">
                <span className="module-template-icon"><FileUp size={22} /></span>
                <strong>{templateFile?.name ?? 'Pilih berkas template acuan'}</strong>
                <span>
                  Excel, Word, PDF, CSV, ZIP, atau PowerPoint · Maksimal 35 MB
                </span>
                <input
                  accept=".xlsx,.xls,.docx,.doc,.pdf,.csv,.zip,.pptx"
                  id="module-template"
                  onChange={handleFileChange}
                  type="file"
                />
              </label>

              {!onDismiss && <p className="module-form-hint">
                Berkas bersifat opsional. Modul baru akan dibuat dengan status <strong>DRAF</strong>.
              </p>}
            </>
          ) : (
            <p className="module-form-hint">
              Modul baru akan dibuat dengan status <strong>DRAF</strong>. Anda belum memiliki izin
              untuk mengunggah template acuan.
            </p>
          )}
        </section>

        {!isEditing && !createdModuleId && (
          <section className="module-form-section">
            <h2>Daftar Butir Tagihan</h2>
            {indicators.map((item, index) => (
              <fieldset key={item.key} className="module-indicator-card" disabled={saving}>
                <legend>Butir {index + 1}</legend>
                <label className="field">
                  Deskripsi indikator
                  <textarea required value={item.deskripsi_indikator}
                    onChange={(event) => updateIndicator(item.key, { deskripsi_indikator: event.target.value })} />
                </label>
                <label className="field">
                  Catatan panduan (opsional)
                  <input maxLength={255} value={item.guide_notes}
                    onChange={(event) => updateIndicator(item.key, { guide_notes: event.target.value })} />
                </label>
                <div className="module-indicator-actions">
                <label>
                  <input type="checkbox" checked={item.is_mandatory}
                    onChange={(event) => updateIndicator(item.key, { is_mandatory: event.target.checked })} />
                  {' '}Wajib diisi PIC
                </label>
                <button type="button" className="btn o sm" aria-label={`Hapus butir ${index + 1}`}
                  onClick={() => setIndicators((items) => items.filter((entry) => entry.key !== item.key))}>
                  Hapus butir
                </button>
                </div>
              </fieldset>
            ))}
            <button type="button" className="btn o" disabled={saving}
              onClick={() => setIndicators((items) => [...items, {
                key: (items[items.length - 1]?.key ?? 0) + 1,
                deskripsi_indikator: '', guide_notes: '', is_mandatory: true,
              }])}>
              Tambah Butir Tagihan
            </button>
          </section>
        )}

        </div>
        <footer className="module-form-actions">
          {onDismiss ? (
            <button className="btn o" type="button" disabled={saving}
              onClick={() => onDismiss(createdModuleId)}>Batal</button>
          ) : <Link className="btn o" href="/modules">Batal</Link>}
          <button className="btn" disabled={saving || !canSubmit} type="submit">
            <Save size={16} />
            {saving
              ? 'Menyimpan...'
              : isEditing
                ? 'Simpan Perubahan'
                : createdModuleId
                  ? 'Lanjutkan & Buka Modul'
                  : 'Simpan & Buka Modul'}
          </button>
        </footer>
      </form>
    </div>
  );
}

'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, FileUp, Save } from 'lucide-react';
import { useAppProfile } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import type { ModuleRecord, UnitRecord } from '@/types/master-data';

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
}

export default function ModuleFormPage({ moduleId }: ModuleFormPageProps) {
  const router = useRouter();
  const permissions = useAppProfile()?.permissions.mod;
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
    setSaving(true);
    setErrorMessage('');

    const body = {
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

      sessionStorage.setItem('monev_created_module_id', saved.id_modul);
      router.push('/modules');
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
    }
  };

  const canSubmit = isEditing
    ? permissions?.can_edit
    : permissions?.can_create;

  if (loading) {
    return <p className="empty-state">Memuat formulir modul...</p>;
  }

  if (!canSubmit) {
    return (
      <section className="card">
        <h1 className="text-base font-bold text-slate-800">Akses tidak tersedia</h1>
        <p className="mt-2 text-sm text-slate-600">
          Anda tidak memiliki izin untuk {isEditing ? 'mengubah' : 'menambahkan'} modul.
        </p>
        <Link className="btn o mt-4" href="/modules">
          <ArrowLeft size={15} /> Kembali ke daftar modul
        </Link>
      </section>
    );
  }

  return (
    <div className="module-form-page">
      <div className="module-form-breadcrumb">
        <Link href="/modules">
          <ArrowLeft size={15} />
          Katalog Modul
        </Link>
        <span>/</span>
        <strong>{isEditing ? 'Ubah Modul Pengawasan' : 'Tambah Modul Pengawasan Baru'}</strong>
      </div>

      <header className="module-form-heading">
        <div>
          <span className="module-form-eyebrow">MASTER MODUL &amp; TEMPLATE</span>
          <h1>{isEditing ? 'Ubah Modul Pengawasan' : 'Tambah Modul Pengawasan Baru'}</h1>
          <p>
            {isEditing
              ? 'Perbarui informasi modul, unit PIC, status, atau format acuan.'
              : 'Lengkapi informasi modul pengawasan dan tautkan format acuan untuk unit PIC.'}
          </p>
        </div>
        <span className={`tag${isEditing && form.status_template === 'terbit' ? ' ok' : ' warn'}`}>
          {isEditing ? form.status_template.toUpperCase() : 'DRAF'}
        </span>
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}

      <form className="module-form-card" onSubmit={submit}>
        <section className="module-form-section">
          <div className="module-form-section-heading">
            <span className="module-form-step">1</span>
            <div>
              <h2>Informasi Modul</h2>
              <p>Data dasar modul dan unit kerja PIC pengisi dokumen.</p>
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

        <section className="module-form-section">
          <div className="module-form-section-heading">
            <span className="module-form-step">2</span>
            <div>
              <h2>Format Acuan SKI</h2>
              <p>Unggah template yang digunakan PIC sebagai pedoman penyusunan eviden.</p>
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

              <p className="module-form-hint">
                Berkas bersifat opsional. Modul baru akan dibuat dengan status <strong>DRAF</strong>.
              </p>
            </>
          ) : (
            <p className="module-form-hint">
              Modul baru akan dibuat dengan status <strong>DRAF</strong>. Anda belum memiliki izin
              untuk mengunggah template acuan.
            </p>
          )}
        </section>

        <footer className="module-form-actions">
          <Link className="btn o" href="/modules">
            Batal
          </Link>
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

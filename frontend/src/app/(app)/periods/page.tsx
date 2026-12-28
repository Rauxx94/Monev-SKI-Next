'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import ConfirmModal, { type ConfirmDialogState } from '@/components/common/ConfirmModal';
import { useAppProfile } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import type { PeriodRecord } from '@/types/master-data';

const CYCLES: PeriodRecord['siklus'][] = [
  'Bulanan',
  'Triwulan',
  'Semester',
  'Tahunan',
];

export default function PeriodsPage() {
  const permissions = useAppProfile()?.permissions.jdw;
  const { tr } = useLang();
  const [periods, setPeriods] = useState<PeriodRecord[]>([]);
  const [name, setName] = useState('');
  const [cycle, setCycle] = useState<PeriodRecord['siklus']>('Tahunan');
  const [year, setYear] = useState(new Date().getFullYear());
  const [jumlahReviewInput, setJumlahReviewInput] = useState('1');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadPeriods = useCallback(async () => {
    try {
      setPeriods(await apiRequest<PeriodRecord[]>('/periods'));
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat periode pengawasan.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<PeriodRecord[]>('/periods')
      .then((data) => {
        if (active) setPeriods(data);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat periode pengawasan.',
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

  const resetForm = () => {
    setName('');
    setCycle('Tahunan');
    setYear(new Date().getFullYear());
    setJumlahReviewInput('1');
    setEditingId(null);
    setModalOpen(false);
  };

  const openCreateModal = () => {
    setName('');
    setCycle('Tahunan');
    setYear(new Date().getFullYear());
    setJumlahReviewInput('1');
    setEditingId(null);
    setErrorMessage('');
    setSuccessMessage('');
    setModalOpen(true);
  };

  const openEditModal = (period: PeriodRecord) => {
    setName(period.nama_periode);
    setCycle(period.siklus);
    setYear(period.tahun);
    setJumlahReviewInput(String(period.jumlah_review ?? 1));
    setEditingId(period.id_periode);
    setErrorMessage('');
    setSuccessMessage('');
    setModalOpen(true);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const parsedTarget = Math.min(24, Math.max(1, Number(jumlahReviewInput) || 1));
      const path = editingId ? `/periods/${editingId}` : '/periods';
      await apiRequest<PeriodRecord>(path, {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify({
          nama_periode: name.trim(),
          siklus: cycle,
          tahun: year,
          jumlah_review: parsedTarget,
        }),
      });
      const message = editingId
        ? 'Periode pengawasan berhasil diperbarui.'
        : 'Periode pengawasan berhasil ditambahkan.';
      resetForm();
      setSuccessMessage(message);
      await loadPeriods();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menyimpan periode.',
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = (period: PeriodRecord) => {
    setConfirmDialog({
      title: 'Hapus Periode Pengawasan',
      message: `Hapus periode "${period.nama_periode}"?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmLoading(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
          await apiRequest<PeriodRecord>(`/periods/${period.id_periode}`, {
            method: 'DELETE',
          });
          setSuccessMessage('Periode pengawasan berhasil dihapus.');
          setConfirmDialog(null);
          await loadPeriods();
        } catch (error: unknown) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal menghapus periode.',
          );
          setConfirmDialog(null);
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>{tr('Periode Pengawasan', 'Supervision Periods')}</h1>
          <p>{tr('Atur siklus Bulanan, Triwulan, Semester, atau Tahunan.', 'Configure Monthly, Quarterly, Semester, or Annual cycles.')}</p>
        </div>
        <BackButton />
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      <section className="card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-slate-800">{tr('Daftar Periode', 'Period List')}</h2>
            <span className="tag">{periods.length} {tr('periode', 'periods')}</span>
          </div>
          {permissions?.can_create && (
            <button className="btn" onClick={openCreateModal} type="button">
              <Plus size={16} />
              {tr('Tambah Periode', 'Add Period')}
            </button>
          )}
        </div>
        {loading ? (
          <p className="empty-state">{tr('Memuat periode...', 'Loading periods...')}</p>
        ) : periods.length === 0 ? (
          <p className="empty-state">{tr('Belum ada periode pengawasan.', 'No supervision periods yet.')}</p>
        ) : (
          <>
            {/* Mobile Card Layout */}
            <div className="flex flex-col gap-2.5 md:hidden">
              {periods.map((period) => (
                <article
                  key={period.id_periode}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900">
                      {period.nama_periode}
                    </div>
                    <span className="tag shrink-0">
                      {period.jumlah_review ?? 1}x {tr('Reviu', 'Review')}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                    <span className="tag">{period.siklus}</span>
                    <span className="tag">{period.tahun}</span>
                  </div>
                  {(permissions?.can_edit || permissions?.can_delete) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {permissions.can_edit && (
                        <button
                          className="btn warn-o min-h-8 px-2.5 py-1 text-xs"
                          onClick={() => openEditModal(period)}
                          type="button"
                        >
                          <Pencil size={13} /> {tr('Ubah', 'Edit')}
                        </button>
                      )}
                      {permissions.can_delete && (
                        <button
                          className="btn danger min-h-8 px-2.5 py-1 text-xs"
                          onClick={() => void remove(period)}
                          type="button"
                        >
                          <Trash2 size={13} /> {tr('Hapus', 'Delete')}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>

            {/* Desktop Table Layout */}
            <div className="table-wrap hidden md:block">
              <table className="data-table">
              <thead>
                <tr>
                  <th>Nama Periode</th>
                  <th>Siklus</th>
                  <th>Tahun</th>
                  <th>Target Review</th>
                  {(permissions?.can_edit || permissions?.can_delete) && <th>Tindakan</th>}
                </tr>
              </thead>
              <tbody>
                {periods.map((period) => (
                  <tr key={period.id_periode}>
                    <td className="font-semibold text-slate-700">{period.nama_periode}</td>
                    <td><span className="tag">{period.siklus}</span></td>
                    <td>{period.tahun}</td>
                    <td>
                      <span className="tag">
                        {period.jumlah_review ?? 1}x Review
                      </span>
                    </td>
                    {(permissions?.can_edit || permissions?.can_delete) && (
                      <td>
                        <div className="flex gap-2">
                          {permissions.can_edit && (
                            <button
                              className="btn warn-o min-h-8 px-2 py-1 text-xs"
                              onClick={() => openEditModal(period)}
                              type="button"
                            >
                              <Pencil size={14} /> Ubah
                            </button>
                          )}
                          {permissions.can_delete && (
                            <button
                              className="btn danger min-h-8 px-2 py-1 text-xs"
                              onClick={() => void remove(period)}
                              type="button"
                            >
                              <Trash2 size={14} /> Hapus
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 540 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                  {editingId
                    ? tr('Ubah Periode Pengawasan', 'Edit Supervision Period')
                    : tr('Tambah Periode Pengawasan', 'Add Supervision Period')}
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                  {tr(
                    'Atur nama, siklus, tahun, dan target jumlah putaran reviu.',
                    'Set name, cycle, year, and target review rounds.',
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={resetForm}
                style={{ border: 0, background: 'none', cursor: 'pointer', color: '#64748b' }}
                aria-label={tr('Tutup modal', 'Close modal')}
              >
                <X size={18} />
              </button>
            </div>

            <form className="page-stack" style={{ gap: 12 }} onSubmit={submit}>
              <div className="field">
                <label htmlFor="period-name">{tr('Nama periode', 'Period name')}</label>
                <input
                  id="period-name"
                  maxLength={100}
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={tr('Contoh: Triwulan I 2027', 'Example: Q1 2027')}
                />
              </div>

              <div className="form-grid" style={{ gap: 12 }}>
                <div className="field">
                  <label htmlFor="period-cycle">{tr('Siklus', 'Cycle')}</label>
                  <select
                    id="period-cycle"
                    value={cycle}
                    onChange={(event) => setCycle(event.target.value as PeriodRecord['siklus'])}
                  >
                    {CYCLES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="period-year">{tr('Tahun', 'Year')}</label>
                  <input
                    id="period-year"
                    max="9999"
                    min="2000"
                    required
                    type="number"
                    value={year}
                    onChange={(event) => setYear(Number(event.target.value))}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="period-jumlah-review">{tr('Target Jumlah Reviu (per Periode)', 'Target Review Rounds (per Period)')}</label>
                <input
                  id="period-jumlah-review"
                  max="24"
                  min="1"
                  required
                  type="number"
                  value={jumlahReviewInput}
                  onChange={(event) => setJumlahReviewInput(event.target.value)}
                  onBlur={() => {
                    const val = Math.min(24, Math.max(1, Number(jumlahReviewInput) || 1));
                    setJumlahReviewInput(String(val));
                  }}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 8,
                  marginTop: 6,
                }}
              >
                <button className="btn o" onClick={resetForm} type="button">
                  {tr('Batal', 'Cancel')}
                </button>
                <button
                  className="btn"
                  disabled={saving || (editingId ? !permissions?.can_edit : !permissions?.can_create)}
                  type="submit"
                >
                  {editingId ? <Pencil size={15} /> : <Plus size={16} />}
                  {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah Periode'}
                </button>
              </div>
            </form>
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

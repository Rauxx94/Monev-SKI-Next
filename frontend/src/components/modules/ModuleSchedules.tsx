'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { LockKeyhole, Pencil, Plus, Trash2, UnlockKeyhole, X } from 'lucide-react';
import ScheduleFields, { EMPTY_SCHEDULE } from './ScheduleFields';
import type { OccupiedDateRange } from '@/components/schedules/LargeDatePicker';
import { useAppProfile } from '@/components/layout/AppShell';
import ConfirmModal, { type ConfirmDialogState } from '@/components/common/ConfirmModal';
import { apiRequest } from '@/lib/api';
import type {
  PeriodRecord,
  ScheduleRecord,
} from '@/types/master-data';

function toWibInput(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function formatWib(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value));
}

export default function ModuleSchedules({ moduleId }: { moduleId: string }) {
  const permissions = useAppProfile()?.permissions.jdw;
  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);
  const [periods, setPeriods] = useState<PeriodRecord[]>([]);
  const [form, setForm] = useState(EMPTY_SCHEDULE);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [now, setNow] = useState(0);

  const loadData = useCallback(async () => {
    try {
      const [scheduleData, periodData] = await Promise.all([
        apiRequest<ScheduleRecord[]>(`/schedules?id_modul=${encodeURIComponent(moduleId)}`),
        apiRequest<PeriodRecord[]>('/periods'),
      ]);
      setSchedules(scheduleData);
      setPeriods(periodData);
      setNow(Date.now());
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat data penjadwalan.',
      );
    } finally {
      setLoading(false);
    }
  }, [moduleId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<ScheduleRecord[]>(`/schedules?id_modul=${encodeURIComponent(moduleId)}`),
      apiRequest<PeriodRecord[]>('/periods'),
    ])
      .then(([scheduleData, periodData]) => {
        if (active) {
          setSchedules(scheduleData);
          setPeriods(periodData);
          setNow(Date.now());
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat data penjadwalan.',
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

  const resetForm = () => {
    setForm(EMPTY_SCHEDULE);
    setEditingId(null);
  };

  const edit = (schedule: ScheduleRecord) => {
    setEditingId(schedule.id_jadwal);
    const targetTahap = schedule.target_tahap ?? 1;
    const stages =
      Array.isArray(schedule.jadwal_tahapan) && schedule.jadwal_tahapan.length > 0
        ? schedule.jadwal_tahapan
        : [
            {
              tahap: 1,
              mulai_penilaian: toWibInput(schedule.mulai_penilaian),
              tenggat_unggah: toWibInput(schedule.tenggat_unggah),
            },
          ];
    setForm({
      id_periode: schedule.id_periode,
      tenggat_unggah: toWibInput(schedule.tenggat_unggah),
      mulai_penilaian: toWibInput(schedule.mulai_penilaian),
      target_tahap: targetTahap,
      tahap_aktif: schedule.tahap_aktif ?? 1,
      jadwal_tahapan: stages,
    });
    setSuccessMessage('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const stages = form.jadwal_tahapan ?? [];
    const targetTahap = Math.max(1, form.target_tahap ?? 1);
    const incompleteStage =
      targetTahap > 1 &&
      stages.some((s) => !s.mulai_penilaian || !s.tenggat_unggah);
    if (!form.tenggat_unggah || !form.mulai_penilaian || incompleteStage) {
      setErrorMessage('Tanggal mulai penilaian dan tenggat unggah seluruh tahap wajib diisi.');
      return;
    }
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const path = editingId ? `/schedules/${editingId}` : '/schedules';
      await apiRequest<ScheduleRecord>(path, {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify(
          editingId ? form : { ...form, id_modul: moduleId },
        ),
      });
      const message = editingId
        ? 'Jadwal modul berhasil diperbarui.'
        : 'Jadwal modul berhasil ditambahkan.';
      resetForm();
      setSuccessMessage(message);
      await loadData();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menyimpan jadwal.',
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleLock = async (schedule: ScheduleRecord) => {
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await apiRequest<ScheduleRecord>(`/schedules/${schedule.id_jadwal}/lock`, {
        method: 'PATCH',
        body: JSON.stringify({ is_locked: !schedule.is_locked }),
      });
      setSuccessMessage(
        schedule.is_locked ? 'Jadwal berhasil dibuka.' : 'Jadwal berhasil dikunci.',
      );
      await loadData();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengubah status kunci jadwal.',
      );
    }
  };

  const remove = (schedule: ScheduleRecord) => {
    setConfirmDialog({
      title: 'Hapus Jadwal Modul',
      message: `Hapus jadwal "${schedule.moduls.nama_modul}"?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmLoading(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
          await apiRequest<ScheduleRecord>(`/schedules/${schedule.id_jadwal}`, {
            method: 'DELETE',
          });
          setSuccessMessage('Jadwal modul berhasil dihapus.');
          setConfirmDialog(null);
          await loadData();
        } catch (error: unknown) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal menghapus jadwal.',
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
      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      {(permissions?.can_create || permissions?.can_edit) && (
        <section className="card">
          <h2 className="mb-4 text-base font-bold text-slate-800">
            {editingId ? 'Ubah Jadwal Modul' : 'Tambah Jadwal Modul'}
          </h2>
          {periods.length === 0 ? (
            <p className="notice">
              Buat periode pengawasan terlebih dahulu sebelum menyusun jadwal.
            </p>
          ) : (
            <form className="form-grid" onSubmit={submit}>
              {(() => {
                const otherSchedules = schedules.filter((s) => s.id_jadwal !== editingId);
                const usedPeriodIds = otherSchedules.map((s) => s.id_periode);
                const occupiedRanges: OccupiedDateRange[] = [];
                for (const s of otherSchedules) {
                  const stageList =
                    Array.isArray(s.jadwal_tahapan) && s.jadwal_tahapan.length > 0
                      ? s.jadwal_tahapan
                      : [
                          {
                            tahap: 1,
                            mulai_penilaian: toWibInput(s.mulai_penilaian),
                            tenggat_unggah: toWibInput(s.tenggat_unggah),
                          },
                        ];
                  for (const st of stageList) {
                    const start = st.mulai_penilaian.slice(0, 10);
                    const end = st.tenggat_unggah.slice(0, 10);
                    if (start && end) {
                      occupiedRanges.push({
                        start,
                        end,
                        label: `Terjadwal: ${s.periodes.nama_periode} (Tahap ${st.tahap})`,
                      });
                    }
                  }
                }
                return (
                  <ScheduleFields
                    key={editingId ?? 'new'}
                    form={form}
                    periods={periods}
                    onChange={setForm}
                    occupiedRanges={occupiedRanges}
                    usedPeriodIds={usedPeriodIds}
                  />
                );
              })()}
              <div className="flex flex-wrap gap-2">
                <button
                  className="btn"
                  disabled={saving || (editingId ? !permissions?.can_edit : !permissions?.can_create)}
                  type="submit"
                >
                  {editingId ? <Pencil size={15} /> : <Plus size={16} />}
                  {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah Jadwal'}
                </button>
                {editingId && (
                  <button className="btn o" onClick={resetForm} type="button">
                    <X size={15} /> Batal
                  </button>
                )}
              </div>
            </form>
          )}
        </section>
      )}

      <section className="card">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-800">Daftar Jadwal</h2>
          <span className="tag">{schedules.length} jadwal</span>
        </div>
        {loading ? (
          <p className="empty-state">Memuat jadwal...</p>
        ) : schedules.length === 0 ? (
          <p className="empty-state">Belum ada jadwal modul.</p>
        ) : (
          <>
            {/* Mobile Card Layout (tanpa geser horizontal) */}
            <div className="flex flex-col gap-3 md:hidden">
              {schedules.map((schedule) => {
                const isPastDeadline =
                  now > 0 && new Date(schedule.tenggat_unggah).getTime() < now;
                return (
                  <article
                    key={schedule.id_jadwal}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900">
                          {schedule.moduls.nama_modul}
                        </div>
                        <div className="text-xs text-slate-500">
                          {schedule.moduls.units?.nama_unit ?? '-'}
                        </div>
                      </div>
                      <span
                        className={`tag shrink-0 ${schedule.is_locked || isPastDeadline ? 'warn' : 'ok'}`}
                      >
                        {schedule.is_locked
                          ? 'Terkunci'
                          : isPastDeadline
                            ? 'Tenggat terlewati'
                            : 'Terbuka'}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <span className="tag">
                        {schedule.periodes.nama_periode} · {schedule.periodes.siklus}{' '}
                        {schedule.periodes.tahun}
                      </span>
                      <span className="tag ok">
                        Tahap {schedule.tahap_aktif ?? 1} / {schedule.target_tahap ?? 1}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-200/80 bg-white p-2.5 text-xs">
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500">
                          Mulai Penilaian
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-800">
                          {formatWib(schedule.mulai_penilaian)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500">
                          Tenggat Unggah
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-800">
                          {formatWib(schedule.tenggat_unggah)}
                        </div>
                      </div>
                    </div>

                    {(permissions?.can_edit || permissions?.can_delete) && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {permissions.can_edit && (
                          <>
                            <button
                              className="btn o min-h-8 px-2.5 py-1 text-xs"
                              onClick={() => edit(schedule)}
                              type="button"
                            >
                              <Pencil size={13} /> Ubah
                            </button>
                            <button
                              className="btn o min-h-8 px-2.5 py-1 text-xs"
                              onClick={() => void toggleLock(schedule)}
                              type="button"
                            >
                              {schedule.is_locked ? (
                                <UnlockKeyhole size={13} />
                              ) : (
                                <LockKeyhole size={13} />
                              )}
                              {schedule.is_locked ? 'Buka' : 'Kunci'}
                            </button>
                          </>
                        )}
                        {permissions.can_delete && (
                          <button
                            className="btn danger min-h-8 px-2.5 py-1 text-xs"
                            onClick={() => void remove(schedule)}
                            type="button"
                          >
                            <Trash2 size={13} /> Hapus
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Desktop Table Layout */}
            <div className="table-wrap hidden md:block">
              <table className="data-table">
              <thead>
                <tr>
                  <th>Modul / Unit PIC</th>
                  <th>Periode</th>
                  <th>Tahap</th>
                  <th>Tenggat Unggah</th>
                  <th>Mulai Penilaian</th>
                  <th>Status</th>
                  {(permissions?.can_edit || permissions?.can_delete) && <th>Tindakan</th>}
                </tr>
              </thead>
              <tbody>
                {schedules.map((schedule) => {
                  const isPastDeadline =
                    now > 0 && new Date(schedule.tenggat_unggah).getTime() < now;
                  return (
                    <tr key={schedule.id_jadwal}>
                      <td>
                        <strong>{schedule.moduls.nama_modul}</strong>
                        <small className="block text-slate-500">
                          {schedule.moduls.units?.nama_unit ?? '-'}
                        </small>
                      </td>
                      <td>
                        {schedule.periodes.nama_periode}
                        <small className="block text-slate-500">
                          {schedule.periodes.siklus} {schedule.periodes.tahun}
                        </small>
                      </td>
                      <td>
                        <span className="tag ok">
                          Tahap {schedule.tahap_aktif ?? 1} / {schedule.target_tahap ?? 1}
                        </span>
                      </td>
                      <td>{formatWib(schedule.tenggat_unggah)}</td>
                      <td>{formatWib(schedule.mulai_penilaian)}</td>
                      <td>
                        <span className={`tag${schedule.is_locked || isPastDeadline ? ' warn' : ' ok'}`}>
                          {schedule.is_locked ? 'Terkunci' : isPastDeadline ? 'Tenggat terlewati' : 'Terbuka'}
                        </span>
                      </td>
                      {(permissions?.can_edit || permissions?.can_delete) && (
                        <td>
                          <div className="flex flex-wrap gap-2">
                            {permissions.can_edit && (
                              <>
                                <button
                                  className="btn o min-h-8 px-2 py-1 text-xs"
                                  onClick={() => edit(schedule)}
                                  type="button"
                                >
                                  <Pencil size={14} /> Ubah
                                </button>
                                <button
                                  className="btn o min-h-8 px-2 py-1 text-xs"
                                  onClick={() => void toggleLock(schedule)}
                                  type="button"
                                >
                                  {schedule.is_locked ? <UnlockKeyhole size={14} /> : <LockKeyhole size={14} />}
                                  {schedule.is_locked ? 'Buka' : 'Kunci'}
                                </button>
                              </>
                            )}
                            {permissions.can_delete && (
                              <button
                                className="btn danger min-h-8 px-2 py-1 text-xs"
                                onClick={() => void remove(schedule)}
                                type="button"
                              >
                                <Trash2 size={14} /> Hapus
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      <ConfirmModal
        dialog={confirmDialog}
        loading={confirmLoading}
        onClose={() => setConfirmDialog(null)}
      />
    </div>
  );
}

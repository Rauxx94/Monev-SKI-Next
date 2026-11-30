'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { LockKeyhole, Pencil, Plus, Trash2, UnlockKeyhole, X } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import { useAppProfile } from '@/components/layout/AppShell';
import LargeDatePicker from '@/components/schedules/LargeDatePicker';
import { apiRequest } from '@/lib/api';
import type {
  PeriodRecord,
  ScheduleModuleOption,
  ScheduleRecord,
} from '@/types/master-data';

interface ScheduleForm {
  id_periode: string;
  id_modul: string;
  tenggat_unggah: string;
  mulai_penilaian: string;
}

const EMPTY_FORM: ScheduleForm = {
  id_periode: '',
  id_modul: '',
  tenggat_unggah: '',
  mulai_penilaian: '',
};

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

export default function SchedulesPage() {
  const permissions = useAppProfile()?.permissions.jdw;
  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);
  const [periods, setPeriods] = useState<PeriodRecord[]>([]);
  const [modules, setModules] = useState<ScheduleModuleOption[]>([]);
  const [form, setForm] = useState<ScheduleForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [now, setNow] = useState(0);

  const loadData = useCallback(async () => {
    try {
      const [scheduleData, periodData, moduleData] = await Promise.all([
        apiRequest<ScheduleRecord[]>('/schedules'),
        apiRequest<PeriodRecord[]>('/periods'),
        apiRequest<ScheduleModuleOption[]>('/schedules/reference/modules'),
      ]);
      setSchedules(scheduleData);
      setPeriods(periodData);
      setModules(moduleData);
      setNow(Date.now());
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat data penjadwalan.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<ScheduleRecord[]>('/schedules'),
      apiRequest<PeriodRecord[]>('/periods'),
      apiRequest<ScheduleModuleOption[]>('/schedules/reference/modules'),
    ])
      .then(([scheduleData, periodData, moduleData]) => {
        if (active) {
          setSchedules(scheduleData);
          setPeriods(periodData);
          setModules(moduleData);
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
  }, []);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const edit = (schedule: ScheduleRecord) => {
    setEditingId(schedule.id_jadwal);
    setForm({
      id_periode: schedule.id_periode,
      id_modul: schedule.id_modul,
      tenggat_unggah: toWibInput(schedule.tenggat_unggah),
      mulai_penilaian: toWibInput(schedule.mulai_penilaian),
    });
    setSuccessMessage('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.tenggat_unggah || !form.mulai_penilaian) {
      setErrorMessage('Tanggal tenggat unggah dan mulai penilaian wajib dipilih.');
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
          editingId
            ? {
              id_periode: form.id_periode,
              tenggat_unggah: form.tenggat_unggah,
              mulai_penilaian: form.mulai_penilaian,
            }
            : form,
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

  const remove = async (schedule: ScheduleRecord) => {
    if (!window.confirm(`Hapus jadwal "${schedule.moduls.nama_modul}"?`)) return;
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await apiRequest<ScheduleRecord>(`/schedules/${schedule.id_jadwal}`, {
        method: 'DELETE',
      });
      setSuccessMessage('Jadwal modul berhasil dihapus.');
      await loadData();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menghapus jadwal.',
      );
    }
  };

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>Penjadwalan Modul</h1>
          <p>Atur periode, tenggat unggah, mulai penilaian, dan status penguncian.</p>
        </div>
        <BackButton />
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      {(permissions?.can_create || permissions?.can_edit) && (
        <section className="card">
          <h2 className="mb-4 text-base font-bold text-slate-800">
            {editingId ? 'Ubah Jadwal Modul' : 'Tambah Jadwal Modul'}
          </h2>
          {periods.length === 0 || modules.length === 0 ? (
            <p className="notice">
              Buat periode pengawasan dan modul terlebih dahulu sebelum menyusun jadwal.
            </p>
          ) : (
            <form className="form-grid" onSubmit={submit}>
              <div className="field">
                <label htmlFor="schedule-period">Periode</label>
                <select
                  id="schedule-period"
                  required
                  value={form.id_periode}
                  onChange={(event) => setForm({ ...form, id_periode: event.target.value })}
                >
                  <option value="">Pilih periode</option>
                  {periods.map((period) => (
                    <option key={period.id_periode} value={period.id_periode}>
                      {period.nama_periode} · {period.siklus} {period.tahun}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="schedule-module">Modul</label>
                <select
                  disabled={Boolean(editingId)}
                  id="schedule-module"
                  required
                  value={form.id_modul}
                  onChange={(event) => setForm({ ...form, id_modul: event.target.value })}
                >
                  <option value="">Pilih modul</option>
                  {modules.map((module) => (
                    <option key={module.id_modul} value={module.id_modul}>
                      {module.nama_modul}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="schedule-deadline">Tanggal Tenggat Unggah</label>
                <LargeDatePicker
                  id="schedule-deadline"
                  value={form.tenggat_unggah}
                  onChange={(next) =>
                    setForm({ ...form, tenggat_unggah: next })
                  }
                  placeholder="Pilih tanggal "
                />
              </div>
              <div className="field">
                <label htmlFor="schedule-assessment">Tanggal Mulai Penilaian</label>
                <LargeDatePicker
                  id="schedule-assessment"
                  value={form.mulai_penilaian}
                  onChange={(next) =>
                    setForm({ ...form, mulai_penilaian: next })
                  }
                  placeholder="Pilih tanggal "
                />
              </div>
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
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Modul / Unit PIC</th>
                  <th>Periode</th>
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
        )}
      </section>
    </div>
  );
}

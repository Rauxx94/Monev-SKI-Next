'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import BackButton from '@/components/common/BackButton';
import ConfirmModal, { type ConfirmDialogState } from '@/components/common/ConfirmModal';
import { useAppProfile } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import type { UnitRecord } from '@/types/master-data';

export default function UnitsPage() {
  const { tr } = useLang();
  const profile = useAppProfile();
  const permissions = profile?.permissions.usr;
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadUnits = useCallback(async () => {
    try {
      setUnits(await apiRequest<UnitRecord[]>('/units'));
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat data unit kerja.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<UnitRecord[]>('/units')
      .then((data) => {
        if (active) setUnits(data);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat data unit kerja.',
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
    setEditingId(null);
    setSuccessMessage('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const path = editingId ? `/units/${editingId}` : '/units';
      await apiRequest<UnitRecord>(path, {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify({ nama_unit: name.trim() }),
      });
      const message =
        editingId ? 'Unit kerja berhasil diperbarui.' : 'Unit kerja berhasil ditambahkan.';
      resetForm();
      setSuccessMessage(message);
      await loadUnits();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menyimpan unit kerja.',
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = (unit: UnitRecord) => {
    setConfirmDialog({
      title: 'Hapus Unit Kerja',
      message: `Hapus unit kerja "${unit.nama_unit}"?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmLoading(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
          await apiRequest<UnitRecord>(`/units/${unit.id_unit}`, { method: 'DELETE' });
          setSuccessMessage('Unit kerja berhasil dihapus.');
          setConfirmDialog(null);
          await loadUnits();
        } catch (error: unknown) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal menghapus unit kerja.',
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
          <h1>{tr('Unit Kerja', 'Work Units')}</h1>
          <p>{tr('Pengelolaan master unit kerja/departemen BBPK Jakarta.', 'Manage BBPK Jakarta work units and departments.')}</p>
        </div>
        <BackButton />
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      {(permissions?.can_create || permissions?.can_edit) && (
        <section className="card">
          <h2 className="mb-4 text-base font-bold text-slate-800">
            {editingId ? tr('Ubah Unit Kerja', 'Edit Work Unit') : tr('Tambah Unit Kerja', 'Add Work Unit')}
          </h2>
          <form className="form-grid" onSubmit={submit}>
            <div className="field">
              <label htmlFor="unit-name">{tr('Nama unit kerja', 'Work unit name')}</label>
              <input
                id="unit-name"
                maxLength={100}
                minLength={2}
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                className="btn"
                disabled={saving || (editingId ? !permissions?.can_edit : !permissions?.can_create)}
                type="submit"
              >
                {editingId ? <Pencil size={15} /> : <Plus size={16} />}
                {saving
                  ? tr('Menyimpan...', 'Saving...')
                  : editingId
                    ? tr('Simpan Perubahan', 'Save Changes')
                    : tr('Tambah Unit', 'Add Unit')}
              </button>
              {editingId && (
                <button className="btn o" onClick={resetForm} type="button">
                  <X size={15} />
                  {tr('Batal', 'Cancel')}
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      <section className="card">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-800">{tr('Daftar Unit Kerja', 'Work Unit List')}</h2>
          <span className="tag">{units.length} {tr('unit', 'units')}</span>
        </div>
        {loading ? (
          <p className="empty-state">{tr('Memuat daftar unit kerja...', 'Loading work units...')}</p>
        ) : units.length === 0 ? (
          <p className="empty-state">{tr('Belum ada data unit kerja.', 'No work unit data yet.')}</p>
        ) : (
          <>
            <div className="flex flex-col gap-2.5 md:hidden">
              {units.map((unit) => (
                <div
                  key={unit.id_unit}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <span className="min-w-0 flex-1 font-semibold text-slate-800">
                    {unit.nama_unit}
                  </span>
                  <div className="flex shrink-0 gap-1.5">
                    {permissions?.can_edit && (
                      <button
                        aria-label={`Ubah ${unit.nama_unit}`}
                        className="btn warn-o min-h-8 px-2.5 py-1 text-xs"
                        onClick={() => {
                          setName(unit.nama_unit);
                          setEditingId(unit.id_unit);
                          setSuccessMessage('');
                        }}
                        type="button"
                      >
                        <Pencil size={14} />
                        Ubah
                      </button>
                    )}
                    {permissions?.can_delete && (
                      <button
                        aria-label={`Hapus ${unit.nama_unit}`}
                        className="btn danger min-h-8 px-2.5 py-1 text-xs"
                        onClick={() => void remove(unit)}
                        type="button"
                      >
                        <Trash2 size={14} />
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="table-wrap hidden md:block">
              <table className="data-table">
              <thead>
                <tr>
                  <th>Nama Unit</th>
                  <th className="w-40">Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {units.map((unit) => (
                  <tr key={unit.id_unit}>
                    <td className="font-semibold text-slate-700">{unit.nama_unit}</td>
                    <td>
                      <div className="flex gap-2">
                        {permissions?.can_edit && (
                          <button
                            aria-label={`Ubah ${unit.nama_unit}`}
                            className="btn warn-o min-h-8 px-2 py-1 text-xs"
                            onClick={() => {
                              setName(unit.nama_unit);
                              setEditingId(unit.id_unit);
                              setSuccessMessage('');
                            }}
                            type="button"
                          >
                            <Pencil size={14} />
                            Ubah
                          </button>
                        )}
                        {permissions?.can_delete && (
                          <button
                            aria-label={`Hapus ${unit.nama_unit}`}
                            className="btn danger min-h-8 px-2 py-1 text-xs"
                            onClick={() => void remove(unit)}
                            type="button"
                          >
                            <Trash2 size={14} />
                            Hapus
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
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

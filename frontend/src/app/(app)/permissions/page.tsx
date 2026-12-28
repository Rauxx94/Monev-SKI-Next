'use client';

import { useEffect, useState } from 'react';
import BackButton from '@/components/common/BackButton';
import { useAppProfile } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { useLang } from '@/lib/i18n';

interface RoleOption {
  id_role: string;
  nama_role: string;
}

interface RolePermissionRow {
  id_permission: string;
  id_role: string;
  menu_fitur: string;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_download: boolean;
  can_approve: boolean;
}

interface PermissionsMatrixResponse {
  roles: RoleOption[];
  permissions: RolePermissionRow[];
}

const FEATURES = [
  { k: 'dash', n: 'Dashboard Statistik' },
  { k: 'mod', n: 'Master Modul & Template' },
  { k: 'jdw', n: 'Penjadwalan & Periode' },
  { k: 'upl', n: 'Upload Berkas Eviden' },
  { k: 'mon', n: 'Monitoring Upload Satker' },
  { k: 'rep', n: 'Repositori Eviden & Berkas' },
  { k: 'rev', n: 'Reviu & Persetujuan SKI (Review & Approval)' },
  { k: 'apm', n: 'Approval Pimpinan (Kepala BBPK)' },
  { k: 'exp', n: 'Ekspor Laporan Akhir' },
  { k: 'aud', n: 'Audit Trail Sistem' },
  { k: 'usr', n: 'Pengguna & Peran' },
  { k: 'hak', n: 'Hak Akses Matriks RBAC' },
] as const;

const ACTIONS = [
  { key: 'can_view', label: 'Lihat' },
  { key: 'can_create', label: 'Tambah' },
  { key: 'can_edit', label: 'Ubah' },
  { key: 'can_delete', label: 'Hapus' },
  { key: 'can_download', label: 'Unduh' },
  { key: 'can_approve', label: 'Setujui' },
] as const;

export default function PermissionsPage() {
  const { tr } = useLang();
  const canEdit = Boolean(useAppProfile()?.permissions.hak.can_edit);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [permissions, setPermissions] = useState<RolePermissionRow[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState('role-ket');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<PermissionsMatrixResponse>('/permissions')
      .then((res) => {
        if (!active) return;
        setRoles(res.roles);
        setPermissions(res.permissions);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat matriks hak akses.',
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

  const getFlag = (
    menu: string,
    action: (typeof ACTIONS)[number]['key'],
  ): boolean => {
    const row = permissions.find(
      (p) => p.id_role === selectedRoleId && p.menu_fitur === menu,
    );
    return row ? Boolean(row[action]) : false;
  };

  const togglePermission = async (
    menu: string,
    action: (typeof ACTIONS)[number]['key'],
    nextVal: boolean,
  ) => {
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await apiRequest(`/permissions/${selectedRoleId}/${menu}`, {
        method: 'PATCH',
        body: JSON.stringify({ action, value: nextVal }),
      });

      setPermissions((prev) => {
        const idx = prev.findIndex(
          (p) => p.id_role === selectedRoleId && p.menu_fitur === menu,
        );
        if (idx === -1) {
          return [
            ...prev,
            {
              id_permission: `${selectedRoleId}-${menu}`,
              id_role: selectedRoleId,
              menu_fitur: menu,
              can_view: action === 'can_view' ? nextVal : false,
              can_create: action === 'can_create' ? nextVal : false,
              can_edit: action === 'can_edit' ? nextVal : false,
              can_delete: action === 'can_delete' ? nextVal : false,
              can_download: action === 'can_download' ? nextVal : false,
              can_approve: action === 'can_approve' ? nextVal : false,
            },
          ];
        }
        const copy = [...prev];
        copy[idx] = { ...copy[idx], [action]: nextVal };
        return copy;
      });
      setSuccessMessage('Perubahan hak akses RBAC berhasil disimpan.');
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memperbarui hak akses.',
      );
    }
  };

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>{tr('Matriks Hak Akses (RBAC)', 'Access Rights Matrix (RBAC)')}</h1>
          <p>{tr('Konfigurasi izin Lihat, Tambah, Ubah, Hapus, Unduh, dan Setujui per peran sistem.', 'Configure View, Create, Edit, Delete, Download, and Approve permissions per system role.')}</p>
        </div>
        <BackButton />
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      <section className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <label htmlFor="sel-hak-role" style={{ fontSize: 12.5, fontWeight: 700, color: '#075e57' }}>
          {tr('PILIH PERAN PEGAWAI YANG DIKELOLA HAK AKSESNYA:', 'SELECT EMPLOYEE ROLE TO CONFIGURE PERMISSIONS:')}
        </label>
        <select
          id="sel-hak-role"
          className="rev-select"
          style={{ width: 'min(100%, 280px)', fontWeight: 700 }}
          value={selectedRoleId}
          onChange={(e) => setSelectedRoleId(e.target.value)}
        >
          {roles.map((r) => (
            <option key={r.id_role} value={r.id_role}>
              {r.nama_role} ({r.id_role})
            </option>
          ))}
        </select>
      </section>

      <section className="card">
        {loading ? (
          <p className="empty-state">Memuat matriks hak akses...</p>
        ) : (
          <>
            <div className="flex flex-col gap-3 md:hidden">
              {FEATURES.map((f) => (
                <div
                  key={f.k}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="text-sm font-bold text-slate-900">
                    {f.n}{' '}
                    <span className="text-xs font-normal text-slate-400">({f.k})</span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {ACTIONS.map((a) => {
                      const checked =
                        selectedRoleId === 'role-adm' ? true : getFlag(f.k, a.key);
                      const disabled = !canEdit || selectedRoleId === 'role-adm';
                      return (
                        <label
                          key={a.key}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium ${
                            disabled
                              ? 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400'
                              : 'cursor-pointer border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <span>{a.label}</span>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={(e) =>
                              void togglePermission(f.k, a.key, e.target.checked)
                            }
                            className="h-4 w-4 accent-[#0f766e]"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="table-wrap permission-matrix hidden md:block">
              <table className="data-table">
              <thead>
                <tr>
                  <th>Fitur Sistem</th>
                  {ACTIONS.map((a) => (
                    <th key={a.key} style={{ textAlign: 'center' }}>
                      {a.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FEATURES.map((f) => (
                  <tr key={f.k}>
                    <td>
                      <strong>{f.n}</strong>{' '}
                      <span style={{ fontSize: 11, color: '#64748b' }}>({f.k})</span>
                    </td>
                    {ACTIONS.map((a) => {
                      const checked =
                        selectedRoleId === 'role-adm' ? true : getFlag(f.k, a.key);
                      const disabled = !canEdit || selectedRoleId === 'role-adm';
                      return (
                        <td key={a.key} style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={(e) =>
                              void togglePermission(f.k, a.key, e.target.checked)
                            }
                            style={{ width: 16, height: 16, cursor: disabled ? 'not-allowed' : 'pointer' }}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
    </div>
  );
}

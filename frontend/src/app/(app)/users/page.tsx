'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ChevronLeft, Plus, Search } from 'lucide-react';
import { useAppProfile } from '@/components/layout/AppShell';
import ConfirmModal, { type ConfirmDialogState } from '@/components/common/ConfirmModal';
import { apiRequest } from '@/lib/api';
import { useLang } from '@/lib/i18n';

interface UserListItem {
  id_user: string;
  nip_username: string;
  nama_lengkap: string;
  id_role: string;
  nama_role: string;
  id_unit: string | null;
  nama_unit: string | null;
  status_aktif: boolean;
}

interface UsersResponse {
  users: UserListItem[];
  roles: Array<{ id_role: string; nama_role: string }>;
  units: Array<{ id_unit: string; nama_unit: string }>;
}

export default function UsersPage() {
  const { tr } = useLang();
  const perms = useAppProfile()?.permissions.usr;
  const canCreate = Boolean(perms?.can_create);
  const canEdit = Boolean(perms?.can_edit);
  const canDelete = Boolean(perms?.can_delete);

  const [data, setData] = useState<UsersResponse>({
    users: [],
    roles: [],
    units: [],
  });
  const [subView, setSubView] = useState<'list' | 'add' | 'edit'>('list');
  const [editUserId, setEditUserId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const [namaLengkap, setNamaLengkap] = useState('');
  const [nipUsername, setNipUsername] = useState('');
  const [password, setPassword] = useState('password123');
  const [idRole, setIdRole] = useState('role-pic');
  const [idUnit, setIdUnit] = useState('');
  const [statusAktif, setStatusAktif] = useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadUsers = useCallback(async () => {
    try {
      const res = await apiRequest<UsersResponse>('/users');
      setData(res);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal memuat daftar pengguna.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<UsersResponse>('/users')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal memuat daftar pengguna.',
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

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.users.filter((u) => {
      if (roleFilter !== 'all' && u.id_role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.nama_lengkap.toLowerCase().includes(q) ||
        u.nip_username.toLowerCase().includes(q) ||
        (u.nama_unit ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.users, roleFilter, searchQuery]);

  const openAddForm = () => {
    setEditUserId(null);
    setNamaLengkap('');
    setNipUsername('');
    setPassword('password123');
    setIdRole('role-pic');
    setIdUnit(data.units[0]?.id_unit ?? '');
    setStatusAktif(true);
    setErrorMessage('');
    setSubView('add');
  };

  const openEditForm = (u: UserListItem) => {
    setEditUserId(u.id_user);
    setNamaLengkap(u.nama_lengkap);
    setNipUsername(u.nip_username);
    setPassword('');
    setIdRole(u.id_role);
    setIdUnit(u.id_unit ?? '');
    setStatusAktif(u.status_aktif);
    setErrorMessage('');
    setSubView('edit');
  };

  const handleSubmitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      if (subView === 'add') {
        await apiRequest('/users', {
          method: 'POST',
          body: JSON.stringify({
            nama_lengkap: namaLengkap.trim(),
            nip_username: nipUsername.trim(),
            password,
            id_role: idRole,
            id_unit: idRole === 'role-pic' ? idUnit || null : null,
            status_aktif: statusAktif,
          }),
        });
        setSuccessMessage('Akun pegawai baru berhasil didaftarkan.');
      } else if (editUserId) {
        await apiRequest(`/users/${editUserId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            nama_lengkap: namaLengkap.trim(),
            nip_username: nipUsername.trim(),
            id_role: idRole,
            id_unit: idRole === 'role-pic' ? idUnit || null : null,
            status_aktif: statusAktif,
            ...(password.trim() ? { password: password.trim() } : {}),
          }),
        });
        setSuccessMessage('Data akun pegawai berhasil diperbarui.');
      }
      setSubView('list');
      await loadUsers();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal menyimpan data pengguna.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (u: UserListItem) => {
    setErrorMessage('');
    setSuccessMessage('');
    try {
      await apiRequest(`/users/${u.id_user}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status_aktif: !u.status_aktif }),
      });
      setSuccessMessage(
        `Status akun "${u.nama_lengkap}" diubah menjadi ${!u.status_aktif ? 'Aktif' : 'Nonaktif'}.`,
      );
      await loadUsers();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengubah status akun.',
      );
    }
  };

  const handleDeleteUser = (u: UserListItem) => {
    setConfirmDialog({
      title: 'Hapus / Nonaktifkan Akun',
      message: `Hapus / nonaktifkan akun "${u.nama_lengkap}"?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmLoading(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
          const res = await apiRequest<{ message: string }>(`/users/${u.id_user}`, {
            method: 'DELETE',
          });
          setSuccessMessage(res.message);
          setConfirmDialog(null);
          await loadUsers();
        } catch (error: unknown) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Gagal menghapus akun.',
          );
          setConfirmDialog(null);
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  if (subView === 'add' || subView === 'edit') {
    return (
      <div className="page-stack">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button type="button" className="btn o sm" onClick={() => setSubView('list')}>
            <ChevronLeft size={15} /> Kembali ke Daftar Pegawai
          </button>
          <span className="tag">
            {subView === 'add' ? 'Pendaftaran Akun Baru' : 'Pembaruan Data Pegawai'}
          </span>
        </div>

        {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}

        <section className="card">
          <h2 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 800, color: '#075e57' }}>
            {subView === 'add' ? 'Daftarkan Akun Pegawai Baru' : 'Perbarui Akun Pegawai'}
          </h2>
          <form onSubmit={handleSubmitForm} className="page-stack">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="usr-nama">Nama Lengkap &amp; Gelar</label>
                <input
                  id="usr-nama"
                  type="text"
                  required
                  value={namaLengkap}
                  onChange={(e) => setNamaLengkap(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="usr-nip">NIP / Username Login</label>
                <input
                  id="usr-nip"
                  type="text"
                  required
                  value={nipUsername}
                  onChange={(e) => setNipUsername(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="usr-pass">
                  {subView === 'add' ? 'Kata Sandi' : 'Kata Sandi Baru (Opsional)'}
                </label>
                <input
                  id="usr-pass"
                  type="text"
                  required={subView === 'add'}
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={subView === 'edit' ? 'Kosongkan jika tidak diubah' : ''}
                />
              </div>
              <div className="field">
                <label htmlFor="usr-role">Peran Pengawasan Sistem</label>
                <select
                  id="usr-role"
                  value={idRole}
                  onChange={(e) => setIdRole(e.target.value)}
                >
                  {data.roles.map((r) => (
                    <option key={r.id_role} value={r.id_role}>
                      {r.nama_role}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="usr-unit">Unit Kerja Penempatan (Wajib untuk PIC)</label>
                <select
                  id="usr-unit"
                  value={idUnit}
                  disabled={idRole !== 'role-pic'}
                  required={idRole === 'role-pic'}
                  onChange={(e) => setIdUnit(e.target.value)}
                >
                  <option value="">
                    {idRole === 'role-pic'
                      ? '-- Pilih Unit Kerja PIC --'
                      : 'Tidak terikat unit khusus'}
                  </option>
                  {data.units.map((un) => (
                    <option key={un.id_unit} value={un.id_unit}>
                      {un.nama_unit}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="usr-status">Status Akun</label>
                <select
                  id="usr-status"
                  value={statusAktif ? '1' : '0'}
                  onChange={(e) => setStatusAktif(e.target.value === '1')}
                >
                  <option value="1">Aktif</option>
                  <option value="0">Nonaktif</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn" disabled={saving} type="submit">
                {saving
                  ? 'Menyimpan...'
                  : subView === 'add'
                    ? 'Daftarkan Pegawai'
                    : 'Simpan Perubahan'}
              </button>
              <button
                type="button"
                className="btn o"
                onClick={() => setSubView('list')}
              >
                Batal
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <header className="hero">
        <div>
          <h1>{tr('Pengguna & Peran', 'Users & Roles')}</h1>
          <p>{tr('Kelola akun pegawai, peran akses, penempatan unit kerja PIC, dan status aktif.', 'Manage employee accounts, access roles, PIC work unit assignment, and active status.')}</p>
        </div>
        {canCreate && (
          <button type="button" className="btn" onClick={openAddForm}>
            <Plus size={16} /> {tr('Tambah Pegawai', 'Add Employee')}
          </button>
        )}
      </header>

      {errorMessage && <p className="notice" role="alert">{errorMessage}</p>}
      {successMessage && <p className="tag ok" role="status">{successMessage}</p>}

      <div className="rev-toolbar filter-toolbar">
        <div className="rev-search-box">
          <Search size={15} color="#94a3b8" />
          <input
            type="text"
            placeholder={tr('Cari nama, NIP/nama pengguna, atau unit...', 'Search name, NIP/username, or unit...')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <select
          className="rev-select"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="all">{tr('Semua Peran', 'All Roles')}</option>
          {data.roles.map((r) => (
            <option key={r.id_role} value={r.id_role}>
              {r.nama_role}
            </option>
          ))}
        </select>
      </div>

      <section className="card">
        {loading ? (
          <p className="empty-state">Memuat daftar pengguna...</p>
        ) : filteredUsers.length === 0 ? (
          <p className="empty-state">Tidak ada pengguna ditemukan.</p>
        ) : (
          <>
            <div className="flex flex-col gap-3 md:hidden">
              {filteredUsers.map((u) => (
                <div
                  key={u.id_user}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900">{u.nama_lengkap}</div>
                      <code className="text-xs text-slate-500">{u.nip_username}</code>
                    </div>
                    <span className={`tag shrink-0 ${u.status_aktif ? 'ok' : 'warn'}`}>
                      {u.status_aktif ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="tag">{u.nama_role}</span>
                    <span>{u.nama_unit ?? '-'}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                    {canEdit && (
                      <button
                        type="button"
                        className="btn warn-o sm flex-1 justify-center"
                        onClick={() => openEditForm(u)}
                      >
                        Ubah
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        className={`btn sm flex-1 justify-center ${u.status_aktif ? 'warn-o' : 'o'}`}
                        onClick={() => void handleToggleStatus(u)}
                      >
                        {u.status_aktif ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        className="btn danger sm"
                        onClick={() => void handleDeleteUser(u)}
                      >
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
                  <th>Nama Lengkap</th>
                  <th>NIP / Username</th>
                  <th>Peran</th>
                  <th>Unit Kerja</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u.id_user}>
                    <td><strong>{u.nama_lengkap}</strong></td>
                    <td><code>{u.nip_username}</code></td>
                    <td><span className="tag">{u.nama_role}</span></td>
                    <td>{u.nama_unit ?? '-'}</td>
                    <td>
                      <span className={`tag ${u.status_aktif ? 'ok' : 'warn'}`}>
                        {u.status_aktif ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {canEdit && (
                          <button
                            type="button"
                            className="btn warn-o sm"
                            onClick={() => openEditForm(u)}
                          >
                            Ubah
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            className={`btn sm ${u.status_aktif ? 'warn-o' : 'o'}`}
                            onClick={() => void handleToggleStatus(u)}
                          >
                            {u.status_aktif ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            className="btn danger sm"
                            onClick={() => void handleDeleteUser(u)}
                          >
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

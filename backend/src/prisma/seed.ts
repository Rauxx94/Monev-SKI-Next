import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import {
  ROLE_PERMISSION_MENU_KEYS,
  type PermissionFlags,
  type RolePermissionMenuKey,
} from '../auth/permissions';

const prisma = new PrismaClient();

const roles = [
  { id_role: 'role-adm', nama_role: 'Admin' },
  { id_role: 'role-pic', nama_role: 'PIC' },
  { id_role: 'role-ang', nama_role: 'Anggota SKI' },
  { id_role: 'role-ket', nama_role: 'Ketua SKI' },
  { id_role: 'role-pim', nama_role: 'Pimpinan' },
  { id_role: 'role-itj', nama_role: 'Itjen' },
];

const noPermission: PermissionFlags = {
  can_view: false,
  can_create: false,
  can_edit: false,
  can_delete: false,
  can_download: false,
  can_approve: false,
};

const viewOnly: PermissionFlags = {
  ...noPermission,
  can_view: true,
};

const createEditDelete: PermissionFlags = {
  ...viewOnly,
  can_create: true,
  can_edit: true,
  can_delete: true,
};

const permissionMatrix: Partial<
  Record<string, Partial<Record<RolePermissionMenuKey, PermissionFlags>>>
> = {
  'role-pic': {
    dash: viewOnly,
    upl: { ...createEditDelete, can_download: true },
  },
  'role-ang': {
    dash: viewOnly,
    mod: { ...createEditDelete, can_download: true },
    upl: { ...createEditDelete, can_download: true },
    rev: { ...viewOnly, can_edit: true, can_download: true },
    aud: viewOnly,
  },
  'role-ket': {
    dash: viewOnly,
    mod: { ...createEditDelete, can_download: true },
    upl: { ...createEditDelete, can_download: true },
    jdw: createEditDelete,
    mon: { ...viewOnly, can_download: true },
    rev: { ...viewOnly, can_edit: true, can_download: true, can_approve: true },
    exp: { ...viewOnly, can_download: true },
    aud: viewOnly,
  },
  'role-pim': {
    dash: viewOnly,
    apm: { ...viewOnly, can_download: true, can_approve: true },
    exp: { ...viewOnly, can_download: true },
    aud: viewOnly,
  },
  'role-itj': {
    dash: viewOnly,
    rep: { ...viewOnly, can_download: true },
    aud: viewOnly,
  },
};

async function main() {
  for (const role of roles) {
    await prisma.roles.upsert({
      where: { id_role: role.id_role },
      update: { nama_role: role.nama_role },
      create: role,
    });
  }

  for (const role of roles) {
    for (const menu_fitur of ROLE_PERMISSION_MENU_KEYS) {
      const id_permission = `role-perm-${role.id_role}-${menu_fitur}`;
      const flags =
        role.id_role === 'role-adm'
          ? {
              can_view: true,
              can_create: true,
              can_edit: true,
              can_delete: true,
              can_download: true,
              can_approve: true,
            }
          : (permissionMatrix[role.id_role]?.[menu_fitur] ?? noPermission);

      await prisma.role_permissions.upsert({
        where: { id_permission },
        update: flags,
        create: {
          id_permission,
          id_role: role.id_role,
          menu_fitur,
          ...flags,
        },
      });
    }
  }

  // 1. Pastikan Unit Kerja Tersedia
  const unitSekretariat = await prisma.units.upsert({
    where: { id_unit: 'unit-sekretariat' },
    update: {},
    create: {
      id_unit: 'unit-sekretariat',
      nama_unit: 'Bagian Tata Usaha / Keuangan',
    },
  });

  // 2. Hash Password Default ("password123")
  const defaultPassword = await bcrypt.hash('password123', 10);

  // 3. Daftar 6 Akun Pengujian
  const dummyUsers = [
    { nip: '19850101admin', nama: 'Administrator Sistem', role: 'role-adm', unit: null },
    { nip: '19900202pic', nama: 'PIC Keuangan', role: 'role-pic', unit: unitSekretariat.id_unit },
    { nip: '19880303ang', nama: 'Anggota SKI (Reviewer)', role: 'role-ang', unit: null },
    { nip: '19750404ket', nama: 'Ketua SKI (Koordinator)', role: 'role-ket', unit: null },
    { nip: '19700505pim', nama: 'Kepala BBPK Jakarta', role: 'role-pim', unit: null },
    { nip: '19820606itj', nama: 'Auditor Itjen Kemenkes', role: 'role-itj', unit: null },
  ];

  for (const user of dummyUsers) {
    await prisma.users.upsert({
      where: { nip_username: user.nip },
      update: {},
      create: {
        id_user: randomUUID(),
        nip_username: user.nip,
        nama_lengkap: user.nama,
        password_hash: defaultPassword,
        id_role: user.role,
        id_unit: user.unit,
        status_aktif: true,
      },
    });
  }

  console.log('✅ Seeding 6 akun pengujian berhasil.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
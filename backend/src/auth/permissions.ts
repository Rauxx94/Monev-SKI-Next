export const ROLE_PERMISSION_MENU_KEYS = [
  'dash',
  'mod',
  'upl',
  'jdw',
  'mon',
  'rep',
  'rev',
  'apm',
  'exp',
  'aud',
  'usr',
  'hak',
] as const;

export type RolePermissionMenuKey = (typeof ROLE_PERMISSION_MENU_KEYS)[number];

export interface PermissionFlags {
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_download: boolean;
  can_approve: boolean;
}

export type PermissionMap = Record<RolePermissionMenuKey, PermissionFlags>;

export interface RolePermissionRecord {
  menu_fitur: string;
  can_view: boolean | null;
  can_create: boolean | null;
  can_edit: boolean | null;
  can_delete: boolean | null;
  can_download: boolean | null;
  can_approve: boolean | null;
}

const NO_PERMISSION: PermissionFlags = {
  can_view: false,
  can_create: false,
  can_edit: false,
  can_delete: false,
  can_download: false,
  can_approve: false,
};

const FULL_PERMISSION: PermissionFlags = {
  can_view: true,
  can_create: true,
  can_edit: true,
  can_delete: true,
  can_download: true,
  can_approve: true,
};

export function buildPermissionMap(
  roleId: string,
  records: RolePermissionRecord[],
): PermissionMap {
  const permissions: PermissionMap = {
    dash: { ...NO_PERMISSION },
    mod: { ...NO_PERMISSION },
    upl: { ...NO_PERMISSION },
    jdw: { ...NO_PERMISSION },
    mon: { ...NO_PERMISSION },
    rep: { ...NO_PERMISSION },
    rev: { ...NO_PERMISSION },
    apm: { ...NO_PERMISSION },
    exp: { ...NO_PERMISSION },
    aud: { ...NO_PERMISSION },
    usr: { ...NO_PERMISSION },
    hak: { ...NO_PERMISSION },
  };

  if (roleId === 'role-adm') {
    for (const menuKey of ROLE_PERMISSION_MENU_KEYS) {
      permissions[menuKey] = { ...FULL_PERMISSION };
    }
    return permissions;
  }

  for (const record of records) {
    const menuKey = ROLE_PERMISSION_MENU_KEYS.find(
      (key) => key === record.menu_fitur,
    );
    if (!menuKey) {
      continue;
    }

    permissions[menuKey] = {
      can_view: record.can_view ?? false,
      can_create: record.can_create ?? false,
      can_edit: record.can_edit ?? false,
      can_delete: record.can_delete ?? false,
      can_download: record.can_download ?? false,
      can_approve: record.can_approve ?? false,
    };
  }

  return permissions;
}

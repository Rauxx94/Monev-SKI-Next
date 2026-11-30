import { buildPermissionMap } from './permissions';

describe('buildPermissionMap', () => {
  it('grants every legacy menu permission to the configured Admin role', () => {
    const permissions = buildPermissionMap('role-adm', []);

    expect(
      Object.values(permissions).every((menu) =>
        Object.values(menu).every((allowed) => allowed),
      ),
    ).toBe(true);
    expect(permissions.jdw.can_edit).toBe(true);
  });

  it('defaults missing permissions to denied and maps stored flags', () => {
    const permissions = buildPermissionMap('role-pic', [
      {
        menu_fitur: 'upl',
        can_view: true,
        can_create: true,
        can_edit: null,
        can_delete: false,
        can_download: true,
        can_approve: false,
      },
    ]);

    expect(permissions.upl).toEqual({
      can_view: true,
      can_create: true,
      can_edit: false,
      can_delete: false,
      can_download: true,
      can_approve: false,
    });
    expect(permissions.mod.can_view).toBe(false);
  });
});

import { SetMetadata } from '@nestjs/common';
import type { RolePermissionMenuKey } from '../../auth/permissions';

export type PermissionAction =
  | 'can_view'
  | 'can_create'
  | 'can_edit'
  | 'can_delete'
  | 'can_download'
  | 'can_approve';

export interface RequiredPermission {
  menu: RolePermissionMenuKey;
  action: PermissionAction;
}

export const REQUIRED_PERMISSION_KEY = 'requiredPermission';
export const RequirePermission = (
  menu: RolePermissionMenuKey,
  action: PermissionAction,
) => SetMetadata(REQUIRED_PERMISSION_KEY, { menu, action });

import { IsBoolean, IsIn } from 'class-validator';

export const PERMISSION_ACTION_FIELDS = [
  'can_view',
  'can_create',
  'can_edit',
  'can_delete',
  'can_download',
  'can_approve',
] as const;

export type PermissionActionField = (typeof PERMISSION_ACTION_FIELDS)[number];

export class UpdatePermissionDto {
  @IsIn(PERMISSION_ACTION_FIELDS)
  action!: PermissionActionField;

  @IsBoolean()
  value!: boolean;
}

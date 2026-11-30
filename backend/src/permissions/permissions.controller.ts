import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ROLE_PERMISSION_MENU_KEYS } from '../auth/permissions';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { UpdatePermissionDto } from './dto/update-permission.dto';

const ALLOWED_MENUS = new Set<string>(ROLE_PERMISSION_MENU_KEYS);

@Controller('permissions')
export class PermissionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermission('hak', 'can_view')
  async getMatrix() {
    const [roles, rows] = await Promise.all([
      this.prisma.roles.findMany({
        select: { id_role: true, nama_role: true },
        orderBy: { nama_role: 'asc' },
      }),
      this.prisma.role_permissions.findMany(),
    ]);

    return {
      roles,
      permissions: rows.map((r) => ({
        id_permission: r.id_permission,
        id_role: r.id_role,
        menu_fitur: r.menu_fitur,
        can_view: Boolean(r.can_view),
        can_create: Boolean(r.can_create),
        can_edit: Boolean(r.can_edit),
        can_delete: Boolean(r.can_delete),
        can_download: Boolean(r.can_download),
        can_approve: Boolean(r.can_approve),
      })),
    };
  }

  @Patch(':roleId/:menu')
  @RequirePermission('hak', 'can_edit')
  async updatePermission(
    @Param('roleId') roleId: string,
    @Param('menu') menu: string,
    @Body() dto: UpdatePermissionDto,
  ) {
    if (!ALLOWED_MENUS.has(menu)) {
      throw new BadRequestException('Kode menu fitur tidak valid.');
    }

    const role = await this.prisma.roles.findUnique({
      where: { id_role: roleId },
      select: { id_role: true },
    });
    if (!role) {
      throw new NotFoundException('Peran tidak ditemukan.');
    }

    const existing = await this.prisma.role_permissions.findFirst({
      where: { id_role: roleId, menu_fitur: menu },
    });

    if (existing) {
      return this.prisma.role_permissions.update({
        where: { id_permission: existing.id_permission },
        data: { [dto.action]: dto.value },
      });
    }

    return this.prisma.role_permissions.create({
      data: {
        id_permission: randomUUID(),
        id_role: roleId,
        menu_fitur: menu,
        [dto.action]: dto.value,
      },
    });
  }
}

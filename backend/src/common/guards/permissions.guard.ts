import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import {
  REQUIRED_PERMISSION_KEY,
  type RequiredPermission,
} from '../decorators/require-permission.decorator';

interface AuthenticatedRequest extends Request {
  user?: {
    id_role: string;
  };
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermission = this.reflector.getAllAndOverride<
      RequiredPermission | undefined
    >(REQUIRED_PERMISSION_KEY, [context.getHandler(), context.getClass()]);

    if (!requiredPermission) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('Sesi pengguna tidak tersedia.');
    }

    if (user.id_role === 'role-adm') {
      return true;
    }

    const permission = await this.prisma.role_permissions.findFirst({
      where: {
        id_role: user.id_role,
        menu_fitur: requiredPermission.menu,
      },
      select: { [requiredPermission.action]: true },
    });

    if (!permission || permission[requiredPermission.action] !== true) {
      throw new ForbiddenException('Anda tidak memiliki izin untuk tindakan ini.');
    }

    return true;
  }
}

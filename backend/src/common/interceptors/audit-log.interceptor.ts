import {
  CallHandler,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  NestInterceptor,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import { from, Observable, of } from 'rxjs';
import { concatMap, map } from 'rxjs/operators';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAwareRequest } from '../utils/audit-meta.util';

interface AuthenticatedRequest extends Request {
  user?: {
    id_user: string;
    role: string;
  };
}

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest & AuditAwareRequest>();
    if (!MUTATION_METHODS.has(request.method) || !request.user) {
      return next.handle();
    }

    const user = request.user;
    const ipAddress = request.ip || request.socket.remoteAddress;
    if (!ipAddress) {
      throw new InternalServerErrorException(
        'Alamat IP tidak tersedia untuk pencatatan audit.',
      );
    }

    const fallbackTarget = `${request.baseUrl}${request.path}`.slice(0, 200);
    return next.handle().pipe(
      concatMap((response) => {
        if (request.skipAudit) {
          return of(response);
        }
        const jenisAksi = (request.auditMeta?.jenisAksi ?? request.method).slice(0, 100);
        const objekTarget = (request.auditMeta?.objekTarget ?? fallbackTarget).slice(0, 200);

        return from(
          this.prisma.audit_logs.create({
            data: {
              id_log: randomUUID(),
              id_user: user.id_user,
              role_saat_aksi: user.role,
              jenis_aksi: jenisAksi,
              objek_target: objekTarget,
              ip_address: ipAddress.slice(0, 45),
            },
          }),
        ).pipe(map(() => response));
      }),
    );
  }
}

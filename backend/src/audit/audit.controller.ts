import { BadRequestException, Body, Controller, Get, Post, Query, Request } from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { markSkipAudit, setAuditMeta } from '../common/utils/audit-meta.util';
import { PrismaService } from '../prisma/prisma.service';

interface AuthenticatedRequest extends ExpressRequest {
  user: {
    id_user: string;
    role: string;
  };
}

const ALLOWED_TRACK_ACTIONS = new Set([
  'Membaca & Melihat Modul',
  'Membaca & Memeriksa Modul',
  'Unduh Template Acuan',
  'Unduh Berkas Eviden',
]);

const DEDUP_VIEW_ACTIONS = new Set([
  'Membaca & Melihat Modul',
  'Membaca & Memeriksa Modul',
]);

@Controller('audit-logs')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('track')
  async trackActivity(
    @Request() request: AuthenticatedRequest,
    @Body() body: { jenis_aksi?: string; objek_target?: string },
  ) {
    const jenisAksi = body?.jenis_aksi?.trim() ?? 'Membaca & Melihat Modul';
    const objekTarget = body?.objek_target?.trim() ?? '';

    if (!ALLOWED_TRACK_ACTIONS.has(jenisAksi)) {
      throw new BadRequestException('Jenis aktivitas pelacakan tidak valid.');
    }
    if (!objekTarget) {
      throw new BadRequestException('Objek target aktivitas wajib diisi.');
    }

    if (DEDUP_VIEW_ACTIONS.has(jenisAksi)) {
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
      const recentCount = await this.prisma.audit_logs.count({
        where: {
          id_user: request.user.id_user,
          jenis_aksi: jenisAksi,
          objek_target: objekTarget.slice(0, 200),
          timestamp_aktivitas: { gte: twoMinutesAgo },
        },
      });
      if (recentCount > 0) {
        markSkipAudit(request);
        return { tracked: false, deduplicated: true };
      }
    }

    setAuditMeta(request, jenisAksi, objekTarget);
    return { tracked: true, deduplicated: false };
  }

  // RF-27 & RNF-03: Audit Trail bersifat read-only & immutable (tanpa PUT/PATCH/DELETE)
  @Get()
  @RequirePermission('aud', 'can_view')
  async listLogs(
    @Query('q') q: string | undefined,
    @Query('role') role: string | undefined,
    @Query('date_from') dateFrom: string | undefined,
    @Query('date_to') dateTo: string | undefined,
  ) {
    const keyword = q?.trim();
    const logs = await this.prisma.audit_logs.findMany({
      where: {
        ...(role && role !== 'all'
          ? { role_saat_aksi: { equals: role, mode: 'insensitive' } }
          : {}),
        ...(keyword
          ? {
              OR: [
                { jenis_aksi: { contains: keyword, mode: 'insensitive' } },
                { objek_target: { contains: keyword, mode: 'insensitive' } },
                {
                  users: {
                    nama_lengkap: { contains: keyword, mode: 'insensitive' },
                  },
                },
              ],
            }
          : {}),
        ...(dateFrom || dateTo
          ? {
              timestamp_aktivitas: {
                ...(dateFrom ? { gte: new Date(`${dateFrom}T00:00:00+07:00`) } : {}),
                ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59+07:00`) } : {}),
              },
            }
          : {}),
      },
      include: {
        users: { select: { nama_lengkap: true, nip_username: true } },
      },
      orderBy: { timestamp_aktivitas: 'desc' },
      take: 300,
    });

    return logs.map((l) => ({
      id_log: l.id_log,
      id_user: l.id_user,
      nama_lengkap: l.users.nama_lengkap,
      nip_username: l.users.nip_username,
      role_saat_aksi: l.role_saat_aksi,
      jenis_aksi: l.jenis_aksi,
      objek_target: l.objek_target,
      ip_address: l.ip_address,
      timestamp_aktivitas: l.timestamp_aktivitas?.toISOString() ?? null,
    }));
  }
}

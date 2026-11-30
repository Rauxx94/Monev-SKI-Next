import {
  Controller,
  Get,
  Param,
  Query,
  Request,
  Res,
} from '@nestjs/common';
import type { Request as ExpressRequest, Response } from 'express';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { EvidenceService } from '../evidence/evidence.service';
import { PrismaService } from '../prisma/prisma.service';

interface AuthenticatedRequest extends ExpressRequest {
  user: { id_user: string; id_role: string; id_unit: string | null };
}

const MIME_BY_FORMAT: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
};

@Controller('monitoring')
export class MonitoringController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly evidenceService: EvidenceService,
  ) {}

  @Get()
  @RequirePermission('mon', 'can_view')
  async listMonitoring() {
    const evidens = await this.prisma.evidens.findMany({
      where: { status_eviden: { not: 'n' } },
      include: {
        users: { select: { nama_lengkap: true } },
        indikators: {
          include: {
            moduls: {
              include: { units: { select: { nama_unit: true } } },
            },
          },
        },
        reviews: {
          include: { users: { select: { nama_lengkap: true } } },
          orderBy: { waktu_review: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ waktu_unggah: 'desc' }],
    });

    const latestByPair = new Map<string, (typeof evidens)[number]>();
    for (const ev of evidens) {
      const key = `${ev.id_jadwal}::${ev.id_indikator}`;
      if (!latestByPair.has(key)) {
        latestByPair.set(key, ev);
      }
    }

    return Array.from(latestByPair.values()).map((ev) => ({
      id_eviden: ev.id_eviden,
      id_jadwal: ev.id_jadwal,
      id_indikator: ev.id_indikator,
      id_user_pic: ev.id_user_pic,
      nama_pic: ev.users.nama_lengkap,
      nama_modul: ev.indikators.moduls.nama_modul,
      nama_unit: ev.indikators.moduls.units.nama_unit,
      deskripsi_indikator: ev.indikators.deskripsi_indikator,
      nama_file: ev.nama_file,
      path_file: ev.path_file,
      ukuran_file_mb: Number(ev.ukuran_file_mb),
      format_file: ev.format_file,
      versi: ev.versi ?? 1,
      status_eviden: ev.status_eviden ?? 'u',
      waktu_unggah: ev.waktu_unggah?.toISOString() ?? null,
      nilai_isian: ev.nilai_isian,
      catatan_temuan: ev.reviews[0]?.catatan_temuan ?? null,
      status_kesesuaian: ev.reviews[0]?.status_kesesuaian ?? null,
      nama_reviewer: ev.reviews[0]?.users?.nama_lengkap ?? null,
    }));
  }

  @Get('evidence/:id/versions')
  @RequirePermission('mon', 'can_view')
  getVersions(
    @Param('id') id: string,
    @Request() request: AuthenticatedRequest,
  ) {
    return this.evidenceService.getVersions(id, request.user);
  }

  @Get('evidence/:id/download')
  @RequirePermission('mon', 'can_view')
  async downloadEvidence(
    @Param('id') id: string,
    @Query('inline') inline: string | undefined,
    @Request() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const info = await this.evidenceService.getDownloadInfo(id, request.user);
    if (info.type === 'external') {
      response.json({ type: 'external', url: info.url, nama_file: info.nama_file });
      return;
    }

    const mime =
      MIME_BY_FORMAT[info.format_file.toLowerCase()] ?? 'application/octet-stream';
    const dispositionType = inline === '1' ? 'inline' : 'attachment';
    const safeName = info.nama_file.replace(/["\r\n]/g, '_');
    const finalName = safeName.toLowerCase().endsWith(`.${info.format_file.toLowerCase()}`)
      ? safeName
      : `${safeName}.${info.format_file}`;

    response.setHeader('Content-Type', mime);
    response.setHeader(
      'Content-Disposition',
      `${dispositionType}; filename="${encodeURIComponent(finalName)}"`,
    );
    response.sendFile(info.filePath);
  }
}

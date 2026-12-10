import {
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Query,
  Request,
  Res,
} from '@nestjs/common';
import type { Request as ExpressRequest, Response } from 'express';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { setAuditMeta } from '../common/utils/audit-meta.util';
import { EvidenceService, extractFolderLabel } from '../evidence/evidence.service';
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

@Controller('repository')
export class RepositoryController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly evidenceService: EvidenceService,
  ) {}

  @Get()
  @RequirePermission('rep', 'can_view')
  async listRepository(
    @Query('id_modul') idModul: string | undefined,
    @Query('q') q: string | undefined,
  ) {
    const evidens = await this.prisma.evidens.findMany({
      where: {
        status_eviden: { not: 'n' },
        ...(idModul && idModul !== 'all'
          ? { indikators: { id_modul: idModul } }
          : {}),
        ...(q && q.trim()
          ? {
              OR: [
                { nama_file: { contains: q.trim(), mode: 'insensitive' } },
                {
                  indikators: {
                    moduls: {
                      nama_modul: { contains: q.trim(), mode: 'insensitive' },
                    },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        users: { select: { nama_lengkap: true } },
        jadwal_moduls: {
          select: {
            tenggat_unggah: true,
            periodes: {
              select: {
                id_periode: true,
                nama_periode: true,
                siklus: true,
                tahun: true,
              },
            },
          },
        },
        indikators: {
          include: {
            moduls: {
              include: { units: { select: { nama_unit: true } } },
            },
          },
        },
      },
      orderBy: [{ versi: 'desc' }, { waktu_unggah: 'desc' }],
    });

    type MappedRepoItem = {
      id_eviden: string;
      id_jadwal: string;
      id_indikator: string;
      id_user_pic: string;
      nama_pic: string;
      id_modul: string;
      nama_modul: string;
      nama_unit: string;
      id_periode: string;
      nama_periode: string;
      siklus: string;
      tahun: number;
      tenggat_unggah: string | null;
      deskripsi_indikator: string;
      nomor_urut: number;
      folder_label: string | null;
      nama_file: string;
      path_file: string;
      ukuran_file_mb: number;
      format_file: string;
      versi: number;
      status_eviden: string;
      waktu_unggah: string | null;
      nilai_isian: string | null;
      catatan_temuan: null;
      status_kesesuaian: null;
      nama_reviewer: null;
    };

    const grouped = new Map<string, MappedRepoItem[]>();
    for (const ev of evidens) {
      const slotKey = `${ev.id_jadwal}::${ev.id_indikator}::${ev.nama_file.toLowerCase()}`;
      const mapped: MappedRepoItem = {
        id_eviden: ev.id_eviden,
        id_jadwal: ev.id_jadwal,
        id_indikator: ev.id_indikator,
        id_user_pic: ev.id_user_pic,
        nama_pic: ev.users.nama_lengkap,
        id_modul: ev.indikators.moduls.id_modul,
        nama_modul: ev.indikators.moduls.nama_modul,
        nama_unit: ev.indikators.moduls.units.nama_unit,
        id_periode: ev.jadwal_moduls.periodes.id_periode,
        nama_periode: ev.jadwal_moduls.periodes.nama_periode,
        siklus: ev.jadwal_moduls.periodes.siklus,
        tahun: ev.jadwal_moduls.periodes.tahun,
        tenggat_unggah: ev.jadwal_moduls.tenggat_unggah?.toISOString() ?? null,
        deskripsi_indikator: ev.indikators.deskripsi_indikator,
        nomor_urut: ev.indikators.nomor_urut ?? 1,
        folder_label: extractFolderLabel(ev.nilai_isian),
        nama_file: ev.nama_file,
        path_file: ev.path_file,
        ukuran_file_mb: Number(ev.ukuran_file_mb),
        format_file: ev.format_file,
        versi: ev.versi ?? 1,
        status_eviden: ev.status_eviden ?? 'u',
        waktu_unggah: ev.waktu_unggah?.toISOString() ?? null,
        nilai_isian: ev.nilai_isian,
        catatan_temuan: null,
        status_kesesuaian: null,
        nama_reviewer: null,
      };
      const bucket = grouped.get(slotKey) ?? [];
      bucket.push(mapped);
      grouped.set(slotKey, bucket);
    }

    return Array.from(grouped.values()).map((versions) => ({
      ...versions[0],
      version_count: versions.length,
      versions,
    }));
  }

  @Get('evidence/:id/versions')
  @RequirePermission('rep', 'can_view')
  getVersions(
    @Param('id') id: string,
    @Request() request: AuthenticatedRequest,
  ) {
    return this.evidenceService.getVersions(id, request.user);
  }

  @Get('evidence/:id/download')
  @RequirePermission('rep', 'can_download')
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

  @Delete('evidence/:id')
  @RequirePermission('rep', 'can_delete')
  async removeEvidence(
    @Param('id') id: string,
    @Query('scope') scope: string | undefined,
    @Request() request: AuthenticatedRequest,
  ) {
    const existing = await this.prisma.evidens.findUnique({
      where: { id_eviden: id },
      include: {
        indikators: { include: { moduls: { select: { nama_modul: true } } } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Berkas eviden tidak ditemukan.');
    }

    const modulName = existing.indikators.moduls.nama_modul;

    if (scope === 'slot') {
      const slotItems = await this.prisma.evidens.findMany({
        where: {
          id_jadwal: existing.id_jadwal,
          id_indikator: existing.id_indikator,
          nama_file: { equals: existing.nama_file, mode: 'insensitive' },
        },
        select: { id_eviden: true },
      });
      const ids = slotItems.map((item) => item.id_eviden);
      await this.prisma.$transaction(async (tx) => {
        await tx.reviews.deleteMany({ where: { id_eviden: { in: ids } } });
        await tx.evidens.deleteMany({ where: { id_eviden: { in: ids } } });
      });
      setAuditMeta(
        request,
        'Hapus berkas eviden (Repositori)',
        `${modulName} - ${existing.nama_file} (${ids.length} versi)`,
      );
      return {
        deleted: ids.length,
        message: `Berkas "${existing.nama_file}" (${ids.length} versi) berhasil dihapus dari repositori.`,
      };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.reviews.deleteMany({ where: { id_eviden: id } });
      await tx.evidens.delete({ where: { id_eviden: id } });
    });

    setAuditMeta(
      request,
      'Hapus berkas eviden (Repositori)',
      `${modulName} - ${existing.nama_file} (v${existing.versi})`,
    );

    return {
      deleted: 1,
      message: `Berkas "${existing.nama_file}" (v${existing.versi}) berhasil dihapus dari repositori.`,
    };
  }
}

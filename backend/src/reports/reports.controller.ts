import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PrismaService } from '../prisma/prisma.service';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

@Controller('reports')
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('modules')
  @RequirePermission('exp', 'can_view')
  async listReportModules() {
    const moduls = await this.prisma.moduls.findMany({
      include: {
        units: { select: { nama_unit: true } },
        indikators: { orderBy: { nomor_urut: 'asc' } },
        jadwal_moduls: {
          include: { periodes: true },
          orderBy: { tenggat_unggah: 'desc' },
        },
        rekomendasi_approvals: {
          orderBy: { id_rekomendasi: 'desc' },
        },
      },
      orderBy: { nama_modul: 'asc' },
    });

    const evidens = await this.prisma.evidens.findMany({
      where: { status_eviden: { not: 'n' } },
      orderBy: [{ waktu_unggah: 'desc' }, { versi: 'desc' }],
    });

    const latestByPair = new Map<string, (typeof evidens)[number]>();
    for (const ev of evidens) {
      const key = `${ev.id_jadwal}::${ev.id_indikator}`;
      if (!latestByPair.has(key)) latestByPair.set(key, ev);
    }
    const latestList = Array.from(latestByPair.values());

    return moduls.map((m) => {
      const indIds = new Set(m.indikators.map((i) => i.id_indikator));
      const activeSchedule = m.jadwal_moduls[0] ?? null;
      const mEvs = activeSchedule
        ? latestList.filter(
            (e) => e.id_jadwal === activeSchedule.id_jadwal && indIds.has(e.id_indikator),
          )
        : latestList.filter((e) => indIds.has(e.id_indikator));
      const rec =
        (activeSchedule
          ? m.rekomendasi_approvals.find(
              (r) => r.id_jadwal === activeSchedule.id_jadwal,
            )
          : m.rekomendasi_approvals[0]) ?? null;
      const isApproved =
        rec?.keputusan_pimpinan === 'Disetujui' ||
        (m.indikators.length > 0 &&
          mEvs.length >= m.indikators.length &&
          mEvs.every((e) => e.status_eviden === 'f'));
      const isWaitingPim =
        !isApproved && mEvs.some((e) => e.status_eviden === 'a');

      return {
        id_modul: m.id_modul,
        nama_modul: m.nama_modul,
        nama_unit: m.units.nama_unit,
        total_indikator: m.indikators.length,
        filled_count: mEvs.length,
        evidence_count: mEvs.length,
        is_approved: isApproved,
        is_waiting_pimpinan: isWaitingPim,
        poin_rekomendasi: rec?.poin_rekomendasi ?? null,
        keputusan_pimpinan: rec?.keputusan_pimpinan ?? null,
        schedules: m.jadwal_moduls.map((j) => ({
          id_jadwal: j.id_jadwal,
          nama_periode: j.periodes.nama_periode,
          tahun: j.periodes.tahun,
        })),
      };
    });
  }

  @Get('modules/:id/summary')
  @RequirePermission('exp', 'can_view')
  async getModuleSummary(
    @Param('id') id: string,
    @Query('id_jadwal') idJadwal?: string,
  ) {
    const modul = await this.prisma.moduls.findUnique({
      where: { id_modul: id },
      include: {
        units: { select: { nama_unit: true } },
        indikators: { orderBy: { nomor_urut: 'asc' } },
        jadwal_moduls: {
          include: { periodes: true },
          orderBy: { tenggat_unggah: 'desc' },
        },
        rekomendasi_approvals: {
          include: {
            users_rekomendasi_approvals_id_ketua_skiTousers: {
              select: { nama_lengkap: true },
            },
            users_rekomendasi_approvals_id_pimpinanTousers: {
              select: { nama_lengkap: true },
            },
          },
          orderBy: { id_rekomendasi: 'desc' },
        },
      },
    });
    if (!modul) {
      throw new NotFoundException('Modul pengawasan tidak ditemukan.');
    }

    const targetSchedule =
      (idJadwal
        ? modul.jadwal_moduls.find((j) => j.id_jadwal === idJadwal)
        : modul.jadwal_moduls[0]) ?? null;

    const evidens = await this.prisma.evidens.findMany({
      where: {
        indikators: { id_modul: id },
        ...(targetSchedule ? { id_jadwal: targetSchedule.id_jadwal } : {}),
        status_eviden: { not: 'n' },
      },
      include: {
        users: { select: { nama_lengkap: true } },
        reviews: {
          include: { users: { select: { nama_lengkap: true } } },
          orderBy: { waktu_review: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ waktu_unggah: 'desc' }, { versi: 'desc' }],
    });

    const evByInd = new Map<string, (typeof evidens)[number]>();
    for (const ev of evidens) {
      if (!evByInd.has(ev.id_indikator)) evByInd.set(ev.id_indikator, ev);
    }

    const rec =
      (targetSchedule
        ? modul.rekomendasi_approvals.find(
            (r) => r.id_jadwal === targetSchedule.id_jadwal,
          )
        : modul.rekomendasi_approvals[0]) ?? null;

    return {
      id_modul: modul.id_modul,
      nama_modul: modul.nama_modul,
      nama_unit: modul.units.nama_unit,
      nama_periode: targetSchedule?.periodes.nama_periode ?? null,
      id_jadwal: targetSchedule?.id_jadwal ?? null,
      rekomendasi: rec
        ? {
            poin_rekomendasi: rec.poin_rekomendasi,
            keputusan_pimpinan: rec.keputusan_pimpinan,
            catatan_disposisi: rec.catatan_disposisi,
            nama_ketua:
              rec.users_rekomendasi_approvals_id_ketua_skiTousers.nama_lengkap,
            nama_pimpinan:
              rec.users_rekomendasi_approvals_id_pimpinanTousers?.nama_lengkap ??
              null,
          }
        : null,
      rows: modul.indikators.map((ind) => {
        const ev = evByInd.get(ind.id_indikator) ?? null;
        const rev = ev?.reviews[0] ?? null;
        return {
          nomor_urut: ind.nomor_urut,
          deskripsi_indikator: ind.deskripsi_indikator,
          nama_file: ev?.nama_file ?? '-',
          versi: ev?.versi ?? 0,
          waktu_unggah: ev?.waktu_unggah?.toISOString() ?? null,
          status_eviden: ev?.status_eviden ?? 'n',
          status_kesesuaian: rev?.status_kesesuaian ?? null,
          nama_pic: ev?.users?.nama_lengkap ?? '-',
          catatan_temuan: rev?.catatan_temuan ?? '-',
        };
      }),
    };
  }

  @Get('modules/:id/csv')
  @RequirePermission('exp', 'can_download')
  async exportModuleCsv(
    @Param('id') id: string,
    @Query('id_jadwal') idJadwal: string | undefined,
    @Res() response: Response,
  ) {
    const summary = await this.getModuleSummary(id, idJadwal);
    const header = [
      'No',
      'Modul',
      'Unit PIC',
      'Indikator Penilaian',
      'Nama Berkas Eviden',
      'Versi',
      'Status Eviden',
      'PIC Pengunggah',
      'Catatan Temuan SKI',
    ]
      .map(escapeCsvCell)
      .join(',');

    const lines = summary.rows.map((row) =>
      [
        row.nomor_urut,
        summary.nama_modul,
        summary.nama_unit,
        row.deskripsi_indikator,
        row.nama_file,
        row.versi,
        row.status_eviden,
        row.nama_pic,
        row.catatan_temuan,
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    const csv = `\uFEFF${[header, ...lines].join('\r\n')}`;
    const safeFileName = summary.nama_modul.replace(/[^a-zA-Z0-9_-]/g, '_');

    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="Laporan_${safeFileName}.csv"`,
    );
    response.send(csv);
  }
}

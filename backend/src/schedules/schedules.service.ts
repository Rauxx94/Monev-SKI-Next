import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateScheduleDto,
  ScheduleStageDto,
  UpdateScheduleDto,
} from './dto/schedule.dto';
import { parseWibDateTime } from './wib-datetime.util';

function normalizeStages(
  stages: ScheduleStageDto[] | undefined,
  targetTahap: number,
  fallbackMulai: string,
  fallbackTenggat: string,
): Array<{ tahap: number; mulai_penilaian: string; tenggat_unggah: string }> {
  const byTahap = new Map<number, ScheduleStageDto>();
  for (const s of stages ?? []) {
    byTahap.set(s.tahap, s);
  }
  const result: Array<{
    tahap: number;
    mulai_penilaian: string;
    tenggat_unggah: string;
  }> = [];
  for (let t = 1; t <= targetTahap; t++) {
    const found = byTahap.get(t);
    result.push({
      tahap: t,
      mulai_penilaian: found?.mulai_penilaian || fallbackMulai,
      tenggat_unggah: found?.tenggat_unggah || fallbackTenggat,
    });
  }
  return result;
}

function formatWibDateLabel(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

function getScheduleBounds(
  mulai: Date,
  tenggat: Date,
  jadwalTahapan: unknown,
): { minStart: Date; maxEnd: Date } {
  const starts: Date[] = [mulai];
  const ends: Date[] = [tenggat];
  if (Array.isArray(jadwalTahapan)) {
    for (const raw of jadwalTahapan) {
      if (raw && typeof raw === 'object') {
        const st = raw as { mulai_penilaian?: string; tenggat_unggah?: string };
        if (st.mulai_penilaian) {
          starts.push(parseWibDateTime(st.mulai_penilaian, '00:00:00'));
        }
        if (st.tenggat_unggah) {
          ends.push(parseWibDateTime(st.tenggat_unggah, '23:59:59'));
        }
      }
    }
  }
  const minStart = starts.reduce((a, b) => (a.getTime() <= b.getTime() ? a : b));
  const maxEnd = ends.reduce((a, b) => (a.getTime() >= b.getTime() ? a : b));
  return { minStart, maxEnd };
}

@Injectable()
export class SchedulesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(periodId?: string, moduleId?: string) {
    return this.prisma.jadwal_moduls.findMany({
      where: {
        ...(periodId ? { id_periode: periodId } : {}),
        ...(moduleId ? { id_modul: moduleId } : {}),
      },
      include: {
        periodes: true,
        moduls: {
          select: {
            id_modul: true,
            nama_modul: true,
            status_template: true,
            id_unit_pic: true,
            units: { select: { nama_unit: true } },
          },
        },
      },
      orderBy: { tenggat_unggah: 'desc' },
    });
  }

  findModules() {
    return this.prisma.moduls.findMany({
      select: {
        id_modul: true,
        nama_modul: true,
        status_template: true,
        id_unit_pic: true,
        units: { select: { nama_unit: true } },
      },
      orderBy: { nama_modul: 'asc' },
    });
  }

  async create(dto: CreateScheduleDto) {
    const { period } = await this.ensureReferences(dto.id_periode, dto.id_modul);
    const duplicate = await this.prisma.jadwal_moduls.findFirst({
      where: { id_periode: dto.id_periode, id_modul: dto.id_modul },
      select: { id_jadwal: true },
    });
    if (duplicate) {
      throw new ConflictException(
        'Jadwal untuk modul dan periode tersebut sudah tersedia.',
      );
    }

    const targetTahap = Math.max(
      1,
      dto.target_tahap ?? dto.jadwal_tahapan?.length ?? period.jumlah_review ?? 1,
    );
    const tahapAktif = Math.min(targetTahap, Math.max(1, dto.tahap_aktif ?? 1));
    const stages = normalizeStages(
      dto.jadwal_tahapan,
      targetTahap,
      dto.mulai_penilaian,
      dto.tenggat_unggah,
    );
    const activeStage = stages.find((s) => s.tahap === tahapAktif) ?? stages[0];
    const startAt = parseWibDateTime(activeStage.mulai_penilaian, '00:00:00');
    const endAt = parseWibDateTime(activeStage.tenggat_unggah, '23:59:59');
    await this.assertValidRangeAndNoOverlap(dto.id_modul, startAt, endAt, stages);

    return this.prisma.jadwal_moduls.create({
      data: {
        id_jadwal: randomUUID(),
        id_periode: dto.id_periode,
        id_modul: dto.id_modul,
        tenggat_unggah: endAt,
        mulai_penilaian: startAt,
        is_locked: dto.is_locked ?? false,
        target_tahap: targetTahap,
        tahap_aktif: tahapAktif,
        jadwal_tahapan: stages,
      },
      include: { periodes: true, moduls: true },
    });
  }

  async update(id: string, dto: UpdateScheduleDto) {
    const current = await this.ensureSchedule(id);
    if (dto.id_periode) {
      const period = await this.prisma.periodes.findUnique({
        where: { id_periode: dto.id_periode },
        select: { id_periode: true },
      });
      if (!period) {
        throw new NotFoundException('Periode pengawasan tidak ditemukan.');
      }
      const duplicate = await this.prisma.jadwal_moduls.findFirst({
        where: {
          id_periode: dto.id_periode,
          id_modul: current.id_modul,
          id_jadwal: { not: id },
        },
        select: { id_jadwal: true },
      });
      if (duplicate) {
        throw new ConflictException(
          'Jadwal untuk modul dan periode tersebut sudah tersedia.',
        );
      }
    }

    const nextTarget =
      dto.target_tahap ??
      dto.jadwal_tahapan?.length ??
      current.target_tahap ??
      1;
    const nextAktif = Math.min(
      nextTarget,
      Math.max(1, dto.tahap_aktif ?? current.tahap_aktif ?? 1),
    );
    const fallbackMulai =
      dto.mulai_penilaian ?? current.mulai_penilaian.toISOString().slice(0, 16);
    const fallbackTenggat =
      dto.tenggat_unggah ?? current.tenggat_unggah.toISOString().slice(0, 16);
    const stages =
      dto.jadwal_tahapan || dto.target_tahap !== undefined
        ? normalizeStages(
            dto.jadwal_tahapan,
            nextTarget,
            fallbackMulai,
            fallbackTenggat,
          )
        : undefined;
    const activeStage = stages?.find((s) => s.tahap === nextAktif);
    const nextStartAt = activeStage
      ? parseWibDateTime(activeStage.mulai_penilaian, '00:00:00')
      : dto.mulai_penilaian
        ? parseWibDateTime(dto.mulai_penilaian, '00:00:00')
        : current.mulai_penilaian;
    const nextEndAt = activeStage
      ? parseWibDateTime(activeStage.tenggat_unggah, '23:59:59')
      : dto.tenggat_unggah
        ? parseWibDateTime(dto.tenggat_unggah, '23:59:59')
        : current.tenggat_unggah;

    await this.assertValidRangeAndNoOverlap(
      current.id_modul,
      nextStartAt,
      nextEndAt,
      stages ?? current.jadwal_tahapan,
      id,
    );

    return this.prisma.jadwal_moduls.update({
      where: { id_jadwal: id },
      data: {
        ...(dto.id_periode ? { id_periode: dto.id_periode } : {}),
        ...(activeStage
          ? {
              tenggat_unggah: parseWibDateTime(
                activeStage.tenggat_unggah,
                '23:59:59',
              ),
              mulai_penilaian: parseWibDateTime(
                activeStage.mulai_penilaian,
                '00:00:00',
              ),
            }
          : {
              ...(dto.tenggat_unggah
                ? {
                    tenggat_unggah: parseWibDateTime(
                      dto.tenggat_unggah,
                      '23:59:59',
                    ),
                  }
                : {}),
              ...(dto.mulai_penilaian
                ? {
                    mulai_penilaian: parseWibDateTime(
                      dto.mulai_penilaian,
                      '00:00:00',
                    ),
                  }
                : {}),
            }),
        ...(dto.is_locked !== undefined
          ? { is_locked: dto.is_locked }
          : {}),
        ...(dto.target_tahap !== undefined || dto.jadwal_tahapan
          ? { target_tahap: nextTarget, tahap_aktif: nextAktif }
          : dto.tahap_aktif !== undefined
            ? { tahap_aktif: nextAktif }
            : {}),
        ...(stages ? { jadwal_tahapan: stages } : {}),
      },
      include: { periodes: true, moduls: true },
    });
  }

  async setLock(id: string, isLocked: boolean) {
    await this.ensureSchedule(id);
    return this.prisma.jadwal_moduls.update({
      where: { id_jadwal: id },
      data: { is_locked: isLocked },
      include: { moduls: { select: { nama_modul: true } } },
    });
  }

  async remove(id: string) {
    await this.ensureSchedule(id);
    const [evidenceCount, recommendationCount] = await Promise.all([
      this.prisma.evidens.count({ where: { id_jadwal: id } }),
      this.prisma.rekomendasi_approvals.count({ where: { id_jadwal: id } }),
    ]);
    if (evidenceCount + recommendationCount > 0) {
      throw new ConflictException(
        'Jadwal memiliki riwayat eviden atau approval dan tidak dapat dihapus.',
      );
    }
    return this.prisma.jadwal_moduls.delete({
      where: { id_jadwal: id },
      include: { moduls: { select: { nama_modul: true } } },
    });
  }

  private async assertValidRangeAndNoOverlap(
    idModul: string,
    startAt: Date,
    endAt: Date,
    jadwalTahapan: unknown,
    excludeScheduleId?: string,
  ) {
    if (startAt.getTime() > endAt.getTime()) {
      throw new BadRequestException(
        'Tanggal mulai penilaian tidak boleh melebihi tenggat unggah.',
      );
    }

    if (Array.isArray(jadwalTahapan)) {
      for (const raw of jadwalTahapan) {
        if (raw && typeof raw === 'object') {
          const st = raw as {
            tahap?: number;
            mulai_penilaian?: string;
            tenggat_unggah?: string;
          };
          if (st.mulai_penilaian && st.tenggat_unggah) {
            const s = parseWibDateTime(st.mulai_penilaian, '00:00:00');
            const e = parseWibDateTime(st.tenggat_unggah, '23:59:59');
            if (s.getTime() > e.getTime()) {
              throw new BadRequestException(
                `Tanggal mulai Tahap ${st.tahap ?? ''} tidak boleh melebihi tenggatnya.`,
              );
            }
          }
        }
      }
    }

    const { minStart, maxEnd } = getScheduleBounds(startAt, endAt, jadwalTahapan);
    const others = await this.prisma.jadwal_moduls.findMany({
      where: {
        id_modul: idModul,
        ...(excludeScheduleId ? { id_jadwal: { not: excludeScheduleId } } : {}),
      },
      include: { periodes: { select: { nama_periode: true } } },
    });

    for (const ex of others) {
      const exBounds = getScheduleBounds(
        ex.mulai_penilaian,
        ex.tenggat_unggah,
        ex.jadwal_tahapan,
      );
      if (
        exBounds.minStart.getTime() <= maxEnd.getTime() &&
        exBounds.maxEnd.getTime() >= minStart.getTime()
      ) {
        throw new ConflictException(
          `Rentang tanggal jadwal bertumpuk dengan periode "${ex.periodes.nama_periode}" (${formatWibDateLabel(exBounds.minStart)} – ${formatWibDateLabel(exBounds.maxEnd)}).`,
        );
      }
    }
  }

  private async ensureReferences(periodId: string, moduleId: string) {
    const [period, module] = await Promise.all([
      this.prisma.periodes.findUnique({
        where: { id_periode: periodId },
        select: { id_periode: true, jumlah_review: true },
      }),
      this.prisma.moduls.findUnique({
        where: { id_modul: moduleId },
        select: { id_modul: true },
      }),
    ]);
    if (!period) {
      throw new NotFoundException('Periode pengawasan tidak ditemukan.');
    }
    if (!module) {
      throw new NotFoundException('Modul pengawasan tidak ditemukan.');
    }
    return { period, module };
  }

  private async ensureSchedule(id: string) {
    const schedule = await this.prisma.jadwal_moduls.findUnique({
      where: { id_jadwal: id },
      select: {
        id_jadwal: true,
        id_modul: true,
        target_tahap: true,
        tahap_aktif: true,
        mulai_penilaian: true,
        tenggat_unggah: true,
        jadwal_tahapan: true,
      },
    });
    if (!schedule) {
      throw new NotFoundException('Jadwal modul tidak ditemukan.');
    }
    return schedule;
  }
}

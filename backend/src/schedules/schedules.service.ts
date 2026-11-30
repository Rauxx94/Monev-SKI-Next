import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateScheduleDto, UpdateScheduleDto } from './dto/schedule.dto';
import { parseWibDateTime } from './wib-datetime.util';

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
    await this.ensureReferences(dto.id_periode, dto.id_modul);
    const duplicate = await this.prisma.jadwal_moduls.findFirst({
      where: { id_periode: dto.id_periode, id_modul: dto.id_modul },
      select: { id_jadwal: true },
    });
    if (duplicate) {
      throw new ConflictException(
        'Jadwal untuk modul dan periode tersebut sudah tersedia.',
      );
    }

    return this.prisma.jadwal_moduls.create({
      data: {
        id_jadwal: randomUUID(),
        id_periode: dto.id_periode,
        id_modul: dto.id_modul,
        tenggat_unggah: parseWibDateTime(dto.tenggat_unggah, '23:59:59'),
        mulai_penilaian: parseWibDateTime(dto.mulai_penilaian, '00:00:00'),
        is_locked: dto.is_locked ?? false,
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

    return this.prisma.jadwal_moduls.update({
      where: { id_jadwal: id },
      data: {
        ...(dto.id_periode ? { id_periode: dto.id_periode } : {}),
        ...(dto.tenggat_unggah
          ? { tenggat_unggah: parseWibDateTime(dto.tenggat_unggah, '23:59:59') }
          : {}),
        ...(dto.mulai_penilaian
          ? { mulai_penilaian: parseWibDateTime(dto.mulai_penilaian, '00:00:00') }
          : {}),
        ...(dto.is_locked !== undefined
          ? { is_locked: dto.is_locked }
          : {}),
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

  private async ensureReferences(periodId: string, moduleId: string) {
    const [period, module] = await Promise.all([
      this.prisma.periodes.findUnique({
        where: { id_periode: periodId },
        select: { id_periode: true },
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
  }

  private async ensureSchedule(id: string) {
    const schedule = await this.prisma.jadwal_moduls.findUnique({
      where: { id_jadwal: id },
      select: { id_jadwal: true, id_modul: true },
    });
    if (!schedule) {
      throw new NotFoundException('Jadwal modul tidak ditemukan.');
    }
    return schedule;
  }
}

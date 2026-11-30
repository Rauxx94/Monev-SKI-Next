import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePeriodDto, UpdatePeriodDto } from './dto/period.dto';

@Injectable()
export class PeriodsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.periodes.findMany({
      orderBy: [{ tahun: 'desc' }, { nama_periode: 'asc' }],
    });
  }

  async create(dto: CreatePeriodDto) {
    await this.ensureUnique(dto);
    return this.prisma.periodes.create({
      data: {
        id_periode: randomUUID(),
        nama_periode: dto.nama_periode.trim(),
        siklus: dto.siklus,
        tahun: dto.tahun,
      },
    });
  }

  async update(id: string, dto: UpdatePeriodDto) {
    await this.ensureExists(id);
    await this.ensureUnique(dto, id);
    return this.prisma.periodes.update({
      where: { id_periode: id },
      data: {
        nama_periode: dto.nama_periode.trim(),
        siklus: dto.siklus,
        tahun: dto.tahun,
      },
    });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    const scheduleCount = await this.prisma.jadwal_moduls.count({
      where: { id_periode: id },
    });
    if (scheduleCount > 0) {
      throw new ConflictException(
        'Periode masih digunakan oleh jadwal dan tidak dapat dihapus.',
      );
    }

    return this.prisma.periodes.delete({ where: { id_periode: id } });
  }

  private async ensureExists(id: string) {
    const period = await this.prisma.periodes.findUnique({
      where: { id_periode: id },
      select: { id_periode: true },
    });
    if (!period) {
      throw new NotFoundException('Periode pengawasan tidak ditemukan.');
    }
  }

  private async ensureUnique(dto: CreatePeriodDto, exceptId?: string) {
    const existing = await this.prisma.periodes.findFirst({
      where: {
        nama_periode: { equals: dto.nama_periode.trim(), mode: 'insensitive' },
        siklus: dto.siklus,
        tahun: dto.tahun,
        ...(exceptId ? { id_periode: { not: exceptId } } : {}),
      },
      select: { id_periode: true },
    });
    if (existing) {
      throw new ConflictException(
        'Periode dengan nama, siklus, dan tahun tersebut sudah tersedia.',
      );
    }
  }
}

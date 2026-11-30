import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateIndicatorDto,
  InitialIndicatorDto,
  UpdateIndicatorDto,
} from './dto/indicator.dto';

export function indicatorCreateData(dto: InitialIndicatorDto, number: number) {
  return {
    id_indikator: randomUUID(),
    deskripsi_indikator: dto.deskripsi_indikator.trim(),
    nomor_urut: number,
    input_type: 'file',
    guide_notes: dto.guide_notes?.trim() || null,
    is_mandatory: dto.is_mandatory ?? true,
  };
}

@Injectable()
export class IndicatorsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(moduleId: string) {
    await this.ensureModule(moduleId);
    return this.prisma.indikators.findMany({
      where: { id_modul: moduleId },
      orderBy: { nomor_urut: 'asc' },
    });
  }

  async create(dto: CreateIndicatorDto) {
    await this.ensureModule(dto.id_modul);
    const number =
      dto.nomor_urut ??
      ((await this.prisma.indikators.aggregate({
        where: { id_modul: dto.id_modul },
        _max: { nomor_urut: true },
      }))._max.nomor_urut ?? 0) + 1;
    const duplicate = await this.prisma.indikators.findFirst({
      where: { id_modul: dto.id_modul, nomor_urut: number },
      select: { id_indikator: true },
    });
    if (duplicate) {
      throw new ConflictException(
        'Nomor urut tersebut sudah digunakan pada modul ini.',
      );
    }

    return this.prisma.indikators.create({
      data: {
        ...indicatorCreateData(dto, number),
        id_modul: dto.id_modul,
      },
      include: { moduls: { select: { nama_modul: true } } },
    });
  }

  async update(id: string, dto: UpdateIndicatorDto) {
    const current = await this.ensureIndicator(id);
    if (dto.nomor_urut !== undefined) {
      const duplicate = await this.prisma.indikators.findFirst({
        where: {
          id_modul: current.id_modul,
          nomor_urut: dto.nomor_urut,
          id_indikator: { not: id },
        },
        select: { id_indikator: true },
      });
      if (duplicate) {
        throw new ConflictException(
          'Nomor urut tersebut sudah digunakan pada modul ini.',
        );
      }
    }

    return this.prisma.indikators.update({
      where: { id_indikator: id },
      data: {
        ...(dto.deskripsi_indikator !== undefined
          ? { deskripsi_indikator: dto.deskripsi_indikator.trim() }
          : {}),
        ...(dto.guide_notes !== undefined
          ? { guide_notes: dto.guide_notes?.trim() || null }
          : {}),
        ...(dto.is_mandatory !== undefined
          ? { is_mandatory: dto.is_mandatory }
          : {}),
        ...(dto.nomor_urut !== undefined
          ? { nomor_urut: dto.nomor_urut }
          : {}),
      },
      include: { moduls: { select: { nama_modul: true } } },
    });
  }

  async remove(id: string) {
    await this.ensureIndicator(id);
    const evidenceCount = await this.prisma.evidens.count({
      where: { id_indikator: id },
    });
    if (evidenceCount > 0) {
      throw new ConflictException(
        'Indikator memiliki riwayat eviden dan tidak dapat dihapus.',
      );
    }

    return this.prisma.indikators.delete({
      where: { id_indikator: id },
      include: { moduls: { select: { nama_modul: true } } },
    });
  }

  private async ensureModule(id: string) {
    const module = await this.prisma.moduls.findUnique({
      where: { id_modul: id },
      select: { id_modul: true },
    });
    if (!module) {
      throw new NotFoundException('Modul pengawasan tidak ditemukan.');
    }
  }

  private async ensureIndicator(id: string) {
    const indicator = await this.prisma.indikators.findUnique({
      where: { id_indikator: id },
      select: { id_indikator: true, id_modul: true },
    });
    if (!indicator) {
      throw new NotFoundException('Indikator tidak ditemukan.');
    }
    return indicator;
  }
}

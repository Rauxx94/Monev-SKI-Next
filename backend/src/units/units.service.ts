import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUnitDto, UpdateUnitDto } from './dto/unit.dto';

@Injectable()
export class UnitsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.units.findMany({ orderBy: { nama_unit: 'asc' } });
  }

  async create(dto: CreateUnitDto) {
    await this.ensureUniqueName(dto.nama_unit);
    return this.prisma.units.create({
      data: { id_unit: randomUUID(), nama_unit: dto.nama_unit.trim() },
    });
  }

  async update(id: string, dto: UpdateUnitDto) {
    await this.ensureExists(id);
    await this.ensureUniqueName(dto.nama_unit, id);
    return this.prisma.units.update({
      where: { id_unit: id },
      data: { nama_unit: dto.nama_unit.trim() },
    });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    const [userCount, moduleCount] = await Promise.all([
      this.prisma.users.count({ where: { id_unit: id } }),
      this.prisma.moduls.count({ where: { id_unit_pic: id } }),
    ]);
    if (userCount + moduleCount > 0) {
      throw new ConflictException(
        'Unit masih digunakan oleh pengguna atau modul dan tidak dapat dihapus.',
      );
    }

    return this.prisma.units.delete({ where: { id_unit: id } });
  }

  private async ensureExists(id: string) {
    const unit = await this.prisma.units.findUnique({
      where: { id_unit: id },
      select: { id_unit: true },
    });
    if (!unit) {
      throw new NotFoundException('Unit kerja tidak ditemukan.');
    }
  }

  private async ensureUniqueName(name: string, exceptId?: string) {
    const existing = await this.prisma.units.findFirst({
      where: {
        nama_unit: { equals: name.trim(), mode: 'insensitive' },
        ...(exceptId ? { id_unit: { not: exceptId } } : {}),
      },
      select: { id_unit: true },
    });
    if (existing) {
      throw new ConflictException('Nama unit kerja sudah digunakan.');
    }
  }
}

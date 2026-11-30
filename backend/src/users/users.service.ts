import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateUserDto,
  ToggleUserStatusDto,
  UpdateUserDto,
} from './dto/user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async listUsers() {
    const [users, roles, units] = await Promise.all([
      this.prisma.users.findMany({
        select: {
          id_user: true,
          nip_username: true,
          nama_lengkap: true,
          id_role: true,
          id_unit: true,
          status_aktif: true,
          roles: { select: { nama_role: true } },
          units: { select: { nama_unit: true } },
        },
        orderBy: { nama_lengkap: 'asc' },
      }),
      this.prisma.roles.findMany({
        select: { id_role: true, nama_role: true },
        orderBy: { nama_role: 'asc' },
      }),
      this.prisma.units.findMany({
        select: { id_unit: true, nama_unit: true },
        orderBy: { nama_unit: 'asc' },
      }),
    ]);

    return {
      users: users.map((u) => ({
        id_user: u.id_user,
        nip_username: u.nip_username,
        nama_lengkap: u.nama_lengkap,
        id_role: u.id_role,
        nama_role: u.roles.nama_role,
        id_unit: u.id_unit,
        nama_unit: u.units?.nama_unit ?? null,
        status_aktif: Boolean(u.status_aktif),
      })),
      roles,
      units,
    };
  }

  async create(dto: CreateUserDto) {
    await this.ensureUniqueNip(dto.nip_username);
    await this.ensureRoleExists(dto.id_role);

    const unitId = dto.id_role === 'role-pic' ? dto.id_unit?.trim() || null : null;
    if (dto.id_role === 'role-pic' && !unitId) {
      throw new BadRequestException(
        'Unit kerja wajib dipilih untuk peran PIC Unit Kerja.',
      );
    }
    if (unitId) {
      await this.ensureUnitExists(unitId);
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    return this.prisma.users.create({
      data: {
        id_user: randomUUID(),
        nip_username: dto.nip_username.trim(),
        nama_lengkap: dto.nama_lengkap.trim(),
        password_hash: passwordHash,
        id_role: dto.id_role,
        id_unit: unitId,
        status_aktif: dto.status_aktif ?? true,
      },
      select: {
        id_user: true,
        nip_username: true,
        nama_lengkap: true,
        id_role: true,
        id_unit: true,
        status_aktif: true,
      },
    });
  }

  async update(id: string, dto: UpdateUserDto) {
    const existing = await this.prisma.users.findUnique({
      where: { id_user: id },
    });
    if (!existing) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    if (dto.nip_username) {
      await this.ensureUniqueNip(dto.nip_username, id);
    }
    const targetRole = dto.id_role ?? existing.id_role;
    if (dto.id_role) {
      await this.ensureRoleExists(dto.id_role);
    }

    let targetUnit: string | null = existing.id_unit;
    if (targetRole !== 'role-pic') {
      targetUnit = null;
    } else if (dto.id_unit !== undefined) {
      targetUnit = dto.id_unit?.trim() || null;
    }

    if (targetRole === 'role-pic' && !targetUnit) {
      throw new BadRequestException(
        'Unit kerja wajib dipilih untuk peran PIC Unit Kerja.',
      );
    }
    if (targetUnit) {
      await this.ensureUnitExists(targetUnit);
    }

    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, 10)
      : undefined;

    return this.prisma.users.update({
      where: { id_user: id },
      data: {
        ...(dto.nip_username ? { nip_username: dto.nip_username.trim() } : {}),
        ...(dto.nama_lengkap ? { nama_lengkap: dto.nama_lengkap.trim() } : {}),
        ...(dto.id_role ? { id_role: dto.id_role } : {}),
        id_unit: targetUnit,
        ...(dto.status_aktif !== undefined
          ? { status_aktif: dto.status_aktif }
          : {}),
        ...(passwordHash ? { password_hash: passwordHash } : {}),
      },
      select: {
        id_user: true,
        nip_username: true,
        nama_lengkap: true,
        id_role: true,
        id_unit: true,
        status_aktif: true,
      },
    });
  }

  async toggleStatus(id: string, dto: ToggleUserStatusDto) {
    const existing = await this.prisma.users.findUnique({
      where: { id_user: id },
      select: { id_user: true },
    });
    if (!existing) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }
    return this.prisma.users.update({
      where: { id_user: id },
      data: { status_aktif: dto.status_aktif },
      select: { id_user: true, status_aktif: true },
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.users.findUnique({
      where: { id_user: id },
      select: { id_user: true, nama_lengkap: true },
    });
    if (!existing) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    const [evCount, revCount, audCount, ketCount, pimCount] =
      await Promise.all([
        this.prisma.evidens.count({ where: { id_user_pic: id } }),
        this.prisma.reviews.count({ where: { id_user_reviewer: id } }),
        this.prisma.audit_logs.count({ where: { id_user: id } }),
        this.prisma.rekomendasi_approvals.count({ where: { id_ketua_ski: id } }),
        this.prisma.rekomendasi_approvals.count({ where: { id_pimpinan: id } }),
      ]);

    if (evCount + revCount + audCount + ketCount + pimCount > 0) {
      await this.prisma.users.update({
        where: { id_user: id },
        data: { status_aktif: false },
      });
      return {
        id_user: id,
        deactivated: true,
        message: `Akun "${existing.nama_lengkap}" memiliki riwayat aktivitas sehingga dinonaktifkan (bukan dihapus permanen).`,
      };
    }

    await this.prisma.users.delete({ where: { id_user: id } });
    return {
      id_user: id,
      deactivated: false,
      message: `Akun "${existing.nama_lengkap}" berhasil dihapus.`,
    };
  }

  private async ensureUniqueNip(nip: string, exceptId?: string) {
    const found = await this.prisma.users.findFirst({
      where: {
        nip_username: { equals: nip.trim(), mode: 'insensitive' },
        ...(exceptId ? { id_user: { not: exceptId } } : {}),
      },
      select: { id_user: true },
    });
    if (found) {
      throw new ConflictException('NIP / Username sudah terdaftar.');
    }
  }

  private async ensureRoleExists(idRole: string) {
    const role = await this.prisma.roles.findUnique({
      where: { id_role: idRole },
      select: { id_role: true },
    });
    if (!role) {
      throw new NotFoundException('Peran tidak ditemukan.');
    }
  }

  private async ensureUnitExists(idUnit: string) {
    const unit = await this.prisma.units.findUnique({
      where: { id_unit: idUnit },
      select: { id_unit: true },
    });
    if (!unit) {
      throw new NotFoundException('Unit kerja tidak ditemukan.');
    }
  }
}

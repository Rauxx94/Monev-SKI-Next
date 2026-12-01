import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { buildPermissionMap, type PermissionMap } from './permissions';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.users.findUnique({
      where: { nip_username: dto.nip_username },
      include: { roles: true, units: true },
    });

    if (!user || !user.status_aktif) {
      throw new UnauthorizedException('NIP atau kata sandi tidak valid');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password_hash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('NIP atau kata sandi tidak valid');
    }

    const payload = {
      sub: user.id_user,
      nip: user.nip_username,
      nama: user.nama_lengkap,
      role: user.roles.nama_role,
      id_role: user.id_role,
      id_unit: user.id_unit,
    };

    return {
      access_token: await this.jwtService.signAsync(payload),
      user: {
        id_user: user.id_user,
        nip_username: user.nip_username,
        nama_lengkap: user.nama_lengkap,
        role: user.roles.nama_role,
        unit: user.units?.nama_unit ?? null,
        permissions: await this.getPermissionMap(user.id_role),
      },
    };
  }

  private async getPermissionMap(roleId: string): Promise<PermissionMap> {
    if (roleId === 'role-adm') {
      return buildPermissionMap(roleId, []);
    }

    const records = await this.prisma.role_permissions.findMany({
      where: { id_role: roleId },
    });

    return buildPermissionMap(roleId, records);
  }

  async getProfile(userId: string) {
    const user = await this.prisma.users.findUnique({
      where: { id_user: userId },
      include: { roles: true, units: true },
    });

    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan');
    }

    return {
      id_user: user.id_user,
      nip_username: user.nip_username,
      nama_lengkap: user.nama_lengkap,
      role: user.roles.nama_role,
      unit: user.units?.nama_unit ?? null,
      permissions: await this.getPermissionMap(user.id_role),
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.users.findUnique({
      where: { id_user: userId },
    });

    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan');
    }

    const dataToUpdate: {
      nama_lengkap?: string;
      nip_username?: string;
      password_hash?: string;
    } = {};

    if (dto.nip_username && dto.nip_username !== user.nip_username) {
      if (user.id_role !== 'role-adm') {
        throw new ForbiddenException(
          'Hanya Administrator yang berwenang mengubah NIP / Username.',
        );
      }
      const existingNip = await this.prisma.users.findUnique({
        where: { nip_username: dto.nip_username },
      });
      if (existingNip) {
        throw new UnauthorizedException('NIP / Username sudah terdaftar pada akun lain');
      }
      dataToUpdate.nip_username = dto.nip_username;
    }

    if (dto.nama_lengkap) {
      dataToUpdate.nama_lengkap = dto.nama_lengkap;
    }

    if (dto.password_baru) {
      if (!dto.password_lama) {
        throw new UnauthorizedException('Kata sandi saat ini wajib diisi untuk mengubah kata sandi');
      }

      const isOldPasswordValid = await bcrypt.compare(dto.password_lama, user.password_hash);
      if (!isOldPasswordValid) {
        throw new UnauthorizedException('Kata sandi saat ini tidak cocok');
      }

      dataToUpdate.password_hash = await bcrypt.hash(dto.password_baru, 10);
    }

    const updatedUser = await this.prisma.users.update({
      where: { id_user: userId },
      data: dataToUpdate,
      include: { roles: true, units: true },
    });

    return {
      message: 'Profil berhasil diperbarui',
      user: {
        id_user: updatedUser.id_user,
        nip_username: updatedUser.nip_username,
        nama_lengkap: updatedUser.nama_lengkap,
        role: updatedUser.roles.nama_role,
        unit: updatedUser.units?.nama_unit ?? null,
        permissions: await this.getPermissionMap(updatedUser.id_role),
      },
    };
  }
}
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { SubmitReviewsDto } from './dto/review.dto';

export interface ReviewRequestUser {
  id_user: string;
  id_role: string;
  id_unit: string | null;
}

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) { }

  async getQueue(user: ReviewRequestUser) {
    if (user.id_role === 'role-pic' && !user.id_unit) {
      throw new ForbiddenException('Akun PIC belum terhubung ke unit kerja.');
    }

    const [moduls, units, allEvidens] = await Promise.all([
      this.prisma.moduls.findMany({
        where:
          user.id_role === 'role-pic' && user.id_unit
            ? { id_unit_pic: user.id_unit }
            : {},
        include: {
          units: { select: { nama_unit: true } },
          jadwal_moduls: {
            include: {
              periodes: { select: { nama_periode: true, siklus: true, tahun: true } },
            },
            orderBy: { tenggat_unggah: 'desc' },
            take: 1,
          },
          _count: { select: { indikators: true } },
        },
        orderBy: { nama_modul: 'asc' },
      }),
      this.prisma.units.findMany({
        select: { id_unit: true, nama_unit: true },
        orderBy: { nama_unit: 'asc' },
      }),
      this.prisma.evidens.findMany({
        where: {
          status_eviden: { not: 'n' },
          ...(user.id_role === 'role-pic' && user.id_unit
            ? { indikators: { moduls: { id_unit_pic: user.id_unit } } }
            : {}),
        },
        include: {
          users: { select: { nama_lengkap: true } },
          indikators: {
            include: {
              moduls: {
                include: { units: { select: { id_unit: true, nama_unit: true } } },
              },
            },
          },
          reviews: {
            include: { users: { select: { nama_lengkap: true } } },
            orderBy: { waktu_review: 'desc' },
            take: 1,
          },
        },
        orderBy: [{ versi: 'desc' }, { waktu_unggah: 'desc' }],
      }),
    ]);

    // Ambil versi terbaru per (id_jadwal, id_indikator)
    const latestByPair = new Map<string, (typeof allEvidens)[number]>();
    for (const ev of allEvidens) {
      const key = `${ev.id_jadwal}::${ev.id_indikator}`;
      if (!latestByPair.has(key)) {
        latestByPair.set(key, ev);
      }
    }

    const items = Array.from(latestByPair.values()).map((ev) => {
      const latestReview = ev.reviews[0] ?? null;
      return {
        id_eviden: ev.id_eviden,
        id_jadwal: ev.id_jadwal,
        id_indikator: ev.id_indikator,
        id_user_pic: ev.id_user_pic,
        nama_pic: ev.users.nama_lengkap,
        id_modul: ev.indikators.moduls.id_modul,
        nama_modul: ev.indikators.moduls.nama_modul,
        id_unit: ev.indikators.moduls.units.id_unit,
        nama_unit: ev.indikators.moduls.units.nama_unit,
        deskripsi_indikator: ev.indikators.deskripsi_indikator,
        nomor_urut: ev.indikators.nomor_urut ?? 1,
        input_type: ev.indikators.input_type,
        nama_file: ev.nama_file,
        path_file: ev.path_file,
        ukuran_file_mb: Number(ev.ukuran_file_mb),
        format_file: ev.format_file,
        versi: ev.versi ?? 1,
        status_eviden: ev.status_eviden ?? 'u',
        waktu_unggah: ev.waktu_unggah?.toISOString() ?? null,
        nilai_isian: ev.nilai_isian,
        catatan_temuan: latestReview?.catatan_temuan ?? null,
        status_kesesuaian: latestReview?.status_kesesuaian ?? null,
        nama_reviewer: latestReview?.users?.nama_lengkap ?? null,
        waktu_review: latestReview?.waktu_review?.toISOString() ?? null,
      };
    });

    return {
      moduls: moduls.map((m) => {
        const sch = m.jadwal_moduls[0] ?? null;
        return {
          id_modul: m.id_modul,
          nama_modul: m.nama_modul,
          id_unit_pic: m.id_unit_pic,
          nama_unit: m.units.nama_unit,
          total_indikator: m._count.indikators,
          tenggat_unggah: sch?.tenggat_unggah.toISOString() ?? null,
          is_locked: Boolean(sch?.is_locked),
          nama_periode: sch?.periodes?.nama_periode ?? null,
        };
      }),
      units,
      items,
    };
  }

  async submitReviews(user: ReviewRequestUser, dto: SubmitReviewsDto) {
    for (const rev of dto.reviews) {
      if (rev.status === 'revisi' && (!rev.catatan || !rev.catatan.trim())) {
        throw new BadRequestException(
          'Catatan temuan wajib diisi apabila berkas dikembalikan ke PIC untuk revisi.',
        );
      }
    }

    const ids = dto.reviews.map((r) => r.id_eviden);
    const existingEvidens = await this.prisma.evidens.findMany({
      where: { id_eviden: { in: ids } },
      select: {
        id_eviden: true,
        indikators: { select: { moduls: { select: { nama_modul: true } } } },
      },
    });
    if (existingEvidens.length !== new Set(ids).size) {
      throw new NotFoundException('Sebagian data eviden tidak ditemukan.');
    }
    const moduleNames = Array.from(
      new Set(
        existingEvidens
          .map((e) => e.indikators?.moduls?.nama_modul)
          .filter((name): name is string => Boolean(name)),
      ),
    );

    await this.prisma.$transaction(async (tx) => {
      for (const rev of dto.reviews) {
        const statusEviden =
          rev.status === 'final' ? 'f' : rev.status === 'revisi' ? 'r' : 'a';
        const statusKesesuaian =
          rev.status === 'revisi' ? 'tidak_sesuai' : 'sesuai';

        await tx.evidens.update({
          where: { id_eviden: rev.id_eviden },
          data: { status_eviden: statusEviden },
        });

        await tx.reviews.deleteMany({
          where: { id_eviden: rev.id_eviden },
        });

        await tx.reviews.create({
          data: {
            id_review: randomUUID(),
            id_eviden: rev.id_eviden,
            id_user_reviewer: user.id_user,
            status_kesesuaian: statusKesesuaian,
            catatan_temuan: rev.catatan?.trim() || null,
          },
        });
      }
    });

    return {
      updated: dto.reviews.length,
      nama_modul: moduleNames.join(', '),
      message: `${dto.reviews.length} berkas eviden berhasil dievaluasi.`,
    };
  }

  async finalizeModule(idModul: string) {
    const modul = await this.prisma.moduls.findUnique({
      where: { id_modul: idModul },
      select: { id_modul: true, nama_modul: true },
    });
    if (!modul) {
      throw new NotFoundException('Modul pengawasan tidak ditemukan.');
    }

    const result = await this.prisma.evidens.updateMany({
      where: {
        indikators: { id_modul: idModul },
        status_eviden: { in: ['p', 'a'] },
      },
      data: { status_eviden: 'f' },
    });

    return {
      id_modul: idModul,
      nama_modul: modul.nama_modul,
      updated: result.count,
      message: `Seluruh berkas modul "${modul.nama_modul}" telah dinyatakan Selesai.`,
    };
  }
}

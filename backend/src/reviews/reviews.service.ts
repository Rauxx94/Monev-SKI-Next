import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { parseWibDateTime } from '../schedules/wib-datetime.util';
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
              periodes: {
                select: {
                  nama_periode: true,
                  siklus: true,
                  tahun: true,
                  jumlah_review: true,
                  review_ke: true,
                },
              },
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
          },
          jadwal_moduls: {
            include: {
              periodes: { select: { jumlah_review: true, review_ke: true } },
            },
          },
        },
        orderBy: [{ waktu_unggah: 'desc' }, { versi: 'desc' }],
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
        review_count: ev.reviews.length,
        review_ke: latestReview?.review_ke ?? Math.max(1, ev.reviews.length),
        target_review: ev.jadwal_moduls.periodes.jumlah_review ?? 1,
        review_history: [...ev.reviews]
          .sort((a, b) => a.review_ke - b.review_ke)
          .map((r) => ({
            review_ke: r.review_ke,
            status_kesesuaian: r.status_kesesuaian,
            catatan_temuan: r.catatan_temuan,
            waktu_review: r.waktu_review?.toISOString() ?? null,
            nama_reviewer: r.users?.nama_lengkap ?? '-',
          })),
      };
    });

    const maxReviewByModule = new Map<string, number>();
    for (const item of items) {
      const currentMax = maxReviewByModule.get(item.id_modul) ?? 1;
      const itemRound = Math.max(1, item.review_count || item.review_ke || 1);
      if (itemRound > currentMax) {
        maxReviewByModule.set(item.id_modul, itemRound);
      }
    }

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
          jumlah_review: sch?.periodes?.jumlah_review ?? 1,
          review_ke: maxReviewByModule.get(m.id_modul) ?? 1,
          target_tahap: sch?.jadwal_tahapan
            ? (sch.target_tahap ?? 1)
            : Math.max(sch?.target_tahap ?? 1, sch?.periodes?.jumlah_review ?? 1),
          tahap_aktif: sch?.tahap_aktif ?? 1,
          jadwal_tahapan: sch?.jadwal_tahapan ?? null,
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
        status_eviden: true,
        _count: { select: { reviews: true } },
        indikators: { select: { moduls: { select: { nama_modul: true } } } },
      },
    });
    if (existingEvidens.length !== new Set(ids).size) {
      throw new NotFoundException('Sebagian data eviden tidak ditemukan.');
    }

    const evMap = new Map(existingEvidens.map((e) => [e.id_eviden, e]));
    for (const rev of dto.reviews) {
      const existing = evMap.get(rev.id_eviden);
      if (rev.status === 'final' && existing?.status_eviden !== 'p') {
        throw new BadRequestException(
          'Berkas hanya dapat dinyatakan Selesai setelah disetujui Pimpinan. Gunakan status Pending untuk menunda ke review berikutnya.',
        );
      }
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
        const existing = evMap.get(rev.id_eviden);
        const statusEviden =
          rev.status === 'final'
            ? 'f'
            : rev.status === 'revisi'
              ? 'r'
              : rev.status === 'pending'
                ? 't'
                : 'a';
        const statusKesesuaian =
          rev.status === 'revisi'
            ? 'tidak_sesuai'
            : rev.status === 'pending'
              ? 'pending'
              : 'sesuai';

        await tx.evidens.update({
          where: { id_eviden: rev.id_eviden },
          data: { status_eviden: statusEviden },
        });

        await tx.reviews.create({
          data: {
            id_review: randomUUID(),
            id_eviden: rev.id_eviden,
            id_user_reviewer: user.id_user,
            status_kesesuaian: statusKesesuaian,
            catatan_temuan: rev.catatan?.trim() || null,
            review_ke: (existing?._count?.reviews ?? 0) + 1,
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
      select: {
        id_modul: true,
        nama_modul: true,
        jadwal_moduls: {
          include: { periodes: { select: { jumlah_review: true } } },
          orderBy: { tenggat_unggah: 'desc' },
          take: 1,
        },
      },
    });
    if (!modul) {
      throw new NotFoundException('Modul pengawasan tidak ditemukan.');
    }

    const sch = modul.jadwal_moduls[0] ?? null;
    const targetTahap = sch?.jadwal_tahapan
      ? (sch.target_tahap ?? 1)
      : Math.max(sch?.target_tahap ?? 1, sch?.periodes?.jumlah_review ?? 1);
    const tahapAktif = sch?.tahap_aktif ?? 1;

    if (sch && tahapAktif < targetTahap) {
      const nextTahap = tahapAktif + 1;
      const stages = Array.isArray(sch.jadwal_tahapan)
        ? (sch.jadwal_tahapan as Array<{
          tahap?: number;
          mulai_penilaian?: string;
          tenggat_unggah?: string;
        }>)
        : [];
      const nextStage = stages.find((s) => s.tahap === nextTahap);

      const updatedCount = await this.prisma.$transaction(async (tx) => {
        await tx.jadwal_moduls.update({
          where: { id_jadwal: sch.id_jadwal },
          data: {
            tahap_aktif: nextTahap,
            is_locked: false,
            ...(nextStage?.mulai_penilaian
              ? {
                mulai_penilaian: parseWibDateTime(
                  nextStage.mulai_penilaian,
                  '00:00:00',
                ),
              }
              : {}),
            ...(nextStage?.tenggat_unggah
              ? {
                tenggat_unggah: parseWibDateTime(
                  nextStage.tenggat_unggah,
                  '23:59:59',
                ),
              }
              : {}),
          },
        });

        const evUpdate = await tx.evidens.updateMany({
          where: {
            id_jadwal: sch.id_jadwal,
            status_eviden: { in: ['p', 'a'] },
          },
          data: { status_eviden: 't' },
        });

        // Bersihkan rekomendasi tahap sebelumnya agar Ketua SKI dapat mengirim
        // rekomendasi baru untuk tahap berikutnya setelah review selesai.
        await tx.rekomendasi_approvals.deleteMany({
          where: {
            id_modul: idModul,
            id_jadwal: sch.id_jadwal,
          },
        });

        return evUpdate.count;
      });

      return {
        id_modul: idModul,
        nama_modul: modul.nama_modul,
        advanced: true,
        tahap_aktif: nextTahap,
        target_tahap: targetTahap,
        updated: updatedCount,
        message: `Tahap ${tahapAktif} selesai! Modul "${modul.nama_modul}" berlanjut ke Tahap ${nextTahap}/${targetTahap} (Pending).`,
      };
    }

    const result = await this.prisma.evidens.updateMany({
      where: {
        ...(sch ? { id_jadwal: sch.id_jadwal } : { indikators: { id_modul: idModul } }),
        status_eviden: { in: ['p', 'a'] },
      },
      data: { status_eviden: 'f' },
    });

    return {
      id_modul: idModul,
      nama_modul: modul.nama_modul,
      advanced: false,
      tahap_aktif: tahapAktif,
      target_tahap: targetTahap,
      updated: result.count,
      message: `Seluruh berkas modul "${modul.nama_modul}" telah dinyatakan Selesai Final.`,
    };
  }
}

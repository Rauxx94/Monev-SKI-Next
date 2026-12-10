import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateRecommendationDto,
  LeaderBulkApproveDto,
  LeaderDecisionDto,
} from './dto/approval.dto';

export interface ApprovalRequestUser {
  id_user: string;
  id_role: string;
  id_unit: string | null;
}

@Injectable()
export class ApprovalsService {
  constructor(private readonly prisma: PrismaService) { }

  async getLeaderQueue() {
    const [allEvidens, recommendations] = await Promise.all([
      this.prisma.evidens.findMany({
        where: {
          status_eviden: { in: ['a', 'p', 'f', 'r'] },
        },
        include: {
          users: { select: { nama_lengkap: true } },
          jadwal_moduls: {
            select: {
              tahap_aktif: true,
              target_tahap: true,
              jadwal_tahapan: true,
              periodes: { select: { jumlah_review: true } },
            },
          },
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
      this.prisma.rekomendasi_approvals.findMany({
        include: {
          moduls: { select: { nama_modul: true } },
          users_rekomendasi_approvals_id_ketua_skiTousers: {
            select: { nama_lengkap: true },
          },
          users_rekomendasi_approvals_id_pimpinanTousers: {
            select: { nama_lengkap: true },
          },
        },
        orderBy: { id_rekomendasi: 'desc' },
      }),
    ]);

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
        tahap_aktif: ev.jadwal_moduls.tahap_aktif ?? 1,
        target_tahap: ev.jadwal_moduls.jadwal_tahapan
          ? (ev.jadwal_moduls.target_tahap ?? 1)
          : Math.max(
              ev.jadwal_moduls.target_tahap ?? 1,
              ev.jadwal_moduls.periodes?.jumlah_review ?? 1,
            ),
        jadwal_tahapan: ev.jadwal_moduls.jadwal_tahapan ?? null,
      };
    });

    return {
      items,
      recommendations: recommendations.map((rec) => ({
        id_rekomendasi: rec.id_rekomendasi,
        id_jadwal: rec.id_jadwal,
        id_modul: rec.id_modul,
        nama_modul: rec.moduls.nama_modul,
        nama_ketua:
          rec.users_rekomendasi_approvals_id_ketua_skiTousers.nama_lengkap,
        nama_pimpinan:
          rec.users_rekomendasi_approvals_id_pimpinanTousers?.nama_lengkap ??
          null,
        poin_rekomendasi: rec.poin_rekomendasi,
        status_approval_ketua: rec.status_approval_ketua,
        is_dilihat_pimpinan: Boolean(rec.is_dilihat_pimpinan),
        waktu_dilihat_pimpinan:
          rec.waktu_dilihat_pimpinan?.toISOString() ?? null,
        keputusan_pimpinan: rec.keputusan_pimpinan ?? 'Menunggu',
        catatan_disposisi: rec.catatan_disposisi,
        waktu_keputusan: rec.waktu_keputusan?.toISOString() ?? null,
      })),
    };
  }

  async markRecommendationSeen(idRekomendasi: string) {
    const rec = await this.prisma.rekomendasi_approvals.findUnique({
      where: { id_rekomendasi: idRekomendasi },
    });
    if (!rec) {
      throw new NotFoundException('Data rekomendasi tidak ditemukan.');
    }

    return this.prisma.rekomendasi_approvals.update({
      where: { id_rekomendasi: idRekomendasi },
      data: {
        is_dilihat_pimpinan: true,
        waktu_dilihat_pimpinan: rec.waktu_dilihat_pimpinan ?? new Date(),
      },
      include: { moduls: { select: { nama_modul: true } } },
    });
  }

  async leaderBulkApprove(
    user: ApprovalRequestUser,
    dto: LeaderBulkApproveDto,
  ) {
    const targetEvidens = await this.prisma.evidens.findMany({
      where: { id_eviden: { in: dto.ids } },
      include: {
        indikators: {
          select: { id_modul: true, moduls: { select: { nama_modul: true } } },
        },
      },
    });
    if (targetEvidens.length === 0) {
      throw new NotFoundException('Berkas eviden yang dipilih tidak ditemukan.');
    }

    const affectedPairs = new Map<string, { id_modul: string; id_jadwal: string }>();
    for (const e of targetEvidens) {
      affectedPairs.set(`${e.indikators.id_modul}::${e.id_jadwal}`, {
        id_modul: e.indikators.id_modul,
        id_jadwal: e.id_jadwal,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.evidens.updateMany({
        where: { id_eviden: { in: dto.ids } },
        data: { status_eviden: 'p' },
      });

      for (const pair of affectedPairs.values()) {
        const remainingPending = await tx.evidens.count({
          where: {
            id_jadwal: pair.id_jadwal,
            indikators: { id_modul: pair.id_modul },
            status_eviden: 'a',
          },
        });
        if (remainingPending === 0) {
          await tx.rekomendasi_approvals.updateMany({
            where: { id_modul: pair.id_modul, id_jadwal: pair.id_jadwal },
            data: {
              keputusan_pimpinan: 'Disetujui',
              is_dilihat_pimpinan: true,
              waktu_dilihat_pimpinan: new Date(),
              id_pimpinan: user.id_user,
              waktu_keputusan: new Date(),
            },
          });
        }
      }
    });

    const moduleNames = Array.from(
      new Set(
        targetEvidens
          .map((e) => e.indikators?.moduls?.nama_modul)
          .filter((name): name is string => Boolean(name)),
      ),
    );

    return {
      updated: targetEvidens.length,
      nama_modul: moduleNames.join(', '),
      message: `${targetEvidens.length} berkas berhasil disetujui dan dikembalikan ke Tim SKI.`,
    };
  }

  async leaderDecision(user: ApprovalRequestUser, dto: LeaderDecisionDto) {
    const catatan = dto.catatan_disposisi?.trim() ?? '';
    const isApprove =
      dto.keputusan === 'Setuju' || dto.keputusan === 'Disetujui';
    const isRejectToSki = dto.keputusan === 'Ditolak';
    const isRevisionToPic =
      dto.keputusan === 'Revisi' || dto.keputusan === 'Disposisi';

    if ((isRejectToSki || isRevisionToPic) && !catatan) {
      throw new BadRequestException(
        isRejectToSki
          ? 'Catatan penolakan wajib diisi untuk dikembalikan ke Tim SKI.'
          : 'Catatan instruksi revisi wajib diisi untuk perbaikan oleh PIC.',
      );
    }

    if (dto.id_eviden) {
      const ev = await this.prisma.evidens.findUnique({
        where: { id_eviden: dto.id_eviden },
        include: { indikators: { select: { id_modul: true } } },
      });
      if (!ev) {
        throw new NotFoundException('Berkas eviden tidak ditemukan.');
      }

      await this.prisma.$transaction(async (tx) => {
        if (isApprove) {
          await tx.evidens.update({
            where: { id_eviden: ev.id_eviden },
            data: { status_eviden: 'p' },
          });
          if (catatan) {
            const existingRev = await tx.reviews.findFirst({
              where: { id_eviden: ev.id_eviden },
              orderBy: { waktu_review: 'desc' },
            });
            if (existingRev) {
              await tx.reviews.update({
                where: { id_review: existingRev.id_review },
                data: {
                  catatan_temuan: `${existingRev.catatan_temuan ?? ''}\n[Disposisi Pimpinan]: ${catatan}`.trim(),
                },
              });
            }
          }
          const remaining = await tx.evidens.count({
            where: {
              ...(ev.id_jadwal ? { id_jadwal: ev.id_jadwal } : {}),
              indikators: { id_modul: ev.indikators.id_modul },
              status_eviden: 'a',
            },
          });
          if (remaining === 0) {
            await tx.rekomendasi_approvals.updateMany({
              where: {
                id_modul: ev.indikators.id_modul,
                ...(ev.id_jadwal ? { id_jadwal: ev.id_jadwal } : {}),
              },
              data: {
                keputusan_pimpinan: 'Disetujui',
                is_dilihat_pimpinan: true,
                waktu_dilihat_pimpinan: new Date(),
                id_pimpinan: user.id_user,
                waktu_keputusan: new Date(),
              },
            });
          }
        } else {
          const nextStatus = isRejectToSki ? 'u' : 'r';
          const prefix = isRejectToSki
            ? 'Penolakan Pimpinan (Kembali ke SKI): '
            : 'Instruksi Revisi Pimpinan (Kembali ke PIC): ';

          await tx.evidens.update({
            where: { id_eviden: ev.id_eviden },
            data: { status_eviden: nextStatus },
          });
          await tx.reviews.deleteMany({
            where: { id_eviden: ev.id_eviden },
          });
          await tx.reviews.create({
            data: {
              id_review: randomUUID(),
              id_eviden: ev.id_eviden,
              id_user_reviewer: user.id_user,
              status_kesesuaian: 'tidak_sesuai',
              catatan_temuan: `${prefix}${catatan}`,
            },
          });
        }
      });

      const modul = this.prisma.moduls
        ? await this.prisma.moduls.findUnique({
          where: { id_modul: ev.indikators.id_modul },
          select: { nama_modul: true },
        })
        : null;

      return {
        nama_modul: modul?.nama_modul ?? ev.indikators.id_modul,
        message: isApprove
          ? 'Persetujuan Pimpinan berhasil diberikan. Berkas dikembalikan ke Tim SKI untuk penyelesaian akhir.'
          : isRejectToSki
            ? 'Berkas ditolak dan dikembalikan ke antrean Review SKI.'
            : 'Instruksi revisi berhasil dikirim ke PIC.',
      };
    }

    if (dto.id_rekomendasi || dto.id_modul) {
      const rec = dto.id_rekomendasi
        ? await this.prisma.rekomendasi_approvals.findUnique({
          where: { id_rekomendasi: dto.id_rekomendasi },
        })
        : await this.prisma.rekomendasi_approvals.findFirst({
          where: {
            id_modul: dto.id_modul,
            ...(dto.id_jadwal ? { id_jadwal: dto.id_jadwal } : {}),
          },
          orderBy: { id_rekomendasi: 'desc' },
        });

      const targetModulId = rec?.id_modul ?? dto.id_modul;
      const targetJadwalId = rec?.id_jadwal ?? dto.id_jadwal;
      if (!targetModulId) {
        throw new NotFoundException('Data rekomendasi atau modul tidak ditemukan.');
      }

      await this.prisma.$transaction(async (tx) => {
        if (rec) {
          await tx.rekomendasi_approvals.update({
            where: { id_rekomendasi: rec.id_rekomendasi },
            data: {
              keputusan_pimpinan: isApprove
                ? 'Disetujui'
                : isRejectToSki
                  ? 'Ditolak'
                  : 'Revisi',
              catatan_disposisi: catatan || null,
              is_dilihat_pimpinan: true,
              waktu_dilihat_pimpinan: rec.waktu_dilihat_pimpinan ?? new Date(),
              id_pimpinan: user.id_user,
              waktu_keputusan: new Date(),
            },
          });
        }

        const scopeWhere = {
          ...(targetJadwalId ? { id_jadwal: targetJadwalId } : {}),
          indikators: { id_modul: targetModulId },
          ...(isApprove ? { status_eviden: { not: 'f' } } : { status_eviden: { in: ['a', 'p', 'u'] } }),
        };

        if (!isApprove && catatan) {
          const affectedEvs = await tx.evidens.findMany({
            where: scopeWhere,
            select: { id_eviden: true },
          });
          const prefix = isRejectToSki
            ? 'Penolakan Pimpinan (Kembali ke SKI): '
            : 'Instruksi Revisi Pimpinan (Kembali ke PIC): ';
          for (const item of affectedEvs) {
            await tx.reviews.create({
              data: {
                id_review: randomUUID(),
                id_eviden: item.id_eviden,
                id_user_reviewer: user.id_user,
                status_kesesuaian: 'tidak_sesuai',
                catatan_temuan: `${prefix}${catatan}`,
              },
            });
          }
        }

        await tx.evidens.updateMany({
          where: scopeWhere,
          data: {
            status_eviden: isApprove ? 'p' : isRejectToSki ? 'u' : 'r',
          },
        });
      });

      const modul = this.prisma.moduls
        ? await this.prisma.moduls.findUnique({
          where: { id_modul: targetModulId },
          select: { nama_modul: true },
        })
        : null;

      return {
        nama_modul: modul?.nama_modul ?? targetModulId,
        message: isApprove
          ? 'Persetujuan Pimpinan untuk modul berhasil dicatat.'
          : isRejectToSki
            ? 'Rekomendasi ditolak dan dikembalikan ke Tim SKI.'
            : 'Instruksi revisi modul berhasil dikirim ke PIC.',
      };
    }

    throw new BadRequestException(
      'Sertakan id_eviden, id_rekomendasi, atau id_modul.',
    );
  }

  async upsertRecommendation(
    user: ApprovalRequestUser,
    dto: CreateRecommendationDto,
  ) {
    const existing = await this.prisma.rekomendasi_approvals.findFirst({
      where: { id_modul: dto.id_modul, id_jadwal: dto.id_jadwal },
    });

    if (existing?.keputusan_pimpinan === 'Disetujui') {
      throw new BadRequestException(
        'Rekomendasi resmi untuk jadwal modul ini telah disetujui Pimpinan.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (existing) {
        await tx.rekomendasi_approvals.update({
          where: { id_rekomendasi: existing.id_rekomendasi },
          data: {
            poin_rekomendasi: dto.poin_rekomendasi.trim(),
            status_approval_ketua: 'Disetujui',
            is_dilihat_pimpinan: false,
            waktu_dilihat_pimpinan: null,
            keputusan_pimpinan: 'Menunggu',
            catatan_disposisi: null,
            id_pimpinan: null,
            waktu_keputusan: null,
          },
        });
      } else {
        await tx.rekomendasi_approvals.create({
          data: {
            id_rekomendasi: randomUUID(),
            id_jadwal: dto.id_jadwal,
            id_modul: dto.id_modul,
            id_ketua_ski: user.id_user,
            poin_rekomendasi: dto.poin_rekomendasi.trim(),
            status_approval_ketua: 'Disetujui',
            is_dilihat_pimpinan: false,
            keputusan_pimpinan: 'Menunggu',
          },
        });
      }

      await tx.evidens.updateMany({
        where: {
          id_jadwal: dto.id_jadwal,
          indikators: { id_modul: dto.id_modul },
          status_eviden: 'u',
        },
        data: { status_eviden: 'a' },
      });
    });

    const modul = this.prisma.moduls
      ? await this.prisma.moduls.findUnique({
        where: { id_modul: dto.id_modul },
        select: { nama_modul: true },
      })
      : null;

    return {
      nama_modul: modul?.nama_modul ?? dto.id_modul,
      message: 'Rekomendasi resmi pengawasan berhasil dikirim ke Meja Pimpinan.',
    };
  }
}

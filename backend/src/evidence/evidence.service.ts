import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { resolve, join, basename, extname } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { validateUploadedEvidenceFile } from '../common/utils/file-validator.util';
import {
  buildDocumentPreviewHtml,
  readModuleTemplates,
} from '../modules/modules.service';
import type { UploadEvidenceDto } from './dto/evidence.dto';

export interface EvidenceRequestUser {
  id_user: string;
  id_role: string;
  id_unit: string | null;
}

const UPLOADS_EVIDENS_ROOT = resolve(join(__dirname, '..', '..', 'uploads', 'evidens'));
const UPLOADS_TEMPLATES_ROOT = resolve(join(__dirname, '..', '..', 'uploads', 'templates'));

function detectCloudProviderFormat(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('drive.google.com') || lower.includes('docs.google.com')) {
    return 'gdrive';
  }
  if (
    lower.includes('onedrive') ||
    lower.includes('sharepoint.com') ||
    lower.includes('1drv.ms')
  ) {
    return 'onedrive';
  }
  if (lower.includes('dropbox.com')) {
    return 'dropbox';
  }
  return 'link';
}

function getDefaultLinkTitle(formatFile: string): string {
  if (formatFile === 'gdrive') return 'Tautan Google Drive';
  if (formatFile === 'onedrive') return 'Tautan Microsoft OneDrive';
  if (formatFile === 'dropbox') return 'Tautan Dropbox';
  return 'Tautan Dokumen Eksternal';
}

function getDefaultStructuredTitle(tipe: string): string {
  if (tipe === 'numeric') return 'Data Isian Kuantitatif / Angka';
  if (tipe === 'binary_score') return 'Checklist Pemenuhan Biner KKR';
  if (tipe === 'pbj_matrix') return 'Matriks 4 Tepat Kepatuhan PBJ';
  if (tipe === 'risk_scale') return 'Penetapan Skala Level Risiko';
  return 'Data Isian Tagihan';
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 3)}...`;
}

export function extractFolderLabel(nilaiIsian: string | null): string | null {
  if (!nilaiIsian) return null;
  try {
    const parsed: unknown = JSON.parse(nilaiIsian);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      '_folder' in parsed &&
      typeof (parsed as { _folder?: unknown })._folder === 'string'
    ) {
      const folder = (parsed as { _folder: string })._folder.trim();
      return folder || null;
    }
  } catch {
    return null;
  }
  return null;
}

function attachFolderLabel(
  nilaiIsian: string | null,
  folderLabel?: string,
): string | null {
  const cleanFolder = folderLabel?.trim();
  if (!cleanFolder) return nilaiIsian;
  if (!nilaiIsian) {
    return JSON.stringify({ _folder: cleanFolder });
  }
  try {
    const parsed: unknown = JSON.parse(nilaiIsian);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return JSON.stringify({
        ...(parsed as Record<string, unknown>),
        _folder: cleanFolder,
      });
    }
  } catch {
    return JSON.stringify({ _folder: cleanFolder, value: nilaiIsian });
  }
  return nilaiIsian;
}

function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new BadRequestException(
      'Format tautan/URL tidak valid. Pastikan alamat URL lengkap dan benar.',
    );
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestException('Tautan harus menggunakan protokol HTTP atau HTTPS.');
  }
  return parsed.toString();
}

@Injectable()
export class EvidenceService {
  constructor(private readonly prisma: PrismaService) { }

  async getCatalog(user: EvidenceRequestUser) {
    if (user.id_role === 'role-pic' && !user.id_unit) {
      throw new ForbiddenException('Akun PIC belum terhubung ke unit kerja.');
    }

    const moduls = await this.prisma.moduls.findMany({
      where: {
        status_template: 'terbit',
        jadwal_moduls: { some: {} },
        ...(user.id_role === 'role-pic' && user.id_unit
          ? { id_unit_pic: user.id_unit }
          : {}),
      },
      include: {
        units: { select: { nama_unit: true } },
        indikators: { orderBy: { nomor_urut: 'asc' } },
        jadwal_moduls: {
          include: { periodes: true },
          orderBy: { tenggat_unggah: 'desc' },
        },
        rekomendasi_approvals: {
          orderBy: { id_rekomendasi: 'desc' },
        },
      },
      orderBy: { nama_modul: 'asc' },
    });

    const moduleIds = moduls.map((m) => m.id_modul);
    if (moduleIds.length === 0) {
      return [];
    }

    const allEvidens = await this.prisma.evidens.findMany({
      where: {
        indikators: { id_modul: { in: moduleIds } },
      },
      include: {
        reviews: {
          include: {
            users: { select: { nama_lengkap: true } },
          },
          orderBy: { waktu_review: 'desc' },
          take: 1,
        },
        users: { select: { nama_lengkap: true } },
      },
      orderBy: [{ waktu_unggah: 'desc' }, { versi: 'desc' }],
    });

    return moduls.map((modul) => {
      const activeSchedule = modul.jadwal_moduls[0] ?? null;
      const indIds = new Set(modul.indikators.map((i) => i.id_indikator));
      const latestByIndicator = new Map<string, (typeof allEvidens)[number]>();

      for (const ev of allEvidens) {
        if (!indIds.has(ev.id_indikator)) continue;
        if (activeSchedule && ev.id_jadwal !== activeSchedule.id_jadwal) continue;
        if (!latestByIndicator.has(ev.id_indikator)) {
          latestByIndicator.set(ev.id_indikator, ev);
        }
      }

      const evidens = Array.from(latestByIndicator.values()).map((ev) => {
        const latestReview = ev.reviews[0] ?? null;
        return {
          id_eviden: ev.id_eviden,
          id_jadwal: ev.id_jadwal,
          id_indikator: ev.id_indikator,
          id_user_pic: ev.id_user_pic,
          nama_pic: ev.users.nama_lengkap,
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
        };
      });

      return {
        id_modul: modul.id_modul,
        nama_modul: modul.nama_modul,
        jenis_template: modul.jenis_template,
        file_referensi: modul.file_referensi,
        templates: readModuleTemplates(modul.id_modul, modul.file_referensi),
        status_template: modul.status_template,
        id_unit_pic: modul.id_unit_pic,
        nama_unit: modul.units.nama_unit,
        module_type: modul.module_type,
        active_schedule: activeSchedule
          ? {
            id_jadwal: activeSchedule.id_jadwal,
            id_periode: activeSchedule.id_periode,
            tenggat_unggah: activeSchedule.tenggat_unggah.toISOString(),
            mulai_penilaian: activeSchedule.mulai_penilaian.toISOString(),
            is_locked: Boolean(activeSchedule.is_locked),
            nama_periode: activeSchedule.periodes.nama_periode,
            siklus: activeSchedule.periodes.siklus,
            tahun: activeSchedule.periodes.tahun,
            target_tahap: activeSchedule.jadwal_tahapan
              ? (activeSchedule.target_tahap ?? 1)
              : Math.max(
                  activeSchedule.target_tahap ?? 1,
                  activeSchedule.periodes.jumlah_review ?? 1,
                ),
            tahap_aktif: activeSchedule.tahap_aktif ?? 1,
            jadwal_tahapan: activeSchedule.jadwal_tahapan ?? null,
          }
          : null,
        schedules: modul.jadwal_moduls.map((j) => ({
          id_jadwal: j.id_jadwal,
          id_periode: j.id_periode,
          tenggat_unggah: j.tenggat_unggah.toISOString(),
          mulai_penilaian: j.mulai_penilaian.toISOString(),
          is_locked: Boolean(j.is_locked),
          nama_periode: j.periodes.nama_periode,
          siklus: j.periodes.siklus,
          tahun: j.periodes.tahun,
        })),
        indikators: modul.indikators,
        evidens,
        rekomendasi: activeSchedule
          ? (modul.rekomendasi_approvals.find(
              (r) => r.id_jadwal === activeSchedule.id_jadwal,
            ) ?? null)
          : null,
      };
    });
  }

  async getModuleDetail(
    idModul: string,
    user: EvidenceRequestUser,
    idJadwal?: string,
  ) {
    if (user.id_role === 'role-pic' && !user.id_unit) {
      throw new ForbiddenException('Akun PIC belum terhubung ke unit kerja.');
    }

    const modul = await this.prisma.moduls.findUnique({
      where: { id_modul: idModul },
      include: {
        units: { select: { nama_unit: true } },
        indikators: { orderBy: { nomor_urut: 'asc' } },
        jadwal_moduls: {
          include: { periodes: true },
          orderBy: { tenggat_unggah: 'desc' },
        },
        rekomendasi_approvals: {
          orderBy: { id_rekomendasi: 'desc' },
        },
      },
    });

    if (!modul || modul.status_template !== 'terbit') {
      throw new NotFoundException('Modul pengawasan terbit tidak ditemukan.');
    }

    if (user.id_role === 'role-pic' && modul.id_unit_pic !== user.id_unit) {
      throw new ForbiddenException('Anda hanya dapat mengakses modul milik unit kerja Anda.');
    }

    const activeSchedule =
      (idJadwal
        ? modul.jadwal_moduls.find((j) => j.id_jadwal === idJadwal)
        : modul.jadwal_moduls[0]) ?? null;

    if (!activeSchedule) {
      throw new NotFoundException('Jadwal pengawasan untuk modul ini belum tersedia.');
    }

    const [evidensRaw, allScheduleEvidens] = await Promise.all([
      this.prisma.evidens.findMany({
        where: {
          id_jadwal: activeSchedule.id_jadwal,
          indikators: { id_modul: modul.id_modul },
        },
        include: {
          reviews: {
            include: { users: { select: { nama_lengkap: true } } },
            orderBy: { waktu_review: 'desc' },
            take: 1,
          },
          users: { select: { nama_lengkap: true } },
        },
        orderBy: [{ waktu_unggah: 'desc' }, { versi: 'desc' }],
      }),
      this.prisma.evidens.findMany({
        where: {
          indikators: { id_modul: modul.id_modul },
          status_eviden: { not: 'n' },
        },
        select: {
          id_jadwal: true,
          id_indikator: true,
          status_eviden: true,
        },
        orderBy: [{ waktu_unggah: 'desc' }, { versi: 'desc' }],
      }),
    ]);

    const versionsByIndicator: Record<
      string,
      Array<{
        id_eviden: string;
        id_jadwal: string;
        id_indikator: string;
        id_user_pic: string;
        nama_pic: string;
        nama_file: string;
        path_file: string;
        ukuran_file_mb: number;
        format_file: string;
        versi: number;
        status_eviden: string;
        waktu_unggah: string | null;
        nilai_isian: string | null;
        catatan_temuan: string | null;
        status_kesesuaian: string | null;
        nama_reviewer: string | null;
      }>
    > = {};

    for (const ev of evidensRaw) {
      const latestReview = ev.reviews[0] ?? null;
      const mapped = {
        id_eviden: ev.id_eviden,
        id_jadwal: ev.id_jadwal,
        id_indikator: ev.id_indikator,
        id_user_pic: ev.id_user_pic,
        nama_pic: ev.users.nama_lengkap,
        nama_file: ev.nama_file,
        path_file: ev.path_file,
        ukuran_file_mb: Number(ev.ukuran_file_mb),
        format_file: ev.format_file,
        versi: ev.versi ?? 1,
        status_eviden: ev.status_eviden ?? 'u',
        waktu_unggah: ev.waktu_unggah?.toISOString() ?? null,
        nilai_isian: ev.nilai_isian,
        folder_label: extractFolderLabel(ev.nilai_isian),
        catatan_temuan: latestReview?.catatan_temuan ?? null,
        status_kesesuaian: latestReview?.status_kesesuaian ?? null,
        nama_reviewer: latestReview?.users?.nama_lengkap ?? null,
      };
      if (!versionsByIndicator[ev.id_indikator]) {
        versionsByIndicator[ev.id_indikator] = [];
      }
      versionsByIndicator[ev.id_indikator].push(mapped);
    }

    const latestBySlot = new Map<string, (typeof versionsByIndicator)[string][number]>();
    for (const list of Object.values(versionsByIndicator)) {
      for (const item of list) {
        const slotKey = `${item.id_indikator}::${item.nama_file.toLowerCase()}`;
        if (!latestBySlot.has(slotKey)) {
          latestBySlot.set(slotKey, item);
        }
      }
    }
    const latestEvidens = Array.from(latestBySlot.values());

    const recentAudit = await this.prisma.audit_logs.findMany({
      where: {
        OR: [
          { objek_target: { contains: modul.nama_modul, mode: 'insensitive' } },
          { objek_target: { contains: modul.id_modul, mode: 'insensitive' } },
        ],
        NOT: [
          { jenis_aksi: { contains: 'login', mode: 'insensitive' } },
          { jenis_aksi: { contains: 'logout', mode: 'insensitive' } },
        ],
      },
      include: { users: { select: { nama_lengkap: true } } },
      orderBy: { timestamp_aktivitas: 'desc' },
      take: 20,
    });

    const now = new Date();
    const isDeadlinePassed = now.getTime() > activeSchedule.tenggat_unggah.getTime();
    const isLocked = Boolean(activeSchedule.is_locked) || isDeadlinePassed;

    return {
      modul: {
        id_modul: modul.id_modul,
        nama_modul: modul.nama_modul,
        jenis_template: modul.jenis_template,
        file_referensi: modul.file_referensi,
        templates: readModuleTemplates(modul.id_modul, modul.file_referensi),
        status_template: modul.status_template,
        id_unit_pic: modul.id_unit_pic,
        nama_unit: modul.units.nama_unit,
        module_type: modul.module_type,
      },
      schedule: {
        id_jadwal: activeSchedule.id_jadwal,
        id_periode: activeSchedule.id_periode,
        tenggat_unggah: activeSchedule.tenggat_unggah.toISOString(),
        mulai_penilaian: activeSchedule.mulai_penilaian.toISOString(),
        is_locked: Boolean(activeSchedule.is_locked),
        is_deadline_passed: isDeadlinePassed,
        is_effective_locked: isLocked,
        nama_periode: activeSchedule.periodes.nama_periode,
        siklus: activeSchedule.periodes.siklus,
        tahun: activeSchedule.periodes.tahun,
        target_tahap: activeSchedule.jadwal_tahapan
          ? (activeSchedule.target_tahap ?? 1)
          : Math.max(
              activeSchedule.target_tahap ?? 1,
              activeSchedule.periodes.jumlah_review ?? 1,
            ),
        tahap_aktif: activeSchedule.tahap_aktif ?? 1,
        jadwal_tahapan: activeSchedule.jadwal_tahapan ?? null,
      },
      schedules: modul.jadwal_moduls.map((j) => {
        const latestPerInd = new Map<string, string>();
        for (const row of allScheduleEvidens) {
          if (row.id_jadwal !== j.id_jadwal) continue;
          if (!latestPerInd.has(row.id_indikator)) {
            latestPerInd.set(row.id_indikator, row.status_eviden ?? 'u');
          }
        }
        const totalIndCount = modul.indikators.length;
        let filledCount = 0;
        let finalCount = 0;
        for (const ind of modul.indikators) {
          const st = latestPerInd.get(ind.id_indikator);
          if (st && st !== 'n' && st !== 'r' && st !== 't') {
            filledCount++;
          }
          if (st === 'f' || st === 's') {
            finalCount++;
          }
        }
        return {
          id_jadwal: j.id_jadwal,
          id_periode: j.id_periode,
          tenggat_unggah: j.tenggat_unggah.toISOString(),
          mulai_penilaian: j.mulai_penilaian.toISOString(),
          is_locked: Boolean(j.is_locked),
          nama_periode: j.periodes.nama_periode,
          siklus: j.periodes.siklus,
          tahun: j.periodes.tahun,
          target_tahap: j.jadwal_tahapan
            ? (j.target_tahap ?? 1)
            : Math.max(j.target_tahap ?? 1, j.periodes.jumlah_review ?? 1),
          tahap_aktif: j.tahap_aktif ?? 1,
          filled_count: filledCount,
          final_count: finalCount,
          total_indikator: totalIndCount,
          pct: totalIndCount > 0 ? Math.round((filledCount / totalIndCount) * 100) : 0,
          is_completed: totalIndCount > 0 && finalCount === totalIndCount,
        };
      }),
      indikators: modul.indikators,
      evidens: latestEvidens,
      versions_by_indicator: versionsByIndicator,
      rekomendasi:
        modul.rekomendasi_approvals.find(
          (r) => r.id_jadwal === activeSchedule.id_jadwal,
        ) ?? null,
      activity_logs: recentAudit.map((log) => ({
        id_log: log.id_log,
        nama_lengkap: log.users.nama_lengkap,
        role_saat_aksi: log.role_saat_aksi,
        jenis_aksi: log.jenis_aksi,
        objek_target: log.objek_target,
        timestamp_aktivitas: log.timestamp_aktivitas?.toISOString() ?? null,
      })),
    };
  }

  async uploadEvidence(
    user: EvidenceRequestUser,
    dto: UploadEvidenceDto,
    file?: Express.Multer.File,
  ) {
    if (user.id_role === 'role-pic' && !user.id_unit) {
      throw new ForbiddenException('Akun PIC belum terhubung ke unit kerja.');
    }

    const jadwal = await this.prisma.jadwal_moduls.findUnique({
      where: { id_jadwal: dto.id_jadwal },
      include: { moduls: true },
    });
    if (!jadwal) {
      throw new NotFoundException('Jadwal pengawasan tidak ditemukan.');
    }

    const indikator = await this.prisma.indikators.findUnique({
      where: { id_indikator: dto.id_indikator },
      include: { moduls: true },
    });
    if (!indikator || indikator.id_modul !== jadwal.id_modul) {
      throw new BadRequestException('Indikator tidak sesuai dengan jadwal modul.');
    }
    if (indikator.moduls.status_template !== 'terbit') {
      throw new ForbiddenException(
        'Modul pengawasan ini masih berstatus draf internal SKI dan belum dapat diisi oleh PIC.',
      );
    }

    if (
      user.id_role === 'role-pic' &&
      indikator.moduls.id_unit_pic !== user.id_unit
    ) {
      throw new ForbiddenException(
        'Anda tidak memiliki izin mengunggah eviden untuk unit kerja lain.',
      );
    }

    const revisionExisting = await this.prisma.evidens.findFirst({
      where: {
        id_jadwal: dto.id_jadwal,
        id_indikator: dto.id_indikator,
        status_eviden: 'r',
      },
      orderBy: [{ versi: 'desc' }, { waktu_unggah: 'desc' }],
    });

    const isRevisionFlow = Boolean(revisionExisting);
    const now = new Date();
    const isDeadlinePassed = now.getTime() > jadwal.tenggat_unggah.getTime();

    if (jadwal.is_locked) {
      throw new ForbiddenException(
        'Jadwal modul telah dikunci. Berkas tidak dapat diunggah atau diubah.',
      );
    }
    if (isDeadlinePassed && !isRevisionFlow) {
      throw new ForbiddenException(
        'Tenggat unggah telah terlewati (WIB). Berkas tidak dapat diunggah kecuali untuk tindak lanjut revisi.',
      );
    }

    const tipeEviden = dto.tipe_eviden ?? 'file';
    const metaSummary = dto.meta_summary?.trim() ?? '';

    let namaFile = '';
    let pathFile = '#';
    let ukuranFileMb = 0;
    let formatFile: string = tipeEviden;
    let nilaiIsian: string | null = null;

    if (
      tipeEviden === 'numeric' ||
      tipeEviden === 'binary_score' ||
      tipeEviden === 'risk_scale' ||
      tipeEviden === 'pbj_matrix'
    ) {
      const rawTitle =
        dto.display_title?.trim() || getDefaultStructuredTitle(tipeEviden);
      namaFile = truncateText(
        metaSummary ? `${metaSummary} - ${rawTitle}` : rawTitle,
        250,
      );
      nilaiIsian = dto.nilai_isian?.trim() || null;

      if (file) {
        const { extension } = await validateUploadedEvidenceFile(file);
        pathFile = `uploads/evidens/${file.filename}`;
        ukuranFileMb = Number((file.size / (1024 * 1024)).toFixed(2));
        formatFile = extension.slice(1);
      } else if (dto.link_url?.trim()) {
        pathFile = normalizeUrl(dto.link_url);
        formatFile = detectCloudProviderFormat(pathFile);
      }
    } else if (tipeEviden === 'link') {
      if (!dto.link_url?.trim()) {
        throw new BadRequestException(
          'Masukkan alamat tautan (link) eviden terlebih dahulu.',
        );
      }
      pathFile = normalizeUrl(dto.link_url);
      formatFile = detectCloudProviderFormat(pathFile);
      const rawTitle =
        dto.link_title?.trim() || getDefaultLinkTitle(formatFile);
      namaFile = truncateText(
        metaSummary ? `${metaSummary} - ${rawTitle}` : rawTitle,
        250,
      );
    } else {
      if (!file) {
        throw new BadRequestException(
          'Berkas dokumen eviden wajib diunggah (PDF, Excel, atau Word, maks. 50 MB).',
        );
      }
      const { extension } = await validateUploadedEvidenceFile(file);
      pathFile = `uploads/evidens/${file.filename}`;
      ukuranFileMb = Number((file.size / (1024 * 1024)).toFixed(2));
      formatFile = extension.slice(1);
      const rawName = metaSummary
        ? `${metaSummary} - ${file.originalname}`
        : file.originalname;
      namaFile = truncateText(rawName, 250);
    }

    const finalNilaiIsian = attachFolderLabel(nilaiIsian, dto.folder_label);

    const slotTarget = dto.target_eviden_id
      ? await this.prisma.evidens.findFirst({
        where: {
          id_eviden: dto.target_eviden_id,
          id_jadwal: dto.id_jadwal,
          id_indikator: dto.id_indikator,
        },
      })
      : await this.prisma.evidens.findFirst({
        where: {
          id_jadwal: dto.id_jadwal,
          id_indikator: dto.id_indikator,
          nama_file: { equals: namaFile, mode: 'insensitive' },
        },
        orderBy: [{ versi: 'desc' }, { waktu_unggah: 'desc' }],
      });

    const nextVersion = slotTarget ? (slotTarget.versi ?? 1) + 1 : 1;

    // Versioning non-destruktif: selalu buat baris baru dengan versi + 1 tanpa menghapus file lama
    const created = await this.prisma.evidens.create({
      data: {
        id_eviden: randomUUID(),
        id_jadwal: dto.id_jadwal,
        id_indikator: dto.id_indikator,
        id_user_pic: user.id_user,
        nama_file: namaFile,
        path_file: pathFile,
        ukuran_file_mb: ukuranFileMb,
        format_file: formatFile,
        versi: nextVersion,
        status_eviden: 'u',
        nilai_isian: finalNilaiIsian,
      },
    });

    return {
      ...created,
      nama_modul: jadwal.moduls?.nama_modul ?? '',
      folder_label: extractFolderLabel(created.nilai_isian),
      ukuran_file_mb: Number(created.ukuran_file_mb),
      waktu_unggah: created.waktu_unggah?.toISOString() ?? null,
    };
  }

  async uploadEvidenceBatch(
    user: EvidenceRequestUser,
    dto: UploadEvidenceDto,
    files: Express.Multer.File[],
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException(
        'Pilih minimal satu berkas dokumen untuk diunggah.',
      );
    }
    const results = [];
    for (const file of files) {
      const uploaded = await this.uploadEvidence(user, dto, file);
      results.push(uploaded);
    }
    return {
      uploaded: results.length,
      nama_modul: results[0]?.nama_modul ?? '',
      items: results,
    };
  }

  async getVersions(idEviden: string, user: EvidenceRequestUser) {
    const target = await this.prisma.evidens.findUnique({
      where: { id_eviden: idEviden },
      include: {
        indikators: { include: { moduls: true } },
      },
    });

    if (!target) {
      throw new NotFoundException('Data eviden tidak ditemukan.');
    }

    if (
      user.id_role === 'role-pic' &&
      target.indikators.moduls.id_unit_pic !== user.id_unit &&
      target.id_user_pic !== user.id_user
    ) {
      throw new ForbiddenException('Anda tidak memiliki akses ke riwayat versi eviden ini.');
    }

    const versions = await this.prisma.evidens.findMany({
      where: {
        id_jadwal: target.id_jadwal,
        id_indikator: target.id_indikator,
        nama_file: { equals: target.nama_file, mode: 'insensitive' },
      },
      include: {
        users: { select: { nama_lengkap: true } },
        reviews: {
          include: { users: { select: { nama_lengkap: true } } },
          orderBy: { waktu_review: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ versi: 'desc' }, { waktu_unggah: 'desc' }],
    });

    return versions.map((ev) => {
      const latestReview = ev.reviews[0] ?? null;
      return {
        id_eviden: ev.id_eviden,
        id_jadwal: ev.id_jadwal,
        id_indikator: ev.id_indikator,
        nama_pic: ev.users.nama_lengkap,
        nama_file: ev.nama_file,
        path_file: ev.path_file,
        ukuran_file_mb: Number(ev.ukuran_file_mb),
        format_file: ev.format_file,
        versi: ev.versi ?? 1,
        status_eviden: ev.status_eviden ?? 'u',
        waktu_unggah: ev.waktu_unggah?.toISOString() ?? null,
        nilai_isian: ev.nilai_isian,
        catatan_temuan: latestReview?.catatan_temuan ?? null,
        nama_reviewer: latestReview?.users?.nama_lengkap ?? null,
      };
    });
  }

  async removeEvidence(idEviden: string, user: EvidenceRequestUser) {
    const existing = await this.prisma.evidens.findUnique({
      where: { id_eviden: idEviden },
      include: {
        jadwal_moduls: true,
        indikators: { include: { moduls: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException('Berkas eviden tidak ditemukan.');
    }

    if (
      user.id_role === 'role-pic' &&
      existing.indikators.moduls.id_unit_pic !== user.id_unit &&
      existing.id_user_pic !== user.id_user
    ) {
      throw new ForbiddenException('Anda tidak berhak menghapus eviden unit kerja lain.');
    }

    if (['a', 'p', 'f', 's'].includes(existing.status_eviden ?? 'u')) {
      throw new ForbiddenException(
        'Eviden yang sudah diajukan ke Pimpinan atau disetujui tidak dapat dihapus.',
      );
    }

    const now = new Date();
    if (
      user.id_role === 'role-pic' &&
      (existing.jadwal_moduls.is_locked ||
        now.getTime() > existing.jadwal_moduls.tenggat_unggah.getTime())
    ) {
      throw new ForbiddenException(
        'Tenggat unggah telah terlewati atau jadwal terkunci. Eviden tidak dapat dihapus.',
      );
    }

    // Hapus record eviden tanpa menghapus file fisik versi lama untuk retensi audit
    const deleted = await this.prisma.evidens.delete({
      where: { id_eviden: idEviden },
    });
    return {
      ...deleted,
      nama_modul: existing.indikators.moduls.nama_modul,
    };
  }

  async getDownloadInfo(idEviden: string, user: EvidenceRequestUser) {
    const ev = await this.prisma.evidens.findUnique({
      where: { id_eviden: idEviden },
      include: {
        indikators: { include: { moduls: true } },
      },
    });

    if (!ev) {
      throw new NotFoundException('Berkas eviden tidak ditemukan.');
    }

    if (
      user.id_role === 'role-pic' &&
      ev.indikators.moduls.id_unit_pic !== user.id_unit &&
      ev.id_user_pic !== user.id_user
    ) {
      throw new ForbiddenException('Anda tidak memiliki izin mengunduh berkas unit kerja lain.');
    }

    if (/^https?:\/\//i.test(ev.path_file)) {
      return {
        type: 'external' as const,
        url: ev.path_file,
        nama_file: ev.nama_file,
      };
    }

    if (!ev.path_file || ev.path_file === '#') {
      throw new NotFoundException('Eviden ini tidak memiliki lampiran berkas fisik.');
    }

    const fileNameOnDisk = basename(ev.path_file);
    const resolvedPath = resolve(join(UPLOADS_EVIDENS_ROOT, fileNameOnDisk));
    if (!resolvedPath.startsWith(UPLOADS_EVIDENS_ROOT)) {
      throw new ForbiddenException('Path berkas tidak valid.');
    }
    if (!existsSync(resolvedPath) || !statSync(resolvedPath).isFile()) {
      throw new NotFoundException('Berkas fisik tidak ditemukan di penyimpanan server.');
    }

    return {
      type: 'local' as const,
      filePath: resolvedPath,
      nama_file: ev.nama_file,
      format_file: ev.format_file,
    };
  }

  async getTemplateDownloadInfo(
    idModul: string,
    requestedFile: string | undefined,
    user: EvidenceRequestUser,
  ) {
    const modul = await this.prisma.moduls.findUnique({
      where: { id_modul: idModul },
    });

    if (!modul) {
      throw new NotFoundException('Modul tidak ditemukan.');
    }
    if (
      user.id_role === 'role-pic' &&
      (modul.status_template !== 'terbit' || modul.id_unit_pic !== user.id_unit)
    ) {
      throw new ForbiddenException('Anda tidak memiliki izin mengakses template modul ini.');
    }

    const templates = readModuleTemplates(modul.id_modul, modul.file_referensi);
    const matched = requestedFile?.trim()
      ? templates.find((t) => t.file === requestedFile.trim()) ?? templates[0]
      : templates[0];
    if (!matched) {
      throw new NotFoundException('Template acuan belum tersedia pada modul ini.');
    }

    const safeFileName = basename(matched.file);
    const resolvedPath = resolve(join(UPLOADS_TEMPLATES_ROOT, safeFileName));
    if (!resolvedPath.startsWith(UPLOADS_TEMPLATES_ROOT)) {
      throw new ForbiddenException('Path template tidak valid.');
    }
    if (!existsSync(resolvedPath) || !statSync(resolvedPath).isFile()) {
      throw new NotFoundException('Berkas template tidak ditemukan di penyimpanan server.');
    }

    return {
      filePath: resolvedPath,
      fileName: matched.nama || safeFileName,
      diskFileName: safeFileName,
      ext: extname(safeFileName).toLowerCase(),
    };
  }

  async getTemplatePreview(
    idModul: string,
    requestedFile: string | undefined,
    user: EvidenceRequestUser,
  ) {
    const info = await this.getTemplateDownloadInfo(idModul, requestedFile, user);
    if (info.ext === '.pdf') {
      return {
        kind: 'pdf' as const,
        fileName: info.fileName,
        diskFileName: info.diskFileName,
        ext: info.ext,
      };
    }
    const html = buildDocumentPreviewHtml(info.filePath, info.ext);
    if (html) {
      return {
        kind: 'html' as const,
        fileName: info.fileName,
        diskFileName: info.diskFileName,
        ext: info.ext,
        html,
      };
    }
    return {
      kind: 'unsupported' as const,
      fileName: info.fileName,
      diskFileName: info.diskFileName,
      ext: info.ext,
    };
  }
}

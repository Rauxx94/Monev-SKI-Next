import { indicatorCreateData } from '../indicators/indicators.service';
import { parseWibDateTime } from '../schedules/wib-datetime.util';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateModuleDto, UpdateModuleDto } from './dto/module.dto';

export interface TemplateEntry {
  id: string;
  nama: string;
  file: string;
}

const UPLOADS_TEMPLATES_ROOT = resolve(
  join(__dirname, '..', '..', 'uploads', 'templates'),
);
const UPLOADS_EVIDENS_ROOT = resolve(
  join(__dirname, '..', '..', 'uploads', 'evidens'),
);

function getManifestPath(idModul: string): string {
  const safeId = basename(idModul).replace(/[^a-zA-Z0-9_-]/g, '_');
  return join(UPLOADS_TEMPLATES_ROOT, `_manifest_${safeId}.json`);
}

export function readModuleTemplates(
  idModul: string,
  rawFileReferensi: string | null | undefined,
): TemplateEntry[] {
  const manifestPath = getManifestPath(idModul);
  if (existsSync(manifestPath)) {
    try {
      const content = readFileSync(manifestPath, 'utf8');
      const parsed: unknown = JSON.parse(content);
      if (Array.isArray(parsed)) {
        const list = parsed
          .filter(
            (item): item is Record<string, unknown> =>
              typeof item === 'object' && item !== null,
          )
          .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id ? item.id : `tpl-${idx + 1}`,
            nama:
              typeof item.nama === 'string' && item.nama
                ? item.nama
                : typeof item.file === 'string'
                  ? item.file
                  : 'Template',
            file: typeof item.file === 'string' ? item.file : '',
          }))
          .filter((item) => item.file !== '');
        if (list.length > 0) return list;
      }
    } catch {
      // Fallback to raw field
    }
  }
  return parseTemplatesField(rawFileReferensi);
}

function writeModuleTemplatesManifest(
  idModul: string,
  templates: TemplateEntry[],
): void {
  mkdirSync(UPLOADS_TEMPLATES_ROOT, { recursive: true });
  writeFileSync(
    getManifestPath(idModul),
    JSON.stringify(templates, null, 2),
    'utf8',
  );
}

export function parseTemplatesField(raw: string | null | undefined): TemplateEntry[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (item): item is Record<string, unknown> =>
              typeof item === 'object' && item !== null,
          )
          .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id ? item.id : `tpl-${idx + 1}`,
            nama:
              typeof item.nama === 'string' && item.nama
                ? item.nama
                : typeof item.file === 'string'
                  ? item.file
                  : 'Template',
            file: typeof item.file === 'string' ? item.file : '',
          }))
          .filter((item) => item.file !== '');
      }
    } catch {
      // Fallback to plain filename
    }
  }
  return [
    {
      id: 'tpl-1',
      nama: trimmed,
      file: trimmed,
    },
  ];
}

function extractZipEntry(zipPath: string, entryName: string): Buffer | null {
  const data = readFileSync(zipPath);
  let offset = 0;
  while (offset + 30 <= data.length) {
    if (data.readUInt32LE(offset) !== 0x04034b50) break;
    const compMethod = data.readUInt16LE(offset + 8);
    const cSize = data.readUInt32LE(offset + 18);
    const fnLen = data.readUInt16LE(offset + 26);
    const extraLen = data.readUInt16LE(offset + 28);
    const fn = data.toString('utf8', offset + 30, offset + 30 + fnLen);
    const dataOffset = offset + 30 + fnLen + extraLen;
    if (dataOffset + cSize > data.length) break;
    const cData = data.subarray(dataOffset, dataOffset + cSize);
    if (fn.replace(/\\/g, '/').toLowerCase() === entryName.toLowerCase()) {
      if (compMethod === 0) return cData;
      if (compMethod === 8) return inflateRawSync(cData);
    }
    offset = dataOffset + cSize;
  }
  return null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildDocumentPreviewHtml(filePath: string, ext: string): string | null {
  if (ext === '.csv') {
    const raw = readFileSync(filePath, 'utf8');
    const lines = raw.split(/\r?\n/).filter((l) => l.trim() !== '').slice(0, 100);
    if (lines.length === 0) return '<p>Berkas CSV kosong.</p>';
    const rows = lines
      .map((line, idx) => {
        const cells = line.split(',').map((c) => escapeHtml(c.trim()));
        const tag = idx === 0 ? 'th' : 'td';
        return `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
      })
      .join('');
    return `<table class="preview-table">${rows}</table>`;
  }

  if (ext === '.docx') {
    try {
      const xmlBuf = extractZipEntry(filePath, 'word/document.xml');
      if (!xmlBuf) return null;
      const xml = xmlBuf.toString('utf8');
      const paragraphs = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? [];
      const htmlParts: string[] = [];
      for (const p of paragraphs.slice(0, 250)) {
        const texts = Array.from(p.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)).map(
          (m) => m[1],
        );
        const line = texts.join('').trim();
        if (line) {
          htmlParts.push(`<p>${escapeHtml(line)}</p>`);
        }
      }
      return htmlParts.length > 0
        ? htmlParts.join('')
        : '<p>Dokumen Word tidak memiliki teks yang dapat diekstrak.</p>';
    } catch {
      return null;
    }
  }

  return null;
}

@Injectable()
export class ModulesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(roleId: string, publishedOnly = false, unitId?: string) {
    const rows = await this.prisma.moduls.findMany({
      where:
        roleId === 'role-pic'
          ? { status_template: 'terbit', id_unit_pic: unitId }
          : publishedOnly
            ? { status_template: 'terbit' }
            : {},
      include: {
        units: { select: { nama_unit: true } },
        indikators: { select: { id_indikator: true, is_mandatory: true } },
        jadwal_moduls: {
          include: {
            periodes: {
              select: { nama_periode: true, siklus: true, tahun: true },
            },
          },
          orderBy: { tenggat_unggah: 'desc' },
          take: 1,
        },
        _count: { select: { indikators: true, jadwal_moduls: true } },
      },
      orderBy: { nama_modul: 'asc' },
    });

    return rows.map((row) => ({
      ...row,
      templates: readModuleTemplates(row.id_modul, row.file_referensi),
    }));
  }

  findUnits() {
    return this.prisma.units.findMany({
      select: { id_unit: true, nama_unit: true },
      orderBy: { nama_unit: 'asc' },
    });
  }

  async create(dto: CreateModuleDto, roleId: string) {
    if (roleId !== 'role-adm') {
      const permission = await this.prisma.role_permissions.findFirst({
        where: { id_role: roleId, menu_fitur: 'jdw' },
        select: { can_create: true },
      });
      if (!permission?.can_create) {
        throw new ForbiddenException('Anda tidak memiliki izin untuk membuat jadwal.');
      }
    }
    await this.ensureUnit(dto.id_unit_pic);
    await this.ensureUniqueName(dto.nama_modul);
    const period = await this.prisma.periodes.findUnique({
      where: { id_periode: dto.jadwal.id_periode },
      select: { id_periode: true, jumlah_review: true },
    });
    if (!period) {
      throw new NotFoundException('Periode pengawasan tidak ditemukan.');
    }
    const targetTahap =
      dto.jadwal.target_tahap ??
      dto.jadwal.jadwal_tahapan?.length ??
      period.jumlah_review ??
      1;
    const tahapAktif = dto.jadwal.tahap_aktif ?? 1;
    const jadwalTahapan = dto.jadwal.jadwal_tahapan
      ? (dto.jadwal.jadwal_tahapan as unknown as Prisma.InputJsonValue)
      : undefined;

    return this.prisma.moduls.create({
      data: {
        id_modul: randomUUID(),
        nama_modul: dto.nama_modul.trim(),
        jenis_template: dto.jenis_template ?? 'ind',
        status_template: 'draf',
        status: 'draf',
        id_unit_pic: dto.id_unit_pic,
        module_type: dto.module_type ?? 'checklist',
        scoring_threshold: dto.scoring_threshold,
        ...(dto.indikators && dto.indikators.length > 0 && {
          indikators: {
            create: dto.indikators.map((item, index) => indicatorCreateData(item, index + 1)),
          },
        }),
        jadwal_moduls: {
          create: {
            id_jadwal: randomUUID(),
            id_periode: dto.jadwal.id_periode,
            tenggat_unggah: parseWibDateTime(dto.jadwal.tenggat_unggah, '23:59:59'),
            mulai_penilaian: parseWibDateTime(dto.jadwal.mulai_penilaian, '00:00:00'),
            is_locked: dto.jadwal.is_locked ?? false,
            target_tahap: targetTahap,
            tahap_aktif: tahapAktif,
            ...(jadwalTahapan !== undefined ? { jadwal_tahapan: jadwalTahapan } : {}),
          },
        },
      },
      include: { units: { select: { nama_unit: true } } },
    });
  }

  async update(id: string, dto: UpdateModuleDto) {
    const current = await this.findById(id);
    if (dto.id_unit_pic) {
      await this.ensureUnit(dto.id_unit_pic);
    }
    if (dto.nama_modul) {
      await this.ensureUniqueName(dto.nama_modul, id);
    }

    if (
      dto.status_template === 'terbit' &&
      current.status_template !== 'terbit'
    ) {
      const scheduleCount = await this.prisma.jadwal_moduls.count({
        where: { id_modul: id },
      });
      if (scheduleCount === 0) {
        throw new ConflictException(
          'Atur periode dan jadwal sebelum menerbitkan modul.',
        );
      }
    }

    const status = dto.status_template ?? current.status_template;
    return this.prisma.moduls.update({
      where: { id_modul: id },
      data: {
        ...(dto.nama_modul ? { nama_modul: dto.nama_modul.trim() } : {}),
        ...(dto.jenis_template
          ? { jenis_template: dto.jenis_template }
          : {}),
        ...(dto.id_unit_pic ? { id_unit_pic: dto.id_unit_pic } : {}),
        ...(dto.module_type ? { module_type: dto.module_type } : {}),
        ...(dto.scoring_threshold !== undefined
          ? { scoring_threshold: dto.scoring_threshold }
          : {}),
        ...(dto.status_template
          ? { status_template: status, status }
          : {}),
      },
      include: { units: { select: { nama_unit: true } } },
    });
  }

  async setTemplate(
    id: string,
    fileName: string,
    originalName: string,
    isSpreadsheet: boolean,
  ) {
    const current = await this.findById(id);
    const existing = readModuleTemplates(id, current.file_referensi);
    const nextList: TemplateEntry[] = [
      ...existing,
      {
        id: randomUUID().slice(0, 8),
        nama: originalName,
        file: fileName,
      },
    ];
    writeModuleTemplatesManifest(id, nextList);

    const serialized = JSON.stringify(nextList);
    const valueToStore =
      serialized.length <= 255 ? serialized : nextList[0].file;

    await this.prisma.moduls.update({
      where: { id_modul: id },
      data: {
        file_referensi: valueToStore,
        ...(isSpreadsheet ? { jenis_template: 'xls' } : {}),
      },
    });

    return {
      id_modul: id,
      nama_modul: current.nama_modul,
      file_referensi: valueToStore,
      templates: nextList,
    };
  }

  async removeTemplate(id: string, fileParam?: string) {
    const current = await this.findById(id);
    const existing = readModuleTemplates(id, current.file_referensi);
    if (existing.length === 0) {
      return { id_modul: id, file_referensi: null, templates: [] };
    }

    const removedEntry = fileParam
      ? existing.find((t) => t.file === fileParam)
      : undefined;
    const remaining = fileParam
      ? existing.filter((t) => t.file !== fileParam)
      : [];
    writeModuleTemplatesManifest(id, remaining);

    const serialized = JSON.stringify(remaining);
    const nextValue =
      remaining.length === 0
        ? null
        : serialized.length <= 255
          ? serialized
          : remaining[0].file;

    await this.prisma.moduls.update({
      where: { id_modul: id },
      data: { file_referensi: nextValue },
    });

    return {
      id_modul: id,
      nama_modul: current.nama_modul,
      removed_name: removedEntry?.nama ?? null,
      file_referensi: nextValue,
      templates: remaining,
    };
  }

  async getTemplateDownloadInfo(id: string, requestedFile?: string) {
    const current = await this.findById(id);
    const templates = readModuleTemplates(id, current.file_referensi);
    const matched = requestedFile
      ? templates.find((t) => t.file === requestedFile) ?? templates[0]
      : templates[0];

    if (!matched) {
      throw new NotFoundException('Template acuan belum tersedia pada modul ini.');
    }

    const safeFileName = basename(matched.file);
    const resolvedPath = resolve(join(UPLOADS_TEMPLATES_ROOT, safeFileName));
    if (!resolvedPath.startsWith(UPLOADS_TEMPLATES_ROOT)) {
      throw new ForbiddenException('Path berkas template tidak valid.');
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

  async getTemplatePreview(id: string, requestedFile?: string) {
    const info = await this.getTemplateDownloadInfo(id, requestedFile);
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

  async clearIndicators(id: string) {
    const current = await this.findById(id);
    const evidensCount = await this.prisma.evidens.count({
      where: { indikators: { id_modul: id } },
    });
    if (evidensCount > 0) {
      throw new ConflictException(
        'Butir indikator tidak dapat dikosongkan karena sudah memiliki riwayat eviden.',
      );
    }

    await this.prisma.indikators.deleteMany({
      where: { id_modul: id },
    });
    return { id_modul: id, nama_modul: current.nama_modul, cleared: true };
  }

  async remove(
    id: string,
    options?: { force?: boolean; idRole?: string },
  ) {
    const modul = await this.findById(id);
    const [evidensCount, recommendationCount] = await Promise.all([
      this.prisma.evidens.count({ where: { indikators: { id_modul: id } } }),
      this.prisma.rekomendasi_approvals.count({ where: { id_modul: id } }),
    ]);

    const hasDependencies = evidensCount > 0 || recommendationCount > 0;
    if (hasDependencies && !options?.force) {
      throw new ConflictException(
        'Modul sudah memiliki riwayat eviden atau rekomendasi approval dan tidak dapat dihapus.',
      );
    }

    if (
      options?.force &&
      !['role-adm', 'role-ket', 'role-ang'].includes(options.idRole ?? '')
    ) {
      throw new ForbiddenException(
        'Hanya Admin dan Tim SKI yang diizinkan menghapus paksa modul.',
      );
    }

    const evidensFiles = options?.force
      ? await this.prisma.evidens.findMany({
          where: { indikators: { id_modul: id } },
          select: { path_file: true },
        })
      : [];

    const deleted = await this.prisma.$transaction(async (tx) => {
      if (options?.force) {
        await tx.reviews.deleteMany({
          where: { evidens: { indikators: { id_modul: id } } },
        });
        await tx.evidens.deleteMany({
          where: { indikators: { id_modul: id } },
        });
        await tx.rekomendasi_approvals.deleteMany({ where: { id_modul: id } });
      }
      await tx.jadwal_moduls.deleteMany({ where: { id_modul: id } });
      await tx.indikators.deleteMany({ where: { id_modul: id } });
      return tx.moduls.delete({ where: { id_modul: id } });
    });

    // Bersihkan file fisik eviden & template modul setelah transaksi berhasil
    for (const ev of evidensFiles) {
      if (ev.path_file && ev.path_file.startsWith('uploads/evidens/')) {
        const diskPath = resolve(
          join(UPLOADS_EVIDENS_ROOT, basename(ev.path_file)),
        );
        if (diskPath.startsWith(UPLOADS_EVIDENS_ROOT) && existsSync(diskPath)) {
          try {
            unlinkSync(diskPath);
          } catch {}
        }
      }
    }
    const templates = parseTemplatesField(modul.file_referensi);
    for (const tpl of templates) {
      const diskPath = resolve(join(UPLOADS_TEMPLATES_ROOT, basename(tpl.file)));
      if (diskPath.startsWith(UPLOADS_TEMPLATES_ROOT) && existsSync(diskPath)) {
        try {
          unlinkSync(diskPath);
        } catch {}
      }
    }

    return deleted;
  }

  private async findById(id: string) {
    const module = await this.prisma.moduls.findUnique({
      where: { id_modul: id },
    });
    if (!module) {
      throw new NotFoundException('Modul pengawasan tidak ditemukan.');
    }
    return module;
  }

  private async ensureUnit(id: string) {
    const unit = await this.prisma.units.findUnique({
      where: { id_unit: id },
      select: { id_unit: true },
    });
    if (!unit) {
      throw new NotFoundException('Unit PIC tidak ditemukan.');
    }
  }

  private async ensureUniqueName(name: string, exceptId?: string) {
    const existing = await this.prisma.moduls.findFirst({
      where: {
        nama_modul: { equals: name.trim(), mode: 'insensitive' },
        ...(exceptId ? { id_modul: { not: exceptId } } : {}),
      },
      select: { id_modul: true },
    });
    if (existing) {
      throw new ConflictException('Nama modul sudah digunakan.');
    }
  }
}

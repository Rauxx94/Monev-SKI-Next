import { BadRequestException } from '@nestjs/common';
import { open, unlink } from 'node:fs/promises';
import { extname } from 'node:path';

export const MAX_EVIDENCE_FILE_BYTES = 50 * 1024 * 1024;

export const ALLOWED_EVIDENCE_EXTENSIONS = new Set([
  '.pdf',
  '.xls',
  '.xlsx',
  '.doc',
  '.docx',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream', // fallback from some browsers; magic bytes still enforced
]);

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]); // PK\x03\x04 (.xlsx/.docx)
const OLE2_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]); // .xls/.doc

export function isValidMagicBytesForExtension(
  header: Buffer,
  extension: string,
): boolean {
  const ext = extension.toLowerCase();
  if (ext === '.pdf') {
    return header.length >= PDF_MAGIC.length && header.subarray(0, 5).equals(PDF_MAGIC);
  }
  if (ext === '.xlsx' || ext === '.docx') {
    return header.length >= ZIP_MAGIC.length && header.subarray(0, 4).equals(ZIP_MAGIC);
  }
  if (ext === '.xls' || ext === '.doc') {
    return header.length >= OLE2_MAGIC.length && header.subarray(0, 8).equals(OLE2_MAGIC);
  }
  return false;
}

export async function validateUploadedEvidenceFile(
  file: Express.Multer.File,
): Promise<{ extension: string }> {
  const extension = extname(file.originalname).toLowerCase();
  if (!ALLOWED_EVIDENCE_EXTENSIONS.has(extension)) {
    await safeRemoveTempFile(file.path);
    throw new BadRequestException(
      'Format ekstensi tidak diizinkan. Gunakan PDF, Excel (.xls/.xlsx), atau Word (.doc/.docx).',
    );
  }

  if (file.size <= 0 || file.size > MAX_EVIDENCE_FILE_BYTES) {
    await safeRemoveTempFile(file.path);
    throw new BadRequestException(
      'Ukuran berkas tidak valid atau melebihi batas maksimal 50 MB.',
    );
  }

  if (file.mimetype && !ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
    await safeRemoveTempFile(file.path);
    throw new BadRequestException('Tipe MIME berkas tidak sesuai dengan format dokumen yang diizinkan.');
  }

  const header = Buffer.alloc(8);
  const handle = await open(file.path, 'r');
  try {
    const { bytesRead } = await handle.read(header, 0, 8, 0);
    if (!isValidMagicBytesForExtension(header.subarray(0, bytesRead), extension)) {
      throw new BadRequestException(
        'Konten berkas tidak cocok dengan ekstensi dokumen (validasi magic bytes gagal).',
      );
    }
  } catch (error) {
    await safeRemoveTempFile(file.path);
    if (error instanceof BadRequestException) {
      throw error;
    }
    throw new BadRequestException('Gagal memvalidasi isi berkas yang diunggah.');
  } finally {
    await handle.close();
  }

  return { extension };
}

async function safeRemoveTempFile(filePath: string | undefined): Promise<void> {
  if (!filePath) return;
  try {
    await unlink(filePath);
  } catch {
    // Ignore cleanup errors for already-absent temp files
  }
}

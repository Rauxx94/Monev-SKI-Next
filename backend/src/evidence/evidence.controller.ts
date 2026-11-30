import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Request,
  Res,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Request as ExpressRequest, Response } from 'express';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { setAuditMeta } from '../common/utils/audit-meta.util';
import { MAX_EVIDENCE_FILE_BYTES } from '../common/utils/file-validator.util';
import { UploadEvidenceDto } from './dto/evidence.dto';
import { EvidenceService, type EvidenceRequestUser } from './evidence.service';

interface AuthenticatedRequest extends ExpressRequest {
  user: EvidenceRequestUser;
}

const MIME_BY_FORMAT: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
};

@Controller('evidence')
export class EvidenceController {
  constructor(private readonly evidenceService: EvidenceService) {}

  @Get('catalog')
  @RequirePermission('upl', 'can_view')
  getCatalog(@Request() request: AuthenticatedRequest) {
    return this.evidenceService.getCatalog(request.user);
  }

  @Get('modules/:idModul')
  @RequirePermission('upl', 'can_view')
  getModuleDetail(
    @Param('idModul') idModul: string,
    @Query('id_jadwal') idJadwal: string | undefined,
    @Request() request: AuthenticatedRequest,
  ) {
    return this.evidenceService.getModuleDetail(idModul, request.user, idJadwal);
  }

  @Get('modules/:idModul/template/preview')
  @RequirePermission('upl', 'can_view')
  previewTemplate(
    @Param('idModul') idModul: string,
    @Query('file') file: string | undefined,
    @Request() request: AuthenticatedRequest,
  ) {
    return this.evidenceService.getTemplatePreview(idModul, file, request.user);
  }

  @Get('modules/:idModul/template/download')
  @RequirePermission('upl', 'can_view')
  async downloadTemplate(
    @Param('idModul') idModul: string,
    @Query('file') file: string | undefined,
    @Query('inline') inline: string | undefined,
    @Request() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const info = await this.evidenceService.getTemplateDownloadInfo(
      idModul,
      file,
      request.user,
    );
    if (inline === '1') {
      response.setHeader('Content-Type', 'application/pdf');
      response.setHeader(
        'Content-Disposition',
        `inline; filename="${encodeURIComponent(info.fileName)}"`,
      );
      response.sendFile(info.filePath);
      return;
    }
    response.download(info.filePath, info.fileName);
  }

  @Get(':id/versions')
  @RequirePermission('upl', 'can_view')
  getVersions(
    @Param('id') id: string,
    @Request() request: AuthenticatedRequest,
  ) {
    return this.evidenceService.getVersions(id, request.user);
  }

  @Get(':id/download')
  @RequirePermission('upl', 'can_download')
  async downloadEvidence(
    @Param('id') id: string,
    @Query('inline') inline: string | undefined,
    @Request() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const info = await this.evidenceService.getDownloadInfo(id, request.user);
    if (info.type === 'external') {
      response.json({ type: 'external', url: info.url, nama_file: info.nama_file });
      return;
    }

    const mime =
      MIME_BY_FORMAT[info.format_file.toLowerCase()] ?? 'application/octet-stream';
    const dispositionType = inline === '1' ? 'inline' : 'attachment';
    const safeName = info.nama_file.replace(/["\r\n]/g, '_');
    const finalName = safeName.toLowerCase().endsWith(`.${info.format_file.toLowerCase()}`)
      ? safeName
      : `${safeName}.${info.format_file}`;

    response.setHeader('Content-Type', mime);
    response.setHeader(
      'Content-Disposition',
      `${dispositionType}; filename="${encodeURIComponent(finalName)}"`,
    );
    response.sendFile(info.filePath);
  }

  @Post()
  @RequirePermission('upl', 'can_create')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_EVIDENCE_FILE_BYTES },
      storage: diskStorage({
        destination: (_request, _file, callback) => {
          const directory = join(__dirname, '..', '..', 'uploads', 'evidens');
          mkdirSync(directory, { recursive: true });
          callback(null, directory);
        },
        filename: (_request, file, callback) => {
          const ext = extname(file.originalname).toLowerCase();
          callback(null, `${Date.now()}_${randomUUID()}${ext}`);
        },
      }),
    }),
  )
  async uploadEvidence(
    @Request() request: AuthenticatedRequest,
    @Body() dto: UploadEvidenceDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const result = await this.evidenceService.uploadEvidence(request.user, dto, file);
    const aksi = (result.versi ?? 1) > 1 ? 'Upload perbaikan eviden' : 'Upload eviden baru';
    setAuditMeta(request, aksi, `${result.nama_modul} - ${result.nama_file} (v${result.versi})`);
    return result;
  }

  @Post('batch')
  @RequirePermission('upl', 'can_create')
  @UseInterceptors(
    FilesInterceptor('files', 20, {
      limits: { fileSize: MAX_EVIDENCE_FILE_BYTES },
      storage: diskStorage({
        destination: (_request, _file, callback) => {
          const directory = join(__dirname, '..', '..', 'uploads', 'evidens');
          mkdirSync(directory, { recursive: true });
          callback(null, directory);
        },
        filename: (_request, file, callback) => {
          const ext = extname(file.originalname).toLowerCase();
          callback(null, `${Date.now()}_${randomUUID()}${ext}`);
        },
      }),
    }),
  )
  async uploadEvidenceBatch(
    @Request() request: AuthenticatedRequest,
    @Body() dto: UploadEvidenceDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    const result = await this.evidenceService.uploadEvidenceBatch(
      request.user,
      dto,
      files,
    );
    setAuditMeta(
      request,
      'Upload multi-berkas eviden',
      `${result.nama_modul} (${result.uploaded} berkas)`,
    );
    return result;
  }

  @Delete(':id')
  @RequirePermission('upl', 'can_delete')
  async removeEvidence(
    @Param('id') id: string,
    @Request() request: AuthenticatedRequest,
  ) {
    const result = await this.evidenceService.removeEvidence(id, request.user);
    setAuditMeta(request, 'Hapus berkas eviden', `${result.nama_modul} - ${result.nama_file}`);
    return result;
  }
}

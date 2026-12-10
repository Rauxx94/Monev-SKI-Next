import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseFilePipeBuilder,
  Patch,
  Post,
  Query,
  Request,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Request as ExpressRequest, Response } from 'express';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { setAuditMeta } from '../common/utils/audit-meta.util';
import { CreateModuleDto, UpdateModuleDto } from './dto/module.dto';
import { ModulesService } from './modules.service';

interface AuthenticatedRequest extends ExpressRequest {
  user: { id_role: string; id_unit: string | null };
}

const ALLOWED_TEMPLATE_EXTENSIONS = new Set([
  '.xlsx',
  '.xls',
  '.docx',
  '.doc',
  '.pdf',
  '.csv',
  '.zip',
  '.pptx',
]);

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.csv': 'text/csv',
  '.zip': 'application/zip',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

@Controller('modules')
export class ModulesController {
  constructor(private readonly modulesService: ModulesService) { }

  @Get('reference/units')
  @RequirePermission('mod', 'can_view')
  findUnits() {
    return this.modulesService.findUnits();
  }

  @Get('available')
  @RequirePermission('upl', 'can_view')
  findAvailable(@Request() request: AuthenticatedRequest) {
    if (request.user.id_role === 'role-pic' && !request.user.id_unit) {
      throw new ForbiddenException('Akun PIC belum terhubung ke unit kerja.');
    }
    return this.modulesService.findAll(
      request.user.id_role,
      true,
      request.user.id_unit ?? undefined,
    );
  }

  @Get()
  @RequirePermission('mod', 'can_view')
  findAll(@Request() request: AuthenticatedRequest) {
    return this.modulesService.findAll(request.user.id_role);
  }

  @Post()
  @RequirePermission('mod', 'can_create')
  async create(
    @Request() request: AuthenticatedRequest,
    @Body() dto: CreateModuleDto,
  ) {
    const result = await this.modulesService.create(dto, request.user.id_role);
    setAuditMeta(
      request,
      'Tambah Modul dan Jadwal Pengawasan',
      `${result.nama_modul} (Status: ${result.status_template})`,
    );
    return result;
  }

  @Post(':id/template')
  @RequirePermission('mod', 'can_edit')
  @UseInterceptors(
    FileInterceptor('template_file', {
      limits: { fileSize: 35 * 1024 * 1024 },
      storage: diskStorage({
        destination: (_request, _file, callback) => {
          const directory = join(__dirname, '..', '..', 'uploads', 'templates');
          mkdirSync(directory, { recursive: true });
          callback(null, directory);
        },
        filename: (_request, file, callback) => {
          callback(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`);
        },
      }),
      fileFilter: (_request, file, callback) => {
        if (!ALLOWED_TEMPLATE_EXTENSIONS.has(extname(file.originalname).toLowerCase())) {
          callback(
            new BadRequestException('Format template tidak didukung.'),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  async uploadTemplate(
    @Request() request: ExpressRequest,
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipeBuilder()
        .addMaxSizeValidator({ maxSize: 35 * 1024 * 1024 })
        .build({ fileIsRequired: true }),
    )
    file: Express.Multer.File,
  ) {
    const extension = extname(file.originalname).toLowerCase();
    const result = await this.modulesService.setTemplate(
      id,
      file.filename,
      file.originalname,
      ['.xlsx', '.xls', '.csv'].includes(extension),
    );
    setAuditMeta(
      request,
      'Upload Template Modul',
      `${result.nama_modul} - ${file.originalname}`,
    );
    return result;
  }

  @Get(':id/template/preview')
  @RequirePermission('mod', 'can_view')
  previewTemplate(
    @Param('id') id: string,
    @Query('file') file: string | undefined,
  ) {
    return this.modulesService.getTemplatePreview(id, file);
  }

  @Get(':id/template/download')
  @RequirePermission('mod', 'can_view')
  async downloadTemplate(
    @Param('id') id: string,
    @Query('file') file: string | undefined,
    @Query('inline') inline: string | undefined,
    @Res() response: Response,
  ) {
    const info = await this.modulesService.getTemplateDownloadInfo(id, file);
    const ext = extname(info.diskFileName).toLowerCase();
    const mime = MIME_BY_EXT[ext] ?? 'application/octet-stream';
    const disposition = inline === '1' ? 'inline' : 'attachment';
    response.setHeader('Content-Type', mime);
    response.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${encodeURIComponent(info.fileName)}"`,
    );
    response.sendFile(info.filePath);
  }

  @Delete(':id/template')
  @RequirePermission('mod', 'can_edit')
  async removeTemplate(
    @Request() request: ExpressRequest,
    @Param('id') id: string,
    @Query('file') file: string | undefined,
  ) {
    const result = await this.modulesService.removeTemplate(id, file);
    if ('nama_modul' in result && result.nama_modul) {
      const removedLabel =
        'removed_name' in result && result.removed_name
          ? ` - ${result.removed_name}`
          : '';
      setAuditMeta(
        request,
        file ? 'Hapus Template Modul' : 'Hapus Seluruh Template Modul',
        `${result.nama_modul}${removedLabel}`,
      );
    }
    return result;
  }

  @Delete(':id/indicators')
  @RequirePermission('mod', 'can_delete')
  async clearIndicators(
    @Request() request: ExpressRequest,
    @Param('id') id: string,
  ) {
    const result = await this.modulesService.clearIndicators(id);
    setAuditMeta(request, 'Hapus Seluruh Indikator Modul', result.nama_modul);
    return result;
  }

  @Patch(':id')
  @RequirePermission('mod', 'can_edit')
  async update(
    @Request() request: ExpressRequest,
    @Param('id') id: string,
    @Body() dto: UpdateModuleDto,
  ) {
    const result = await this.modulesService.update(id, dto);
    setAuditMeta(
      request,
      'Ubah Modul Pengawasan',
      `${result.nama_modul} (Status: ${result.status_template})`,
    );
    return result;
  }

  @Delete(':id')
  @RequirePermission('mod', 'can_delete')
  async remove(
    @Request() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('force') force?: string,
  ) {
    const isForce = force === 'true';
    const result = await this.modulesService.remove(id, {
      force: isForce,
      idRole: request.user?.id_role,
    });
    setAuditMeta(
      request,
      isForce ? 'Hapus Paksa Modul Pengawasan' : 'Hapus Modul Pengawasan',
      `Modul: ${result.nama_modul} (ID: ${id})`,
    );
    return result;
  }
}

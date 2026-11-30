import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
} from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { setAuditMeta } from '../common/utils/audit-meta.util';
import {
  CreateIndicatorDto,
  UpdateIndicatorDto,
} from './dto/indicator.dto';
import { IndicatorsService } from './indicators.service';

@Controller('indicators')
export class IndicatorsController {
  constructor(private readonly indicatorsService: IndicatorsService) {}

  @Get()
  @RequirePermission('mod', 'can_view')
  findAll(@Query('id_modul') moduleId: string) {
    if (!moduleId) {
      throw new BadRequestException('Parameter id_modul wajib diisi.');
    }
    return this.indicatorsService.findAll(moduleId);
  }

  @Post()
  @RequirePermission('mod', 'can_create')
  async create(
    @Request() request: ExpressRequest,
    @Body() dto: CreateIndicatorDto,
  ) {
    const result = await this.indicatorsService.create(dto);
    setAuditMeta(
      request,
      'Tambah Indikator Modul',
      `${result.moduls.nama_modul} - ${result.deskripsi_indikator}`,
    );
    return result;
  }

  @Patch(':id')
  @RequirePermission('mod', 'can_edit')
  async update(
    @Request() request: ExpressRequest,
    @Param('id') id: string,
    @Body() dto: UpdateIndicatorDto,
  ) {
    const result = await this.indicatorsService.update(id, dto);
    setAuditMeta(
      request,
      'Ubah Indikator Modul',
      `${result.moduls.nama_modul} - ${result.deskripsi_indikator}`,
    );
    return result;
  }

  @Delete(':id')
  @RequirePermission('mod', 'can_delete')
  async remove(@Request() request: ExpressRequest, @Param('id') id: string) {
    const result = await this.indicatorsService.remove(id);
    const modName =
      'moduls' in result && result.moduls?.nama_modul
        ? `${result.moduls.nama_modul} - `
        : '';
    setAuditMeta(
      request,
      'Hapus Indikator Modul',
      `${modName}${result.deskripsi_indikator}`,
    );
    return result;
  }
}

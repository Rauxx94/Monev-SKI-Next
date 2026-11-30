import {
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
  CreateScheduleDto,
  LockScheduleDto,
  UpdateScheduleDto,
} from './dto/schedule.dto';
import { SchedulesService } from './schedules.service';

@Controller('schedules')
export class SchedulesController {
  constructor(private readonly schedulesService: SchedulesService) {}

  @Get('reference/modules')
  @RequirePermission('jdw', 'can_view')
  findModules() {
    return this.schedulesService.findModules();
  }

  @Get()
  @RequirePermission('jdw', 'can_view')
  findAll(
    @Query('id_periode') periodId?: string,
    @Query('id_modul') moduleId?: string,
  ) {
    return this.schedulesService.findAll(periodId, moduleId);
  }

  @Post()
  @RequirePermission('jdw', 'can_create')
  async create(
    @Request() request: ExpressRequest,
    @Body() dto: CreateScheduleDto,
  ) {
    const result = await this.schedulesService.create(dto);
    setAuditMeta(request, 'Atur Jadwal Modul', result.moduls.nama_modul);
    return result;
  }

  @Patch(':id/lock')
  @RequirePermission('jdw', 'can_edit')
  async setLock(
    @Request() request: ExpressRequest,
    @Param('id') id: string,
    @Body() dto: LockScheduleDto,
  ) {
    const result = await this.schedulesService.setLock(id, dto.is_locked);
    setAuditMeta(
      request,
      dto.is_locked ? 'Kunci Jadwal Modul' : 'Buka Kunci Jadwal Modul',
      result.moduls.nama_modul,
    );
    return result;
  }

  @Patch(':id')
  @RequirePermission('jdw', 'can_edit')
  async update(
    @Request() request: ExpressRequest,
    @Param('id') id: string,
    @Body() dto: UpdateScheduleDto,
  ) {
    const result = await this.schedulesService.update(id, dto);
    setAuditMeta(request, 'Ubah Jadwal Modul', result.moduls.nama_modul);
    return result;
  }

  @Delete(':id')
  @RequirePermission('jdw', 'can_delete')
  async remove(@Request() request: ExpressRequest, @Param('id') id: string) {
    const result = await this.schedulesService.remove(id);
    setAuditMeta(request, 'Hapus Jadwal Modul', result.moduls.nama_modul);
    return result;
  }
}

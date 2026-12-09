import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CreatePeriodDto, UpdatePeriodDto } from './dto/period.dto';
import { PeriodsService } from './periods.service';

@Controller('periods')
export class PeriodsController {
  constructor(private readonly periodsService: PeriodsService) {}

  @Get()
  @RequirePermission('jdw', 'can_view')
  findAll() {
    return this.periodsService.findAll();
  }

  @Post()
  @RequirePermission('jdw', 'can_create')
  create(@Body() dto: CreatePeriodDto) {
    return this.periodsService.create(dto);
  }

  @Patch(':id')
  @RequirePermission('jdw', 'can_edit')
  update(@Param('id') id: string, @Body() dto: UpdatePeriodDto) {
    return this.periodsService.update(id, dto);
  }

  @Patch(':id/advance-review')
  @RequirePermission('jdw', 'can_edit')
  advanceReview(@Param('id') id: string) {
    return this.periodsService.advanceReview(id);
  }

  @Delete(':id')
  @RequirePermission('jdw', 'can_delete')
  remove(@Param('id') id: string) {
    return this.periodsService.remove(id);
  }
}

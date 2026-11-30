import { InitialIndicatorDto } from '../../indicators/dto/indicator.dto';
import { InitialScheduleDto } from '../../schedules/dto/schedule.dto';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsDefined,
  IsObject,
  IsArray,
  ValidateNested,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const MODULE_TYPES = [
  'checklist',
  'metrics_data',
  'document_verification',
] as const;

const TEMPLATE_STATUSES = ['draf', 'terbit'] as const;

export class CreateModuleDto {
  @IsDefined({ message: 'Jadwal wajib diisi saat membuat modul.' })
  @IsObject()
  @ValidateNested()
  @Type(() => InitialScheduleDto)
  jadwal!: InitialScheduleDto;

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => InitialIndicatorDto)
  indikators?: InitialIndicatorDto[];

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  @Matches(/\S/)
  nama_modul!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  jenis_template?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(36)
  id_unit_pic!: string;

  @IsOptional()
  @IsIn(MODULE_TYPES)
  module_type?: (typeof MODULE_TYPES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  scoring_threshold?: number;
}

export class UpdateModuleDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  @Matches(/\S/)
  nama_modul?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  jenis_template?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(36)
  id_unit_pic?: string;

  @IsOptional()
  @IsIn(TEMPLATE_STATUSES)
  status_template?: (typeof TEMPLATE_STATUSES)[number];

  @IsOptional()
  @IsIn(MODULE_TYPES)
  module_type?: (typeof MODULE_TYPES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  scoring_threshold?: number | null;
}

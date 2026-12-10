import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const WIB_DATETIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/;

export class ScheduleStageDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  tahap!: number;

  @Matches(WIB_DATETIME_PATTERN, {
    message: 'mulai_penilaian tahap harus berupa tanggal dan waktu WIB.',
  })
  mulai_penilaian!: string;

  @Matches(WIB_DATETIME_PATTERN, {
    message: 'tenggat_unggah tahap harus berupa tanggal dan waktu WIB.',
  })
  tenggat_unggah!: string;
}

export class InitialScheduleDto {
  @IsString()
  @MinLength(1)
  @MaxLength(36)
  id_periode!: string;

  @Matches(WIB_DATETIME_PATTERN, {
    message: 'tenggat_unggah harus berupa tanggal dan waktu WIB.',
  })
  tenggat_unggah!: string;

  @Matches(WIB_DATETIME_PATTERN, {
    message: 'mulai_penilaian harus berupa tanggal dan waktu WIB.',
  })
  mulai_penilaian!: string;

  @IsOptional()
  @IsBoolean()
  is_locked?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  target_tahap?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  tahap_aktif?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScheduleStageDto)
  jadwal_tahapan?: ScheduleStageDto[];
}

export class CreateScheduleDto extends InitialScheduleDto {
  @IsString()
  @MinLength(1)
  @MaxLength(36)
  id_modul!: string;
}

export class UpdateScheduleDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(36)
  id_periode?: string;

  @IsOptional()
  @Matches(WIB_DATETIME_PATTERN, {
    message: 'tenggat_unggah harus berupa tanggal dan waktu WIB.',
  })
  tenggat_unggah?: string;

  @IsOptional()
  @Matches(WIB_DATETIME_PATTERN, {
    message: 'mulai_penilaian harus berupa tanggal dan waktu WIB.',
  })
  mulai_penilaian?: string;

  @IsOptional()
  @IsBoolean()
  is_locked?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  target_tahap?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  tahap_aktif?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScheduleStageDto)
  jadwal_tahapan?: ScheduleStageDto[];
}

export class LockScheduleDto {
  @IsBoolean()
  is_locked!: boolean;
}

import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const WIB_DATETIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/;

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
}

export class LockScheduleDto {
  @IsBoolean()
  is_locked!: boolean;
}

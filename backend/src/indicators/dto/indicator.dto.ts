import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Matches,
  Min,
  MinLength,
} from 'class-validator';

export class CreateIndicatorDto {
  @IsString()
  @MinLength(1)
  @MaxLength(36)
  id_modul!: string;

  @IsString()
  @MinLength(1)
  @Matches(/\S/)
  deskripsi_indikator!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  guide_notes?: string;

  @IsOptional()
  @IsBoolean()
  is_mandatory?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9999)
  nomor_urut?: number;
}

export class UpdateIndicatorDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @Matches(/\S/)
  deskripsi_indikator?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  guide_notes?: string | null;

  @IsOptional()
  @IsBoolean()
  is_mandatory?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9999)
  nomor_urut?: number;
}

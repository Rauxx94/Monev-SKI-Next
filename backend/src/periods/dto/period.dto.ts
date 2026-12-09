import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Matches,
  Min,
  MinLength,
} from 'class-validator';

export const PERIOD_CYCLES = [
  'Bulanan',
  'Triwulan',
  'Semester',
  'Tahunan',
] as const;

export class CreatePeriodDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Matches(/\S/)
  nama_periode!: string;

  @IsIn(PERIOD_CYCLES)
  siklus!: (typeof PERIOD_CYCLES)[number];

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(9999)
  tahun!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  jumlah_review?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  review_ke?: number;
}

export class UpdatePeriodDto extends CreatePeriodDto {}

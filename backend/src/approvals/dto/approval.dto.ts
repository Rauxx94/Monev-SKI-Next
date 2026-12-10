import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export const LEADER_DECISIONS = [
  'Setuju',
  'Disetujui',
  'Ditolak',
  'Revisi',
  'Disposisi',
] as const;

export type LeaderDecisionValue = (typeof LEADER_DECISIONS)[number];

export class LeaderDecisionDto {
  @IsOptional()
  @IsString()
  id_eviden?: string;

  @IsOptional()
  @IsString()
  id_rekomendasi?: string;

  @IsOptional()
  @IsString()
  id_modul?: string;

  @IsOptional()
  @IsString()
  id_jadwal?: string;

  @IsIn(LEADER_DECISIONS)
  keputusan!: LeaderDecisionValue;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  catatan_disposisi?: string;
}

export class LeaderBulkApproveDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  ids!: string[];
}

export class CreateRecommendationDto {
  @IsString()
  @MinLength(1)
  id_modul!: string;

  @IsString()
  @MinLength(1)
  id_jadwal!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  poin_rekomendasi!: string;
}

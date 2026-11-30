import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export const EVIDENCE_INPUT_TYPES = [
  'file',
  'link',
  'numeric',
  'binary_score',
  'risk_scale',
  'pbj_matrix',
] as const;

export type EvidenceInputType = (typeof EVIDENCE_INPUT_TYPES)[number];

export class UploadEvidenceDto {
  @IsString()
  @MinLength(1)
  id_jadwal!: string;

  @IsString()
  @MinLength(1)
  id_indikator!: string;

  @IsOptional()
  @IsIn(EVIDENCE_INPUT_TYPES)
  tipe_eviden?: EvidenceInputType;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  link_url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  link_title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  nilai_isian?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  display_title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  meta_summary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  folder_label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  target_eviden_id?: string;
}

export class QueryEvidenceDto {
  @IsOptional()
  @IsString()
  id_modul?: string;

  @IsOptional()
  @IsString()
  id_jadwal?: string;
}

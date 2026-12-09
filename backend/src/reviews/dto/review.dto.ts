import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const REVIEW_DECISIONS = ['ok', 'revisi', 'pending', 'final'] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export class ReviewItemDto {
  @IsString()
  @MinLength(1)
  id_eviden!: string;

  @IsIn(REVIEW_DECISIONS)
  status!: ReviewDecision;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  catatan?: string;
}

export class SubmitReviewsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReviewItemDto)
  reviews!: ReviewItemDto[];
}

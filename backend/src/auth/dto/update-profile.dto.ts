import {
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nama_lengkap?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  nip_username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  password_lama?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  password_baru?: string;
}
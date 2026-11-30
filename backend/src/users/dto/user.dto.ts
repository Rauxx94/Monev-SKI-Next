import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  nip_username!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nama_lengkap!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(100)
  password!: string;

  @IsString()
  @MinLength(1)
  id_role!: string;

  @IsOptional()
  @IsString()
  id_unit?: string | null;

  @IsOptional()
  @IsBoolean()
  status_aktif?: boolean;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  nip_username?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nama_lengkap?: string;

  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(100)
  password?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  id_role?: string;

  @IsOptional()
  @IsString()
  id_unit?: string | null;

  @IsOptional()
  @IsBoolean()
  status_aktif?: boolean;
}

export class ToggleUserStatusDto {
  @IsBoolean()
  status_aktif!: boolean;
}

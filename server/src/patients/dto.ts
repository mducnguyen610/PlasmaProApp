import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PHONE = /^\s*(0(\s*\d){9}|\+84(\s*\d){9})\s*$/;
const optional = { required: false } as const;

export class CreatePatient {
  @ApiProperty({ ...optional, description: 'UUID do ứng dụng sinh, để gửi lại không tạo trùng' }) @IsOptional() @IsUUID() id?: string;
  @ApiProperty({ ...optional, enum: ['full', 'code_only'] }) @IsOptional() @IsIn(['full', 'code_only']) identityMode?: 'full' | 'code_only';
  @ApiProperty({ ...optional, example: 'Bệnh nhân thử' }) @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) name?: string;
  @ApiProperty({ ...optional, example: '1970-01-31' }) @IsOptional() @Matches(DATE) @IsISO8601({ strict: true }) birthDate?: string;
  @ApiProperty({ ...optional, enum: ['male', 'female'] }) @IsOptional() @IsIn(['male', 'female']) sex?: 'male' | 'female';
  @ApiProperty({ ...optional, example: '0912345678' }) @IsOptional() @Matches(PHONE) phone?: string;
  @ApiProperty({ ...optional, description: 'Chỉ cho hồ sơ code_only' }) @IsOptional() @IsInt() @Min(0) @Max(130) age?: number;
  @ApiProperty({ ...optional, enum: ['male', 'female', 'unknown'] }) @IsOptional() @IsIn(['male', 'female', 'unknown']) demographicSex?: string;
  @ApiProperty({ ...optional, description: 'Tạo luôn vết VT01' }) @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) woundLocation?: string;
  @ApiProperty(optional) @IsOptional() @IsBoolean() allowPhoneDuplicate?: boolean;
}

export class UpdatePatient {
  @ApiProperty({ description: 'version đọc được lúc mở hồ sơ' }) @IsInt() version!: number;
  @ApiProperty(optional) @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) name?: string;
  @ApiProperty(optional) @IsOptional() @Matches(DATE) @IsISO8601({ strict: true }) birthDate?: string;
  @ApiProperty({ ...optional, enum: ['male', 'female'] }) @IsOptional() @IsIn(['male', 'female']) sex?: 'male' | 'female';
  @ApiProperty(optional) @IsOptional() @Matches(PHONE) phone?: string;
  @ApiProperty(optional) @IsOptional() @IsBoolean() allowPhoneDuplicate?: boolean;
}

export class ArchivePatient {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason!: string;
  @ApiProperty(optional) @IsOptional() @Matches(DATE) @IsISO8601({ strict: true }) effectiveDate?: string;
}

export class AddDemographic {
  @ApiProperty() @IsInt() @Min(0) @Max(130) age!: number;
  @ApiProperty({ enum: ['male', 'female', 'unknown'] }) @IsIn(['male', 'female', 'unknown']) sex!: 'male' | 'female' | 'unknown';
}

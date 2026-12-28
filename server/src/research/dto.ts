import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Matches, MaxLength, Min, ValidateNested } from 'class-validator';

const opt = { required: false } as const;

export class CreateConsent {
  @ApiProperty() @IsBoolean() granted!: boolean;
  @ApiProperty({ ...opt, description: 'Mã phiếu giấy. Bắt buộc khi bác sĩ ghi đồng ý.' }) @IsOptional() @IsString() @IsNotEmpty() @MaxLength(40) formCode?: string;
  @ApiProperty({ ...opt, description: 'Ngày ký phiếu giấy, mặc định hôm nay' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) signedOn?: string;
}

const LEVELS = ['none', 'low', 'medium', 'high'];
class Trait {
  @ApiProperty({ ...opt, enum: LEVELS }) @IsOptional() @IsIn(LEVELS) level?: string;
  @ApiProperty(opt) @IsOptional() @IsString() @MaxLength(500) note?: string;
}
/** Năm tính chất trong TRAITS của src/lib/images/imageLabel.ts. */
export const TRAITS = ['granulation', 'necrosis', 'exudate', 'periwound', 'infection'] as const;
class Traits {
  @ApiProperty(opt) @IsOptional() @IsObject() @ValidateNested() @Type(() => Trait) granulation?: Trait;
  @ApiProperty(opt) @IsOptional() @IsObject() @ValidateNested() @Type(() => Trait) necrosis?: Trait;
  @ApiProperty(opt) @IsOptional() @IsObject() @ValidateNested() @Type(() => Trait) exudate?: Trait;
  @ApiProperty(opt) @IsOptional() @IsObject() @ValidateNested() @Type(() => Trait) periwound?: Trait;
  @ApiProperty(opt) @IsOptional() @IsObject() @ValidateNested() @Type(() => Trait) infection?: Trait;
}

export class CreateAnnotation {
  @ApiProperty({ description: 'Phiên bản nhãn đang xem lúc sửa, 0 khi ảnh chưa có nhãn' }) @IsInt() @Min(0) baseVersion!: number;
  @ApiProperty({ ...opt, enum: ['baseline', 'follow_up', 'post_session', 'data_collection'] }) @IsOptional() @IsIn(['baseline', 'follow_up', 'post_session', 'data_collection']) imageType?: string;
  @ApiProperty({ ...opt, type: 'array', items: { type: 'array', items: { type: 'number' } }, description: 'Các điểm [x, y] từ 0 đến 1 trên ảnh đã lưu' }) @IsOptional() @IsArray() @ArrayMaxSize(1000) outline?: [number, number][];
  @ApiProperty({ ...opt, enum: ['ai', 'ai_edited', 'seeded', 'manual'] }) @IsOptional() @IsIn(['ai', 'ai_edited', 'seeded', 'manual']) outlineSource?: string;
  @ApiProperty(opt) @IsOptional() @IsObject() @ValidateNested() @Type(() => Traits) traits?: Traits;
  @ApiProperty(opt) @IsOptional() @IsString() @MaxLength(2000) note?: string;
  @ApiProperty({ ...opt, enum: ['certain', 'uncertain'] }) @IsOptional() @IsIn(['certain', 'uncertain']) confidence?: string;
  @ApiProperty({ ...opt, enum: ['pass', 'fail'] }) @IsOptional() @IsIn(['pass', 'fail']) quality?: string;
  @ApiProperty(opt) @IsOptional() @IsString() @MaxLength(200) qualityReason?: string;
  @ApiProperty({ ...opt, description: 'true khi bác sĩ xác nhận nhãn' }) @IsOptional() @IsBoolean() confirmed?: boolean;
}

export class CreateDataset {
  @ApiProperty({ example: 'Bộ tháng 12' }) @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
}

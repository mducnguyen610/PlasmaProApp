import { plainToInstance, Type } from 'class-transformer';
import { BadRequestException } from '@nestjs/common';
import { CreateAnnotation } from '../research/dto.js';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsISO8601, IsNotEmpty, IsObject, IsOptional, IsUUID, Max, Min, ValidateNested, validateSync } from 'class-validator';

export class ImageMeta {
  @IsOptional() @IsUUID() id?: string;
  @IsInt() @Min(1) @Max(20000) width!: number;
  @IsInt() @Min(1) @Max(20000) height!: number;
  @IsOptional() @IsISO8601() capturedAt?: string;
  /** CaptureMetadata trong src/lib/capture/types.ts. */
  @IsOptional() @IsObject() capture?: object;
  /** Phần bác sĩ đánh dấu, gán trên ảnh (WoundImage trong src/lib/types.ts, không gồm capture). */
  @IsOptional() @IsObject() marks?: object;
}
/** annotation: nhãn của ảnh đại diện, trùng với marks.label. Ghi thành phiên bản nhãn trong cùng giao dịch. */
class SetImageMeta extends ImageMeta {
  @IsOptional() @IsObject() @ValidateNested() @Type(() => CreateAnnotation) annotation?: CreateAnnotation;
}
export class CaptureSetMeta {
  @IsUUID() @IsNotEmpty() id!: string;
  @IsOptional() @IsUUID() visitId?: string;
  @IsISO8601() capturedAt!: string;
  /** Thứ tự ảnh đại diện trong 5 tệp, từ 1. */
  @IsInt() @Min(1) @Max(5) representative!: number;
  /** Bộ mới phải đủ 5 ảnh (SET_MIN trong src/lib/capture/captureSet.ts). */
  @IsArray() @ArrayMinSize(5) @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => SetImageMeta) images!: SetImageMeta[];
}

/** Trường meta trong multipart là chuỗi JSON, nên tự đọc và kiểm. */
export function parseMeta<T extends object>(type: new () => T, text: unknown): T {
  let value: unknown;
  try {
    value = JSON.parse(String(text));
  } catch {
    throw new BadRequestException('Trường meta phải là JSON.');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Trường meta phải là đối tượng JSON.');
  const dto = plainToInstance(type, value);
  const errors = validateSync(dto, { whitelist: true, forbidNonWhitelisted: true });
  if (errors.length) throw new BadRequestException(`Trường meta không hợp lệ: ${errors.map((e) => e.property).join(', ')}.`);
  return dto;
}

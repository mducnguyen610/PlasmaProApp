import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export const KINDS = ['capture', 'evaluation', 'plan'] as const;
export type DraftKind = (typeof KINDS)[number];
export const DRAFT_ID = /^[\w-]{1,100}$/;
const opt = { required: false } as const;

/** Gửi kèm khi lưu hồ sơ chính thức: nháp được đóng trong cùng giao dịch. */
export class ClosesDraft {
  @ApiProperty({ enum: KINDS }) @IsIn(KINDS) kind!: DraftKind;
  @ApiProperty() @Matches(DRAFT_ID) id!: string;
}

class Based {
  @ApiProperty({ ...opt, description: 'Các mã lần lưu mà máy này dựa vào: lần đã xác nhận và những lần gửi chưa nhận được trả lời' })
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsUUID(undefined, { each: true }) base?: string[];
}
export class SaveDraft extends Based {
  @ApiProperty({ description: 'Mã của lần lưu này, ứng dụng sinh' }) @IsUUID() revision!: string;
  @ApiProperty(opt) @IsOptional() @IsUUID() patientId?: string;
  @ApiProperty(opt) @IsOptional() @IsUUID() woundId?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(1000) scope!: string;
  @ApiProperty({ description: 'Nội dung nháp của ứng dụng. Nháp bộ ảnh có shots[].key, không kèm tệp' }) @IsObject() content!: object;
  @ApiProperty({ ...opt, description: 'true: bác sĩ chọn giữ bản của máy này khi hai bên khác nhau' }) @IsOptional() @IsBoolean() overwrite?: boolean;
}
/** Không gửi base: đóng dù nháp đang ở lần lưu nào. */
export class CloseDraft extends Based {}

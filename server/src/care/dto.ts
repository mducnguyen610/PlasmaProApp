import { ClosesDraft } from '../drafts/dto.js';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

const opt = { required: false } as const;
const EVENT_KINDS = ['connected', 'disconnected', 'signal_lost', 'device_error', 'warning', 'reading'] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class PhaseDto {
  @ApiProperty() @Matches(DATE) @IsISO8601({ strict: true }) from!: string;
  @ApiProperty() @Matches(DATE) @IsISO8601({ strict: true }) to!: string;
  @ApiProperty() @IsIn(['daily', 'every_n_days', 'n_per_week']) pattern!: 'daily' | 'every_n_days' | 'n_per_week';
  @ApiProperty() @IsInt() @Min(1) @Max(365) n!: number;
}

export class CreatePlan {
  @ApiProperty(opt) @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsUUID() woundId!: string;
  @ApiProperty({ ...opt, description: 'Có khi sửa phác đồ đang mở' }) @IsOptional() @IsUUID() planKey?: string;
  @ApiProperty({ ...opt, description: 'Phiên bản mới nhất lúc bác sĩ mở để sửa' }) @IsOptional() @IsInt() baseVersion?: number;
  @ApiProperty(opt) @IsOptional() @IsString() @MaxLength(200) title?: string;
  @ApiProperty() @Matches(DATE) @IsISO8601({ strict: true }) startDate!: string;
  @ApiProperty() @Matches(DATE) @IsISO8601({ strict: true }) endDate!: string;
  @ApiProperty(opt) @IsOptional() @Matches(DATE) @IsISO8601({ strict: true }) effectiveFrom?: string;
  @ApiProperty(opt) @IsOptional() @IsInt() @Min(1) @Max(24) sessionsPerDay?: number;
  @ApiProperty(opt) @IsOptional() @IsInt() @Min(0) @Max(1440) minIntervalMin?: number;
  @ApiProperty(opt) @IsOptional() @IsInt() @Min(1) @Max(36000) durationSec?: number;
  @ApiProperty(opt) @IsOptional() @IsNumber() @Min(0) doseLevel?: number;
  @ApiProperty(opt) @IsOptional() @IsString() @MaxLength(40) treatmentMode?: string;
  @ApiProperty({ ...opt, type: [PhaseDto] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => PhaseDto) phases?: PhaseDto[];
  @ApiProperty(opt) @IsOptional() @IsString() @MaxLength(4000) notes?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
  @ApiProperty({ ...opt, description: 'Trường chỉ ứng dụng dùng, lưu và trả lại nguyên vẹn' }) @IsOptional() @IsObject() extra?: Record<string, unknown>;
  @ApiProperty({ ...opt, description: 'Nháp vừa được lưu thành phác đồ này' }) @IsOptional() @IsObject() @ValidateNested() @Type(() => ClosesDraft) draft?: ClosesDraft;
}

export class PlanAction {
  @ApiProperty({ enum: ['pause', 'resume', 'end', 'extend', 'delete'] }) @IsIn(['pause', 'resume', 'end', 'extend', 'delete']) action!: 'pause' | 'resume' | 'end' | 'extend' | 'delete';
  @ApiProperty({ ...opt, description: 'Ngày kết thúc mới, khi action = extend' }) @IsOptional() @Matches(DATE) @IsISO8601({ strict: true }) toEnd?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class AckPlan {
  @ApiProperty() @IsUUID() planId!: string;
}

export class CreateSession {
  @ApiProperty(opt) @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsUUID() deviceId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) deviceSessionId!: string;
  @ApiProperty(opt) @IsOptional() @IsUUID() woundId?: string;
  @ApiProperty(opt) @IsOptional() @IsUUID() planId?: string;
  @ApiProperty() @IsISO8601() startedAt!: string;
  @ApiProperty(opt) @IsOptional() @IsISO8601() endedAt?: string;
  @ApiProperty() @IsInt() @Min(0) @Max(86400) durationSec!: number;
  @ApiProperty(opt) @IsOptional() @IsNumber() @Min(0) energyWh?: number;
  @ApiProperty() @IsIn(['completed', 'interrupted', 'over_limit', 'unknown']) status!: string;
  @ApiProperty() @IsIn(['device', 'manual', 'simulated']) source!: string;
  @ApiProperty(opt) @IsOptional() @IsIn(['done', 'stopped', 'error']) endState?: string;
  @ApiProperty(opt) @IsOptional() @IsIn(['patient_stop']) stopCause?: string;
}

export class SessionNote {
  @ApiProperty(opt) @IsOptional() @IsInt() @Min(0) @Max(10) painBefore?: number;
  @ApiProperty(opt) @IsOptional() @IsInt() @Min(0) @Max(10) painAfter?: number;
  @ApiProperty(opt) @IsOptional() @IsBoolean() burning?: boolean;
  @ApiProperty(opt) @IsOptional() @IsBoolean() stinging?: boolean;
  @ApiProperty(opt) @IsOptional() @IsBoolean() rednessNextDay?: boolean;
  @ApiProperty(opt) @IsOptional() @IsBoolean() swellingNextDay?: boolean;
}
export class PushSessionNote extends SessionNote {
  @ApiProperty() @IsUUID() sessionId!: string;
}

export class CreateReport {
  @ApiProperty(opt) @IsOptional() @IsUUID() id?: string;
  @ApiProperty({ enum: ['symptom', 'device', 'wrong_wound'], description: 'wrong_wound: phác đồ không phải cho vết thương của bệnh nhân, bắt buộc có planId' })
  @IsIn(['symptom', 'device', 'wrong_wound']) kind!: 'symptom' | 'device' | 'wrong_wound';
  @ApiProperty({ ...opt, description: 'Phác đồ bị báo sai vết. Chỉ dùng với wrong_wound' }) @IsOptional() @IsUUID() planId?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(4000) content!: string;
  @ApiProperty(opt) @IsOptional() @IsInt() @Min(0) @Max(10) painLevel?: number;
  @ApiProperty(opt) @IsOptional() @IsUUID() woundId?: string;
  @ApiProperty({ ...opt, description: 'Lúc triệu chứng hoặc sự cố xảy ra, theo điện thoại' }) @IsOptional() @IsISO8601() occurredAt?: string;
  @ApiProperty({ ...opt, description: 'Lúc bấm lưu, theo điện thoại' }) @IsOptional() @IsISO8601() recordedAt?: string;
}

export class ResolveHeld {
  @ApiProperty({ enum: ['accept', 'dismiss'], description: 'accept: ghi vào hồ sơ. dismiss: không dùng, bản gốc vẫn được giữ' }) @IsIn(['accept', 'dismiss']) action!: 'accept' | 'dismiss';
  @ApiProperty({ ...opt, description: 'Bắt buộc khi dismiss' }) @IsOptional() @IsString() @IsNotEmpty() @MaxLength(500) note?: string;
}

export class HandleReport {
  @ApiProperty() @IsIn([true]) handled!: boolean;
  @ApiProperty({ ...opt, enum: ['plan_wrong', 'plan_correct'], description: 'Bắt buộc với báo cáo wrong_wound. plan_wrong: kết thúc phác đồ. plan_correct: bệnh nhân điều trị tiếp được' })
  @IsOptional() @IsIn(['plan_wrong', 'plan_correct']) outcome?: 'plan_wrong' | 'plan_correct';
}

export class CreateLink {
  @ApiProperty(opt) @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsUUID() planId!: string;
  @ApiProperty() @IsUUID() deviceId!: string;
  @ApiProperty({ ...opt, description: 'Lúc nạp theo điện thoại, khi gửi muộn' }) @IsOptional() @IsISO8601() at?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(40) transport!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(40) result!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(100) attempts!: number;
  @ApiProperty(opt) @IsOptional() @IsString() @MaxLength(100) code?: string;
}

export class CreateDeviceEvent {
  @ApiProperty({ description: 'Ứng dụng sinh; gửi lại cùng mã không tạo bản thứ hai' }) @IsUUID() id!: string;
  @ApiProperty() @IsUUID() deviceId!: string;
  @ApiProperty(opt) @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) deviceSessionId?: string;
  @ApiProperty({ enum: EVENT_KINDS }) @IsIn(EVENT_KINDS) kind!: (typeof EVENT_KINDS)[number];
  @ApiProperty({ ...opt, description: 'Mã lỗi hoặc cảnh báo' }) @IsOptional() @IsString() @IsNotEmpty() @MaxLength(100) code?: string;
  @ApiProperty({ ...opt, description: 'Thông số kèm theo: tên và một số, chuỗi ngắn hoặc đúng sai. Bắt buộc với reading' }) @IsOptional() @IsObject() data?: Record<string, unknown>;
  @ApiProperty() @IsIn(['device', 'simulated']) source!: string;
  @ApiProperty({ description: 'Giờ trên điện thoại' }) @IsISO8601() at!: string;
}

export class CreateDevice {
  @ApiProperty({ example: 'TB-001' }) @IsString() @IsNotEmpty() @MaxLength(40) code!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(60) serial!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(60) model!: string;
}
export class DeviceLifecycle {
  @ApiProperty({ enum: ['disinfected', 'ready'] }) @IsIn(['disinfected', 'ready']) lifecycle!: 'disinfected' | 'ready';
}
export class AssignDevice {
  @ApiProperty() @IsUUID() patientId!: string;
}

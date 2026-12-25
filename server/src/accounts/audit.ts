import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsISO8601, IsOptional, IsString, MaxLength } from 'class-validator';
import { Roles } from '../auth/guard.js';
import { Db } from '../db.js';

class AuditQuery {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(40) entity?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsISO8601() from?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsISO8601() to?: string;
}

/** Nhật ký kiểm toán. Không trả nội dung trước và sau sửa vì quản trị không đọc hồ sơ lâm sàng. */
@ApiTags('Kiểm toán')
@ApiBearerAuth()
@Roles('admin')
@Controller('audit')
export class AuditController {
  constructor(private readonly db: Db) {}

  @Get()
  list(@Query() q: AuditQuery) {
    return this.db.query(
      `SELECT l.seq::int, l.at, a.username AS actor, l.action, l.target_type AS "targetType", l.target_id AS "targetId", p.code AS "patientCode", l.detail
       FROM audit_log l LEFT JOIN account a ON a.id = l.actor_id LEFT JOIN patient p ON p.id = l.patient_id
       WHERE ($1::text IS NULL OR l.target_type = $1) AND ($2::timestamptz IS NULL OR l.at >= $2) AND ($3::timestamptz IS NULL OR l.at <= $3)
       ORDER BY l.seq DESC LIMIT 500`,
      [q.entity, q.from, q.to],
    );
  }
}

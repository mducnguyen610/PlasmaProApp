import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, IsString, MaxLength } from 'class-validator';
import { Roles } from '../auth/guard.js';
import { Db } from '../db.js';

/** Nhóm việc để lọc: nhật ký xem nhiều dòng, không lọc thì che mất việc khác. */
const GROUPS = {
  login: ['login', 'login_failed', 'login_blocked'],
  view: ['record_list', 'record_view', 'image_view', 'thumbnail_view'],
};

class AuditQuery {
  @ApiProperty({ required: false, enum: ['login', 'view', 'change'], description: 'change: mọi việc khác hai nhóm kia' })
  @IsOptional() @IsIn(['login', 'view', 'change']) group?: 'login' | 'view' | 'change';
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
      `SELECT l.seq::int, l.at, a.username AS actor, l.action, l.target_type AS "targetType", l.target_id AS "targetId", t.username AS "targetName", p.code AS "patientCode", l.detail
       FROM audit_log l LEFT JOIN account a ON a.id = l.actor_id LEFT JOIN patient p ON p.id = l.patient_id
         LEFT JOIN account t ON l.target_type = 'account' AND t.id = l.target_id
       WHERE ($1::text IS NULL OR l.target_type = $1) AND ($2::timestamptz IS NULL OR l.at >= $2) AND ($3::timestamptz IS NULL OR l.at <= $3)
         AND ($4::text[] IS NULL OR l.action = ANY ($4)) AND ($5::text[] IS NULL OR l.action <> ALL ($5))
       ORDER BY l.seq DESC LIMIT 500`,
      [q.entity, q.from, q.to, q.group && q.group !== 'change' ? GROUPS[q.group] : null, q.group === 'change' ? Object.values(GROUPS).flat() : null],
    );
  }

  /** Các lần sao lưu gần nhất, mới trước (ops/backup.sh ghi). */
  @Get('backups')
  backups() {
    return this.db.query('SELECT at, name, ok, detail FROM backup_run ORDER BY seq DESC LIMIT 10');
  }
}

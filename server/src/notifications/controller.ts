import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Matches, MaxLength } from 'class-validator';
import { notFound } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { Db } from '../db.js';
import { NOTICES, type NoticeKind } from './notify.js';

class PushToken {
  @ApiProperty({ example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]' }) @Matches(/^Expo(nent)?PushToken\[[^\]\s]+\]$/) @MaxLength(200) token!: string;
}

@ApiTags('Thông báo')
@ApiBearerAuth()
@Roles('doctor', 'patient')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly db: Db) {}

  /** 100 thông báo gần nhất của mình. Bác sĩ chỉ thấy của hồ sơ còn phụ trách. */
  @Get()
  async list(@CurrentUser() user: User) {
    const rows = await this.db.query<{ kind: NoticeKind }>(
      `SELECT n.id, n.kind, n.patient_id AS "patientId", n.ref_id AS "refId", n.created_at AS "createdAt", n.read_at AS "readAt"
       FROM notification n JOIN patient p ON p.id = n.patient_id
       WHERE n.account_id = $1 AND ($2 OR p.doctor_id = $1) ORDER BY n.created_at DESC, n.id DESC LIMIT 100`, [user.id, user.role === 'patient']);
    return rows.map((n) => ({ ...n, title: NOTICES[n.kind].title, body: NOTICES[n.kind].body }));
  }

  @Post(':id/read') @HttpCode(200)
  async read(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    const [row] = await this.db.query('UPDATE notification SET read_at = coalesce(read_at, now()) WHERE id = $1 AND account_id = $2 RETURNING id, read_at AS "readAt"', [id, user.id]);
    if (!row) throw notFound();
    return row;
  }

  /** Điện thoại đổi người đăng nhập thì địa chỉ chuyển sang tài khoản mới. */
  @Put('push-token')
  async token(@CurrentUser() user: User, @Body() { token }: PushToken) {
    await this.db.query(
      `INSERT INTO push_token (token, account_id, session_id) VALUES ($1, $2, $3)
       ON CONFLICT (token) DO UPDATE SET account_id = excluded.account_id, session_id = excluded.session_id, updated_at = now(), revoked_at = NULL`,
      [token, user.id, user.sessionId]);
    return { ok: true };
  }
}

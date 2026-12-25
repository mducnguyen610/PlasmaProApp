/** Đồng bộ: đẩy các thay đổi xếp hàng trên điện thoại (changeId giữ nguyên khi gửi lại) và kéo thay đổi theo seq. */
import { Body, Controller, DefaultValuePipe, Get, HttpCode, HttpException, ParseIntPipe, Post, Query, ValidationPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsObject, IsUUID, ValidateNested } from 'class-validator';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { AckPlan, CreateLink, CreatePlan, CreateReport, CreateSession, PushSessionNote } from '../care/dto.js';
import { CareService, LINK, NOTE, PLAN, REPORT, SESSION, settlePlans } from '../care/service.js';
import { Db, type Queryable } from '../db.js';
import { isDenied, logDenied } from '../errors.js';

const OPS = {
  'plan.create': [CreatePlan, 'createPlan'],
  'plan.ack': [AckPlan, 'ackPlan'],
  'session.create': [CreateSession, 'createSession'],
  'session.note': [PushSessionNote, 'putNote'],
  'report.create': [CreateReport, 'createReport'],
  'link.create': [CreateLink, 'createLink'],
} as const;

class Change {
  @ApiProperty() @IsUUID() changeId!: string;
  @ApiProperty({ enum: Object.keys(OPS) }) @IsIn(Object.keys(OPS)) type!: keyof typeof OPS;
  @ApiProperty() @IsObject() data!: object;
}
class Push {
  @ApiProperty({ type: [Change] }) @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => Change) changes!: Change[];
}

const TABLES: Record<string, { key: string; columns: string }> = {
  patient: { key: 'id', columns: `p.id, p.code, p.version, p.archived_at AS "archivedAt"` },
  wound: { key: 'id', columns: `p.id, p.patient_id AS "patientId", p.code, p.location, p.status, p.version` },
  treatment_plan: { key: 'id', columns: PLAN },
  treatment_session: { key: 'id', columns: SESSION },
  session_note: { key: 'session_id', columns: NOTE },
  symptom_report: { key: 'id', columns: REPORT },
  device_link_log: { key: 'id', columns: LINK },
};

const validator = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });

@ApiTags('Đồng bộ')
@ApiBearerAuth()
@Roles('doctor', 'patient')
@Controller('sync')
export class SyncController {
  constructor(private readonly db: Db, private readonly care: CareService) {}

  /** Mỗi thay đổi một giao dịch: lỗi ở một thay đổi không chặn thay đổi sau. */
  @Post('push') @HttpCode(200)
  async push(@CurrentUser() user: User, @Body() body: Push) {
    const results = [];
    // 'duplicate' chỉ khi chính tài khoản này đã gửi changeId đó; người khác dùng thì từ chối, không báo như đã nhận.
    const done = async (changeId: string) => {
      const [row] = await this.db.query('SELECT account_id FROM sync_change WHERE change_id = $1', [changeId]);
      if (!row) return null;
      return row.account_id === user.id
        ? { changeId, status: 'duplicate' }
        : { changeId, status: 'rejected', code: 409, message: 'Mã thay đổi đã được dùng.' };
    };
    for (const { changeId, type, data } of body.changes) {
      const before = await done(changeId);
      if (before) { results.push(before); continue; }
      const [dto, method] = OPS[type];
      try {
        const value = await validator.transform(data, { type: 'body', metatype: dto });
        const record = await this.db.transaction(async (tx: Queryable) => {
          await tx.query(`SELECT set_config('app.change_id', $1, true), set_config('app.account_id', $2, true)`, [changeId, user.id]);
          return (this.care[method] as (tx: Queryable, user: User, body: unknown) => Promise<unknown>).call(this.care, tx, user, value);
        });
        results.push({ changeId, status: 'applied', record });
      } catch (e: any) {
        // Cùng changeId vừa được một yêu cầu khác ghi xong.
        const other = e?.code === '23505' ? await done(changeId) : null;
        if (other) { results.push(other); continue; }
        const invalid = typeof e?.code === 'string' && /^(22|23)/.test(e.code);
        if (!(e instanceof HttpException) && !invalid) throw e;
        if (isDenied(e)) await logDenied(this.db, user, `sync ${type}`);
        results.push({ changeId, status: 'rejected', code: invalid ? 400 : e.getStatus(), message: invalid ? 'Dữ liệu không hợp lệ hoặc không khớp nhau.' : (e.getResponse() as any)?.message ?? e.message });
      }
    }
    return { results };
  }

  /** Bác sĩ nhận thay đổi của bệnh nhân mình phụ trách; bệnh nhân nhận của mình, chỉ thấy phác đồ đang áp dụng hoặc đã kết thúc. */
  @Get('pull')
  async pull(@CurrentUser() user: User, @Query('since', new DefaultValuePipe(0), ParseIntPipe) since: number) {
    const scope = user.role === 'patient' ? 'pt.id = $1' : 'pt.doctor_id = $1';
    const owner = user.role === 'patient' ? user.patientId : user.id;
    // Chuyển trạng thái tới hạn trước, mỗi hồ sơ một giao dịch để không giữ khóa của nhiều hồ sơ cùng lúc.
    for (const p of await this.db.query(`SELECT pt.id FROM patient pt WHERE ${scope}`, [owner])) {
      await this.db.transaction((tx) => settlePlans(tx, p.id));
    }
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT c.seq::int, c.entity, c.entity_id AS id FROM sync_change c JOIN patient pt ON pt.id = c.patient_id
         WHERE ${scope} AND c.seq > $2 ORDER BY c.seq LIMIT 500`, [owner, since]);
      // Nhiều lần sửa một bản ghi trong một đợt: chỉ gửi trạng thái hiện tại một lần, ở seq mới nhất.
      const latest = [...new Map(rows.map((r) => [`${r.entity}:${r.id}`, r])).values()].sort((a, b) => a.seq - b.seq);
      const changes = [];
      for (const r of latest) {
        const table = TABLES[r.entity];
        const hidden = user.role === 'patient' && r.entity === 'treatment_plan' ? `AND p.status <> 'scheduled'` : '';
        const { rows: [data] } = await tx.query(`SELECT ${table.columns} FROM ${r.entity} p WHERE p.${table.key} = $1 ${hidden}`, [r.id]);
        if (data) changes.push({ seq: r.seq, entity: r.entity, data });
      }
      return { changes, next: rows.at(-1)?.seq ?? since, more: rows.length === 500 };
    });
  }
}

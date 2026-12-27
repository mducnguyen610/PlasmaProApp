/** Đồng bộ: đẩy các thay đổi xếp hàng trên điện thoại (changeId giữ nguyên khi gửi lại) và kéo thay đổi theo seq. */
import { Body, Controller, DefaultValuePipe, Get, Headers, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsNotEmpty, IsObject, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { ResolveHeld } from '../care/dto.js';
import { CareService, clockSkew, LINK, NOTE, PLAN, REPORT, SESSION, settleDue } from '../care/service.js';
import { Db } from '../db.js';
import { isDenied, logDenied } from '../errors.js';
import { logView } from '../views.js';
import { applyChange, hold, isOp, OPS, type Refusal, refusalOf, resolveHeld } from './ops.js';

class Change {
  @ApiProperty() @IsUUID() changeId!: string;
  @ApiProperty({ enum: Object.keys(OPS) }) @IsString() @IsNotEmpty() @MaxLength(60) type!: string;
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

@ApiTags('Đồng bộ')
@ApiBearerAuth()
@Roles('doctor', 'patient')
@Controller('sync')
export class SyncController {
  constructor(private readonly db: Db, private readonly care: CareService) {}

  /**
   * Mỗi thay đổi một giao dịch: lỗi ở một thay đổi không chặn thay đổi sau.
   * Bị từ chối thì kèm reason; held: máy chủ đã giữ bản gốc, điện thoại được phép xóa; retry: gửi lại sau có thể được.
   */
  @Post('push') @HttpCode(200)
  async push(@CurrentUser() user: User, @Body() body: Push, @Headers('x-client-time') clock?: string) {
    const results = [];
    const skewSec = clockSkew(clock);
    const refused = (changeId: string, { status: code, reason, message }: Refusal, held: boolean, retry = false) => ({ changeId, status: 'rejected', code, reason, message, held, retry });
    // 'duplicate' chỉ khi chính tài khoản này đã gửi changeId đó; người khác dùng thì từ chối, không báo như đã nhận.
    const done = async (changeId: string) => {
      const [row] = await this.db.query(
        `SELECT account_id, NULL AS reason, NULL AS message FROM sync_change WHERE change_id = $1
         UNION ALL SELECT account_id, reason, message FROM held_change WHERE change_id = $1 LIMIT 1`, [changeId]);
      if (!row) return null;
      if (row.account_id !== user.id) return refused(changeId, { status: 409, reason: 'conflict', message: 'Mã thay đổi đã được dùng.' }, false);
      return row.reason ? refused(changeId, { status: 409, reason: row.reason, message: row.message }, true) : { changeId, status: 'duplicate' };
    };
    for (const change of body.changes) {
      const { changeId, type } = change;
      // Ứng dụng mới hơn máy chủ: điện thoại giữ lại, gửi được sau khi máy chủ cập nhật.
      if (!isOp(type)) { results.push(refused(changeId, { status: 400, reason: 'unsupported_type', message: 'Máy chủ chưa hỗ trợ loại dữ liệu này.' }, false, true)); continue; }
      const before = await done(changeId);
      if (before) { results.push(before); continue; }
      try {
        const record = await this.db.transaction((tx) => applyChange(this.care, tx, user, change, { skewSec }));
        results.push({ changeId, status: 'applied', record });
      } catch (e: any) {
        // Cùng changeId vừa được một yêu cầu khác ghi xong.
        const other = e?.code === '23505' ? await done(changeId) : null;
        if (other) { results.push(other); continue; }
        const refusal = refusalOf(e);
        if (!refusal) throw e;
        if (isDenied(e)) await logDenied(this.db, user, `sync ${type}`);
        // Xác nhận đọc một phiên bản đã thay không phải dữ liệu lâm sàng: không giữ.
        const keep = user.role === 'patient' && type !== 'plan.ack';
        const held = keep && await this.db.transaction((tx) => hold(tx, user, change, refusal, skewSec)).then(() => true, (error) => {
          console.error('Không giữ được bản ghi bị từ chối:', error.message);
          return false;
        });
        results.push(refused(changeId, refusal, held));
      }
    }
    return { results };
  }

  @Roles('doctor') @Patch('held/:id') @HttpCode(200)
  async resolve(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: ResolveHeld) {
    await this.db.transaction((tx) => resolveHeld(this.care, tx, user, id, body));
    return { ok: true };
  }

  /** Bác sĩ nhận thay đổi của bệnh nhân mình phụ trách; bệnh nhân nhận của mình, chỉ thấy phác đồ đang áp dụng hoặc đã kết thúc. */
  @Get('pull')
  async pull(@CurrentUser() user: User, @Query('since', new DefaultValuePipe(0), ParseIntPipe) since: number) {
    const scope = user.role === 'patient' ? 'pt.id = $1' : 'pt.doctor_id = $1';
    const owner = user.role === 'patient' ? user.patientId : user.id;
    await settleDue(this.db, scope, owner);
    await logView(this.db, user, 'record_list');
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

import { BadRequestException, Body, Controller, ConflictException, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { assertNotArchived, lockOwnedPatient, nextCode, stale, today, woundOf } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { audit, Db, type Queryable } from '../db.js';
import { rules } from '../shared.js';
import { PatientsService } from '../patients/service.js';
import { WOUND_COLUMNS } from './columns.js';

const optional = { required: false } as const;
/** Mã nhóm, loại nguyên nhân theo src/lib/assessment/clinicalCatalog.ts của ứng dụng. assertCodes kiểm mã thuộc danh mục. */
class Cause {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(60) group!: string;
  @ApiProperty(optional) @IsOptional() @IsString() @IsNotEmpty() @MaxLength(60) subtype?: string | null;
  @ApiProperty({ ...optional, enum: ['confirmed', 'suspected', 'insufficient'] }) @IsOptional() @IsIn(['confirmed', 'suspected', 'insufficient']) confirmation?: string;
}
class Onset {
  @ApiProperty({ ...optional, description: 'yyyy-mm-dd hoặc yyyy-mm' }) @IsOptional() @Matches(/^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/) onsetDate?: string;
  @ApiProperty(optional) @IsOptional() @IsBoolean() onsetUnknown?: boolean;
}
class CreateWound extends Onset {
  @ApiProperty(optional) @IsOptional() @IsUUID() id?: string;
  @ApiProperty({ example: 'Cẳng chân phải' }) @IsString() @IsNotEmpty() @MaxLength(200) location!: string;
  @ApiProperty(optional) @IsOptional() @IsObject() locationCode?: object;
  @ApiProperty(optional) @IsOptional() @IsObject() @ValidateNested() @Type(() => Cause) cause?: Cause;
}
class UpdateWound {
  @ApiProperty() @IsInt() version!: number;
  @ApiProperty(optional) @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) location?: string;
  @ApiProperty(optional) @IsOptional() @IsObject() locationCode?: object;
  @ApiProperty({ ...optional, description: 'Đặt hoặc bỏ dấu Cần tái khám' }) @IsOptional() @IsBoolean() revisit?: boolean;
  @ApiProperty({ ...optional, example: '2027-01-15', description: 'Ngày hẹn tái khám, chỉ gửi cùng revisit: true. Đặt dấu mà không gửi ngày thì ngày hẹn cũ bị bỏ' })
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) revisitDate?: string | null;
}
class SetCause extends Onset {
  @ApiProperty() @IsInt() version!: number;
  @ApiProperty() @IsObject() @ValidateNested() @Type(() => Cause) cause!: Cause;
}
class TrackWound {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason!: string;
  @ApiProperty(optional) @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

/** Ngày xuất hiện: đủ ngày, chỉ tháng, hoặc không rõ. */
function onsetValues(body: Onset): [string | null, string | null, boolean] {
  const date = body.onsetDate;
  if (!date) return [null, null, body.onsetUnknown ?? false];
  if (body.onsetUnknown) throw new BadRequestException('Chọn ngày xuất hiện hoặc không rõ, không chọn cả hai.');
  if (date > today()) throw new BadRequestException('Ngày xuất hiện không được sau hôm nay.');
  return date.length === 7 ? [`${date}-01`, 'month', false] : [date, 'day', false];
}

function assertCodes(body: { locationCode?: object; cause?: Cause }) {
  const problem = rules.woundCodesProblem(body);
  if (problem) throw new BadRequestException(problem);
}

@ApiTags('Vết thương')
@ApiBearerAuth()
@Roles('doctor')
@Controller()
export class WoundsController {
  constructor(private readonly db: Db, private readonly patients: PatientsService) {}

  @Post('patients/:patientId/wounds')
  create(@CurrentUser() user: User, @Param('patientId', ParseUUIDPipe) patientId: string, @Body() body: CreateWound) {
    return this.db.transaction(async (tx) => {
      const patient = await lockOwnedPatient(tx, user, patientId, { allowArchived: true });
      if (body.id) {
        const existing = await this.read(tx, body.id);
        if (existing) {
          if (existing.patientId !== patientId) throw new ConflictException('Mã vết thương đã được dùng.');
          return existing;
        }
      }
      assertNotArchived(patient);
      assertCodes(body);
      const { rows: [{ id }] } = await tx.query(
        `INSERT INTO wound (id, patient_id, code, location, location_code, start_date, onset_date, onset_precision, onset_unknown)
         VALUES (coalesce($1, uuidv7()), $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [body.id, patientId, await nextCode(tx, 'wound', 'VT', patientId), body.location, body.locationCode && JSON.stringify(body.locationCode), today(), ...onsetValues(body)],
      );
      if (body.cause) await this.addCause(tx, user, id, body.cause);
      await audit(tx, { actorId: user.id, action: 'wound_create', patientId, targetType: 'wound', targetId: id });
      return this.read(tx, id);
    });
  }

  @Patch('wounds/:id')
  update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateWound) {
    assertCodes(body);
    if (body.revisitDate && !body.revisit) throw new BadRequestException('Ngày hẹn chỉ gửi kèm khi đặt "Cần tái khám".');
    if (body.revisitDate && body.revisitDate < today()) throw new BadRequestException('Ngày hẹn phải từ hôm nay trở đi.');
    return this.change(user, id, body.version, 'wound_update', (tx) => tx.query(
      `UPDATE wound SET location = coalesce($2, location), location_code = coalesce($3, location_code),
         revisit_at = CASE WHEN $4::boolean IS NULL THEN revisit_at WHEN $4 THEN now() END,
         revisit_date = CASE WHEN $4::boolean IS NULL THEN revisit_date WHEN $4 THEN $5::date END WHERE id = $1`,
      [id, body.location, body.locationCode && JSON.stringify(body.locationCode), body.revisit, body.revisitDate],
    ));
  }

  /** Nguyên nhân cũ được giữ lại. Không gửi onsetDate và onsetUnknown thì ngày xuất hiện không đổi. */
  @Post('wounds/:id/causes')
  setCause(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: SetCause) {
    assertCodes(body);
    return this.change(user, id, body.version, 'wound_cause', async (tx) => {
      const keep = body.onsetDate === undefined && body.onsetUnknown === undefined;
      const [date, precision, unknown] = onsetValues(body);
      await tx.query(
        `UPDATE wound SET onset_date = CASE WHEN $2 THEN onset_date ELSE $3::date END, onset_precision = CASE WHEN $2 THEN onset_precision ELSE $4 END,
           onset_unknown = CASE WHEN $2 THEN onset_unknown ELSE $5 END WHERE id = $1`,
        [id, keep, date, precision, unknown],
      );
      await this.addCause(tx, user, id, body.cause);
    });
  }

  /** Kết thúc theo dõi một vết, có lý do và lịch sử như src/lib/wound/tracking.ts. Trả cả hồ sơ. */
  @Post('wounds/:id/end') @HttpCode(200)
  end(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: TrackWound) {
    return this.track(user, id, async (tx, wound) => {
      if (wound.status === 'closed') throw new ConflictException('Vết thương đã kết thúc theo dõi.');
      const { rows: [open] } = await tx.query("SELECT 1 FROM treatment_plan WHERE wound_id = $1 AND superseded_by IS NULL AND status <> 'ended'", [id]);
      if (open) throw new ConflictException('Vết đang có phác đồ chưa kết thúc. Kết thúc phác đồ trước.');
      await this.event(tx, user, wound, 'wound_end', body);
      await tx.query("UPDATE wound SET status = 'closed' WHERE id = $1", [id]);
    });
  }

  /** Mở lại theo dõi: vết về đúng trạng thái trước khi kết thúc. */
  @Post('wounds/:id/reopen') @HttpCode(200)
  reopen(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: TrackWound) {
    return this.track(user, id, async (tx, wound) => {
      if (wound.status !== 'closed') throw new ConflictException('Vết thương đang được theo dõi.');
      const { rows: [last] } = await tx.query(
        `SELECT id, before->>'woundStatus' AS status FROM tracking_event e WHERE wound_id = $1 AND kind = 'wound_end'
           AND NOT EXISTS (SELECT 1 FROM tracking_event u WHERE u.undo_of = e.id) ORDER BY seq DESC LIMIT 1`, [id]);
      await this.event(tx, user, wound, 'wound_reopen', body, last?.id);
      await tx.query("UPDATE wound SET status = coalesce($2, CASE WHEN follow_up_from IS NULL THEN 'active' ELSE 'follow_up' END) WHERE id = $1", [id, last?.status]);
    });
  }

  private async read(tx: Queryable, id: string) {
    return (await tx.query(`SELECT ${WOUND_COLUMNS} FROM wound WHERE id = $1`, [id])).rows[0];
  }

  private addCause(tx: Queryable, user: User, woundId: string, cause: Cause) {
    return tx.query('INSERT INTO wound_cause (wound_id, cause_group, subtype, confirmation, recorded_by, recorded_at) VALUES ($1, $2, $3, $4, $5, now())',
      [woundId, cause.group, cause.subtype, cause.confirmation, user.id]);
  }

  private change(user: User, id: string, version: number, action: string, write: (tx: Queryable) => Promise<unknown>) {
    return this.db.transaction(async (tx) => {
      const { patient_id } = await woundOf(tx, id);
      await lockOwnedPatient(tx, user, patient_id);
      const before = await this.read(tx, id);
      if (before.version !== version) throw stale();
      await write(tx);
      const after = await this.read(tx, id);
      await audit(tx, { actorId: user.id, action, patientId: patient_id, targetType: 'wound', targetId: id, before, after });
      return after;
    });
  }

  private async track(user: User, id: string, write: (tx: Queryable, wound: { id: string; patient_id: string; status: string }) => Promise<void>) {
    const patientId = await this.db.transaction(async (tx) => {
      const { patient_id } = await woundOf(tx, id);
      await lockOwnedPatient(tx, user, patient_id);
      // Đọc lại sau khi khóa hồ sơ.
      await write(tx, await woundOf(tx, id));
      return patient_id;
    });
    return this.patients.get(user, patientId);
  }

  private event(tx: Queryable, user: User, wound: { id: string; patient_id: string; status: string }, kind: string, body: TrackWound, undoOf?: string) {
    return tx.query(
      `INSERT INTO tracking_event (kind, patient_id, wound_id, recorded_by, recorded_at, reason, note, before, undo_of) VALUES ($1, $2, $3, $4, now(), $5, $6, $7, $8)`,
      [kind, wound.patient_id, wound.id, user.id, body.reason.trim(), body.note?.trim() || null, JSON.stringify({ woundStatus: wound.status }), undoOf]);
  }
}

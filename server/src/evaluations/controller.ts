import { BadRequestException, Body, ConflictException, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { closeDraft } from '../drafts/close.js';
import { ClosesDraft } from '../drafts/dto.js';
import { DraftsService } from '../drafts/service.js';
import { assertCanRead, assertNotArchived, lockOwnedPatient, notFound, stale, woundOf } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { audit, Db, type Queryable } from '../db.js';
import { rules } from '../shared.js';

const optional = { required: false } as const;

class EvaluationBody {
  @ApiProperty({ description: 'Nội dung phiếu theo từng tiêu chí' }) @IsObject() content!: object;
  @ApiProperty({ ...optional, nullable: true }) @IsOptional() @IsNumber() @Min(0) @Max(100000) areaCm2?: number | null;
  @ApiProperty({ ...optional, enum: ['improving', 'stable', 'worsening', 'insufficient'] }) @IsOptional() @IsIn(['improving', 'stable', 'worsening', 'insufficient']) trend?: string;
  @ApiProperty({ ...optional, enum: ['mild', 'moderate', 'severe'] }) @IsOptional() @IsIn(['mild', 'moderate', 'severe']) severity?: string;
  @ApiProperty({ ...optional, example: '2027-01-10' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsISO8601({ strict: true }) nextReview?: string;
  @ApiProperty(optional) @IsOptional() @IsBoolean() visibleToPatient?: boolean;
  @ApiProperty({ ...optional, description: 'Nháp vừa được lưu thành phiếu này' }) @IsOptional() @IsObject() @ValidateNested() @Type(() => ClosesDraft) draft?: ClosesDraft;
}
class CreateEvaluation extends EvaluationBody {
  @ApiProperty(optional) @IsOptional() @IsUUID() id?: string;
  @ApiProperty(optional) @IsOptional() @IsUUID() captureSetId?: string;
  @ApiProperty(optional) @IsOptional() @IsUUID() imageId?: string;
  @ApiProperty({ example: '2026-12-25T08:00:00Z' }) @IsISO8601() evaluatedAt!: string;
  /** Phiếu mới chỉ theo danh mục tiêu chí. Hai loại cũ còn trong bảng để đọc dữ liệu đã có. */
  @ApiProperty({ enum: ['criteria'] }) @IsIn(['criteria']) formKind!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) catalogVersion!: string;
}
class UpdateEvaluation extends EvaluationBody {
  @ApiProperty({ description: 'revision đọc được lúc mở phiếu' }) @IsInt() revision!: number;
}

export const EVALUATION_COLUMNS = `id, wound_id AS "woundId", visit_id AS "visitId", capture_set_id AS "captureSetId", image_id AS "imageId", doctor_id AS "doctorId",
  evaluated_at AS "evaluatedAt", form_kind AS "formKind", catalog_version AS "catalogVersion", content, area_cm2::float8 AS "areaCm2", trend, severity,
  to_char(next_review, 'YYYY-MM-DD') AS "nextReview", visible_to_patient AS "visibleToPatient", revision`;
// Bệnh nhân chỉ thấy phiếu đã công bố và các trường ứng dụng cho họ xem, không thấy toàn bộ nội dung phiếu.
const PATIENT_COLUMNS = `id, wound_id AS "woundId", evaluated_at AS "evaluatedAt", area_cm2::float8 AS "areaCm2", trend,
  to_char(next_review, 'YYYY-MM-DD') AS "nextReview", content->>'instructions' AS instructions`;

async function assertValid(tx: Queryable, input: Record<string, unknown>) {
  const { rows: [image] } = await tx.query(`SELECT capture->'framing'->>'whole' = 'false' AS partial FROM wound_image WHERE id = $1`, [input.imageId]);
  const problem = rules.evaluationProblem(input, { now: Date.now(), partial: !!image?.partial });
  if (problem) throw new BadRequestException(problem);
}

@ApiTags('Phiếu đánh giá')
@ApiBearerAuth()
@Controller()
export class EvaluationsController {
  constructor(private readonly db: Db, private readonly drafts: DraftsService) {}

  @Roles('doctor', 'patient') @Get('wounds/:woundId/evaluations')
  async list(@CurrentUser() user: User, @Param('woundId', ParseUUIDPipe) woundId: string) {
    const [wound] = await this.db.query('SELECT patient_id FROM wound WHERE id = $1', [woundId]);
    if (!wound) throw notFound();
    assertCanRead(user, wound.patient_id);
    const patient = user.role === 'patient';
    return this.db.query(
      `SELECT ${patient ? PATIENT_COLUMNS : EVALUATION_COLUMNS} FROM evaluation WHERE wound_id = $1 ${patient ? 'AND visible_to_patient' : ''} ORDER BY evaluated_at DESC, id DESC`,
      [woundId],
    );
  }

  @Roles('doctor') @Post('wounds/:woundId/evaluations')
  async create(@CurrentUser() user: User, @Param('woundId', ParseUUIDPipe) woundId: string, @Body() body: CreateEvaluation) {
    const saved = await this.db.transaction(async (tx) => {
      const wound = await woundOf(tx, woundId);
      const patient = await lockOwnedPatient(tx, user, wound.patient_id, { allowArchived: true });
      if (body.id) {
        const { rows: [existing] } = await tx.query(`SELECT ${EVALUATION_COLUMNS} FROM evaluation WHERE id = $1`, [body.id]);
        if (existing) {
          if (existing.woundId !== woundId) throw new ConflictException('Mã phiếu đã được dùng.');
          await closeDraft(tx, user, body.draft);
          return existing;
        }
      }
      assertNotArchived(patient);
      if (wound.status === 'closed') throw new ConflictException('Vết thương đã kết thúc theo dõi.');
      let { captureSetId, imageId } = body;
      let visitId: string | null = null;
      if (captureSetId) {
        const { rows: [set] } = await tx.query('SELECT representative_image_id, visit_id FROM capture_set WHERE id = $1 AND wound_id = $2', [captureSetId, woundId]);
        if (!set) throw notFound();
        imageId ??= set.representative_image_id;
        visitId = set.visit_id;
        const { rowCount } = await tx.query('SELECT 1 FROM evaluation WHERE capture_set_id = $1', [captureSetId]);
        if (rowCount) throw new ConflictException('Bộ ảnh đã có phiếu. Sửa phiếu đó.');
      }
      await assertValid(tx, { ...body, imageId, captureSetId });
      const { rows: [evaluation] } = await tx.query(
        `INSERT INTO evaluation (id, patient_id, wound_id, visit_id, capture_set_id, image_id, doctor_id, updated_by, evaluated_at, form_kind, catalog_version,
           content, area_cm2, trend, severity, next_review, visible_to_patient)
         VALUES (coalesce($1, uuidv7()), $2, $3, $4, $5, $6, $7, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) RETURNING ${EVALUATION_COLUMNS}`,
        [body.id, wound.patient_id, woundId, visitId, captureSetId, imageId, user.id, body.evaluatedAt, body.formKind, body.catalogVersion,
          JSON.stringify(body.content), body.areaCm2, body.trend ?? 'insufficient', body.severity, body.nextReview, body.visibleToPatient ?? false],
      );
      await audit(tx, { actorId: user.id, action: 'evaluation_create', patientId: wound.patient_id, targetType: 'evaluation', targetId: evaluation.id });
      await closeDraft(tx, user, body.draft);
      return evaluation;
    });
    if (body.draft) await this.drafts.purge();
    return saved;
  }

  /** Sửa phiếu: content gửi đủ, các trường khác không gửi thì giữ nguyên. Bản cũ được cơ sở dữ liệu giữ lại. */
  @Roles('doctor') @Patch('evaluations/:id')
  update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateEvaluation) {
    return this.db.transaction(async (tx) => {
      const { rows: [found] } = await tx.query('SELECT patient_id FROM evaluation WHERE id = $1', [id]);
      if (!found) throw notFound();
      await lockOwnedPatient(tx, user, found.patient_id);
      // Trường không gửi thì giữ giá trị đang có; gửi null mới xóa.
      const { rows: [old] } = await tx.query(`SELECT ${EVALUATION_COLUMNS} FROM evaluation WHERE id = $1`, [id]);
      const next = <T>(sent: T | undefined, current: T) => (sent === undefined ? current : sent);
      if (old.revision !== body.revision) throw stale();
      // Phiếu sửa bằng danh mục mới hơn thì cột phiên bản đổi theo nội dung.
      const catalogVersion = String((body.content as any).criteria?.catalogVersion ?? old.catalogVersion);
      const areaCm2 = next(body.areaCm2, old.areaCm2);
      const trend = next(body.trend, old.trend) ?? 'insufficient';
      if (old.formKind === 'criteria') await assertValid(tx, { ...old, evaluatedAt: null, content: body.content, catalogVersion, areaCm2, trend });
      const { rows: [evaluation] } = await tx.query(
        `UPDATE evaluation SET content = $3, area_cm2 = $4, trend = $5, severity = $6, next_review = $7, visible_to_patient = $8, updated_by = $9, catalog_version = $10
         WHERE id = $1 AND revision = $2 RETURNING ${EVALUATION_COLUMNS}`,
        [id, body.revision, JSON.stringify(body.content), areaCm2, trend,
          next(body.severity, old.severity), next(body.nextReview, old.nextReview), next(body.visibleToPatient, old.visibleToPatient) ?? false, user.id, catalogVersion],
      );
      if (!evaluation) throw stale();
      await audit(tx, { actorId: user.id, action: 'evaluation_update', patientId: found.patient_id, targetType: 'evaluation', targetId: id });
      await closeDraft(tx, user, body.draft);
      return evaluation;
    });
  }

  @Roles('doctor') @Get('evaluations/:id/revisions')
  async revisions(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    const [evaluation] = await this.db.query('SELECT patient_id FROM evaluation WHERE id = $1', [id]);
    if (evaluation) assertCanRead(user, evaluation.patient_id);
    return this.db.query('SELECT revision, superseded_at AS "supersededAt", superseded_by AS "supersededBy", data FROM evaluation_revision WHERE evaluation_id = $1 ORDER BY revision', [id]);
  }
}

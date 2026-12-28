/** Câu hỏi lâm sàng ngoài phiếu đánh giá. Bộ câu hỏi và cách kiểm lấy từ src/lib/assessment/clinicalQuestions.ts. */
import { BadRequestException, Body, ConflictException, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsObject, IsOptional, IsUUID } from 'class-validator';
import { assertCanRead, assertNotArchived, lockOwnedPatient, notFound, stale, today } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { assertAnswers } from '../care/service.js';
import { audit, Db } from '../db.js';
import { questions } from '../shared.js';

const optional = { required: false } as const;
const KINDS = ['patient', 'wound', 'session', 'outcome'];

class CreateClinicalForm {
  @ApiProperty(optional) @IsOptional() @IsUUID() id?: string;
  @ApiProperty({ enum: KINDS }) @IsIn(KINDS) kind!: string;
  @ApiProperty({ ...optional, description: 'Bắt buộc với wound và outcome. Với session, máy chủ lấy vết của phiên.' }) @IsOptional() @IsUUID() woundId?: string;
  @ApiProperty(optional) @IsOptional() @IsUUID() sessionId?: string;
  @ApiProperty({ description: 'Phiên bản bộ câu hỏi (QUESTION_VERSION)' }) @IsInt() version!: number;
  @ApiProperty({ description: 'Mã câu hỏi và mã lựa chọn' }) @IsObject() answers!: object;
  @ApiProperty({ ...optional, description: 'Bản đang có hiệu lực lúc mở màn nhập, bỏ trống khi chưa có bản nào' }) @IsOptional() @IsUUID() basedOn?: string;
}

export const CLINICAL_FORM = `p.id, p.patient_id AS "patientId", p.kind, p.wound_id AS "woundId", p.session_id AS "sessionId", p.answers,
  p.question_version AS version, p.recorded_at AS at, p.recorded_by AS by`;

@ApiTags('Câu hỏi lâm sàng')
@ApiBearerAuth()
@Controller('patients/:patientId/clinical-forms')
export class ClinicalController {
  constructor(private readonly db: Db) {}

  /** Mọi bản đã lưu, cũ trước. Bản cuối của mỗi loại, vết và phiên đang có hiệu lực. */
  @Roles('doctor') @Get()
  list(@CurrentUser() user: User, @Param('patientId', ParseUUIDPipe) patientId: string) {
    assertCanRead(user, patientId);
    return this.db.query(`SELECT ${CLINICAL_FORM} FROM clinical_form p WHERE p.patient_id = $1 ORDER BY p.seq`, [patientId]);
  }

  /** Mỗi lần lưu là một bản mới, gửi đủ câu trả lời. Gửi lại cùng id trả về bản đã lưu. */
  @Roles('doctor') @Post()
  create(@CurrentUser() user: User, @Param('patientId', ParseUUIDPipe) patientId: string, @Body() body: CreateClinicalForm) {
    return this.db.transaction(async (tx) => {
      const patient = await lockOwnedPatient(tx, user, patientId, { allowArchived: true });
      if (body.id) {
        const { rows: [existing] } = await tx.query(`SELECT ${CLINICAL_FORM} FROM clinical_form p WHERE p.id = $1`, [body.id]);
        if (existing) {
          if (existing.patientId !== patientId) throw new ConflictException('Mã bản ghi đã được dùng.');
          return existing;
        }
      }
      assertNotArchived(patient);
      if (body.version !== questions.QUESTION_VERSION) throw new BadRequestException('Bộ câu hỏi đã đổi phiên bản. Cập nhật ứng dụng rồi trả lời lại.');
      const { kind } = body;
      if ((kind === 'session') !== !!body.sessionId || (kind === 'patient' && body.woundId) || (['wound', 'outcome'].includes(kind) && !body.woundId)) {
        throw new BadRequestException('Vết thương hoặc phiên không khớp loại câu hỏi.');
      }

      let woundId = body.woundId ?? null;
      let session: { status: string } | undefined;
      let hasEarlier = false;
      if (body.sessionId) {
        const { rows: [found] } = await tx.query('SELECT status, wound_id, started_at FROM treatment_session WHERE id = $1 AND patient_id = $2', [body.sessionId, patientId]);
        if (!found) throw notFound();
        if (woundId && woundId !== found.wound_id) throw new BadRequestException('Phiên không thuộc vết thương này.');
        woundId = found.wound_id;
        session = found;
        const { rowCount } = await tx.query(
          'SELECT 1 FROM treatment_session WHERE patient_id = $1 AND wound_id IS NOT DISTINCT FROM $2 AND started_at < $3 LIMIT 1', [patientId, woundId, found.started_at]);
        hasEarlier = !!rowCount;
      }
      let cause: { group: string } | null = null;
      if (woundId) {
        const { rows: [wound] } = await tx.query(
          `SELECT (SELECT json_build_object('group', c.cause_group) FROM wound_cause c WHERE c.wound_id = w.id ORDER BY c.seq DESC LIMIT 1) AS cause FROM wound w WHERE w.id = $1 AND w.patient_id = $2`, [woundId, patientId]);
        if (!wound) throw notFound();
        cause = wound.cause;
      }
      const answers = assertAnswers(questions.questionsFor(kind, { cause, session, hasEarlier }), body.answers, today());

      const { rows: [latest] } = await tx.query(
        `SELECT id FROM clinical_form WHERE patient_id = $1 AND kind = $2 AND wound_id IS NOT DISTINCT FROM $3 AND session_id IS NOT DISTINCT FROM $4 ORDER BY seq DESC LIMIT 1`,
        [patientId, kind, woundId, body.sessionId ?? null]);
      if ((latest?.id ?? null) !== (body.basedOn ?? null)) throw stale();
      const { rows: [form] } = await tx.query(
        `INSERT INTO clinical_form AS p (id, patient_id, kind, wound_id, session_id, question_version, answers, recorded_by)
         VALUES (coalesce($1, uuidv7()), $2, $3, $4, $5, $6, $7, $8) RETURNING ${CLINICAL_FORM}`,
        [body.id, patientId, kind, woundId, body.sessionId, body.version, JSON.stringify(answers), user.id]);
      await audit(tx, { actorId: user.id, action: 'clinical_form_create', patientId, targetType: 'clinical_form', targetId: form.id, after: { kind } });
      return form;
    });
  }
}

import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { assertCanRead, notFound, outOfScope, today, woundOf } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import { logView } from '../views.js';
import type { User } from '../auth/user.js';
import { Db } from '../db.js';
import { AckPlan, CreateDeviceEvent, CreateLink, CreatePlan, CreateReport, CreateSession, HandleReport, PlanAction, SessionNote } from './dto.js';
import { isScheduled } from './schedule.js';
import { CareService, clockSkew, EVENT, NOTE, PLAN, REPORT, SESSION, settlePlans } from './service.js';

const day = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 10);

@ApiTags('Theo dõi điều trị')
@ApiBearerAuth()
@Controller()
export class CareController {
  constructor(private readonly db: Db, private readonly care: CareService) {}

  @Roles('doctor', 'patient') @Get('wounds/:woundId/plans')
  plans(@CurrentUser() user: User, @Param('woundId', ParseUUIDPipe) woundId: string) {
    return this.db.transaction(async (tx) => {
      const wound = await woundOf(tx, woundId);
      assertCanRead(user, wound.patient_id);
      await settlePlans(tx, wound.patient_id);
      // Bệnh nhân chỉ đọc bản đang áp dụng (kể cả đang tạm dừng).
      const only = user.role === 'patient' ? `AND p.status IN ('active', 'paused')` : `AND p.status <> 'deleted'`;
      return (await tx.query(`SELECT ${PLAN} FROM treatment_plan p WHERE p.wound_id = $1 ${only} ORDER BY p.created_at DESC, p.version DESC`, [woundId])).rows;
    });
  }

  @Roles('doctor') @Post('plans')
  createPlan(@CurrentUser() user: User, @Body() body: CreatePlan) {
    return this.db.transaction((tx) => this.care.createPlan(tx, user, body));
  }

  @Roles('doctor') @Patch('plans/:id')
  changePlan(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: PlanAction) {
    return this.db.transaction((tx) => this.care.changePlan(tx, user, id, body));
  }

  @Roles('patient') @Post('plans/ack') @HttpCode(200)
  ack(@CurrentUser() user: User, @Body() body: AckPlan) {
    return this.db.transaction((tx) => this.care.ackPlan(tx, user, body));
  }

  /** Lịch hôm nay. Chưa có bản ghi thì là "đến lịch"; chỉ có phiên thiếu trạng thái kết thúc thì "Chưa đủ dữ liệu". */
  @Roles('patient') @Get('me/today')
  today(@CurrentUser() user: User) {
    return this.db.transaction(async (tx) => {
      const date = today();
      await settlePlans(tx, user.patientId!);
      const { rows: [patient] } = await tx.query('SELECT archived_at FROM patient WHERE id = $1', [user.patientId]);
      // Hồ sơ lưu trữ: không còn phiên nào đến lịch.
      if (patient.archived_at) return { date, items: [] };
      const { rows: plans } = await tx.query(
        `SELECT ${PLAN} FROM treatment_plan p WHERE p.patient_id = $1 AND p.status IN ('active', 'paused') ORDER BY p.created_at`, [user.patientId]);
      const { rows: sessions } = await tx.query(
        `SELECT ${SESSION} FROM treatment_session p WHERE p.patient_id = $1 AND p.started_at >= $2::date - interval '1 day' ORDER BY p.started_at`, [user.patientId, date]);
      return {
        date,
        items: plans.map((plan) => {
          const mine = sessions.filter((s) => s.woundId === plan.woundId && s.status !== 'over_limit' && day(s.startedAt.toISOString()) === date);
          const status = mine.some((s) => s.status === 'completed') ? 'completed'
            : mine.some((s) => s.endState === 'error') ? 'failed'
            : mine.some((s) => s.status === 'interrupted') ? 'interrupted'
            : mine.length ? 'no_data'
            : plan.status === 'paused' ? 'paused'
            : plan.effectiveFrom <= date && isScheduled(plan, date) ? 'due_today' : 'rest';
          return { planId: plan.id, woundId: plan.woundId, status, label: status === 'no_data' ? 'Chưa đủ dữ liệu' : undefined,
            needsAck: !plan.patientAckAt, sessionsPerDay: plan.sessionsPerDay, completed: mine.filter((s) => s.status === 'completed').length };
        }),
      };
    });
  }

  @Roles('patient') @Post('sessions')
  createSession(@CurrentUser() user: User, @Body() body: CreateSession) {
    return this.db.transaction((tx) => this.care.createSession(tx, user, body));
  }

  @Roles('doctor', 'patient') @Get('patients/:patientId/sessions')
  async sessions(@CurrentUser() user: User, @Param('patientId', ParseUUIDPipe) patientId: string) {
    assertCanRead(user, patientId);
    const [patient] = await this.db.query('SELECT 1 FROM patient WHERE id = $1', [patientId]);
    if (!patient) throw notFound();
    const sessions = await this.db.query(`SELECT ${SESSION} FROM treatment_session p WHERE p.patient_id = $1 ORDER BY p.started_at DESC`, [patientId]);
    const notes = await this.db.query(`SELECT ${NOTE} FROM session_note p WHERE p.patient_id = $1`, [patientId]);
    return sessions.map((s) => ({ ...s, note: notes.find((n) => n.sessionId === s.id) ?? null }));
  }

  @Roles('patient') @Put('sessions/:id/note')
  note(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: SessionNote) {
    return this.db.transaction((tx) => this.care.putNote(tx, user, { ...body, sessionId: id }));
  }

  @Roles('patient') @Post('reports')
  createReport(@CurrentUser() user: User, @Body() body: CreateReport, @Headers('x-client-time') clock?: string) {
    return this.db.transaction((tx) => this.care.createReport(tx, user, body, { skewSec: clockSkew(clock) }));
  }

  /** Bác sĩ nhận báo cáo của bệnh nhân mình phụ trách; quản trị chỉ nhận báo cáo thiết bị, kèm mã hồ sơ, không kèm dữ liệu lâm sàng. */
  @Get('reports')
  async reports(@CurrentUser() user: User) {
    if (user.role === 'admin') {
      return this.db.query(
        `SELECT p.id, p.kind, p.content, p.device_id AS "deviceId", pt.code AS "patientCode", p.occurred_at AS "occurredAt", p.created_at AS "createdAt", p.handled_at AS "handledAt"
         FROM symptom_report p JOIN patient pt ON pt.id = p.patient_id WHERE p.kind = 'device' ORDER BY p.created_at DESC`);
    }
    const where = user.role === 'patient' ? 'pt.id = $1' : 'pt.doctor_id = $1';
    await logView(this.db, user, 'record_list');
    return this.db.query(`SELECT ${REPORT} FROM symptom_report p JOIN patient pt ON pt.id = p.patient_id WHERE ${where} ORDER BY p.created_at DESC`,
      [user.role === 'patient' ? user.patientId : user.id]);
  }

  @Roles('doctor') @Patch('reports/:id')
  handle(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: HandleReport) {
    return this.db.transaction((tx) => this.care.handleReport(tx, user, id, body));
  }

  @Roles('patient') @Post('device-events')
  createEvent(@CurrentUser() user: User, @Body() body: CreateDeviceEvent) {
    return this.db.transaction((tx) => this.care.createEvent(tx, user, body));
  }

  /** 500 sự kiện máy gần nhất của một hồ sơ, mới trước. */
  @Roles('doctor', 'patient') @Get('patients/:patientId/device-events')
  async events(@CurrentUser() user: User, @Param('patientId', ParseUUIDPipe) patientId: string) {
    assertCanRead(user, patientId);
    const [patient] = await this.db.query('SELECT 1 FROM patient WHERE id = $1', [patientId]);
    if (!patient) throw notFound();
    return this.db.query(`SELECT ${EVENT} FROM device_event p WHERE p.patient_id = $1 ORDER BY p.at DESC, p.id LIMIT 500`, [patientId]);
  }

  @Roles('doctor', 'patient') @Post('device-links')
  link(@CurrentUser() user: User, @Body() body: CreateLink) {
    return this.db.transaction((tx) => this.care.createLink(tx, user, body));
  }
}

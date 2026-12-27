import { Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { lockOwnedPatient, notFound } from '../access.js';
import { CurrentUser, Roles } from '../auth/guard.js';
import type { User } from '../auth/user.js';
import { audit, Db, type Queryable } from '../db.js';
import { AssignDevice, CreateDevice, DeviceLifecycle } from './dto.js';

// Người xem chỉ thấy mã hồ sơ đang giữ máy, không thấy tên.
const DEVICE = `SELECT d.id, d.code, d.serial, d.model, d.lifecycle, a.patient_id AS "patientId", pt.code AS "patientCode", a.assigned_at AS "assignedAt"
  FROM device d LEFT JOIN device_assignment a ON a.device_id = d.id AND a.returned_at IS NULL LEFT JOIN patient pt ON pt.id = a.patient_id`;

@ApiTags('Thiết bị')
@ApiBearerAuth()
@Controller('devices')
export class DevicesController {
  constructor(private readonly db: Db) {}

  private async read(tx: Queryable, id: string) {
    return (await tx.query(`${DEVICE} WHERE d.id = $1`, [id])).rows[0];
  }

  private async lock(tx: Queryable, id: string) {
    const { rows: [device] } = await tx.query('SELECT * FROM device WHERE id = $1 FOR UPDATE', [id]);
    if (!device) throw notFound();
    return device;
  }

  /** Bệnh nhân chỉ thấy máy đang giữ. */
  @Get()
  list(@CurrentUser() user: User) {
    return user.role === 'patient'
      ? this.db.query(`${DEVICE} WHERE a.patient_id = $1`, [user.patientId])
      : this.db.query(`${DEVICE} ORDER BY d.code`);
  }

  /** Quản trị theo dõi sự cố của máy: 500 sự kiện gần nhất, chỉ có mã hồ sơ, không có mã phiên. */
  @Roles('admin') @Get(':id/events')
  async events(@Param('id', ParseUUIDPipe) id: string) {
    if (!(await this.read(this.db.pool, id))) throw notFound();
    return this.db.query(
      `SELECT e.id, e.kind, e.code, e.data, e.source, e.at, e.received_at AS "receivedAt", pt.code AS "patientCode"
       FROM device_event e JOIN patient pt ON pt.id = e.patient_id WHERE e.device_id = $1 ORDER BY e.at DESC, e.id LIMIT 500`, [id]);
  }

  @Roles('admin') @Post()
  create(@CurrentUser() user: User, @Body() body: CreateDevice) {
    return this.db.transaction(async (tx) => {
      const { rows: [{ id }] } = await tx.query('INSERT INTO device (code, serial, model) VALUES (upper(btrim($1)), btrim($2), $3) RETURNING id', [body.code, body.serial, body.model]);
      await audit(tx, { actorId: user.id, action: 'device_register', targetType: 'device', targetId: id });
      return this.read(tx, id);
    });
  }

  // Ứng dụng: bác sĩ đánh dấu đã khử khuẩn (maintenance.ts, LIFECYCLE).
  @Roles('admin', 'doctor') @Patch(':id/lifecycle')
  lifecycle(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: DeviceLifecycle) {
    return this.db.transaction(async (tx) => {
      const device = await this.lock(tx, id);
      const from = body.lifecycle === 'disinfected' ? 'returned' : 'disinfected';
      if (device.lifecycle !== from) throw new ConflictException('Thứ tự vòng đời: thu hồi, khử khuẩn, sẵn sàng.');
      await tx.query('UPDATE device SET lifecycle = $2 WHERE id = $1', [id, body.lifecycle]);
      await audit(tx, { actorId: user.id, action: `device_${body.lifecycle}`, targetType: 'device', targetId: id });
      return this.read(tx, id);
    });
  }

  @Roles('doctor') @Post(':id/assign') @HttpCode(200)
  assign(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: AssignDevice) {
    return this.db.transaction(async (tx) => {
      await lockOwnedPatient(tx, user, body.patientId);
      const device = await this.lock(tx, id);
      const current = await this.read(tx, id);
      if (current.patientId === body.patientId) return current;
      if (device.lifecycle !== 'ready') throw new ConflictException('Máy chưa sẵn sàng cấp.');
      const { rowCount } = await tx.query(`SELECT 1 FROM treatment_plan WHERE patient_id = $1 AND status = 'active'`, [body.patientId]);
      if (!rowCount) throw new ConflictException('Bệnh nhân chưa có phác đồ đang áp dụng.');
      const held = await tx.query('SELECT 1 FROM device_assignment WHERE patient_id = $1 AND returned_at IS NULL', [body.patientId]);
      if (held.rowCount) throw new ConflictException('Bệnh nhân đang giữ máy khác. Thu hồi máy đó trước.');
      await tx.query('INSERT INTO device_assignment (device_id, patient_id, assigned_by) VALUES ($1, $2, $3)', [id, body.patientId, user.id]);
      await tx.query(`UPDATE device SET lifecycle = 'in_use' WHERE id = $1`, [id]);
      await audit(tx, { actorId: user.id, action: 'device_assign', patientId: body.patientId, targetType: 'device', targetId: id });
      return this.read(tx, id);
    });
  }

  @Roles('doctor') @Post(':id/return') @HttpCode(200)
  giveBack(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.db.transaction(async (tx) => {
      const before = await this.read(tx, id);
      if (!before) throw notFound();
      if (!before.patientId) throw new ConflictException('Máy không đang được giao.');
      await lockOwnedPatient(tx, user, before.patientId, { allowArchived: true });
      await this.lock(tx, id);
      const { rowCount } = await tx.query('UPDATE device_assignment SET returned_at = now(), returned_by = $3 WHERE device_id = $1 AND patient_id = $2 AND returned_at IS NULL', [id, before.patientId, user.id]);
      if (!rowCount) throw new ForbiddenException('Máy đã đổi người giữ. Tải lại.');
      await tx.query(`UPDATE device SET lifecycle = 'returned' WHERE id = $1`, [id]);
      await audit(tx, { actorId: user.id, action: 'device_return', patientId: before.patientId, targetType: 'device', targetId: id });
      return this.read(tx, id);
    });
  }
}

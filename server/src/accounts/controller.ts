import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { CurrentUser, Roles } from '../auth/guard.js';
import { AuthService, clearAttempts, revokeSessions } from '../auth/service.js';
import type { User } from '../auth/user.js';
import { audit, Db } from '../db.js';

const trimmed = (lower = false) => Transform(({ value }) => (typeof value !== 'string' ? value : lower ? value.trim().toLowerCase() : value.trim()));

class NewDoctor {
  @ApiProperty({ example: 'BS. Nguyễn Văn A' }) @trimmed() @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @ApiProperty({ example: 'bs.a' }) @trimmed(true) @Matches(/^[a-z0-9._-]{3,50}$/) username!: string;
}
class AccountPatch {
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() locked?: boolean;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() pendingApproval?: boolean;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() researchAccess?: boolean;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() templateEditor?: boolean;
}
class DoctorChange {
  @ApiProperty() @IsUUID() doctorId!: string;
}

const COLUMNS = {
  locked: 'locked', pendingApproval: 'pending_approval', researchAccess: 'research_access', templateEditor: 'template_editor',
} as const;
// Bệnh nhân hiện mã hồ sơ, không hiện họ tên (accountDisplayName trong src/lib/roles/adminView.ts).
const SELECT = `SELECT a.id, a.role, coalesce(p.code, a.name) AS name, a.username, a.locked, a.pending_approval AS "pendingApproval",
  a.research_access AS "researchAccess", a.template_editor AS "templateEditor", a.password_hash IS NOT NULL AS activated,
  CASE WHEN g.locked_until > now() THEN g.locked_until END AS "lockedUntil"
  FROM account a LEFT JOIN login_guard g ON g.username_hash = sha256(convert_to(a.username, 'UTF8')) LEFT JOIN patient p ON p.id = a.patient_id`;

@ApiTags('Quản trị')
@ApiBearerAuth()
@Roles('admin')
@Controller()
export class AccountsController {
  constructor(private readonly db: Db, private readonly auth: AuthService) {}

  @Get('accounts')
  list() {
    return this.db.query(`${SELECT} ORDER BY a.role, a.username`);
  }

  /** Chỉ tạo tài khoản bác sĩ. Tài khoản quản trị tạo bằng db/create-account.mjs trên máy chủ. */
  @Post('accounts')
  create(@CurrentUser() user: User, @Body() body: NewDoctor) {
    return this.auth.createDoctor(user, body.name, body.username);
  }

  @Post('accounts/:id/activation')
  activation(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.auth.issueDoctorCode(user, id);
  }

  @Patch('accounts/:id')
  async update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: AccountPatch) {
    const changes = (Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]).filter((k) => typeof body[k] === 'boolean');
    if (!changes.length) throw new BadRequestException('Không có gì để sửa.');
    if (id === user.id && (body.locked || body.pendingApproval)) throw new BadRequestException('Không thể tự khóa tài khoản đang dùng.');
    return this.db.transaction(async (tx) => {
      const { rows: [before] } = await tx.query(`${SELECT} WHERE a.id = $1 FOR UPDATE OF a`, [id]);
      if (!before) throw new NotFoundException('Không tìm thấy tài khoản.');
      const blocked = !!(body.locked || body.pendingApproval);
      await tx.query(
        `UPDATE account SET ${changes.map((k, i) => `${COLUMNS[k]} = $${i + 2}`).join(', ')}${blocked ? ', token_version = token_version + 1' : ''} WHERE id = $1`,
        [id, ...changes.map((k) => body[k])],
      );
      if (blocked) await revokeSessions(tx, id, 'locked');
      // Mở khóa cũng bỏ khóa tạm do nhập sai mật khẩu.
      if (body.locked === false) await clearAttempts(tx, before.username);
      const { rows: [after] } = await tx.query(`${SELECT} WHERE a.id = $1`, [id]);
      await audit(tx, { actorId: user.id, action: 'account_update', targetType: 'account', targetId: id, before, after });
      return after;
    });
  }

  @Patch('patients/:id/doctor')
  async changeDoctor(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: DoctorChange) {
    return this.db.transaction(async (tx) => {
      const { rows: [patient] } = await tx.query('SELECT doctor_id FROM patient WHERE id = $1 FOR UPDATE', [id]);
      if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ.');
      const doctor = await tx.query("SELECT 1 FROM account WHERE id = $1 AND role = 'doctor' AND NOT locked AND NOT pending_approval", [body.doctorId]);
      if (!doctor.rowCount) throw new BadRequestException('Tài khoản được chọn không phải bác sĩ đang hoạt động.');
      await tx.query('UPDATE patient SET doctor_id = $2 WHERE id = $1', [id, body.doctorId]);
      await audit(tx, { actorId: user.id, action: 'patient_doctor_change', patientId: id, before: { doctorId: patient.doctor_id }, after: { doctorId: body.doctorId } });
      return { id, doctorId: body.doctorId };
    });
  }
}

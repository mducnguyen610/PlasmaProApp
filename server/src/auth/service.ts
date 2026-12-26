import { createHash, randomBytes, randomInt } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { config } from '../config.js';
import { audit, Db, type Queryable } from '../db.js';
import { checkPassword, hashPassword } from './password.js';
import type { User } from './user.js';

const sha256 = (value: string) => createHash('sha256').update(value).digest();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const BAD_ACTIVATION = 'Mã kích hoạt không đúng hoặc đã hết hạn.';

interface AccountRow { id: string; role: string; token_version: number; password_hash: string | null; locked: boolean; pending_approval: boolean }

@Injectable()
export class AuthService {
  constructor(private readonly db: Db, private readonly jwt: JwtService) {}

  async login(username: string, password: string, deviceName?: string, address?: string) {
    const guard = await this.countAttempt(username);
    const [account] = await this.db.query<AccountRow>('SELECT * FROM account WHERE username = $1', [username.trim().toLowerCase()]);
    // Tên không có thật thì không ghi chữ đã gõ: có thể là mật khẩu gõ nhầm ô.
    const log = (action: string, actorId?: string) => audit(this.db.pool, { actorId, action, targetType: 'account', targetId: account?.id, detail: address });
    if (guard.locked) {
      await log('login_blocked');
      throw new HttpException({ statusCode: 429, code: 'login_locked', message: `Đăng nhập sai nhiều lần nên tạm khóa. Thử lại sau ${guard.minutes} phút.` }, 429);
    }
    if (!(await checkPassword(account?.password_hash, password))) {
      await log('login_failed');
      throw new UnauthorizedException('Sai tên đăng nhập hoặc mật khẩu.');
    }
    // Chỉ người biết đúng mật khẩu mới được biết tài khoản đang khóa hay chờ duyệt.
    if (account.locked) throw new ForbiddenException('Tài khoản đã bị khóa.');
    if (account.pending_approval) throw new ForbiddenException('Tài khoản đang chờ duyệt.');
    return this.db.transaction(async (tx) => {
      await clearAttempts(tx, username);
      await audit(tx, { actorId: account.id, action: 'login', targetType: 'account', targetId: account.id, detail: address });
      return this.openSession(tx, account, deviceName);
    });
  }

  /**
   * Refresh token có dạng "mã phiên.chuỗi bí mật" và đổi sau mỗi lần dùng.
   * Đúng mã phiên nhưng sai chuỗi nghĩa là token cũ bị dùng lại, có thể đã bị sao chép: thu hồi cả phiên.
   */
  async refresh(refreshToken: string) {
    const invalid = new UnauthorizedException('Phiên đăng nhập đã hết hạn.');
    const [sessionId, secret] = refreshToken.split('.');
    if (!UUID.test(sessionId) || !secret) throw invalid;
    const next = randomBytes(32).toString('base64url');
    const [account] = await this.db.query<AccountRow & { sid: string }>(
      `UPDATE auth_session s SET refresh_hash = $3, last_used_at = now()
       FROM account a
       WHERE s.id = $1 AND s.refresh_hash = $2 AND s.revoked_at IS NULL AND s.expires_at > now()
         AND a.id = s.account_id AND NOT a.locked AND NOT a.pending_approval
       RETURNING a.id, a.role, a.token_version, s.id AS sid`,
      [sessionId, sha256(secret), sha256(next)],
    );
    if (account) return this.tokens(account, account.sid, next);
    await this.db.query(
      "UPDATE auth_session SET revoked_at = now(), revoke_reason = 'reuse_detected' WHERE id = $1 AND refresh_hash <> $2 AND revoked_at IS NULL",
      [sessionId, sha256(secret)],
    );
    throw invalid;
  }

  async logout(user: User) {
    await this.db.query("UPDATE auth_session SET revoked_at = now(), revoke_reason = 'logout' WHERE id = $1 AND revoked_at IS NULL", [user.sessionId]);
  }

  /** Đổi mật khẩu đăng xuất mọi thiết bị khác và cấp phiên mới cho thiết bị đang dùng. */
  async changePassword(user: User, current: string, next: string) {
    const [account] = await this.db.query<AccountRow>('SELECT * FROM account WHERE id = $1', [user.id]);
    if (!(await checkPassword(account.password_hash, current))) throw new BadRequestException('Mật khẩu hiện tại không đúng.');
    const hashed = await hashPassword(next);
    return this.db.transaction(async (tx) => {
      const { rows: [updated] } = await tx.query('UPDATE account SET password_hash = $2, token_version = token_version + 1 WHERE id = $1 RETURNING id, role, token_version', [user.id, hashed]);
      await revokeSessions(tx, user.id, 'password_changed');
      await audit(tx, { actorId: user.id, action: 'password_change', targetType: 'account', targetId: user.id });
      return this.openSession(tx, updated);
    });
  }

  /** Bệnh nhân dùng mã 6 chữ số bác sĩ cấp để tự đặt mật khẩu. Mỗi mã thử tối đa 5 lần. */
  async activate(username: string, code: string, password: string) {
    // Trừ lượt thử trước khi so mã, để nhiều yêu cầu song song không vượt quá 5 lần.
    const [activation] = await this.db.query<{ id: string; code_hash: string; account_id: string }>(
      `UPDATE account_activation v SET attempts = v.attempts + 1
       FROM account a
       WHERE v.account_id = a.id AND a.username = $1 AND NOT a.locked
         AND v.used_at IS NULL AND v.expires_at > now() AND v.attempts < 5
       RETURNING v.id, v.code_hash, v.account_id`,
      [username.trim().toLowerCase()],
    );
    if (!(await checkPassword(activation?.code_hash, code))) throw new BadRequestException(BAD_ACTIVATION);
    const hashed = await hashPassword(password);
    await this.db.transaction(async (tx) => {
      const used = await tx.query('UPDATE account_activation SET used_at = now() WHERE id = $1 AND used_at IS NULL', [activation.id]);
      if (!used.rowCount) throw new BadRequestException(BAD_ACTIVATION);
      await tx.query('UPDATE account SET password_hash = $2, token_version = token_version + 1 WHERE id = $1', [activation.account_id, hashed]);
      await revokeSessions(tx, activation.account_id, 'activation');
      await clearAttempts(tx, username);
      await audit(tx, { actorId: activation.account_id, action: 'account_activate', targetType: 'account', targetId: activation.account_id });
    });
  }

  /** Tạo mã mới cho tài khoản bệnh nhân của hồ sơ; tạo tài khoản nếu chưa có. Mã cũ hết hiệu lực. */
  async issueActivation(doctor: User, patientId: string) {
    const { code, codeHash } = await newCode();
    return this.db.transaction(async (tx) => {
      // Khóa hồ sơ để hai lần cấp mã đồng thời không tạo hai tài khoản.
      const { rows: [patient] } = await tx.query('SELECT code, name FROM patient WHERE id = $1 FOR UPDATE', [patientId]);
      let { rows: [account] } = await tx.query('SELECT id, username FROM account WHERE patient_id = $1', [patientId]);
      if (!account) {
        const base = patient.code.toLowerCase();
        const taken = await tx.query('SELECT 1 FROM account WHERE username = $1', [base]);
        const username = taken.rowCount ? `${base}.${randomBytes(2).toString('hex')}` : base;
        ({ rows: [account] } = await tx.query(
          "INSERT INTO account (role, name, username, patient_id) VALUES ('patient', $1, $2, $3) RETURNING id, username",
          [patient.name ?? patient.code, username, patientId],
        ));
      }
      const expiresAt = await saveCode(tx, account.id, doctor.id, codeHash);
      await audit(tx, { actorId: doctor.id, action: 'activation_issue', patientId, targetType: 'account', targetId: account.id });
      return { username: account.username as string, code, expiresAt };
    });
  }

  /** Quản trị tạo tài khoản bác sĩ chưa có mật khẩu; bác sĩ tự đặt bằng mã, quản trị không biết mật khẩu. */
  async createDoctor(admin: User, name: string, username: string) {
    const { code, codeHash } = await newCode();
    return this.db.transaction(async (tx) => {
      const { rows: [account] } = await tx.query(
        "INSERT INTO account (role, name, username) VALUES ('doctor', $1, $2) ON CONFLICT (username) DO NOTHING RETURNING id, username",
        [name, username],
      );
      if (!account) throw new ConflictException('Tên đăng nhập đã có.');
      const expiresAt = await saveCode(tx, account.id, admin.id, codeHash);
      await audit(tx, { actorId: admin.id, action: 'account_create', targetType: 'account', targetId: account.id, after: { role: 'doctor', username } });
      return { id: account.id as string, username: account.username as string, code, expiresAt };
    });
  }

  /**
   * Quản trị cấp mã cho bác sĩ: chưa kích hoạt thì để đặt mật khẩu lần đầu, đã kích hoạt thì để đặt lại khi quên (hạn ngắn hơn).
   * Mật khẩu cũ vẫn dùng được tới khi mã được dùng. Lúc đó mọi phiên cũ bị đăng xuất, nên chủ tài khoản biết nếu người khác dùng mã.
   */
  async issueDoctorCode(admin: User, accountId: string) {
    const { code, codeHash } = await newCode();
    return this.db.transaction(async (tx) => {
      const { rows: [account] } = await tx.query('SELECT id, username, role, locked, password_hash FROM account WHERE id = $1 FOR UPDATE', [accountId]);
      if (!account) throw new NotFoundException('Không tìm thấy tài khoản.');
      if (account.role !== 'doctor') throw new BadRequestException('Chỉ cấp mã cho tài khoản bác sĩ. Mã của bệnh nhân do bác sĩ phụ trách cấp.');
      if (account.locked) throw new ConflictException('Tài khoản đang bị khóa. Mở khóa trước khi cấp mã.');
      const reset = !!account.password_hash;
      const expiresAt = await saveCode(tx, account.id, admin.id, codeHash, reset ? config.resetDays : config.activationDays);
      await audit(tx, { actorId: admin.id, action: reset ? 'password_reset_issue' : 'activation_issue', targetType: 'account', targetId: account.id });
      return { username: account.username as string, code, expiresAt };
    });
  }

  /**
   * Trừ lượt trước khi so mật khẩu, để nhiều yêu cầu song song không vượt giới hạn. Đang khóa thì không so mật khẩu và không đếm thêm.
   * Hết khóa vẫn giữ số lần sai: sai tiếp thì khóa lâu hơn. Đăng nhập đúng hoặc đặt lại mật khẩu thì về 0.
   */
  private async countAttempt(username: string): Promise<{ locked: boolean; minutes?: number }> {
    const key = guardKey(username);
    const [counted] = await this.db.query(
      `INSERT INTO login_guard AS g (username_hash, failures) VALUES ($1, 1)
       ON CONFLICT (username_hash) DO UPDATE SET failures = g.failures + 1,
         locked_until = CASE WHEN (g.failures + 1) % $2 = 0 THEN now() + least($3 * power(2, least((g.failures + 1) / $2 - 1, 10)), 1440) * interval '1 minute' END
       WHERE g.locked_until IS NULL OR g.locked_until <= now()
       RETURNING failures`,
      [key, config.loginAttempts, config.loginLockMinutes],
    );
    if (counted) return { locked: false };
    const [guard] = await this.db.query('SELECT ceil(extract(epoch FROM locked_until - now()) / 60)::int AS minutes FROM login_guard WHERE username_hash = $1', [key]);
    return { locked: true, minutes: Math.max(1, guard?.minutes ?? 1) };
  }

  private async openSession(db: Queryable, account: { id: string; role: string; token_version: number }, deviceName?: string) {
    const secret = randomBytes(32).toString('base64url');
    const { rows: [session] } = await db.query(
      'INSERT INTO auth_session (account_id, refresh_hash, device_name, expires_at) VALUES ($1, $2, $3, now() + make_interval(days => $4)) RETURNING id',
      [account.id, sha256(secret), deviceName, config.refreshTokenDays],
    );
    return this.tokens(account, session.id, secret);
  }

  private async tokens(account: { id: string; role: string; token_version: number }, sessionId: string, secret: string) {
    return {
      accessToken: await this.jwt.signAsync({ sub: account.id, sid: sessionId, ver: account.token_version }),
      expiresIn: config.accessTokenSeconds,
      refreshToken: `${sessionId}.${secret}`,
      role: account.role,
    };
  }
}

const guardKey = (username: string) => sha256(username.trim().toLowerCase());

/** Bỏ khóa tạm và đếm lại từ đầu. */
export async function clearAttempts(db: Queryable, username: string) {
  await db.query('UPDATE login_guard SET failures = 0, locked_until = NULL WHERE username_hash = $1 AND (failures > 0 OR locked_until IS NOT NULL)', [guardKey(username)]);
}

/** Mã 6 chữ số. Băm trước giao dịch để không giữ khóa trong lúc băm. */
async function newCode() {
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  return { code, codeHash: await hashPassword(code) };
}

/** Lưu mã mới, mã cũ chưa dùng hết hiệu lực. Trả hạn dùng. */
async function saveCode(tx: Queryable, accountId: string, issuerId: string, codeHash: string, days = config.activationDays): Promise<Date> {
  await tx.query('UPDATE account_activation SET expires_at = now() WHERE account_id = $1 AND used_at IS NULL AND expires_at > now()', [accountId]);
  const { rows: [row] } = await tx.query(
    `INSERT INTO account_activation (account_id, code_hash, issued_by, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(days => $4)) RETURNING expires_at`,
    [accountId, codeHash, issuerId, days],
  );
  return row.expires_at;
}

export async function revokeSessions(db: Queryable, accountId: string, reason: string) {
  await db.query('UPDATE auth_session SET revoked_at = now(), revoke_reason = $2 WHERE account_id = $1 AND revoked_at IS NULL', [accountId, reason]);
}

import { type CanActivate, createParamDecorator, type ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Db } from '../db.js';
import type { Role, User } from './user.js';

/** Mọi API đều cần đăng nhập, trừ chỗ gắn @Public(). */
export const Public = () => SetMetadata('public', true);
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): User => ctx.switchToHttp().getRequest().user);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly jwt: JwtService, private readonly db: Db) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>('public', targets)) return true;

    const request = ctx.switchToHttp().getRequest();
    const user = await this.authenticate(request.headers.authorization);
    request.user = user;

    const roles = this.reflector.getAllAndOverride<Role[]>('roles', targets);
    if (roles && !roles.includes(user.role)) throw new ForbiddenException('Vai trò của bạn không được dùng chức năng này.');
    return true;
  }

  private async authenticate(header: string | undefined): Promise<User> {
    const expired = new UnauthorizedException('Cần đăng nhập.');
    const token = header?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) throw expired;
    let claims: { sub: string; sid: string; ver: number };
    try {
      claims = await this.jwt.verifyAsync(token, { algorithms: ['HS256'] });
    } catch {
      throw expired;
    }
    // Khóa tài khoản, đổi mật khẩu, đăng xuất có hiệu lực ngay, không chờ token hết hạn.
    const [user] = await this.db.query<User>(
      `SELECT a.id, a.role, a.name, a.username, a.patient_id AS "patientId", s.id AS "sessionId"
       FROM account a JOIN auth_session s ON s.account_id = a.id
       WHERE a.id = $1 AND s.id = $2 AND a.token_version = $3 AND NOT a.locked AND NOT a.pending_approval
         AND s.revoked_at IS NULL AND s.expires_at > now()`,
      [claims.sub, claims.sid, claims.ver],
    );
    if (!user) throw expired;
    return user;
  }
}

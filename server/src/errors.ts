import { type ArgumentsHost, Catch, ForbiddenException, HttpException } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core';
import { OutOfScope } from './access.js';
import type { User } from './auth/user.js';
import { Db } from './db.js';

export const isDenied = (error: unknown) => error instanceof ForbiddenException || error instanceof OutOfScope;

/** Ghi lần truy cập bị từ chối. Ghi lỗi thì vẫn trả lời người gọi. */
export async function logDenied(db: Db, user: User, what: string) {
  await db.query(`INSERT INTO audit_log (actor_id, action, detail) VALUES ($1, 'access_denied', $2)`, [user.id, what])
    .catch((e) => console.error('Không ghi được nhật ký:', e.message));
}

/** Đổi lỗi ràng buộc của PostgreSQL thành mã HTTP, không trả chi tiết bảng cho người gọi. */
@Catch()
export class DatabaseErrorFilter extends BaseExceptionFilter {
  constructor(private readonly db: Db, adapter: HttpAdapterHost) {
    super(adapter.httpAdapter);
  }

  async catch(error: any, host: ArgumentsHost) {
    const request = host.switchToHttp().getRequest();
    if (isDenied(error) && request.user) await logDenied(this.db, request.user, `${request.method} ${request.path}`);
    const code: string = typeof error?.code === 'string' ? error.code : '';
    if (code === '23505') return super.catch(new HttpException('Bản ghi đã tồn tại.', 409), host);
    // Thông báo của trigger (không có tên ràng buộc) viết cho người dùng.
    if (code === '23514' && !error.constraint) return super.catch(new HttpException(error.message, 400), host);
    if (/^(22|23)/.test(code)) return super.catch(new HttpException('Dữ liệu không hợp lệ hoặc không khớp nhau.', 400), host);
    return super.catch(error, host);
  }
}

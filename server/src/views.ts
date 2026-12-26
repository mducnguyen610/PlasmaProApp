/** Nhật ký xem: ai mở danh sách, hồ sơ, ảnh nào. Chỉ ghi bác sĩ; bệnh nhân chỉ đọc được hồ sơ của chính mình. */
import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import { mergeMap } from 'rxjs';
import type { User } from './auth/user.js';
import { Db } from './db.js';

type View = 'record_list' | 'record_view' | 'image_view' | 'thumbnail_view';

/**
 * Cùng người xem lại cùng thứ trong 10 phút thì không thêm dòng: ứng dụng tải lại hồ sơ sau mỗi lần lưu.
 * Không ghi được thì yêu cầu lỗi, không trả dữ liệu mà không để lại dấu vết.
 */
export async function logView(db: Db, user: User, action: View, patientId?: string, imageId?: string) {
  if (user.role !== 'doctor') return;
  await db.query(
    `INSERT INTO audit_log (actor_id, action, patient_id, target_type, target_id)
     SELECT $1::uuid, $2::text, $3::uuid, CASE WHEN $4::uuid IS NOT NULL THEN 'wound_image' END, $4::uuid
     WHERE NOT EXISTS (SELECT 1 FROM audit_log WHERE actor_id = $1 AND at > now() - interval '10 minutes' AND action = $2
       AND patient_id IS NOT DISTINCT FROM $3 AND target_id IS NOT DISTINCT FROM $4)`,
    [user.id, action, patientId ?? null, imageId ?? null],
  );
}

/** Mọi đường đọc hồ sơ đều qua assertCanRead, nơi ghi lại hồ sơ được đọc vào user.viewed. */
@Injectable()
export class ViewLogger implements NestInterceptor {
  constructor(private readonly db: Db) {}

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const request = ctx.switchToHttp().getRequest();
    return next.handle().pipe(mergeMap(async (body) => {
      const user: User | undefined = request.user;
      if (request.method === 'GET' && user?.viewed) await logView(this.db, user, 'record_view', user.viewed);
      return body;
    }));
  }
}

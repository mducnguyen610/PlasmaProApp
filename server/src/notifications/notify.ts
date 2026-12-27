/** Ghi thông báo vào hàng đợi. Gọi trong giao dịch của việc gây ra thông báo: việc đó hủy thì thông báo cũng không còn. */
import { config } from '../config.js';
import type { Queryable } from '../db.js';

/** Hiện được trên màn hình khóa nên không nêu tên, mã hồ sơ hay nội dung lâm sàng. */
export const NOTICES = {
  plan_new: { to: 'patient', title: 'Có phác đồ mới', body: 'Mở ứng dụng để xem và xác nhận đã đọc.' },
  plan_changed: { to: 'patient', title: 'Phác đồ có thay đổi', body: 'Mở ứng dụng để xem trước lần điều trị tiếp theo.' },
  report_new: { to: 'doctor', title: 'Có báo cáo mới từ bệnh nhân', body: 'Mở ứng dụng để xem báo cáo.' },
  report_answered: { to: 'patient', title: 'Bác sĩ đã trả lời báo cáo', body: 'Mở ứng dụng để xem trước lần điều trị tiếp theo.' },
  device_error: { to: 'doctor', title: 'Máy của bệnh nhân báo lỗi', body: 'Mở ứng dụng để xem chi tiết.' },
  change_held: { to: 'doctor', title: 'Có bản ghi chờ xem lại', body: 'Mở ứng dụng để xem trước khi đưa vào hồ sơ.' },
} as const;
export type NoticeKind = keyof typeof NOTICES;

/** Địa chỉ còn dùng được: phiên đăng nhập còn hiệu lực, tài khoản không bị khóa. */
export const LIVE_TOKENS = `push_token t JOIN auth_session s ON s.id = t.session_id AND s.revoked_at IS NULL AND s.expires_at > now()
  JOIN account ta ON ta.id = t.account_id AND NOT ta.locked WHERE t.revoked_at IS NULL`;

/** Người nhận suy từ kind: bệnh nhân của hồ sơ hoặc bác sĩ đang phụ trách. Chưa có tài khoản thì không ghi gì. */
export async function notify(tx: Queryable, kind: NoticeKind, patientId: string, refId: string) {
  const target = NOTICES[kind].to === 'patient' ? 'a.patient_id = $1' : 'a.id = (SELECT doctor_id FROM patient WHERE id = $1)';
  await tx.query(
    `INSERT INTO notification (account_id, patient_id, kind, ref_id, push_state)
     SELECT a.id, $1, $2, $3, CASE WHEN $4::boolean AND EXISTS (SELECT 1 FROM ${LIVE_TOKENS} AND t.account_id = a.id) THEN 'pending' ELSE 'none' END
     FROM account a WHERE ${target} AND NOT a.locked`,
    [patientId, kind, refId, !!config.pushUrl],
  );
}

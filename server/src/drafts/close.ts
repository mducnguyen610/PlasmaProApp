import type { User } from '../auth/user.js';
import type { Queryable } from '../db.js';
import type { ClosesDraft } from './dto.js';

/** Đóng nháp của chính người gọi, trong giao dịch của người gọi. Không có nháp thì thôi. Tệp do DraftsService.purge dọn sau. */
export async function closeDraft(tx: Queryable, user: User, draft: ClosesDraft | undefined) {
  if (!draft) return;
  const own = [user.id, draft.kind, draft.id];
  await tx.query('UPDATE draft SET content = NULL, closed_at = now(), updated_at = now() WHERE doctor_id = $1 AND kind = $2 AND id = $3 AND closed_at IS NULL', own);
  await tx.query('UPDATE draft_file SET removed_at = now() WHERE doctor_id = $1 AND kind = $2 AND draft_id = $3 AND removed_at IS NULL', own);
}

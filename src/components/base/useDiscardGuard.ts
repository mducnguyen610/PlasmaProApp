import { confirmDanger } from '@/lib/dialog';
import { usePreventRemove } from 'expo-router';
import { useState } from 'react';

/**
 * P0 SV-05: rời màn khi biểu mẫu còn dữ liệu chưa lưu thì hỏi trước. Không tự lưu.
 * Trả về hàm tắt chặn, gọi ngay trước khi màn tự điều hướng sau khi lưu xong.
 * `ask` thay câu hỏi mặc định khi việc rời màn không làm mất dữ liệu, chỉ cần báo trước.
 * `depart` bọc bước rời màn, dùng khi màn phải chờ một việc dở (camera đang chụp) rồi mới được đóng.
 */
export function useDiscardGuard(
  dirty: boolean,
  ask?: { title: string; message: string; ok: string },
  depart: (go: () => void) => void = (go) => go(),
): () => void {
  const [leaving, setLeaving] = useState(false);
  return usePreventRemove(dirty && !leaving, ({ repeat }) => {
    confirmDanger(
      ask?.title ?? 'Bỏ dữ liệu chưa lưu?',
      ask?.message ?? 'Thông tin vừa nhập sẽ mất nếu rời đi.',
      () => {
        setLeaving(true);
        depart(repeat);
      },
      ask?.ok ?? 'Bỏ dữ liệu',
      'Ở lại',
    );
  });
}

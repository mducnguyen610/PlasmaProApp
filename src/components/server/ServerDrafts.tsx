import { useStore } from '@/lib/store';
import { Notice } from '@/components/ui';

export const draftWarning = 'Bản nháp sẽ mất khi đăng xuất hoặc đóng ứng dụng.';

/** Chỉ đếm phần nhập dở trong phiên máy chủ, không tính hồ sơ đã lưu hay việc cần làm. */
export function useDraftLogoutWarning() {
  const drafts = useStore().server?.drafts;
  const draftCount = (drafts?.captureDrafts?.length ?? 0) + (drafts?.evaluationDrafts?.length ?? 0) + (drafts?.planDrafts?.length ?? 0);
  return draftCount ? `Đăng xuất sẽ làm mất ${draftCount} bản nháp. Chọn “Hủy” để quay lại hoàn tất.` : null;
}

export function ServerDraftNotice() {
  const { server } = useStore();
  return server ? <Notice tone="amber">{draftWarning}</Notice> : null;
}

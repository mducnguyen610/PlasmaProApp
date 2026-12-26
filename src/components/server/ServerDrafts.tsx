import { draftProblem, type DraftKind, type DraftSyncState } from '@/lib/draftSync';
import { useStore } from '@/lib/store';
import { Text } from '@/components/Text';
import { Notice, TextLink } from '@/components/ui';
import { useInk } from '@/components/surface';
import { View } from 'react-native';

/** Máy chủ bản cũ không giữ nháp: nháp chỉ ở bộ nhớ. */
const SESSION_ONLY = 'Bản nháp sẽ mất khi đăng xuất hoặc đóng ứng dụng.';
const LABEL: Record<DraftSyncState, string> = {
  sessionOnly: 'Chỉ lưu tạm, sẽ mất khi đóng ứng dụng', saving: 'Đang gửi nháp lên máy chủ', synced: 'Nháp đã lưu trên máy chủ',
  failed: 'Nháp chưa gửi được lên máy chủ', conflict: 'Máy khác đã sửa nháp này',
};

/** Tình trạng gửi của một nháp. Hồ sơ trên máy hoặc chưa có nháp thì trống. */
export function useDraftState(kind: DraftKind, id: string | null | undefined) {
  const { getDraftSyncInfo } = useStore();
  const info = id ? getDraftSyncInfo(kind, id) : undefined;
  return info && { ...info, label: LABEL[info.state] };
}

/** Chỉ đếm nháp máy chủ chưa giữ đủ. Nháp đã đồng bộ thì đăng xuất không mất. */
export function useDraftLogoutWarning() {
  const { atRiskCount } = useStore().getDraftSummary();
  return atRiskCount ? `Đăng xuất sẽ làm mất ${atRiskCount} bản nháp chưa gửi lên máy chủ. Chọn “Hủy” để quay lại hoàn tất.` : null;
}

export function ServerDraftNotice({ kind, id }: { kind: DraftKind; id: string | null | undefined }) {
  const { retryDraftSync } = useStore();
  const draft = useDraftState(kind, id);
  if (!draft || draft.state === 'saving') return null;
  if (draft.state === 'synced') return <Notice tone="gray" icon="cloud-done-outline">{`${LABEL.synced}.`}</Notice>;
  return <View style={{ gap: 4 }}>
    <Notice tone="amber" icon="alert-circle-outline">{draftProblem(draft) ?? SESSION_ONLY}</Notice>
    {draft.state === 'failed' ? <TextLink label="Gửi lại ngay" onPress={() => void retryDraftSync(kind, draft.id).catch(() => undefined)} /> : null}
  </View>;
}

/** Một dòng trong buồng chụp, chỉ hiện khi ảnh chưa lên được máy chủ. */
export function CaptureSyncLine({ id }: { id: string | null | undefined }) {
  const draft = useDraftState('capture', id);
  const K = useInk();
  const text = draft?.state === 'failed' ? 'Ảnh chưa gửi được. Đừng đóng ứng dụng.' : draft && draftProblem(draft);
  return text ? <Text testID="chua-gui-duoc" accessibilityRole="alert" style={{ color: K.amber, textAlign: 'center' }}>{text}</Text> : null;
}

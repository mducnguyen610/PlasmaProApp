import { draftProblem, type DraftKind, type DraftSyncState } from '@/lib/capture/draftSync';
import { confirmDanger } from '@/lib/dialog';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { useStore } from '@/lib/store';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { Text } from '@/components/base/Text';
import { Card, Notice, TextLink } from '@/components/base/ui';
import { useInk } from '@/components/base/surface';
import { View } from 'react-native';

import { space } from '@/theme';

/** Máy chủ bản cũ không giữ nháp: nháp chỉ ở bộ nhớ. */
const SESSION_ONLY = 'Bản nháp sẽ mất khi đăng xuất hoặc đóng ứng dụng.';
const ON_DEVICE = 'Bản nháp đang lưu trên điện thoại này.';
const LABEL: Record<DraftSyncState, string> = {
  sessionOnly: 'Chỉ lưu tạm, sẽ mất khi đóng ứng dụng', saving: 'Đang gửi nháp lên máy chủ', synced: 'Nháp đã lưu trên máy chủ',
  failed: 'Nháp chưa gửi được lên máy chủ', conflict: 'Máy khác đã sửa nháp này',
};

/** Tình trạng gửi của một nháp. Hồ sơ trên máy hoặc chưa có nháp thì trống. */
export function useDraftState(kind: DraftKind, id: string | null | undefined) {
  const { getDraftSyncInfo } = useStore();
  const info = id ? getDraftSyncInfo(kind, id) : undefined;
  if (!info) return undefined;
  const label = info.onDevice && info.state === 'failed' ? 'Nháp chưa gửi, đang lưu trên điện thoại này' : info.onDevice && info.state === 'sessionOnly' ? 'Nháp đang lưu trên điện thoại này' : LABEL[info.state];
  return { ...info, label };
}

/** Nháp đã đồng bộ thì không nhắc. Nháp đang giữ trên điện thoại thì không mất, nhưng phải đăng nhập lại mới gửi tiếp. */
export function useDraftLogoutWarning() {
  const { getDraftSummary, getDraftsOnDevice } = useStore();
  const { atRiskCount } = getDraftSummary(), onDeviceCount = getDraftsOnDevice();
  return [
    atRiskCount ? `Đăng xuất sẽ làm mất ${atRiskCount} bản nháp chưa gửi lên máy chủ. Chọn “Hủy” để quay lại hoàn tất.` : '',
    onDeviceCount ? `${onDeviceCount} bản nháp chưa gửi vẫn được giữ trên điện thoại này. Đăng nhập lại tài khoản này để gửi tiếp.` : '',
  ].filter(Boolean).join(' ') || null;
}

export function ServerDraftNotice({ kind, id }: { kind: DraftKind; id: string | null | undefined }) {
  const { retryDraftSync } = useStore();
  const draft = useDraftState(kind, id);
  if (!draft || draft.state === 'saving') return null;
  if (draft.state === 'synced') return <Notice tone="gray" icon="cloud-done-outline">{`${LABEL.synced}.`}</Notice>;
  return <View style={{ gap: space.xs }}>
    <Notice tone="amber" icon="alert-circle-outline">{draftProblem(draft) ?? (draft.onDevice ? ON_DEVICE : SESSION_ONLY)}</Notice>
    {draft.state === 'failed' ? <TextLink label="Gửi lại ngay" onPress={() => void retryDraftSync(kind, draft.id).catch(() => undefined)} /> : null}
  </View>;
}

/** Một dòng trong buồng chụp, chỉ hiện khi ảnh chưa lên được máy chủ. */
export function CaptureSyncLine({ id }: { id: string | null | undefined }) {
  const draft = useDraftState('capture', id);
  const K = useInk();
  const text = draft?.state === 'failed' ? `Ảnh chưa gửi được. ${draft.onDevice ? 'Đang lưu trên điện thoại này.' : 'Đừng đóng ứng dụng.'}` : draft && draftProblem(draft);
  return text ? <Text testID="chua-gui-duoc" accessibilityRole="alert" style={{ color: K.amber, textAlign: 'center' }}>{text}</Text> : null;
}

const KIND: Record<DraftKind, string> = { capture: 'Lần khám chưa hoàn tất', evaluation: 'Phiếu chưa xong', plan: 'Phác đồ nháp' };

/**
 * Nháp không tự gửi tiếp được: máy khác đã sửa, hoặc hồ sơ không còn mở để làm tiếp. Nháp giữ trên điện thoại không tự mất khi tắt ứng dụng,
 * nên bác sĩ phải có chỗ chọn bản giữ lại hoặc bỏ.
 */
export function StuckDrafts() {
  const { data, me, server, getDraftSyncInfo, resolveDraftConflict } = useStore();
  if (!server || !me) return null;
  const all = [
    ...(data.captureDrafts ?? []).map((d) => ({ kind: 'capture' as const, ...d })), ...(data.evaluationDrafts ?? []).map((d) => ({ kind: 'evaluation' as const, ...d })),
    ...(data.planDrafts ?? []).map((d) => ({ kind: 'plan' as const, ...d })),
  ];
  const stuck = all.flatMap(({ kind, id, patientId, woundId }) => {
    const info = getDraftSyncInfo(kind, id);
    const patient = data.patients.find((p) => p.id === patientId);
    const wound = data.wounds.find((w) => w.id === woundId);
    const open = !patientId || (patient?.doctorId === me.id && !patient.archivedAt && (!woundId || (!!wound && wound.status !== 'closed')));
    if (!info || !(info.state === 'conflict' || (info.state === 'failed' && !open))) return [];
    return [{ kind, id, info, open, who: [patient ? patientTitle(patient) : 'Hồ sơ không còn trong danh sách', wound && doctorWoundName(wound, data)].filter(Boolean).join(' · ') }];
  });
  return stuck.map(({ kind, id, info, open, who }) => {
    const pick = (keep: 'mine' | 'server') => resolveDraftConflict(kind, id, keep);
    const drop = info.closed || !open;
    return <Card flat key={kind + id} testID={'nhap-ket-' + id} style={{ gap: space.s }}>
      <Text style={{ fontWeight: '700' }}>{`${KIND[kind]} · ${who}`}</Text>
      <Notice tone="amber" icon="alert-circle-outline">{open ? info.error ?? LABEL.conflict : 'Hồ sơ đã đóng hoặc không còn do bác sĩ phụ trách, nên không gửi tiếp được nháp này.'}</Notice>
      {open ? <TextLink label="Giữ bản trên điện thoại này" onPress={() => confirmDanger('Giữ bản trên điện thoại này?', info.closed ? 'Nháp sẽ được mở lại trên máy chủ. Kiểm tra hồ sơ trước để không lưu hai lần.' : 'Bản nháp trên máy chủ sẽ được thay bằng bản này.', () => pick('mine'), 'Giữ bản này')} /> : null}
      <TextLink label={drop ? 'Bỏ bản trên điện thoại này' : 'Dùng bản trên máy chủ'} onPress={() => confirmDanger(drop ? 'Bỏ bản nháp này?' : 'Dùng bản trên máy chủ?', 'Bản nháp và ảnh chưa gửi trên điện thoại này sẽ bị xóa.', () => pick('server'), drop ? 'Bỏ bản nháp' : 'Dùng bản máy chủ')} />
    </Card>;
  });
}

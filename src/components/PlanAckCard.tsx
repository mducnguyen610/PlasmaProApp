import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DoseRows } from '@/components/CourseCard';
import { Text } from '@/components/Text';
import { Button, Notice } from '@/components/ui';
import { notify } from '@/lib/dialog';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { pendingExtension } from '@/lib/planLifecycle';
import { useStore } from '@/lib/store';
import type { TreatmentPlan, Wound } from '@/lib/types';
import { C, space, T } from '@/theme';

const title = { color: C.text, fontSize: T.cardTitle, fontWeight: '700' } as const;

/**
 * Giai đoạn B (AU-04): bệnh nhân đọc và xác nhận phiên bản đợt điều trị bác sĩ vừa áp dụng. Chưa xác nhận thì không nạp
 * phác đồ xuống máy được. Chỉ hiển thị giá trị bác sĩ đã lưu; không đổi nội dung phác đồ.
 */
export function PlanAckCard({ plan, wound, showDetailLink = true }: { plan: TreatmentPlan; wound?: Wound; showDetailLink?: boolean }) {
  const { acknowledgePlan } = useStore();
  const [busy, setBusy] = useState(false);
  // Logic chốt 25/11/2026 (M32): phiên bản đã đọc nhưng bác sĩ vừa gia hạn thì chỉ cần đọc ngày kết thúc mới.
  const ext = plan.patientAckAt ? pendingExtension(plan) : undefined;
  if (ext) {
    return (
      <View style={{ gap: space.m }} testID="xac-nhan-gia-han">
        <Text accessibilityRole="header" style={title}>{`Phác đồ${wound ? ` ${wound.code}` : ''} được gia hạn`}</Text>
        <Text style={{ color: C.text }}>{`Ngày kết thúc mới là ${fmtDate(ext.toEnd)}, trước đây là ${fmtDate(ext.fromEnd)}. Liều và lịch không đổi.`}</Text>
        <Notice tone="amber" icon="calendar-outline">{`Hãy xác nhận đã đọc. Nếu chưa xác nhận, không thể thực hiện phiên sau ngày ${fmtDate(ext.fromEnd)}.`}</Notice>
        {ext.reason ? <Text style={{ color: C.textSoft }}>{`Lý do gia hạn: ${ext.reason}`}</Text> : null}
        <Button label={`Tôi đã đọc ngày kết thúc mới ${fmtDate(ext.toEnd)}`} icon="checkmark-done-outline" loading={busy}
          onPress={async () => {
            setBusy(true);
            try { await acknowledgePlan(plan.id); } catch (e) { notify('Chưa ghi được xác nhận', e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
          }} />
      </View>
    );
  }
  return (
    <View style={{ gap: space.m }} testID="xac-nhan-phien-ban">
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" style={title}>{`Phác đồ mới${wound ? ` cho ${wound.code}` : ''}`}</Text>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{`Phiên bản ${plan.version} · cập nhật ${fmtDateTime(plan.editedAt)}`}</Text>
      </View>
      <Text style={{ color: C.text }}>Hãy đọc liều và lịch, rồi xác nhận trước khi nạp phác đồ vào máy.</Text>
      <View>
        <DoseRows plan={plan} />
      </View>
      {plan.reason ? <Text style={{ color: C.textSoft }}>{`Lý do thay đổi: ${plan.reason}`}</Text> : null}
      {showDetailLink && (
        <Button label="Xem đầy đủ phác đồ" variant="secondary" icon="reader-outline" onPress={() => router.push({ pathname: '/plan/[patientId]', params: { patientId: plan.patientId, ...(plan.woundId ? { woundId: plan.woundId } : {}) } })} />
      )}
      <Button
        label={`Tôi đã đọc phiên bản ${plan.version}`}
        icon="checkmark-done-outline"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          try {
            await acknowledgePlan(plan.id);
          } catch (e) {
            notify('Chưa ghi được xác nhận', e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </View>
  );
}

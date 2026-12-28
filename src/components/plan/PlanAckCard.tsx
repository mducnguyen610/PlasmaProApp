import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DoseRows } from '@/components/plan/CourseCard';
import { OwnWoundQuestion } from '@/components/patient/PatientCheck';
import { DoseGrid } from '@/components/plan/PlanWeek';
import { Text } from '@/components/base/Text';
import { Button, InfoRow, Notice, TextLink } from '@/components/base/ui';
import { notify } from '@/lib/dialog';
import { phaseLabel, phasesOf, phaseIndexOn, localDay } from '@/lib/plan/course';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { pendingExtension } from '@/lib/plan/planLifecycle';
import { useStore } from '@/lib/store';
import type { TreatmentPlan, Wound } from '@/lib/types';
import { woundInline } from '@/lib/wound/woundLocation';
import { awaitsWrongWoundAnswer, WRONG_WOUND_WAITING } from '@/lib/wound/wrongWound';
import { C, space, T } from '@/theme';

const title = { color: C.text, fontSize: T.cardTitle, fontWeight: '700' } as const;

/** Xác nhận đã đọc phiên bản đang áp dụng (hoặc ngày kết thúc mới). Màn đặt nút ở chân màn dùng chung hàm này với thẻ. */
export function useAckPlan(plan: TreatmentPlan | undefined) {
  const { acknowledgePlan, data } = useStore();
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ planId?: string; own: boolean } | null>(null);
  // Logic chốt 25/11/2026 (M32): phiên bản đã đọc nhưng bác sĩ vừa gia hạn thì chỉ cần đọc ngày kết thúc mới.
  const ext = plan?.patientAckAt ? pendingExtension(plan) : undefined;
  const ack = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      await acknowledgePlan(plan.id);
    } catch (e) {
      notify('Chưa ghi được xác nhận', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  // Phác đồ mới phải được bệnh nhân nhận đúng vết của mình rồi mới xác nhận đã đọc. Chưa xác nhận thì không nạp được vào máy.
  const own = answer && answer.planId === plan?.id ? answer.own : null;
  const waiting = awaitsWrongWoundAnswer(data.reports, plan);
  const setOwn = (v: boolean) => setAnswer({ planId: plan?.id, own: v });
  return {
    ext,
    ack,
    busy,
    own,
    setOwn,
    waiting,
    locked: waiting || (!ext && own !== true),
    reason: waiting
      ? WRONG_WOUND_WAITING
      : own === null
        ? 'Trả lời câu hỏi về vết thương ở trên.'
        : 'Phác đồ không đúng vết thương của bạn. Hãy báo cho bác sĩ.',
    label: ext ? `Tôi đã đọc ngày kết thúc mới ${fmtDate(ext.toEnd)}` : 'Tôi đã đọc',
  };
}

/**
 * Giai đoạn B (AU-04): bệnh nhân đọc và xác nhận phiên bản đợt điều trị bác sĩ vừa áp dụng. Chưa xác nhận thì không nạp
 * phác đồ xuống máy được. Chỉ hiển thị giá trị bác sĩ đã lưu; không đổi nội dung phác đồ.
 * Không hiện "Lý do thay đổi" hay "Lý do gia hạn" cho bệnh nhân: chữ bác sĩ ghi có thể chứa nhận định vết tốt lên hay xấu đi.
 * `footerAction`: màn gọi đã đặt nút xác nhận ở chân màn, thẻ chỉ trình bày hai ô liều và lịch.
 */
export function PlanAckCard({
  plan,
  wound,
  showDetailLink = true,
  footerAction = false,
}: {
  plan: TreatmentPlan;
  wound?: Wound;
  showDetailLink?: boolean;
  footerAction?: boolean;
}) {
  const { ext, ack, busy, label, own, setOwn, waiting, locked, reason } = useAckPlan(plan);
  // Phác đồ cũ không gắn vết thì không có gì để hỏi.
  const ask = !footerAction && wound;
  const openPlan = () =>
    router.push({
      pathname: '/plan/[patientId]',
      params: { patientId: plan.patientId, ...(plan.woundId ? { woundId: plan.woundId } : {}) },
    });
  if (ext) {
    return (
      <View style={{ gap: space.m }} testID="xac-nhan-gia-han">
        <Text
          accessibilityRole="header"
          style={title}
        >{`Phác đồ${wound ? ` cho ${woundInline(wound)}` : ''} được gia hạn`}</Text>
        <Text
          style={{ color: C.text }}
        >{`Ngày kết thúc mới là ${fmtDate(ext.toEnd)}, trước đây là ${fmtDate(ext.fromEnd)}. Mức năng lượng, thời gian và lịch không đổi.`}</Text>
        <Notice
          tone="amber"
          icon="calendar-outline"
        >{`Hãy xác nhận đã đọc để tiếp tục điều trị sau ngày ${fmtDate(ext.fromEnd)}.`}</Notice>
        {!footerAction && (
          <Button
            label={label}
            icon="checkmark-done-outline"
            loading={busy}
            disabled={waiting}
            reason={reason}
            onPress={ack}
          />
        )}
      </View>
    );
  }
  const phase = phasesOf(plan)[Math.max(0, phaseIndexOn(plan, localDay()))];
  return (
    <View style={{ gap: space.m }} testID="xac-nhan-phien-ban">
      <View style={{ gap: space.xs }}>
        <Text
          accessibilityRole="header"
          style={title}
        >{`Phác đồ mới${wound ? ` cho ${woundInline(wound)}` : ''}`}</Text>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{`Cập nhật ${fmtDateTime(plan.editedAt)}`}</Text>
      </View>
      {footerAction ? (
        <>
          <DoseGrid plan={plan} />
          <View>
            {phase && <InfoRow label="Lịch" value={phaseLabel(phase)} />}
            <InfoRow label="Số lần mỗi buổi" value={String(plan.sessionsPerDay ?? 1)} />
            <InfoRow label="Đến ngày" value={fmtDate(plan.endDate)} />
          </View>
        </>
      ) : (
        <View>
          <DoseRows plan={plan} hideMode />
        </View>
      )}
      {showDetailLink && <TextLink label="Xem đầy đủ phác đồ" onPress={openPlan} />}
      {ask && <OwnWoundQuestion plan={plan} wound={wound} value={own} onChange={setOwn} />}
      {!footerAction && (
        <Button
          label={label}
          icon="checkmark-done-outline"
          loading={busy}
          disabled={waiting || (!!ask && locked)}
          reason={reason}
          onPress={ack}
        />
      )}
    </View>
  );
}

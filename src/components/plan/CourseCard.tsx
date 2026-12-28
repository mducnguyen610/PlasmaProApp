import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { ProgressLine } from '@/components/plan/PlanWeek';
import { Text } from '@/components/base/Text';
import { Chip, InfoRow, Muted } from '@/components/base/ui';
import {
  type AreaReview,
  type CourseProgress,
  fmtDuration,
  phaseLabel,
  phasesOf,
  REVIEW_MIN_REDUCTION,
} from '@/lib/plan/course';
import { fmtDate } from '@/lib/format';
import type { TreatmentPlan } from '@/lib/types';
import { C, radius, T, space } from '@/theme';
import { modeLabel } from '@/lib/device/capabilities';

/** Các giai đoạn của đợt, giai đoạn hiện tại được tô đậm. */
export function PhaseList({ plan, current }: { plan: TreatmentPlan; current?: number }) {
  const ps = phasesOf(plan);
  return (
    <View style={{ gap: space.s }}>
      {ps.map((p, i) => {
        const on = i === current;
        return (
          <View
            key={i}
            accessible
            accessibilityLabel={`Giai đoạn ${i + 1}: ${phaseLabel(p)}, từ ${fmtDate(p.from)} đến ${fmtDate(p.to)}${on ? ', đang áp dụng' : ''}`}
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: space.s,
              alignItems: 'center',
              padding: space.m,
              borderRadius: radius.m,
              backgroundColor: on ? C.primarySoft : C.surfaceMuted,
            }}
          >
            <Text style={{ fontWeight: '700', color: on ? C.primary : C.textSoft, width: 22 }}>{i + 1}</Text>
            {/* Chữ hệ thống lớn: nhãn "Hiện tại" xuống dòng để ngày không bị ngắt giữa chừng. */}
            <View style={{ flex: 1, minWidth: 110 }}>
              <Text style={{ fontWeight: '600', color: C.text }}>{phaseLabel(p)}</Text>
              <Text style={{ fontSize: T.caption, color: C.textSoft }}>
                {fmtDate(p.from)} đến {fmtDate(p.to)}
              </Text>
            </View>
            {on && <Chip label="Hiện tại" tone="blue" />}
          </View>
        );
      })}
    </View>
  );
}

/** Liều theo y lệnh. Thiết bị tại nhà bị khóa ở các thông số này (slide 24). */
export function DoseRows({ plan, hideMode }: { plan: TreatmentPlan; hideMode?: boolean }) {
  return (
    <>
      <InfoRow label="Mức năng lượng" value={plan.doseLevel != null ? `Mức ${plan.doseLevel}` : 'Chưa đặt'} />
      {plan.treatmentMode && !hideMode ? (
        <InfoRow label="Chế độ điều trị" value={modeLabel(plan.treatmentMode)} />
      ) : null}
      <InfoRow label="Thời gian mỗi lần điều trị" value={fmtDuration(plan.durationSec)} />
      <InfoRow label="Số lần mỗi buổi" value={String(plan.sessionsPerDay ?? 1)} />
    </>
  );
}

export function ProgressRows({ pr }: { pr: CourseProgress }) {
  return (
    <>
      <ProgressLine done={pr.done} total={pr.total} />
      {/* Chỉ nêu nhóm khác 0, như "Kết quả từng phiên" của Chi tiết phác đồ. */}
      {(
        [
          ['Bỏ lỡ (đã đối soát)', pr.missed],
          ['Chưa đủ dữ liệu', pr.noData],
          ['Ngoài lịch hoặc thừa', pr.extra],
          ['Máy chặn', pr.blocked],
        ] as const
      ).map(([label, n]) => n > 0 && <InfoRow key={label} label={label} value={`${n} buổi`} />)}
      {pr.next && <InfoRow label="Buổi tiếp theo" value={fmtDate(pr.next)} />}
    </>
  );
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Mốc xem lại hiệu quả ở ngày 28 của đợt. Chỉ gợi ý, bác sĩ quyết định. */
export function ReviewNote({ review, forPatient }: { review: AreaReview; forPatient?: boolean }) {
  if (review.state === 'no_data') {
    return (
      <Muted>
        {forPatient
          ? 'Chưa đủ số đo để so với đầu phác đồ.'
          : `Chưa đủ số đo để so với đầu phác đồ. Mốc xem lại hiệu quả: ${fmtDate(review.reviewDate)}.`}
      </Muted>
    );
  }
  const change = review.reduction! >= 0 ? `giảm ${pct(review.reduction!)}` : `tăng ${pct(-review.reduction!)}`;
  const line = `Diện tích ${String(review.baseline).replace('.', ',')} → ${String(review.latest).replace('.', ',')} cm², ${change} so với đầu phác đồ.`;
  if (forPatient) return <Text style={{ color: C.text }}>{line}</Text>;
  const low = review.state === 'low';
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: space.s,
        alignItems: 'flex-start',
        padding: space.m,
        borderRadius: radius.m,
        backgroundColor: low ? C.amberSoft : C.surfaceMuted,
      }}
    >
      <Ionicons
        name={low ? 'alert-circle-outline' : review.state === 'ok' ? 'flag-outline' : 'time-outline'}
        size={20}
        color={low ? C.amber : C.textSoft}
      />
      <View style={{ flex: 1, gap: space.xxs }}>
        <Text style={{ color: C.text }}>{line}</Text>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>
          {review.state === 'pending'
            ? `Mốc xem lại hiệu quả: ${fmtDate(review.reviewDate)}.`
            : low
              ? `Đã qua mốc ${fmtDate(review.reviewDate)} mà giảm chưa tới ${pct(REVIEW_MIN_REDUCTION)}: cân nhắc xem lại phác đồ và nguyên nhân. Ngưỡng tham khảo cho loét bàn chân đái tháo đường (Sheehan 2003).`
              : `Đã qua mốc ${fmtDate(review.reviewDate)}, giảm từ ${pct(REVIEW_MIN_REDUCTION)} trở lên.`}
        </Text>
      </View>
    </View>
  );
}

import { router } from 'expo-router';

import { Button, Card, Muted } from '@/components/base/ui';
import { addDays, CLOSURE_CONFIRM_DAYS, followUpDates, localDay } from '@/lib/plan/course';
import { confirm, notify } from '@/lib/dialog';
import { fmtDate } from '@/lib/format';
import { useStore } from '@/lib/store';
import type { Wound } from '@/lib/types';
import { features } from '@/lib/variant';
import { space } from '@/theme';

type Step = Parameters<ReturnType<typeof useStore>['recordClosure']>[1];

/**
 * Liền thương được xác nhận ở hai lần khám cách nhau 2 tuần (FDA 2006), sau đó chuyển sang theo dõi. Trạng thái đã liền chỉ do bác sĩ
 * ghi ở lần 2; ứng dụng không tự suy ra từ diện tích, so sánh ảnh hay thời gian.
 * Dùng chung hai bản ứng dụng. Câu nói về đợt điều trị và thiết bị chỉ có ở bản có phác đồ (features.plan).
 */
export function useClosure(woundId: string) {
  const { recordClosure } = useStore();
  const run = (step: Step, title: string, body: string, ok: string) =>
    confirm(
      title,
      body,
      async () => {
        try {
          await recordClosure(woundId, step);
        } catch (e) {
          notify('Chưa ghi được', e instanceof Error ? e.message : String(e));
        }
      },
      ok,
    );
  /** Lần 1 của quy trình hai lần khám, mở từ menu ba chấm của màn vết thương. */
  const markHealed = () =>
    run(
      'check1',
      'Đánh dấu đã liền?',
      `Đây là lần xác nhận thứ nhất: biểu mô đã khép kín. Vết thương chuyển sang “Chờ xác nhận liền”.${features.plan ? '\nPhác đồ tạm dừng và máy không chạy trong thời gian chờ.' : ''}\nSau ít nhất ${CLOSURE_CONFIRM_DAYS} ngày, hãy xác nhận lần 2 để ghi là đã liền.`,
      'Ghi nhận lần 1',
    );
  return { run, markHealed };
}

/** Thẻ việc cần làm khi vết không còn ở trạng thái theo dõi thường. Vết đang theo dõi thì không có thẻ này. */
export function ClosureActions({
  wound: w,
  onEndTracking,
  onReopen,
}: {
  wound: Wound;
  onEndTracking: () => void;
  onReopen: () => void;
}) {
  const { run } = useClosure(w.id);
  const plan = features.plan;
  if (w.status === 'active') return null;
  const today = localDay();
  const from = w.closureCheck1 ? addDays(w.closureCheck1, CLOSURE_CONFIRM_DAYS) : today;
  return (
    <Card testID="lien-thuong" style={{ gap: space.s }}>
      {/* Dữ liệu cũ: vết bị tạm dừng theo cách cũ. Bản có phác đồ tiếp tục ở màn Phác đồ, có lý do. */}
      {w.status === 'paused' && (
        <>
          <Muted>Vết đang tạm dừng theo dõi.</Muted>
          <Button
            label={plan ? 'Mở phác đồ để tiếp tục' : 'Tiếp tục theo dõi'}
            variant="secondary"
            onPress={() =>
              plan
                ? router.push({ pathname: '/wound-plan/[woundId]', params: { woundId: w.id } })
                : run('resume', 'Tiếp tục theo dõi?', 'Vết trở về trạng thái đang theo dõi.', 'Tiếp tục')
            }
          />
        </>
      )}
      {w.status === 'awaiting_closure' && (
        <>
          <Muted>{`Đã xác nhận liền lần 1 ngày ${fmtDate(w.closureCheck1)}. Xác nhận lần 2 được từ ${fmtDate(from)}.`}</Muted>
          <Button
            label="Xác nhận đã liền (lần 2)"
            variant="secondary"
            disabled={today < from}
            onPress={() =>
              run(
                'confirm',
                'Xác nhận đã liền?',
                plan
                  ? 'Phác đồ kết thúc với lý do đã liền thương. Vết chuyển sang theo dõi sau điều trị.\nHãy thu hồi máy trong hồ sơ bệnh nhân.'
                  : 'Vết được ghi là đã liền và chuyển sang theo dõi thêm.',
                'Xác nhận',
              )
            }
          />
          <Button
            label="Chưa liền, theo dõi tiếp"
            variant="ghost"
            onPress={() =>
              run(
                'not_healed',
                'Theo dõi tiếp?',
                plan
                  ? 'Vết thương chưa liền. Phác đồ sẽ được áp dụng lại.'
                  : 'Vết thương chưa liền. Vết trở về trạng thái đang theo dõi.',
                'Tiếp tục',
              )
            }
          />
        </>
      )}
      {w.status === 'follow_up' && (
        <>
          {w.followUpFrom ? (
            <Muted>{`Đã liền ngày ${fmtDate(w.followUpFrom)}. Mốc kiểm tra gợi ý: ${followUpDates(w.followUpFrom)
              .map((x) => `${fmtDate(x.date)} (${x.days} ngày)`)
              .join(', ')}.`}</Muted>
          ) : null}
          <Button
            label="Vết thương mở lại"
            variant="secondary"
            onPress={() =>
              run(
                'reopen',
                'Vết thương mở lại?',
                plan
                  ? 'Vết trở về trạng thái đang theo dõi. Có thể tạo phác đồ mới. Lịch sử các phác đồ trước được giữ nguyên.'
                  : 'Vết trở về trạng thái đang theo dõi. Lịch sử được giữ nguyên.',
                'Mở lại',
              )
            }
          />
          <Button label="Kết thúc theo dõi" variant="ghost" onPress={onEndTracking} />
        </>
      )}
      {w.status === 'closed' && (
        <>
          <Muted>Vẫn xem được ảnh, số đo và lịch sử.</Muted>
          <Button label="Mở lại theo dõi" variant="secondary" onPress={onReopen} />
        </>
      )}
    </Card>
  );
}

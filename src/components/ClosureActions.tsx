import { View } from 'react-native';

import { Button, Muted } from '@/components/ui';
import { addDays, CLOSURE_CONFIRM_DAYS, followUpDates } from '@/lib/course';
import { confirm, notify } from '@/lib/dialog';
import { fmtDate } from '@/lib/format';
import { useStore } from '@/lib/store';
import type { WoundStatus } from '@/lib/types';

type Step = Parameters<ReturnType<typeof useStore>['recordClosure']>[1];

/**
 * Kết thúc đợt khi liền thương thay vì theo ngày (S2k 2022: dừng khi biểu mô khép).
 * Liền được xác nhận ở hai lần khám cách nhau 2 tuần (FDA 2006), sau đó chuyển sang theo dõi.
 */
export function ClosureActions({ woundId, status, check1, followUpFrom, today, hasPlan, onNewCourse, compact, onEndTracking, onReopen }: {
  woundId: string; status: WoundStatus; check1?: string; followUpFrom?: string; today: string; hasPlan: boolean; onNewCourse: () => void;
  /** 08/12/2026: kết thúc theo dõi và mở lại đi qua bảng nhập lý do của màn cha (có hoàn tác); không truyền thì giữ cách cũ. */
  onEndTracking?: () => void;
  onReopen?: () => void;
  /** 30/11/2026 (trang vết thương bác sĩ): bỏ dòng giải thích lần 1/2 (hộp xác nhận đã nêu) và nút sang thẻ Phác đồ (thẻ đã ở ngay dưới). */
  compact?: boolean;
}) {
  const { recordClosure } = useStore();
  const run = (step: Step, title: string, body: string, ok: string, after?: () => void) =>
    confirm(title, body, async () => {
      try { await recordClosure(woundId, step); after?.(); } catch (e) { notify('Chưa ghi được', e instanceof Error ? e.message : String(e)); }
    }, ok);

  if (status === 'active') {
    return (
      <View style={{ gap: 8 }}>
        {/* "Đánh dấu đã lành" là lần 1 của quy trình hai lần khám (bước check1, không đổi). Trạng thái đã liền chỉ ghi ở lần 2,
            do bác sĩ bấm; ứng dụng không tự suy ra đã lành từ diện tích, AI, so sánh ảnh hay thời gian. */}
        <Button label="Đánh dấu đã lành" icon="checkmark-circle-outline" variant="secondary"
          onPress={() => run('check1', 'Đánh dấu đã lành?', `Ghi nhận lần 1 rằng biểu mô đã khép. Vết thương chuyển sang “Chờ xác nhận liền”.\nĐợt điều trị tạm dừng và thiết bị không phát trong thời gian chờ.\nBác sĩ xác nhận lần 2 sau ít nhất ${CLOSURE_CONFIRM_DAYS} ngày thì vết mới được ghi là đã liền. Dữ liệu cũ giữ nguyên.`, 'Ghi nhận lần 1')} />
        {!compact && <Muted>{`Lần 1 trong 2 lần xác nhận liền thương (cách ${CLOSURE_CONFIRM_DAYS} ngày).`}</Muted>}
        {/* Giai đoạn B (CN3 P8, AU-08): tạm dừng, tiếp tục phác đồ chuyển sang màn Đợt điều trị, bắt buộc lý do, không đổi trạng thái vết. */}
        {hasPlan && !compact && <Button label="Tạm dừng hoặc quản lý phác đồ" icon="options-outline" variant="ghost" onPress={onNewCourse} />}
      </View>
    );
  }
  if (status === 'paused') {
    // Dữ liệu cũ: vết bị tạm dừng theo cách cũ. Tiếp tục ở màn Đợt điều trị, có lý do (CN3 P8).
    return <Button label="Tiếp tục đợt (nhập lý do)" icon="play-outline" variant="secondary" onPress={onNewCourse} />;
  }
  if (status === 'awaiting_closure') {
    const from = check1 ? addDays(check1, CLOSURE_CONFIRM_DAYS) : today;
    const can = today >= from;
    return (
      <View style={{ gap: 8 }}>
        <Muted>Lần 1 ngày {fmtDate(check1)}. Xác nhận lần 2 được từ {fmtDate(from)} (cách {CLOSURE_CONFIRM_DAYS} ngày).</Muted>
        <Button label="Xác nhận đã liền (lần 2)" icon="checkmark-done-outline" disabled={!can}
          onPress={() => run('confirm', 'Xác nhận đã liền?', 'Đợt điều trị kết thúc với lý do đã liền thương. Vết chuyển sang theo dõi sau điều trị.\nQuản trị kỹ thuật sẽ thu hồi thiết bị.', 'Xác nhận')} />
        <Button label="Chưa liền, tiếp tục đợt" icon="refresh-outline" variant="ghost" onPress={() => run('not_healed', 'Tiếp tục đợt điều trị?', 'Vết thương chưa liền. Đợt điều trị sẽ được áp dụng lại.', 'Tiếp tục')} />
      </View>
    );
  }
  if (status === 'follow_up') {
    return (
      <View style={{ gap: 8 }}>
        {followUpFrom && <Muted>Đã liền ngày {fmtDate(followUpFrom)}. Mốc kiểm tra: {followUpDates(followUpFrom).map((x) => `${fmtDate(x.date)} (${x.days} ngày)`).join(', ')}. Mốc là giá trị giả định, chờ bác sĩ chọn.</Muted>}
        <Button label="Vết thương mở lại: lập đợt mới" icon="add-circle-outline" variant="secondary"
          onPress={() => run('reopen', 'Mở đợt điều trị mới?', 'Vết thương chuyển về đang điều trị. Lịch sử các đợt trước được giữ nguyên.', 'Mở đợt', onNewCourse)} />
        <Button label="Kết thúc theo dõi" icon="archive-outline" variant="ghost" onPress={onEndTracking ?? (() => run('end_follow_up', 'Kết thúc theo dõi?', 'Hồ sơ của vết thương này sẽ được đóng.', 'Kết thúc'))} />
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Muted>{hasPlan ? 'Đã kết thúc theo dõi, hồ sơ vết thương đã đóng.' : 'Đã kết thúc theo dõi. Ảnh, số đo và lịch sử vẫn xem được; không nhận lần ghi nhận mới.'}</Muted>
      {onReopen ? <Button label="Mở lại theo dõi" icon="arrow-undo-outline" variant="secondary" onPress={onReopen} /> : null}
    </View>
  );
}

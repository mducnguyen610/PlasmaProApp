/**
 * "Việc hôm nay" của bệnh nhân (Trang chủ, Lịch điều trị). Hàm thuần, chạy được bằng node.
 * Mỗi buổi theo lịch hôm nay của mọi vết là một dòng riêng (định danh bằng mã phác đồ và ngày); hai vết đến lịch cùng ngày thì
 * có hai dòng để bệnh nhân tự chọn, ứng dụng không chọn thay.
 * Bước tiếp theo của mỗi dòng phân biệt: Đọc phác đồ (phiên bản hoặc gia hạn chưa xác nhận đã đọc), Nạp phác đồ (máy chưa nhận
 * đúng phiên bản), Máy đã nhận phác đồ (lần nạp đã ACK khớp hồ sơ, vết, phiên bản và còn đủ điều kiện bắt đầu), Đang thực hiện.
 * Không thêm quy tắc lâm sàng: khung giờ chỉ hiện nếu bác sĩ đã đặt.
 */
import { startBlocker, type StartCheckData } from './patientFlow.ts';
import { needsPatientAck } from '../plan/planVersion.ts';
import { scheduleItems, type ScheduleItem } from '../plan/sessionSchedule.ts';
import { woundDisplayName } from '../wound/woundLocation.ts';
import { awaitsWrongWoundAnswer, WRONG_WOUND_WAITING } from '../wound/wrongWound.ts';
import type { DeviceSession, LiveSession, SessionChange, Wound } from '../types.ts';

export type TodayStep = 'read' | 'load' | 'loaded' | 'running' | 'done' | 'closed';

export interface TodayTask {
  item: ScheduleItem;
  location: string;
  step: TodayStep;
  /** Nhãn bước tiếp theo, hiện cạnh nút. */
  stepLabel: string;
  /** Lý do chưa làm tiếp được (hiện cạnh nút), null nếu làm tiếp được. */
  reason: string | null;
}

export const STEP_LABEL: Record<TodayStep, string> = {
  read: 'Đọc phác đồ',
  load: 'Nạp phác đồ',
  loaded: 'Máy đã nhận phác đồ',
  running: 'Đang thực hiện',
  done: 'Đã xong',
  closed: 'Không cần làm',
};

export function timeWindowText(tw?: { from: string; to: string }): string {
  return tw ? `Từ ${tw.from} đến ${tw.to}` : 'Bác sĩ chưa đặt giờ';
}

export function todayTasks(
  d: Omit<StartCheckData, 'wounds'> & {
    sessionChanges?: SessionChange[];
    liveSessions?: LiveSession[];
    wounds: Pick<Wound, 'id' | 'patientId' | 'code' | 'location'>[];
  },
  input: {
    patientId: string;
    deviceId?: string;
    sessions: DeviceSession[];
    today: string;
    now: string;
    reconciledThrough: string | null;
    actor: { role: string; locked: boolean; patientId?: string } | null | undefined;
  },
): TodayTask[] {
  const wounds = d.wounds.filter((w) => w.patientId === input.patientId);
  const items = scheduleItems({
    plans: d.plans,
    wounds,
    patientId: input.patientId,
    sessions: input.sessions,
    changes: d.sessionChanges ?? [],
    live: d.liveSessions,
    today: input.today,
    from: input.today,
    to: input.today,
    confirmedOnly: true,
    reconciledThrough: input.reconciledThrough,
  });
  return items.map((item) => {
    const w = wounds.find((x) => x.id === item.woundId);
    const plan = d.plans.find((p) => p.id === item.versionId);
    const base = { item, location: w ? woundDisplayName(w, d.wounds) : '' };
    if (item.status === 'running')
      return { ...base, step: 'running' as const, stepLabel: STEP_LABEL.running, reason: null };
    if (item.status === 'completed')
      return { ...base, step: 'done' as const, stepLabel: STEP_LABEL.done, reason: null };
    if (item.status !== 'due_today' && item.status !== 'upcoming')
      return { ...base, step: 'closed' as const, stepLabel: STEP_LABEL.closed, reason: null };
    if (awaitsWrongWoundAnswer(d.reports, plan))
      return { ...base, step: 'read' as const, stepLabel: STEP_LABEL.read, reason: WRONG_WOUND_WAITING };
    if (plan && needsPatientAck(plan))
      return { ...base, step: 'read' as const, stepLabel: STEP_LABEL.read, reason: null };
    if (!input.deviceId)
      return {
        ...base,
        step: 'load' as const,
        stepLabel: STEP_LABEL.load,
        reason: 'Chưa được giao máy điều trị. Hãy gọi bác sĩ phụ trách.',
      };
    const why = startBlocker(d, input.actor, {
      patientId: input.patientId,
      woundId: item.woundId,
      deviceId: input.deviceId,
      now: input.now,
    });
    // Máy giữ đúng phiên bản của dòng này và còn đủ điều kiện: bắt đầu trên máy. Không thì nạp lại (màn nạp sẽ nêu lý do nếu chưa nạp được).
    const linked = !why && plan ? true : false;
    return linked
      ? { ...base, step: 'loaded' as const, stepLabel: STEP_LABEL.loaded, reason: null }
      : { ...base, step: 'load' as const, stepLabel: STEP_LABEL.load, reason: null };
  });
}

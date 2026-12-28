// Theo dõi chuỗi bản tin STA để nhận ra một phiên điều trị đã kết thúc (FR4).
// ICD chưa có mã phiên do máy sinh, nên ứng dụng lấy thời điểm thấy "running" đầu tiên làm mốc bắt đầu.

import type { SessionState } from './spec';

export interface StatusSample {
  state: SessionState;
  remainingSec: number | null;
}

export interface FinishedSession {
  /** done: máy chiếu đủ; stopped: người dùng dừng; error: máy báo lỗi giữa phiên. */
  outcome: 'done' | 'stopped' | 'error';
  startedAt: Date;
  endedAt: Date;
  /** Thời gian chiếu quan sát được, tính từ STA running đầu tiên tới STA kết thúc. */
  durationSec: number;
}

/** Mức lệch cho phép khi so thời gian còn lại lúc theo dõi lại (đề xuất, mđ duyệt 25/12/2026; chưa có nguồn). */
export const RESUME_TOLERANCE_SEC = 5;

/** Phiên đang chạy theo bản tin STA gần nhất. Giữ ngoài tracker để còn lại khi mất cáp hoặc rời màn theo dõi. */
export interface RunningSession {
  startedAt: Date;
  remainingSec: number | null;
  at: Date;
}
export interface SessionMemory {
  running: RunningSession | null;
}

/** Bộ nhớ dùng chung của ứng dụng. Đóng ứng dụng thì mất. */
export const sharedSessionMemory: SessionMemory = { running: null };

/** Máy vẫn chạy đúng phiên cũ khi thời gian còn lại giảm bằng khoảng không theo dõi. Không có thời gian còn lại thì không kết luận. */
export function continuesSession(prev: RunningSession, remainingSec: number | null, at: Date): boolean {
  if (prev.remainingSec === null || remainingSec === null) return false;
  const gapSec = (at.getTime() - prev.at.getTime()) / 1000;
  return gapSec >= 0 && Math.abs(prev.remainingSec - gapSec - remainingSec) <= RESUME_TOLERANCE_SEC;
}

/** Lúc bắt đầu thật của phiên đang chạy tại thời điểm `at` (ISO); null khi không biết phiên nào đang chạy lúc đó. */
export function runningStartAt(at: string, memory: SessionMemory = sharedSessionMemory): string | null {
  const r = memory.running;
  const t = new Date(at).getTime();
  if (!r || t < r.startedAt.getTime() || t > r.at.getTime() + RESUME_TOLERANCE_SEC * 1000) return null;
  return r.startedAt.toISOString();
}

export interface SessionTracker {
  /** Đưa một bản tin STA vào; trả phiên vừa kết thúc, hoặc null. */
  push(s: StatusSample, at: Date): FinishedSession | null;
  /** Mất kết nối: bỏ phiên đang dở, không ghi gì. Bộ nhớ vẫn giữ mốc để nhận ra phiên khi cắm lại. */
  reset(): void;
  readonly running: boolean;
}

export function createSessionTracker(memory: SessionMemory = { running: null }): SessionTracker {
  let startedAt: Date | null = null;
  return {
    push(s, at) {
      if (s.state === 'running') {
        const prev = memory.running;
        if (!startedAt) startedAt = prev && continuesSession(prev, s.remainingSec, at) ? prev.startedAt : at;
        memory.running = { startedAt, remainingSec: s.remainingSec, at };
        return null;
      }
      memory.running = null;
      if (s.state === 'idle') {
        startedAt = null;
        return null;
      }
      // done, stopped, error: chỉ ghi khi đã thấy phiên chạy, nên STA kết thúc lặp lại không sinh bản ghi thứ hai.
      if (!startedAt) return null;
      const start = startedAt;
      startedAt = null;
      return {
        outcome: s.state,
        startedAt: start,
        endedAt: at,
        durationSec: Math.max(0, Math.round((at.getTime() - start.getTime()) / 1000)),
      };
    },
    reset() {
      startedAt = null;
    },
    get running() {
      return startedAt !== null;
    },
  };
}

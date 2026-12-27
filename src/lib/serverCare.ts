/** Phác đồ, phiên, báo cáo trên máy chủ. Kiểu dữ liệu theo server/README.md. */
import * as Crypto from 'expo-crypto';
import { serverClient } from './serverApi';
import { createSyncQueue, type PushResult, type QueueStorage } from './syncQueue';

export interface CarePlan {
  id: string;
  planKey: string;
  version: number;
  woundId: string;
  status: 'scheduled' | 'active' | 'paused' | 'expired' | 'ended';
  startDate: string;
  endDate: string;
  sessionsPerDay: number | null;
  durationSec: number | null;
  reason: string;
  patientAckAt: string | null;
}
export interface CareSession {
  id: string;
  woundId: string | null;
  startedAt: string;
  status: string;
  durationSec: number;
}
export interface CareReport {
  id: string;
  patientId: string;
  kind: 'symptom' | 'device' | 'wrong_wound';
  content: string;
  painLevel: number | null;
  createdAt: string;
  handledAt: string | null;
}
export interface CareDevice {
  id: string;
  code: string;
  lifecycle: string;
  patientId: string | null;
  patientCode: string | null;
}
export interface TodayItem {
  planId: string;
  woundId: string;
  status: string;
  needsAck: boolean;
  sessionsPerDay: number | null;
  completed: number;
}

export const PLAN_STATUS: Record<CarePlan['status'], string> = {
  scheduled: 'Chờ áp dụng',
  active: 'Đang áp dụng',
  paused: 'Tạm dừng',
  expired: 'Hết hạn',
  ended: 'Kết thúc',
};
export const TODAY_STATUS: Record<string, string> = {
  completed: 'Hoàn thành',
  due_today: 'Đến lịch hôm nay',
  interrupted: 'Bị gián đoạn',
  failed: 'Không thành công',
  no_data: 'Chưa đủ dữ liệu',
  paused: 'Tạm dừng',
  rest: 'Không có lịch hôm nay',
};
export const SESSION_STATUS: Record<string, string> = {
  completed: 'Hoàn thành',
  interrupted: 'Bị gián đoạn',
  over_limit: 'Máy không chạy',
  unknown: 'Chưa đủ dữ liệu',
};

const get = <T>(path: string): Promise<T> => serverClient.request(path);
const post = <T>(path: string, body?: unknown): Promise<T> => serverClient.request(path, 'POST', body);

export const care = {
  plans: (woundId: string) => get<CarePlan[]>(`/wounds/${woundId}/plans`),
  sessions: (patientId: string) => get<CareSession[]>(`/patients/${patientId}/sessions`),
  reports: () => get<CareReport[]>('/reports'),
  handleReport: (id: string) => serverClient.request(`/reports/${id}`, 'PATCH', { handled: true }),
  devices: () => get<CareDevice[]>('/devices'),
  assign: (deviceId: string, patientId: string) => post<CareDevice>(`/devices/${deviceId}/assign`, { patientId }),
  today: () => get<{ date: string; items: TodayItem[] }>('/me/today'),
};

/** Mỗi tài khoản trên mỗi máy chủ một hàng đợi: đăng nhập tài khoản khác không gửi nhầm. */
export function queueFor(storage: QueueStorage, url: string, username: string) {
  return createSyncQueue(
    storage,
    `plasma.sync.${url}.${username}`,
    async (changes) => (await post<{ results: PushResult[] }>('/sync/push', { changes })).results,
  );
}

/** Phiên mô phỏng đã hoàn thành. Mã bản ghi và mã phiên giữ nguyên trong hàng đợi, nên gửi lại không tạo phiên thứ hai. */
export function simulatedSession(plan: CarePlan, device: CareDevice): Record<string, unknown> {
  return {
    id: Crypto.randomUUID(),
    deviceId: device.id,
    deviceSessionId: `${device.code}-${Date.now()}`,
    planId: plan.id,
    startedAt: new Date().toISOString(),
    durationSec: plan.durationSec ?? 180,
    status: 'completed',
    source: 'simulated',
  };
}

/**
 * Thao tác của bệnh nhân trên hồ sơ máy chủ: xác nhận đọc phác đồ, nạp máy, ghi phiên, gửi báo cáo.
 * Mọi bản ghi vào hàng đợi trên máy trước rồi mới gửi (syncQueue.ts), nên mất mạng giữa phiên điều trị không làm mất phiên.
 * Chạy được bằng node để kiểm thử.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { buildDeviceLink, buildDeviceSession, type LinkEntry, type SessionEntry } from './patientDeviceRecords.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { createSyncQueue, type ChangeType, type PushResult, type QueueStorage } from './syncQueue.ts';
import type { createServerWorkspace, ServerRecord } from './serverWorkspace';
import type { ServerUser } from './serverApi';
import type { AppData, DeviceLinkLog, SymptomReport } from './types';

type Login = { url: string; user: ServerUser };
type Request = (path: string, method?: string, body?: unknown) => Promise<any>;

/** Mỗi tài khoản trên mỗi máy chủ một hàng đợi, chung với màn Máy chủ (serverCare.queueFor). */
export function patientQueue(storage: QueueStorage, request: Request) {
  const queues = new Map<string, ReturnType<typeof createSyncQueue>>();
  const of = ({ url, user }: Login) => {
    const key = `plasma.sync.${url}.${user.username}`;
    let queue = queues.get(key);
    if (!queue) queues.set(key, queue = createSyncQueue(storage, key, async (changes) => (await request('/sync/push', 'POST', { changes }) as { results: PushResult[] }).results));
    return queue;
  };
  return {
    add: (login: Login, changeId: string, type: ChangeType, data: Record<string, unknown>) => of(login).add({ changeId, type, data }),
    /** Gửi hết phần đang chờ. Mất mạng thì giữ lại, không ném lỗi. */
    flush: async (login: Login): Promise<string[]> => {
      try { return (await of(login).flush()).rejected; } catch { return []; }
    },
    pending: (login: Login) => of(login).pending(),
  };
}

export interface PatientDeps {
  workspace: ReturnType<typeof createServerWorkspace>;
  data: () => AppData;
  request: Request;
  queue: ReturnType<typeof patientQueue>;
  newId: () => string;
  now: () => string;
}

export function serverPatient({ workspace, data, request, queue, newId, now }: PatientDeps) {
  const login = (): Login => {
    const state = workspace.state();
    if (!state) throw new Error('Cần đăng nhập máy chủ.');
    return { url: state.url, user: state.user };
  };
  const actor = () => data().accounts.find((a) => a.id === workspace.state()?.user.id);
  const change = (patch: (r: ServerRecord) => Partial<ServerRecord>) => workspace.edit((records) => records.map((r) => ({ ...r, ...patch(r) })));
  /** Ghi xuống máy trước, rồi thử gửi. Máy chủ từ chối thì báo cho người dùng. */
  const send = async (type: ChangeType, body: Record<string, unknown>) => {
    const at = login();
    await queue.add(at, newId(), type, body);
    const rejected = await queue.flush(at);
    if (rejected.length) throw new Error(rejected.join(' '));
  };

  return {
    /** Xác nhận đọc cần mạng: bác sĩ phải thấy được ngay, và bản đang đọc phải là bản mới nhất. */
    async acknowledgePlan(planId: string) {
      await request('/plans/ack', 'POST', { planId });
      await workspace.refresh();
    },

    async recordDeviceLink(entry: LinkEntry): Promise<DeviceLinkLog> {
      const log = buildDeviceLink(data(), actor(), entry, newId(), now());
      change((r) => ({ deviceLinks: [...(r.deviceLinks ?? []), { id: log.id, patientId: log.patientId, planId: log.planId, deviceId: log.deviceId, accountId: log.by, at: log.at, transport: log.transport, result: log.result, attempts: log.attempts, code: log.code ?? null }] }));
      await send('link.create', { id: log.id, planId: log.planId, deviceId: log.deviceId ?? undefined, at: log.at, transport: log.transport, result: log.result, attempts: log.attempts, code: log.code });
      return log;
    },

    async recordDeviceSession(entry: SessionEntry): Promise<boolean> {
      const session = buildDeviceSession(data(), actor(), entry);
      if (!session) return false;
      const body = {
        id: newId(), deviceId: session.deviceId, deviceSessionId: session.sessionId, woundId: session.woundId, planId: session.planId,
        startedAt: session.start, endedAt: session.endedAt, durationSec: Math.max(0, Math.round(session.durationMin * 60)),
        status: session.status, source: entry.simulated ? 'simulated' : 'device', endState: session.endState, stopCause: session.stopCause,
      };
      change((r) => ({ sessions: [...(r.sessions ?? []).filter((s) => s.deviceSessionId !== body.deviceSessionId), { ...body, patientId: entry.patientId, energyWh: null, receivedAt: null }] }));
      await send('session.create', body);
      return true;
    },

    async addReport(r: Omit<SymptomReport, 'id' | 'date' | 'handled'>) {
      await send('report.create', { id: newId(), kind: r.kind, content: r.content, painLevel: r.painLevel, woundId: r.kind === 'symptom' ? r.woundId : undefined });
    },
  };
}

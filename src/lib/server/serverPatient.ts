/**
 * Thao tác của bệnh nhân trên hồ sơ máy chủ: xác nhận đọc phác đồ, nạp máy, ghi phiên, gửi báo cáo.
 * Mọi bản ghi vào hàng đợi trên máy trước rồi mới gửi (syncQueue.ts), nên mất mạng giữa phiên điều trị không làm mất phiên.
 * Chạy được bằng node để kiểm thử.
 */
import { buildDeviceLink, buildDeviceSession, type LinkEntry, type SessionEntry } from '../patient/patientDeviceRecords.ts';
import {
  createSyncQueue,
  problemText,
  type ChangeType,
  type PushResult,
  type QueueStorage,
  type SyncProblem,
} from './syncQueue.ts';
import { reportTarget } from '../patient/patientFlow.ts';
import type { createServerWorkspace, ServerRecord } from './serverWorkspace';
import type { ServerUser } from './serverApi';
import type { AppData, DeviceLinkLog, SymptomReport } from '../types';

type Login = { url: string; user: ServerUser };
type Request = (path: string, method?: string, body?: unknown) => Promise<any>;

/** Mỗi tài khoản trên mỗi máy chủ một hàng đợi, chung với màn Máy chủ (serverCare.queueFor). */
export function patientQueue(storage: QueueStorage, request: Request) {
  const queues = new Map<string, ReturnType<typeof createSyncQueue>>();
  // Sự kiện máy đi hàng riêng: máy chủ bản cũ từ chối cả lượt gửi có loại lạ, không được để kẹt phiên và báo cáo.
  const of = ({ url, user }: Login, lane: '' | '.events' = '') => {
    const key = `plasma.sync.${url}.${user.username}${lane}`;
    let queue = queues.get(key);
    if (!queue)
      queues.set(
        key,
        (queue = createSyncQueue(
          storage,
          key,
          async (changes) => ((await request('/sync/push', 'POST', { changes })) as { results: PushResult[] }).results,
        )),
      );
    return queue;
  };
  return {
    add: (login: Login, changeId: string, type: ChangeType, data: Record<string, unknown>) =>
      of(login, type === 'event.create' ? '.events' : '').add({ changeId, type, data }),
    /** Gửi hết phần đang chờ. Mất mạng thì giữ lại, không ném lỗi. */
    flush: async (login: Login): Promise<SyncProblem[]> => {
      const problems = await of(login)
        .flush()
        .then(
          (r) => r.problems,
          () => [],
        );
      // Bệnh nhân không làm gì được với sự kiện bị từ chối nên không báo.
      await of(login, '.events')
        .flush()
        .catch(() => {});
      return problems;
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
  const change = (patch: (r: ServerRecord) => Partial<ServerRecord>) =>
    workspace.edit((records) => records.map((r) => ({ ...r, ...patch(r) })));
  /** Ghi xuống máy trước, rồi thử gửi. Trả câu báo khi máy chủ chưa đưa bản ghi này vào hồ sơ. Bản ghi khác bị từ chối thì báo ở đầu màn. */
  const send = async (type: ChangeType, body: Record<string, unknown>): Promise<string | null> => {
    const at = login();
    const changeId = newId();
    await queue.add(at, changeId, type, body);
    const problems = await queue.flush(at);
    workspace.report(problems.filter((p) => p.changeId !== changeId).map(problemText));
    const own = problems.find((p) => p.changeId === changeId);
    return own ? problemText(own) : null;
  };
  const sendOrThrow = async (type: ChangeType, body: Record<string, unknown>) => {
    const problem = await send(type, body);
    if (problem) throw new Error(problem);
  };

  /** Ghi sự kiện máy. Không bao giờ làm hỏng việc đang làm của bệnh nhân. */
  const recordEvent = async (event: {
    deviceId: string;
    kind: 'connected' | 'disconnected' | 'signal_lost' | 'device_error';
    simulated: boolean;
    at: string;
    deviceSessionId?: string;
    code?: string;
  }) => {
    try {
      const { simulated, ...rest } = event;
      const at = login();
      const id = newId();
      await queue.add(at, id, 'event.create', { id, ...rest, source: simulated ? 'simulated' : 'device' });
      await queue.flush(at);
    } catch {
      /* Sự kiện chỉ để theo dõi máy. */
    }
  };

  return {
    async recordDeviceConnection(kind: 'connect' | 'disconnect', transport: string) {
      const deviceId = data().patients.find((p) => p.id === actor()?.patientId)?.deviceId;
      if (deviceId)
        await recordEvent({
          deviceId,
          kind: kind === 'connect' ? 'connected' : 'disconnected',
          simulated: transport === 'simulated',
          at: now(),
        });
    },

    /** Xác nhận đọc cần mạng: bác sĩ phải thấy được ngay, và bản đang đọc phải là bản mới nhất. */
    async acknowledgePlan(planId: string) {
      await request('/plans/ack', 'POST', { planId });
      await workspace.refresh();
    },

    async recordDeviceLink(entry: LinkEntry): Promise<DeviceLinkLog> {
      const log = buildDeviceLink(data(), actor(), entry, newId(), now());
      change((r) => ({
        deviceLinks: [
          ...(r.deviceLinks ?? []),
          {
            id: log.id,
            patientId: log.patientId,
            planId: log.planId,
            deviceId: log.deviceId,
            accountId: log.by,
            at: log.at,
            transport: log.transport,
            result: log.result,
            attempts: log.attempts,
            code: log.code ?? null,
          },
        ],
      }));
      await sendOrThrow('link.create', {
        id: log.id,
        planId: log.planId,
        deviceId: log.deviceId ?? undefined,
        at: log.at,
        transport: log.transport,
        result: log.result,
        attempts: log.attempts,
        code: log.code,
      });
      return log;
    },

    async recordDeviceSession(entry: SessionEntry): Promise<boolean> {
      const session = buildDeviceSession(data(), actor(), entry);
      if (!session) return false;
      const body = {
        id: newId(),
        deviceId: session.deviceId,
        deviceSessionId: session.sessionId,
        woundId: session.woundId,
        planId: session.planId,
        startedAt: session.start,
        endedAt: session.endedAt,
        durationSec: Math.max(0, Math.round(session.durationMin * 60)),
        status: session.status,
        source: entry.simulated ? 'simulated' : 'device',
        endState: session.endState,
        stopCause: session.stopCause,
      };
      change((r) => ({
        sessions: [
          ...(r.sessions ?? []).filter((s) => s.deviceSessionId !== body.deviceSessionId),
          { ...body, patientId: entry.patientId, energyWh: null, receivedAt: null },
        ],
      }));
      const problem = await send('session.create', body);
      const event = { deviceId: session.deviceId, deviceSessionId: session.sessionId, simulated: !!entry.simulated };
      if (entry.outcome === 'error')
        await recordEvent({ ...event, kind: 'device_error', code: 'STA_ERROR', at: session.endedAt ?? now() });
      if (entry.outcome === 'unknown') await recordEvent({ ...event, kind: 'signal_lost', at: now() });
      if (problem) throw new Error(problem);
      return true;
    },

    /** Trả câu báo khi báo cáo đã rời màn nhập nhưng chưa vào hồ sơ. Không ném lỗi: bệnh nhân nhập lại sẽ thành hai báo cáo. */
    addReport: (r: Omit<SymptomReport, 'id' | 'date' | 'handled'>) => {
      const recordedAt = now();
      const body = {
        id: newId(),
        kind: r.kind,
        content: r.content,
        painLevel: r.painLevel,
        woundId: r.kind === 'symptom' ? r.woundId : undefined,
        planId: r.kind === 'wrong_wound' ? r.planId : undefined,
        occurredAt: r.occurredAt ?? recordedAt,
        recordedAt,
      };
      // Mất mạng thì điện thoại vẫn phải chặn ngay phác đồ vừa bị báo, không chờ máy chủ.
      if (r.kind === 'wrong_wound') {
        const target = reportTarget(data(), r);
        change((p) => ({
          reports: [
            {
              ...body,
              patientId: r.patientId,
              woundId: target.woundId,
              planKey: target.protocolId,
              createdAt: recordedAt,
              handledAt: null,
            },
            ...(p.reports ?? []),
          ],
        }));
      }
      return send('report.create', body);
    },
  };
}

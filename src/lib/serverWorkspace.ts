/**
 * Hồ sơ trên máy chủ cho các màn chính của bác sĩ. Dữ liệu chỉ nằm trong bộ nhớ khi đang đăng nhập máy chủ:
 * không ghi xuống máy, không trộn với hồ sơ lưu trên máy (store.tsx).
 * Mỗi thao tác ghi gửi lên máy chủ trước, chỉ đổi màn hình sau khi máy chủ trả kết quả. Chạy được bằng node để kiểm thử.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { vnTimestamp } from './captureRecord.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { ServerError, type ServerUser } from './serverApi.ts';
import type { LocationCode, WoundCause } from './clinicalCatalog';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { NO_IMAGE, toClinical, type ServerChildren, type ServerDevice } from './serverClinical.ts';
import type { Account, AppData, Patient, TrackingEvent, Wound, WoundStatus } from './types';

/** Phần đang nhập dở: chỉ ở bộ nhớ, đăng xuất là mất. */
export type LocalDrafts = Pick<AppData, 'evaluationDrafts' | 'planDrafts' | 'captureDrafts'>;

type Demographic = NonNullable<Patient['demographics']>[number];
type ServerSex = 'male' | 'female' | 'unknown';
type Nullable<T> = { [K in keyof T]: T[K] | null };

export interface ServerWoundRecord {
  id: string; patientId: string; code: string; location: string; locationCode: LocationCode | null; startDate: string; status: WoundStatus; version: number;
  updatedAt: string; revisitAt: string | null; closureCheck1: string | null; followUpFrom: string | null; onsetDate: string | null; onsetUnknown: boolean;
  causes: (Pick<WoundCause, 'group' | 'subtype' | 'at' | 'by'> & { confirmation: WoundCause['confirmation'] | null })[];
}
export interface ServerRecord extends ServerChildren {
  id: string; code: string; identityMode: 'full' | 'code_only'; name: string | null; birthDate: string | null; birthYear: number | null; sex: ServerSex | null; phone: string | null;
  doctorId: string; createdAt: string; version: number; archivedAt: string | null; archivedBy: string | null; archiveReason: string | null; archiveEffectiveDate: string | null;
  researchConsent: boolean | null; consentAt: string | null;
  demographics: { age: number; sex: ServerSex; date: string; by: string }[];
  tracking: (Pick<TrackingEvent, 'id' | 'kind' | 'at' | 'by' | 'reason' | 'before'> & Nullable<Required<Pick<TrackingEvent, 'woundId' | 'note' | 'effectiveDate' | 'undoOf'>>> & { byName: string })[];
  wounds: ServerWoundRecord[];
}
export type WoundCauseInput = { group: WoundCause['group']; subtype: WoundCause['subtype']; confirmation?: WoundCause['confirmation'] };
type Request = (path: string, method?: string, body?: unknown) => Promise<any>;
export interface WorkspaceClient { request: Request; image?(id: string): Promise<string | null>; current(): { url: string; user: ServerUser } | null; logout(): Promise<void> }
/** error: lần tải gần nhất lỗi, màn hình đang hiện bản tải lúc syncedAt. */
export interface ServerState {
  url: string; user: ServerUser; records: ServerRecord[]; devices: ServerDevice[]; syncedAt: number; error: string | null;
  /** Mã ảnh → data URL đã tải về. */
  files: Record<string, string>;
  drafts: LocalDrafts;
}

const SEX: Record<ServerSex, Demographic['sex']> = { male: 'Nam', female: 'Nữ', unknown: 'Chưa rõ' };
const toServerSex = (sex: Demographic['sex']) => (Object.keys(SEX) as ServerSex[]).find((k) => SEX[k] === sex)!;
/** Bỏ các trường null: kiểu của ứng dụng dùng trường trống. */
const compact = <T extends object>(row: T) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined)) as { [K in keyof T]: Exclude<T[K], null> };

function toWound({ causes, version: _version, ...row }: ServerWoundRecord): Wound {
  const all = causes.map(({ confirmation, ...c }): WoundCause => ({ ...c, ...(confirmation ? { confirmation } : {}) }));
  return { ...compact(row), ...(all.length ? { cause: all.at(-1), causeHistory: all.slice(0, -1) } : {}) } as Wound;
}

function toPatient(r: ServerRecord): Patient {
  return compact({
    id: r.id, code: r.code, identity: r.identityMode === 'code_only' ? 'code_only' as const : null, name: r.name, birthDate: r.birthDate, birthYear: r.birthYear,
    sex: r.sex === 'male' ? 'Nam' as const : r.sex === 'female' ? 'Nữ' as const : null, phone: r.phone, doctorId: r.doctorId, createdAt: vnTimestamp(Date.parse(r.createdAt)),
    researchConsent: !!r.researchConsent, consentDate: r.consentAt, archivedAt: r.archivedAt, archivedBy: r.archivedBy, archiveReason: r.archiveReason,
    archiveEffectiveDate: r.archiveEffectiveDate, demographics: r.demographics.map((d) => ({ ...d, sex: SEX[d.sex] })),
  }) as Patient;
}

/** Dựng dữ liệu cho các màn hình từ hồ sơ máy chủ. `empty` là kho trống (seed.createEmpty). */
export function toAppData({ user, records, devices, files, drafts }: Pick<ServerState, 'user' | 'records'> & Partial<Pick<ServerState, 'devices' | 'files' | 'drafts'>>, empty: AppData): AppData {
  const names = new Map(records.flatMap((r) => r.tracking.map((e) => [e.by, e.byName] as const)));
  names.set(user.id, user.name);
  const clinical = toClinical(records, devices ?? [], files ?? {});
  return {
    ...empty,
    ...clinical,
    ...drafts,
    accounts: [...names].map(([id, name]): Account => ({ id, name, role: 'doctor', username: id === user.id ? user.username : '', locked: false })),
    patients: records.map((r) => ({ ...toPatient(r), ...(clinical.holders.has(r.id) ? { deviceId: clinical.holders.get(r.id) } : {}) })),
    wounds: records.flatMap((r) => r.wounds.map(toWound)),
    trackingEvents: records.flatMap((r) => r.tracking.map(({ byName: _byName, ...e }) => ({ ...compact(e), patientId: r.id }) as TrackingEvent)),
  };
}

export function createServerWorkspace(client: WorkspaceClient, newId: () => string) {
  let state: ServerState | null = null;
  const listeners = new Set<() => void>();
  const set = (next: ServerState | null) => { state = next; listeners.forEach((f) => f()); };

  /**
   * Một lần mở hồ sơ. Trạng thái đổi liên tục (ảnh tải xong, nháp sửa), nên kết quả về muộn được đối chiếu với phiên này, không với `state`.
   * pending: mất phản hồi rồi bấm lại cùng nội dung thì dùng lại mã đã sinh, máy chủ không tạo bản ghi thứ hai.
   */
  type Session = { pending: Map<string, string> };
  let session: Session | null = null;
  let closes = 0;
  const closed = () => new ServerError('Phiên máy chủ đã đóng. Mở lại hồ sơ rồi thử lại.');
  const assertOpen = (at: Session) => { if (session !== at) throw closed(); };
  /** Ghép vào trạng thái mới nhất của đúng phiên. Phiên đã đóng thì bỏ. */
  const merge = (at: Session, change: (now: ServerState) => Partial<ServerState>) => { if (state && session === at) set({ ...state, ...change(state) }); };

  // Lần lượt từng yêu cầu: bản tải bắt đầu trước một lần ghi không đè lên kết quả của lần ghi đó.
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const job = tail.then(work);
    tail = job.catch(() => undefined);
    return job;
  };

  /** Tải tệp ảnh chưa có, không chặn thao tác khác. Ảnh lỗi thì thử lại ở lần tải sau. */
  const fetchFiles = async (at: Session) => {
    if (!state || !client.image) return;
    const { files, records } = state;
    const missing = records.flatMap((r) => r.images ?? []).map((i) => i.id).filter((id) => !files[id]);
    for (let i = 0; i < missing.length && session === at; i += 4) {
      const got = await Promise.all(missing.slice(i, i + 4).map(async (id) => [id, await client.image!(id).then((url) => url ?? NO_IMAGE).catch(() => null)] as const));
      merge(at, (now) => ({ files: { ...now.files, ...Object.fromEntries(got.filter(([, url]) => url)) as Record<string, string> } }));
    }
  };

  const fetchAll = async () => {
    const [records, devices] = await Promise.all([client.request('/patients/mine'), client.request('/devices')]);
    return { records: records as ServerRecord[], devices: (devices ?? []) as ServerDevice[] };
  };
  const load = async (at: Session) => {
    if (session !== at) return;
    try {
      const got = await fetchAll();
      // Chỉ thay phần lấy từ máy chủ: nháp và ảnh có thể đã đổi trong lúc chờ.
      merge(at, () => ({ ...got, syncedAt: Date.now(), error: null }));
      void fetchFiles(at);
    } catch (e) {
      merge(at, () => ({ error: client.current() ? (e as Error).message : 'Phiên đăng nhập máy chủ đã hết. Đăng xuất rồi đăng nhập lại.' }));
    }
  };
  /** Việc đang đợi của phiên đã đóng không chạy: máy chủ có thể đã nhận phiên của tài khoản khác. */
  const write = <T>(work: (at: Session) => Promise<T>): Promise<T> => {
    const at = session;
    return serial(async () => {
      if (!at) throw new ServerError('Cần đăng nhập máy chủ.');
      assertOpen(at);
      try { return await work(at); } catch (e) {
        // Người khác đã sửa, hoặc quyền đã đổi: tải bản mới để lần thử sau dùng đúng phiên bản.
        if (e instanceof ServerError && [403, 404, 409].includes(e.status)) await load(at);
        throw e;
      }
    });
  };
  const put = (at: Session, record: ServerRecord) => merge(at, ({ records }) => ({
    records: records.some((r) => r.id === record.id) ? records.map((r) => (r.id === record.id ? record : r)) : [...records, record],
  }));
  const putWound = (at: Session, wound: ServerWoundRecord) => merge(at, ({ records }) => ({
    records: records.map((r) => (r.id !== wound.patientId ? r
      : { ...r, wounds: [...r.wounds.filter((w) => w.id !== wound.id), wound].sort((a, b) => a.code.localeCompare(b.code)) })),
  }));
  const versionOf = (woundId: string) => {
    const wound = state?.records.flatMap((r) => r.wounds).find((w) => w.id === woundId);
    if (!wound) throw new ServerError('Không tìm thấy vết thương.');
    return wound.version;
  };

  /** Các bước gửi của một thao tác. Phiên đóng giữa chừng thì bước sau không gửi. */
  const requests = (at: Session) => {
    const request: Request = async (...args) => { assertOpen(at); return client.request(...args); };
    const create = async <T>(path: string, body: object): Promise<T> => {
      const key = path + JSON.stringify(body);
      if (!at.pending.has(key)) at.pending.set(key, newId());
      const made = await request(path, 'POST', { ...body, id: at.pending.get(key) });
      at.pending.delete(key);
      return made;
    };
    return { request, create };
  };
  const record = (path: string, body: object) => write(async (at) => put(at, await client.request(path, 'POST', body)));

  return {
    subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; },
    state: () => state,
    /** Mở hồ sơ của tài khoản vừa đăng nhập. Lỗi thì ném, không đổi màn hình. */
    open: () => {
      const at = closes;
      return serial(async () => {
        const login = client.current();
        if (login?.user.role !== 'doctor') throw new ServerError('Chỉ mở được hồ sơ bằng tài khoản bác sĩ.');
        const got = await fetchAll();
        const now = client.current();
        if (closes !== at || now?.url !== login.url || now.user.id !== login.user.id) throw closed();
        // Hết phiên rồi đăng nhập lại đúng tài khoản khi hồ sơ còn mở: vẫn là phiên làm việc đó, giữ nháp và ảnh.
        const same = session && state?.url === login.url && state.user.id === login.user.id;
        if (!session || !same) session = { pending: new Map() };
        set({ ...login, ...got, syncedAt: Date.now(), error: null, files: same ? state!.files : {}, drafts: same ? state!.drafts : {} });
        void fetchFiles(session);
      });
    },
    refresh: () => { const at = session; return serial(async () => { if (at) await load(at); }); },
    close: () => {
      closes++;
      session = null;
      // Lần đăng nhập sau không phải đợi yêu cầu còn treo của phiên này.
      tail = Promise.resolve();
      set(null);
      void client.logout();
    },

    /** Đổi phần nhập dở trong bộ nhớ. */
    setDrafts: (drafts: LocalDrafts) => { if (session) merge(session, (now) => ({ drafts: { ...now.drafts, ...drafts } })); },
    /** Đổi dựa trên nháp mới nhất. */
    editDrafts: (change: (drafts: LocalDrafts) => LocalDrafts) => { if (session) merge(session, (now) => ({ drafts: { ...now.drafts, ...change(now.drafts) } })); },
    /**
     * Một thao tác gồm một hay nhiều lần ghi, xong thì tải lại. `create` gửi lại cùng nội dung không tạo bản thứ hai.
     * done: dọn nháp sau khi mọi lần ghi thành công, tính trên nháp mới nhất. Lưu lỗi thì nháp còn nguyên.
     */
    send: <T>(work: (api: ReturnType<typeof requests>) => Promise<T>, done?: (drafts: LocalDrafts) => LocalDrafts) => write(async (at) => {
      try {
        const result = await work(requests(at));
        if (done) merge(at, ({ drafts }) => ({ drafts: { ...drafts, ...done(drafts) } }));
        return result;
      } finally { await load(at); }
    }),

    createPatient: (age: number, sex: Demographic['sex']) => write(async (at) => {
      const made = await requests(at).create<ServerRecord>('/patients', { identityMode: 'code_only', age, demographicSex: toServerSex(sex) });
      put(at, made);
      return made.id;
    }),
    recordDemographics: (id: string, age: number, sex: Demographic['sex']) => record(`/patients/${id}/demographics`, { age, sex: toServerSex(sex) }),
    archive: (id: string, reason: string, effectiveDate: string) => record(`/patients/${id}/archive`, { reason, effectiveDate }),
    restore: (id: string, reason: string) => record(`/patients/${id}/restore`, { reason }),
    endWound: (id: string, reason: string, note?: string) => record(`/wounds/${id}/end`, { reason, note }),
    reopenWound: (id: string, reason: string) => record(`/wounds/${id}/reopen`, { reason }),

    addWound: (patientId: string, input: { location: string; locationCode?: LocationCode; cause?: WoundCauseInput; onsetDate?: string; onsetUnknown?: boolean }) => write(async (at) => {
      const wound = await requests(at).create<ServerWoundRecord>(`/patients/${patientId}/wounds`, input);
      putWound(at, wound);
      return toWound(wound);
    }),
    updateWound: (id: string, input: { location?: string; locationCode?: LocationCode; revisit?: boolean }) => write(async (at) =>
      putWound(at, await client.request(`/wounds/${id}`, 'PATCH', { version: versionOf(id), ...input }))),
    /** onset: undefined là giữ nguyên ngày xuất hiện, null là không rõ. */
    setCause: (id: string, cause: WoundCauseInput, onset?: string | null) => write(async (at) =>
      putWound(at, await client.request(`/wounds/${id}/causes`, 'POST', {
        version: versionOf(id), cause, ...(onset === undefined ? {} : onset ? { onsetDate: onset } : { onsetUnknown: true }),
      }))),
  };
}

/** Các màn đã đọc và ghi hồ sơ máy chủ. Màn khác báo chưa nối, để dữ liệu nhập vào không nằm lại trên máy mà người dùng tưởng đã gửi. */
const SERVER_ROUTES = new Set([
  'index', '+not-found', 'doctor', 'patients/[id]', 'patient-info', 'wounds/[id]', 'wound-new/[patientId]', 'wound-edit/[id]', 'wound-cause/[id]',
  'server', 'notifications', 'help', 'terms', 'compliance',
  // Ảnh và chụp ảnh
  'capture', 'guided-capture', 'new-capture', 'images/[id]', 'compare/[woundId]', 'measurements/[id]', 'visits/[visitKey]',
  'wound-history/[woundId]/index', 'wound-history/[woundId]/anh/[imageId]', 'wound-history/[woundId]/ban-ghi/[recordId]', 'wound-history/[woundId]/dot-dieu-tri',
  // Phiếu đánh giá
  'evaluate/[woundId]', 'evaluations/[id]', 'new-evaluation/[woundId]', 'wound-assessments/[woundId]',
  // Phác đồ và thiết bị
  'plan/[patientId]', 'plan-detail/[protocolId]', 'devices/index', 'devices/[id]',
]);
export const serverRouteReady = (name: string) => SERVER_ROUTES.has(name);

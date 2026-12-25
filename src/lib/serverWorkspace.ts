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

  // Lần lượt từng yêu cầu: bản tải bắt đầu trước một lần ghi không đè lên kết quả của lần ghi đó.
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const job = tail.then(work);
    tail = job.catch(() => undefined);
    return job;
  };

  /** Tải tệp ảnh chưa có, không chặn thao tác khác. Ảnh lỗi thì thử lại ở lần tải sau. */
  const fetchFiles = async () => {
    const opened = state;
    if (!opened || !client.image) return;
    const missing = opened.records.flatMap((r) => r.images ?? []).map((i) => i.id).filter((id) => !opened.files[id]);
    for (let i = 0; i < missing.length; i += 4) {
      const got = await Promise.all(missing.slice(i, i + 4).map(async (id) => [id, await client.image!(id).then((url) => url ?? NO_IMAGE).catch(() => null)] as const));
      if (!state || state.user.id !== opened.user.id) return;
      set({ ...state, files: { ...state.files, ...Object.fromEntries(got.filter(([, url]) => url)) as Record<string, string> } });
    }
  };

  const fetchAll = async () => {
    const [records, devices] = await Promise.all([client.request('/patients/mine'), client.request('/devices')]);
    return { records: records as ServerRecord[], devices: (devices ?? []) as ServerDevice[] };
  };
  const load = async (opened: ServerState | null) => {
    try {
      const got = await fetchAll();
      // Trong lúc chờ có thể nháp hoặc ảnh đã đổi: chỉ thay phần lấy từ máy chủ.
      if (state && state.user.id === opened!.user.id) { set({ ...state, ...got, syncedAt: Date.now(), error: null }); void fetchFiles(); }
    } catch (e) {
      if (state === opened) set({ ...opened!, error: client.current() ? (e as Error).message : 'Phiên đăng nhập máy chủ đã hết. Đăng xuất rồi đăng nhập lại.' });
    }
  };
  const write = <T>(work: (current: ServerState) => Promise<T>): Promise<T> => serial(async () => {
    const opened = state;
    if (!opened) throw new ServerError('Cần đăng nhập máy chủ.');
    try { return await work(opened); } catch (e) {
      // Người khác đã sửa, hoặc quyền đã đổi: tải bản mới để lần thử sau dùng đúng phiên bản.
      if (e instanceof ServerError && [403, 404, 409].includes(e.status)) await load(opened);
      throw e;
    }
  });
  /** Bỏ kết quả nếu đã đăng xuất trong lúc chờ. */
  const put = (opened: ServerState, record: ServerRecord) => {
    if (state !== opened) return;
    const known = opened.records.some((r) => r.id === record.id);
    set({ ...opened, records: known ? opened.records.map((r) => (r.id === record.id ? record : r)) : [...opened.records, record] });
  };
  const putWound = (opened: ServerState, wound: ServerWoundRecord) => {
    const record = opened.records.find((r) => r.id === wound.patientId);
    if (record) put(opened, { ...record, wounds: [...record.wounds.filter((w) => w.id !== wound.id), wound].sort((a, b) => a.code.localeCompare(b.code)) });
  };
  const versionOf = (opened: ServerState, woundId: string) => {
    const wound = opened.records.flatMap((r) => r.wounds).find((w) => w.id === woundId);
    if (!wound) throw new ServerError('Không tìm thấy vết thương.');
    return wound.version;
  };

  // Mất phản hồi rồi bấm lại cùng nội dung: dùng lại mã đã sinh để máy chủ không tạo bản ghi thứ hai.
  const pending = new Map<string, string>();
  const create = async <T>(path: string, body: object): Promise<T> => {
    const key = path + JSON.stringify(body);
    if (!pending.has(key)) pending.set(key, newId());
    const made = await client.request(path, 'POST', { ...body, id: pending.get(key) });
    pending.delete(key);
    return made;
  };
  const record = (path: string, body: object) => write(async (opened) => put(opened, await client.request(path, 'POST', body)));

  return {
    subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; },
    state: () => state,
    /** Mở hồ sơ của tài khoản vừa đăng nhập. Lỗi thì ném, không đổi màn hình. */
    open: () => serial(async () => {
      const session = client.current();
      if (session?.user.role !== 'doctor') throw new ServerError('Chỉ mở được hồ sơ bằng tài khoản bác sĩ.');
      const got = await fetchAll();
      pending.clear();
      set({ ...session, ...got, syncedAt: Date.now(), error: null, files: {}, drafts: {} });
      void fetchFiles();
    }),
    refresh: () => serial(async () => { if (state) await load(state); }),
    close: () => { set(null); pending.clear(); void client.logout(); },

    /** Đổi phần nhập dở trong bộ nhớ. */
    setDrafts: (drafts: LocalDrafts) => { if (state) set({ ...state, drafts: { ...state.drafts, ...drafts } }); },
    /** Một thao tác gồm một hay nhiều lần ghi, xong thì tải lại. `create` gửi lại cùng nội dung không tạo bản thứ hai. */
    send: <T>(work: (api: { request: Request; create: typeof create }) => Promise<T>) => write(async (opened) => {
      try { return await work({ request: client.request, create }); } finally { await load(opened); }
    }),

    createPatient: (age: number, sex: Demographic['sex']) => write(async (opened) => {
      const made = await create<ServerRecord>('/patients', { identityMode: 'code_only', age, demographicSex: toServerSex(sex) });
      put(opened, made);
      return made.id;
    }),
    recordDemographics: (id: string, age: number, sex: Demographic['sex']) => record(`/patients/${id}/demographics`, { age, sex: toServerSex(sex) }),
    archive: (id: string, reason: string, effectiveDate: string) => record(`/patients/${id}/archive`, { reason, effectiveDate }),
    restore: (id: string, reason: string) => record(`/patients/${id}/restore`, { reason }),
    endWound: (id: string, reason: string, note?: string) => record(`/wounds/${id}/end`, { reason, note }),
    reopenWound: (id: string, reason: string) => record(`/wounds/${id}/reopen`, { reason }),

    addWound: (patientId: string, input: { location: string; locationCode?: LocationCode; cause?: WoundCauseInput; onsetDate?: string; onsetUnknown?: boolean }) => write(async (opened) => {
      const wound = await create<ServerWoundRecord>(`/patients/${patientId}/wounds`, input);
      putWound(opened, wound);
      return toWound(wound);
    }),
    updateWound: (id: string, input: { location?: string; locationCode?: LocationCode; revisit?: boolean }) => write(async (opened) =>
      putWound(opened, await client.request(`/wounds/${id}`, 'PATCH', { version: versionOf(opened, id), ...input }))),
    /** onset: undefined là giữ nguyên ngày xuất hiện, null là không rõ. */
    setCause: (id: string, cause: WoundCauseInput, onset?: string | null) => write(async (opened) =>
      putWound(opened, await client.request(`/wounds/${id}/causes`, 'POST', {
        version: versionOf(opened, id), cause, ...(onset === undefined ? {} : onset ? { onsetDate: onset } : { onsetUnknown: true }),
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

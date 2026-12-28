/**
 * Hồ sơ trên máy chủ cho các màn chính của bác sĩ. Dữ liệu chỉ nằm trong bộ nhớ khi đang đăng nhập máy chủ:
 * không ghi xuống máy (trừ nháp chưa gửi xong, xem draftShelf.ts), không trộn với hồ sơ lưu trên máy (store.tsx).
 * Mở ứng dụng chỉ tải bản gọn của mọi hồ sơ (danh sách, trang chủ). Mở hồ sơ nào thì tải đủ hồ sơ đó (hold), ghi xong chỉ tải lại hồ sơ vừa sửa.
 * Mỗi thao tác ghi gửi lên máy chủ trước, chỉ đổi màn hình sau khi máy chủ trả kết quả. Chạy được bằng node để kiểm thử.
 */
import { vnTimestamp } from '../capture/captureRecord.ts';
import { ServerError, type ServerUser } from './serverApi.ts';
import {
  createDraftSync,
  NO_IMAGE,
  memoryFiles,
  type DraftFiles,
  type DraftKind,
  type DraftSyncMap,
  type LocalDrafts,
} from '../capture/draftSync.ts';
import { problemText, type SyncProblem } from './syncQueue.ts';
import type { DraftShelf } from '../capture/draftShelf';
import type { LocationCode, WoundCause } from '../assessment/clinicalCatalog';
import { toClinical, type ServerChildren, type ServerDevice } from './serverClinical.ts';
import type { Account, AppData, CaptureSetDraft, Patient, TrackingEvent, Wound, WoundStatus } from '../types';

export type { LocalDrafts };

type Demographic = NonNullable<Patient['demographics']>[number];
type ServerSex = 'male' | 'female' | 'unknown';
type Nullable<T> = { [K in keyof T]: T[K] | null };

export interface ServerWoundRecord {
  id: string;
  patientId: string;
  code: string;
  location: string;
  locationCode: LocationCode | null;
  startDate: string;
  status: WoundStatus;
  version: number;
  updatedAt: string;
  revisitAt: string | null;
  revisitDate: string | null;
  closureCheck1: string | null;
  followUpFrom: string | null;
  onsetDate: string | null;
  onsetUnknown: boolean;
  causes: (Pick<WoundCause, 'group' | 'subtype' | 'at' | 'by'> & { confirmation: WoundCause['confirmation'] | null })[];
}
export interface ServerRecord extends ServerChildren {
  id: string;
  code: string;
  researchCode?: string | null;
  identityMode: 'full' | 'code_only';
  name: string | null;
  birthDate: string | null;
  birthYear: number | null;
  sex: ServerSex | null;
  phone: string | null;
  doctorId: string;
  createdAt: string;
  version: number;
  archivedAt: string | null;
  archivedBy: string | null;
  archiveReason: string | null;
  archiveEffectiveDate: string | null;
  researchConsent: boolean | null;
  consentAt: string | null;
  demographics: { age: number; sex: ServerSex; date: string; by: string }[];
  tracking: (Pick<TrackingEvent, 'id' | 'kind' | 'at' | 'by' | 'reason' | 'before'> &
    Nullable<Required<Pick<TrackingEvent, 'woundId' | 'note' | 'effectiveDate' | 'undoOf'>>> & { byName: string })[];
  wounds: ServerWoundRecord[];
  /** Bản gọn cho danh sách: thiếu viền, vùng mô, nội dung phiếu, phiên cũ. Không tính, sửa hay gửi dựa trên bản này. */
  summary?: true;
}
export type WoundCauseInput = {
  group: WoundCause['group'];
  subtype: WoundCause['subtype'];
  confirmation?: WoundCause['confirmation'];
};
type Request = (path: string, method?: string, body?: unknown) => Promise<any>;
export interface WorkspaceClient {
  request: Request;
  image?(id: string, thumb?: boolean): Promise<string | null>;
  file?(path: string): Promise<string | null>;
  current(): { url: string; user: ServerUser } | null;
  logout(): Promise<void>;
}
/** error: lần tải gần nhất lỗi, màn hình đang hiện bản tải lúc syncedAt. */
export interface ServerState {
  url: string;
  user: ServerUser;
  records: ServerRecord[];
  devices: ServerDevice[];
  syncedAt: number;
  error: string | null;
  /** Bản ghi của bệnh nhân mà máy chủ chưa đưa vào hồ sơ. Còn hiện tới khi người dùng đóng. */
  notice?: string | null;
  /** Mã ảnh → data URL của ảnh gốc đã tải về. */
  files: Record<string, string>;
  /** Mã ảnh → ảnh thu nhỏ. Chỉ để xem: phân tích và đo luôn dùng ảnh gốc. */
  thumbs: Record<string, string>;
  /** Phần đang nhập dở. Máy chủ giữ bản sao, tình trạng từng nháp ở draftSync (draftSync.ts). */
  drafts: LocalDrafts;
  draftSync: DraftSyncMap;
}

const SEX: Record<ServerSex, Demographic['sex']> = { male: 'Nam', female: 'Nữ', unknown: 'Chưa rõ' };
const toServerSex = (sex: Demographic['sex']) => (Object.keys(SEX) as ServerSex[]).find((k) => SEX[k] === sex)!;
/** Bỏ các trường null: kiểu của ứng dụng dùng trường trống. */
const compact = <T extends object>(row: T) =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined)) as {
    [K in keyof T]: Exclude<T[K], null>;
  };

function toWound({ causes, version: _version, ...row }: ServerWoundRecord): Wound {
  const all = causes.map(({ confirmation, ...c }): WoundCause => ({ ...c, ...(confirmation ? { confirmation } : {}) }));
  return { ...compact(row), ...(all.length ? { cause: all.at(-1), causeHistory: all.slice(0, -1) } : {}) } as Wound;
}

function toPatient(r: ServerRecord): Patient {
  return compact({
    id: r.id,
    code: r.code,
    researchCode: r.researchCode,
    identity: r.identityMode === 'code_only' ? ('code_only' as const) : null,
    name: r.name,
    birthDate: r.birthDate,
    birthYear: r.birthYear,
    sex: r.sex === 'male' ? ('Nam' as const) : r.sex === 'female' ? ('Nữ' as const) : null,
    phone: r.phone,
    doctorId: r.doctorId,
    createdAt: vnTimestamp(Date.parse(r.createdAt)),
    researchConsent: !!r.researchConsent,
    consentDate: r.consentAt,
    archivedAt: r.archivedAt,
    archivedBy: r.archivedBy,
    archiveReason: r.archiveReason,
    archiveEffectiveDate: r.archiveEffectiveDate,
    demographics: r.demographics.map((d) => ({ ...d, sex: SEX[d.sex] })),
  }) as Patient;
}

/** Dựng dữ liệu cho các màn hình từ hồ sơ máy chủ. `empty` là kho trống (seed.createEmpty). */
export function toAppData(
  {
    user,
    records,
    devices,
    files,
    thumbs,
    drafts,
  }: Pick<ServerState, 'user' | 'records'> & Partial<Pick<ServerState, 'devices' | 'files' | 'thumbs' | 'drafts'>>,
  empty: AppData,
): AppData {
  const patient = user.role === 'patient';
  const names = new Map(records.flatMap((r) => r.tracking.map((e) => [e.by, e.byName] as const)));
  names.set(user.id, user.name);
  const clinical = toClinical(records, devices ?? [], files ?? {}, thumbs);
  return {
    ...empty,
    ...clinical,
    ...drafts,
    // Bệnh nhân: một tài khoản gắn hồ sơ của mình. Đã đăng nhập máy chủ thì không đi lại phần hướng dẫn lần đầu.
    accounts: patient
      ? [
          {
            id: user.id,
            name: records[0]?.name ?? user.name,
            role: 'patient',
            username: user.username,
            locked: false,
            patientId: records[0]?.id,
            onboardingDoneAt: records[0]?.createdAt,
          },
        ]
      : [...names].map(([id, name]): Account => ({
          id,
          name,
          role: 'doctor',
          username: id === user.id ? user.username : '',
          locked: false,
        })),
    patients: records.map((r) => ({
      ...toPatient(r),
      ...(clinical.holders.has(r.id) ? { deviceId: clinical.holders.get(r.id) } : {}),
    })),
    wounds: records.flatMap((r) => r.wounds.map(toWound)),
    trackingEvents: records.flatMap((r) =>
      r.tracking.map(({ byName: _byName, ...e }) => ({ ...compact(e), patientId: r.id }) as TrackingEvent),
    ),
  };
}

/** Số hồ sơ đầy đủ giữ trong bộ nhớ, ngoài các hồ sơ đang mở trên màn hình. */
const KEEP_RECORDS = 8;
/** Vừa tải xong thì màn vừa mở không tải lại lần nữa. */
const FRESH_MS = 3000;

/** Thêm câu mới vào phần đang báo, không lặp câu đã có. */
const noticeOf = (now: Pick<ServerState, 'notice'> | null, texts: string[]) =>
  [...new Set([...(now?.notice?.split('\n') ?? []), ...texts])].join('\n') || null;

export function createServerWorkspace(
  client: WorkspaceClient,
  newId: () => string,
  {
    draftFiles = memoryFiles,
    draftShelf,
    retryMs,
    flush,
  }: {
    draftFiles?: DraftFiles;
    draftShelf?: DraftShelf;
    retryMs?: number;
    /** Gửi các bản ghi bệnh nhân còn chờ, trước khi tải. Trả các bản ghi máy chủ từ chối. */
    flush?: (login: { url: string; user: ServerUser }) => Promise<SyncProblem[]>;
  } = {},
) {
  let state: ServerState | null = null;
  const listeners = new Set<() => void>();
  const set = (next: ServerState | null) => {
    state = next;
    listeners.forEach((f) => f());
  };

  /**
   * Một lần mở hồ sơ. Trạng thái đổi liên tục (ảnh tải xong, nháp sửa), nên kết quả về muộn được đối chiếu với phiên này, không với `state`.
   * pending: mất phản hồi rồi bấm lại cùng nội dung thì dùng lại mã đã sinh, máy chủ không tạo bản ghi thứ hai.
   */
  type PhotoJob = { key: string; id: string; thumb: boolean };
  type Session = {
    pending: Map<string, string>;
    sync: ReturnType<typeof createDraftSync>;
    over: boolean;
    /** Hồ sơ đang mở trên màn hình → số màn đang giữ. */
    held: Map<string, number>;
    /** Hồ sơ đã tải đủ, mới dùng nhất ở cuối, kèm lúc tải. */
    full: Map<string, number>;
    /** Hồ sơ mà lần tải riêng gần nhất bị lỗi. */
    failedRecord: string | null;
    photos: { queue: PhotoJob[]; asked: Set<string>; failed: PhotoJob[]; running: boolean };
  };
  let session: Session | null = null;
  let closes = 0;
  const closed = () => new ServerError('Đã ngắt với máy chủ. Mở lại hồ sơ rồi thử lại.');
  const assertOpen = (at: Session) => {
    if (session !== at) throw closed();
  };
  /** Ghép vào trạng thái mới nhất của đúng phiên. Phiên đã đóng thì bỏ. */
  const merge = (at: Session, change: (now: ServerState) => Partial<ServerState>) => {
    if (state && session === at) set({ ...state, ...change(state) });
  };

  const newSession = (login: { url: string; user: ServerUser }): Session => {
    const at: Session = {
      pending: new Map(),
      over: false,
      held: new Map(),
      full: new Map(),
      failedRecord: null,
      photos: { queue: [], asked: new Set(), failed: [], running: false },
      sync: createDraftSync({
        request: async (...args) => {
          if (at.over) throw closed();
          return client.request(...args);
        },
        file:
          client.file &&
          (async (path) => {
            if (at.over || !client.current()) throw closed();
            return client.file!(path);
          }),
        files: draftFiles,
        shelf: draftShelf && { at: draftShelf, owner: `${login.url}|${login.user.id}` },
        newId,
        retryMs,
        get: () => (session === at ? state : null),
        set: (change) => merge(at, () => change),
      }),
    };
    return at;
  };
  const end = (at: Session | null) => {
    if (at) {
      at.over = true;
      at.sync.stop();
    }
  };

  // Lần lượt từng yêu cầu: bản tải bắt đầu trước một lần ghi không đè lên kết quả của lần ghi đó.
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const job = tail.then(work);
    tail = job.catch(() => undefined);
    return job;
  };

  /** Tải các ảnh màn hình đang cần, bốn ảnh một lượt, không chặn thao tác khác. Ảnh lỗi thì thử lại sau lần tải hồ sơ kế tiếp. */
  const runPhotos = async (at: Session) => {
    const { photos } = at;
    if (photos.running) return;
    photos.running = true;
    while (photos.queue.length && session === at) {
      const jobs = photos.queue.splice(0, 4);
      const got = await Promise.all(
        jobs.map((job) =>
          client.image!(job.id, job.thumb)
            .then((url) => url ?? NO_IMAGE)
            .catch(() => null),
        ),
      );
      const loaded = { files: {} as Record<string, string>, thumbs: {} as Record<string, string> };
      jobs.forEach((job, i) => {
        const url = got[i];
        photos.asked.delete(job.key);
        if (url) loaded[job.thumb ? 'thumbs' : 'files'][job.id] = url;
        else photos.failed.push(job);
      });
      merge(at, (now) => ({ files: { ...now.files, ...loaded.files }, thumbs: { ...now.thumbs, ...loaded.thumbs } }));
    }
    photos.running = false;
  };
  const askPhoto = (at: Session, id: string, thumb: boolean) => {
    const key = `${thumb}:${id}`;
    if (!client.image || !state || at.photos.asked.has(key) || (thumb ? state.thumbs : state.files)[id]) return;
    at.photos.asked.add(key);
    // Ảnh gốc là ảnh đang được xem: tải trước các ảnh thu nhỏ còn chờ.
    if (thumb) at.photos.queue.push({ key, id, thumb });
    else at.photos.queue.unshift({ key, id, thumb });
    void runPhotos(at);
  };
  const retryPhotos = (at: Session) => at.photos.failed.splice(0).forEach((job) => askPhoto(at, job.id, job.thumb));

  /** Hồ sơ tải đủ lần này: đang mở, hoặc vừa mở gần đây. */
  const wanted = (at: Session | null) => (at ? [...new Set([...at.full.keys(), ...at.held.keys()])] : []);
  const fetchRecord = (id: string): Promise<ServerRecord> => client.request(`/patients/${id}/record`);
  const fetchAll = async (open: string[] = []) => {
    const login = client.current();
    const patient = login?.user.role === 'patient';
    // Gửi phần đang chờ trước, để bản tải về đã có nó. Mất mạng thì hàng đợi giữ nguyên và việc tải cũng báo lỗi.
    const problems = patient && flush ? (await flush(login!)).map(problemText) : [];
    const [records, devices, ...full] = await Promise.all([
      client.request(patient ? '/patients/me' : '/patients/mine?view=summary'),
      client.request('/devices'),
      // Hồ sơ không còn trên máy chủ thì danh sách cũng không còn, không chặn việc tải.
      ...open.map((id) =>
        fetchRecord(id).catch((e) => {
          if (e instanceof ServerError && [403, 404].includes(e.status)) return null;
          throw e;
        }),
      ),
    ]);
    const opened = new Map((full as (ServerRecord | null)[]).flatMap((r) => (r ? [[r.id, r] as const] : [])));
    return {
      records: (patient ? [records] : (records as ServerRecord[]).map((r) => opened.get(r.id) ?? r)) as ServerRecord[],
      devices: (devices ?? []) as ServerDevice[],
      problems,
    };
  };
  /** Ghi nhận lúc tải của các hồ sơ đầy đủ. Hồ sơ mở sau cùng ở cuối. */
  const markFull = (at: Session, ids: string[]) =>
    ids.forEach((id) => {
      at.full.delete(id);
      at.full.set(id, Date.now());
    });
  const settle = (at: Session, records: ServerRecord[], asked: string[]) => {
    const full = new Set(records.filter((r) => !r.summary).map((r) => r.id));
    for (const id of at.full.keys()) if (!full.has(id)) at.full.delete(id);
    for (const id of asked) if (full.has(id)) at.full.set(id, Date.now());
  };
  const failure = (e: unknown) =>
    client.current() ? (e as Error).message : 'Đã hết thời gian đăng nhập. Đăng xuất rồi đăng nhập lại.';
  const load = async (at: Session) => {
    if (session !== at) return;
    const open = wanted(at);
    try {
      const { problems, ...got } = await fetchAll(open);
      // Chỉ thay phần lấy từ máy chủ: nháp và ảnh có thể đã đổi trong lúc chờ.
      merge(at, (now) => ({ ...got, syncedAt: Date.now(), error: null, notice: noticeOf(now, problems) }));
      at.failedRecord = null;
      settle(at, got.records, open);
      retryPhotos(at);
    } catch (e) {
      merge(at, () => ({ error: failure(e) }));
    }
  };
  /** Bỏ hồ sơ đầy đủ lâu không dùng. Bản gọn của nó lấy lại ở lần tải danh sách; tới lúc đó giữ bản đang có, chỉ bỏ ảnh gốc. */
  const trim = (at: Session) => {
    const idle = [...at.full.keys()].filter((id) => !at.held.has(id));
    const drop = new Set(idle.slice(0, Math.max(0, at.full.size - KEEP_RECORDS)));
    if (!drop.size) return;
    drop.forEach((id) => at.full.delete(id));
    merge(at, ({ records, files }) => {
      const gone = new Set(records.filter((r) => drop.has(r.id)).flatMap((r) => (r.images ?? []).map((i) => i.id)));
      return { files: Object.fromEntries(Object.entries(files).filter(([id]) => !gone.has(id))) };
    });
  };
  /** Tải đủ một hồ sơ và danh sách máy. Lỗi thì ném. */
  const loadRecord = async (at: Session, id: string) => {
    const [record, devices] = await Promise.all([fetchRecord(id), client.request('/devices')]);
    if (session !== at) throw closed();
    put(at, record);
    merge(at, (now) => ({
      devices: (devices ?? []) as ServerDevice[],
      ...(at.failedRecord === id ? { error: null } : { error: now.error }),
    }));
    if (at.failedRecord === id) at.failedRecord = null;
    markFull(at, [id]);
    trim(at);
    retryPhotos(at);
  };
  /** Tải lại sau khi ghi: chỉ hồ sơ vừa sửa. Bệnh nhân và thao tác không gắn hồ sơ thì tải lại như lúc mở. */
  const reload = async (at: Session, id?: string) => {
    if (!id || state?.user.role === 'patient') return load(at);
    if (session !== at) return;
    try {
      await loadRecord(at, id);
    } catch (e) {
      at.failedRecord = id;
      merge(at, () => ({ error: failure(e) }));
    }
  };
  /** Việc đang đợi của phiên đã đóng không chạy: máy chủ có thể đã nhận phiên của tài khoản khác. */
  const write = <T>(work: (at: Session) => Promise<T>, patientId?: string): Promise<T> => {
    const at = session;
    return serial(async () => {
      if (!at) throw new ServerError('Cần đăng nhập máy chủ.');
      assertOpen(at);
      try {
        return await work(at);
      } catch (e) {
        // Người khác đã sửa, hoặc quyền đã đổi: tải bản mới để lần thử sau dùng đúng phiên bản.
        if (e instanceof ServerError && [403, 404, 409].includes(e.status)) await reload(at, patientId);
        throw e;
      }
    });
  };
  /** Trả lời của lần ghi hồ sơ không kèm ảnh, phiếu, phác đồ: giữ phần đang có. */
  const put = (at: Session, record: ServerRecord) =>
    merge(at, ({ records }) => ({
      records: records.some((r) => r.id === record.id)
        ? records.map((r) => (r.id === record.id ? { ...(record.images ? {} : r), ...record } : r))
        : [...records, record],
    }));
  const putWound = (at: Session, wound: ServerWoundRecord) =>
    merge(at, ({ records }) => ({
      records: records.map((r) =>
        r.id !== wound.patientId
          ? r
          : {
              ...r,
              wounds: [...r.wounds.filter((w) => w.id !== wound.id), wound].sort((a, b) =>
                a.code.localeCompare(b.code),
              ),
            },
      ),
    }));
  const findWound = (woundId: string) => state?.records.flatMap((r) => r.wounds).find((w) => w.id === woundId);
  const versionOf = (woundId: string) => {
    const wound = findWound(woundId);
    if (!wound) throw new ServerError('Không tìm thấy vết thương.');
    return wound.version;
  };

  /** Các bước gửi của một thao tác. Phiên đóng giữa chừng thì bước sau không gửi. */
  const requests = (at: Session) => {
    const request: Request = async (...args) => {
      assertOpen(at);
      return client.request(...args);
    };
    const create = async <T>(path: string, body: object): Promise<T> => {
      const key = path + JSON.stringify(body);
      if (!at.pending.has(key)) at.pending.set(key, newId());
      const made = await request(path, 'POST', { ...body, id: at.pending.get(key) });
      at.pending.delete(key);
      return made;
    };
    return { request, create };
  };
  const openSync = async () => {
    if (!session) throw closed();
    return session.sync;
  };
  const record = (patientId: string | undefined, path: string, body: object) =>
    write(async (at) => put(at, await client.request(path, 'POST', body)), patientId);

  return {
    subscribe: (f: () => void) => {
      listeners.add(f);
      return () => {
        listeners.delete(f);
      };
    },
    state: () => state,
    /** Mở hồ sơ của tài khoản vừa đăng nhập. Lỗi thì ném, không đổi màn hình. */
    open: () => {
      const at = closes;
      return serial(async () => {
        const login = client.current();
        if (login?.user.role !== 'doctor' && login?.user.role !== 'patient')
          throw new ServerError('Chỉ mở được hồ sơ bằng tài khoản bác sĩ hoặc bệnh nhân.');
        const same = session && state?.url === login.url && state.user.id === login.user.id ? session : null;
        const next = same ?? newSession(login);
        // Nháp chỉ của bác sĩ.
        const open = wanted(same);
        const [{ problems, ...got }, showDrafts] = await Promise.all([
          fetchAll(open),
          login.user.role === 'doctor' ? next.sync.load() : null,
        ]);
        const now = client.current();
        if (closes !== at || now?.url !== login.url || now.user.id !== login.user.id) throw closed();
        if (!same) end(session);
        session = next;
        set({
          ...login,
          ...got,
          syncedAt: Date.now(),
          error: null,
          notice: noticeOf(same ? state : null, problems),
          files: same ? state!.files : {},
          thumbs: same ? state!.thumbs : {},
          drafts: same ? state!.drafts : {},
          draftSync: same ? state!.draftSync : {},
        });
        settle(next, got.records, open);
        showDrafts?.();
        retryPhotos(next);
      });
    },
    refresh: () => {
      const at = session;
      return serial(async () => {
        if (!at) return;
        await load(at);
        // Hồ sơ tải được mà danh sách nháp lỗi thì giữ nháp đang có, lần tải sau thử lại.
        const show = state?.user.role === 'doctor' ? await at.sync.load().catch(() => null) : null;
        if (session === at) show?.();
      });
    },
    /** Mở lại màn của một hồ sơ: chỉ tải lại hồ sơ đó, trừ khi vừa tải xong. */
    refreshRecord: (id: string) => {
      const at = session;
      return serial(async () => {
        if (at && !(Date.now() - (at.full.get(id) ?? 0) < FRESH_MS)) await reload(at, id);
      });
    },
    /** Màn hình bắt đầu và thôi dùng một hồ sơ. Hồ sơ đang giữ không bị bỏ khỏi bộ nhớ. Trả hàm thôi giữ. */
    hold: (id: string) => {
      const at = session;
      if (!at) return () => {};
      at.held.set(id, (at.held.get(id) ?? 0) + 1);
      return () => {
        const left = at.held.get(id)! - 1;
        if (left) at.held.set(id, left);
        else at.held.delete(id);
      };
    },
    /** Tải đủ hồ sơ nếu mới có bản gọn. Lỗi thì ném, không đổi màn hình. */
    openRecord: (id: string) => {
      const at = session;
      return serial(async () => {
        if (!at) throw closed();
        assertOpen(at);
        if (state!.records.find((r) => r.id === id)?.summary) await loadRecord(at, id);
        else {
          const loaded = at.full.get(id) ?? 0;
          at.full.delete(id);
          at.full.set(id, loaded);
        }
      });
    },
    /** Màn hình cần một ảnh: thu nhỏ cho danh sách, gốc khi xem. Tải ở nền, xong thì hiện. */
    needPhoto: (id: string, thumb: boolean) => {
      if (session) askPhoto(session, id, thumb);
    },
    /** Ảnh gốc để đo hoặc đánh dấu lại. Lỗi hay mất tệp thì ném, không dùng ảnh thay thế. */
    originalPhoto: async (id: string): Promise<string> => {
      const at = session;
      if (!at || !state || !client.image) throw closed();
      const url = state.files[id] && state.files[id] !== NO_IMAGE ? state.files[id] : await client.image(id, false);
      if (!url) throw new ServerError('Ảnh gốc không còn trên máy chủ.', 404);
      merge(at, ({ files }) => ({ files: { ...files, [id]: url } }));
      return url;
    },
    close: () => {
      closes++;
      end(session);
      session = null;
      // Lần đăng nhập sau không phải đợi yêu cầu còn treo của phiên này.
      tail = Promise.resolve();
      set(null);
      void client.logout();
    },

    /** Bản ghi điện thoại vừa tạo (nạp máy, phiên, xác nhận đọc): hiện ngay, kể cả khi còn chờ gửi. */
    edit: (change: (records: ServerRecord[]) => ServerRecord[]) => {
      if (state) set({ ...state, records: change(state.records) });
    },

    report: (texts: string[]) => {
      if (state && texts.length) set({ ...state, notice: noticeOf(state, texts) });
    },
    dismissNotice: () => {
      if (state) set({ ...state, notice: null });
    },

    /** Đổi phần nhập dở: hiện ngay, gửi máy chủ ở nền. Tình trạng gửi ở state().draftSync. */
    setDrafts: (drafts: LocalDrafts) => session?.sync.apply(drafts),
    /** Đổi dựa trên nháp mới nhất. */
    editDrafts: (change: (drafts: LocalDrafts) => LocalDrafts) => {
      if (session && state) session.sync.apply(change(state.drafts));
    },
    keepShots: async (draft: CaptureSetDraft) => (await openSync()).keepShots(draft),
    restoreShots: async (id: string, now: string) => (await openSync()).restore(id, now),
    dropDraft: async (kind: DraftKind, id: string) => (await openSync()).drop(kind, id),
    retryDraft: async (kind: DraftKind, id: string) => (await openSync()).retry(kind, id),
    /** Máy khác đã sửa cùng nháp: giữ bản của máy này (ghi đè) hoặc lấy bản trên máy chủ. */
    resolveDraft: async (kind: DraftKind, id: string, keep: 'mine' | 'server') =>
      (await openSync()).resolve(kind, id, keep),
    draftRef: (kind: DraftKind, id: string | undefined) => session?.sync.ref(kind, id) ?? {},
    /**
     * Một thao tác gồm một hay nhiều lần ghi, xong thì tải lại hồ sơ patientId (không có thì mọi hồ sơ). `create` gửi lại cùng nội dung không tạo bản thứ hai.
     * done: dọn nháp sau khi mọi lần ghi thành công, tính trên nháp mới nhất. Lưu lỗi thì nháp còn nguyên.
     */
    send: <T>(
      work: (api: ReturnType<typeof requests>) => Promise<T>,
      done?: (drafts: LocalDrafts) => LocalDrafts,
      patientId?: string,
    ) =>
      write(async (at) => {
        try {
          const result = await work(requests(at));
          if (done && state && session === at) at.sync.apply(done(state.drafts));
          return result;
        } finally {
          await reload(at, patientId);
        }
      }),

    createPatient: (age: number, sex: Demographic['sex']) =>
      write(async (at) => {
        const made = await requests(at).create<ServerRecord>('/patients', {
          identityMode: 'code_only',
          age,
          demographicSex: toServerSex(sex),
        });
        put(at, made);
        return made.id;
      }),
    recordDemographics: (id: string, age: number, sex: Demographic['sex']) =>
      record(id, `/patients/${id}/demographics`, { age, sex: toServerSex(sex) }),
    archive: (id: string, reason: string, effectiveDate: string) =>
      record(id, `/patients/${id}/archive`, { reason, effectiveDate }),
    restore: (id: string, reason: string) => record(id, `/patients/${id}/restore`, { reason }),
    endWound: (id: string, reason: string, note?: string) =>
      record(findWound(id)?.patientId, `/wounds/${id}/end`, { reason, note }),
    reopenWound: (id: string, reason: string) => record(findWound(id)?.patientId, `/wounds/${id}/reopen`, { reason }),

    addWound: (
      patientId: string,
      input: {
        location: string;
        locationCode?: LocationCode;
        cause?: WoundCauseInput;
        onsetDate?: string;
        onsetUnknown?: boolean;
      },
    ) =>
      write(async (at) => {
        const wound = await requests(at).create<ServerWoundRecord>(`/patients/${patientId}/wounds`, input);
        putWound(at, wound);
        return toWound(wound);
      }, patientId),
    updateWound: (
      id: string,
      input: { location?: string; locationCode?: LocationCode; revisit?: boolean; revisitDate?: string },
    ) =>
      write(
        async (at) =>
          putWound(at, await client.request(`/wounds/${id}`, 'PATCH', { version: versionOf(id), ...input })),
        findWound(id)?.patientId,
      ),
    /** onset: undefined là giữ nguyên ngày xuất hiện, null là không rõ. */
    setCause: (id: string, cause: WoundCauseInput, onset?: string | null) =>
      write(
        async (at) =>
          putWound(
            at,
            await client.request(`/wounds/${id}/causes`, 'POST', {
              version: versionOf(id),
              cause,
              ...(onset === undefined ? {} : onset ? { onsetDate: onset } : { onsetUnknown: true }),
            }),
          ),
        findWound(id)?.patientId,
      ),
  };
}

/** Các màn đã đọc và ghi hồ sơ máy chủ. Màn khác báo chưa nối, để dữ liệu nhập vào không nằm lại trên máy mà người dùng tưởng đã gửi. */
const SERVER_ROUTES = new Set([
  'index',
  '+not-found',
  'doctor',
  'patients/[id]',
  'patient-info',
  'wounds/[id]',
  'wound-new/[patientId]',
  'wound-edit/[id]',
  'wound-cause/[id]',
  'server',
  'notifications',
  'reports/[id]',
  'held/[id]',
  'help',
  'terms',
  'compliance',
  // Ảnh và chụp ảnh
  'capture',
  'guided-capture',
  'images/[id]',
  'compare/[woundId]',
  'visits/[visitKey]',
  'wound-history/[woundId]/index',
  // Phiếu đánh giá
  'evaluate/[woundId]',
  'evaluations/[id]',
  'new-evaluation/[woundId]',
  // Phác đồ và thiết bị
  'wound-plan/[woundId]',
  'plan/[patientId]',
  'plan-detail/[protocolId]',
  'devices/index',
  'devices/[id]',
  // Câu hỏi lâm sàng và phiên
  'clinical-form',
  'session-detail/[id]',
]);
/** Màn của bệnh nhân đã nối máy chủ: phác đồ, nạp máy, theo dõi phiên. Ảnh, phiếu và lịch sử hồ sơ chưa nối. */
const PATIENT_ROUTES = new Set([
  'index',
  '+not-found',
  'server',
  'notifications',
  'help',
  'terms',
  'compliance',
  'report',
  'patient',
  'connect-device',
  'session-monitor',
  'plan-detail/[protocolId]',
  'session-detail/[id]',
]);
export const serverRouteReady = (name: string, role: ServerUser['role'] = 'doctor') =>
  (role === 'patient' ? PATIENT_ROUTES : SERVER_ROUTES).has(name);

/** Hồ sơ mà một màn đang mở cần, suy từ tham số đường dẫn: mã hồ sơ, vết, ảnh, phiếu, phác đồ, phiên, lượt khám, máy đang giao hoặc nháp. */
export function routeRecord(
  { records, devices, drafts }: Pick<ServerState, 'records' | 'devices' | 'drafts'>,
  params: object | undefined,
): ServerRecord | undefined {
  const ids = new Set(Object.values(params ?? {}).filter((v): v is string => typeof v === 'string' && !!v));
  if (!ids.size) return undefined;
  const has = (rows: { [key: string]: any }[] | undefined, ...keys: string[]) =>
    !!rows?.some((r) => keys.some((k) => ids.has(r[k])));
  const holder = devices.find((d) => ids.has(d.id))?.patientId;
  const draft = [
    ...(drafts.captureDrafts ?? []),
    ...(drafts.evaluationDrafts ?? []),
    ...(drafts.planDrafts ?? []),
  ].find((d) => ids.has(d.id)) as { patientId?: string | null; woundId?: string | null } | undefined;
  return records.find(
    (r) =>
      ids.has(r.id) ||
      r.id === holder ||
      has(r.wounds, 'id') ||
      has(r.images, 'id') ||
      has(r.evaluations, 'id') ||
      has(r.plans, 'id', 'planKey') ||
      has(r.sessions, 'id', 'deviceSessionId') ||
      has(r.visits, 'id') ||
      has(r.heldChanges, 'id') ||
      (!!draft && (r.id === draft.patientId || r.wounds.some((w) => w.id === draft.woundId))),
  );
}

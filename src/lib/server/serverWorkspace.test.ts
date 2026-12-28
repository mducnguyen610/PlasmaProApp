// Chạy: node src/lib/server/serverWorkspace.test.ts
import assert from 'node:assert/strict';
import { ServerError } from './serverApi.ts';
import {
  createServerWorkspace,
  routeRecord,
  serverRouteReady,
  toAppData,
  type ServerRecord,
  type ServerWoundRecord,
} from './serverWorkspace.ts';
import type { AppData } from '../types.ts';

const wound = (extra: Partial<ServerWoundRecord> = {}): ServerWoundRecord => ({
  id: 'w1',
  patientId: 'p1',
  code: 'VT01',
  location: 'Gót chân',
  locationCode: null,
  startDate: '2026-12-01',
  status: 'active',
  version: 1,
  updatedAt: '2026-12-01T00:00:00Z',
  revisitAt: null,
  revisitDate: null,
  closureCheck1: null,
  followUpFrom: null,
  onsetDate: null,
  onsetUnknown: false,
  causes: [],
  ...extra,
});
const record = (extra: Partial<ServerRecord> = {}): ServerRecord => ({
  id: 'p1',
  code: 'BN001',
  identityMode: 'code_only',
  name: null,
  birthDate: null,
  birthYear: null,
  sex: null,
  phone: null,
  doctorId: 'u1',
  createdAt: '2026-12-01T20:00:00.000Z',
  version: 1,
  archivedAt: null,
  archivedBy: null,
  archiveReason: null,
  archiveEffectiveDate: null,
  researchConsent: null,
  consentAt: null,
  demographics: [{ age: 60, sex: 'female', date: '2026-12-02', by: 'u1' }],
  tracking: [],
  wounds: [wound()],
  ...extra,
});
const user = { id: 'u1', name: 'BS. A', username: 'bacsi1', role: 'doctor' as const };

// Chuyển sang kiểu của ứng dụng: không còn null, nguyên nhân mới nhất đang áp dụng, giờ Việt Nam.
const cause = (group: string) =>
  ({ group, subtype: null, confirmation: null, at: 'x', by: 'u1' }) as unknown as ServerWoundRecord['causes'][number];
const data = toAppData(
  {
    user,
    records: [
      record({
        wounds: [wound({ causes: [cause('a'), cause('b')] })],
        tracking: [
          {
            id: 't',
            kind: 'patient_archive',
            at: 'x',
            by: 'u2',
            byName: 'BS. B',
            reason: 'r',
            before: {},
            woundId: null,
            note: null,
            effectiveDate: null,
            undoOf: null,
          },
        ],
      }),
    ],
  },
  { images: [] } as unknown as AppData,
);
assert.equal(data.patients[0].createdAt, '2026-12-02T03:00:00+07:00');
assert.equal(data.patients[0].demographics![0].sex, 'Nữ');
assert.equal('archivedAt' in data.patients[0], false);
assert.deepEqual(
  [data.wounds[0].cause!.group, data.wounds[0].causeHistory!.length, 'version' in data.wounds[0]],
  ['b', 1, false],
);
assert.deepEqual(data.accounts.map((a) => a.name).sort(), ['BS. A', 'BS. B']);
assert.deepEqual(data.trackingEvents![0], {
  id: 't',
  kind: 'patient_archive',
  at: 'x',
  by: 'u2',
  reason: 'r',
  before: {},
  patientId: 'p1',
});

const calls: { path: string; method: string; body: any }[] = [];
let answer: (path: string, method: string, body: any) => any = () => [record()];
let session: { url: string; user: typeof user } | null = { url: 'http://x', user };
let n = 0;
const ws = createServerWorkspace(
  {
    current: () => session,
    logout: async () => {
      session = null;
    },
    request: async (path, method = 'GET', body) => {
      if (path === '/devices' || path.startsWith('/drafts')) return [];
      calls.push({ path, method, body });
      return answer(path, method, body);
    },
  },
  () => `id${++n}`,
);
await assert.rejects(ws.addWound('p1', { location: 'x' }), /Cần đăng nhập/);
await ws.open();
assert.equal(ws.state()!.records.length, 1);

// Mất phản hồi rồi gửi lại cùng nội dung: cùng mã. Lần tạo sau thành công thì mã mới.
answer = () => {
  throw new ServerError('mất mạng');
};
await assert.rejects(ws.createPatient(50, 'Nam'));
answer = (_p, _m, body) => record({ id: body.id, code: 'BN002', wounds: [] });
assert.equal(await ws.createPatient(50, 'Nam'), 'id1');
assert.equal(await ws.createPatient(50, 'Nam'), 'id2');
assert.deepEqual(calls.at(-1)!.body, { identityMode: 'code_only', age: 50, demographicSex: 'male', id: 'id2' });

// Ghi kèm phiên bản đang xem. Bị từ chối vì cũ thì tải lại rồi lần sau dùng phiên bản mới.
answer = (path) => {
  if (path === '/patients/p1/record') return record({ wounds: [wound({ version: 5 })] });
  throw new ServerError('Đã được người khác sửa.', 409);
};
await assert.rejects(ws.updateWound('w1', { location: 'Mới' }), /người khác sửa/);
answer = (_p, _m, body) => wound({ version: body.version + 1, location: body.location });
await ws.updateWound('w1', { location: 'Mới' });
assert.deepEqual([calls.at(-1)!.body.version, ws.state()!.records[0].wounds[0].location], [5, 'Mới']);
// Ngày hẹn gửi cùng dấu "Cần tái khám"; không hẹn ngày thì không gửi trường này.
answer = (_p, _m, body) =>
  wound({
    version: body.version + 1,
    revisitAt: body.revisit ? '2026-12-26T00:00:00Z' : null,
    revisitDate: body.revisitDate ?? null,
  });
const shown = () => {
  const w = toAppData(ws.state()!, { images: [] } as unknown as AppData).wounds.find((x) => x.id === 'w1')!;
  return [!!w.revisitAt, w.revisitDate];
};
await ws.updateWound('w1', { revisit: true, revisitDate: '2027-01-15' });
assert.deepEqual(
  [calls.at(-1)!.body, shown()],
  [{ version: 6, revisit: true, revisitDate: '2027-01-15' }, [true, '2027-01-15']],
);
await ws.updateWound('w1', { revisit: true, revisitDate: undefined });
assert.deepEqual([JSON.stringify(calls.at(-1)!.body), shown()], ['{"version":7,"revisit":true}', [true, undefined]]);
await ws.updateWound('w1', { revisit: false });
assert.deepEqual(shown(), [false, undefined]);
await ws.setCause('w1', { group: 'a' as never, subtype: null }, null);
assert.deepEqual(calls.at(-1)!.body, { version: 9, cause: { group: 'a', subtype: null }, onsetUnknown: true });

// Tải lại lỗi: giữ bản đang xem và báo lỗi.
answer = () => {
  throw new ServerError('mất mạng');
};
await ws.refresh();
assert.deepEqual([ws.state()!.records.length, ws.state()!.error], [3, 'mất mạng']);

// Đăng xuất trong lúc đang tải: kết quả về sau không mở lại hồ sơ.
const waiting: ((rows: unknown) => void)[] = [];
answer = () =>
  new Promise((resolve) => {
    waiting.push(resolve);
  });
const late = ws.refresh();
await new Promise((r) => setTimeout(r));
ws.close();
waiting.forEach((resolve) => resolve([record()]));
await late;
assert.equal(ws.state(), null);

session = { url: 'http://x', user: { ...user, role: 'admin' as never } };
await assert.rejects(ws.open(), /bác sĩ hoặc bệnh nhân/);
// Bệnh nhân: tải đúng hồ sơ của mình, tài khoản trên màn là bệnh nhân, chỉ mở các màn đã nối.
session = { url: 'http://x', user: { ...user, role: 'patient' as never } };
answer = (path) => (path === '/patients/me' ? record() : []);
await ws.open();
const mine = toAppData(ws.state()!, { images: [] } as unknown as AppData);
assert.deepEqual(
  [mine.accounts.map((a) => [a.role, a.patientId]), mine.patients.length],
  [[['patient', record().id]], 1],
);
assert.equal(
  serverRouteReady('connect-device', 'patient') &&
    serverRouteReady('session-monitor', 'patient') &&
    !serverRouteReady('patients/[id]', 'patient') &&
    !serverRouteReady('plan/[patientId]', 'patient'),
  true,
);
assert.equal(serverRouteReady('connect-device'), false);
ws.close();
assert.equal(
  serverRouteReady('patients/[id]') && serverRouteReady('guided-capture') && !serverRouteReady('device-diagnostics'),
  true,
);

// Màn nào cần hồ sơ nào: mọi loại mã trong đường dẫn. Màn không gắn hồ sơ thì không tải gì.
const rows = [
  record({
    images: [{ id: 'i1' }],
    evaluations: [{ id: 'e1' }],
    plans: [{ id: 'k1', planKey: 'pk1' }],
    sessions: [{ id: 's1', deviceSessionId: 'ds1' }],
    visits: [{ id: 'v1' }],
  }),
  record({ id: 'p2', wounds: [wound({ id: 'w2', patientId: 'p2' })] }),
];
const where = (params?: object) =>
  routeRecord(
    {
      records: rows,
      devices: [
        { id: 'd2', patientId: 'p2' },
        { id: 'd0', patientId: null },
      ] as never,
      drafts: { captureDrafts: [{ id: 'n2', patientId: null, woundId: 'w2' }] as never },
    },
    params,
  )?.id;
assert.deepEqual(
  ['p1', 'w1', 'i1', 'e1', 'k1', 'pk1', 's1', 'ds1', 'v1'].map((id) => where({ id })),
  Array(9).fill('p1'),
);
assert.deepEqual([where({ id: 'd2' }), where({ lk: 'n2' }), where({ woundId: 'w2', anh: 'x' })], ['p2', 'p2', 'p2']);
assert.deepEqual(
  [where({ id: 'd0' }), where({ tab: '' }), where(undefined), where({ screen: 'x', params: {} })],
  [undefined, undefined, undefined, undefined],
);

// Báo cáo của bệnh nhân lên trang chủ bác sĩ và gói xuất.
const reports = toAppData(
  {
    user,
    records: [
      record({
        reports: [
          {
            id: 'r1',
            patientId: 'p1',
            kind: 'symptom',
            content: 'Đau',
            painLevel: 6,
            woundId: 'w1',
            deviceId: null,
            createdAt: '2026-12-02T20:00:00Z',
            handledAt: null,
            handledBy: null,
          },
        ],
      }),
    ],
  },
  { images: [] } as unknown as AppData,
).reports;
assert.deepEqual(reports, [
  {
    id: 'r1',
    patientId: 'p1',
    date: '2026-12-03T03:00:00+07:00',
    kind: 'symptom',
    content: 'Đau',
    painLevel: 6,
    woundId: 'w1',
    handled: false,
  },
]);
console.log('serverWorkspace.test: đạt');

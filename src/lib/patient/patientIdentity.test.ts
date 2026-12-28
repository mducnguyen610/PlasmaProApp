// Chạy: node src/lib/patient/patientIdentity.test.ts
// Giai đoạn B (CN1 H1, H3, H5, H8; XN-11): ngày sinh, trùng hồ sơ, tìm theo mã, phân trang, nhật ký sửa.
import assert from 'node:assert/strict';
import { demoCrop, demoPayload, demoPlan, saveDemoLink } from './demoBarcode.ts';
import {
  checkPatientPayload,
  barcodeFrame,
  scanStability,
  assertSameScan,
  nativeDecision,
  barcodePlan,
  barcodeOwner,
  linkBarcode,
} from './barcode.ts';
import type { AppData, Patient } from '../types.ts';
import {
  birthLabel,
  birthShort,
  findDuplicates,
  foldVi,
  isoToVn,
  matchesCode,
  matchesNameOrCode,
  ownName,
  paginate,
  patientIdLine,
  patientTitle,
  patientTraits,
  parseBirthDate,
  patientEditEntries,
  patientFormDirty,
  validateNewPatient,
  validatePatientEdit,
} from './patientIdentity.ts';

const TODAY = '2026-11-23';
const P = (x: object) =>
  ({
    id: 'p-1',
    code: 'BN001',
    name: 'Nguyễn Văn A',
    birthYear: 1958,
    birthDate: '1958-03-12',
    sex: 'Nam',
    phone: '0912345678',
    doctorId: 'u-bs1',
    researchConsent: true,
    createdAt: '2026-10-01',
    ...x,
  }) as never;
const p1 = P({});
const legacy = P({
  id: 'p-2',
  code: 'BN002',
  name: 'Phạm Thị B',
  birthYear: 1965,
  birthDate: undefined,
  phone: '09xx xxx 002',
});
const p3 = P({
  id: 'p-3',
  code: 'BN003',
  name: 'Trần Văn M',
  birthDate: '1972-01-01',
  birthYear: 1972,
  phone: '0987654321',
});
const all = [p1, legacy, p3];

// parseBirthDate
assert.equal(parseBirthDate('12/03/1958', TODAY).value, '1958-03-12');
assert.ok(parseBirthDate('', TODAY).error);
assert.ok(parseBirthDate('1958', TODAY).error, 'chỉ năm');
assert.ok(parseBirthDate('31/02/1990', TODAY).error, 'ngày không có thật');
assert.ok(parseBirthDate('29/02/2023', TODAY).error, 'không nhuận');
assert.equal(parseBirthDate('29/02/2024', TODAY).value, '2024-02-29', 'năm nhuận');
assert.ok(parseBirthDate('01/01/1899', TODAY).error);
assert.ok(parseBirthDate('24/11/2026', TODAY).error, 'sau hôm nay');
assert.equal(parseBirthDate('23/11/2026', TODAY).value, '2026-11-23');

// Nhãn ngày sinh: hồ sơ cũ nêu rõ chưa đủ, không tự đặt ngày
assert.equal(birthLabel(p1), '12/03/1958');
assert.equal(birthLabel(legacy), 'Chưa đủ ngày sinh (năm 1965)');
assert.equal(birthShort(legacy), '1965, chưa đủ ngày sinh');
assert.equal(isoToVn('1958-03-12'), '12/03/1958');
assert.equal(isoToVn(undefined), '');

// Trùng: cả 3 trường thì chặn; chỉ số điện thoại thì cảnh báo
const ex = findDuplicates(all, { name: '  nguyễn  văn a ', birthDate: '1958-03-12', phone: '0912 345 678' });
assert.equal(ex.exact?.id, 'p-1', 'không phân biệt hoa thường, khoảng trắng');
assert.deepEqual(ex.phoneOnly, []);
const ph = findDuplicates(all, { name: 'Nguyễn Văn C', birthDate: '1958-03-12', phone: '0912345678' });
assert.equal(ph.exact, undefined);
assert.deepEqual(
  ph.phoneOnly.map((x: { id: string }) => x.id),
  ['p-1'],
);
assert.equal(
  findDuplicates(all, { name: 'Nguyễn Văn A', birthDate: '1958-03-13', phone: '0912345678' }).exact,
  undefined,
  'khác ngày sinh',
);
assert.equal(
  findDuplicates(all, { name: 'Nguyễn Văn Á', birthDate: '1958-03-12', phone: '0912345678' }).exact,
  undefined,
  'giữ dấu tiếng Việt',
);
// Hồ sơ cũ chỉ có năm sinh không bao giờ trùng đủ 3 trường
assert.equal(
  findDuplicates(all, { name: 'Phạm Thị B', birthDate: '1965-01-01', phone: '09xx xxx 002' }).exact,
  undefined,
);
assert.equal(
  findDuplicates(all, { name: 'Phạm Thị B', birthDate: '1965-01-01', phone: '09xx xxx 002' }).phoneOnly.length,
  1,
);
assert.equal(
  findDuplicates(all, { name: 'Nguyễn Văn A', birthDate: '1958-03-12', phone: '0912345678' }, 'p-1').exact,
  undefined,
  'bỏ qua chính hồ sơ đang sửa',
);

// validateNewPatient
const nv = (name: string, bd: string, phone: string) => validateNewPatient({ name, birthDate: bd, phone }, all, TODAY);
assert.deepEqual(nv('Lê Văn D', '01/02/1980', '0901234567').value, {
  name: 'Lê Văn D',
  birthDate: '1980-02-01',
  birthYear: 1980,
  phone: '0901234567',
});
assert.deepEqual(
  Object.keys(nv('', '', '').errors).sort(),
  ['birthDate', 'name', 'phone'],
  'họ tên, ngày sinh, số điện thoại bắt buộc',
);
assert.ok(nv('A', '01/02/1980', '12345').errors.phone, 'sai định dạng số');
assert.equal(nv('Nguyễn Văn A', '12/03/1958', '0912345678').exact?.id, 'p-1');
assert.equal(
  nv('Nguyễn Văn A', '12/03/1958', '0912345678').value,
  undefined,
  'trùng 3 trường thì không có giá trị để tạo',
);
const warn = nv('Nguyễn Văn Z', '12/03/1958', '0912345678');
assert.ok(warn.value, 'chỉ trùng số vẫn tạo được');
assert.ok(warn.warnings.phone?.includes('1 hồ sơ khác'));

// validatePatientEdit: hồ sơ cũ phải bổ sung ngày sinh đầy đủ
const ed = (cur: never, name: string, bd: string, phone: string) =>
  validatePatientEdit({ name, birthDate: bd, phone }, cur, all, TODAY);
assert.ok(ed(legacy, 'Phạm Thị B', '', '09xx xxx 002').errors.birthDate?.includes('bổ sung'));
assert.deepEqual(
  ed(legacy, 'Phạm Thị B', '05/06/1965', '09xx xxx 002').value,
  { name: 'Phạm Thị B', birthDate: '1965-06-05', birthYear: 1965, phone: '09xx xxx 002' },
  'số đã che không đổi thì không kiểm định dạng',
);
assert.ok(ed(p3, 'Trần Văn M', '01/01/1972', '').errors.phone, 'không bỏ trống số');
assert.ok(ed(p3, 'Trần Văn M', '01/01/1972', '12345').errors.phone);
assert.ok(
  ed(p3, 'Nguyễn Văn A', '12/03/1958', '0912345678').errors.name?.includes('hồ sơ khác'),
  'sửa thành trùng 3 trường: chặn',
);
const ew = ed(p3, 'Trần Văn M', '01/01/1972', '0912345678');
assert.ok(ew.value && ew.warnings.phone?.includes('1 hồ sơ khác'), 'đổi sang số trùng: cảnh báo, vẫn lưu được');
assert.equal(
  ed(p1, 'Nguyễn Văn A', '12/03/1958', '0912345678').warnings.phone,
  undefined,
  'không đổi số thì không cảnh báo',
);
assert.equal(patientFormDirty({ name: 'Nguyễn Văn A', birthDate: '12/03/1958', phone: '0912 345 678' }, p1), false);
assert.equal(patientFormDirty({ name: 'Nguyễn Văn A', birthDate: '13/03/1958', phone: '0912345678' }, p1), true);

// Tìm chỉ theo mã, một phần mã, không theo họ tên
assert.equal(matchesCode(p1, 'bn00'), true);
assert.equal(matchesCode(p1, '001'), true);
assert.equal(matchesCode(p1, ' bn 001 '), true);
assert.equal(matchesCode(p1, 'Nguyễn'), false, 'không tìm theo họ tên');
assert.equal(matchesCode(p1, ''), true);
// Logic chốt 25/11 (M6, thay H5): tìm theo một phần tên, không phân biệt dấu và hoa thường, hoặc một phần mã
assert.equal(foldVi('  Nguyễn  Văn Đức '), 'nguyen van duc');
assert.equal(matchesNameOrCode(p1, 'nguyen van'), true, 'bỏ dấu');
assert.equal(matchesNameOrCode(p1, 'VĂN A'), true, 'hoa thường, có dấu');
assert.equal(matchesNameOrCode(p1, 'bn001'), true, 'theo mã');
assert.equal(matchesNameOrCode(p1, 'Trần'), false);
assert.equal(matchesNameOrCode(p1, ''), true);

// Phân trang 20 mỗi trang
const many = Array.from({ length: 45 }, (_, i) => i);
assert.deepEqual(paginate(many, 1).items, many.slice(0, 20));
assert.deepEqual(paginate(many, 3).items, many.slice(40));
assert.equal(paginate(many, 3).pages, 3);
assert.equal(paginate(many, 9).page, 3, 'trang quá số trang kéo về trang cuối');
assert.equal(paginate([], 1).pages, 1);

// Nhật ký sửa: cũ, mới, người sửa, thời điểm; chỉ trường đổi
const after = { ...(p1 as object), name: 'Nguyễn Văn An', phone: '0912345679' } as never;
const log = patientEditEntries(p1, after, 'u-bs1', '2026-11-23T10:00:00Z', (i) => `pe-${i}`);
assert.deepEqual(
  log.map((x) => [x.field, x.from, x.to]),
  [
    ['Họ tên', 'Nguyễn Văn A', 'Nguyễn Văn An'],
    ['Số điện thoại', '0912345678', '0912345679'],
  ],
);
assert.equal(log[0].by, 'u-bs1');
assert.equal(log[0].at, '2026-11-23T10:00:00Z');
assert.deepEqual(
  patientEditEntries(legacy, { ...(legacy as object), birthDate: '1965-06-05' } as never, 'u', 't', String).map((x) => [
    x.from,
    x.to,
  ]),
  [['—', '05/06/1965']],
);
assert.deepEqual(patientEditEntries(p1, p1, 'u', 't', String), []);

// Quản lý bệnh nhân theo mã: giao diện bác sĩ ẩn mã, kể cả hồ sơ cũ có họ tên; dữ liệu cũ không bị xóa.
{
  const old = P({ code: 'BN001' });
  assert.doesNotMatch(
    patientTitle(old, '2026-12-27'),
    /BN001|Nguyễn|Hồ sơ tạo/,
    'không lộ mã, tên hoặc ngày tạo hồ sơ',
  );
  assert.equal(patientTitle({ sex: 'Nam', birthYear: 1958 }, '2026-12-27'), 'Nam, 68 tuổi');
  assert.equal(patientTitle(undefined), 'Không mở được hồ sơ');
  assert.equal(patientIdLine(old), 'Hồ sơ cũ', 'dòng phụ không có ngày sinh, giới');
  assert.equal(ownName(old), 'Nguyễn Văn A', 'bệnh nhân tự xem vẫn thấy họ tên của mình');
  assert.equal((old as { name?: string }).name, 'Nguyễn Văn A', 'không xóa họ tên đã lưu');
  const coded = {
    id: 'p-2',
    code: 'BN-012',
    identity: 'code_only',
    doctorId: 'u-bs1',
    researchConsent: false,
  } as never;
  assert.equal(patientTitle(coded), 'Chưa ghi giới, tuổi');
  assert.equal(patientIdLine(coded), 'Hồ sơ bệnh nhân');
  assert.equal(ownName(coded), 'BN-012');
  // Tìm theo mã không phân biệt dấu gạch: "BN012", "bn-012", "012" đều khớp BN-012; mã cũ BN001 khớp "BN-001".
  assert.equal(matchesCode(coded, 'BN012'), true);
  assert.equal(matchesCode(coded, 'bn-012'), true);
  assert.equal(matchesCode(coded, '012'), true);
  assert.equal(matchesCode(old, 'BN-001'), true);
  assert.equal(matchesCode(old, 'Nguyễn'), false, 'không tìm theo họ tên');
}

// Giới tính và tuổi trong luồng chụp: đủ, thiếu một phần, thiếu hết; không lộ ngày sinh.
{
  const today = '2026-12-26';
  const said = (age: number, sex: 'Nam' | 'Nữ' | 'Chưa rõ') => ({ age, sex, date: '2026-12-01', by: 'u-bs1' });
  assert.equal(
    patientTraits({ demographics: [said(60, 'Nam'), said(61, 'Nam')] }, today),
    'Nam, 61 tuổi',
    'lấy lần khai gần nhất',
  );
  assert.equal(patientTraits({ demographics: [said(61, 'Chưa rõ')] }, today), '61 tuổi');
  assert.equal(patientTraits({ sex: 'Nữ', birthDate: '1965-12-27' }, today), 'Nữ, 60 tuổi', 'chưa tới sinh nhật');
  assert.equal(patientTraits({ sex: 'Nữ', birthDate: '1965-12-26' }, today), 'Nữ, 61 tuổi');
  assert.equal(patientTraits({ sex: 'Nam', birthYear: 1958 }, today), 'Nam, 68 tuổi');
  assert.equal(patientTraits({ sex: 'Nam' }, today), 'Nam');
  assert.equal(patientTraits({}, today), '');
  assert.equal(patientTraits(undefined, today), '');
}

console.log('patientIdentity.test: đạt');

// Quét lại, xung đột hồ sơ, phân quyền, lưu trữ và thay ảnh.
{
  const doctor = 'doctor';
  const site = 'hospital-a';
  const scan = { digest: 'X'.repeat(43), token: 'photo-1' };
  const candidate: Patient = {
    id: 'bn',
    code: '',
    doctorId: doctor,
    identity: 'code_only',
    researchConsent: false,
    createdAt: TODAY,
  };
  const d = {
    accounts: [
      { id: doctor, role: 'doctor' },
      { id: 'other', role: 'doctor' },
      { id: 'pt', role: 'patient' },
    ],
    patients: [],
    counters: { patient: 0 },
    images: [],
    wounds: [],
  } as unknown as AppData;
  const allocate = () => ({ n: 1, code: 'BN-001' });
  const created = linkBarcode(d, doctor, site, scan, undefined, candidate, TODAY, allocate);
  assert.equal(created.patients[0].code, 'BN-001');
  assert.equal(created.images.length, 0);
  assert.equal(created.patients[0].researchConsent, false);
  assert.equal(JSON.stringify(created.patients).includes(scan.digest), false);
  assert.equal(barcodePlan(created, doctor, site, scan.digest).kind, 'open');
  assert.equal(
    linkBarcode(created, doctor, site, { ...scan, token: 'photo-2' }, undefined, candidate, TODAY, allocate),
    created,
  );
  assert.throws(() => barcodePlan(created, 'other', site, scan.digest));
  assert.throws(() => barcodeOwner(created, 'pt', candidate.id));
  assert.throws(() => barcodePlan(created, doctor, 'hospital-b', scan.digest));
  assert.throws(() => barcodePlan(created, doctor, site, ''));
  const target = { id: candidate.id, previous: scan.token };
  assert.throws(() => barcodePlan(created, doctor, site, 'Y'.repeat(43), target));
  const changed = linkBarcode(created, doctor, site, { ...scan, token: 'photo-2' }, target, candidate, TODAY, allocate);
  assert.equal(changed.barcodeLinks?.length, 1);
  assert.equal(changed.barcodeLinks?.[0].fileId, 'photo-2');
  assert.equal(changed.barcodeLinks?.[0].history.length, 2);
  assert.throws(() => barcodePlan(changed, doctor, site, scan.digest, target));
  const legacy = { ...created, patients: [...created.patients, { ...candidate, id: 'old', code: 'BN002' }] };
  assert.throws(() => barcodePlan(legacy, doctor, site, scan.digest, { id: 'old', previous: null }));
  assert.equal(barcodePlan(legacy, doctor, site, 'Y'.repeat(43), { id: 'old', previous: null }).kind, 'link');
  const archived = { ...created, patients: [{ ...candidate, archivedAt: TODAY }] };
  assert.equal(barcodePlan(archived, doctor, site, scan.digest).kind, 'open');
  assert.throws(() => barcodePlan(archived, doctor, site, scan.digest, target));
  const lookup = nativeDecision(created, doctor, site, scan.digest, 'active');
  assert.equal(lookup.action, 'open');
  assert.throws(() => nativeDecision(d, doctor, site, scan.digest, 'active'));
  assert.throws(() => nativeDecision(d, doctor, site, scan.digest, 'archive'));
  assert.throws(() => nativeDecision(created, doctor, site, scan.digest, 'archive'));
  assert.throws(() => nativeDecision(archived, doctor, site, scan.digest, 'active'));
  assert.equal(nativeDecision(archived, doctor, site, scan.digest, 'archive').action, 'open');
  assert.throws(() => nativeDecision(created, doctor, site, scan.digest, 'active', target));
  assert.throws(() => assertSameScan({ action: 'create' }, lookup));
  assert.throws(() => assertSameScan(lookup, { action: 'open', patient: legacy.patients[1] }));
  assert.throws(() => assertSameScan(lookup, nativeDecision(archived, doctor, site, scan.digest, 'record')));
  assert.throws(() =>
    nativeDecision(
      { ...created, barcodeLinks: [...created.barcodeLinks!, ...created.barcodeLinks!] },
      doctor,
      site,
      scan.digest,
      'record',
    ),
  );
  assertSameScan(lookup, nativeDecision(created, doctor, site, scan.digest, 'record'));
  console.log('Barcode: tạo, mở lại, liên kết, thay ảnh, phân quyền và lưu trữ đạt');
}

// Expo Go trên iPhone lưu ảnh thử nghiệm riêng. Không gọi kho ảnh của Android.
{
  const site = 'test';
  const fileId = 'a'.repeat(36),
    newer = 'b'.repeat(36);
  const bounds = { origin: { x: 100, y: 150 }, size: { width: 200, height: 100 } };
  assert.deepEqual(demoCrop(bounds, 400, 1200, 1200), { originX: 228, originY: 378, width: 744, height: 444 });
  assert.throws(() => demoCrop(bounds, 400, 1200, 1600));
  assert.deepEqual(demoCrop(bounds, 400, 1200, 1600, true), { originX: 228, originY: 578, width: 744, height: 444 });
  assert.equal(barcodeFrame(bounds, 400), 'inside');
  assert.equal(barcodeFrame({ ...bounds, origin: { x: 100, y: 0 } }, 400), 'frame');
  assert.equal(barcodeFrame({ ...bounds, size: { width: 40, height: 18 } }, 400), 'near');
  assert.equal(barcodeFrame({ origin: { x: 8, y: 140 }, size: { width: 380, height: 120 } }, 400), 'far');
  assert.equal(barcodeFrame(bounds, 0), 'frame');
  checkPatientPayload('000123-A');
  for (const bad of ['  ', 'https://invalid.test', '{"a":1}', 'BEGIN:VCARD', 'ID\nBN', '0'.repeat(257)])
    assert.throws(() => checkPatientPayload(bad));
  const reading = { value: '00123', type: 'code128', at: 300, bounds };
  assert.equal(scanStability(null, reading, 400), 'start');
  assert.equal(scanStability(reading, { ...reading, at: 350 }, 400), 'hold');
  assert.equal(scanStability(reading, { ...reading, at: 850 }, 400), 'ready');
  assert.equal(scanStability(reading, { ...reading, at: 850, value: '123' }, 400), 'multiple');
  assert.equal(scanStability(reading, { ...reading, at: 850, type: 'qr' }, 400), 'multiple');
  assert.equal(
    scanStability(reading, { ...reading, at: 850, bounds: { ...bounds, origin: { x: 160, y: 150 } } }, 400),
    'start',
  );
  assert.equal(scanStability(reading, { ...reading, at: 2800 }, 400), 'start');
  assert.throws(() => demoCrop(bounds, 0, 1200, 1200));
  assert.throws(() => demoCrop({ ...bounds, origin: { x: -1, y: 25 } }, 400, 1200, 1200));
  assert.throws(() => demoCrop({ ...bounds, size: { width: 0, height: 0 } }, 400, 1200, 1200));
  const d = {
    accounts: [
      { id: 'doc', role: 'doctor' },
      { id: 'other', role: 'doctor' },
      { id: 'pt', role: 'patient' },
    ],
    patients: [P({ id: 'existing', doctorId: 'doc' })],
    counters: { patient: 1 },
    images: [],
    wounds: [],
  } as unknown as AppData;
  const scan = { digest: 'a'.repeat(64), lookupOnly: false };
  const other = { ...scan, digest: 'b'.repeat(64) };
  const create = () => ({ id: 'new', researchCode: 'RS-001', today: TODAY });
  assert.equal(demoPayload('DEMO-001'), 'DEMO-001');
  assert.equal(demoPayload('00123'), '00123');
  for (const raw of ['', 'a\nb', 'a'.repeat(65), 'https://example.com', 'A|B']) assert.throws(() => demoPayload(raw));
  assert.throws(() => demoPlan(d, 'pt', site, scan));
  assert.throws(() => demoPlan(d, 'doc', site, { ...scan, lookupOnly: true }));
  const created = saveDemoLink(d, 'doc', site, scan, TODAY, create, fileId);
  assert.equal(created.patients[1].code, 'BN-002');
  assert.equal(created.patients[1].researchConsent, false);
  assert.equal(created.barcodeLinks, undefined);
  assert.deepEqual(created.demoBarcodeLinks, [{ patientId: 'new', site, digest: scan.digest, at: TODAY, fileId }]);
  assert.equal(saveDemoLink(created, 'doc', site, scan, TODAY, create, newer), created);
  assert.equal(demoPlan(created, 'doc', site, { ...scan, lookupOnly: true }).action, 'open');
  assert.throws(() => demoPlan(created, 'other', site, scan));
  assert.throws(() => demoPlan(created, 'doc', 'another', scan));
  assert.throws(() => demoPlan(created, 'doc', site, { ...scan, target: 'existing' }));
  assert.throws(() => demoPlan(created, 'doc', site, { ...other, target: 'new' }));
  assert.throws(() => saveDemoLink(d, 'doc', site, scan, TODAY, create, ''));
  const replace = { ...scan, target: 'new', previous: fileId };
  const replaced = saveDemoLink(created, 'doc', site, replace, TODAY, create, newer);
  assert.equal(replaced.demoBarcodeLinks?.length, 1);
  assert.equal(replaced.demoBarcodeLinks?.[0].fileId, newer);
  assert.equal(replaced.patients, created.patients);
  assert.throws(() => demoPlan(replaced, 'doc', site, replace));
  assert.throws(() => demoPlan(created, 'doc', site, { ...replace, digest: other.digest }));
  const legacy = { ...created, demoBarcodeLinks: [{ patientId: 'new', site, digest: scan.digest, at: TODAY }] };
  assert.equal(demoPlan(legacy, 'doc', site, { ...scan, lookupOnly: true }).action, 'open');
  assert.equal(demoPlan(legacy, 'doc', site, scan).action, 'photo');
  const filled = saveDemoLink(legacy, 'doc', site, scan, TODAY, create, newer);
  assert.equal(filled.demoBarcodeLinks?.[0].fileId, newer);
  assert.equal(filled.patients, created.patients);
  const linked = saveDemoLink(created, 'doc', site, { ...other, target: 'existing' }, TODAY, create, newer);
  assert.equal(linked.patients.length, 2);
  assert.equal(linked.demoBarcodeLinks?.[1].patientId, 'existing');
  const archived = { ...linked, patients: linked.patients.map((p) => ({ ...p, archivedAt: TODAY })) };
  assert.throws(() => demoPlan(archived, 'doc', site, { ...other, lookupOnly: true }));
  assert.throws(() => demoPlan(created, 'doc', site, { ...scan, lookupOnly: true, archiveOnly: true }));
  assert.throws(() => demoPlan(d, 'doc', site, { ...scan, archiveOnly: true }));
  assert.equal(demoPlan(archived, 'doc', site, { ...other, lookupOnly: true, archiveOnly: true }).action, 'open');
  assert.throws(() => demoPlan(archived, 'doc', site, { ...other, target: 'existing' }));
}

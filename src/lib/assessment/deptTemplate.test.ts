// Chạy: node src/lib/assessment/deptTemplate.test.ts
// Mẫu đánh giá theo khoa: tạo nhiều mẫu, phiên bản, quyền dùng/sửa giữa hai khoa, bốn trạng thái kết quả, không cộng tổng.
import assert from 'node:assert/strict';
import { applyCustomEvaluation } from '../capture/captureRecord.ts';
import {
  applySaveTemplate,
  assessedCount,
  canEditTemplates,
  canUseTemplates,
  customProblems,
  DEMO_CRITERIA,
  itemState,
  openForm,
  resultText,
  TemplateError,
  templateProblems,
  type DeptTemplate,
} from './deptTemplate.ts';
import { buildPwat, pwatSeries, pwatTotalText } from './pwat.ts';
import type { Account, AppData } from '../types.ts';

let n = 0;
const t = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log('ok', name);
};

const editor: Account = {
  id: 'u-bs1',
  role: 'doctor',
  name: 'BS A',
  username: 'a',
  locked: false,
  departmentCode: 'K-NGTH',
  templateEditor: true,
};
const user: Account = {
  id: 'u-bs3',
  role: 'doctor',
  name: 'BS C',
  username: 'c',
  locked: false,
  departmentCode: 'K-NGTH',
};
const other: Account = {
  id: 'u-bs2',
  role: 'doctor',
  name: 'BS B',
  username: 'b',
  locked: false,
  departmentCode: 'K-CTCH',
  templateEditor: true,
};
const admin: Account = { id: 'u-qt', role: 'admin', name: 'QT', username: 'qt', locked: false };
const base = (): AppData => ({
  accounts: [editor, user, other, admin],
  patients: [
    {
      id: 'p-1',
      code: 'BN001',
      doctorId: 'u-bs1',
      researchConsent: true,
      createdAt: '2026-10-01',
      name: 'A',
      birthYear: 1960,
      sex: 'Nam',
      phone: '',
    },
  ],
  wounds: [{ id: 'w-1', patientId: 'p-1', code: 'VT01', location: 'Bụng', startDate: '2026-10-01', status: 'active' }],
  images: [],
  evaluations: [],
  plans: [],
  devices: [],
  sessions: [],
  sessionNotes: [],
  reports: [],
  syncErrors: [],
  counters: { image: 0, patient: 1 },
  departments: [
    { code: 'K-NGTH', name: 'Khoa Ngoại tổng hợp' },
    { code: 'K-CTCH', name: 'Khoa CTCH' },
  ],
  deptCriteria: DEMO_CRITERIA,
  deptTemplates: [],
});
const four = ['ngth-mep-mo', 'ngth-do', 'ngth-sung', 'ngth-dau'];
const ctx = (actor: Account, id = 'tpl-1') => ({ actor, now: '2026-12-08T01:00:00Z', newId: id });
const ectx = (actor: Account, id = 'e-1') => ({ actor, now: '2026-12-08T02:00:00Z', today: '2026-12-08', id });
const tpl = (d: AppData, id: string) => d.deptTemplates!.find((x) => x.id === id)!;

t('MK-01 danh mục minh họa Khoa Ngoại tổng hợp có đúng 6 mục, chỉ thuộc K-NGTH', () => {
  assert.deepEqual(
    DEMO_CRITERIA.map((c) => c.label),
    ['Tình trạng mép mổ', 'Đỏ quanh vết mổ', 'Sưng', 'Mức đau', 'Nóng tại chỗ', 'Dịch tiết'],
  );
  assert.ok(DEMO_CRITERIA.every((c) => c.departmentCode === 'K-NGTH'));
});

t('MK-02 tạo hai mẫu trong cùng khoa: mẫu thứ hai thêm mục mới, không ghi đè mẫu thứ nhất', () => {
  let d = applySaveTemplate(
    base(),
    { departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: four },
    ctx(editor, 'tpl-1'),
  );
  d = applySaveTemplate(
    d,
    { departmentCode: 'K-NGTH', name: 'Theo dõi vết thương hở', criteriaIds: ['ngth-dich', 'ngth-dau', 'ngth-nong'] },
    ctx(editor, 'tpl-2'),
  );
  assert.equal(d.deptTemplates!.length, 2);
  assert.deepEqual(tpl(d, 'tpl-1').criteriaIds, four);
  assert.deepEqual(tpl(d, 'tpl-2').criteriaIds, ['ngth-dau', 'ngth-nong', 'ngth-dich'], 'giữ thứ tự danh mục');
  assert.equal(tpl(d, 'tpl-1').version, 1);
});

t('MK-03 bắt buộc tên và ít nhất một tiêu chí; trùng tên trong khoa bị từ chối', () => {
  assert.deepEqual(templateProblems({ name: ' ', criteriaIds: [] }, DEMO_CRITERIA, []), [
    'Nhập tên mẫu.',
    'Chọn ít nhất một tiêu chí.',
  ]);
  const d = applySaveTemplate(
    base(),
    { departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: four },
    ctx(editor),
  );
  assert.throws(
    () =>
      applySaveTemplate(
        d,
        { departmentCode: 'K-NGTH', name: 'theo dõi vết mổ', criteriaIds: four },
        ctx(editor, 'tpl-x'),
      ),
    /cùng tên/,
  );
  assert.throws(
    () => applySaveTemplate(d, { departmentCode: 'K-NGTH', name: 'X', criteriaIds: ['ctch-1'] }, ctx(editor, 'tpl-y')),
    /không thuộc danh mục/,
  );
});

t('MK-04 quyền: cùng khoa không có cờ chỉ dùng; khoa khác không dùng, không sửa; quản trị không sửa mẫu', () => {
  assert.equal(canUseTemplates(user, 'K-NGTH'), true);
  assert.equal(canEditTemplates(user, 'K-NGTH'), false);
  assert.equal(canUseTemplates(other, 'K-NGTH'), false);
  assert.equal(canEditTemplates(other, 'K-NGTH'), false, 'có cờ sửa nhưng ở khoa khác');
  assert.equal(canEditTemplates(other, 'K-CTCH'), true);
  assert.equal(canEditTemplates(admin, 'K-NGTH'), false);
  assert.equal(canEditTemplates({ ...editor, locked: true }, 'K-NGTH'), false);
  assert.throws(
    () => applySaveTemplate(base(), { departmentCode: 'K-NGTH', name: 'A', criteriaIds: four }, ctx(user)),
    TemplateError,
  );
  assert.throws(
    () => applySaveTemplate(base(), { departmentCode: 'K-NGTH', name: 'A', criteriaIds: four }, ctx(other)),
    TemplateError,
  );
});

t(
  'MK-05 sửa mẫu 4 lên 5 tiêu chí: phiên bản 2, lịch sử giữ phiên bản 1; lưu lại không đổi gì thì không tăng phiên bản',
  () => {
    let d = applySaveTemplate(
      base(),
      { departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: four },
      ctx(editor),
    );
    d = applySaveTemplate(
      d,
      { id: 'tpl-1', departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: [...four, 'ngth-nong'] },
      ctx(editor),
    );
    const x = tpl(d, 'tpl-1');
    assert.equal(x.version, 2);
    assert.equal(x.criteriaIds.length, 5);
    assert.deepEqual(
      x.history.map((h) => [h.version, h.criteriaIds.length]),
      [
        [1, 4],
        [2, 5],
      ],
    );
    assert.equal(
      applySaveTemplate(
        d,
        { id: 'tpl-1', departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: [...four, 'ngth-nong'] },
        ctx(editor),
      ),
      d,
    );
    assert.throws(
      () => applySaveTemplate(d, { id: 'tpl-1', departmentCode: 'K-NGTH', name: 'Y', criteriaIds: four }, ctx(user)),
      TemplateError,
      'người chỉ có quyền dùng không sửa được',
    );
  },
);

t('MK-06 phiếu mở theo phiên bản: chỉ tiêu chí đã chọn có kết quả, còn lại vào "không thuộc mẫu"', () => {
  const d = applySaveTemplate(
    base(),
    { departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: four },
    ctx(editor),
  );
  const f = openForm(tpl(d, 'tpl-1'), d.deptCriteria!);
  assert.equal(f.templateVersion, 1);
  assert.deepEqual(
    f.applied.map((a) => a.id),
    four,
  );
  assert.deepEqual(
    f.notInTemplate.map((a) => a.label),
    ['Nóng tại chỗ', 'Dịch tiết'],
  );
  assert.ok(Object.values(f.results).every((r) => r.state === 'not_assessed'));
});

t('MK-07 bốn trạng thái tách bạch: không thuộc mẫu, chưa đánh giá, không ghi nhận dấu hiệu, điểm 0', () => {
  const d = applySaveTemplate(
    base(),
    { departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: four },
    ctx(editor),
  );
  const f = openForm(tpl(d, 'tpl-1'), d.deptCriteria!);
  f.results['ngth-do'] = { state: 'no_sign' };
  f.results['ngth-dau'] = { state: 'value', value: 0 };
  const rec = { ...f, recordedBy: 'u-bs1', recordedAt: 'x' };
  assert.equal(itemState(rec, 'ngth-nong'), 'not_in_template');
  assert.equal(itemState(rec, 'ngth-sung'), 'not_assessed');
  assert.equal(itemState(rec, 'ngth-do'), 'no_sign');
  assert.equal(itemState(rec, 'ngth-dau'), 'value');
  assert.equal(resultText({ kind: 'nrs' }, rec.results['ngth-dau']), '0/10');
  assert.equal(resultText({ kind: 'presence' }, rec.results['ngth-do']), 'Không ghi nhận dấu hiệu');
  assert.equal(resultText({ kind: 'presence' }, rec.results['ngth-sung']), 'Chưa đánh giá');
  assert.equal(assessedCount(rec), 2);
  assert.deepEqual(customProblems(rec, DEMO_CRITERIA), []);
});

t('MK-08 kiểm giá trị: ngoài danh mục, "không ghi nhận" ở mục không cho phép, phiếu trống bị từ chối', () => {
  const d = applySaveTemplate(
    base(),
    { departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: four },
    ctx(editor),
  );
  const f = { ...openForm(tpl(d, 'tpl-1'), d.deptCriteria!), recordedBy: '', recordedAt: '' };
  assert.match(customProblems(f, DEMO_CRITERIA).join(), /ít nhất một/);
  f.results['ngth-dau'] = { state: 'value', value: 11 };
  f.results['ngth-mep-mo'] = { state: 'no_sign' };
  const p = customProblems(f, DEMO_CRITERIA).join(' ');
  assert.match(p, /Mức đau: giá trị không thuộc danh mục/);
  assert.match(p, /Tình trạng mép mổ: không có lựa chọn/);
});

t(
  'MK-09 lưu đánh giá: ghi mã, phiên bản mẫu, tiêu chí áp dụng, người ghi, thời điểm; không có mức độ, không hiện cho bệnh nhân',
  () => {
    const d = applySaveTemplate(
      base(),
      { departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: four },
      ctx(editor),
    );
    const f = openForm(tpl(d, 'tpl-1'), d.deptCriteria!);
    f.results['ngth-mep-mo'] = { state: 'value', value: 'Khép kín' };
    const d2 = applyCustomEvaluation(d, { woundId: 'w-1', custom: f }, ectx(editor));
    const e = d2.evaluations[0];
    assert.equal(e.custom!.templateId, 'tpl-1');
    assert.equal(e.custom!.templateVersion, 1);
    assert.equal(e.custom!.applied.length, 4);
    assert.equal(e.custom!.recordedBy, 'u-bs1');
    assert.equal(e.custom!.recordedAt, '2026-12-08T02:00:00Z');
    assert.equal(e.severity, undefined);
    assert.equal(e.labels, undefined);
    assert.equal(e.visibleToPatient, false);
    assert.equal(e.trend, 'insufficient');
  },
);

t(
  'MK-10 mẫu 4 lên 5: bản ghi cũ giữ 4 mục, phiếu đang nhập (mở trước khi sửa) vẫn lưu 4 mục, lần mới dùng 5 mục',
  () => {
    let d = applySaveTemplate(
      base(),
      { departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: four },
      ctx(editor),
    );
    const old = openForm(tpl(d, 'tpl-1'), d.deptCriteria!);
    old.results['ngth-sung'] = { state: 'no_sign' };
    d = applyCustomEvaluation(d, { woundId: 'w-1', custom: old }, ectx(editor, 'e-1'));
    const pending = openForm(tpl(d, 'tpl-1'), d.deptCriteria!); // mở trước khi sửa mẫu
    pending.results['ngth-dau'] = { state: 'value', value: 3 };
    d = applySaveTemplate(
      d,
      { id: 'tpl-1', departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: [...four, 'ngth-nong'] },
      ctx(editor),
    );
    d = applyCustomEvaluation(d, { woundId: 'w-1', custom: pending }, ectx(editor, 'e-2'));
    const fresh = openForm(tpl(d, 'tpl-1'), d.deptCriteria!);
    fresh.results['ngth-nong'] = { state: 'value', value: 'Có' };
    d = applyCustomEvaluation(d, { woundId: 'w-1', custom: fresh }, ectx(editor, 'e-3'));
    const by = (id: string) => d.evaluations.find((e) => e.id === id)!.custom!;
    assert.deepEqual([by('e-1').templateVersion, by('e-1').applied.length], [1, 4]);
    assert.deepEqual([by('e-2').templateVersion, by('e-2').applied.length], [1, 4]);
    assert.deepEqual([by('e-3').templateVersion, by('e-3').applied.length], [2, 5]);
    assert.equal(itemState(by('e-1'), 'ngth-nong'), 'not_in_template');
    assert.equal(itemState(by('e-3'), 'ngth-nong'), 'value');
    // Phiếu khai sai phiên bản (tiêu chí không khớp lịch sử) bị từ chối.
    assert.throws(
      () => applyCustomEvaluation(d, { woundId: 'w-1', custom: { ...fresh, templateVersion: 1 } }, ectx(editor, 'e-4')),
      /không khớp phiên bản/,
    );
  },
);

t('MK-11 dùng mẫu giữa hai khoa: bác sĩ khoa khác không lưu được đánh giá theo mẫu K-NGTH', () => {
  const d0 = applySaveTemplate(
    base(),
    { departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: four },
    ctx(editor),
  );
  const d = {
    ...d0,
    patients: [...d0.patients, { ...d0.patients[0], id: 'p-2', code: 'BN002', doctorId: 'u-bs2' }],
    wounds: [...d0.wounds, { ...d0.wounds[0], id: 'w-2', patientId: 'p-2' }],
  };
  const f = openForm(tpl(d, 'tpl-1'), d.deptCriteria!);
  f.results['ngth-dau'] = { state: 'value', value: 2 };
  assert.throws(() => applyCustomEvaluation(d, { woundId: 'w-2', custom: f }, ectx(other)), /khoa khác/);
  assert.throws(
    () => applyCustomEvaluation(d, { woundId: 'w-1', custom: f }, ectx(user)),
    /bác sĩ phụ trách/,
    'dùng đúng vết thương của bác sĩ phụ trách',
  );
});

t('MK-12 đánh giá theo mẫu không tạo điểm PWAT và không bị đếm là danh mục cũ', () => {
  const d = applySaveTemplate(
    base(),
    { departmentCode: 'K-NGTH', name: 'Theo dõi vết mổ', criteriaIds: four },
    ctx(editor),
  );
  const f = openForm(tpl(d, 'tpl-1'), d.deptCriteria!);
  f.results['ngth-dau'] = { state: 'value', value: 4 };
  const d2 = applyCustomEvaluation(d, { woundId: 'w-1', custom: f }, ectx(editor));
  assert.deepEqual(pwatSeries(d2.evaluations), { points: [], incomplete: 0, legacy: 0 });
});

t('MK-13 revPWAT: đủ 8 tiêu chí mới có tổng trên 32; thiếu thì hiện số tiêu chí đã chấm', () => {
  const full = buildPwat(
    {
      size: 2,
      depth: 1,
      necroticTissueType: 0,
      necroticTissueAmount: 0,
      granulationTissueType: 1,
      granulationTissueAmount: 2,
      edges: 1,
    } as never,
    ['none'],
  );
  assert.equal(pwatTotalText(full), '7/32');
  const part = buildPwat(
    {
      size: 2,
      depth: null,
      necroticTissueType: 0,
      necroticTissueAmount: 0,
      granulationTissueType: 1,
      granulationTissueAmount: 2,
      edges: 1,
    } as never,
    ['none'],
  );
  assert.equal(part.totalScore, null);
  assert.equal(pwatTotalText(part), 'Chưa đủ dữ liệu · 7/8 tiêu chí');
});

console.log(`${n} ca đạt`);
void ({} as DeptTemplate);

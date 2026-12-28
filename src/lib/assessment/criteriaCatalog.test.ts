// Chạy: node src/lib/assessment/criteriaCatalog.test.ts
// Danh mục tiêu chí dùng chung: 25 tiêu chí 6 nhóm, phân quyền chỉ quản trị viên, mỗi thay đổi một phiên bản,
// khóa liên kết Scan & Marking, không xóa tiêu chí và lựa chọn đã có dữ liệu.
import assert from 'node:assert/strict';
import {
  applyCatalogEdit,
  canConfigureCatalog,
  catalogAt,
  catalogProblems,
  CRITERIA_GROUPS,
  currentCatalog,
  DEFAULT_CATALOG,
  groupCriteria,
  usedCriteria,
  type CriteriaCatalog,
} from './criteriaCatalog.ts';

const admin = { id: 'u-qt', role: 'admin', locked: false } as never;
const doctorEditor = {
  id: 'u-bs1',
  role: 'doctor',
  locked: false,
  templateEditor: true,
  departmentCode: 'K-NGTH',
} as never;
const lockedAdmin = { id: 'u-qt2', role: 'admin', locked: true } as never;
const now = '2026-12-14T03:00:00.000Z';
type D = {
  criteriaCatalogs?: CriteriaCatalog[];
  evaluations: { criteria?: { results: { criterionId: string; value: unknown }[] } }[];
  evaluationDrafts?: { criteria?: { entries: Record<string, { value: unknown }> } }[];
};
// Dữ liệu đã lưu chỉ có phiên bản 1 (trước bộ V1.0) để giữ nguyên các kiểm tra đánh số phiên bản bên dưới.
const empty: D = { criteriaCatalogs: [DEFAULT_CATALOG], evaluations: [], evaluationDrafts: [] };

// Danh mục mặc định: 25 tiêu chí, 6 nhóm theo đúng số lượng từng màn.
assert.equal(DEFAULT_CATALOG.criteria.length, 25);
assert.deepEqual(
  CRITERIA_GROUPS.map((g) => groupCriteria(DEFAULT_CATALOG, g.code).length),
  [4, 6, 3, 5, 3, 2],
);
assert.deepEqual(catalogProblems(DEFAULT_CATALOG), []);
assert.equal(currentCatalog(empty).version, 1);
// Liên kết Scan & Marking: 3 số đo, 4 tỷ lệ mô.
assert.equal(DEFAULT_CATALOG.criteria.filter((c) => c.link?.startsWith('measure.')).length, 3);
assert.equal(DEFAULT_CATALOG.criteria.filter((c) => c.link?.startsWith('tissue.')).length, 4);

// Phân quyền: chỉ quản trị viên đang hoạt động; bác sĩ có cờ templateEditor cũ cũng không.
assert.equal(canConfigureCatalog(admin), true);
assert.equal(canConfigureCatalog(doctorEditor), false);
assert.equal(canConfigureCatalog(lockedAdmin), false);
assert.equal(canConfigureCatalog(null), false);
assert.throws(
  () => applyCatalogEdit(empty, { type: 'setActive', id: 'size-depth', active: false }, { actor: doctorEditor, now }),
  /Chỉ quản trị viên/,
);

// Mỗi thay đổi tạo phiên bản mới; phiên bản cũ giữ nguyên.
const a1 = applyCatalogEdit(
  empty,
  { type: 'update', id: 'size-depth', patch: { name: 'Độ sâu tối đa' } },
  { actor: admin, now },
);
assert.equal(a1.version, 2);
assert.equal(currentCatalog(a1.data).criteria.find((c) => c.id === 'size-depth')!.name, 'Độ sâu tối đa');
assert.equal(catalogAt(a1.data, 1)!.criteria.find((c) => c.id === 'size-depth')!.name, 'Độ sâu');
assert.equal(currentCatalog(a1.data).publishedBy, 'u-qt');
// Không đổi gì: không tăng phiên bản.
const same = applyCatalogEdit(
  a1.data,
  { type: 'update', id: 'size-depth', patch: { name: 'Độ sâu tối đa' } },
  { actor: admin, now },
);
assert.equal(same.version, 2);
assert.equal(same.data, a1.data);

// Thêm tiêu chí: vào cuối nhóm, mã không trùng mọi phiên bản; không thêm tiêu chí liên kết.
const a2 = applyCatalogEdit(
  a1.data,
  {
    type: 'add',
    criterion: {
      group: 'exudate',
      name: 'Màu dịch',
      kind: 'single',
      required: false,
      allowNA: false,
      options: [
        { code: 'a', label: 'Vàng' },
        { code: 'b', label: 'Xanh' },
      ],
    },
  },
  { actor: admin, now },
);
const cur2 = currentCatalog(a2.data);
assert.equal(a2.version, 3);
const exu = groupCriteria(cur2, 'exudate');
assert.equal(exu.length, 4);
assert.equal(exu[3].name, 'Màu dịch');
assert.equal(exu[3].id, 'exudate-tc1');
assert.throws(
  () =>
    applyCatalogEdit(
      a2.data,
      {
        type: 'add',
        criterion: {
          group: 'bed',
          name: 'Tỷ lệ X',
          kind: 'linked',
          link: 'tissue.slough',
          required: false,
          allowNA: false,
        },
      },
      { actor: admin, now },
    ),
  /liên kết kỹ thuật/,
);
// Kiểm hợp lệ: chọn một cần ít nhất 2 lựa chọn; tên trùng trong nhóm.
assert.throws(
  () =>
    applyCatalogEdit(
      a2.data,
      {
        type: 'add',
        criterion: {
          group: 'exudate',
          name: 'Một lựa chọn',
          kind: 'single',
          required: false,
          allowNA: false,
          options: [{ code: 'a', label: 'A' }],
        },
      },
      { actor: admin, now },
    ),
  /ít nhất 2 lựa chọn/,
);
assert.throws(
  () =>
    applyCatalogEdit(
      a2.data,
      {
        type: 'add',
        criterion: { group: 'exudate', name: 'màu dịch', kind: 'yes_no', required: false, allowNA: false },
      },
      { actor: admin, now },
    ),
  /cùng tên/,
);

// Khóa liên kết Scan & Marking: đổi tên được, đổi kiểu, đơn vị, nhóm không được, không xóa.
const a3 = applyCatalogEdit(
  a2.data,
  { type: 'update', id: 'size-area', patch: { name: 'Diện tích vết thương' } },
  { actor: admin, now },
);
assert.equal(a3.version, 4);
assert.throws(
  () =>
    applyCatalogEdit(a3.data, { type: 'update', id: 'size-area', patch: { kind: 'number' } }, { actor: admin, now }),
  /bị khóa/,
);
assert.throws(
  () =>
    applyCatalogEdit(a3.data, { type: 'update', id: 'bed-gran-pct', patch: { unit: 'cm²' } }, { actor: admin, now }),
  /bị khóa/,
);
assert.throws(
  () => applyCatalogEdit(a3.data, { type: 'delete', id: 'size-area' }, { actor: admin, now }),
  /không xóa được/,
);

// Sắp xếp trong nhóm.
const a4 = applyCatalogEdit(a3.data, { type: 'move', id: 'exudate-tc1', dir: -1 }, { actor: admin, now });
assert.deepEqual(
  groupCriteria(currentCatalog(a4.data), 'exudate').map((c) => c.id),
  ['exu-amount', 'exu-type', 'exudate-tc1', 'exu-odor'],
);

// Không xóa vĩnh viễn tiêu chí đã có dữ liệu hoặc đã phát hành ở phiên bản cũ; chỉ ngừng sử dụng.
assert.throws(
  () => applyCatalogEdit(a4.data, { type: 'delete', id: 'exudate-tc1' }, { actor: admin, now }),
  /không xóa vĩnh viễn/,
);
const off = applyCatalogEdit(a4.data, { type: 'setActive', id: 'exudate-tc1', active: false }, { actor: admin, now });
assert.equal(groupCriteria(currentCatalog(off.data), 'exudate').length, 3);
assert.equal(groupCriteria(currentCatalog(off.data), 'exudate', true).length, 4);
// Tiêu chí là điều kiện của tiêu chí khác: không ngừng được.
assert.throws(
  () => applyCatalogEdit(off.data, { type: 'setActive', id: 'exu-amount', active: false }, { actor: admin, now }),
  /điều kiện áp dụng/,
);
// Nhóm phải còn ít nhất một tiêu chí đang dùng.
const course1 = applyCatalogEdit(
  off.data,
  { type: 'setActive', id: 'course-healing', active: false },
  { actor: admin, now },
);
assert.throws(
  () =>
    applyCatalogEdit(course1.data, { type: 'setActive', id: 'course-progress', active: false }, { actor: admin, now }),
  /ít nhất một tiêu chí/,
);

// Dữ liệu đã dùng: không đổi kiểu dữ liệu, không bỏ lựa chọn đã có dữ liệu.
const withData: D = {
  ...off.data,
  evaluations: [
    {
      criteria: {
        results: [
          { criterionId: 'exu-type', value: 'purulent' },
          { criterionId: 'size-depth', value: 1.2 },
        ],
      },
    },
  ],
  evaluationDrafts: [{ criteria: { entries: { 'peri-skin': { value: ['dry'] } } } }],
};
const used = usedCriteria(withData);
assert.ok(used.get('exu-type')!.has('purulent'));
assert.ok(used.get('peri-skin')!.has('dry'));
assert.throws(
  () =>
    applyCatalogEdit(
      withData,
      {
        type: 'update',
        id: 'size-depth',
        patch: {
          kind: 'single',
          options: [
            { code: 'a', label: 'Nông' },
            { code: 'b', label: 'Sâu' },
          ],
        },
      },
      { actor: admin, now },
    ),
  /không đổi được kiểu dữ liệu/,
);
const exuType = currentCatalog(withData).criteria.find((c) => c.id === 'exu-type')!;
assert.throws(
  () =>
    applyCatalogEdit(
      withData,
      { type: 'update', id: 'exu-type', patch: { options: exuType.options!.filter((o) => o.code !== 'purulent') } },
      { actor: admin, now },
    ),
  /chỉ ngừng sử dụng/,
);
// Ngừng lựa chọn đã có dữ liệu thì được (phiếu cũ vẫn đọc được tên).
const stop = applyCatalogEdit(
  withData,
  {
    type: 'update',
    id: 'exu-type',
    patch: { options: exuType.options!.map((o) => (o.code === 'purulent' ? { ...o, inactive: true } : o)) },
  },
  { actor: admin, now },
);
assert.ok(
  currentCatalog(stop.data)
    .criteria.find((c) => c.id === 'exu-type')!
    .options!.find((o) => o.code === 'purulent')!.inactive,
);
// Tiêu chí mới, chưa có dữ liệu, chỉ có ở phiên bản hiện hành: xóa được.
const fresh = applyCatalogEdit(
  empty,
  {
    type: 'add',
    criterion: { group: 'course', name: 'Ghi nhận thêm', kind: 'yes_no', required: false, allowNA: false },
  },
  { actor: admin, now },
);
const del = applyCatalogEdit(fresh.data, { type: 'delete', id: 'course-tc1' }, { actor: admin, now });
assert.equal(groupCriteria(currentCatalog(del.data), 'course').length, 2);
assert.equal(currentCatalog(del.data).version, 3);

console.log('criteriaCatalog: đạt');

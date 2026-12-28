// Chạy: node src/lib/research/dataDictionary.test.ts
import assert from 'node:assert/strict';
import { DATASET_CODES } from './datasetNames.ts';
import { ALL_QUESTIONS, UNABLE } from '../assessment/clinicalQuestions.ts';
import { currentCatalog, onAssessmentForm } from '../assessment/criteriaCatalog.ts';
import { dataPackage, dataTables, LABEL_JSON, labelJsonFields } from './dataDictionary.ts';

// Cột không có mô tả thì dataTables ném lỗi.
const tables = dataTables();
assert.deepEqual(
  tables.map((t) => t.path),
  ['labels.csv', 'patients.csv', 'wounds.csv', 'plans.csv', 'sessions.csv', 'reports.csv'],
);
for (const t of tables) {
  const names = t.fields.map((f) => f.name);
  assert.equal(new Set(names).size, names.length, `${t.path}: trùng tên cột`);
  for (const f of t.fields) {
    const values = f.categories?.map((c) => c.value) ?? [];
    assert.equal(new Set(values).size, values.length, `${t.path}.${f.name}: trùng mã`);
    assert.ok(
      f.categories === undefined || (f.categories.length && f.categories.every((c) => c.label)),
      `${t.path}.${f.name}: mã thiếu nghĩa`,
    );
  }
  for (const key of [t.primaryKey, ...(t.foreignKeys ?? []).map((k) => k.fields)].flat())
    assert.ok(names.includes(key), `${t.path}: khóa ${key}`);
  for (const { reference } of t.foreignKeys ?? [])
    assert.ok(
      tables.some(
        (x) =>
          x.path === `${reference.resource}.csv` && reference.fields.every((k) => x.fields.some((f) => f.name === k)),
      ),
    );
}

const field = (path: string, name: string) => tables.find((t) => t.path === path)!.fields.find((f) => f.name === name)!;
assert.deepEqual(
  field('patients.csv', 'smoking').categories!.map((c) => c.value),
  ['never', 'former', 'current'],
);
assert.deepEqual(field('patients.csv', 'smoking').missingValues, ['', UNABLE]);
assert.equal(field('patients.csv', 'mobility').missingValues, undefined, 'câu không có Không thể đánh giá');
assert.match('diabetes|pad', new RegExp(`^(${field('patients.csv', 'comorbidity').constraints!.pattern})$`));
assert.doesNotMatch('diabetes|la', new RegExp(`^(${field('patients.csv', 'comorbidity').constraints!.pattern})$`));
assert.equal(field('wounds.csv', 'surgery_day').unit, 'ngày');
assert.deepEqual(
  [field('sessions.csv', 'pain_max').constraints!.minimum, field('sessions.csv', 'pain_max').constraints!.maximum],
  [0, 10],
);
assert.equal(
  tables
    .slice(1)
    .flatMap((t) => t.fields)
    .filter((f) =>
      Object.values(ALL_QUESTIONS)
        .flat()
        .some((q) => q.label === f.title),
    ).length >= Object.values(ALL_QUESTIONS).flat().length,
  true,
  'mọi câu hỏi có cột',
);

// Mỗi tiêu chí trên phiếu hiện hành có mã xuất, và mọi lựa chọn có chỉ số.
for (const c of currentCatalog({}).criteria.filter(onAssessmentForm)) {
  const rule = DATASET_CODES.find((r) => r.id === c.id);
  assert.ok(rule, `${c.id}: chưa có mã xuất`);
  if (Array.isArray(rule.values))
    for (const o of c.options ?? []) assert.ok(rule.values.includes(o.code), `${c.id}.${o.code}: chưa có mã xuất`);
}

assert.throws(() => labelJsonFields([{ image_id: '1', cot_la: 1 }]), /cot_la/);
const pack = dataPackage([{ image_id: '1', outline: [] }], '2026-12-26T00:00:00Z');
assert.equal(new Set(pack.resources.map((r) => r.name)).size, pack.resources.length);
assert.ok(pack.resources.every((r) => /^[a-z0-9._-]+$/.test(r.name)));
assert.ok(Object.values(LABEL_JSON).every((s) => s.title));
console.log('dataDictionary: đạt');

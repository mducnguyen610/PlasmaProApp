// Chạy: node src/lib/assessment/recordRules.test.ts
import assert from 'node:assert/strict';
import { measureVersionOf, sameMeasure } from './assessmentMeasurement.ts';
import { QUESTION_VERSION, questionsFor } from './clinicalQuestions.ts';
import { currentCatalog } from './criteriaCatalog.ts';
import {
  CLOCK_SKEW_MS,
  evaluationProblem,
  imageProblem,
  marksProblem,
  timeProblem,
  woundCodesProblem,
  sessionFlags,
  sessionProblem,
} from './recordRules.ts';
import type { WoundImage } from '../types.ts';

const NOW = Date.parse('2026-12-26T08:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

// 1. Thời điểm.
assert.equal(timeProblem(null, NOW, 'Giờ'), null);
assert.equal(timeProblem(iso(NOW + CLOCK_SKEW_MS), NOW, 'Giờ'), null, 'đúng giới hạn lệch đồng hồ');
assert.match(timeProblem(iso(NOW + CLOCK_SKEW_MS + 1), NOW, 'Giờ')!, /sau thời điểm hiện tại/);
assert.match(timeProblem('1990-01-01T00:00:00Z', NOW, 'Giờ')!, /quá xa/);
assert.match(timeProblem('hôm qua', NOW, 'Giờ')!, /không hợp lệ/);

// 2. Ảnh và phần đánh dấu.
const file = { width: 100, height: 80, rotated: false, sha256: 'a' };
assert.equal(imageProblem({ width: 100, height: 80 }, file, NOW), null);
assert.match(imageProblem({ width: 80, height: 100 }, file, NOW)!, /Kích thước/);
assert.equal(imageProblem({ width: 80, height: 100 }, { ...file, rotated: true }, NOW), null);
assert.equal(marksProblem({ areaCm2: 0, dims: { lengthCm: 2.5, widthCm: null } }), null);
for (const bad of [
  { areaCm2: -1 },
  { dims: { lengthCm: NaN } },
  { stampEstimate: { areaCm2: '4' } },
  { frameFit: 'la' },
  [],
])
  assert.ok(marksProblem(bad), JSON.stringify(bad));

// 3. Mã vị trí, nguyên nhân.
assert.equal(woundCodesProblem({}), null);
assert.equal(
  woundCodesProblem({
    locationCode: { region: 'lower_limb', site: 'lower_leg', side: 'left' },
    cause: { group: 'burn', subtype: null },
  }),
  null,
);
assert.ok(
  woundCodesProblem({ locationCode: { region: 'trunk', site: 'lower_leg', side: 'left' } }),
  'vị trí không thuộc vùng',
);
assert.ok(woundCodesProblem({ cause: { group: 'burn', subtype: 'incision' } }), 'nguyên nhân cụ thể không thuộc nhóm');

// 4. Phiếu.
const catalog = currentCatalog({});
type Result = { criterionId: string; catalogVersion: string | number; source: string; status: string; value: unknown };
const results = (): Result[] =>
  catalog.criteria
    .filter((c) => c.required)
    .map((c) => ({
      criterionId: c.id,
      catalogVersion: catalog.version,
      source: 'doctor',
      status: 'unable',
      value: null,
    }));
const form = (list: Result[], extra = {}) => ({
  catalogVersion: String(catalog.version),
  evaluatedAt: iso(NOW),
  areaCm2: null,
  trend: 'insufficient',
  imageId: null,
  captureSetId: null,
  content: {
    areaCm2: null,
    criteria: { kind: 'criteria', catalogVersion: catalog.version, imageId: null, captureSetId: null, results: list },
  },
  ...extra,
});
const check = (list: Result[], extra = {}) => evaluationProblem(form(list, extra), { now: NOW });
const withValue = (id: string, status: string, value: unknown) =>
  results().map((r) => (r.criterionId === id ? { ...r, status, value } : r));
assert.equal(check(results()), null);
assert.match(check([])!, /chưa nhập/);
assert.match(check([...results(), results()[0]])!, /hai lần/);
assert.match(check([...results(), { ...results()[0], criterionId: 'la' }])!, /không thuộc danh mục/);
assert.ok(check(withValue('course-progress', 'assessed', 'ma-la')), 'mã lựa chọn lạ');
assert.ok(check(withValue('course-progress', 'unable', 'improved')), 'có giá trị khi không đánh giá được');
assert.match(check(results(), { trend: 'worsening' })!, /Tiến triển/);
assert.match(check(results(), { areaCm2: 4 })!, /Diện tích/);
assert.match(check(results(), { catalogVersion: '999' })!, /Phiên bản danh mục/);
assert.match(check(results(), { imageId: 'IMG1' })!, /Ảnh/);
for (const content of [null, {}, { criteria: { kind: 'criteria', results: [null] } }])
  assert.ok(check([], { content }), 'nội dung sai kiểu không làm hỏng yêu cầu');

// 5. Mã số đo không đổi khi cơ sở dữ liệu (jsonb) xếp lại khóa; phiếu cũ mang mã "m" vẫn nhận ra.
const image = { areaCm2: 4, dims: { lengthCm: 2, widthCm: 3 }, status: 'ready' } as unknown as WoundImage;
const reordered = { status: 'ready', dims: { widthCm: 3, lengthCm: 2 }, areaCm2: 4 } as unknown as WoundImage;
assert.equal(measureVersionOf(image), measureVersionOf(reordered));
assert.ok(measureVersionOf(image)!.startsWith('n'));
assert.ok(sameMeasure(measureVersionOf(image), reordered));
assert.ok(!sameMeasure(measureVersionOf(image), { ...image, areaCm2: 5 } as WoundImage));
assert.ok(sameMeasure('m1adyqh', image), 'mã do bản trước 26/12/2026 tính');
assert.ok(!sameMeasure('m0', image), 'mã cũ sai');
assert.ok(sameMeasure(null, undefined) && !sameMeasure(null, image));

// 6. Bộ câu hỏi máy chủ dùng để kiểm trùng bộ câu ứng dụng hiện.
assert.ok(Number.isInteger(QUESTION_VERSION) && QUESTION_VERSION > 0);
assert.ok(
  questionsFor('wound', { cause: { group: 'diabetic', subtype: null, at: '', by: '' } }).some(
    (q) => q.id === 'foot_pulse',
  ),
);
assert.ok(!questionsFor('wound', {}).some((q) => q.id === 'foot_pulse'));

// 7. Giờ và thời lượng phiên: không thể có thật thì chặn, đáng ngờ thì chỉ đánh dấu.
{
  const at = Date.parse('2026-12-27T03:00:00Z');
  const run = {
    startedAt: '2026-12-27T02:50:00Z',
    endedAt: '2026-12-27T02:53:00Z',
    durationSec: 180,
    status: 'completed',
  };
  assert.equal(sessionProblem(run, at), null);
  assert.equal(sessionProblem({ ...run, durationSec: 0, status: 'interrupted' }, at), null);
  for (const extra of [
    { startedAt: '2099-01-01T00:00:00Z' },
    { startedAt: '2019-12-31T00:00:00Z' },
    { endedAt: '2026-12-27T02:00:00Z' },
    { durationSec: 0 },
  ])
    assert.ok(sessionProblem({ ...run, ...extra }, at), JSON.stringify(extra));
  assert.deepEqual(sessionFlags(run), []);
  assert.equal(sessionFlags({ ...run, durationSec: 40_000 }).length, 2);
  assert.equal(sessionFlags({ ...run, endedAt: null }).length, 0);
}
console.log('recordRules: đạt');

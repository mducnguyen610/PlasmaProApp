// Chạy: node src/lib/assessment/pwat.test.ts
// revPWAT 2013, © Houghton: danh mục 8 tiêu chí, điểm nguyên 0..4, tổng 0..32, null không thành 0, da quanh vết theo số yếu tố.
import assert from 'node:assert/strict';
import {
  buildPwat,
  isPwatScore,
  PWAT_FIELDS,
  PWAT_ITEMS,
  PWAT_MAX,
  PWAT_VERSION,
  pwatProblems,
  pwatSeries,
  pwatTotal,
  pwatTotalText,
  signedDelta,
  SKIN_FACTORS,
  skinScore,
  type PwatAssessment,
  type PwatDirectField,
  type PwatScore,
} from './pwat.ts';

let n = 0;
const t = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log('ok', name);
};
const direct = PWAT_FIELDS.filter((f) => f !== 'periwoundSkinViability') as PwatDirectField[];
const all = (v: PwatScore | null) =>
  Object.fromEntries(direct.map((f) => [f, v])) as Record<PwatDirectField, PwatScore | null>;
const factors = (k: number) => SKIN_FACTORS.slice(0, k).map((x) => x.code);

t('PW-01 đủ 8 tiêu chí đúng thứ tự, mỗi tiêu chí 5 mức 0..4', () => {
  assert.deepEqual(
    [...PWAT_FIELDS],
    [
      'size',
      'depth',
      'necroticTissueType',
      'necroticTissueAmount',
      'granulationTissueType',
      'granulationTissueAmount',
      'edges',
      'periwoundSkinViability',
    ],
  );
  assert.equal(PWAT_ITEMS.length, 8);
  for (const it of PWAT_ITEMS) {
    assert.deepEqual(
      it.levels.map((l) => l.score),
      [0, 1, 2, 3, 4],
      it.field,
    );
    assert.ok(it.vi && it.en && it.guide && it.hint, it.field);
  }
  assert.equal(PWAT_MAX, 32);
});
t('PW-02 chỉ số nguyên 0..4 là điểm hợp lệ', () => {
  for (const v of [0, 1, 2, 3, 4]) assert.ok(isPwatScore(v));
  for (const v of [-1, 5, 1.5, NaN, '2', null, undefined]) assert.equal(isPwatScore(v), false, String(v));
});
t('PW-03 tất cả 0 thì tổng 0; tất cả 4 thì tổng 32', () => {
  const z = buildPwat(all(0), ['none']);
  assert.equal(z.totalScore, 0);
  assert.equal(z.status, 'complete');
  const m = buildPwat(all(4), factors(6));
  assert.equal(m.totalScore, 32);
  assert.equal(m.scores.periwoundSkinViability, 4);
});
t('PW-04 một tiêu chí null thì không có tổng, trạng thái chưa đủ; 0 không bị coi là thiếu', () => {
  for (const f of direct) {
    const p = buildPwat({ ...all(0), [f]: null }, ['none']);
    assert.equal(p.totalScore, null, f);
    assert.equal(p.status, 'incomplete');
    assert.equal(pwatTotalText(p), 'Chưa đủ dữ liệu · 7/8 tiêu chí');
  }
  const s = buildPwat(all(2), ['not_assessed']);
  assert.equal(s.scores.periwoundSkinViability, null);
  assert.equal(s.totalScore, null);
  assert.equal(pwatTotal({ ...all(0), periwoundSkinViability: 0 }), 0);
});
t('PW-05 da quanh vết thương: 0→0, 1→1, 2-3→2, 4-5→3, 6+→4', () => {
  const exp = [0, 1, 2, 2, 3, 3, 4, 4, 4, 4, 4, 4];
  exp.forEach((s, k) => assert.equal(skinScore(k), s, `số yếu tố ${k}`));
  assert.throws(() => skinScore(-1));
  assert.throws(() => skinScore(1.5));
  assert.equal(SKIN_FACTORS.length, 11);
  for (let k = 0; k <= 11; k++) {
    const p = buildPwat(all(0), k === 0 ? ['none'] : factors(k));
    assert.equal(p.scores.periwoundSkinViability, exp[k] ?? 4);
    assert.equal(p.selectedSkinFactors.length, k);
    assert.deepEqual(pwatProblems(p), []);
  }
});
t('PW-06 "Không có bất thường" (0 điểm) khác "Chưa đủ thông tin" (null)', () => {
  const none = buildPwat(all(1), ['none']);
  const na = buildPwat(all(1), ['not_assessed']);
  assert.equal(none.scores.periwoundSkinViability, 0);
  assert.equal(none.totalScore, 7);
  assert.equal(na.scores.periwoundSkinViability, null);
  assert.equal(na.totalScore, null);
});
t(
  'PW-07 biên diện tích theo bảng gốc: 4 khoảng ghi nguyên văn, biên 2,0 và 10,0 nằm ở hai mức (chờ xác nhận), ứng dụng không tự chấm từ số đo',
  () => {
    const size = PWAT_ITEMS.find((i) => i.field === 'size')!;
    assert.match(size.levels[0].en, /<0\.3/);
    assert.equal(size.levels[1].en, '0.3 to 2.0 cm²');
    assert.equal(size.levels[2].en, '2.0 to 10.0 cm²');
    assert.equal(size.levels[3].en, '10.0 to 20.0 cm²');
    assert.equal(size.levels[4].en, '>20.0 cm²');
    assert.match(size.guide, /hai khoảng/);
    // Không có hàm nào trong danh mục chuyển diện tích thành điểm.
    assert.equal(
      Object.keys(exportsOf()).some((k) => /area.*score|score.*area/i.test(k)),
      false,
    );
  },
);
t('PW-08 tỷ lệ mô: mô hoại tử tăng dần, mô hạt đảo chiều (dưới 25% là 4 điểm)', () => {
  const nec = PWAT_ITEMS.find((i) => i.field === 'necroticTissueAmount')!;
  const gra = PWAT_ITEMS.find((i) => i.field === 'granulationTissueAmount')!;
  assert.deepEqual(
    nec.levels.slice(1).map((l) => l.en.split(' of')[0]),
    ['<25%', '25% to 50%', '>50% and <75%', '75% to 100%'],
  );
  assert.deepEqual(
    gra.levels.slice(1).map((l) => l.en.split(' of')[0]),
    ['75% to 100%', '>50% and <75%', '25% to 50%', '<25%'],
  );
});
t('PW-09 tầng lưu bắt tổng sửa tay, điểm lạ, yếu tố không khớp, nguồn không phải bác sĩ, sai phiên bản', () => {
  const ok = buildPwat(all(2), factors(2));
  assert.deepEqual(pwatProblems(ok), []);
  const bad = (p: Partial<PwatAssessment>) => pwatProblems({ ...ok, ...p } as PwatAssessment);
  assert.ok(bad({ totalScore: 17 }).length);
  assert.ok(bad({ scores: { ...ok.scores, size: 7 as never } }).length);
  assert.ok(bad({ scores: { ...ok.scores, size: 2.5 as never } }).length);
  assert.ok(bad({ selectedSkinFactors: factors(4) }).length);
  assert.ok(bad({ selectedSkinFactors: ['callus', 'callus'] as never }).length);
  assert.ok(bad({ source: 'ai' as never }).length);
  assert.ok(bad({ version: 'revPWAT-2000' as never }).length);
  assert.ok(bad({ status: 'incomplete' }).length);
  assert.ok(pwatProblems(undefined).length);
});
t('PW-10 biểu đồ: chỉ bản ghi đủ 8 tiêu chí, mỗi ngày một điểm (lần sau cùng), bỏ qua thiếu và danh mục cũ', () => {
  const full = (v: PwatScore) => ({ pwat: buildPwat(all(v), ['none']) });
  const evals = [
    { id: 'a', date: '2026-11-01', evaluatedAt: '2026-11-01T08:00:00Z', labels: full(3) },
    { id: 'b', date: '2026-11-01', evaluatedAt: '2026-11-01T09:00:00Z', labels: full(2) },
    { id: 'c', date: '2026-11-08', labels: { pwat: buildPwat({ ...all(1), size: null }, ['none']) } },
    { id: 'd', date: '2026-11-10' },
    { id: 'e', date: '2026-11-12', labels: {} },
    { id: 'f', date: '2026-11-15', labels: full(1) },
  ];
  const s = pwatSeries(evals);
  assert.deepEqual(s.points, [
    { id: 'b', date: '2026-11-01', total: 14 },
    { id: 'f', date: '2026-11-15', total: 7 },
  ]);
  assert.equal(s.incomplete, 1);
  assert.equal(s.legacy, 2);
  assert.equal(signedDelta(7 - 14), '−7');
  assert.equal(signedDelta(3), '+3');
  assert.equal(signedDelta(0), '0');
});
t('PW-11 phiên bản thang ghi trong mỗi bản ghi', () => {
  assert.equal(buildPwat(all(0), ['none']).version, PWAT_VERSION);
  assert.equal(PWAT_VERSION, 'revPWAT-2013-v2.0');
});

function exportsOf() {
  return { buildPwat, isPwatScore, pwatProblems, pwatSeries, pwatTotal, pwatTotalText, signedDelta, skinScore };
}

console.log(`pwat: ${n}/${n} đạt`);

// Chạy: node src/lib/research/surveyIntegrity.test.ts
// P1-01 nháp chỉnh sửa khảo sát tách khỏi phản hồi đã gửi, P1-02 điều kiện tối thiểu và tỷ lệ phản hồi.
// Mỗi ca chạy độc lập; ca lỗi được ghi lại, tệp kết thúc với mã lỗi.
import assert from 'node:assert/strict';
import { TRIAL_CATALOG } from '../assessment/criteriaCatalog.ts';
import { experienceCsv, saveExperience, scoreSUS, type Experience } from './experienceSurvey.ts';
import * as S from './criteriaSurvey.ts';
import type { Account, AppData, Evaluation } from '../types.ts';

let pass = 0;
const fails: string[] = [];
const t = (name: string, fn: () => void) => {
  try {
    fn();
    pass++;
    console.log('ok', name);
  } catch (e) {
    fails.push(name);
    console.log('LỖI', name, '|', e instanceof Error ? e.message.split('\n')[0] : String(e));
  }
};
const fn = <T>(name: string): T => {
  const f = (S as Record<string, unknown>)[name];
  if (typeof f !== 'function') throw new Error(`chưa có hàm ${name}`);
  return f as T;
};

const now = '2026-12-16T03:00:00.000Z',
  later = '2026-12-16T05:00:00.000Z';
const admin = { id: 'u-qt', role: 'admin', name: 'QT', username: 'qt', locked: false } as Account;
const doc = (i: number, dep: string, extra: Partial<Account> = {}) =>
  ({
    id: `u-bs${i}`,
    role: 'doctor',
    name: `BS${i}`,
    username: `bs${i}`,
    locked: false,
    departmentCode: dep,
    ...extra,
  }) as Account;
type D = Pick<
  AppData,
  'evaluations' | 'criteriaCatalogs' | 'surveyCampaigns' | 'surveyResponses' | 'accounts' | 'images'
>;
const V = TRIAL_CATALOG.version;
const CORE_IDS = TRIAL_CATALOG.criteria.filter((c) => c.active && c.tier === 'core').map((c) => c.id);
const EXTRA_IDS = TRIAL_CATALOG.criteria.filter((c) => c.active && c.tier === 'extra').map((c) => c.id);
const ev = (id: string, doctorId: string, at = now): Evaluation =>
  ({
    id,
    woundId: 'w',
    date: at.slice(0, 10),
    evaluatedAt: at,
    doctorId,
    areaCm2: null,
    characteristics: '',
    symptoms: '',
    symptomSource: '',
    trend: 'stable',
    instructions: '',
    visibleToPatient: false,
    criteria: {
      kind: 'criteria',
      catalogVersion: V,
      imageId: null,
      measureVersion: null,
      tissueVersion: null,
      tissueCoverage: null,
      symptomSource: null,
      followUp: 'continue',
      reviewDate: 'undetermined',
      visibleToPatient: false,
      confirmedBy: doctorId,
      confirmedAt: at,
      results: [],
    },
  }) as unknown as Evaluation;
const base = (accounts: Account[], evs: Evaluation[] = []): D => ({
  ...S.ensureDefaultCampaign({ evaluations: evs } as D, now),
  accounts: [admin, ...accounts],
  images: [],
});
const full = (r: S.SurveyResponse): S.SurveyResponse => ({
  ...r,
  partA: { departmentId: r.departmentId, woundGroups: ['pressure'], localScale: 'none' },
  criteria: Object.fromEntries([
    ...CORE_IDS.map((id) => [id, { placement: 'keep_core' }]),
    ...EXTRA_IDS.map((id) => [id, { placement: 'keep_extra' }]),
  ]) as never,
  likert: { D1: 4, D2: 4, D3: 5, D4: 3, D5: 4, D6: 4, D7: 'no_basis', D8: 2, D9: 5 },
});
const campaign = (d: D) => S.openCampaign(d)!;
const submit = (d: D, a: Account, edit?: (r: S.SurveyResponse) => S.SurveyResponse, at = now): D => {
  const r0 =
    S.responseOf(d, campaign(d).id, a.id) ??
    S.newResponse({ id: 'r-' + a.id, campaign: campaign(d), doctor: a, now: at });
  const r = (edit ?? ((x: S.SurveyResponse) => x))(full(r0));
  return S.applySubmitResponse(d, r, { actor: a, now: at });
};
const stats = (d: D) => S.placementResults(d, TRIAL_CATALOG, S.submittedResponses(d, { campaignId: campaign(d).id }));
const rate = (d: D, f: { departmentId?: string } = {}) =>
  fn<
    (
      d: D,
      c: S.SurveyCampaign,
      f?: { departmentId?: string },
    ) => { numerator: number; denominator: number; pct: number | null }
  >('responseRate')(d, S.campaignsOf(d)[0], f);

// ===== P1-01 =====
const b1 = doc(1, 'K-NGTH');
const sent = () => submit(base([b1], [ev('e1', 'u-bs1')]), b1);
t('P1-01a gửi lần đầu: đã gửi, revision 1', () => {
  const r = S.responseOf(sent(), S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
  assert.equal(r.status, 'submitted');
  assert.equal(r.revision, 1);
});
t('P1-01b mở lại, xóa câu trả lời bắt buộc, tự lưu: bản đã gửi, thống kê, CSV không đổi', () => {
  const d = sent();
  const off = S.responseOf(d, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
  const before = {
    st: JSON.stringify(stats(d)),
    csv: S.surveyCsv(d, S.submittedResponses(d)),
    off: JSON.stringify(off),
  };
  const editing = {
    ...off,
    likert: { ...off.likert, D1: undefined },
    criteria: { ...off.criteria, [CORE_IDS[0]]: { placement: 'remove' as const } },
  } as S.SurveyResponse;
  delete (editing.likert as Record<string, unknown>).D1;
  const d2 = S.applySaveResponse(d, editing, { actor: b1, now: later });
  const off2 = S.responseOf(d2, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
  assert.equal(off2.likert.D1, 4, 'câu trả lời đã gửi còn nguyên');
  assert.equal(off2.criteria[CORE_IDS[0]].placement, 'keep_core');
  assert.equal(off2.revision, 1);
  assert.equal(off2.submittedAt, now);
  assert.equal(JSON.stringify(stats(d2)), before.st, 'thống kê không đổi');
  assert.equal(S.surveyCsv(d2, S.submittedResponses(d2)), before.csv, 'CSV không đổi');
});
t('P1-01c bản đang sửa giữ riêng, mở lại thấy đúng thay đổi chưa gửi', () => {
  const d = sent();
  const off = S.responseOf(d, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
  const d2 = S.applySaveResponse(d, { ...off, open: { other: 'Ý kiến mới' } }, { actor: b1, now: later });
  // "Thoát ứng dụng và mở lại": dữ liệu đi qua JSON như khi lưu xuống bộ nhớ.
  const reopened = JSON.parse(JSON.stringify(d2)) as D;
  const form = fn<(r: S.SurveyResponse) => S.SurveyResponse>('responseForm')(
    S.responseOf(reopened, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!,
  );
  assert.equal(form.open.other, 'Ý kiến mới');
  assert.equal(S.responseOf(reopened, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!.open.other, undefined);
  assert.equal(S.doctorSurveyState(reopened as never, 'u-bs1').status, 'submitted');
  assert.equal((S.doctorSurveyState(reopened as never, 'u-bs1') as { editing?: boolean }).editing, true);
});
t('P1-01d hủy chỉnh sửa: khôi phục bản đã gửi, không mất phản hồi', () => {
  const d = sent();
  const off = S.responseOf(d, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
  const d2 = S.applySaveResponse(d, { ...off, open: { other: 'Bỏ' } }, { actor: b1, now: later });
  const d3 = fn<(d: D, campaignId: string, ctx: { actor: Account; now: string }) => D>('applyDiscardResponseEdit')(
    d2,
    S.DEFAULT_CAMPAIGN_ID,
    { actor: b1, now: later },
  );
  const r = S.responseOf(d3, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
  assert.equal(r.status, 'submitted');
  assert.equal(JSON.stringify({ ...r, history: undefined }), JSON.stringify({ ...off, history: undefined }));
  assert.equal((r as { edit?: unknown }).edit, undefined);
});
t(
  'P1-01e gửi lại hợp lệ: cập nhật bản chính thức, revision tăng đúng một, giữ lần gửi đầu, không tăng số bác sĩ, lưu lịch sử',
  () => {
    const d = sent();
    const off = S.responseOf(d, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
    const d2 = S.applySaveResponse(d, { ...off, likert: { ...off.likert, D1: 2 } }, { actor: b1, now: later });
    const r2 = S.responseOf(d2, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
    const d3 = S.applySubmitResponse(
      d2,
      { ...fn<(r: S.SurveyResponse) => S.SurveyResponse>('responseForm')(r2) },
      { actor: b1, now: later },
    );
    const r3 = S.responseOf(d3, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
    assert.equal(r3.likert.D1, 2);
    assert.equal(r3.revision, 2);
    assert.equal(r3.firstSubmittedAt, now);
    assert.equal(r3.submittedAt, later);
    assert.equal((r3 as { edit?: unknown }).edit, undefined);
    assert.equal(S.submittedResponses(d3).length, 1);
    assert.deepEqual(
      ((r3 as { history?: { revision: number }[] }).history ?? []).map((h) => h.revision),
      [1],
    );
  },
);
t('P1-01f đóng đợt khi đang sửa: không gửi lại được, bản chính thức giữ nguyên, nháp không thành chính thức', () => {
  const d = sent();
  const off = S.responseOf(d, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
  const d2 = S.applySaveResponse(d, { ...off, likert: { ...off.likert, D1: 1 } }, { actor: b1, now: later });
  const d3 = S.applyCampaignStatus(d2, S.DEFAULT_CAMPAIGN_ID, 'closed', { actor: admin, now: later });
  assert.throws(
    () => S.applySubmitResponse(d3, { ...off, likert: { ...off.likert, D1: 1 } }, { actor: b1, now: later }),
    /đã đóng/,
  );
  assert.equal(S.responseOf(d3, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!.likert.D1, 4);
  assert.equal(S.doctorSurveyState(d3 as never, 'u-bs1').status, 'closed');
});
t('P1-01g gửi lại lỗi (thiếu câu trả lời hoặc ghi lỗi): dữ liệu không đổi', () => {
  const d = sent();
  const off = S.responseOf(d, S.DEFAULT_CAMPAIGN_ID, 'u-bs1')!;
  const bad = { ...off, likert: {} };
  const snap = JSON.stringify(d);
  assert.throws(() => S.applySubmitResponse(d, bad, { actor: b1, now: later }));
  assert.equal(JSON.stringify(d), snap);
});

// ===== P1-02 =====
t('P1-02a 0 bác sĩ đủ điều kiện: "Chưa có dữ liệu" (không phải 0%)', () => {
  const r = rate(base([doc(1, 'A')]));
  assert.equal(r.denominator, 0);
  assert.equal(r.pct, null);
});
t('P1-02b 1 bác sĩ đủ điều kiện chưa gửi: 0/1; đã gửi: 1/1', () => {
  const d = base([b1], [ev('e1', 'u-bs1')]);
  assert.deepEqual([rate(d).numerator, rate(d).denominator, rate(d).pct], [0, 1, 0]);
  const d2 = submit(d, b1);
  assert.deepEqual([rate(d2).numerator, rate(d2).denominator, rate(d2).pct], [1, 1, 100]);
});
const five = () => {
  const ds = [1, 2, 3, 4, 5].map((i) => doc(i, i <= 3 ? 'A' : 'B'));
  let d = base(
    ds,
    ds.map((a) => ev('e' + a.id, a.id)),
  );
  for (const a of ds.slice(0, 3)) d = submit(d, a);
  return { d, ds };
};
t('P1-02c 5 đủ điều kiện, 3 gửi: 60%; sửa phản hồi nhiều lần vẫn 60%', () => {
  let { d, ds } = five();
  assert.equal(rate(d).pct, 60);
  for (let k = 0; k < 3; k++) d = submit(d, ds[0], (r) => ({ ...r, open: { other: `lần ${k}` } }), later);
  assert.deepEqual([rate(d).numerator, rate(d).denominator, rate(d).pct], [3, 5, 60]);
});
t(
  'P1-02d đổi số phiếu tối thiểu trước khi có phản hồi: được; sau phản hồi chính thức đầu tiên: khóa, kể cả ở tầng dữ liệu',
  () => {
    const d = base([b1], [ev('e1', 'u-bs1')]);
    const d2 = S.applyCampaignMin(d, S.DEFAULT_CAMPAIGN_ID, 2, { actor: admin, now });
    assert.equal(S.campaignsOf(d2)[0].minEvaluations, 2);
    const d3 = submit(d, b1);
    assert.throws(
      () => S.applyCampaignMin(d3, S.DEFAULT_CAMPAIGN_ID, 3, { actor: admin, now }),
      /khóa|đợt khảo sát mới/,
    );
    assert.equal(
      fn<(d: D, c: S.SurveyCampaign) => string | null>('minLockReason')(d3, S.campaignsOf(d3)[0]) !== null,
      true,
    );
  },
);
t('P1-02e đợt đã đóng: không sửa điều kiện', () => {
  const d = S.applyCampaignStatus(base([b1]), S.DEFAULT_CAMPAIGN_ID, 'closed', { actor: admin, now });
  assert.throws(() => S.applyCampaignMin(d, S.DEFAULT_CAMPAIGN_ID, 2, { actor: admin, now }));
});
t('P1-02f lọc theo khoa: tử số, mẫu số cùng khoa', () => {
  const { d } = five();
  assert.deepEqual([rate(d, { departmentId: 'A' }).numerator, rate(d, { departmentId: 'A' }).denominator], [3, 3]);
  assert.deepEqual(
    [
      rate(d, { departmentId: 'B' }).numerator,
      rate(d, { departmentId: 'B' }).denominator,
      rate(d, { departmentId: 'B' }).pct,
    ],
    [0, 2, 0],
  );
});
t('P1-02g bác sĩ đổi khoa sau khi gửi: tính theo khoa lúc gửi, mỗi bác sĩ một lần', () => {
  const { d } = five();
  const moved = { ...d, accounts: d.accounts!.map((a) => (a.id === 'u-bs1' ? { ...a, departmentCode: 'B' } : a)) };
  assert.deepEqual(
    [rate(moved, { departmentId: 'A' }).numerator, rate(moved, { departmentId: 'A' }).denominator],
    [3, 3],
  );
  assert.equal(rate(moved, { departmentId: 'B' }).denominator, 2);
  assert.equal(rate(moved).denominator, 5);
});
t(
  'P1-02h tài khoản bị khóa: chưa gửi thì ra khỏi mẫu số; đã gửi thì vẫn tính (tử số luôn thuộc mẫu số, không quá 100%)',
  () => {
    const { d } = five();
    const locked = {
      ...d,
      accounts: d.accounts!.map((a) => (a.id === 'u-bs5' || a.id === 'u-bs1' ? { ...a, locked: true } : a)),
    };
    const r = rate(locked);
    assert.deepEqual([r.numerator, r.denominator, r.pct], [3, 4, 75]);
  },
);
t(
  'P1-02i đóng đợt: kết quả lịch sử không đổi khi có phiếu, phản hồi, tài khoản mới sau đó; tạo đợt mới độc lập',
  () => {
    const { d } = five();
    const closed = S.applyCampaignStatus(d, S.DEFAULT_CAMPAIGN_ID, 'closed', { actor: admin, now: later });
    const r0 = rate(closed);
    const grown = {
      ...closed,
      accounts: [...closed.accounts!, doc(6, 'A')],
      evaluations: [
        ...closed.evaluations,
        ev('e6', 'u-bs6', '2026-12-17T01:00:00.000Z'),
        ev('e7', 'u-bs4', '2026-12-17T01:00:00.000Z'),
      ],
    };
    const r1 = rate(grown);
    assert.deepEqual([r1.numerator, r1.denominator], [r0.numerator, r0.denominator]);
    const u0 = S.usageStats(closed, V, { until: later } as never).forms;
    assert.equal(S.usageStats(grown, V, { until: later } as never).forms, u0, 'thống kê sử dụng theo mốc đóng đợt');
    const withNew = S.applyCreateCampaign(
      grown,
      { id: 'ks-2', name: 'Đợt 2', catalogVersion: V, minEvaluations: 2 },
      { actor: admin, now: later },
    );
    const c2 = S.campaignsOf(withNew).find((c) => c.id === 'ks-2')!;
    const r2 = fn<(d: D, c: S.SurveyCampaign) => { numerator: number; denominator: number }>('responseRate')(
      withNew,
      c2,
    );
    assert.equal(r2.numerator, 0);
  },
);
t('P1-02j phản hồi nháp, phiếu mẫu (ảnh mô phỏng) không tính', () => {
  const d = base([b1, doc(2, 'A')], [ev('e1', 'u-bs1'), { ...ev('e2', 'u-bs2'), imageId: 'IMG-DEMO' } as Evaluation]);
  const withImg = { ...d, images: [{ id: 'IMG-DEMO', source: 'demo' }] } as never as D;
  const r0 = S.newResponse({ id: 'r1', campaign: campaign(withImg), doctor: b1, now });
  const drafted = S.applySaveResponse(withImg, r0, { actor: b1, now });
  const r = rate(drafted);
  assert.deepEqual([r.numerator, r.denominator], [0, 1]);
});

t('P1-04 giữ thống kê từng tiêu chí và từng khoa khi sửa phiếu sau đóng đợt', () => {
  const { d } = five();
  const form = d.evaluations[0].criteria!;
  form.usage = { shown: ['peri-edema'], extrasOpened: 1, activeMs: 4000 };
  form.results = [{ criterionId: 'peri-edema', status: 'assessed', value: true, source: 'manual' } as never];
  const closed = S.applyCampaignStatus(d, S.DEFAULT_CAMPAIGN_ID, 'closed', { actor: admin, now: later });
  const c = closed.surveyCampaigns![0];
  const before = S.usageStats(closed, V, { until: later });
  const changed = JSON.parse(JSON.stringify(closed));
  changed.evaluations[0].criteria.results = [];
  changed.accounts[1].departmentCode = 'B';
  assert.deepEqual(S.campaignUsage(changed, c), before);
  assert.equal(S.campaignUsage(changed, c, 'A').forms, 3);
  assert.equal(S.campaignUsage(changed, c, 'B').forms, 2);
  assert.equal(S.campaignUsage(changed, c, 'C').forms, 0);
});
t('P1-05 CSV của đợt đã đóng giữ số phiếu ở thời điểm đóng', () => {
  const closed = S.applyCampaignStatus(five().d, S.DEFAULT_CAMPAIGN_ID, 'closed', { actor: admin, now: later });
  const answers = S.submittedResponses(closed);
  const grown = {
    ...closed,
    evaluations: [...closed.evaluations, ev('moi', answers[0].respondentId, '2026-12-22T01:00:00.000Z')],
  };
  assert.equal(S.surveyCsv(grown, answers), S.surveyCsv(closed, answers));
});

t('Tài khoản chung, hai lượt riêng và không ghi đè khi lưu nháp muộn', () => {
  const actor = doc(1, 'K');
  const d = base([actor], [ev('e', actor.id)]);
  const form = (id: string) => ({
    ...full(S.newResponse({ id, doctor: actor, campaign: campaign(d), now })),
    independent: true,
  });
  const first = S.applySubmitResponse(d, form('one'), { actor, now });
  const next = S.applySaveResponse(first, form('two'), { actor, now: later });
  const final = S.applySubmitResponse(next, form('two'), { actor, now: later });
  assert.equal(S.submittedResponses(final).length, 2);
  assert.deepEqual(final.surveyResponses![0], first.surveyResponses![0]);
  assert.throws(() => S.applySaveResponse(final, form('one'), { actor, now: later }), /đã đóng/);
  assert.throws(() => S.applySubmitResponse(final, form('one'), { actor, now: later }), /đã đóng/);
  assert.equal(final.evaluations, d.evaluations);
});
t('SUS chỉ dùng A1–A10, loại nháp khỏi CSV và bảo vệ phản hồi đã gửi', () => {
  const actor = doc(1, 'K');
  const answers = Object.fromEntries(Array.from({ length: 18 }, (_, i) => [i, i >= 10 ? 'NA' : i % 2 ? 5 : 1]));
  const form: Experience = {
    id: 'a',
    accountId: actor.id,
    version: 'UX-1',
    appVersion: '1',
    page: 4,
    createdAt: now,
    updatedAt: now,
    answers,
    issues: [0],
    other: '',
    comment: '',
  };
  assert.equal(scoreSUS(answers), 0);
  assert.equal(scoreSUS({ ...answers, 0: 3 }), 5);
  assert.equal(scoreSUS({ ...answers, 9: 'NA' }), null);
  const d = saveExperience(base([actor]) as AppData, actor, form, true, now);
  assert.throws(() => saveExperience(d, actor, form, false, later));
  const next = saveExperience(d, actor, { ...form, id: 'draft' }, false, later);
  assert.equal(experienceCsv(next.experienceResponses!).split('\r\n').length, 2);
});

console.log(`surveyIntegrity: đạt ${pass}/${pass + fails.length} ca`);
if (fails.length) {
  console.log('Ca lỗi:', fails.join('; '));
  process.exit(1);
}

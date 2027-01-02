// Chạy: node src/lib/research/criteriaSurvey.test.ts
// Bộ tiêu chí V1.0 (từ 26/12/2026: 11 cốt lõi, 4 bổ sung), phiên bản, khảo sát bác sĩ, thống kê mô tả.
import assert from 'node:assert/strict';
import {
  applyCatalogEdit,
  applyPublishPrepared,
  assessmentPages,
  catalogList,
  tierCriteria,
  currentCatalog,
  DEFAULT_CATALOG,
  ensureTrialCatalog,
  FIRST_TRIAL_CATALOG,
  isV1,
  isV11,
  isV12,
  V1_CATALOG,
  catalogProblems,
  preparedCatalog,
  TRIAL_CATALOG,
  TRIAL_LABEL,
  V11_CATALOG,
  V1_CORE,
  V1_EXTRA,
} from '../assessment/criteriaCatalog.ts';
import {
  applyCampaignMin,
  applyCampaignStatus,
  applyCreateCampaign,
  applySaveResponse,
  applySubmitResponse,
  doctorSurveyState,
  ensureDefaultCampaign,
  likertResults,
  lockedVersions,
  newResponse,
  pct,
  placementResults,
  quantiles,
  responseProblems,
  submittedResponses,
  surveyCriteria,
  surveyCsv,
  surveyReminder,
  usageStats,
  type SurveyResponse,
} from './criteriaSurvey.ts';
import type { Account, AppData, Evaluation } from '../types.ts';

let n = 0;
const t = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log('ok', name);
};
const now = '2026-12-16T03:00:00.000Z';
const admin = { id: 'u-qt', role: 'admin', name: 'QT', username: 'qt', locked: false } as Account;
const bs1 = {
  id: 'u-bs1',
  role: 'doctor',
  name: 'BS1',
  username: 'bs1',
  locked: false,
  departmentCode: 'K-NGTH',
} as Account;
const bs2 = {
  id: 'u-bs2',
  role: 'doctor',
  name: 'BS2',
  username: 'bs2',
  locked: false,
  departmentCode: 'K-CTCH',
} as Account;
type D = Pick<AppData, 'evaluations' | 'criteriaCatalogs' | 'surveyCampaigns' | 'surveyResponses'>;
const V = TRIAL_CATALOG.version;
/** Mục hỏi trên phiếu và trong khảo sát; tỷ lệ mô đi kèm vùng mô nên nằm ở tầng bổ sung. */
const CORE = TRIAL_CATALOG.criteria.filter((c) => c.active && c.tier === 'core').map((c) => c.id);
const EXTRA = TRIAL_CATALOG.criteria.filter((c) => c.active && c.tier === 'extra').map((c) => c.id);
/** Phiếu hoàn thành bằng phiên bản v; shown: tiêu chí đã hiện. */
const ev = (
  id: string,
  doctorId: string,
  v = V,
  opts: {
    shown?: string[];
    extras?: number;
    ms?: number;
    results?: { id: string; status: string; source?: string }[];
  } = {},
): Evaluation =>
  ({
    id,
    woundId: 'w',
    date: '2026-12-16',
    evaluatedAt: now,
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
      catalogVersion: v,
      imageId: null,
      measureVersion: null,
      tissueVersion: null,
      tissueCoverage: null,
      symptomSource: null,
      followUp: 'continue',
      reviewDate: 'undetermined',
      visibleToPatient: false,
      confirmedBy: doctorId,
      confirmedAt: now,
      results: (opts.results ?? []).map((r) => ({
        criterionId: r.id,
        catalogVersion: v,
        name: r.id,
        value: r.status === 'assessed' ? 'x' : null,
        unit: null,
        source: (r.source ?? 'manual') as never,
        status: r.status as never,
        confirmedBy: doctorId,
        confirmedAt: now,
        imageId: null,
        measureVersion: null,
        tissueVersion: null,
      })),
      ...(opts.shown ? { usage: { shown: opts.shown, extrasOpened: opts.extras ?? 0, activeMs: opts.ms ?? 0 } } : {}),
    },
  }) as unknown as Evaluation;
const base = (): D => ensureDefaultCampaign({ evaluations: [] } as D, now);
const fullAnswers = (r: SurveyResponse): SurveyResponse => ({
  ...r,
  partA: { departmentId: 'K-NGTH', woundGroups: ['pressure'], localScale: 'none' },
  criteria: Object.fromEntries([
    ...CORE.map((id) => [id, { placement: 'keep_core' }]),
    ...EXTRA.map((id) => [id, { placement: 'keep_extra' }]),
  ]) as never,
  likert: { D1: 4, D2: 4, D3: 5, D4: 3, D5: 4, D6: 4, D7: 'no_basis', D8: 2, D9: 5 },
});

// ---- Bộ tiêu chí V1.2 ----
t(
  'B01 V1.2: 11 mục cốt lõi bắt buộc, 4 mục bổ sung, 2 mục về hốc, đủ mọi mã cũ để đọc phiếu cũ, mã lựa chọn cũ không mất',
  () => {
    assert.equal(TRIAL_CATALOG.label, TRIAL_LABEL);
    assert.deepEqual([...CORE].sort(), [...V1_CORE].sort());
    assert.ok(TRIAL_CATALOG.criteria.filter((c) => c.tier === 'core').every((c) => c.required && c.active));
    assert.deepEqual(
      TRIAL_CATALOG.criteria
        .filter((c) => c.active && c.tier === 'extra' && !c.link)
        .map((c) => c.id)
        .sort(),
      [...V1_EXTRA, 'size-undermining-clock', 'size-undermining-depth'].sort(),
    );
    assert.deepEqual(
      TRIAL_CATALOG.criteria.filter((c) => c.required && c.tier !== 'core').map((c) => c.id),
      ['size-undermining-depth', 'size-undermining-clock', 'size-depth'],
      'độ sâu và hướng chỉ bắt buộc khi được hỏi',
    );
    for (const o of DEFAULT_CATALOG.criteria) {
      const c = TRIAL_CATALOG.criteria.find((x) => x.id === o.id)!;
      assert.ok(c, o.id);
      assert.equal(c.kind, o.kind);
      assert.equal(c.link, o.link);
      for (const x of o.options ?? [])
        assert.ok(
          c.options!.some((y) => y.code === x.code),
          `${o.id}.${x.code}`,
        );
    }
    assert.equal(new Set(catalogList({}).map((c) => c.label ?? c.version)).size, 5, 'nhãn phiên bản không trùng nhau');
  },
);
t('B02 dữ liệu mới: phiếu mới dùng V1.2; phiên bản 1 vẫn đọc được', () => {
  assert.equal(currentCatalog({}).label, 'V1.2');
  assert.equal(catalogList({}).find((c) => c.version === 1)!.criteria.length, 25);
});
t(
  'B03 nâng cấp dữ liệu đã có danh mục: thêm V1.2 thành phiên bản kỹ thuật mới, không ghi đè, chạy lặp không thêm nữa',
  () => {
    const old = { criteriaCatalogs: [DEFAULT_CATALOG, { ...DEFAULT_CATALOG, version: 2, note: 'QT sửa' }] };
    const up = ensureTrialCatalog(old, now);
    assert.equal(up.criteriaCatalogs!.length, 3);
    assert.equal(up.criteriaCatalogs![2].version, 3);
    assert.equal(up.criteriaCatalogs![2].label, 'V1.2');
    assert.deepEqual(up.criteriaCatalogs!.slice(0, 2), old.criteriaCatalogs);
    assert.equal(ensureTrialCatalog(up, now), up);
  },
);
t(
  'B03b dữ liệu đang dùng V1.0 bản đầu: giữ nội dung bản cũ, đổi nhãn, thêm V1.2 và giữ tiêu chí quản trị viên tự thêm',
  () => {
    const own = {
      id: 'tu-them',
      group: 'symptom',
      name: 'Ngứa',
      kind: 'yes_no',
      required: false,
      allowNA: false,
      active: true,
      tier: 'extra',
    } as const;
    const first = { ...FIRST_TRIAL_CATALOG, label: 'V1.0' };
    const up = ensureTrialCatalog(
      {
        criteriaCatalogs: [
          DEFAULT_CATALOG,
          first,
          { ...first, version: 3, label: undefined, criteria: [...first.criteria, own] },
        ],
      },
      now,
    );
    assert.equal(up.criteriaCatalogs!.length, 4);
    assert.deepEqual(up.criteriaCatalogs![1], { ...first, label: 'V1.0 (bản đầu)' });
    const cur = currentCatalog(up);
    assert.equal(cur.version, 4);
    assert.ok(isV1(cur));
    assert.deepEqual(
      cur.criteria.find((c) => c.id === 'tu-them'),
      own,
    );
    assert.equal(ensureTrialCatalog(up, now), up);
  },
);
t('B03d dữ liệu đang dùng V1.0: thêm V1.2, giữ V1.0 nguyên văn, giữ tên và trạng thái quản trị viên đã đổi', () => {
  const edited = {
    ...V1_CATALOG,
    criteria: V1_CATALOG.criteria.map((c) =>
      c.id === 'size-edge'
        ? {
            ...c,
            name: 'Mép vết',
            options: c.options!.map((o) =>
              o.code === 'rolled'
                ? { ...o, label: 'Cuộn mép' }
                : o.code === 'indistinct'
                  ? { ...o, inactive: true }
                  : o,
            ),
          }
        : c,
    ),
  };
  const prepared = { ...edited, version: 4, label: undefined, prepared: true };
  const up = ensureTrialCatalog({ criteriaCatalogs: [DEFAULT_CATALOG, edited, prepared] }, now);
  assert.deepEqual(up.criteriaCatalogs![1], edited);
  const cur = currentCatalog(up);
  assert.equal(cur.label, 'V1.2');
  assert.equal(cur.version, 5);
  const edge = cur.criteria.find((c) => c.id === 'size-edge')!;
  assert.equal(edge.name, 'Mép vết');
  const label = (code: string) => edge.options!.find((o) => o.code === code)!;
  assert.equal(label('rolled').label, 'Cuộn mép');
  assert.equal(label('attached').label, 'Phẳng, liền nền');
  assert.equal(label('indistinct').inactive, true);
  assert.ok(label('fibrotic').hint);
  const prep = preparedCatalog(up)!;
  assert.equal(prep.version, 6, 'bản chuẩn bị vẫn mới nhất khi phát hành');
  assert.ok(isV11(prep) && isV12(prep));
  assert.equal(ensureTrialCatalog(up, now), up);
  assert.deepEqual(catalogProblems(cur), []);
});
t(
  'B03e dữ liệu đang dùng V1.1: thêm V1.2, giữ V1.1 nguyên văn; "Chảy mủ" dùng lại, lựa chọn đã ngừng khác vẫn ngừng',
  () => {
    const up = ensureTrialCatalog({ criteriaCatalogs: [V1_CATALOG, V11_CATALOG] }, now);
    assert.deepEqual(up.criteriaCatalogs!.slice(0, 2), [V1_CATALOG, V11_CATALOG]);
    const cur = currentCatalog(up);
    assert.equal(cur.version, 5);
    assert.deepEqual(cur.criteria, TRIAL_CATALOG.criteria);
    const options = cur.criteria.find((c) => c.id === 'sym-infection')!.options!;
    assert.deepEqual(
      options.filter((o) => o.inactive).map((o) => o.code),
      ['erythema', 'spreading'],
    );
    assert.ok(
      options.every((o) => o.noSign || o.inactive || o.section),
      'dấu hiệu nào cũng có nhóm',
    );
    assert.deepEqual(catalogProblems(cur), []);
    assert.equal(ensureTrialCatalog(up, now), up);
  },
);
t('B03c đợt mặc định chuyển sang V1.2 khi chưa ai trả lời; có phản hồi thì giữ phiên bản đang khảo sát', () => {
  const first = { ...base(), criteriaCatalogs: catalogList({}) };
  const camp = { ...first.surveyCampaigns![0], catalogVersion: FIRST_TRIAL_CATALOG.version };
  const d = { ...first, surveyCampaigns: [camp] };
  assert.equal(ensureDefaultCampaign(d, now).surveyCampaigns![0].catalogVersion, V);
  const answered = { ...d, surveyResponses: [newResponse({ id: 'r1', campaign: camp, doctor: bs1, now })] };
  assert.equal(ensureDefaultCampaign(answered, now), answered);
});
t(
  'B04 phiên bản đang khảo sát không sửa trực tiếp: thay đổi vào bản chuẩn bị, chưa áp dụng cho phiếu mới; phát hành bị chặn khi đợt còn mở',
  () => {
    const d = base();
    const locked = lockedVersions(d);
    assert.deepEqual(locked, [V]);
    const r = applyCatalogEdit(
      { ...d, criteriaCatalogs: catalogList(d) },
      { type: 'update', id: 'size-depth', patch: { name: 'Độ sâu tối đa' } },
      { actor: admin, now, lockedVersions: locked },
    );
    assert.equal(currentCatalog(r.data).version, V, 'phiếu mới vẫn dùng V1.0');
    assert.equal(preparedCatalog(r.data)!.version, r.version);
    assert.equal(preparedCatalog(r.data)!.criteria.find((c) => c.id === 'size-depth')!.tier, 'extra', 'giữ tầng');
    assert.throws(
      () => applyPublishPrepared(r.data, { actor: admin, now, lockedVersions: locked }),
      /đang được khảo sát/,
    );
    const pub = applyPublishPrepared(r.data, { actor: admin, now, lockedVersions: [] });
    assert.equal(currentCatalog(pub).version, r.version);
    assert.equal(
      catalogList(pub)
        .find((c) => c.version === V)!
        .criteria.find((c) => c.id === 'size-depth')!.name,
      'Độ sâu đo bằng que thăm',
      'không ghi đè V1.0',
    );
  },
);
t('B05 tiêu chí mới thêm vào danh mục phân tầng: thuộc nhóm bổ sung, không bắt buộc', () => {
  const r = applyCatalogEdit(
    { criteriaCatalogs: catalogList({}), evaluations: [] },
    {
      type: 'add',
      criterion: { group: 'symptom', name: 'Ngứa', kind: 'yes_no', required: true, allowNA: false } as never,
    },
    { actor: admin, now },
  );
  const c = currentCatalog(r.data).criteria.find((x) => x.name === 'Ngứa')!;
  assert.equal(c.tier, 'extra');
  assert.equal(c.required, false);
});

t('B06 phiếu V1.0: 3 màn gộp nhóm, mỗi nhóm tách cốt lõi và bổ sung; danh mục cũ giữ 6 màn', () => {
  const pages = assessmentPages(TRIAL_CATALOG);
  assert.equal(pages.length, 3);
  assert.deepEqual(
    pages.flatMap((p) => p.groups),
    ['size', 'bed', 'exudate', 'periwound', 'symptom', 'course'],
  );
  assert.equal(assessmentPages(DEFAULT_CATALOG).length, 6);
  assert.deepEqual(
    tierCriteria(TRIAL_CATALOG, 'periwound', 'core').map((c) => c.id),
    ['peri-skin'],
  );
  assert.equal(
    tierCriteria(TRIAL_CATALOG, 'periwound', 'extra').length,
    0,
    'dấu hiệu da đã gộp vào Da quanh vết và Dấu hiệu nhiễm trùng',
  );
  assert.deepEqual(
    tierCriteria(TRIAL_CATALOG, 'bed', 'core').map((c) => c.id),
    ['bed-tissue'],
  );
  assert.deepEqual(assessmentPages(FIRST_TRIAL_CATALOG).length, 3);
  assert.equal(tierCriteria(DEFAULT_CATALOG, 'periwound', 'extra').length, 0);
});

// ---- Khảo sát ----
t('C01 chưa đủ điều kiện: chưa có phiếu hoàn thành bằng V1.0 (phiếu phiên bản khác, nháp không tính)', () => {
  const d = { ...base(), evaluations: [ev('e1', 'u-bs1', 1)] };
  const s = doctorSurveyState(d, 'u-bs1');
  assert.equal(s.status, 'not_eligible');
  assert.equal(s.completed, 0);
  assert.equal(s.needed, 1);
  assert.equal(surveyReminder(s), false);
});
t('C02 đủ điều kiện, chưa làm: nhắc nhở, không chặn', () => {
  const d = { ...base(), evaluations: [ev('e1', 'u-bs1')] };
  const s = doctorSurveyState(d, 'u-bs1');
  assert.equal(s.status, 'not_started');
  assert.equal(surveyReminder(s), true);
  assert.equal(s.startedAt, now);
});
t('C03 quản trị viên đặt số phiếu tối thiểu; bác sĩ không đặt được', () => {
  const d = { ...base(), evaluations: [ev('e1', 'u-bs1')] };
  const d2 = applyCampaignMin(d, 'KS-V1-DOT1', 3, { actor: admin, now });
  assert.equal(doctorSurveyState(d2, 'u-bs1').status, 'not_eligible');
  assert.throws(() => applyCampaignMin(d, 'KS-V1-DOT1', 3, { actor: bs1, now }), /quản trị viên/);
  assert.throws(() => applyCampaignMin(d, 'KS-V1-DOT1', 0, { actor: admin, now }), /từ 1 đến 100/);
});
t('C04 không có câu trả lời chọn sẵn; phần A tự điền khoa, không có thông tin bệnh nhân', () => {
  const c = base().surveyCampaigns![0];
  const r = newResponse({ id: 'r1', campaign: c, doctor: bs1, now });
  assert.deepEqual(r.criteria, {});
  assert.deepEqual(r.likert, {});
  assert.equal(r.partA.departmentId, 'K-NGTH');
  assert.equal(
    responseProblems(TRIAL_CATALOG, r).length,
    1 + CORE.length + EXTRA.length + 9,
    'khoa đã tự điền; đủ tiêu chí trên phiếu',
  );
  for (const k of Object.keys(r)) assert.ok(!/patient|benh/i.test(k), k);
});
t(
  'C05 phần B 11 tiêu chí cốt lõi trên phiếu (không hỏi chiều dài, chiều rộng đã bỏ khỏi phiếu), phần C 10 tiêu chí bổ sung; lựa chọn đúng theo tầng',
  () => {
    const core = surveyCriteria(TRIAL_CATALOG, 'core').map((c) => c.id);
    assert.equal(core.length, 11);
    assert.ok(!core.includes('size-length') && !core.includes('size-width'), core.join(','));
    assert.equal(surveyCriteria(TRIAL_CATALOG, 'extra').length, 10, '4 mục bổ sung, 2 mục về hốc và 4 tỷ lệ mô');
    const c = base().surveyCampaigns![0];
    const r = fullAnswers(newResponse({ id: 'r1', campaign: c, doctor: bs1, now }));
    r.criteria['size-depth'] = { placement: 'keep_core' as never };
    assert.ok(responseProblems(TRIAL_CATALOG, r).some((p) => p.id === 'size-depth'));
  },
);
t('C06 tự lưu nháp, mở lại tiếp đúng phần; một bác sĩ một phản hồi mỗi đợt', () => {
  const d = { ...base(), evaluations: [ev('e1', 'u-bs1')] };
  const c = d.surveyCampaigns![0];
  const r = { ...newResponse({ id: 'r1', campaign: c, doctor: bs1, now }), section: 'C' as const };
  const d2 = applySaveResponse(d, r, { actor: bs1, now });
  assert.equal(doctorSurveyState(d2, 'u-bs1').status, 'in_progress');
  assert.equal(doctorSurveyState(d2, 'u-bs1').response!.section, 'C');
  const d3 = applySaveResponse(d2, { ...r, section: 'D' }, { actor: bs1, now });
  assert.equal(d3.surveyResponses!.length, 1);
  assert.throws(() => applySaveResponse(d3, { ...r, id: 'r2' }, { actor: bs1, now }), /đã có phản hồi/);
  assert.throws(() => applySaveResponse(d3, r, { actor: bs2, now }), /người trả lời/);
});
t('C07 gửi: thiếu câu trả lời thì báo; chưa đủ điều kiện thì không gửi được', () => {
  const d = { ...base(), evaluations: [ev('e1', 'u-bs1')] };
  const c = d.surveyCampaigns![0];
  const r = newResponse({ id: 'r1', campaign: c, doctor: bs1, now });
  assert.throws(() => applySubmitResponse(d, r, { actor: bs1, now }), /nhóm vết thương|chưa chọn/);
  const r2 = fullAnswers(newResponse({ id: 'r2', campaign: c, doctor: bs2, now }));
  assert.throws(() => applySubmitResponse(d, r2, { actor: bs2, now }), /tối thiểu 1 phiếu/);
});
t('C08 gửi rồi sửa khi đợt còn mở: cùng bản ghi, tăng lần sửa, giữ thời điểm gửi đầu', () => {
  const d = { ...base(), evaluations: [ev('e1', 'u-bs1')] };
  const c = d.surveyCampaigns![0];
  const r = fullAnswers(newResponse({ id: 'r1', campaign: c, doctor: bs1, now }));
  const d2 = applySubmitResponse(d, r, { actor: bs1, now });
  const s1 = d2.surveyResponses![0];
  assert.equal(s1.status, 'submitted');
  assert.equal(s1.revision, 1);
  assert.equal(s1.firstSubmittedAt, now);
  assert.equal(doctorSurveyState(d2, 'u-bs1').status, 'submitted');
  const later = '2026-12-17T01:00:00.000Z';
  const d3 = applySubmitResponse(d2, { ...s1, likert: { ...s1.likert, D8: 3 } }, { actor: bs1, now: later });
  assert.equal(d3.surveyResponses!.length, 1);
  const s2 = d3.surveyResponses![0];
  assert.equal(s2.revision, 2);
  assert.equal(s2.firstSubmittedAt, now);
  assert.equal(s2.submittedAt, later);
  assert.equal(s2.likert.D8, 3);
  // Lưu nháp sau khi gửi không làm mất trạng thái đã gửi.
  assert.equal(applySaveResponse(d3, s2, { actor: bs1, now: later }).surveyResponses![0].status, 'submitted');
});
t('C09 đóng đợt: không sửa được, trạng thái Đã đóng khảo sát', () => {
  const d = { ...base(), evaluations: [ev('e1', 'u-bs1')] };
  const r = fullAnswers(newResponse({ id: 'r1', campaign: d.surveyCampaigns![0], doctor: bs1, now }));
  const d2 = applyCampaignStatus(applySubmitResponse(d, r, { actor: bs1, now }), 'KS-V1-DOT1', 'closed', {
    actor: admin,
    now,
  });
  assert.equal(doctorSurveyState(d2, 'u-bs1').status, 'closed');
  assert.throws(() => applySaveResponse(d2, r, { actor: bs1, now }), /đã đóng/);
  assert.deepEqual(lockedVersions(d2), []);
});
t('C10 tạo đợt mới gắn phiên bản; chỉ quản trị viên', () => {
  const d = applyCreateCampaign(
    base(),
    { id: 'ks-2', name: 'Đợt 2', catalogVersion: V, minEvaluations: 2 },
    { actor: admin, now },
  );
  assert.equal(d.surveyCampaigns!.length, 2);
  assert.throws(
    () =>
      applyCreateCampaign(base(), { id: 'ks-3', name: 'X', catalogVersion: V, minEvaluations: 1 }, { actor: bs1, now }),
    /quản trị viên/,
  );
  assert.throws(
    () =>
      applyCreateCampaign(
        base(),
        { id: 'ks-3', name: 'X', catalogVersion: 99, minEvaluations: 1 },
        { actor: admin, now },
      ),
    /phiên bản/,
  );
});
t('C11 kết quả theo tiêu chí: tử số, mẫu số hợp lệ, "Chưa đủ cơ sở" tách riêng; lọc theo khoa', () => {
  let d: D = { ...base(), evaluations: [ev('e1', 'u-bs1'), ev('e2', 'u-bs2')] };
  const c = d.surveyCampaigns![0];
  const a = fullAnswers(newResponse({ id: 'r1', campaign: c, doctor: bs1, now }));
  const b = fullAnswers(newResponse({ id: 'r2', campaign: c, doctor: bs2, now }));
  b.partA = { ...b.partA, departmentId: 'K-CTCH' };
  b.criteria['size-edge'] = { placement: 'no_basis' as never, note: 'Khó đánh giá' };
  b.criteria['size-depth'] = { placement: 'to_core' as never };
  d = applySubmitResponse(applySubmitResponse(d, a, { actor: bs1, now }), b, { actor: bs2, now });
  const rows = placementResults(d, TRIAL_CATALOG, submittedResponses(d));
  const edge = rows.find((r) => r.criterionId === 'size-edge')!;
  assert.deepEqual([edge.answered, edge.valid, edge.core, edge.noBasis], [2, 1, 1, 1]);
  assert.deepEqual(edge.notes, ['Khó đánh giá']);
  const depth = rows.find((r) => r.criterionId === 'size-depth')!;
  assert.deepEqual([depth.valid, depth.core, depth.extra], [2, 1, 1]);
  assert.equal(pct(depth.core, depth.valid), 50);
  assert.equal(pct(1, 0), null);
  assert.equal(submittedResponses(d, { departmentId: 'K-CTCH' }).length, 1);
});
t('C12 Likert: phân bố, hợp lệ, "Chưa đủ cơ sở" không tính vào trung vị; trung vị cần ≥3, tứ phân vị cần ≥4', () => {
  const mk = (vals: (1 | 2 | 3 | 4 | 5 | 'no_basis')[]) =>
    vals.map((v, i) => ({ likert: { D1: v } }) as unknown as SurveyResponse);
  const r2 = likertResults(mk([4, 5, 'no_basis'])).find((x) => x.id === 'D1')!;
  assert.deepEqual([r2.answered, r2.valid, r2.noBasis, r2.median], [3, 2, 1, null]);
  const r4 = likertResults(mk([2, 4, 4, 5])).find((x) => x.id === 'D1')!;
  assert.equal(r4.median, 4);
  assert.equal(r4.q1, 3.5);
  assert.equal(r4.q3, 4.25);
  assert.deepEqual(quantiles([1, 2, 3]), { median: 2, q1: null, q3: null });
});
t('C13 thống kê sử dụng: tách đã hiện mà bỏ trống với không hiện, từ ảnh với bác sĩ nhập, thời gian thao tác', () => {
  const d = {
    ...base(),
    evaluations: [
      ev('e1', 'u-bs1', V, {
        shown: [...V1_CORE],
        extras: 0,
        ms: 60000,
        results: [
          { id: 'size-area', status: 'assessed', source: 'measure_confirmed' },
          { id: 'bed-epi-pct', status: 'assessed', source: 'tissue_label' },
          { id: 'exu-amount', status: 'assessed' },
          { id: 'sym-pain', status: 'empty' },
        ],
      }),
      ev('e2', 'u-bs1', V, {
        shown: [...V1_CORE, 'size-depth'],
        extras: 1,
        ms: 120000,
        results: [
          { id: 'size-depth', status: 'not_applicable' },
          { id: 'sym-pain', status: 'unable' },
        ],
      }),
    ],
  };
  const s = usageStats(d, V);
  assert.equal(s.forms, 2);
  assert.equal(s.extrasOpened, 1);
  assert.equal(s.activeMs.n, 2);
  assert.equal(s.activeMs.median, 90000);
  const row = (id: string) => s.rows.find((r) => r.criterionId === id)!;
  assert.deepEqual([row('size-area').shown, row('size-area').recorded, row('size-area').fromImage], [2, 1, 1]);
  assert.deepEqual(
    [row('bed-epi-pct').notShown, row('bed-epi-pct').recorded, row('bed-epi-pct').fromImage],
    [2, 1, 1],
    'tỷ lệ từ ảnh vẫn lưu khi phần bổ sung thu gọn',
  );
  assert.deepEqual([row('size-depth').shown, row('size-depth').notShown, row('size-depth').notApplicable], [1, 1, 1]);
  assert.deepEqual([row('sym-pain').blankShown, row('sym-pain').unable], [1, 1]);
  assert.equal(row('exu-amount').manual, 1);
  assert.equal(row('size-length'), undefined, 'chiều dài không còn trên phiếu: không có dòng thống kê');
  assert.equal(row('size-width'), undefined, 'chiều rộng không còn trên phiếu: không có dòng thống kê');
});
t(
  'C14 CSV: mã phản hồi, mã đợt, phiên bản; không có thông tin bệnh nhân; chống chèn công thức; nháp không xuất',
  () => {
    let d: D = { ...base(), evaluations: [ev('e1', 'u-bs1')] };
    const c = d.surveyCampaigns![0];
    const a = fullAnswers(newResponse({ id: 'r1', campaign: c, doctor: bs1, now }));
    a.open = { other: '=HYPERLINK("x")' };
    a.suggestions = [{ name: 'Ngứa', description: 'Mức ngứa', reason: 'Hay gặp', measure: 'Có/Không' }];
    d = applySubmitResponse(d, a, { actor: bs1, now });
    const csv = surveyCsv(d, submittedResponses(d));
    const lines = csv.replace(/^﻿/, '').split('\r\n');
    assert.ok(lines[0].startsWith('response_id,campaign_id,survey_version,catalog_version,catalog_label'));
    assert.equal(lines.length, 1 + 4 + CORE.length + EXTRA.length + 9 + 1 + 1);
    assert.ok(lines.every((l) => l.startsWith('r1,KS-V1-DOT1,KS-1.0,') || l.startsWith('response_id')));
    assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
    assert.ok(!/BN-|p-1|Nguyễn/.test(csv));
    const draftOnly = applySaveResponse(
      { ...base(), evaluations: [] } as D,
      newResponse({ id: 'r9', campaign: c, doctor: bs2, now }),
      { actor: bs2, now },
    );
    assert.equal(submittedResponses(draftOnly).length, 0);
  },
);
console.log(`criteriaSurvey: đạt ${n} ca`);

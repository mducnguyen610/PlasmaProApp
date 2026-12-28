import { notify, success } from '@/lib/dialog';
import { useState } from 'react';
import { View } from 'react-native';

import { Options } from '@/components/assessment/CriteriaParts';
import { NoAccess } from '@/components/roles/Guard';
import { Text } from '@/components/base/Text';
import {
  Button,
  Card,
  Chip,
  Disclosure,
  Field,
  Header,
  Muted,
  Notice,
  Screen,
  Section,
  SectionTitle,
  Segmented,
} from '@/components/base/ui';
import { catalogAt, catalogList, catalogName, currentCatalog } from '@/lib/assessment/criteriaCatalog';
import {
  campaignsOf,
  canManageSurvey,
  likertResults,
  minLockReason,
  responseRate,
  LIKERT_LEVELS,
  OPEN_FIELDS,
  pct,
  placementResults,
  submittedResponses,
  surveyCsv,
  campaignUsage,
  WOUND_GROUPS,
  type SurveyCampaign,
} from '@/lib/research/criteriaSurvey';
import { exportTextFile } from '@/lib/research/export';
import { experienceCsv } from '@/lib/research/experienceSurvey';
import { fmtDate } from '@/lib/format';
import { useStore } from '@/lib/store';
import { bar, C, numeric, space, T } from '@/theme';

/**
 * 16/12/2026 (biên bản 15/12/2026, mục VIII): "Khảo sát tiêu chí" cho quản trị viên.
 * - Đợt khảo sát: tạo, mở, đóng, đặt số phiếu tối thiểu; số bác sĩ đủ điều kiện, đã gửi, tỷ lệ phản hồi.
 * - Kết quả theo đợt và khoa: mỗi tiêu chí ghi tử số, mẫu số, số phản hồi hợp lệ; nhận định D1..D9 có phân bố, trung vị, khoảng tứ phân vị.
 * - Thống kê sử dụng thực tế từ phiếu đánh giá đã lưu; ý kiến, đề xuất tiêu chí mới; xuất CSV (không có thông tin bệnh nhân).
 * Chỉ thống kê mô tả. Kết quả chỉ gồm dữ liệu trên thiết bị này (chưa đồng bộ giữa các máy).
 */
type View_ = 'campaigns' | 'results' | 'usage';
const fmtPct = (n: number, d: number) => {
  const p = pct(n, d);
  return p === null ? '–' : `${String(p).replace('.', ',')}%`;
};
const minutes = (ms: number | null) =>
  ms === null ? '–' : `${String(Math.round(ms / 6000) / 10).replace('.', ',')} phút`;

export default function AdminSurvey() {
  const { data, me, createSurveyCampaign, setSurveyCampaignStatus, setSurveyCampaignMin } = useStore();
  const campaigns = [...campaignsOf(data)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [view, setView] = useState<View_>('campaigns');
  const [campaignId, setCampaignId] = useState<string | null>(
    campaigns.find((c) => c.status === 'open')?.id ?? campaigns[0]?.id ?? null,
  );
  const [dept, setDept] = useState<string>('all');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [version, setVersion] = useState<number>(currentCatalog(data).version);
  const [min, setMin] = useState(1);
  if (!canManageSurvey(me)) return <NoAccess />;

  const deps = data.departments ?? [];
  const run = async (f: () => Promise<unknown>, ok: string) => {
    try {
      await f();
      success(ok);
    } catch (e) {
      notify('Chưa thực hiện được', e instanceof Error ? e.message : undefined);
    }
  };
  // Tử số, mẫu số trên cùng một tập bác sĩ (responseRate); đợt đã đóng đọc ảnh chụp lúc đóng.
  const stats = (c: SurveyCampaign) => {
    const r = responseRate(data, c);
    const drafts = (data.surveyResponses ?? []).filter((x) => x.campaignId === c.id && x.status === 'draft').length;
    const editing = (data.surveyResponses ?? []).filter(
      (x) => x.campaignId === c.id && x.status === 'submitted' && !!x.edit,
    ).length;
    return { ...r, drafts, editing };
  };
  const rateText = (r: { numerator: number; denominator: number; pct: number | null }) =>
    r.pct === null ? 'Chưa có dữ liệu' : `${r.numerator}/${r.denominator} (${String(r.pct).replace('.', ',')}%)`;

  const campaign = campaigns.find((c) => c.id === campaignId) ?? null;
  const cat = campaign ? catalogAt(data, campaign.catalogVersion) : null;
  const responses = campaign
    ? submittedResponses(data, { campaignId: campaign.id, ...(dept !== 'all' ? { departmentId: dept } : {}) })
    : [];

  const filters = campaigns.length ? (
    <Card style={{ gap: space.s }}>
      <Disclosure
        title="Bộ lọc"
        summary={`${campaign?.name ?? 'Chọn đợt'} · ${deps.find((d) => d.code === dept)?.name ?? 'Tất cả các khoa'}`}
      >
        <Text style={{ color: C.text, fontWeight: '700' }}>Đợt khảo sát</Text>
        <Options
          testID="loc-dot"
          columns={1}
          items={campaigns.map((c) => ({
            code: c.id,
            label: `${c.name} · ${catalogName(catalogAt(data, c.catalogVersion) ?? { version: c.catalogVersion })}`,
          }))}
          value={campaignId}
          onPick={setCampaignId}
        />
        <Text style={{ color: C.text, fontWeight: '700' }}>Khoa</Text>
        <Options
          testID="loc-khoa"
          columns={1}
          items={[{ code: 'all', label: 'Tất cả các khoa' }, ...deps.map((d) => ({ code: d.code, label: d.name }))]}
          value={dept}
          onPick={setDept}
        />
      </Disclosure>
    </Card>
  ) : null;

  // ---- Đợt khảo sát ----
  const campaignsView = (
    <>
      {campaigns.map((c) => {
        const s = stats(c);
        const cc = catalogAt(data, c.catalogVersion);
        return (
          <Card key={c.id} testID={`dot-${c.id}`} style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
              <Text style={{ flex: 1, minWidth: 160, color: C.text, fontWeight: '700', fontSize: T.label }}>
                {c.name}
              </Text>
              <Chip label={c.status === 'open' ? 'Đang mở' : 'Đã đóng'} tone={c.status === 'open' ? 'green' : 'gray'} />
            </View>
            <Text
              style={[{ color: C.textBody }, numeric]}
            >{`Tạo ${fmtDate(c.createdAt.slice(0, 10))}${c.closedAt ? ` · đóng ${fmtDate(c.closedAt.slice(0, 10))}` : ''}`}</Text>
            <View>
              <Stat testID={`dot-${c.id}-du-dk`} label="Tài khoản đủ điều kiện" value={String(s.denominator)} />
              <Stat testID={`dot-${c.id}-da-gui`} label="Tài khoản đã gửi" value={String(s.numerator)} />
              <Stat testID={`dot-${c.id}-ty-le`} label="Tỷ lệ phản hồi" value={rateText(s)} />
              <Stat
                label="Lượt gửi"
                value={String(
                  data.surveyResponses?.filter((x) => x.campaignId === c.id && x.status === 'submitted').length ?? 0,
                )}
              />
              <Stat label="Đang trả lời" value={String(s.drafts)} />
            </View>
            {deps.length ? (
              <View testID={`dot-${c.id}-theo-khoa`} style={{ gap: space.xxs }}>
                <Disclosure title="Tỷ lệ phản hồi theo khoa">
                  {deps.map((dp) => {
                    const r = responseRate(data, c, { departmentId: dp.code });
                    return (
                      <View
                        key={dp.code}
                        testID={`ty-le-khoa-${dp.code}`}
                        style={{ flexDirection: 'row', gap: space.s }}
                      >
                        <Text style={{ flex: 1, color: C.textBody }}>{dp.name}</Text>
                        <Text style={[{ color: C.text, fontWeight: '600' }, numeric]}>{rateText(r)}</Text>
                      </View>
                    );
                  })}
                </Disclosure>
              </View>
            ) : null}
            <Disclosure title="Phiên bản và cách tính">
              <Muted>{`Bộ tiêu chí ${cc ? catalogName(cc) : c.catalogVersion} · bản kỹ thuật ${c.catalogVersion} · khảo sát ${c.surveyVersion}`}</Muted>
              <Muted>
                Mỗi tài khoản tính một lần theo khoa ở lần gửi đầu. Loại tài khoản bị khóa trước khi gửi. Lượt gửi tính
                riêng.
              </Muted>
            </Disclosure>
            {!!(s.editing || s.asOf) && (
              <Muted>{`${s.editing ? ` ${s.editing} bác sĩ đang sửa phản hồi đã gửi (chưa tính thay đổi).` : ''}${s.asOf ? ` Số liệu chốt lúc đóng đợt ${fmtDate(s.asOf.slice(0, 10))}.` : ''}`}</Muted>
            )}
            <View style={{ gap: space.s }}>
              <Text
                style={[{ color: C.text }, numeric]}
              >{`Số phiếu tối thiểu để mở khảo sát: ${c.minEvaluations}`}</Text>
              {c.status === 'open' && !minLockReason(data, c) ? (
                <View style={{ flexDirection: 'row', gap: space.s }}>
                  <Button
                    label="Giảm"
                    icon="remove"
                    variant="secondary"
                    disabled={c.minEvaluations <= 1}
                    onPress={() =>
                      void run(
                        () => setSurveyCampaignMin(c.id, c.minEvaluations - 1),
                        'Đã cập nhật số phiếu tối thiểu.',
                      )
                    }
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="Tăng"
                    icon="add"
                    variant="secondary"
                    onPress={() =>
                      void run(
                        () => setSurveyCampaignMin(c.id, c.minEvaluations + 1),
                        'Đã cập nhật số phiếu tối thiểu.',
                      )
                    }
                    style={{ flex: 1 }}
                  />
                </View>
              ) : null}
            </View>
            {minLockReason(data, c) ? (
              <View testID={`dot-${c.id}-khoa-dieu-kien`}>
                <Notice icon="lock-closed-outline" tone="gray">
                  {minLockReason(data, c)!}
                </Notice>
              </View>
            ) : null}
            {c.status === 'open' ? (
              <View testID={`dong-${c.id}`}>
                <Button
                  label="Đóng khảo sát"
                  icon="lock-closed-outline"
                  variant="secondary"
                  onPress={() => void run(() => setSurveyCampaignStatus(c.id, 'closed'), 'Đã đóng khảo sát.')}
                />
              </View>
            ) : (
              <View testID={`mo-${c.id}`}>
                <Button
                  label="Mở lại khảo sát"
                  icon="lock-open-outline"
                  variant="secondary"
                  onPress={() => void run(() => setSurveyCampaignStatus(c.id, 'open'), 'Đã mở lại khảo sát.')}
                />
              </View>
            )}
          </Card>
        );
      })}
      {campaigns.length === 0 ? (
        <Card flat>
          <Muted>Chưa có đợt khảo sát.</Muted>
        </Card>
      ) : null}
      <View testID="tao-dot">
        <Disclosure icon="add-circle-outline" title="Tạo đợt khảo sát" open={creating} onToggle={setCreating}>
          <View style={{ gap: space.s, paddingBottom: space.m }}>
            <Field label="Tên đợt" value={name} onChangeText={setName} placeholder="Ví dụ: Khảo sát V1.0 đợt 2" />
            <Text style={{ color: C.text, fontWeight: '700' }}>Phiên bản bộ tiêu chí</Text>
            <Options
              testID="tao-phien-ban"
              columns={1}
              items={catalogList(data)
                .filter((x) => !x.prepared)
                .map((x) => ({
                  code: String(x.version),
                  label: `${catalogName(x)} (phiên bản kỹ thuật ${x.version})`,
                }))}
              value={String(version)}
              onPick={(k) => setVersion(Number(k))}
            />
            <Field
              label="Số phiếu tối thiểu"
              keyboardType="number-pad"
              value={String(min)}
              onChangeText={(t) => setMin(Math.max(1, Number(t.replace(/\D/g, '')) || 1))}
            />
            <Button
              label="Tạo đợt"
              icon="add"
              disabled={!name.trim()}
              onPress={() =>
                void run(async () => {
                  const id = await createSurveyCampaign({
                    name: name.trim(),
                    catalogVersion: version,
                    minEvaluations: min,
                  });
                  setCampaignId(id);
                  setName('');
                  setCreating(false);
                }, 'Đã tạo đợt khảo sát.')
              }
            />
            <Muted>
              Mỗi bộ tiêu chí chỉ được mở một đợt khảo sát tại một thời điểm. Khi đợt đang mở, mọi chỉnh sửa được lưu
              vào bản chuẩn bị.
            </Muted>
          </View>
        </Disclosure>
      </View>
    </>
  );

  // ---- Kết quả ----
  const resultsView = (() => {
    if (!campaign || !cat)
      return (
        <Card flat>
          <Muted>Chưa có đợt khảo sát.</Muted>
        </Card>
      );
    const rows = placementResults(data, cat, responses);
    const lik = likertResults(responses);
    const opens = OPEN_FIELDS.map((f) => ({
      ...f,
      items: responses.map((r) => r.open[f.id]).filter((x): x is string => !!x?.trim()),
    })).filter((f) => f.items.length);
    const sugg = responses.flatMap((r) => r.suggestions.filter((s) => s.name.trim()));
    const groups = WOUND_GROUPS.map((g) => ({
      ...g,
      n: responses.filter((r) => r.partA.woundGroups.includes(g.code)).length,
    })).filter((g) => g.n);
    const exportCsv = () =>
      void run(async () => {
        const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '').replace('T', '_');
        const out = await exportTextFile(`khao-sat-tieu-chi_${campaign.id}_${stamp}.csv`, surveyCsv(data, responses));
        return out;
      }, `Đã xuất ${responses.length} phản hồi ra CSV.`);
    return (
      <>
        <Card testID="ket-qua-tong" style={{ gap: space.s }}>
          <Text
            style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}
          >{`${responses.length} phản hồi đã gửi`}</Text>
          {groups.length ? (
            <Text
              style={[{ color: C.textBody, fontSize: T.small }, numeric]}
            >{`Nhóm vết thương thường gặp: ${groups.map((g) => `${g.label} ${g.n}`).join(' · ')}`}</Text>
          ) : null}
          <View testID="xuat-csv">
            <Button
              label="Xuất CSV"
              icon="download-outline"
              variant="secondary"
              disabled={!responses.length}
              onPress={exportCsv}
            />
          </View>
          <Muted>
            Tệp CSV gồm mã phản hồi, mã đợt, phiên bản và câu trả lời. Tệp không chứa thông tin bệnh nhân hay phản hồi
            nháp.
          </Muted>
        </Card>
        {responses.length === 0 ? (
          <Card flat>
            <Muted>Không có phản hồi phù hợp với bộ lọc.</Muted>
          </Card>
        ) : null}
        {(['core', 'extra'] as const).map((tier) => (
          <Card key={tier} testID={`ket-qua-${tier}`} style={{ gap: 0, paddingVertical: space.s }}>
            <Disclosure title={tier === 'core' ? 'Tiêu chí cốt lõi (B)' : 'Tiêu chí bổ sung (C)'}>
              <Muted>{'Tỷ lệ tính trên số phản hồi hợp lệ (đã trả lời, trừ "Chưa đủ cơ sở nhận xét").'}</Muted>
              {rows
                .filter((r) => r.tier === tier)
                .map((r) => (
                  <View
                    key={r.criterionId}
                    testID={`kq-${r.criterionId}`}
                    style={{ gap: space.xs, paddingVertical: space.s, borderTopWidth: 1, borderTopColor: C.divider }}
                  >
                    <Text style={{ color: C.text, fontWeight: '600' }}>{r.name}</Text>
                    <StackBar
                      parts={[
                        { n: r.core, color: C.primary },
                        { n: r.extra, color: C.brandMint },
                        { n: r.remove, color: C.red },
                      ]}
                      total={r.valid}
                    />
                    <Text
                      style={[{ color: C.textBody, fontSize: T.small }, numeric]}
                    >{`Cốt lõi ${r.core}/${r.valid} (${fmtPct(r.core, r.valid)}) · Bổ sung ${r.extra}/${r.valid} (${fmtPct(r.extra, r.valid)}) · Loại bỏ ${r.remove}/${r.valid} (${fmtPct(r.remove, r.valid)})`}</Text>
                    <Text
                      style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}
                    >{`Hợp lệ ${r.valid} · Chưa đủ cơ sở ${r.noBasis} · Đã trả lời ${r.answered}/${responses.length}`}</Text>
                    {r.notes.length ? (
                      <Text style={{ color: C.textBody, fontSize: T.small }}>{`Ghi chú: ${r.notes.join(' | ')}`}</Text>
                    ) : null}
                  </View>
                ))}
            </Disclosure>
          </Card>
        ))}
        <Card testID="ket-qua-likert" style={{ gap: 0, paddingVertical: space.s }}>
          <Disclosure title="Đánh giá tổng thể (D1 đến D9)">
            <Muted>
              Thang đánh giá từ 1 đến 5. Cần ít nhất 3 phản hồi hợp lệ để tính trung vị và 4 để tính khoảng tứ phân vị.
            </Muted>
            {lik.map((l) => (
              <View
                key={l.id}
                testID={`kq-${l.id}`}
                style={{ gap: space.xs, paddingVertical: space.s, borderTopWidth: 1, borderTopColor: C.divider }}
              >
                <Text style={{ color: C.text, fontWeight: '600' }}>{`${l.id}. ${l.text}`}</Text>
                <StackBar
                  parts={LIKERT_LEVELS.map((v, i) => ({ n: l.counts[v.value], color: LIKERT_COLORS[i] }))}
                  total={l.valid}
                />
                <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>
                  {LIKERT_LEVELS.map((v) => `${v.value}: ${l.counts[v.value]}`).join(' · ')}
                </Text>
                <Text
                  style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}
                >{`Trung vị ${l.median ?? '–'} · IQR ${l.q1 !== null && l.q3 !== null ? `${l.q1}–${l.q3}` : '–'} · hợp lệ ${l.valid} · chưa đủ cơ sở ${l.noBasis}`}</Text>
              </View>
            ))}
          </Disclosure>
        </Card>
        {opens.length || sugg.length ? (
          <Card testID="ket-qua-y-kien" style={{ gap: space.s }}>
            <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.label }}>
              Ý kiến và đề xuất (E)
            </Text>
            {opens.map((f) => (
              <View key={f.id} style={{ gap: space.xxs }}>
                <Text style={{ color: C.text, fontWeight: '600' }}>{`${f.label} (${f.items.length})`}</Text>
                {f.items.map((t, i) => (
                  <Text key={i} style={{ color: C.textBody, fontSize: T.small }}>{`• ${t}`}</Text>
                ))}
              </View>
            ))}
            {sugg.length ? (
              <Text
                style={[{ color: C.text, fontWeight: '600' }, numeric]}
              >{`Đề xuất tiêu chí mới (${sugg.length})`}</Text>
            ) : null}
            {sugg.map((s, i) => (
              <Text
                key={i}
                testID={`kq-de-xuat-${i + 1}`}
                style={{ color: C.textBody, fontSize: T.small }}
              >{`• ${s.name}${s.description ? `: ${s.description}` : ''}${s.reason ? ` (lý do: ${s.reason})` : ''}`}</Text>
            ))}
          </Card>
        ) : null}
      </>
    );
  })();

  // ---- Thống kê sử dụng ----
  const usageView = (() => {
    if (!campaign || !cat)
      return (
        <Card flat>
          <Muted>Chưa có đợt khảo sát.</Muted>
        </Card>
      );
    // Đợt đã đóng: chỉ phiếu hoàn thành tới lúc đóng (phiếu làm sau không đổi kết quả lịch sử).
    const u = campaignUsage(data, campaign, dept === 'all' ? undefined : dept);
    return (
      <>
        <Card testID="su-dung-tong" style={{ gap: space.s }}>
          <Text
            style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}
          >{`${u.forms} phiếu đánh giá bằng ${catalogName(cat)}`}</Text>
          <Text
            style={[{ color: C.textBody }, numeric]}
          >{`Phiếu có mở "Đánh giá bổ sung": ${u.extrasOpened}/${u.forms} (${fmtPct(u.extrasOpened, u.forms)})`}</Text>
          <Text
            style={[{ color: C.textBody }, numeric]}
          >{`Thời gian thao tác: trung vị ${minutes(u.activeMs.median)} · IQR ${u.activeMs.q1 !== null && u.activeMs.q3 !== null ? `${minutes(u.activeMs.q1)} đến ${minutes(u.activeMs.q3)}` : '–'} (n = ${u.activeMs.n})`}</Text>
          <Muted>
            Phiếu lưu trước khi có thống kê sử dụng không có thời gian thao tác. Với các phiếu này, thống kê mặc định
            các tiêu chí cốt lõi đã hiển thị.
          </Muted>
        </Card>
        <Card style={{ gap: 0, paddingVertical: space.s }}>
          <Disclosure title="Mức sử dụng từng tiêu chí" summary={`${u.rows.length} tiêu chí`}>
            {u.rows.map((r) => (
              <View
                key={r.criterionId}
                testID={`sd-${r.criterionId}`}
                style={{ gap: space.xxs, paddingVertical: space.s, borderTopWidth: 1, borderTopColor: C.divider }}
              >
                <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
                  <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{r.name}</Text>
                  <Chip label={r.tier === 'core' ? 'Cốt lõi' : 'Bổ sung'} tone={r.tier === 'core' ? 'blue' : 'gray'} />
                </View>
                <Text
                  style={[{ color: C.textBody, fontSize: T.small }, numeric]}
                >{`Đã hiện ${r.shown}/${r.forms} · Có kết quả ${r.recorded}/${r.forms} (${fmtPct(r.recorded, r.forms)}) · Bỏ trống khi hiện ${r.blankShown}`}</Text>
                <Text
                  style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}
                >{`Không áp dụng ${r.notApplicable} · Không thể đánh giá ${r.unable} · Lấy từ ảnh ${r.fromImage} · Nhập tay ${r.manual}`}</Text>
              </View>
            ))}
          </Disclosure>
        </Card>
      </>
    );
  })();

  const ux = (data.experienceResponses ?? []).filter((x) => x.submittedAt);
  return (
    <Screen header={<Header back help="survey" title="Khảo sát và góp ý" />}>
      <SectionTitle>Khảo sát tiêu chí</SectionTitle>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'campaigns', label: 'Đợt' },
          { value: 'results', label: 'Kết quả' },
          { value: 'usage', label: 'Sử dụng' },
        ]}
      />
      {view !== 'campaigns' ? filters : null}
      {view === 'campaigns' ? campaignsView : view === 'results' ? resultsView : usageView}
      <Section title="Góp ý ứng dụng">
        <Text style={{ color: C.text }}>{ux.length ? `${ux.length} lượt góp ý` : 'Chưa có góp ý nào.'}</Text>
        {!!ux.length && <Muted>Một người có thể gửi nhiều lần. Mỗi lượt gửi được tính riêng.</Muted>}
        {!!ux.length && (
          <Button
            variant="secondary"
            label="Xuất CSV trải nghiệm"
            onPress={() =>
              void run(
                () => exportTextFile('trai-nghiem-' + Date.now() + '.csv', experienceCsv(ux)),
                'Đã xuất phản hồi trải nghiệm.',
              )
            }
          />
        )}
      </Section>
      <Muted>Chỉ thống kê dữ liệu trên điện thoại này, chưa đại diện cho toàn bộ bác sĩ.</Muted>
    </Screen>
  );
}

const LIKERT_COLORS = [bar.red, bar.amber, C.textFaint, C.brandMint, C.primary];

function Stat({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View
      testID={testID}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m, paddingVertical: space.xs }}
    >
      <Text style={{ flexShrink: 1, color: C.textBody, fontSize: T.small }}>{label}</Text>
      <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{value}</Text>
    </View>
  );
}

/** Thanh chồng theo số lượng; không có mẫu số thì để trống (không vẽ 0%). */
function StackBar({ parts, total }: { parts: { n: number; color: string }[]; total: number }) {
  return (
    <View
      accessible={false}
      style={{ height: 10, borderRadius: 5, backgroundColor: C.border, overflow: 'hidden', flexDirection: 'row' }}
    >
      {total > 0
        ? parts
            .filter((p) => p.n > 0)
            .map((p, i) => (
              <View key={i} style={{ width: `${(p.n / total) * 100}%`, height: 10, backgroundColor: p.color }} />
            ))
        : null}
    </View>
  );
}

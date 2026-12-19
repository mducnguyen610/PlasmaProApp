import { useState } from 'react';
import { View } from 'react-native';

import { Options } from '@/components/assessment/CriteriaParts';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Disclosure, Field, Header, Muted, Notice, Screen, Segmented } from '@/components/ui';
import { catalogAt, catalogList, catalogName, currentCatalog } from '@/lib/criteriaCatalog';
import {
  campaignsOf, canManageSurvey, likertResults, minLockReason, responseRate, LIKERT_LEVELS, OPEN_FIELDS, pct, placementResults, submittedResponses, surveyCsv, campaignUsage,
  WOUND_GROUPS, type SurveyCampaign,
} from '@/lib/criteriaSurvey';
import { exportTextFile } from '@/lib/export';
import { experienceCsv } from '@/lib/experienceSurvey';
import { fmtDate } from '@/lib/format';
import { useStore } from '@/lib/store';
import { C, numeric, radius, T } from '@/theme';

/**
 * 16/12/2026 (biên bản 15/12/2026, mục VIII): "Khảo sát tiêu chí" cho quản trị viên.
 * - Đợt khảo sát: tạo, mở, đóng, đặt số phiếu tối thiểu; số bác sĩ đủ điều kiện, đã gửi, tỷ lệ phản hồi.
 * - Kết quả theo đợt và khoa: mỗi tiêu chí ghi tử số, mẫu số, số phản hồi hợp lệ; nhận định D1..D9 có phân bố, trung vị, khoảng tứ phân vị.
 * - Thống kê sử dụng thực tế từ phiếu đánh giá đã lưu; ý kiến, đề xuất tiêu chí mới; xuất CSV (không có thông tin bệnh nhân).
 * Chỉ thống kê mô tả. Kết quả chỉ gồm dữ liệu trên thiết bị này (chưa đồng bộ giữa các máy).
 */
type View_ = 'campaigns' | 'results' | 'usage';
const fmtPct = (n: number, d: number) => { const p = pct(n, d); return p === null ? '–' : `${String(p).replace('.', ',')}%`; };
const minutes = (ms: number | null) => (ms === null ? '–' : `${String(Math.round(ms / 6000) / 10).replace('.', ',')} phút`);

export default function AdminSurvey() {
  const { data, me, createSurveyCampaign, setSurveyCampaignStatus, setSurveyCampaignMin } = useStore();
  const campaigns = [...campaignsOf(data)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [view, setView] = useState<View_>('campaigns');
  const [campaignId, setCampaignId] = useState<string | null>(campaigns.find((c) => c.status === 'open')?.id ?? campaigns[0]?.id ?? null);
  const [dept, setDept] = useState<string>('all');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [version, setVersion] = useState<number>(currentCatalog(data).version);
  const [min, setMin] = useState(1);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  if (!canManageSurvey(me)) return <NoAccess />;

  const deps = data.departments ?? [];
  const run = async (f: () => Promise<unknown>, ok: string) => {
    setErr(''); setMsg('');
    try { await f(); setMsg(ok); } catch (e) { setErr(e instanceof Error ? e.message : 'Chưa thực hiện được.'); }
  };
  // 16/12/2026 (review PR 101, P1-02): tử số, mẫu số trên cùng một tập bác sĩ (responseRate); đợt đã đóng đọc ảnh chụp lúc đóng.
  const stats = (c: SurveyCampaign) => {
    const r = responseRate(data, c);
    const drafts = (data.surveyResponses ?? []).filter((x) => x.campaignId === c.id && x.status === 'draft').length;
    const editing = (data.surveyResponses ?? []).filter((x) => x.campaignId === c.id && x.status === 'submitted' && !!x.edit).length;
    return { ...r, drafts, editing };
  };
  const rateText = (r: { numerator: number; denominator: number; pct: number | null }) => (r.pct === null ? 'Chưa có dữ liệu' : `${r.numerator}/${r.denominator} (${String(r.pct).replace('.', ',')}%)`);

  const campaign = campaigns.find((c) => c.id === campaignId) ?? null;
  const cat = campaign ? catalogAt(data, campaign.catalogVersion) : null;
  const responses = campaign ? submittedResponses(data, { campaignId: campaign.id, ...(dept !== 'all' ? { departmentId: dept } : {}) }) : [];

  const filters = campaigns.length ? <Card style={{ gap: 8 }}>
    <Text style={{ color: C.text, fontWeight: '700' }}>Đợt khảo sát</Text>
    <Options testID="loc-dot" columns={1} items={campaigns.map((c) => ({ code: c.id, label: `${c.name} · ${catalogName(catalogAt(data, c.catalogVersion) ?? { version: c.catalogVersion })}` }))} value={campaignId} onPick={setCampaignId} />
    <Text style={{ color: C.text, fontWeight: '700' }}>Khoa</Text>
    <Options testID="loc-khoa" columns={1} items={[{ code: 'all', label: 'Tất cả các khoa' }, ...deps.map((d) => ({ code: d.code, label: d.name }))]} value={dept} onPick={setDept} />
  </Card> : null;

  // ---- Đợt khảo sát ----
  const campaignsView = <>
    {campaigns.map((c) => {
      const s = stats(c);
      const cc = catalogAt(data, c.catalogVersion);
      return <Card key={c.id} testID={`dot-${c.id}`} style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ flex: 1, minWidth: 160, color: C.text, fontWeight: '700', fontSize: T.label }}>{c.name}</Text>
          <Chip label={c.status === 'open' ? 'Đang mở' : 'Đã đóng'} tone={c.status === 'open' ? 'green' : 'gray'} />
        </View>
        <Text style={[{ color: C.textBody }, numeric]}>{`Bộ tiêu chí ${cc ? catalogName(cc) : c.catalogVersion} · phiên bản kỹ thuật ${c.catalogVersion} · khảo sát ${c.surveyVersion}`}</Text>
        <Text style={[{ color: C.textBody }, numeric]}>{`Tạo ${fmtDate(c.createdAt.slice(0, 10))}${c.closedAt ? ` · đóng ${fmtDate(c.closedAt.slice(0, 10))}` : ''}`}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Stat testID={`dot-${c.id}-du-dk`} label="Tài khoản đủ điều kiện" value={String(s.denominator)} />
          <Stat testID={`dot-${c.id}-da-gui`} label="Tài khoản đã gửi" value={String(s.numerator)} />
          <Stat testID={`dot-${c.id}-ty-le`} label="Tỷ lệ phản hồi" value={rateText(s)} />
          <Stat label="Lượt gửi" value={String(data.surveyResponses?.filter(x => x.campaignId === c.id && x.status === 'submitted').length ?? 0)} />
          <Stat label="Đang trả lời" value={String(s.drafts)} />
        </View>
        {deps.length ? <View testID={`dot-${c.id}-theo-khoa`} style={{ gap: 2 }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>Tỷ lệ phản hồi theo khoa</Text>
          {deps.map((dp) => { const r = responseRate(data, c, { departmentId: dp.code }); return <View key={dp.code} testID={`ty-le-khoa-${dp.code}`} style={{ flexDirection: 'row', gap: 8 }}>
            <Text style={{ flex: 1, color: C.textBody }}>{dp.name}</Text>
            <Text style={[{ color: C.text, fontWeight: '600' }, numeric]}>{rateText(r)}</Text>
          </View>; })}
        </View> : null}
        <Muted>{`Tỷ lệ tính theo tài khoản đủ điều kiện, mỗi tài khoản tính một lần theo khoa ở lượt gửi đầu tiên. Số lượt gửi được thống kê riêng. Mẫu số loại trừ tài khoản đã bị khóa mà chưa gửi phản hồi.${s.editing ? ` ${s.editing} bác sĩ đang sửa phản hồi đã gửi (chưa tính thay đổi).` : ''}${s.asOf ? ` Số liệu chốt lúc đóng đợt ${fmtDate(s.asOf.slice(0, 10))}.` : ''}`}</Muted>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={[{ flex: 1, minWidth: 160, color: C.text }, numeric]}>{`Số phiếu tối thiểu để mở khảo sát: ${c.minEvaluations}`}</Text>
          {c.status === 'open' && !minLockReason(data, c) ? <>
            <Button label="Giảm" icon="remove" variant="secondary" disabled={c.minEvaluations <= 1} onPress={() => void run(() => setSurveyCampaignMin(c.id, c.minEvaluations - 1), 'Đã cập nhật số phiếu tối thiểu.')} style={{ paddingHorizontal: 12 }} />
            <Button label="Tăng" icon="add" variant="secondary" onPress={() => void run(() => setSurveyCampaignMin(c.id, c.minEvaluations + 1), 'Đã cập nhật số phiếu tối thiểu.')} style={{ paddingHorizontal: 12 }} />
          </> : null}
        </View>
        {minLockReason(data, c) ? <View testID={`dot-${c.id}-khoa-dieu-kien`}><Notice icon="lock-closed-outline" tone="gray">{minLockReason(data, c)!}</Notice></View> : null}
        {c.status === 'open'
          ? <View testID={`dong-${c.id}`}><Button label="Đóng khảo sát" icon="lock-closed-outline" variant="secondary" onPress={() => void run(() => setSurveyCampaignStatus(c.id, 'closed'), 'Đã đóng khảo sát.')} /></View>
          : <View testID={`mo-${c.id}`}><Button label="Mở lại khảo sát" icon="lock-open-outline" variant="secondary" onPress={() => void run(() => setSurveyCampaignStatus(c.id, 'open'), 'Đã mở lại khảo sát.')} /></View>}
      </Card>;
    })}
    {campaigns.length === 0 ? <Card><Muted>Chưa có đợt khảo sát.</Muted></Card> : null}
    <Card testID="tao-dot" style={{ paddingVertical: 4 }}>
      <Disclosure icon="add-circle-outline" title="Tạo đợt khảo sát" summary="Chọn phiên bản bộ tiêu chí, số phiếu tối thiểu" open={creating} onToggle={setCreating}>
        <View style={{ gap: 10, paddingBottom: 12 }}>
          <Field label="Tên đợt" value={name} onChangeText={setName} placeholder="Ví dụ: Khảo sát V1.0 đợt 2" />
          <Text style={{ color: C.text, fontWeight: '700' }}>Phiên bản bộ tiêu chí</Text>
          <Options testID="tao-phien-ban" columns={1} items={catalogList(data).filter((x) => !x.prepared).map((x) => ({ code: String(x.version), label: `${catalogName(x)} (phiên bản kỹ thuật ${x.version})` }))} value={String(version)} onPick={(k) => setVersion(Number(k))} />
          <Field label="Số phiếu tối thiểu" keyboardType="number-pad" value={String(min)} onChangeText={(t) => setMin(Math.max(1, Number(t.replace(/\D/g, '')) || 1))} />
          <Button label="Tạo đợt" icon="add" disabled={!name.trim()} onPress={() => void run(async () => { const id = await createSurveyCampaign({ name: name.trim(), catalogVersion: version, minEvaluations: min }); setCampaignId(id); setName(''); setCreating(false); }, 'Đã tạo đợt khảo sát.')} />
          <Muted>Mỗi bộ tiêu chí chỉ có một đợt mở cùng lúc. Khi đợt đang mở, sửa bộ tiêu chí sẽ tạo phiên bản chuẩn bị, không đổi phiên bản đang khảo sát.</Muted>
        </View>
      </Disclosure>
    </Card>
  </>;

  // ---- Kết quả ----
  const resultsView = (() => {
    if (!campaign || !cat) return <Card><Muted>Chưa có đợt khảo sát.</Muted></Card>;
    const rows = placementResults(data, cat, responses);
    const lik = likertResults(responses);
    const opens = OPEN_FIELDS.map((f) => ({ ...f, items: responses.map((r) => r.open[f.id]).filter((x): x is string => !!x?.trim()) })).filter((f) => f.items.length);
    const sugg = responses.flatMap((r) => r.suggestions.filter((s) => s.name.trim()));
    const groups = WOUND_GROUPS.map((g) => ({ ...g, n: responses.filter((r) => r.partA.woundGroups.includes(g.code)).length })).filter((g) => g.n);
    const exportCsv = () => void run(async () => {
      const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '').replace('T', '_');
      const out = await exportTextFile(`khao-sat-tieu-chi_${campaign.id}_${stamp}.csv`, surveyCsv(data, responses));
      return out;
    }, `Đã xuất ${responses.length} phản hồi ra CSV.`);
    return <>
      <Card testID="ket-qua-tong" style={{ gap: 6 }}>
        <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{`${responses.length} phản hồi đã gửi`}</Text>
        {groups.length ? <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`Nhóm vết thương thường gặp: ${groups.map((g) => `${g.label} ${g.n}`).join(' · ')}`}</Text> : null}
        <View testID="xuat-csv"><Button label="Xuất CSV" icon="download-outline" variant="secondary" disabled={!responses.length} onPress={exportCsv} /></View>
        <Muted>Tệp CSV gồm mã phản hồi, mã đợt, phiên bản và câu trả lời. Tệp không chứa thông tin bệnh nhân hay phản hồi nháp.</Muted>
      </Card>
      {responses.length === 0 ? <Card><Muted>Chưa có phản hồi nào được gửi cho bộ lọc này.</Muted></Card> : null}
      {(['core', 'extra'] as const).map((tier) => <Card key={tier} testID={`ket-qua-${tier}`} style={{ gap: 0, paddingVertical: 8 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.label, paddingBottom: 6 }}>{tier === 'core' ? 'Tiêu chí cốt lõi (B)' : 'Tiêu chí bổ sung (C)'}</Text>
        <Muted>{'Tỷ lệ tính trên số phản hồi hợp lệ (đã trả lời, trừ "Chưa đủ cơ sở nhận xét").'}</Muted>
        {rows.filter((r) => r.tier === tier).map((r) => <View key={r.criterionId} testID={`kq-${r.criterionId}`} style={{ gap: 4, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.divider }}>
          <Text style={{ color: C.text, fontWeight: '600' }}>{r.name}</Text>
          <StackBar parts={[{ n: r.core, color: C.primary }, { n: r.extra, color: C.green }, { n: r.remove, color: C.red }]} total={r.valid} />
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`Cốt lõi ${r.core}/${r.valid} (${fmtPct(r.core, r.valid)}) · Bổ sung ${r.extra}/${r.valid} (${fmtPct(r.extra, r.valid)}) · Loại bỏ ${r.remove}/${r.valid} (${fmtPct(r.remove, r.valid)})`}</Text>
          <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{`Hợp lệ ${r.valid} · Chưa đủ cơ sở ${r.noBasis} · Đã trả lời ${r.answered}/${responses.length}`}</Text>
          {r.notes.length ? <Text style={{ color: C.textBody, fontSize: T.small }}>{`Ghi chú: ${r.notes.join(' | ')}`}</Text> : null}
        </View>)}
      </Card>)}
      <Card testID="ket-qua-likert" style={{ gap: 0, paddingVertical: 8 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.label, paddingBottom: 6 }}>Đánh giá tổng thể (D1 đến D9)</Text>
        <Muted>Phân bố mức 1 đến 5. Trung vị cần ít nhất 3 phản hồi hợp lệ, khoảng tứ phân vị cần ít nhất 4.</Muted>
        {lik.map((l) => <View key={l.id} testID={`kq-${l.id}`} style={{ gap: 4, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.divider }}>
          <Text style={{ color: C.text, fontWeight: '600' }}>{`${l.id}. ${l.text}`}</Text>
          <StackBar parts={LIKERT_LEVELS.map((v, i) => ({ n: l.counts[v.value], color: LIKERT_COLORS[i] }))} total={l.valid} />
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{LIKERT_LEVELS.map((v) => `${v.value}: ${l.counts[v.value]}`).join(' · ')}</Text>
          <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{`Trung vị ${l.median ?? '–'} · IQR ${l.q1 !== null && l.q3 !== null ? `${l.q1}–${l.q3}` : '–'} · hợp lệ ${l.valid} · chưa đủ cơ sở ${l.noBasis}`}</Text>
        </View>)}
      </Card>
      {opens.length || sugg.length ? <Card testID="ket-qua-y-kien" style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.label }}>Ý kiến và đề xuất (E)</Text>
        {opens.map((f) => <View key={f.id} style={{ gap: 2 }}>
          <Text style={{ color: C.text, fontWeight: '600' }}>{`${f.label} (${f.items.length})`}</Text>
          {f.items.map((t, i) => <Text key={i} style={{ color: C.textBody, fontSize: T.small }}>{`• ${t}`}</Text>)}
        </View>)}
        {sugg.length ? <Text style={[{ color: C.text, fontWeight: '600' }, numeric]}>{`Đề xuất tiêu chí mới (${sugg.length})`}</Text> : null}
        {sugg.map((s, i) => <Text key={i} testID={`kq-de-xuat-${i + 1}`} style={{ color: C.textBody, fontSize: T.small }}>{`• ${s.name}${s.description ? `: ${s.description}` : ''}${s.reason ? ` (lý do: ${s.reason})` : ''}`}</Text>)}
      </Card> : null}
    </>;
  })();

  // ---- Thống kê sử dụng ----
  const usageView = (() => {
    if (!campaign || !cat) return <Card><Muted>Chưa có đợt khảo sát.</Muted></Card>;
    // Đợt đã đóng: chỉ phiếu hoàn thành tới lúc đóng (phiếu làm sau không đổi kết quả lịch sử).
    const u = campaignUsage(data, campaign, dept === 'all' ? undefined : dept);
    return <>
      <Card testID="su-dung-tong" style={{ gap: 6 }}>
        <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{`${u.forms} phiếu đánh giá bằng ${catalogName(cat)}`}</Text>
        <Text style={[{ color: C.textBody }, numeric]}>{`Phiếu có mở "Đánh giá bổ sung": ${u.extrasOpened}/${u.forms} (${fmtPct(u.extrasOpened, u.forms)})`}</Text>
        <Text style={[{ color: C.textBody }, numeric]}>{`Thời gian thao tác: trung vị ${minutes(u.activeMs.median)} · IQR ${u.activeMs.q1 !== null && u.activeMs.q3 !== null ? `${minutes(u.activeMs.q1)} đến ${minutes(u.activeMs.q3)}` : '–'} (n = ${u.activeMs.n})`}</Text>
        <Muted>Phiếu lưu trước khi có thống kê sử dụng: tiêu chí cốt lõi coi là đã hiện, không có thời gian thao tác.</Muted>
      </Card>
      <Card style={{ gap: 0, paddingVertical: 8 }}>
        {u.rows.map((r) => <View key={r.criterionId} testID={`sd-${r.criterionId}`} style={{ gap: 2, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.divider }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{r.name}</Text>
            <Chip label={r.tier === 'core' ? 'Cốt lõi' : 'Bổ sung'} tone={r.tier === 'core' ? 'blue' : 'gray'} />
          </View>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`Đã hiện ${r.shown}/${r.forms} · Có kết quả ${r.recorded}/${r.forms} (${fmtPct(r.recorded, r.forms)}) · Bỏ trống khi hiện ${r.blankShown}`}</Text>
          <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{`Không áp dụng ${r.notApplicable} · Không thể đánh giá ${r.unable} · Lấy từ ảnh ${r.fromImage} · Nhập tay ${r.manual}`}</Text>
        </View>)}
      </Card>
    </>;
  })();

  const ux = (data.experienceResponses ?? []).filter(x => x.submittedAt);
  return <Screen header={<Header back title="Khảo sát và góp ý" subtitle="Đợt khảo sát, kết quả, thống kê sử dụng" />}>
    <Notice icon="phone-portrait-outline" tone="gray">Kết quả chỉ gồm dữ liệu lưu trên thiết bị này. Đây là thống kê mô tả, không dùng để kết luận chung.</Notice>
    <Card style={{ gap: 8 }}>
      <Text style={{color: C.text, fontWeight: '700'}}>Trải nghiệm ứng dụng · {ux.length} lượt</Text>
      <Muted>Mỗi lượt gửi được tính riêng, một người có thể gửi nhiều lần.</Muted>
      {!!ux.length && <Button variant="secondary" label="Xuất CSV trải nghiệm" onPress={() => void run(
        () => exportTextFile('trai-nghiem-' + Date.now() + '.csv', experienceCsv(ux)), 'Đã xuất phản hồi trải nghiệm.')} />}
    </Card>
    <Text style={{color: C.text, fontWeight: '700'}}>Khảo sát bộ tiêu chí</Text>
    <Segmented value={view} onChange={setView} options={[{ value: 'campaigns', label: 'Đợt' }, { value: 'results', label: 'Kết quả' }, { value: 'usage', label: 'Sử dụng' }]} />
    {msg ? <Text testID="ks-thong-bao" style={{ color: C.green, fontWeight: '600' }}>{msg}</Text> : null}
    {err ? <Text accessibilityRole="alert" testID="ks-loi" style={{ color: C.red, fontWeight: '600' }}>{err}</Text> : null}
    {view !== 'campaigns' ? filters : null}
    {view === 'campaigns' ? campaignsView : view === 'results' ? resultsView : usageView}
  </Screen>;
}

const LIKERT_COLORS = ['#B42318', '#E8804B', '#98A2B3', '#4C8FD6', '#1F5FAD'];

function Stat({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return <View testID={testID} style={{ flexGrow: 1, flexBasis: '45%', padding: 10, borderRadius: radius.m, backgroundColor: C.surfaceMuted, gap: 2 }}>
    <Text style={{ color: C.textBody, fontSize: T.small }}>{label}</Text>
    <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{value}</Text>
  </View>;
}

/** Thanh chồng theo số lượng; không có mẫu số thì để trống (không vẽ 0%). */
function StackBar({ parts, total }: { parts: { n: number; color: string }[]; total: number }) {
  return <View accessible={false} style={{ height: 10, borderRadius: 5, backgroundColor: C.border, overflow: 'hidden', flexDirection: 'row' }}>
    {total > 0 ? parts.filter((p) => p.n > 0).map((p, i) => <View key={i} style={{ width: `${(p.n / total) * 100}%`, height: 10, backgroundColor: p.color }} />) : null}
  </View>;
}

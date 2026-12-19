import Ionicons from '@expo/vector-icons/Ionicons';
import * as Crypto from 'expo-crypto';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';

import { Options } from '@/components/assessment/CriteriaParts';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Field, Header, Muted, Notice, Screen, TextLink } from '@/components/ui';
import { catalogAt, catalogName, GROUP_TITLE } from '@/lib/criteriaCatalog';
import {
  doctorSurveyState, LIKERT_ITEMS, LIKERT_LEVELS, LOCAL_SCALES, newResponse, NO_BASIS_LABEL, OPEN_FIELDS, PLACEMENT_QUESTION, placementsFor, responseForm, responseProblems,
  SECTIONS, SURVEY_STATUS_LABEL, surveyCriteria, WOUND_GROUPS, type LikertAnswer, type Placement, type SurveyResponse, type SurveySection,
} from '@/lib/criteriaSurvey';
import { fmtDate } from '@/lib/format';
import { useStore } from '@/lib/store';
import { C, numeric, radius, T } from '@/theme';

/**
 * 16/12/2026 (biên bản làm việc với bệnh viện 15/12/2026, mục VII): "Khảo sát bộ tiêu chí" cho bác sĩ, mở từ mục Đánh giá và lời nhắc ở
 * Trang chủ. Chỉ mở khi đã hoàn thành đủ số phiếu đánh giá bằng phiên bản đang khảo sát (quản trị viên đặt, mặc định 1).
 * Năm phần A..E rồi Xem lại và gửi. Không chọn sẵn câu trả lời; tự lưu nháp sau mỗi thay đổi; mở lại tiếp tục đúng phần đang làm;
 * sửa được sau khi gửi khi đợt còn mở (vẫn một phản hồi, tăng số lần gửi). Dữ liệu lưu trên thiết bị, không gửi đi đâu.
 */
type SaveState = 'idle' | 'saving' | 'saved' | 'error';
const ORDER: SurveySection[] = ['A', 'B', 'C', 'D', 'E', 'review'];
const vnTime = (iso: string) => new Date(new Date(iso).getTime() + 420 * 60000).toISOString().slice(11, 16);

export default function CriteriaSurvey() {
  const { data, me, saveSurveyResponse, submitSurveyResponse, discardSurveyEdit } = useStore();
  const st = me ? doctorSurveyState(data, me.id) : null;
  // 16/12/2026 (review PR 101, P1-01): biểu mẫu hiện bản đang sửa (nếu có); bản đã gửi chỉ đổi khi Gửi lại khảo sát thành công.
  const [resp, setResp] = useState<SurveyResponse | null>(st?.response ? responseForm(st.response) : null);
  const [form, setForm] = useState(false);
  const [save, setSave] = useState<SaveState>('idle');
  const [savedAt, setSavedAt] = useState<string | null>(st?.response?.updatedAt ?? null);
  const [error, setError] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [queue] = useState(() => new SaveQueue());

  const flush = async () => {
    const r = queue.take();
    if (!r) return;
    setSave('saving');
    try { await saveSurveyResponse(r); setSave('saved'); setSavedAt(new Date().toISOString()); setError(''); }
    catch (e) { setSave('error'); setError(e instanceof Error ? e.message : 'Chưa lưu được.'); }
  };
  // Rời màn: lưu nốt thay đổi đang chờ.
  useEffect(() => () => { const r = queue.take(); if (r) void saveSurveyResponse(r).catch(() => undefined); }, [queue, saveSurveyResponse]);

  if (!me || me.role !== 'doctor' || !st) return <NoAccess />;
  const campaign = st.campaign;
  const cat = campaign ? catalogAt(data, campaign.catalogVersion) : null;

  const update = (next: SurveyResponse, now = false) => {
    setResp(next);
    if (now) { queue.put(next); void flush(); } else queue.put(next, () => void flush());
  };
  const goSection = (s: SurveySection) => {
    if (!resp) return;
    update({ ...resp, section: s }, true);
    setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: false }), 0);
  };

  // ---- Màn chính (chưa mở biểu mẫu) ----
  if (!form || !resp || !campaign || !cat) {
    const tone = st.status === 'submitted' ? (st.editing ? 'amber' : 'green') : st.status === 'in_progress' || st.status === 'not_started' ? 'blue' : 'gray';
    const cancelEdit = async () => {
      if (!campaign) return;
      setError('');
      try { queue.take(); await discardSurveyEdit(campaign.id); setResp(st.response ? { ...st.response, edit: undefined } : null); }
      catch (e) { setError(e instanceof Error ? e.message : 'Chưa hủy được thay đổi.'); }
    };
    const closedEdit = st.status === 'closed' && !!st.response?.edit;
    const editable = campaign?.status === 'open' && (st.status === 'not_started' || st.status === 'in_progress' || st.status === 'submitted');
    const start = () => {
      if (!campaign) return;
      const r = st.response ? responseForm(st.response) : newResponse({ id: 'ph-' + Crypto.randomUUID(), campaign, doctor: me, now: new Date().toISOString() });
      setResp(r);
      if (!st.response) { queue.put(r); void flush(); }
      setForm(true);
    };
    return <Screen header={<Header back title="Khảo sát bộ tiêu chí" subtitle={cat ? `Bộ tiêu chí ${catalogName(cat)}` : undefined} />}>
      <Card testID="khao-sat-trang-thai" style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text accessibilityRole="header" style={{ flex: 1, minWidth: 160, color: C.text, fontWeight: '700', fontSize: T.titleM }}>{campaign?.name ?? 'Khảo sát bộ tiêu chí'}</Text>
          <View testID="khao-sat-nhan-trang-thai"><Chip label={st.editing ? 'Đã gửi · có thay đổi chưa gửi' : SURVEY_STATUS_LABEL[st.status]} tone={tone} /></View>
        </View>
        <Text style={{ color: C.textBody }}>{`Khảo sát ý kiến của bác sĩ sau khi dùng bộ tiêu chí trong thực tế: ${cat ? `${surveyCriteria(cat, 'core').length} tiêu chí cốt lõi, ${surveyCriteria(cat, 'extra').length} tiêu chí bổ sung` : 'tiêu chí cốt lõi, tiêu chí bổ sung'}, đánh giá tổng thể và đề xuất cải tiến.`}</Text>
        {campaign ? <Text testID="khao-sat-dieu-kien" style={[{ color: C.text, fontWeight: '600' }, numeric]}>{`Phiếu đánh giá đã hoàn thành bằng ${cat ? catalogName(cat) : 'phiên bản này'}: ${st.completed}/${st.needed}`}</Text> : null}
        {st.status === 'not_eligible' ? <Notice icon="information-circle-outline" tone="gray">{`Cần hoàn thành tối thiểu ${st.needed} phiếu đánh giá vết thương bằng ${cat ? catalogName(cat) : 'bộ tiêu chí này'} trước khi trả lời khảo sát.`}</Notice> : null}
        {st.status === 'submitted' && st.response?.submittedAt ? <Text testID="khao-sat-da-gui" style={[{ color: C.textBody }, numeric]}>{`Đã gửi ${fmtDate(st.response.submittedAt.slice(0, 10))} · ${vnTime(st.response.submittedAt)}${st.response.revision > 1 ? ` · gửi lại ${st.response.revision - 1} lần` : ''}`}</Text> : null}
        {st.editing && st.response?.edit ? <View testID="khao-sat-chua-gui"><Notice icon="create-outline">{`Có thay đổi chưa gửi (lưu lúc ${vnTime(st.response.edit.updatedAt)}). Phản hồi đã gửi và kết quả thống kê chưa đổi cho tới khi bấm Gửi lại khảo sát.`}</Notice></View> : null}
        {st.status === 'closed' ? <Notice icon="lock-closed-outline" tone="gray">{closedEdit ? 'Đợt khảo sát đã đóng khi đang chỉnh sửa. Thay đổi chưa gửi không được tính; phản hồi đã gửi giữ nguyên.' : 'Đợt khảo sát đã đóng. Không sửa được câu trả lời.'}</Notice> : null}
        {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
        {st.status === 'none' ? <Muted>Chưa có đợt khảo sát nào đang mở.</Muted> : null}
        {editable ? <View testID="khao-sat-mo"><Button label={st.status === 'not_started' ? 'Bắt đầu khảo sát' : st.status === 'in_progress' ? 'Tiếp tục khảo sát' : st.editing ? 'Tiếp tục chỉnh sửa' : 'Xem và sửa câu trả lời'} icon={st.status === 'submitted' ? 'create-outline' : 'arrow-forward'} onPress={start} /></View> : null}
        {editable && st.editing ? <View testID="khao-sat-huy-sua"><Button label="Hủy thay đổi" icon="arrow-undo-outline" variant="secondary" onPress={() => void cancelEdit()} /></View> : null}
        {st.status === 'in_progress' && st.response ? <Muted>{`Đang ở phần ${SECTIONS.find((s) => s.code === st.response!.section)?.title ?? ''}. Câu trả lời được tự lưu trên máy.`}</Muted> : null}
      </Card>
      <Card style={{ gap: 6 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>Nội dung khảo sát</Text>
        {SECTIONS.filter((s) => s.code !== 'review').map((s) => <Text key={s.code} style={{ color: C.textBody }}>{`${s.code}. ${s.title}`}</Text>)}
        <Muted>Mất khoảng 10 đến 15 phút. Có thể dừng giữa chừng và tiếp tục sau.</Muted>
      </Card>
    </Screen>;
  }

  // ---- Biểu mẫu ----
  const r = resp;
  const problems = responseProblems(cat, r);
  const core = surveyCriteria(cat, 'core'), extra = surveyCriteria(cat, 'extra');
  const total = 2 + core.length + extra.length + LIKERT_ITEMS.length;
  const answered = total - problems.filter((p) => p.section !== 'E').length;
  const idx = ORDER.indexOf(r.section);
  const section = SECTIONS[idx];
  const errOf = (id: string) => showErrors && problems.some((p) => p.id === id);
  const label = (text: string, id: string, note?: string) => <Text style={{ color: errOf(id) ? C.red : C.text, fontWeight: '700' }}>{text}{note ? <Text style={{ color: C.textSoft, fontWeight: '400', fontSize: T.small }}>{` ${note}`}</Text> : null}</Text>;
  const deps = data.departments ?? [];

  const partA = <Card style={{ gap: 12 }}>
    {label('Khoa công tác', 'khoa')}
    <Options testID="ks-khoa" items={deps.map((d) => ({ code: d.code, label: d.name }))} columns={1} value={r.partA.departmentId} onPick={(k) => update({ ...r, partA: { ...r.partA, departmentId: k } })} />
    {label('Nhóm vết thương thường gặp tại khoa', 'nhom-vet', '(chọn một hoặc nhiều)')}
    <Options testID="ks-nhom-vet" multi columns={2} items={WOUND_GROUPS.map((g) => ({ code: g.code, label: g.label }))} value={r.partA.woundGroups}
      onPick={(k) => update({ ...r, partA: { ...r.partA, woundGroups: r.partA.woundGroups.includes(k) ? r.partA.woundGroups.filter((x) => x !== k) : [...r.partA.woundGroups, k] } })} />
    <View style={{ gap: 2 }}>
      <Text style={{ color: C.text, fontWeight: '700' }}>Số phiếu đã hoàn thành bằng bộ tiêu chí này</Text>
      <Text testID="ks-so-phieu" style={[{ color: C.text, fontSize: T.titleM, fontWeight: '700' }, numeric]}>{`${st.completed} phiếu`}</Text>
      <Muted>Tự đếm từ phiếu đánh giá đã lưu trên máy.</Muted>
    </View>
    {label('Thang điểm đang dùng tại khoa', 'thang', '(không bắt buộc)')}
    <Options testID="ks-thang" columns={2} items={LOCAL_SCALES.map((s) => ({ code: s.code, label: s.label }))} value={r.partA.localScale} onPick={(k) => update({ ...r, partA: { ...r.partA, localScale: r.partA.localScale === k ? null : k } })} />
    {r.partA.localScale === 'other' || r.partA.localScale === 'dept' ? <Field label="Tên thang điểm hoặc mẫu" optional value={r.partA.localScaleOther ?? ''} onChangeText={(t) => update({ ...r, partA: { ...r.partA, localScaleOther: t } })} /> : null}
  </Card>;

  const criteriaPart = (list: typeof core) => <>
    <Muted>{PLACEMENT_QUESTION}</Muted>
    {list.map((c, i) => {
      const a = r.criteria[c.id] ?? {};
      const set = (patch: { placement?: Placement; note?: string }) => update({ ...r, criteria: { ...r.criteria, [c.id]: { ...a, ...patch } } });
      return <Card key={c.id} testID={`ks-tc-${c.id}`} style={{ gap: 8, borderWidth: errOf(c.id) ? 2 : 0, borderColor: C.red }}>
        <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${i + 1}/${list.length} · ${GROUP_TITLE[c.group]}`}</Text>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.label }}>{c.name}</Text>
        <Options testID={`ks-${c.id}`} columns={2} items={placementsFor(c).map((x) => ({ code: x.code, label: x.label }))} value={a.placement ?? null} onPick={(k) => set({ placement: k as Placement })} />
        <Field label="Ghi chú" optional value={a.note ?? ''} onChangeText={(t) => set({ note: t })} placeholder="Lý do, đề xuất đổi tên, đổi lựa chọn" />
      </Card>;
    })}
  </>;

  const partD = <>
    <Muted>Chọn mức độ đồng ý cho từng nhận định. Mức 1 là hoàn toàn không đồng ý. Mức 5 là hoàn toàn đồng ý.</Muted>
    {LIKERT_ITEMS.map((it) => <Card key={it.id} testID={`ks-${it.id}`} style={{ gap: 8, borderWidth: errOf(it.id) ? 2 : 0, borderColor: C.red }}>
      <Text style={{ color: C.text, fontWeight: '600' }}><Text style={{ fontWeight: '700' }}>{`${it.id}. `}</Text>{it.text}</Text>
      <Options testID={`ks-${it.id}`} columns={1} items={[...LIKERT_LEVELS.map((l) => ({ code: String(l.value), label: `${l.value}. ${l.label}` })), { code: 'no_basis', label: NO_BASIS_LABEL }]}
        value={r.likert[it.id] === undefined ? null : String(r.likert[it.id])} onPick={(k) => update({ ...r, likert: { ...r.likert, [it.id]: (k === 'no_basis' ? 'no_basis' : Number(k)) as LikertAnswer } })} />
    </Card>)}
  </>;

  const partE = <>
    <Card style={{ gap: 12 }}>
      {OPEN_FIELDS.map((f) => <Field key={f.id} testID={`ks-mo-${f.id}`} label={f.label} optional multiline value={r.open[f.id] ?? ''} onChangeText={(t) => update({ ...r, open: { ...r.open, [f.id]: t } })} style={{ minHeight: 72, textAlignVertical: 'top' }} />)}
    </Card>
    <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Đề xuất tiêu chí mới</Text>
    {r.suggestions.length === 0 ? <Muted>Chưa có đề xuất. Có thể thêm nhiều đề xuất.</Muted> : null}
    {r.suggestions.map((s, i) => {
      const set = (patch: Partial<typeof s>) => update({ ...r, suggestions: r.suggestions.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
      return <Card key={i} testID={`ks-de-xuat-${i + 1}`} style={{ gap: 10, borderWidth: errOf(`de-xuat-${i}`) ? 2 : 0, borderColor: C.red }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{`Đề xuất ${i + 1}`}</Text>
          <TextLink label="Xóa" accessibilityLabel={`Xóa đề xuất ${i + 1}`} onPress={() => update({ ...r, suggestions: r.suggestions.filter((_, j) => j !== i) }, true)} />
        </View>
        <Field label="Tên tiêu chí" value={s.name} onChangeText={(t) => set({ name: t })} />
        <Field label="Mô tả" optional multiline value={s.description} onChangeText={(t) => set({ description: t })} />
        <Field label="Lý do đề xuất" optional multiline value={s.reason} onChangeText={(t) => set({ reason: t })} />
        <Field label="Cách đo hoặc cách ghi nhận" optional value={s.measure} onChangeText={(t) => set({ measure: t })} />
      </Card>;
    })}
    <View testID="ks-them-de-xuat"><Button label="Thêm đề xuất tiêu chí mới" icon="add" variant="secondary" onPress={() => update({ ...r, suggestions: [...r.suggestions, { name: '', description: '', reason: '', measure: '' }] }, true)} /></View>
  </>;

  const reviewPart = <>
    {problems.length ? <View testID="ks-con-thieu" style={{ gap: 6, padding: 12, borderRadius: radius.m, borderWidth: 1, borderColor: C.amber, backgroundColor: C.amberSoft }}>
      <Text style={{ color: C.text, fontWeight: '700' }}>{`Còn ${problems.length} câu chưa trả lời`}</Text>
      {ORDER.filter((s) => s !== 'review').map((s) => {
        const n = problems.filter((p) => p.section === s).length;
        return n ? <Pressable key={s} testID={`ks-thieu-${s}`} accessibilityRole="button" onPress={() => { setShowErrors(true); goSection(s); }} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, color: C.textBody }}>{`Phần ${s}. ${SECTIONS.find((x) => x.code === s)!.title}: còn ${n}`}</Text>
          <Ionicons name="chevron-forward" size={16} color={C.textSoft} />
        </Pressable> : null;
      })}
    </View> : <View testID="ks-du" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <Ionicons name="checkmark-circle" size={20} color={C.green} /><Text style={{ color: C.text, fontWeight: '600' }}>Đã trả lời đủ. Kiểm tra lại rồi gửi.</Text>
    </View>}
    {ORDER.filter((s) => s !== 'review').map((s) => {
      const t = SECTIONS.find((x) => x.code === s)!.title;
      const lines: string[] = s === 'A' ? [
        `Khoa: ${deps.find((d) => d.code === r.partA.departmentId)?.name ?? 'chưa chọn'}`,
        `Nhóm vết thương: ${r.partA.woundGroups.map((g) => WOUND_GROUPS.find((x) => x.code === g)?.label).join(', ') || 'chưa chọn'}`,
        `Thang điểm tại khoa: ${LOCAL_SCALES.find((x) => x.code === r.partA.localScale)?.label ?? 'không ghi'}`,
      ] : s === 'B' || s === 'C' ? (() => {
        const list = s === 'B' ? core : extra;
        const by = (codes: string[]) => list.filter((c) => codes.includes(r.criteria[c.id]?.placement ?? '')).length;
        return [`Đã trả lời ${list.filter((c) => r.criteria[c.id]?.placement).length}/${list.length}`, `Cốt lõi ${by(['keep_core', 'to_core'])} · Bổ sung ${by(['to_extra', 'keep_extra'])} · Loại bỏ ${by(['remove'])} · Chưa đủ cơ sở ${by(['no_basis'])}`];
      })() : s === 'D' ? [`Đã trả lời ${LIKERT_ITEMS.filter((i) => r.likert[i.id] !== undefined).length}/${LIKERT_ITEMS.length}`]
        : [`Ý kiến: ${OPEN_FIELDS.filter((f) => r.open[f.id]?.trim()).length} mục · Đề xuất tiêu chí mới: ${r.suggestions.length}`];
      return <Card key={s} testID={`ks-xem-lai-${s}`} style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{`${s}. ${t}`}</Text>
          <TextLink label="Sửa" accessibilityLabel={`Sửa phần ${s}`} onPress={() => goSection(s)} />
        </View>
        {lines.map((l) => <Text key={l} style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{l}</Text>)}
      </Card>;
    })}
  </>;

  const body: Record<SurveySection, ReactNode> = { A: partA, B: criteriaPart(core), C: criteriaPart(extra), D: partD, E: partE, review: reviewPart };
  const submit = async () => {
    if (problems.length) { setShowErrors(true); return; }
    setBusy(true); setError('');
    try {
      queue.take();
      await submitSurveyResponse(r);
      setForm(false); setShowErrors(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa gửi được.'); }
    finally { setBusy(false); }
  };
  const sentBefore = r.status === 'submitted';
  const saveText = save === 'saving' ? 'Đang lưu' : save === 'error' ? 'Chưa lưu được' : savedAt ? `${sentBefore ? 'Đã lưu thay đổi chưa gửi' : 'Đã lưu nháp'} ${vnTime(savedAt)}` : '';

  return <Screen scrollRef={scrollRef} header={<View>
    <Header back onBack={() => { void flush(); setForm(false); }} title="Khảo sát bộ tiêu chí" subtitle={`${campaign.name} · ${catalogName(cat)}`} />
    <View testID="ks-dau" style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8, gap: 6, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.divider }}>
      <View testID="ks-tien-do" accessible accessibilityLabel={`Đã trả lời ${answered}/${total} câu bắt buộc`} style={{ height: 6, borderRadius: 3, backgroundColor: C.border, overflow: 'hidden' }}>
        <View style={{ width: `${Math.round((answered / total) * 100)}%`, height: 6, backgroundColor: C.primary }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text testID="ks-phan" style={[{ color: C.primary, fontWeight: '700' }, numeric]}>{section.code === 'review' ? 'Xem lại' : `Phần ${section.code}`}</Text>
        <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.titleM }}>{section.title}</Text>
      </View>
      {sentBefore ? <Text testID="ks-dang-sua" style={{ color: C.amber, fontSize: T.caption, fontWeight: '600' }}>Đang chỉnh sửa phản hồi đã gửi. Thay đổi chỉ được tính khi bấm Gửi lại khảo sát.</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Text testID="ks-da-tra-loi" style={[{ flex: 1, color: C.textSoft, fontSize: T.caption }, numeric]}>{`Đã trả lời ${answered}/${total}`}</Text>
        {saveText ? <Text testID="ks-trang-thai-luu" style={[{ color: save === 'error' ? C.red : C.textSoft, fontSize: T.caption }, numeric]}>{saveText}</Text> : null}
      </View>
    </View>
  </View>}
    footer={<View style={{ gap: 8 }}>
      {error ? <Text accessibilityRole="alert" testID="ks-loi" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {idx > 0 ? <Button label="Quay lại" variant="secondary" onPress={() => goSection(ORDER[idx - 1])} style={{ flexShrink: 0, paddingHorizontal: 14 }} /> : null}
        {section.code === 'review'
          ? <Button label={r.status === 'submitted' ? 'Gửi lại khảo sát' : 'Gửi khảo sát'} icon="send-outline" loading={busy} onPress={() => void submit()} style={{ flex: 1 }} />
          : <Button label={ORDER[idx + 1] === 'review' ? 'Xem lại' : 'Tiếp tục'} icon="chevron-forward" onPress={() => goSection(ORDER[idx + 1])} style={{ flex: 1 }} />}
      </View>
    </View>}>
    {body[r.section]}
  </Screen>;
}

/** Hàng chờ lưu nháp: giữ bản mới nhất, lưu sau 600 ms không thay đổi (hoặc ngay khi chuyển phần, rời màn). */
class SaveQueue {
  private pending: SurveyResponse | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  put(r: SurveyResponse, later?: () => void) {
    this.pending = r;
    if (this.timer) clearTimeout(this.timer);
    this.timer = later ? setTimeout(later, 600) : null;
  }
  take(): SurveyResponse | null {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const r = this.pending;
    this.pending = null;
    return r;
  }
}

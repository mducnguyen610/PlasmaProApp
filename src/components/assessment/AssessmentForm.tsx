import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, InfoRow, Muted } from '@/components/ui';
import {
  ASSESSMENT_FIELD_LABEL, BODY_REGIONS, CAUSE_CONFIRMATIONS, CAUSE_GROUPS, EXCLUSIVE, EXUDATE_LEVELS, FOLLOW_UP_PLANS,
  assessmentProblems, INFECTION_SIGNS, labelOf, labelRows, labelsOf, painText, PAIN_NOT_ASSESSABLE_LABEL, PERIWOUND_SIGNS, PROGRESS_LEVELS, regionOf, SEVERITY_LEVELS, SIDES, SYMPTOM_SOURCES,
  TISSUE_TYPES, toggleMulti, type AssessmentDraft, type AssessmentField, type AssessmentLabels, type CauseConfirmationCode, type CauseGroupCode,
  type CauseSubtypeCode, type LocationCode, type Option, type RegionCode, type SideCode, type SiteCode,
} from '@/lib/clinicalCatalog';
import { SEVERITY } from '@/lib/access';
import { addDays } from '@/lib/course';
import { todayIso } from '@/lib/store';
import { fmtDate, TREND } from '@/lib/format';
import type { Evaluation } from '@/lib/types';
import { C, numeric, T } from '@/theme';

export function FieldTitle({ children, error, testID }: { children: string; error?: string; testID?: string }) {
  return <View style={{ gap: 2, marginTop: 6 }} testID={testID}>
    <Text style={{ color: C.text, fontWeight: '700' }}>{children}</Text>
    {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontSize: T.small, fontWeight: '600' }}>{error}</Text> : null}
  </View>;
}

/** Chọn một trong danh mục mã cố định (vị trí, nguyên nhân); cùng kiểu nút với biểu mẫu đánh giá. */
export function SingleChoice<Cd extends string>({ options, value, onChange }: { options: readonly Option<Cd>[]; value: Cd | undefined; onChange: (v: Cd) => void }) {
  return <Radios options={options} value={value} onChange={onChange} />;
}

export function LocationPicker({ value, onChange, error }: { value: Partial<LocationCode>; onChange: (v: Partial<LocationCode>) => void; error?: string }) {
  const region = regionOf(value.region);
  return <View style={{ gap: 6 }} testID="chon-vi-tri">
    <FieldTitle error={error}>Vị trí giải phẫu</FieldTitle>
    <Muted>Vùng cơ thể</Muted>
    <SingleChoice<RegionCode> options={BODY_REGIONS} value={value.region} onChange={(r) => onChange({ region: r, site: undefined, side: value.side })} />
    {region ? <>
      <Muted>Vị trí cụ thể</Muted>
      <SingleChoice<SiteCode> options={region.sites} value={value.site} onChange={(s) => onChange({ ...value, site: s })} />
    </> : null}
    <Muted>Bên</Muted>
    <SingleChoice<SideCode> options={SIDES} value={value.side} onChange={(s) => onChange({ ...value, side: s })} />
  </View>;
}

export type CauseDraft = { group?: CauseGroupCode; subtype?: CauseSubtypeCode | null; confirmation?: CauseConfirmationCode };
export function CausePicker({ value, onChange, error }: { value: CauseDraft; onChange: (v: CauseDraft) => void; error?: string }) {
  const g = CAUSE_GROUPS.find((x) => x.code === value.group);
  return <View style={{ gap: 6 }} testID="chon-nguyen-nhan">
    <FieldTitle error={error}>Nguyên nhân vết thương</FieldTitle>
    <Muted>Bác sĩ chọn theo khám và hồ sơ. Ứng dụng không suy nguyên nhân từ ảnh hay bệnh kèm theo.</Muted>
    <SingleChoice<CauseGroupCode> options={CAUSE_GROUPS} value={value.group} onChange={(c) => onChange({ group: c, subtype: CAUSE_GROUPS.find((x) => x.code === c)!.subtypes.length ? undefined : null, confirmation: value.confirmation })} />
    {g && g.subtypes.length ? <>
      <Muted>Loại chi tiết</Muted>
      <SingleChoice<CauseSubtypeCode> options={g.subtypes as readonly Option<CauseSubtypeCode>[]} value={value.subtype ?? undefined} onChange={(s) => onChange({ ...value, subtype: s })} />
    </> : null}
    <Muted>Trạng thái xác nhận nguyên nhân</Muted>
    <SingleChoice<CauseConfirmationCode> options={CAUSE_CONFIRMATIONS} value={value.confirmation} onChange={(c) => onChange({ ...value, confirmation: c })} />
  </View>;
}

const REVIEW_OFFSETS = [3, 7, 14, 28];

/** Nút lựa chọn dạng viên (dùng cho vị trí, nguyên nhân và nơi khác ngoài biểu mẫu đánh giá): một đáp án có vòng tròn, nhiều đáp án có ô vuông; vùng chạm tối thiểu 44. */
export function OptionChip({ kind, on, label, onPress, style, hideIcon }: { kind: 'radio' | 'checkbox'; on: boolean; label: string; onPress: () => void; style?: object; hideIcon?: boolean }) {
  const icon = kind === 'radio' ? (on ? 'radio-button-on' : 'radio-button-off') : on ? 'checkbox' : 'square-outline';
  return <Pressable accessibilityRole={kind} accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={label} onPress={onPress}
    style={[{ minHeight: 44, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: kind === 'radio' ? 22 : 10, borderWidth: 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primary : C.card }, style]}>
    {hideIcon ? null : <Ionicons name={icon} size={18} color={on ? C.onPrimary : C.textSoft} />}
    <Text style={{ flexShrink: 1, color: on ? C.onPrimary : C.textBody, fontWeight: on ? '700' : '500' }}>{label}</Text>
  </Pressable>;
}

function Radios<Cd extends string>({ options, value, onChange }: { options: readonly Option<Cd>[]; value: Cd | undefined; onChange: (v: Cd) => void }) {
  return <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
    {options.map((o) => <OptionChip key={o.code} kind="radio" on={o.code === value} label={o.label} onPress={() => onChange(o.code)} />)}
  </View>;
}

/**
 * 02/12/2026 (đánh giá từng bước): một lựa chọn của biểu mẫu đánh giá là một hàng rộng hết khổ, cao tối thiểu 56, chữ cỡ thân.
 * Một đáp án: vòng tròn (radio); nhiều đáp án: ô vuông (checkbox). Không dùng viên nhỏ.
 */
function OptionRow({ kind, on, label, onPress }: { kind: 'radio' | 'checkbox'; on: boolean; label: string; onPress: () => void }) {
  const icon = kind === 'radio' ? (on ? 'radio-button-on' : 'radio-button-off') : on ? 'checkbox' : 'square-outline';
  return <Pressable accessibilityRole={kind} accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, borderWidth: on ? 2 : 1,
      borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : pressed ? C.surfaceMuted : C.card })}>
    <Ionicons name={icon} size={24} color={on ? C.primary : C.textSoft} />
    <Text style={{ flex: 1, color: C.text, fontWeight: on ? '700' : '500' }}>{label}</Text>
  </Pressable>;
}

function RadioRows<Cd extends string>({ options, value, onChange }: { options: readonly Option<Cd>[]; value: Cd | undefined; onChange: (v: Cd) => void }) {
  return <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
    {options.map((o) => <OptionRow key={o.code} kind="radio" on={o.code === value} label={o.label} onPress={() => onChange(o.code)} />)}
  </View>;
}
function CheckRows<Cd extends string>({ options, value, exclusive, onChange, testID }: { options: readonly Option<Cd>[]; value: Cd[] | undefined; exclusive: readonly Cd[]; onChange: (v: Cd[]) => void; testID?: string }) {
  const sel = value ?? [];
  // toggleMulti giữ quy tắc loại trừ của danh mục (chọn nhãn loại trừ thì bỏ nhãn khác và ngược lại).
  return <View style={{ gap: 8 }} testID={testID}>
    {options.map((o) => <OptionRow key={o.code} kind="checkbox" on={sel.includes(o.code)} label={o.label} onPress={() => onChange(toggleMulti(sel, o.code, exclusive))} />)}
  </View>;
}

/** Thang đau 0 đến 10: lưới hai hàng ô lớn (0..5, 6..10), thêm “Không đánh giá được”. Lưu đúng giá trị số hoặc not_assessable như trước. */
function PainGrid({ value, onChange }: { value: AssessmentDraft['pain']; onChange: (v: NonNullable<AssessmentDraft['pain']>) => void }) {
  // Ô số không có vòng tròn (ô hẹp); trạng thái chọn thể hiện bằng nền màu chính và dòng "n/10" phía trên.
  const cell = (n: number) => <OptionChip key={n} kind="radio" hideIcon on={value === n} label={String(n)} onPress={() => onChange(n)}
    style={{ flex: 1, minWidth: 0, minHeight: 56, borderRadius: 12, justifyContent: 'center', paddingHorizontal: 2, gap: 0 }} />;
  return <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
    <Text style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }} testID="dau-dang-chon">{value === undefined ? 'Chưa chọn' : value === 'not_assessable' ? PAIN_NOT_ASSESSABLE_LABEL : `${value}/10`}</Text>
    <View style={{ flexDirection: 'row', gap: 6 }}>{[0, 1, 2, 3, 4, 5].map(cell)}</View>
    <View style={{ flexDirection: 'row', gap: 6 }}>{[6, 7, 8, 9, 10].map(cell)}<View style={{ flex: 1 }} /></View>
    <OptionRow kind="radio" on={value === 'not_assessable'} label={PAIN_NOT_ASSESSABLE_LABEL} onPress={() => onChange('not_assessable')} />
  </View>;
}

export type AssessmentGroup = 'status' | 'symptoms' | 'plan';
export const ASSESSMENT_GROUPS: { key: AssessmentGroup; title: string; fields: AssessmentField[] }[] = [
  { key: 'status', title: 'Tình trạng vết thương', fields: ['severity', 'tissue', 'exudate', 'infection', 'periwound'] },
  { key: 'symptoms', title: 'Triệu chứng và diễn biến', fields: ['pain', 'progress', 'symptomSource'] },
  { key: 'plan', title: 'Kế hoạch theo dõi', fields: ['followUp', 'reviewDate', 'visibleToPatient'] },
];
export const groupOfField = (f: string): AssessmentGroup | undefined => ASSESSMENT_GROUPS.find((g) => (g.fields as string[]).includes(f))?.key;
/** 11 tiêu chí theo đúng thứ tự nhóm; mỗi tiêu chí là một bước của wizard. Danh sách lấy từ ba nhóm, không thêm hay bớt trường. */
export const ASSESSMENT_STEPS: AssessmentField[] = ASSESSMENT_GROUPS.flatMap((g) => g.fields);
/** Chỉ số của màn Xem lại (sau tiêu chí cuối). */
export const REVIEW_STEP = ASSESSMENT_STEPS.length;

const filled = (d: AssessmentDraft, f: AssessmentField) => { const v = d[f]; return Array.isArray(v) ? v.length > 0 : v !== undefined; };

/** Giá trị ngắn của một trường (lần trước). undefined khi chưa chọn. */
function fieldText(d: AssessmentDraft, f: AssessmentField, today: string): string | undefined {
  if (!filled(d, f)) return undefined;
  switch (f) {
    case 'severity': return labelOf(SEVERITY_LEVELS, d.severity);
    case 'tissue': return labelsOf(TISSUE_TYPES, d.tissue);
    case 'exudate': return `Dịch tiết ${labelOf(EXUDATE_LEVELS, d.exudate).toLowerCase()}`;
    case 'infection': return `Nhiễm trùng: ${labelsOf(INFECTION_SIGNS, d.infection).toLowerCase()}`;
    case 'periwound': return `Da quanh: ${labelsOf(PERIWOUND_SIGNS, d.periwound).toLowerCase()}`;
    case 'pain': return `Đau ${painText(d.pain)}`;
    case 'progress': return labelOf(PROGRESS_LEVELS, d.progress);
    case 'symptomSource': return labelOf(SYMPTOM_SOURCES, d.symptomSource);
    case 'followUp': return labelOf(FOLLOW_UP_PLANS, d.followUp);
    case 'reviewDate': return d.reviewDate === 'undetermined' ? 'Tái đánh giá: chưa xác định' : d.reviewDate! < today ? undefined : `Tái đánh giá ${fmtDate(d.reviewDate!)}`;
    case 'visibleToPatient': return d.visibleToPatient ? 'Bệnh nhân xem được' : 'Không hiện cho bệnh nhân';
  }
}

/** Giá trị của một trường ở màn Xem lại: đúng nhãn danh mục đã chọn; chưa chọn thì undefined (màn Xem lại ghi "Chưa chọn"). */
function reviewText(d: AssessmentDraft, f: AssessmentField, today: string, saved = false): string | undefined {
  if (!filled(d, f)) return undefined;
  switch (f) {
    case 'severity': return labelOf(SEVERITY_LEVELS, d.severity);
    case 'tissue': return labelsOf(TISSUE_TYPES, d.tissue);
    case 'exudate': return labelOf(EXUDATE_LEVELS, d.exudate);
    case 'infection': return labelsOf(INFECTION_SIGNS, d.infection);
    case 'periwound': return labelsOf(PERIWOUND_SIGNS, d.periwound);
    case 'pain': return painText(d.pain);
    case 'progress': return labelOf(PROGRESS_LEVELS, d.progress);
    case 'symptomSource': return labelOf(SYMPTOM_SOURCES, d.symptomSource);
    case 'followUp': return labelOf(FOLLOW_UP_PLANS, d.followUp);
    // Bản nháp: ngày đã qua coi như chưa chọn (assessmentProblems chặn). Đánh giá đã lưu: hiện đúng ngày đã ghi.
    case 'reviewDate': return d.reviewDate === 'undetermined' ? 'Chưa xác định' : !saved && d.reviewDate! < today ? undefined : fmtDate(d.reviewDate!);
    case 'visibleToPatient': return d.visibleToPatient ? 'Có' : 'Không';
  }
}

export type PreviousAssessment = { labels?: AssessmentLabels; date: string; legacyRows?: { label: string; value: string }[] };

/** Lần đánh giá trước: một dòng tóm tắt, mở “Xem chi tiết” để thấy đủ. Nền xám để tách khỏi giá trị đang nhập. Không chép giá trị nào sang đánh giá mới. */
export function PreviousCard({ previous }: { previous: PreviousAssessment }) {
  const [open, setOpen] = useState(false);
  const rows = previous.labels ? labelRows(previous.labels, fmtDate) : previous.legacyRows ?? [];
  const line = previous.labels
    ? [labelOf(SEVERITY_LEVELS, previous.labels.severity), labelOf(FOLLOW_UP_PLANS, previous.labels.followUp)].join(' · ')
    : rows.slice(0, 2).map((r) => r.value).filter(Boolean).join(' · ') || 'Đánh giá cũ không theo danh mục';
  return <View testID="danh-gia-truoc" style={{ gap: 6, padding: 12, borderRadius: 12, backgroundColor: C.surfaceMuted, borderWidth: 1, borderColor: C.border }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <Ionicons name="time-outline" size={18} color={C.textSoft} style={{ marginTop: 3 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>{`Lần đánh giá trước · ${fmtDate(previous.date)}`}</Text>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{line}</Text>
      </View>
    </View>
    <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={open ? 'Ẩn chi tiết' : 'Xem chi tiết'}
      style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start', marginLeft: 26 }}>
      <Text style={{ color: C.primary, fontWeight: '600' }}>{open ? 'Ẩn chi tiết' : 'Xem chi tiết'}</Text>
    </Pressable>
    {open ? rows.map((r) => <InfoRow key={r.label} label={r.label} value={r.value} />) : null}
  </View>;
}

/** Kết quả bấm Tiếp: moved (sang tiêu chí sau), blocked (tiêu chí hiện tại chưa hợp lệ), review (vào màn Xem lại),
 * done (hết tiêu chí, màn cha đi tiếp), done-review (sửa xong một tiêu chí mở từ màn Xem lại của màn cha). */
export type WizardNext = 'moved' | 'blocked' | 'review' | 'done' | 'done-review';

/**
 * 02/12/2026 (đánh giá từng bước): trạng thái wizard dùng chung cho Bước 6 của quy trình chụp và màn Đánh giá mới.
 * Giá trị bản nháp vẫn do màn cha giữ (một AssessmentDraft), wizard chỉ giữ vị trí bước. Kiểm điều kiện bằng chính
 * assessmentProblems của danh mục, lọc theo tiêu chí đang xem, nên quy tắc lâm sàng không bị chép thành bộ riêng.
 * withReview: có màn Xem lại riêng của biểu mẫu (Đánh giá mới); quy trình chụp dùng màn Xem lại chung ở Bước 7.
 */
export function useAssessmentWizard({ value, hasPrevious, withReview }: { value: AssessmentDraft; hasPrevious: boolean; withReview: boolean }) {
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState<AssessmentField | null>(null);
  const [fromReview, setFromReview] = useState(false);
  const today = todayIso();
  const problems = () => assessmentProblems(value, today, { hasPrevious });
  const problemOf = (f: AssessmentField) => problems().find((x) => x.field === f)?.message;
  const field: AssessmentField | null = index < REVIEW_STEP ? ASSESSMENT_STEPS[index] : null;
  const last = REVIEW_STEP - 1;
  const next = (): WizardNext => {
    if (!field) return 'done';
    if (problemOf(field)) { setShown(field); return 'blocked'; }
    setShown(null);
    if (fromReview) { setFromReview(false); if (withReview) { setIndex(REVIEW_STEP); return 'review'; } return 'done-review'; }
    if (index < last) { setIndex(index + 1); return 'moved'; }
    if (withReview) { setIndex(REVIEW_STEP); return 'review'; }
    return 'done';
  };
  /** false khi đang ở tiêu chí đầu: màn cha tự xử lý (về bước trước của quy trình hoặc rời màn). Giá trị đã chọn giữ nguyên. */
  const back = (): boolean => {
    setShown(null);
    if (index === 0) return false;
    setIndex(index - 1);
    return true;
  };
  /** Mở đúng tiêu chí từ màn Xem lại; Tiếp ở tiêu chí đó đưa về Xem lại, không đi lại cả chuỗi. */
  const edit = (f: AssessmentField) => { setShown(null); setFromReview(true); setIndex(ASSESSMENT_STEPS.indexOf(f)); };
  const start = (at: 'first' | 'last') => { setShown(null); setFromReview(false); setIndex(at === 'first' ? 0 : last); };
  /** Khi lưu mà còn thiếu: mở tiêu chí đầu tiên còn lỗi và hiện lỗi. Trả về false nếu không còn lỗi. */
  const showFirstProblem = (): boolean => {
    const p = problems()[0];
    if (!p) return false;
    setFromReview(false); setIndex(ASSESSMENT_STEPS.indexOf(p.field)); setShown(p.field);
    return true;
  };
  const error = shown && shown === field ? problemOf(shown) : undefined;
  return { index, field, isReview: index === REVIEW_STEP, fromReview, next, back, edit, start, showFirstProblem, error, problemCount: problems().length };
}
export type AssessmentWizard = ReturnType<typeof useAssessmentWizard>;

/** Thanh tiến độ 11 đoạn; khe giữa hai nhóm rộng hơn để thấy ranh giới nhóm A, B, C. */
function WizardProgress({ index, total }: { index: number; total: number }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
    {ASSESSMENT_STEPS.slice(0, total).map((f, i) => {
      const groupStart = i > 0 && groupOfField(f) !== groupOfField(ASSESSMENT_STEPS[i - 1]);
      return <View key={f} style={{ flex: 1, height: i === index ? 8 : 6, borderRadius: 4, marginLeft: i === 0 ? 0 : groupStart ? 10 : 4, backgroundColor: i <= index ? C.primary : C.border }} />;
    })}
  </View>;
}

/**
 * 02/12/2026 (đánh giá từng bước): một màn của wizard, chỉ một tiêu chí. Trên cùng là tên nhóm (định hướng, không có màn riêng),
 * "Bước n/11" và thanh tiến độ; dưới là tên tiêu chí, giá trị lần trước (nếu có) và các lựa chọn hàng lớn.
 * Không có lựa chọn nào được chọn sẵn; nút Quay lại, Tiếp do màn cha đặt ở chân màn (footer) để luôn ở cùng một chỗ.
 */
export function AssessmentStep({ wizard, value, onChange, hasPrevious, previous, unit = 'Bước' }: {
  wizard: AssessmentWizard; value: AssessmentDraft; onChange: (v: AssessmentDraft) => void; hasPrevious: boolean; previous?: PreviousAssessment; unit?: string;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const f = wizard.field;
  if (!f) return null;
  const set = <K extends AssessmentField>(k: K) => (v: AssessmentDraft[K]) => onChange({ ...value, [k]: v });
  const today = todayIso();
  const group = ASSESSMENT_GROUPS.find((g) => g.key === groupOfField(f))!;
  const total = ASSESSMENT_STEPS.length;
  const prevDraft = previous?.labels as AssessmentDraft | undefined;
  const prev = prevDraft && f !== 'reviewDate' && f !== 'visibleToPatient' ? fieldText(prevDraft, f, '0000-00-00') : undefined;
  const multi = f === 'tissue' || f === 'infection' || f === 'periwound';
  const title = f === 'pain' ? 'Mức độ đau (0 đến 10)' : ASSESSMENT_FIELD_LABEL[f];
  const help = f === 'infection' ? 'Không ghi nhận: đã đánh giá, không thấy dấu hiệu nào. Chưa đánh giá: chưa khám hoặc chưa đủ thông tin.' : undefined;
  const note = f === 'progress' && !hasPrevious ? 'Chưa có lần đánh giá trước nên chỉ chọn được “Chưa đủ thông tin”.' : undefined;
  const reviewOptions: Option[] = [
    ...REVIEW_OFFSETS.map((d) => { const iso = addDays(today, d); return { code: iso, label: `Sau ${d} ngày (${fmtDate(iso)})` }; }),
    { code: 'undetermined', label: 'Chưa xác định' },
  ];
  const control = (() => {
    switch (f) {
      case 'severity': return <RadioRows options={SEVERITY_LEVELS} value={value.severity} onChange={set('severity')} />;
      case 'tissue': return <CheckRows options={TISSUE_TYPES} value={value.tissue} exclusive={EXCLUSIVE.tissue} onChange={set('tissue')} testID="chon-mo-nen" />;
      case 'exudate': return <RadioRows options={EXUDATE_LEVELS} value={value.exudate} onChange={set('exudate')} />;
      case 'infection': return <CheckRows options={INFECTION_SIGNS} value={value.infection} exclusive={EXCLUSIVE.infection} onChange={set('infection')} testID="chon-nhiem-trung" />;
      case 'periwound': return <CheckRows options={PERIWOUND_SIGNS} value={value.periwound} exclusive={EXCLUSIVE.periwound} onChange={set('periwound')} testID="chon-da-quanh" />;
      case 'pain': return <PainGrid value={value.pain} onChange={set('pain')} />;
      case 'progress': return <RadioRows options={hasPrevious ? PROGRESS_LEVELS : PROGRESS_LEVELS.filter((x) => x.code === 'insufficient')} value={value.progress} onChange={set('progress')} />;
      case 'symptomSource': return <RadioRows options={SYMPTOM_SOURCES} value={value.symptomSource} onChange={set('symptomSource')} />;
      case 'followUp': return <RadioRows options={FOLLOW_UP_PLANS} value={value.followUp} onChange={set('followUp')} />;
      // Ngày đã qua (bản nháp cũ) không hiện là đang chọn, để bác sĩ chọn lại.
      case 'reviewDate': return <RadioRows options={reviewOptions} value={value.reviewDate && value.reviewDate !== 'undetermined' && value.reviewDate < today ? undefined : value.reviewDate} onChange={set('reviewDate')} />;
      case 'visibleToPatient': return <RadioRows options={[{ code: 'yes', label: 'Có' }, { code: 'no', label: 'Không' }]} value={value.visibleToPatient === undefined ? undefined : value.visibleToPatient ? 'yes' : 'no'} onChange={(v) => set('visibleToPatient')(v === 'yes')} />;
    }
  })();
  return <View style={{ gap: 14 }} testID="bieu-mau-danh-gia">
    <View testID="tien-do-danh-gia" accessible accessibilityRole="progressbar" accessibilityLabel={`${group.title}, ${unit.toLowerCase()} ${wizard.index + 1} trên ${total}: ${ASSESSMENT_FIELD_LABEL[f]}`}
      accessibilityValue={{ min: 1, max: total, now: wizard.index + 1 }} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <Text style={{ color: C.primary, fontWeight: '700' }} testID="nhom-danh-gia">{group.title}</Text>
        <Text style={[{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }, numeric]}>{`${unit} ${wizard.index + 1}/${total}`}</Text>
      </View>
      <WizardProgress index={wizard.index} total={total} />
    </View>
    {/* Lần đánh giá trước (kể cả đánh giá cũ không theo danh mục): một thẻ gọn chỉ ở tiêu chí đầu; các tiêu chí sau có dòng "Lần trước". */}
    {previous && wizard.index === 0 ? <PreviousCard previous={previous} /> : null}
    <View style={{ gap: 4 }} testID={`tieu-chi-${f}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontSize: T.titleL, fontWeight: '700' }}>{title}</Text>
        {help ? <Pressable onPress={() => setHelpOpen(!helpOpen)} accessibilityRole="button" accessibilityState={{ expanded: helpOpen }} accessibilityLabel={`Giải thích ${title}`} hitSlop={10}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 44 }}>
          <Ionicons name="help-circle-outline" size={20} color={C.primary} />
          <Text style={{ color: C.primary, fontSize: T.small, fontWeight: '600' }}>Giải thích</Text>
        </Pressable> : null}
      </View>
      {multi ? <Text style={{ color: C.textSoft, fontSize: T.small }}>Chọn một hoặc nhiều mục</Text> : null}
      {help && helpOpen ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{help}</Text> : null}
      {prev ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} testID="lan-truoc">
        <Ionicons name="time-outline" size={14} color={C.textSoft} />
        <Text style={{ color: C.textSoft, fontSize: T.small, fontStyle: 'italic' }}>{`Lần trước: ${prev}`}</Text>
      </View> : null}
      {note ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{note}</Text> : null}
      {wizard.error ? <Text accessibilityRole="alert" testID="loi-tieu-chi" style={{ color: C.red, fontSize: T.small, fontWeight: '700' }}>{wizard.error}</Text> : null}
    </View>
    {control}
  </View>;
}

/**
 * 02/12/2026 (đánh giá từng bước): màn Xem lại của biểu mẫu. Ba nhóm, mỗi nhóm có nút Sửa về tiêu chí đầu nhóm;
 * mỗi dòng chạm được để mở đúng tiêu chí đó. Chỉ hiện giá trị người dùng đã chọn; chưa chọn ghi "Chưa chọn" (màu đỏ).
 * Sửa một tiêu chí không đụng tới giá trị của tiêu chí và nhóm khác.
 */
/**
 * Trình bày kết quả đánh giá theo ba nhóm. Dùng chung cho màn Xem lại trước khi lưu (có onEdit: nút "Sửa >" và chạm từng dòng để sửa)
 * và Chi tiết ảnh sau khi lưu (không có onEdit: chỉ xem, giá trị lấy từ nhãn đã lưu). Không đổi dữ liệu, không thêm trạng thái xác nhận.
 */
export function AssessmentReview({ value, onEdit, testID = 'xem-lai-danh-gia' }: { value: AssessmentDraft; onEdit?: (f: AssessmentField) => void; testID?: string }) {
  const today = todayIso();
  const saved = !onEdit;
  return <View style={{ gap: 10 }} testID={testID}>
    {ASSESSMENT_GROUPS.map((g) => <Card key={g.key} testID={`${testID}-nhom-${g.key}`} style={{ gap: 0, paddingVertical: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: C.navy, fontWeight: '700', fontSize: T.small, letterSpacing: 0.4 }}>{g.title.toUpperCase()}</Text>
        {onEdit ? <Pressable onPress={() => onEdit(g.fields[0])} accessibilityRole="button" accessibilityLabel={`Sửa ${g.title.toLowerCase()}`} hitSlop={8}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 4 }}>
          <Text style={{ color: C.primary, fontWeight: '600', fontSize: T.small }}>Sửa</Text>
          <Ionicons name="chevron-forward" size={16} color={C.primary} />
        </Pressable> : null}
      </View>
      {g.fields.map((f) => {
        const v = reviewText(value, f, today, saved);
        const missing = saved ? 'Không có' : 'Chưa chọn';
        const rowStyle = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 44, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.border };
        const inner = <>
          <Text style={{ width: '42%', color: C.textSoft, fontSize: T.small }}>{ASSESSMENT_FIELD_LABEL[f]}</Text>
          <Text style={{ flex: 1, color: v ? C.text : saved ? C.textSoft : C.red, fontWeight: v ? '600' : '700', textAlign: 'right' }}>{v ?? missing}</Text>
        </>;
        return onEdit
          ? <Pressable key={f} onPress={() => onEdit(f)} accessibilityRole="button" accessibilityLabel={`${ASSESSMENT_FIELD_LABEL[f]}: ${v ?? 'chưa chọn'}. Sửa`}
            style={({ pressed }) => ({ ...rowStyle, opacity: pressed ? 0.7 : 1 })}>{inner}</Pressable>
          : <View key={f} accessible accessibilityLabel={`${ASSESSMENT_FIELD_LABEL[f]}: ${v ?? missing}`} style={rowStyle}>{inner}</View>;
      })}
    </Card>)}
  </View>;
}

/** Bảng nhãn đã lưu (chỉ xem). */
export function LabelTable({ labels }: { labels: AssessmentLabels }) {
  return <View testID="bang-nhan">{labelRows(labels, fmtDate).map((r) => <InfoRow key={r.label} label={r.label} value={r.value} />)}</View>;
}

/** Lần đánh giá trước để so sánh: nhãn theo danh mục nếu có, hoặc các dòng chữ của đánh giá cũ (không ánh xạ sang nhãn). */
export function previousOf(e: Evaluation | undefined): PreviousAssessment | undefined {
  if (!e) return undefined;
  if (e.labels) return { labels: e.labels, date: e.date };
  return {
    date: e.date,
    legacyRows: [
      { label: 'Mức độ', value: e.severity ? SEVERITY[e.severity].label : '' },
      { label: 'Hướng dẫn', value: e.instructions },
      { label: 'Diễn biến', value: TREND[e.trend]?.label ?? '' },
      { label: 'Đặc điểm', value: e.characteristics },
      { label: 'Triệu chứng', value: e.symptoms },
    ].filter((r) => r.value),
  };
}

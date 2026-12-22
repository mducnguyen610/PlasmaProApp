import { Sheet } from '@/components/Sheet';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, InfoRow, Muted, SectionHeader } from '@/components/ui';
import {
  ASSESSMENT_FIELD_LABEL, BODY_REGIONS, CAUSE_CONFIRMATIONS, CAUSE_GROUPS, draftFromLabels, EXCLUSIVE, EXUDATE_LEVELS, FOLLOW_UP_PLANS,
  assessmentProblems, INFECTION_SIGNS, isPwatLabels, labelOf, labelRows, labelsOf, painText, PAIN_NOT_ASSESSABLE_LABEL, PROGRESS_LEVELS, regionOf, SEVERITY_LEVELS, SIDES, SKIN_OPTIONS, SYMPTOM_SOURCES,
  toggleMulti, type AssessmentDraft, type AssessmentField, type AssessmentLabels, type CauseConfirmationCode, type CauseGroupCode,
  type CauseSubtypeCode, type LocationCode, type Option, type PwatPick, type RegionCode, type SideCode, type SiteCode,
} from '@/lib/clinicalCatalog';
import { formatAreaDisplay } from '@/lib/naming';
import {
  PWAT_FIELDS, PWAT_MAX, PWAT_NA_LABEL, PWAT_SOURCE, pwatItem, pwatLevel, pwatScoredCount, pwatTotal, pwatTotalText, SKIN_FACTORS, SKIN_NONE, SKIN_NOT_ASSESSED, skinFactorsText, skinScore,
  type PwatDirectField, type PwatField, type PwatScore, type SkinChoice,
} from '@/lib/pwat';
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
function CauseSelect<Code extends string>({ title, options, value, select }: {
  title: string; options: readonly Option<Code>[]; value?: Code; select: (code: Code) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = options.find((o) => o.code === value)?.label;
  return <View style={{ gap: 8 }}>
    <FieldTitle>{title}</FieldTitle>
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityValue={{ text: label ?? 'Chưa chọn' }}
      onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 50, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: 12 }}>
      <Text style={{ flex: 1, color: label ? C.text : C.textSoft }}>{label ?? 'Chọn'}</Text>
      <Ionicons name="chevron-down" size={20} color={C.text} />
    </Pressable>
    <Sheet visible={open} title={'Chọn ' + title.toLowerCase()} onClose={() => setOpen(false)}>
      {options.map((o) => <Pressable key={o.code} accessibilityRole="radio" accessibilityState={{ checked: value === o.code }} accessibilityLabel={o.label}
        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 50, borderBottomWidth: 1, borderColor: C.border }}
        onPress={() => { setOpen(false); if (value !== o.code) select(o.code); }}>
        <Text style={{ flex: 1, color: value === o.code ? C.primary : C.text }}>{o.label}</Text>
        {value === o.code ? <Ionicons name="checkmark" size={22} color={C.primary} /> : null}
      </Pressable>)}
    </Sheet>
  </View>;
}

export function CausePicker({ value, onChange, error }: { value: CauseDraft; onChange: (v: CauseDraft) => void; error?: string }) {
  const g = CAUSE_GROUPS.find((x) => x.code === value.group);
  return <View style={{ gap: 20 }} testID="chon-nguyen-nhan">
    <CauseSelect<CauseGroupCode> title="Nguyên nhân" options={CAUSE_GROUPS} value={value.group}
      select={(group) => onChange({ group, confirmation: group === 'unknown_cause' ? 'insufficient' : undefined, subtype: CAUSE_GROUPS.find((x) => x.code === group)!.subtypes.length ? undefined : null })} />
    {g?.subtypes.length ? <CauseSelect<CauseSubtypeCode> title="Loại chi tiết" options={g.subtypes} value={value.subtype ?? undefined}
      select={(subtype) => onChange({ ...value, subtype, confirmation: undefined })} /> : null}
    <View accessibilityRole="radiogroup">
      <FieldTitle error={error}>Mức độ xác định nguyên nhân</FieldTitle>
      {CAUSE_CONFIRMATIONS.filter(c => value.group !== 'unknown_cause' || c.code === 'insufficient').map(({ code, label }) => <Pressable key={code} accessibilityRole="radio" accessibilityLabel={label}
        accessibilityState={{ checked: code === value.confirmation }} onPress={() => onChange({ ...value, confirmation: code })}
        style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ionicons name={code === value.confirmation ? 'radio-button-on' : 'radio-button-off'} size={22} color={code === value.confirmation ? C.primary : C.textSoft} />
        <Text style={{ flex: 1, color: C.text }}>{label}</Text>
      </Pressable>)}
    </View>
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

export type AssessmentGroup = 'pwat' | 'clinical' | 'plan';
/**
 * 02/12/2026 (revPWAT): ba nhóm. Nhóm 1 là 8 tiêu chí revPWAT 2013 (thay nhóm Tình trạng vết thương cũ);
 * nhóm 2 là đánh giá lâm sàng bổ sung (không cộng vào tổng PWAT); nhóm 3 là kế hoạch theo dõi (giữ nguyên).
 */
export const ASSESSMENT_GROUPS: { key: AssessmentGroup; title: string; short: string; reviewTitle: string; unit: string; fields: AssessmentField[] }[] = [
  { key: 'pwat', title: 'Tình trạng vết thương (PWAT)', short: 'PWAT', reviewTitle: 'Chi tiết 8 tiêu chí PWAT', unit: 'Tiêu chí', fields: [...PWAT_FIELDS] },
  { key: 'clinical', title: 'Đánh giá lâm sàng bổ sung', short: 'Lâm sàng bổ sung', reviewTitle: 'Đánh giá lâm sàng bổ sung', unit: 'Mục', fields: ['exudate', 'infection', 'pain', 'progress', 'symptomSource'] },
  { key: 'plan', title: 'Kế hoạch theo dõi', short: 'Kế hoạch theo dõi', reviewTitle: 'Kế hoạch theo dõi', unit: 'Mục', fields: ['followUp', 'reviewDate', 'visibleToPatient'] },
];
export const groupOfField = (f: string): AssessmentGroup | undefined => ASSESSMENT_GROUPS.find((g) => (g.fields as string[]).includes(f))?.key;
/** 16 bước theo đúng thứ tự nhóm (8 + 5 + 3); mỗi tiêu chí là một bước của wizard. */
export const ASSESSMENT_STEPS: AssessmentField[] = ASSESSMENT_GROUPS.flatMap((g) => g.fields);
/** Chỉ số của màn Xem lại (sau tiêu chí cuối). */
export const REVIEW_STEP = ASSESSMENT_STEPS.length;

const filled = (d: AssessmentDraft, f: AssessmentField) => { const v = d[f]; return Array.isArray(v) ? v.length > 0 : v !== undefined; };
const isPwatField = (f: AssessmentField): f is PwatField => (PWAT_FIELDS as readonly string[]).includes(f);

/** Điểm PWAT của bản nháp: số 0..4, null (chưa đủ thông tin để chấm) hoặc undefined (chưa chọn). Không suy điểm nào. */
export function draftPwatScore(d: AssessmentDraft, f: PwatField): PwatScore | null | undefined {
  if (f === 'periwoundSkinViability') {
    const s = d.periwoundSkinViability;
    if (!s?.length) return undefined;
    if (s.includes(SKIN_NOT_ASSESSED)) return null;
    return skinScore(s.filter((c) => c !== SKIN_NONE && c !== SKIN_NOT_ASSESSED).length);
  }
  const v = d[f];
  return v === undefined ? undefined : v === 'na' ? null : v;
}
/** Tổng PWAT của bản nháp: chỉ khi đủ 8 điểm số (không có "chưa đủ thông tin" hay chưa chọn). */
export function draftPwatTotal(d: AssessmentDraft): { total: number | null; scored: number } {
  const scores = Object.fromEntries(PWAT_FIELDS.map((f) => [f, draftPwatScore(d, f)])) as Record<PwatField, PwatScore | null | undefined>;
  return { total: pwatTotal(scores), scored: pwatScoredCount(scores) };
}

function skinChoiceText(choices: readonly SkinChoice[]): string {
  if (choices.includes(SKIN_NOT_ASSESSED)) return PWAT_NA_LABEL;
  const factors = choices.filter((c) => c !== SKIN_NONE && c !== SKIN_NOT_ASSESSED);
  return factors.length ? skinFactorsText(factors) : 'Không có bất thường';
}
/** Giá trị một tiêu chí PWAT dạng chữ: "2 điểm · mô tả", hoặc "Chưa đủ thông tin để chấm". */
function pwatText(d: AssessmentDraft, f: PwatField): string | undefined {
  const s = draftPwatScore(d, f);
  if (s === undefined) return undefined;
  if (s === null) return PWAT_NA_LABEL;
  return `${s} điểm · ${f === 'periwoundSkinViability' ? skinChoiceText(d.periwoundSkinViability!) : pwatLevel(f, s)?.vi ?? ''}`;
}

/** Giá trị ngắn của một trường (dòng "Lần trước"). undefined khi chưa chọn. */
function fieldText(d: AssessmentDraft, f: AssessmentField, today: string): string | undefined {
  if (!filled(d, f)) return undefined;
  if (isPwatField(f)) return pwatText(d, f);
  switch (f) {
    case 'exudate': return `Dịch tiết ${labelOf(EXUDATE_LEVELS, d.exudate).toLowerCase()}`;
    case 'infection': return `Nhiễm trùng: ${labelsOf(INFECTION_SIGNS, d.infection).toLowerCase()}`;
    case 'pain': return `Đau ${painText(d.pain)}`;
    case 'progress': return labelOf(PROGRESS_LEVELS, d.progress);
    case 'symptomSource': return labelOf(SYMPTOM_SOURCES, d.symptomSource);
    case 'followUp': return labelOf(FOLLOW_UP_PLANS, d.followUp);
    case 'reviewDate': return d.reviewDate === 'undetermined' ? 'Tái đánh giá: chưa xác định' : d.reviewDate! < today ? undefined : `Tái đánh giá ${fmtDate(d.reviewDate!)}`;
    case 'visibleToPatient': return d.visibleToPatient ? 'Bệnh nhân xem được' : 'Không hiện cho bệnh nhân';
  }
}

/** Giá trị của một trường ở màn Xem lại: đúng nhãn đã chọn; chưa chọn thì undefined (màn Xem lại ghi "Chưa chọn"). */
function reviewText(d: AssessmentDraft, f: AssessmentField, today: string, saved = false): string | undefined {
  if (!filled(d, f)) return undefined;
  if (isPwatField(f)) {
    const s = draftPwatScore(d, f);
    if (s === null) return PWAT_NA_LABEL;
    return f === 'periwoundSkinViability' ? skinChoiceText(d.periwoundSkinViability!) : pwatLevel(f, s)?.vi;
  }
  switch (f) {
    case 'exudate': return labelOf(EXUDATE_LEVELS, d.exudate);
    case 'infection': return labelsOf(INFECTION_SIGNS, d.infection);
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

/** Bản nháp tương ứng lần trước, chỉ để hiện dòng "Lần trước". Bản ghi danh mục cũ chỉ có các trường lâm sàng, kế hoạch (không có điểm PWAT). */
function previousDraft(l: AssessmentLabels | undefined): AssessmentDraft | undefined {
  if (!l) return undefined;
  if (isPwatLabels(l)) return draftFromLabels(l);
  return { exudate: l.exudate, infection: l.infection, pain: l.pain, progress: l.progress, symptomSource: l.symptomSource, followUp: l.followUp };
}

/** Lần đánh giá trước: một dòng tóm tắt, mở “Xem chi tiết” để thấy đủ. Nền xám để tách khỏi giá trị đang nhập. Không chép giá trị nào sang đánh giá mới. */
export function PreviousCard({ previous }: { previous: PreviousAssessment }) {
  const [open, setOpen] = useState(false);
  const rows = previous.labels ? labelRows(previous.labels, fmtDate) : previous.legacyRows ?? [];
  const line = previous.labels
    ? isPwatLabels(previous.labels)
      ? [`PWAT ${pwatTotalText(previous.labels.pwat)}`, labelOf(FOLLOW_UP_PLANS, previous.labels.followUp)].join(' · ')
      : ['Danh mục cũ', labelOf(SEVERITY_LEVELS, previous.labels.severity), labelOf(FOLLOW_UP_PLANS, previous.labels.followUp)].join(' · ')
    : rows.slice(0, 2).map((r) => r.value).filter(Boolean).join(' · ') || 'Đánh giá cũ không theo danh mục';
  return <View testID="danh-gia-truoc" style={{ gap: 6, padding: 12, borderRadius: 12, backgroundColor: C.surfaceMuted, borderWidth: 1, borderColor: C.border }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <Ionicons name="time-outline" size={18} color={C.textSoft} style={{ marginTop: 3 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>{`Lần đánh giá trước · ${fmtDate(previous.date)}`}</Text>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{line}</Text>
      </View>
    </View>
    <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open} accessibilityLabel={open ? 'Ẩn chi tiết' : 'Xem chi tiết'}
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
 * Không tự chuyển bước khi chọn: chỉ nút Tiếp mới đi tiếp.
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

/** Thanh tiến độ của nhóm đang làm (8 đoạn cho PWAT, 5 và 3 cho hai nhóm sau). */
function WizardProgress({ index, total }: { index: number; total: number }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
    {Array.from({ length: total }, (_, i) => <View key={i} style={{ flex: 1, height: i === index ? 8 : 6, borderRadius: 4, backgroundColor: i <= index ? C.primary : C.border }} />)}
  </View>;
}

/** Ô số điểm 0..4 cạnh mỗi lựa chọn PWAT. */
function ScoreBadge({ score, on }: { score: number; on?: boolean }) {
  return <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.primary : C.sectionHeaderBg, borderWidth: 1, borderColor: on ? C.primary : C.sectionBorder }}>
    <Text style={[{ color: on ? C.onPrimary : C.navy, fontWeight: '700' }, numeric]}>{score}</Text>
  </View>;
}

/** Một mức điểm PWAT: vòng chọn, ô điểm, mô tả của mức. Cao tối thiểu 56. */
function ScoreRow({ score, label, on, onPress }: { score: PwatScore; label: string; on: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${score} điểm: ${label}`} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: on ? 2 : 1,
      borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : pressed ? C.surfaceMuted : C.card })}>
    <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={24} color={on ? C.primary : C.textSoft} />
    <ScoreBadge score={score} on={on} />
    <Text style={{ flex: 1, color: C.text, fontWeight: on ? '700' : '500' }}>{label}</Text>
  </Pressable>;
}

/** 5 mức điểm của một tiêu chí PWAT và lựa chọn "Chưa đủ thông tin để chấm" (lưu null, không tính tổng). */
function ScoreRows({ field, value, onChange }: { field: PwatDirectField; value: PwatPick | undefined; onChange: (v: PwatPick) => void }) {
  return <View accessibilityRole="radiogroup" style={{ gap: 8 }} testID={`chon-diem-${field}`}>
    {pwatItem(field).levels.map((l) => <ScoreRow key={l.score} score={l.score} label={l.vi} on={value === l.score} onPress={() => onChange(l.score)} />)}
    <OptionRow kind="radio" on={value === 'na'} label={PWAT_NA_LABEL} onPress={() => onChange('na')} />
  </View>;
}

/** Số đo hiện có của ảnh (tiêu chí Kích thước): chỉ để bác sĩ tham khảo, không tự chấm điểm. */
export type PwatMeasurement = { referenceAreaCm2: number | null; referenceMethod: string | null; aiAreaCm2: number | null; aiNote?: string };

function MeasurementBox({ m }: { m?: PwatMeasurement }) {
  const ref = m?.referenceAreaCm2 ?? null;
  const onBoundary = ref !== null && (ref === 2 || ref === 10);
  return <View testID="so-do-kich-thuoc" style={{ gap: 2, padding: 10, borderRadius: 10, backgroundColor: C.surfaceMuted, borderWidth: 1, borderColor: C.border }}>
    <Text style={{ color: C.text, fontWeight: '700', fontSize: T.small }}>Số đo hiện có</Text>
    <InfoRow label="Bác sĩ đo" value={ref !== null ? `${formatAreaDisplay(ref)}${m?.referenceMethod ? ` · ${m.referenceMethod}` : ''}` : 'Không đo'} />
    <InfoRow label="AI/AR" value={m?.aiAreaCm2 != null ? `${formatAreaDisplay(m.aiAreaCm2)} · ${m.aiNote ?? 'chưa kiểm chứng'}` : 'Chưa có số đo tự động'} />
    {onBoundary ? <Text accessibilityRole="alert" style={{ color: C.amber, fontSize: T.small, fontWeight: '600' }}>{`Số đo đúng ${formatAreaDisplay(ref)} nằm ở biên hai mức của bảng gốc; quy tắc chọn mức tại biên chưa được nhóm chuyên môn thống nhất.`}</Text> : null}
    <Muted>Số đo AI là vùng phân đoạn trên ảnh, không mặc định tương đương cách đo của revPWAT.</Muted>
  </View>;
}

/** Chọn yếu tố da quanh vết thương; điểm tính từ số yếu tố và hiện ngay bên dưới. */
function SkinRows({ value, onChange }: { value: SkinChoice[] | undefined; onChange: (v: SkinChoice[]) => void }) {
  const sel = value ?? [];
  const score = draftPwatScore({ periwoundSkinViability: sel }, 'periwoundSkinViability');
  const count = sel.filter((c) => c !== SKIN_NONE && c !== SKIN_NOT_ASSESSED).length;
  return <View style={{ gap: 8 }}>
    <View testID="diem-da-quanh" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, backgroundColor: C.sectionHeaderBg, borderWidth: 1, borderColor: C.sectionBorder }}>
      {typeof score === 'number' ? <ScoreBadge score={score} on /> : null}
      <Text style={{ flex: 1, color: C.navy, fontWeight: '700' }}>
        {score === undefined ? 'Chưa chọn' : score === null ? `${PWAT_NA_LABEL} · không tính tổng` : count === 0 ? 'Không có bất thường · 0 điểm' : `${count} yếu tố · ${score} điểm`}
      </Text>
    </View>
    <CheckRows options={SKIN_OPTIONS} value={sel} exclusive={EXCLUSIVE.skin} onChange={onChange} testID="chon-da-quanh" />
  </View>;
}

/** Hướng dẫn chấm của tiêu chí PWAT: đoạn hướng dẫn và các mức theo bảng gốc tiếng Anh. Mặc định thu gọn. */
function PwatGuide({ field }: { field: PwatField }) {
  const [open, setOpen] = useState(false);
  const item = pwatItem(field);
  return <View style={{ gap: 6 }}>
    <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open} accessibilityLabel={`Hướng dẫn chấm ${item.vi}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' }}>
      <Ionicons name="help-circle-outline" size={20} color={C.primary} />
      <Text style={{ color: C.primary, fontWeight: '600' }}>{open ? 'Ẩn hướng dẫn chấm' : 'Hướng dẫn chấm'}</Text>
    </Pressable>
    {open ? <View testID="huong-dan-cham" style={{ gap: 4 }}>
      <Text style={{ color: C.textBody, fontSize: T.small }}>{item.guide}</Text>
      <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '700' }}>{`Bảng gốc (${item.en})`}</Text>
      {item.levels.map((l) => <Text key={l.score} style={{ color: C.textSoft, fontSize: T.small }}>{`${l.score}: ${l.en}`}</Text>)}
      {field === 'periwoundSkinViability' ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{`Yếu tố: ${SKIN_FACTORS.map((x) => x.en).join(', ')}`}</Text> : null}
      <Text style={{ color: C.textSoft, fontSize: T.caption }}>{`${PWAT_SOURCE}. Bản dịch tiếng Việt chờ nhóm chuyên môn xác nhận.`}</Text>
    </View> : null}
  </View>;
}

/**
 * 02/12/2026 (revPWAT): một màn của wizard, chỉ một tiêu chí. Thứ tự: ảnh tham chiếu (nếu màn cha truyền vào), tên nhóm và
 * "Tiêu chí n/8" với thanh tiến độ của nhóm, rồi thẻ tiêu chí (tiêu đề nền #EAF3FB, mô tả, các mức điểm có ô số).
 * Không có lựa chọn nào được chọn sẵn, không tự chuyển bước; nút Quay lại, Tiếp do màn cha đặt ở chân màn.
 */
export function AssessmentStep({ wizard, value, onChange, hasPrevious, previous, photo, measurement, prefillNote }: {
  wizard: AssessmentWizard; value: AssessmentDraft; onChange: (v: AssessmentDraft) => void; hasPrevious: boolean; previous?: PreviousAssessment;
  /** Ảnh tham chiếu (phóng to được) hoặc ghi chú không có ảnh; hiện trên mọi tiêu chí. */
  photo?: ReactNode;
  /** Số đo của ảnh, chỉ hiện ở tiêu chí Kích thước. */
  measurement?: PwatMeasurement;
  /** 08/12/2026: ghi chú "Từ lần khám ngày …" theo trường, khi giá trị của trường đang là phần điền sẵn. */
  prefillNote?: (f: AssessmentField) => string | undefined;
}) {
  const f = wizard.field;
  if (!f) return null;
  const group = ASSESSMENT_GROUPS.find((g) => g.key === groupOfField(f))!;
  const inGroup = group.fields.indexOf(f);
  const pwat = isPwatField(f) ? pwatItem(f) : undefined;
  const title = pwat ? pwat.vi : f === 'pain' ? 'Mức độ đau (0 đến 10)' : ASSESSMENT_FIELD_LABEL[f];
  return <View style={{ gap: 12 }} testID="bieu-mau-danh-gia">
    {photo}
    <View testID="tien-do-danh-gia" accessible accessibilityRole="progressbar"
      accessibilityLabel={`${group.title}, ${group.unit.toLowerCase()} ${inGroup + 1} trên ${group.fields.length}: ${title}. Bước ${wizard.index + 1} trên ${ASSESSMENT_STEPS.length}`}
      accessibilityValue={{ min: 1, max: group.fields.length, now: inGroup + 1 }} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <Text style={{ flex: 1, color: C.primary, fontWeight: '700' }} testID="nhom-danh-gia">{group.short}</Text>
        <Text style={[{ color: C.navy, fontWeight: '700' }, numeric]} testID="so-tieu-chi">{`${group.unit} ${inGroup + 1}/${group.fields.length}`}</Text>
      </View>
      <WizardProgress index={inGroup} total={group.fields.length} />
    </View>
    <Card testID={`tieu-chi-${f}`}>
      <AssessmentFieldBody field={f} value={value} onChange={onChange} hasPrevious={hasPrevious} previous={previous} measurement={measurement} prefillNote={prefillNote} error={wizard.error} />
    </Card>
    {/* Lần đánh giá trước (kể cả đánh giá cũ): một thẻ gọn dưới tiêu chí đầu, để thẻ tiêu chí nằm ngay dưới ảnh; các tiêu chí sau có dòng "Lần trước". */}
    {previous && wizard.index === 0 ? <PreviousCard previous={previous} /> : null}
  </View>;
}

/** Tên hiển thị của một tiêu chí (PWAT theo tên tiếng Việt). */
export const fieldTitle = (f: AssessmentField) => { const pw = isPwatField(f) ? pwatItem(f) : undefined; return pw ? pw.vi : f === 'pain' ? 'Mức độ đau (0 đến 10)' : ASSESSMENT_FIELD_LABEL[f]; };
/** 08/12/2026: giá trị đã chọn của một tiêu chí dạng chữ (màn Điền phiếu); chưa chọn thì undefined. */
export const fieldValueText = (d: AssessmentDraft, f: AssessmentField) => {
  const t = reviewText(d, f, todayIso());
  if (t === undefined || !isPwatField(f)) return t;
  const sc = draftPwatScore(d, f);
  return sc === null || sc === undefined ? t : `${sc} điểm · ${t}`;
};
export const isSingleChoice = (f: AssessmentField) => f !== 'infection' && f !== 'periwoundSkinViability';

/**
 * Thân một tiêu chí: tiêu đề, mô tả, "Lần trước", điền sẵn, số đo (Kích thước), lỗi, các lựa chọn và hướng dẫn chấm.
 * Dùng chung cho wizard (mỗi màn một tiêu chí) và màn Điền phiếu (08/12/2026: bảng chọn mở từ dòng tiêu chí).
 */
export function AssessmentFieldBody({ field: f, value, onChange, hasPrevious, previous, measurement, prefillNote, error, titleShown }: {
  field: AssessmentField; value: AssessmentDraft; onChange: (v: AssessmentDraft) => void; hasPrevious: boolean; previous?: PreviousAssessment;
  measurement?: PwatMeasurement; prefillNote?: (f: AssessmentField) => string | undefined; error?: string;
  /** 12/12/2026: bảng chọn đã ghi tên tiêu chí ở đầu: chỉ hiện tên gốc tiếng Anh, không lặp tên tiếng Việt. */
  titleShown?: boolean;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const set = <K extends keyof AssessmentDraft>(k: K) => (v: AssessmentDraft[K]) => onChange({ ...value, [k]: v });
  const today = todayIso();
  const prevDraft = previousDraft(previous?.labels);
  const prev = prevDraft && f !== 'reviewDate' && f !== 'visibleToPatient' ? fieldText(prevDraft, f, '0000-00-00') : undefined;
  const pwat = isPwatField(f) ? pwatItem(f) : undefined;
  const multi = f === 'infection' || f === 'periwoundSkinViability';
  const title = pwat ? pwat.vi : f === 'pain' ? 'Mức độ đau (0 đến 10)' : ASSESSMENT_FIELD_LABEL[f];
  const help = f === 'infection' ? 'Không ghi nhận: đã đánh giá, không thấy dấu hiệu nào. Chưa đánh giá: chưa khám hoặc chưa đủ thông tin.' : undefined;
  const note = f === 'progress' && !hasPrevious ? 'Chưa có lần đánh giá trước nên chỉ chọn được “Chưa đủ thông tin”.' : undefined;
  const reviewOptions: Option[] = [
    ...REVIEW_OFFSETS.map((d) => { const iso = addDays(today, d); return { code: iso, label: `Sau ${d} ngày (${fmtDate(iso)})` }; }),
    { code: 'undetermined', label: 'Chưa xác định' },
  ];
  const control = (() => {
    switch (f) {
      case 'size': case 'depth': case 'necroticTissueType': case 'necroticTissueAmount':
      case 'granulationTissueType': case 'granulationTissueAmount': case 'edges':
        return <ScoreRows field={f} value={value[f]} onChange={set(f)} />;
      case 'periwoundSkinViability': return <SkinRows value={value.periwoundSkinViability} onChange={set('periwoundSkinViability')} />;
      case 'exudate': return <RadioRows options={EXUDATE_LEVELS} value={value.exudate} onChange={set('exudate')} />;
      case 'infection': return <CheckRows options={INFECTION_SIGNS} value={value.infection} exclusive={EXCLUSIVE.infection} onChange={set('infection')} testID="chon-nhiem-trung" />;
      case 'pain': return <PainGrid value={value.pain} onChange={set('pain')} />;
      case 'progress': return <RadioRows options={hasPrevious ? PROGRESS_LEVELS : PROGRESS_LEVELS.filter((x) => x.code === 'insufficient')} value={value.progress} onChange={set('progress')} />;
      case 'symptomSource': return <RadioRows options={SYMPTOM_SOURCES} value={value.symptomSource} onChange={set('symptomSource')} />;
      case 'followUp': return <RadioRows options={FOLLOW_UP_PLANS} value={value.followUp} onChange={set('followUp')} />;
      // Ngày đã qua (bản nháp cũ) không hiện là đang chọn, để bác sĩ chọn lại.
      case 'reviewDate': return <RadioRows options={reviewOptions} value={value.reviewDate && value.reviewDate !== 'undetermined' && value.reviewDate < today ? undefined : value.reviewDate} onChange={set('reviewDate')} />;
      case 'visibleToPatient': return <RadioRows options={[{ code: 'yes', label: 'Có' }, { code: 'no', label: 'Không' }]} value={value.visibleToPatient === undefined ? undefined : value.visibleToPatient ? 'yes' : 'no'} onChange={(v) => set('visibleToPatient')(v === 'yes')} />;
    }
  })();
  return <>
      {titleShown ? (pwat ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{pwat.en}</Text> : null) : <SectionHeader caption={pwat ? pwat.en : undefined}>{title}</SectionHeader>}
      {pwat ? <Text style={{ color: C.textBody, fontSize: T.small }}>{pwat.hint}</Text> : null}
      {multi ? <Text style={{ color: C.textSoft, fontSize: T.small }}>Chọn một hoặc nhiều mục</Text> : null}
      {help ? <Pressable onPress={() => setHelpOpen(!helpOpen)} accessibilityRole="button" accessibilityState={{ expanded: helpOpen }} aria-expanded={helpOpen} accessibilityLabel={`Giải thích ${title}`} hitSlop={10}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 44, alignSelf: 'flex-start' }}>
        <Ionicons name="help-circle-outline" size={20} color={C.primary} />
        <Text style={{ color: C.primary, fontSize: T.small, fontWeight: '600' }}>Giải thích</Text>
      </Pressable> : null}
      {help && helpOpen ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{help}</Text> : null}
      {prev ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} testID="lan-truoc">
        <Ionicons name="time-outline" size={14} color={C.textSoft} />
        <Text style={{ flex: 1, color: C.textSoft, fontSize: T.small, fontStyle: 'italic' }}>{`Lần trước: ${prev}`}</Text>
      </View> : null}
      {note ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{note}</Text> : null}
      {prefillNote?.(f) ? <View testID="dien-san-truong" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: C.sectionHeaderBg }}>
        <Ionicons name="return-down-forward-outline" size={14} color={C.primary} />
        <Text style={{ color: C.primary, fontSize: T.small, fontWeight: '600' }}>{prefillNote(f)}</Text>
      </View> : null}
      {f === 'size' ? <MeasurementBox m={measurement} /> : null}
      {error ? <Text accessibilityRole="alert" testID="loi-tieu-chi" style={{ color: C.red, fontSize: T.small, fontWeight: '700' }}>{error}</Text> : null}
      {control}
      {pwat ? <PwatGuide field={pwat.field} /> : null}
  </>;
}

/** Thẻ tổng điểm PWAT: "n/32" khi đủ 8 tiêu chí; còn thiếu thì "Chưa đủ dữ liệu" và số tiêu chí đã chấm. Không kết luận lâm sàng. */
export function PwatTotalCard({ value, testID = 'ket-qua-pwat' }: { value: AssessmentDraft; testID?: string }) {
  const { total, scored } = draftPwatTotal(value);
  return <View testID={testID} accessible accessibilityLabel={`Kết quả PWAT: ${total !== null ? `${total} trên ${PWAT_MAX}` : `chưa đủ dữ liệu, ${scored} trên 8 tiêu chí đã chấm`}`}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 14, backgroundColor: C.navy }}>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ color: C.onDarkSoft, fontSize: T.small, fontWeight: '700', letterSpacing: 0.6 }}>KẾT QUẢ PWAT</Text>
      <Text style={{ color: C.onDarkSoft, fontSize: T.caption }}>{total !== null ? 'Đủ 8/8 tiêu chí · revPWAT 2013' : `${scored}/8 tiêu chí đã chấm · không tính tổng`}</Text>
    </View>
    <Text testID="tong-pwat" style={[{ color: C.onPrimary, fontSize: total !== null ? T.clinical : T.titleM, fontWeight: '700' }, numeric]}>
      {total !== null ? `${total}/${PWAT_MAX}` : 'Chưa đủ dữ liệu'}
    </Text>
  </View>;
}

/**
 * 02/12/2026 (revPWAT): trình bày kết quả đánh giá. Dùng chung cho màn Xem lại trước khi lưu (có onEdit: "Sửa >" ở mỗi nhóm
 * và chạm từng dòng để sửa), Chi tiết ảnh và Chi tiết đánh giá (không có onEdit: chỉ xem). Thứ tự: KẾT QUẢ PWAT,
 * Chi tiết 8 tiêu chí, Đánh giá lâm sàng bổ sung, Kế hoạch theo dõi. Tiêu đề nhóm nền #EAF3FB, chữ #17324D, thân trắng.
 * Không gộp điểm PWAT với nhãn ảnh hay kết quả AI.
 */
export function AssessmentReview({ value, onEdit, testID = 'xem-lai-danh-gia' }: { value: AssessmentDraft; onEdit?: (f: AssessmentField) => void; testID?: string }) {
  const today = todayIso();
  const saved = !onEdit;
  return <View style={{ gap: 10 }} testID={testID}>
    <PwatTotalCard value={value} />
    {ASSESSMENT_GROUPS.map((g) => <Card key={g.key} testID={`${testID}-nhom-${g.key}`}>
      <SectionHeader action={onEdit ? 'Sửa' : undefined} actionLabel={`Sửa ${g.reviewTitle.toLowerCase()}`} onAction={onEdit ? () => onEdit(g.fields[0]) : undefined}>{g.reviewTitle}</SectionHeader>
      <View>
        {g.fields.map((f, i) => {
          const v = reviewText(value, f, today, saved);
          const score = isPwatField(f) ? draftPwatScore(value, f) : undefined;
          const missing = saved ? 'Không có' : 'Chưa chọn';
          const label = isPwatField(f) ? pwatItem(f).vi : ASSESSMENT_FIELD_LABEL[f];
          const rowStyle = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 44, paddingVertical: 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.border };
          const inner = <>
            <Text style={{ width: '38%', color: C.textSoft, fontSize: T.small }}>{label}</Text>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
              <Text style={{ flexShrink: 1, color: v ? C.text : saved ? C.textSoft : C.red, fontWeight: v ? '600' : '700', textAlign: 'right' }}>{v ?? missing}</Text>
              {typeof score === 'number' ? <ScoreBadge score={score} /> : null}
            </View>
          </>;
          const a11y = `${label}: ${typeof score === 'number' ? `${score} điểm, ` : ''}${v ?? missing}`;
          return onEdit
            ? <Pressable key={f} testID={`dong-${f}`} onPress={() => onEdit(f)} accessibilityRole="button" accessibilityLabel={`${a11y}. Sửa`}
              style={({ pressed }) => ({ ...rowStyle, opacity: pressed ? 0.7 : 1 })}>{inner}</Pressable>
            : <View key={f} testID={`dong-${f}`} accessible accessibilityLabel={a11y} style={rowStyle}>{inner}</View>;
        })}
      </View>
    </Card>)}
  </View>;
}

/** Kết quả đã lưu: bản ghi revPWAT hiện bằng đúng thành phần của màn Xem lại (chỉ xem); bản ghi danh mục cũ hiện bảng nhãn cũ, ghi rõ là danh mục cũ. */
export function SavedAssessment({ labels, testID = 'ket-qua-danh-gia' }: { labels: AssessmentLabels; testID?: string }) {
  if (isPwatLabels(labels)) return <AssessmentReview value={draftFromLabels(labels)} testID={testID} />;
  return <View testID={testID} style={{ gap: 8 }}>
    <View testID="danh-gia-thang-cu" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', padding: 10, borderRadius: 10, backgroundColor: C.surfaceMuted, borderWidth: 1, borderColor: C.border }}>
      <Ionicons name="archive-outline" size={18} color={C.textSoft} />
      <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>Đánh giá theo danh mục cũ (trước revPWAT). Không có điểm PWAT; dữ liệu giữ nguyên, không chuyển đổi.</Text>
    </View>
    <LabelTable labels={labels} />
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

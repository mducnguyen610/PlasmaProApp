import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, Choices, InfoRow, Muted, SectionTitle } from '@/components/ui';
import {
  ASSESSMENT_FIELD_LABEL, BODY_REGIONS, CATALOG_DISCLAIMER, CAUSE_CONFIRMATIONS, CAUSE_GROUPS, EXCLUSIVE, EXUDATE_LEVELS, FOLLOW_UP_PLANS,
  INFECTION_SIGNS, labelRows, PAIN_NOT_ASSESSABLE_LABEL, PERIWOUND_SIGNS, PROGRESS_LEVELS, regionOf, SEVERITY_LEVELS, SIDES, SYMPTOM_SOURCES,
  TISSUE_TYPES, toggleMulti, type AssessmentDraft, type AssessmentField, type AssessmentLabels, type CauseConfirmationCode, type CauseGroupCode,
  type CauseSubtypeCode, type LocationCode, type Option, type RegionCode, type SideCode, type SiteCode,
} from '@/lib/clinicalCatalog';
import { addDays } from '@/lib/course';
import { todayIso } from '@/lib/store';
import { fmtDate } from '@/lib/format';
import { C, T } from '@/theme';

export function FieldTitle({ children, error, testID }: { children: string; error?: string; testID?: string }) {
  return <View style={{ gap: 2, marginTop: 6 }} testID={testID}>
    <Text style={{ color: C.text, fontWeight: '700' }}>{children}</Text>
    {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontSize: T.small, fontWeight: '600' }}>{error}</Text> : null}
  </View>;
}

/** Chọn một trong danh mục mã cố định. */
export function SingleChoice<Cd extends string>({ options, value, onChange }: { options: readonly Option<Cd>[]; value: Cd | undefined; onChange: (v: Cd) => void }) {
  return <Choices<Cd> value={(value ?? '') as Cd} onChange={onChange} options={options.map((o) => ({ value: o.code, label: o.label }))} />;
}

/** Chọn nhiều; nhãn loại trừ tự bỏ các nhãn mâu thuẫn (toggleMulti). */
export function MultiChoice<Cd extends string>({ options, value, exclusive, onChange, testID }: { options: readonly Option<Cd>[]; value: Cd[] | undefined; exclusive: readonly Cd[]; onChange: (v: Cd[]) => void; testID?: string }) {
  const sel = value ?? [];
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} testID={testID}>
    {options.map((o) => {
      const on = sel.includes(o.code);
      return <Pressable key={o.code} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={o.label}
        onPress={() => onChange(toggleMulti(sel, o.code, exclusive))}
        style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primary : C.card }}>
        <Ionicons name={on ? 'checkbox' : 'square-outline'} size={18} color={on ? C.onPrimary : C.textSoft} />
        <Text style={{ color: on ? C.onPrimary : C.textBody, fontWeight: on ? '600' : '500', fontSize: T.small }}>{o.label}</Text>
      </Pressable>;
    })}
  </View>;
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

const PAIN_OPTIONS: Option[] = [...Array.from({ length: 11 }, (_, i) => ({ code: String(i), label: String(i) })), { code: 'not_assessable', label: PAIN_NOT_ASSESSABLE_LABEL }];
const REVIEW_OFFSETS = [3, 7, 14, 28];

/**
 * Biểu mẫu đánh giá theo danh mục cố định (mục 9). Không có ô nhập chữ tự do. Không có lựa chọn nào được chọn sẵn.
 * previous: lần đánh giá trước của cùng vết, chỉ để so sánh, không chép giá trị nào vào biểu mẫu.
 */
export function AssessmentForm({ value, onChange, errors, hasPrevious, previous }: {
  value: AssessmentDraft; onChange: (v: AssessmentDraft) => void; errors?: Partial<Record<AssessmentField, string>>;
  hasPrevious: boolean; previous?: { labels?: AssessmentLabels; date: string; legacySummary?: string };
}) {
  const set = <K extends AssessmentField>(k: K) => (v: AssessmentDraft[K]) => onChange({ ...value, [k]: v });
  const today = todayIso();
  const reviewOptions: Option[] = [
    ...REVIEW_OFFSETS.map((d) => { const iso = addDays(today, d); return { code: iso, label: `Sau ${d} ngày (${fmtDate(iso)})` }; }),
    { code: 'undetermined', label: 'Chưa xác định' },
  ];
  const progressOptions = hasPrevious ? PROGRESS_LEVELS : PROGRESS_LEVELS.filter((p) => p.code === 'insufficient');
  return <View style={{ gap: 10 }} testID="bieu-mau-danh-gia">
    <Muted>{CATALOG_DISCLAIMER}</Muted>
    {previous ? <Card testID="danh-gia-truoc">
      <SectionTitle>{`Lần đánh giá trước (${fmtDate(previous.date)})`}</SectionTitle>
      {previous.labels
        ? labelRows(previous.labels, fmtDate).slice(0, 8).map((r) => <InfoRow key={r.label} label={r.label} value={r.value} />)
        : <Muted>{previous.legacySummary || 'Đánh giá cũ không theo danh mục; xem chi tiết trong lịch sử vết thương.'}</Muted>}
    </Card> : null}
    <FieldTitle error={errors?.severity}>{ASSESSMENT_FIELD_LABEL.severity}</FieldTitle>
    <Muted>Bác sĩ chọn. Ứng dụng không tính mức độ từ diện tích.</Muted>
    <SingleChoice options={SEVERITY_LEVELS} value={value.severity} onChange={set('severity')} />
    <FieldTitle error={errors?.tissue}>{`${ASSESSMENT_FIELD_LABEL.tissue} (chọn nhiều)`}</FieldTitle>
    <MultiChoice options={TISSUE_TYPES} value={value.tissue} exclusive={EXCLUSIVE.tissue} onChange={set('tissue')} testID="chon-mo-nen" />
    <FieldTitle error={errors?.exudate}>{ASSESSMENT_FIELD_LABEL.exudate}</FieldTitle>
    <SingleChoice options={EXUDATE_LEVELS} value={value.exudate} onChange={set('exudate')} />
    <FieldTitle error={errors?.infection}>{`${ASSESSMENT_FIELD_LABEL.infection} (chọn nhiều)`}</FieldTitle>
    <Muted>Chỉ ghi nhận dấu hiệu, ứng dụng không chẩn đoán nhiễm trùng.</Muted>
    <MultiChoice options={INFECTION_SIGNS} value={value.infection} exclusive={EXCLUSIVE.infection} onChange={set('infection')} testID="chon-nhiem-trung" />
    <FieldTitle error={errors?.periwound}>{`${ASSESSMENT_FIELD_LABEL.periwound} (chọn nhiều)`}</FieldTitle>
    <MultiChoice options={PERIWOUND_SIGNS} value={value.periwound} exclusive={EXCLUSIVE.periwound} onChange={set('periwound')} testID="chon-da-quanh" />
    <FieldTitle error={errors?.pain}>{`${ASSESSMENT_FIELD_LABEL.pain} (0 đến 10)`}</FieldTitle>
    <SingleChoice options={PAIN_OPTIONS} value={value.pain === undefined ? undefined : String(value.pain)} onChange={(v) => set('pain')(v === 'not_assessable' ? 'not_assessable' : Number(v))} />
    <FieldTitle error={errors?.progress}>{ASSESSMENT_FIELD_LABEL.progress}</FieldTitle>
    {!hasPrevious ? <Muted>Chưa có lần đánh giá trước để so sánh nên chỉ chọn được “Chưa đủ thông tin”.</Muted> : null}
    <SingleChoice options={progressOptions} value={value.progress} onChange={set('progress')} />
    <FieldTitle error={errors?.followUp}>{ASSESSMENT_FIELD_LABEL.followUp}</FieldTitle>
    <Muted>Bác sĩ quyết định. AI không đề xuất mục này.</Muted>
    <SingleChoice options={FOLLOW_UP_PLANS} value={value.followUp} onChange={set('followUp')} />
    <FieldTitle error={errors?.symptomSource}>{ASSESSMENT_FIELD_LABEL.symptomSource}</FieldTitle>
    <SingleChoice options={SYMPTOM_SOURCES} value={value.symptomSource} onChange={set('symptomSource')} />
    <FieldTitle error={errors?.reviewDate}>{ASSESSMENT_FIELD_LABEL.reviewDate}</FieldTitle>
    <SingleChoice options={reviewOptions} value={value.reviewDate && value.reviewDate !== 'undetermined' && value.reviewDate < today ? undefined : value.reviewDate} onChange={set('reviewDate')} />
    <FieldTitle error={errors?.visibleToPatient}>{ASSESSMENT_FIELD_LABEL.visibleToPatient}</FieldTitle>
    <SingleChoice options={[{ code: 'yes', label: 'Có' }, { code: 'no', label: 'Không' }]} value={value.visibleToPatient === undefined ? undefined : value.visibleToPatient ? 'yes' : 'no'} onChange={(v) => set('visibleToPatient')(v === 'yes')} />
  </View>;
}

/** Bảng nhãn đã lưu (chỉ xem). */
export function LabelTable({ labels }: { labels: AssessmentLabels }) {
  return <View testID="bang-nhan">{labelRows(labels, fmtDate).map((r) => <InfoRow key={r.label} label={r.label} value={r.value} />)}</View>;
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button, Card, InfoRow, Muted } from '@/components/ui';
import {
  ASSESSMENT_FIELD_LABEL, BODY_REGIONS, CAUSE_CONFIRMATIONS, CAUSE_GROUPS, EXCLUSIVE, EXUDATE_LEVELS, FOLLOW_UP_PLANS,
  INFECTION_SIGNS, labelOf, labelRows, labelsOf, painText, PAIN_NOT_ASSESSABLE_LABEL, PERIWOUND_SIGNS, PROGRESS_LEVELS, regionOf, SEVERITY_LEVELS, SIDES, SYMPTOM_SOURCES,
  TISSUE_TYPES, toggleMulti, type AssessmentDraft, type AssessmentField, type AssessmentLabels, type CauseConfirmationCode, type CauseGroupCode,
  type CauseSubtypeCode, type LocationCode, type Option, type RegionCode, type SideCode, type SiteCode,
} from '@/lib/clinicalCatalog';
import { SEVERITY } from '@/lib/access';
import { addDays } from '@/lib/course';
import { todayIso } from '@/lib/store';
import { fmtDate, TREND } from '@/lib/format';
import type { Evaluation } from '@/lib/types';
import { C, T } from '@/theme';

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

/** Nút lựa chọn của biểu mẫu đánh giá: một đáp án có vòng tròn, nhiều đáp án có ô vuông; chữ dài tự xuống dòng; vùng chạm tối thiểu 44. */
export function OptionChip({ kind, on, label, onPress, style }: { kind: 'radio' | 'checkbox'; on: boolean; label: string; onPress: () => void; style?: object }) {
  const icon = kind === 'radio' ? (on ? 'radio-button-on' : 'radio-button-off') : on ? 'checkbox' : 'square-outline';
  return <Pressable accessibilityRole={kind} accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={label} onPress={onPress}
    style={[{ minHeight: 44, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: kind === 'radio' ? 22 : 10, borderWidth: 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primary : C.card }, style]}>
    <Ionicons name={icon} size={18} color={on ? C.onPrimary : C.textSoft} />
    <Text style={{ flexShrink: 1, color: on ? C.onPrimary : C.textBody, fontWeight: on ? '600' : '500' }}>{label}</Text>
  </Pressable>;
}

function Radios<Cd extends string>({ options, value, onChange }: { options: readonly Option<Cd>[]; value: Cd | undefined; onChange: (v: Cd) => void }) {
  return <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
    {options.map((o) => <OptionChip key={o.code} kind="radio" on={o.code === value} label={o.label} onPress={() => onChange(o.code)} />)}
  </View>;
}
function Checks<Cd extends string>({ options, value, exclusive, onChange, testID }: { options: readonly Option<Cd>[]; value: Cd[] | undefined; exclusive: readonly Cd[]; onChange: (v: Cd[]) => void; testID?: string }) {
  const sel = value ?? [];
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} testID={testID}>
    {options.map((o) => <OptionChip key={o.code} kind="checkbox" on={sel.includes(o.code)} label={o.label} onPress={() => onChange(toggleMulti(sel, o.code, exclusive))} />)}
  </View>;
}

/** Thang đau 0 đến 10: lưới hai hàng (0..5, 6..10), thêm “Không đánh giá được”. Lưu đúng giá trị số hoặc not_assessable như trước. */
function PainGrid({ value, onChange }: { value: AssessmentDraft['pain']; onChange: (v: NonNullable<AssessmentDraft['pain']>) => void }) {
  const cell = (n: number) => <OptionChip key={n} kind="radio" on={value === n} label={String(n)} onPress={() => onChange(n)} style={{ flex: 1, minWidth: 0, justifyContent: 'center', paddingHorizontal: 4, gap: 0 }} />;
  return <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
    <Text style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }} testID="dau-dang-chon">{value === undefined ? 'Chưa chọn' : value === 'not_assessable' ? PAIN_NOT_ASSESSABLE_LABEL : `${value}/10`}</Text>
    <View style={{ flexDirection: 'row', gap: 6 }}>{[0, 1, 2, 3, 4, 5].map(cell)}</View>
    <View style={{ flexDirection: 'row', gap: 6 }}>{[6, 7, 8, 9, 10].map(cell)}<View style={{ flex: 1 }} /></View>
    <View style={{ flexDirection: 'row' }}><OptionChip kind="radio" on={value === 'not_assessable'} label={PAIN_NOT_ASSESSABLE_LABEL} onPress={() => onChange('not_assessable')} /></View>
  </View>;
}

export type AssessmentGroup = 'status' | 'symptoms' | 'plan';
export const ASSESSMENT_GROUPS: { key: AssessmentGroup; title: string; fields: AssessmentField[] }[] = [
  { key: 'status', title: 'Tình trạng vết thương', fields: ['severity', 'tissue', 'exudate', 'infection', 'periwound'] },
  { key: 'symptoms', title: 'Triệu chứng và diễn biến', fields: ['pain', 'progress', 'symptomSource'] },
  { key: 'plan', title: 'Kế hoạch theo dõi', fields: ['followUp', 'reviewDate', 'visibleToPatient'] },
];
export const groupOfField = (f: string): AssessmentGroup | undefined => ASSESSMENT_GROUPS.find((g) => (g.fields as string[]).includes(f))?.key;

const filled = (d: AssessmentDraft, f: AssessmentField) => { const v = d[f]; return Array.isArray(v) ? v.length > 0 : v !== undefined; };

/** Giá trị ngắn của một trường (tóm tắt nhóm, lần trước). undefined khi chưa chọn. */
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

function GroupCard({ title, summary, done, total, missing, open, onToggle, children, testID }: {
  title: string; summary: string; done: number; total: number; missing: number; open: boolean; onToggle: () => void; children: React.ReactNode; testID?: string;
}) {
  // 02/12/2026 (tối ưu 22 màn, màn 11, 12, 17): mỗi nhóm có ba trạng thái nhìn thấy bằng biểu tượng và chữ (không chỉ màu):
  // chưa hoàn thành (vòng rỗng, n/tổng), hoàn thành (dấu tích, "Đủ"), cần kiểm tra (dấu chấm than, "Thiếu n mục").
  // Nhóm đóng hiện dòng tóm tắt từ chính giá trị đã chọn; nhóm mở không lặp tóm tắt.
  const complete = !missing && done === total;
  const stateIcon = missing ? 'alert-circle' : complete ? 'checkmark-circle' : 'ellipse-outline';
  const stateColor = missing ? C.red : complete ? C.green : C.textSoft;
  return <Card testID={testID} style={[{ paddingVertical: 10, gap: 8 }, missing ? { borderColor: C.red } : open ? { borderColor: C.primary } : null]}>
    <Pressable onPress={onToggle} accessibilityRole="button" aria-expanded={open} accessibilityState={{ expanded: open }} accessibilityLabel={title}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Ionicons name={stateIcon} size={22} color={stateColor} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }} accessibilityRole="header">{title}</Text>
          {missing ? <Text style={{ color: C.red, fontWeight: '700', fontSize: T.small }}>{`Thiếu ${missing} mục`}</Text>
            : <Text style={{ color: complete ? C.green : C.textSoft, fontWeight: '600', fontSize: T.small }}>{complete ? 'Đủ' : `${done}/${total}`}</Text>}
        </View>
        {!open ? <Text style={{ color: done ? C.textBody : C.textSoft, fontSize: T.small }} numberOfLines={2}>{summary}</Text> : null}
      </View>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={22} color={C.textSoft} />
    </Pressable>
    {open ? <View style={{ gap: 12 }}>{children}</View> : null}
  </Card>;
}

/** Một trường: tiêu đề, giá trị lần trước (nếu có, màu xám, có biểu tượng lịch sử), lỗi, lựa chọn. */
function FieldBlock({ title, error, previous, note, help, multi, children }: { title: string; error?: string; previous?: string; note?: string; help?: string; multi?: boolean; children: React.ReactNode }) {
  // help: giải thích dài, mặc định ẩn sau nút "Giải thích" (mục 3.6); note: ràng buộc ngắn luôn hiện.
  const [helpOpen, setHelpOpen] = useState(false);
  return <View style={{ gap: 6 }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
      <View style={{ flexShrink: 1 }}><FieldTitle error={error}>{title}</FieldTitle></View>
      {multi ? <Text style={{ color: C.textSoft, fontSize: T.small, marginBottom: 1 }}>chọn nhiều</Text> : null}
      {help ? <Pressable onPress={() => setHelpOpen(!helpOpen)} accessibilityRole="button" accessibilityState={{ expanded: helpOpen }} accessibilityLabel={`Giải thích ${title}`} hitSlop={10}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 'auto', minHeight: 32 }}>
        <Ionicons name="help-circle-outline" size={18} color={C.primary} />
        <Text style={{ color: C.primary, fontSize: T.small, fontWeight: '600' }}>Giải thích</Text>
      </Pressable> : null}
    </View>
    {help && helpOpen ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{help}</Text> : null}
    {previous ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name="time-outline" size={14} color={C.textSoft} />
      <Text style={{ color: C.textSoft, fontSize: T.small, fontStyle: 'italic' }}>{`Lần trước: ${previous}`}</Text>
    </View> : null}
    {note ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{note}</Text> : null}
    {children}
  </View>;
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

/**
 * Biểu mẫu đánh giá theo danh mục cố định (mục 9), chia ba nhóm mở rộng. Không có ô chữ tự do, không có lựa chọn nào được chọn sẵn.
 * Các trường, kiểu chọn (một hay nhiều) và ràng buộc loại trừ giữ nguyên như danh mục; giá trị giữ nguyên khi đóng hay mở nhóm.
 * open/onOpenChange: nhóm đang mở do màn cha giữ, để khi thiếu trường thì màn cha mở đúng nhóm đó.
 */
export function AssessmentForm({ value, onChange, errors, hasPrevious, previous, open, onOpenChange }: {
  value: AssessmentDraft; onChange: (v: AssessmentDraft) => void; errors?: Partial<Record<AssessmentField, string>>;
  hasPrevious: boolean; previous?: PreviousAssessment; open: AssessmentGroup | null; onOpenChange: (g: AssessmentGroup | null) => void;
}) {
  const set = <K extends AssessmentField>(k: K) => (v: AssessmentDraft[K]) => onChange({ ...value, [k]: v });
  const today = todayIso();
  const reviewOptions: Option[] = [
    ...REVIEW_OFFSETS.map((d) => { const iso = addDays(today, d); return { code: iso, label: `Sau ${d} ngày (${fmtDate(iso)})` }; }),
    { code: 'undetermined', label: 'Chưa xác định' },
  ];
  const progressOptions = hasPrevious ? PROGRESS_LEVELS : PROGRESS_LEVELS.filter((p) => p.code === 'insufficient');
  const prevDraft = previous?.labels as AssessmentDraft | undefined;
  const prev = (f: AssessmentField) => (prevDraft ? fieldText(prevDraft, f, '0000-00-00') : undefined);
  const title = (f: AssessmentField) => ASSESSMENT_FIELD_LABEL[f];
  const err = (f: AssessmentField) => errors?.[f];

  const body: Record<AssessmentGroup, React.ReactNode> = {
    status: <>
      <FieldBlock title={title('severity')} error={err('severity')} previous={prev('severity')}>
        <Radios options={SEVERITY_LEVELS} value={value.severity} onChange={set('severity')} />
      </FieldBlock>
      <FieldBlock title={title('tissue')} multi error={err('tissue')} previous={prev('tissue')}>
        <Checks options={TISSUE_TYPES} value={value.tissue} exclusive={EXCLUSIVE.tissue} onChange={set('tissue')} testID="chon-mo-nen" />
      </FieldBlock>
      <FieldBlock title={title('exudate')} error={err('exudate')} previous={prev('exudate')}>
        <Radios options={EXUDATE_LEVELS} value={value.exudate} onChange={set('exudate')} />
      </FieldBlock>
      <FieldBlock title={title('infection')} multi error={err('infection')} previous={prev('infection')}
        help="Không ghi nhận: đã đánh giá, không thấy dấu hiệu nào. Chưa đánh giá: chưa khám hoặc chưa đủ thông tin.">
        <Checks options={INFECTION_SIGNS} value={value.infection} exclusive={EXCLUSIVE.infection} onChange={set('infection')} testID="chon-nhiem-trung" />
      </FieldBlock>
      <FieldBlock title={title('periwound')} multi error={err('periwound')} previous={prev('periwound')}>
        <Checks options={PERIWOUND_SIGNS} value={value.periwound} exclusive={EXCLUSIVE.periwound} onChange={set('periwound')} testID="chon-da-quanh" />
      </FieldBlock>
    </>,
    symptoms: <>
      <FieldBlock title="Mức độ đau (0 đến 10)" error={err('pain')} previous={prev('pain')}>
        <PainGrid value={value.pain} onChange={set('pain')} />
      </FieldBlock>
      <FieldBlock title={title('progress')} error={err('progress')} previous={prev('progress')}
        note={hasPrevious ? undefined : 'Chưa có lần đánh giá trước nên chỉ chọn được “Chưa đủ thông tin”.'}>
        <Radios options={progressOptions} value={value.progress} onChange={set('progress')} />
      </FieldBlock>
      <FieldBlock title={title('symptomSource')} error={err('symptomSource')} previous={prev('symptomSource')}>
        <Radios options={SYMPTOM_SOURCES} value={value.symptomSource} onChange={set('symptomSource')} />
      </FieldBlock>
    </>,
    plan: <>
      <FieldBlock title={title('followUp')} error={err('followUp')} previous={prev('followUp')}>
        <Radios options={FOLLOW_UP_PLANS} value={value.followUp} onChange={set('followUp')} />
      </FieldBlock>
      <FieldBlock title={title('reviewDate')} error={err('reviewDate')}>
        <Radios options={reviewOptions} value={value.reviewDate && value.reviewDate !== 'undetermined' && value.reviewDate < today ? undefined : value.reviewDate} onChange={set('reviewDate')} />
      </FieldBlock>
      <FieldBlock title={title('visibleToPatient')} error={err('visibleToPatient')}>
        <Radios options={[{ code: 'yes', label: 'Có' }, { code: 'no', label: 'Không' }]} value={value.visibleToPatient === undefined ? undefined : value.visibleToPatient ? 'yes' : 'no'} onChange={(v) => set('visibleToPatient')(v === 'yes')} />
      </FieldBlock>
    </>,
  };

  return <View style={{ gap: 10 }} testID="bieu-mau-danh-gia">
    {previous ? <PreviousCard previous={previous} /> : null}
    {ASSESSMENT_GROUPS.map((g, i) => {
      const done = g.fields.filter((f) => filled(value, f)).length;
      const missing = g.fields.filter((f) => !!errors?.[f]).length;
      const summary = g.fields.map((f) => fieldText(value, f, today)).filter(Boolean).join(' · ') || 'Chưa chọn';
      const nextGroup = ASSESSMENT_GROUPS[i + 1];
      return <GroupCard key={g.key} testID={`nhom-${g.key}`} title={g.title} summary={summary} done={done} total={g.fields.length} missing={missing}
        open={open === g.key} onToggle={() => onOpenChange(open === g.key ? null : g.key)}>
        {body[g.key]}
        {nextGroup ? <Button label={`Tiếp: ${nextGroup.title}`} variant="ghost" icon="chevron-down" onPress={() => onOpenChange(nextGroup.key)} /> : null}
      </GroupCard>;
    })}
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

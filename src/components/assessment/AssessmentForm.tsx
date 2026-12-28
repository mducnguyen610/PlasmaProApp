import { Sheet } from '@/components/base/Sheet';
import Ionicons from '@expo/vector-icons/Ionicons';
import { frequentCauses, managedWounds, searchCauses, type CauseOption } from '@/lib/wound/woundSuggestions';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/base/Text';
import { Card, Field, InfoRow, Muted, SectionHeader } from '@/components/base/ui';
import {
  ASSESSMENT_FIELD_LABEL,
  CAUSE_GROUPS,
  draftFromLabels,
  EXUDATE_LEVELS,
  FOLLOW_UP_PLANS,
  INFECTION_SIGNS,
  isPwatLabels,
  labelOf,
  labelRows,
  labelsOf,
  painText,
  PROGRESS_LEVELS,
  SYMPTOM_SOURCES,
  type AssessmentDraft,
  type AssessmentField,
  type AssessmentLabels,
  type CauseGroupCode,
  type CauseSubtypeCode,
} from '@/lib/assessment/clinicalCatalog';
import {
  PWAT_FIELDS,
  PWAT_MAX,
  PWAT_NA_LABEL,
  pwatItem,
  pwatLevel,
  pwatScoredCount,
  pwatTotal,
  SKIN_NONE,
  SKIN_NOT_ASSESSED,
  skinFactorsText,
  skinScore,
  type PwatField,
  type PwatScore,
  type SkinChoice,
} from '@/lib/assessment/pwat';
import { SEVERITY } from '@/lib/access';
import { todayIso, useStore } from '@/lib/store';
import { fmtDate, TREND } from '@/lib/format';
import type { Evaluation } from '@/lib/types';
import { C, numeric, T, radius, space } from '@/theme';

export function FieldTitle({ children, error, testID }: { children: string; error?: string; testID?: string }) {
  return (
    <View style={{ gap: space.xxs, marginTop: space.s }} testID={testID}>
      <Text style={{ color: C.text, fontWeight: '700' }}>{children}</Text>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.red, fontSize: T.small, fontWeight: '600' }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const groups = [...CAUSE_GROUPS].sort(
  (a, b) => Number(a.code !== 'unknown_cause') - Number(b.code !== 'unknown_cause'),
);
export type CauseDraft = { group?: CauseGroupCode; subtype?: CauseSubtypeCode | null };

export function CausePicker({
  value,
  onChange,
  error,
}: {
  value: CauseDraft;
  onChange: (v: CauseDraft) => void;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { data, me } = useStore();
  const frequent = useMemo(
    () =>
      me?.role === 'doctor'
        ? frequentCauses(
            managedWounds(data, me.id).map((w) => w.cause),
            me.id,
          )
        : [],
    [data, me],
  );
  const matches = searchCauses(query);
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const group = CAUSE_GROUPS.find((g) => g.code === value.group);
  const detail = group?.subtypes.find((s) => s.code === value.subtype);
  const choice = (o: CauseOption, quick = false) => (
    <OptionChip
      key={o.subtype ?? o.group}
      kind="radio"
      label={
        quick && ['diabetic_unspecified', 'pressure_mechanism_unknown'].includes(o.subtype ?? '')
          ? o.groupLabel + ' · ' + o.label
          : o.label
      }
      on={value.group === o.group && value.subtype === o.subtype}
      onPress={() => {
        onChange({ group: o.group, subtype: o.subtype });
        close();
      }}
    />
  );
  return (
    <View style={{ gap: space.s }} testID="chon-nguyen-nhan">
      <FieldTitle error={error}>Nguyên nhân</FieldTitle>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Chọn nguyên nhân"
        onPress={() => setOpen(true)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 50,
          padding: space.m,
          borderWidth: 1,
          borderColor: C.border,
          borderRadius: radius.m,
        }}
      >
        <Text style={{ flex: 1, color: group ? C.text : C.textSoft }}>
          {group
            ? detail && detail.label !== group.label
              ? group.label + ' · ' + detail.label
              : group.label
            : 'Chọn nguyên nhân'}
        </Text>
        <Ionicons name="chevron-down" size={20} color={C.textSoft} />
      </Pressable>
      {!group && !!frequent.length && (
        <View testID="nguyen-nhan-thuong-dung" style={{ gap: space.s }}>
          <Muted>Nguyên nhân thường dùng</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {frequent.map((o) => choice(o, true))}
          </View>
        </View>
      )}
      <Sheet visible={open} title="Chọn nguyên nhân" onClose={close}>
        <Field
          label="Tìm nguyên nhân"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          placeholder="Ví dụ tì đè, ĐTĐ, bỏng"
          testID="tim-nguyen-nhan"
        />
        {!matches.length && <Muted>Không tìm thấy nguyên nhân. Thử từ khác hoặc xóa từ khóa.</Muted>}
        {groups.map((g) => {
          const items = matches.filter((o) => o.group === g.code);
          return items.length ? (
            <View key={g.code} style={{ gap: space.s, paddingVertical: space.s }}>
              {!!g.subtypes.length && <Text style={{ fontWeight: '700', color: C.text }}>{g.label}</Text>}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                {items.map((o) => choice(o))}
              </View>
            </View>
          ) : null;
        })}
      </Sheet>
    </View>
  );
}

/** Nút lựa chọn dạng viên (dùng cho vị trí, nguyên nhân và nơi khác ngoài biểu mẫu đánh giá): một đáp án có vòng tròn, nhiều đáp án có ô vuông; vùng chạm tối thiểu 44. */
export function OptionChip({
  kind,
  on,
  label,
  onPress,
  style,
  hideIcon,
}: {
  kind: 'radio' | 'checkbox';
  on: boolean;
  label: string;
  onPress: () => void;
  style?: object;
  hideIcon?: boolean;
}) {
  const icon = kind === 'radio' ? (on ? 'radio-button-on' : 'radio-button-off') : on ? 'checkbox' : 'square-outline';
  return (
    <Pressable
      accessibilityRole={kind}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        {
          minHeight: 44,
          maxWidth: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s,
          paddingHorizontal: space.m,
          paddingVertical: space.s,
          borderRadius: kind === 'radio' ? 22 : 10,
          borderWidth: 1,
          borderColor: on ? C.primary : C.border,
          backgroundColor: on ? C.primary : C.card,
        },
        style,
      ]}
    >
      {hideIcon ? null : <Ionicons name={icon} size={18} color={on ? C.onPrimary : C.textSoft} />}
      <Text style={{ flexShrink: 1, color: on ? C.onPrimary : C.textBody, fontWeight: on ? '700' : '500' }}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Đánh giá từng bước: một lựa chọn của biểu mẫu đánh giá là một hàng rộng hết khổ, cao tối thiểu 56, chữ cỡ thân.
 * Một đáp án: vòng tròn (radio); nhiều đáp án: ô vuông (checkbox). Không dùng viên nhỏ.
 */

export type AssessmentGroup = 'pwat' | 'clinical' | 'plan';
/**
 * revPWAT: ba nhóm. Nhóm 1 là 8 tiêu chí revPWAT 2013 (thay nhóm Tình trạng vết thương cũ);
 * nhóm 2 là đánh giá lâm sàng bổ sung (không cộng vào tổng PWAT); nhóm 3 là kế hoạch theo dõi (giữ nguyên).
 */
export const ASSESSMENT_GROUPS: {
  key: AssessmentGroup;
  title: string;
  short: string;
  reviewTitle: string;
  unit: string;
  fields: AssessmentField[];
}[] = [
  {
    key: 'pwat',
    title: 'Tình trạng vết thương (PWAT)',
    short: 'PWAT',
    reviewTitle: 'Chi tiết 8 tiêu chí PWAT',
    unit: 'Tiêu chí',
    fields: [...PWAT_FIELDS],
  },
  {
    key: 'clinical',
    title: 'Đánh giá lâm sàng bổ sung',
    short: 'Lâm sàng bổ sung',
    reviewTitle: 'Đánh giá lâm sàng bổ sung',
    unit: 'Mục',
    fields: ['exudate', 'infection', 'pain', 'progress', 'symptomSource'],
  },
  {
    key: 'plan',
    title: 'Kế hoạch theo dõi',
    short: 'Kế hoạch theo dõi',
    reviewTitle: 'Kế hoạch theo dõi',
    unit: 'Mục',
    fields: ['followUp', 'reviewDate', 'visibleToPatient'],
  },
];

const filled = (d: AssessmentDraft, f: AssessmentField) => {
  const v = d[f];
  return Array.isArray(v) ? v.length > 0 : v !== undefined;
};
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
  const scores = Object.fromEntries(PWAT_FIELDS.map((f) => [f, draftPwatScore(d, f)])) as Record<
    PwatField,
    PwatScore | null | undefined
  >;
  return { total: pwatTotal(scores), scored: pwatScoredCount(scores) };
}

function skinChoiceText(choices: readonly SkinChoice[]): string {
  if (choices.includes(SKIN_NOT_ASSESSED)) return PWAT_NA_LABEL;
  const factors = choices.filter((c) => c !== SKIN_NONE && c !== SKIN_NOT_ASSESSED);
  return factors.length ? skinFactorsText(factors) : 'Không có bất thường';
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
    case 'exudate':
      return labelOf(EXUDATE_LEVELS, d.exudate);
    case 'infection':
      return labelsOf(INFECTION_SIGNS, d.infection);
    case 'pain':
      return painText(d.pain);
    case 'progress':
      return labelOf(PROGRESS_LEVELS, d.progress);
    case 'symptomSource':
      return labelOf(SYMPTOM_SOURCES, d.symptomSource);
    case 'followUp':
      return labelOf(FOLLOW_UP_PLANS, d.followUp);
    // Bản nháp: ngày đã qua coi như chưa chọn (assessmentProblems chặn). Đánh giá đã lưu: hiện đúng ngày đã ghi.
    case 'reviewDate':
      return d.reviewDate === 'undetermined'
        ? 'Chưa xác định'
        : !saved && d.reviewDate! < today
          ? undefined
          : fmtDate(d.reviewDate!);
    case 'visibleToPatient':
      return d.visibleToPatient ? 'Có' : 'Không';
  }
}

export type PreviousAssessment = {
  labels?: AssessmentLabels;
  date: string;
  legacyRows?: { label: string; value: string }[];
};

/** Ô số điểm 0..4 cạnh mỗi lựa chọn PWAT. */
function ScoreBadge({ score, on }: { score: number; on?: boolean }) {
  return (
    <View
      style={{
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? C.primary : C.sectionHeaderBg,
        borderWidth: 1,
        borderColor: on ? C.primary : C.sectionBorder,
      }}
    >
      <Text style={[{ color: on ? C.onPrimary : C.navy, fontWeight: '700' }, numeric]}>{score}</Text>
    </View>
  );
}

/** Thẻ tổng điểm PWAT: "n/32" khi đủ 8 tiêu chí; còn thiếu thì "Chưa đủ dữ liệu" và số tiêu chí đã chấm. Không kết luận lâm sàng. */
export function PwatTotalCard({ value, testID = 'ket-qua-pwat' }: { value: AssessmentDraft; testID?: string }) {
  const { total, scored } = draftPwatTotal(value);
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`Kết quả PWAT: ${total !== null ? `${total} trên ${PWAT_MAX}` : `chưa đủ dữ liệu, ${scored} trên 8 tiêu chí đã chấm`}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        padding: space.l,
        borderRadius: radius.card,
        backgroundColor: C.navy,
      }}
    >
      <View style={{ flex: 1, gap: space.xxs }}>
        <Text style={{ color: C.onDarkSoft, fontSize: T.small, fontWeight: '700', letterSpacing: 0.6 }}>
          KẾT QUẢ PWAT
        </Text>
        <Text style={{ color: C.onDarkSoft, fontSize: T.caption }}>
          {total !== null ? 'Đủ 8/8 tiêu chí · revPWAT 2013' : `${scored}/8 tiêu chí đã chấm · không tính tổng`}
        </Text>
      </View>
      <Text
        testID="tong-pwat"
        style={[{ color: C.onPrimary, fontSize: total !== null ? T.clinical : T.titleM, fontWeight: '700' }, numeric]}
      >
        {total !== null ? `${total}/${PWAT_MAX}` : 'Chưa đủ dữ liệu'}
      </Text>
    </View>
  );
}

/**
 * revPWAT: trình bày kết quả đánh giá. Dùng chung cho màn Xem lại trước khi lưu (có onEdit: "Sửa >" ở mỗi nhóm
 * và chạm từng dòng để sửa), Chi tiết ảnh và Chi tiết đánh giá (không có onEdit: chỉ xem). Thứ tự: KẾT QUẢ PWAT,
 * Chi tiết 8 tiêu chí, Đánh giá lâm sàng bổ sung, Kế hoạch theo dõi. Tiêu đề nhóm nền #EAF3FB, chữ #17324D, thân trắng.
 * Không gộp điểm PWAT với nhãn ảnh hay kết quả AI.
 */
export function AssessmentReview({
  value,
  onEdit,
  testID = 'xem-lai-danh-gia',
}: {
  value: AssessmentDraft;
  onEdit?: (f: AssessmentField) => void;
  testID?: string;
}) {
  const today = todayIso();
  const saved = !onEdit;
  return (
    <View style={{ gap: space.s }} testID={testID}>
      <PwatTotalCard value={value} />
      {ASSESSMENT_GROUPS.map((g) => (
        <Card flat key={g.key} testID={`${testID}-nhom-${g.key}`}>
          <SectionHeader
            action={onEdit ? 'Sửa' : undefined}
            actionLabel={`Sửa ${g.reviewTitle.toLowerCase()}`}
            onAction={onEdit ? () => onEdit(g.fields[0]) : undefined}
          >
            {g.reviewTitle}
          </SectionHeader>
          <View>
            {g.fields.map((f, i) => {
              const v = reviewText(value, f, today, saved);
              const score = isPwatField(f) ? draftPwatScore(value, f) : undefined;
              const missing = saved ? 'Không có' : 'Chưa chọn';
              const label = isPwatField(f) ? pwatItem(f).vi : ASSESSMENT_FIELD_LABEL[f];
              const rowStyle = {
                flexDirection: 'row' as const,
                alignItems: 'center' as const,
                gap: space.s,
                minHeight: 44,
                paddingVertical: space.s,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: C.border,
              };
              const inner = (
                <>
                  <Text style={{ width: '38%', color: C.textSoft, fontSize: T.small }}>{label}</Text>
                  <View
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: space.s,
                    }}
                  >
                    <Text
                      style={{
                        flexShrink: 1,
                        color: v ? C.text : saved ? C.textSoft : C.red,
                        fontWeight: v ? '600' : '700',
                        textAlign: 'right',
                      }}
                    >
                      {v ?? missing}
                    </Text>
                    {typeof score === 'number' ? <ScoreBadge score={score} /> : null}
                  </View>
                </>
              );
              const a11y = `${label}: ${typeof score === 'number' ? `${score} điểm, ` : ''}${v ?? missing}`;
              return onEdit ? (
                <Pressable
                  key={f}
                  testID={`dong-${f}`}
                  onPress={() => onEdit(f)}
                  accessibilityRole="button"
                  accessibilityLabel={`${a11y}. Sửa`}
                  style={({ pressed }) => ({ ...rowStyle, opacity: pressed ? 0.7 : 1 })}
                >
                  {inner}
                </Pressable>
              ) : (
                <View key={f} testID={`dong-${f}`} accessible accessibilityLabel={a11y} style={rowStyle}>
                  {inner}
                </View>
              );
            })}
          </View>
        </Card>
      ))}
    </View>
  );
}

/** Kết quả đã lưu: bản ghi revPWAT hiện bằng đúng thành phần của màn Xem lại (chỉ xem); bản ghi danh mục cũ hiện bảng nhãn cũ, ghi rõ là danh mục cũ. */
export function SavedAssessment({
  labels,
  testID = 'ket-qua-danh-gia',
}: {
  labels: AssessmentLabels;
  testID?: string;
}) {
  if (isPwatLabels(labels)) return <AssessmentReview value={draftFromLabels(labels)} testID={testID} />;
  return (
    <View testID={testID} style={{ gap: space.s }}>
      <View
        testID="danh-gia-thang-cu"
        style={{
          flexDirection: 'row',
          gap: space.s,
          alignItems: 'center',
          padding: space.s,
          borderRadius: radius.m,
          backgroundColor: C.surfaceMuted,
          borderWidth: 1,
          borderColor: C.border,
        }}
      >
        <Ionicons name="archive-outline" size={18} color={C.textSoft} />
        <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>
          Đánh giá theo danh mục cũ (trước revPWAT). Không có điểm PWAT. Dữ liệu được giữ nguyên.
        </Text>
      </View>
      <LabelTable labels={labels} />
    </View>
  );
}

/** Bảng nhãn đã lưu (chỉ xem). */
export function LabelTable({ labels }: { labels: AssessmentLabels }) {
  return (
    <View testID="bang-nhan">
      {labelRows(labels, fmtDate).map((r) => (
        <InfoRow key={r.label} label={r.label} value={r.value} />
      ))}
    </View>
  );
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

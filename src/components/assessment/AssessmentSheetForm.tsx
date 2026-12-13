/**
 * 08/12/2026 (chỉnh UI ba nhóm, "Điền phiếu"): các tiêu chí revPWAT, lâm sàng bổ sung, kế hoạch theo dõi gom theo nhóm trên một màn.
 * Mỗi dòng ghi tên tiêu chí và giá trị đã chọn ("Chọn mức" khi chưa chọn); chạm dòng mở bảng chọn với đủ mô tả, "Lần trước",
 * hướng dẫn chấm (AssessmentFieldBody, cùng thân tiêu chí với wizard trước đây). Lựa chọn một đáp án thì đóng bảng ngay.
 * Dùng cho màn Điền phiếu và bước Đánh giá của luồng chụp B. Không chọn sẵn giá trị nào; cách tính tổng giữ nguyên.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ASSESSMENT_GROUPS, AssessmentFieldBody, draftPwatTotal, fieldTitle, fieldValueText, isSingleChoice, type PreviousAssessment, type PwatMeasurement } from '@/components/assessment/AssessmentForm';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Card } from '@/components/ui';
import { assessmentProblems, type AssessmentDraft, type AssessmentField } from '@/lib/clinicalCatalog';
import { PWAT_MAX } from '@/lib/pwat';
import { todayIso } from '@/lib/store';
import { C, numeric, radius, T } from '@/theme';

export function AssessmentSheetForm({ value, onChange, hasPrevious, previous, measurement, prefillNote, showProblems }: {
  value: AssessmentDraft; onChange: (v: AssessmentDraft) => void; hasPrevious: boolean; previous?: PreviousAssessment;
  measurement?: PwatMeasurement; prefillNote?: (f: AssessmentField) => string | undefined; showProblems: boolean;
}) {
  const [open, setOpen] = useState<AssessmentField | null>(null);
  const problems = assessmentProblems(value, todayIso(), { hasPrevious });
  const problemOf = (f: AssessmentField) => (showProblems ? problems.find((x) => x.field === f)?.message : undefined);
  const { total, scored } = draftPwatTotal(value);
  return (
    <View testID="phieu-danh-gia" style={{ gap: 12 }}>
      {ASSESSMENT_GROUPS.map((g) => (
        <Card key={g.key} testID={`nhom-phieu-${g.key}`} style={{ gap: 0, paddingVertical: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingBottom: 4 }}>
            <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.titleM }}>{g.title}</Text>
            {g.key === 'pwat' ? <Text testID="tong-tam-tinh" style={[{ color: C.navy, fontWeight: '700' }, numeric]}>{total !== null ? `${total}/${PWAT_MAX}` : `${scored}/8 tiêu chí`}</Text> : null}
          </View>
          {g.fields.map((f, i) => {
            const v = fieldValueText(value, f);
            const err = problemOf(f);
            const note = prefillNote?.(f);
            return (
              <Pressable key={f} testID={`dong-tieu-chi-${f}`} accessibilityRole="button" onPress={() => setOpen(f)}
                accessibilityLabel={`${fieldTitle(f)}: ${v ?? 'chưa chọn'}${err ? `. ${err}` : ''}. Chạm để chọn`}
                style={({ pressed }) => ({ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1, gap: 4 })}>
                <Text style={{ color: err ? C.red : C.text, fontWeight: '700' }}>{fieldTitle(f)}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: radius.s, borderWidth: 1, borderColor: err ? C.red : C.border, backgroundColor: C.card }}>
                  <Text style={{ flex: 1, color: v ? C.text : C.textSoft }} numberOfLines={2}>{v ?? 'Chọn mức'}</Text>
                  <Ionicons name="chevron-down" size={18} color={C.textSoft} />
                </View>
                {note ? <Text style={{ color: C.primary, fontSize: T.caption }}>{note}</Text> : null}
              </Pressable>
            );
          })}
        </Card>
      ))}
      <Sheet visible={!!open} title={open ? fieldTitle(open) : ''} testID="bang-chon-tieu-chi" onClose={() => setOpen(null)}
        footer={<Button label="Xong" icon="checkmark" onPress={() => setOpen(null)} />}>
        {open ? <AssessmentFieldBody field={open} value={value} hasPrevious={hasPrevious} previous={previous} measurement={measurement} prefillNote={prefillNote} error={problemOf(open)} titleShown
          onChange={(v) => { onChange(v); if (isSingleChoice(open)) setOpen(null); }} /> : null}
      </Sheet>
    </View>
  );
}

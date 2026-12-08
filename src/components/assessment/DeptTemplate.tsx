import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, Chip, Choices, Muted } from '@/components/ui';
import {
  criterionValues, ITEM_STATE_LABEL, itemState, resultText, type CustomAssessment, type DeptCriterion, type ItemResult,
} from '@/lib/deptTemplate';
import { PWAT_MAX } from '@/lib/pwat';
import { C, T } from '@/theme';

/**
 * 08/12/2026 (mẫu đánh giá theo khoa): thành phần dùng chung của Đánh giá, Mẫu của khoa, tạo/chỉnh mẫu và phiếu theo mẫu.
 * Theo ảnh tham chiếu "Plasma Pro three-screen assessment flow": thẻ chọn thang, danh sách tích chọn, dòng tiêu chí có ô giá trị bên phải,
 * nhóm "Tiêu chí chưa sử dụng (n)" thu gọn, chỉ có tên chữ xám.
 */

export type Scale = 'push' | 'pwat' | 'dept';
/**
 * PUSH 3.0: dự án chưa có căn cứ về quyền tích hợp biểu mẫu chính thức và bản tiếng Việt đã kiểm định, nên lựa chọn chỉ hiện
 * với trạng thái "Chưa khả dụng", không có phiếu chấm.
 */
export const PUSH_UNAVAILABLE = 'Chưa khả dụng: chưa có xác nhận quyền tích hợp biểu mẫu PUSH 3.0 và bản tiếng Việt.';

function ScaleCard({ title, sub, onPress, disabled, chip, testID }: { title: string; sub: string; onPress?: () => void; disabled?: boolean; chip?: string; testID: string }) {
  return (
    <Pressable testID={testID} onPress={disabled ? undefined : onPress} disabled={disabled} accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }} accessibilityLabel={`${title}, ${sub}${chip ? `, ${chip}` : ''}`}
      style={({ pressed }) => ({ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: disabled ? C.surfaceMuted : C.card, opacity: pressed && !disabled ? 0.7 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ color: disabled ? C.textSoft : C.text, fontWeight: '700', fontSize: T.titleM }}>{title}</Text>
          {chip ? <Chip label={chip} tone="gray" /> : null}
        </View>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{sub}</Text>
      </View>
      {disabled ? null : <Ionicons name="chevron-forward" size={20} color={C.textSoft} />}
    </Pressable>
  );
}

/** Ba lựa chọn thang khi bấm "Thêm đánh giá mới". */
export function ScalePicker({ onPick, deptSub }: { onPick: (s: Scale) => void; deptSub: string }) {
  return (
    <View style={{ gap: 10 }} testID="chon-thang">
      <ScaleCard testID="thang-push" title="PUSH 3.0" sub="Theo dõi loét do tì đè" chip="Chưa khả dụng" disabled />
      <ScaleCard testID="thang-pwat" title="revPWAT" sub={`8 tiêu chí · tổng ${PWAT_MAX} khi đủ 8 tiêu chí`} onPress={() => onPick('pwat')} />
      <ScaleCard testID="thang-mau-khoa" title="Mẫu của khoa" sub={deptSub} onPress={() => onPick('dept')} />
      <Muted>{PUSH_UNAVAILABLE}</Muted>
    </View>
  );
}

/** Dòng tích chọn tiêu chí ở màn tạo/chỉnh mẫu. */
export function CheckRow({ label, checked, onToggle, first }: { label: string; checked: boolean; onToggle: () => void; first?: boolean }) {
  return (
    <Pressable onPress={onToggle} accessibilityRole="checkbox" accessibilityState={{ checked }} aria-checked={checked} accessibilityLabel={label}
      style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: first ? 0 : 1, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{label}</Text>
      <View style={{ width: 28, height: 28, borderRadius: 7, borderWidth: 2, borderColor: checked ? C.primary : C.border, backgroundColor: checked ? C.primary : C.card, alignItems: 'center', justifyContent: 'center' }}>
        {checked ? <Ionicons name="checkmark" size={20} color={C.onPrimary} /> : null}
      </View>
    </Pressable>
  );
}

const NOT_ASSESSED = '__not_assessed';
const NO_SIGN = '__no_sign';
const encode = (r: ItemResult) => (r.state === 'value' ? String(r.value) : r.state === 'no_sign' ? NO_SIGN : NOT_ASSESSED);

/** Một tiêu chí của phiếu: tên bên trái, ô giá trị bên phải; chạm ô để mở các lựa chọn ngay dưới dòng. */
export function ResultRow({ criterion, value, onChange, first }: { criterion: DeptCriterion; value: ItemResult; onChange: (r: ItemResult) => void; first?: boolean }) {
  const [open, setOpen] = useState(false);
  const values = criterionValues(criterion);
  const assessed = value.state !== 'not_assessed';
  const options = [
    ...values.map((v) => ({ value: String(v), label: criterion.kind === 'nrs' ? String(v) : String(v) })),
    ...(criterion.allowNoSign ? [{ value: NO_SIGN, label: ITEM_STATE_LABEL.no_sign }] : []),
    { value: NOT_ASSESSED, label: ITEM_STATE_LABEL.not_assessed },
  ];
  const pick = (v: string) => {
    if (v === NOT_ASSESSED) onChange({ state: 'not_assessed' });
    else if (v === NO_SIGN) onChange({ state: 'no_sign' });
    else onChange({ state: 'value', value: criterion.kind === 'nrs' ? Number(v) : v });
    setOpen(false);
  };
  return (
    <View testID={`mk-tieu-chi-${criterion.id}`} style={{ borderTopWidth: first ? 0 : 1, borderTopColor: C.divider, paddingVertical: 8, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{criterion.label}</Text>
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open}
          accessibilityLabel={`${criterion.label}: ${resultText(criterion, value)}. Chạm để chọn`}
          style={({ pressed }) => ({ minHeight: 44, minWidth: 128, maxWidth: 190, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: assessed ? C.primary : C.border, backgroundColor: assessed ? C.primarySoft : C.surfaceMuted, opacity: pressed ? 0.7 : 1 })}>
          <Text style={{ flex: 1, color: assessed ? C.text : C.textSoft, fontWeight: assessed ? '700' : '500' }} numberOfLines={2}>{resultText(criterion, value)}</Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.textSoft} />
        </Pressable>
      </View>
      {open ? <Choices value={encode(value)} options={options} onChange={pick} /> : null}
      {criterion.kind === 'nrs' ? <Muted>{'Thang số 0 đến 10; 0 là không đau, khác với "Chưa đánh giá".'}</Muted> : null}
    </View>
  );
}

/** Nhóm thu gọn: chỉ tên tiêu chí bằng chữ xám, không có ô nhập, công tắc hay biểu tượng khóa. */
export function UnusedGroup({ names, title = 'Tiêu chí chưa sử dụng', testID = 'mk-chua-dung' }: { names: string[]; title?: string; testID?: string }) {
  const [open, setOpen] = useState(false);
  if (!names.length) return null;
  return (
    <Card testID={testID} style={{ paddingVertical: 4 }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open}
        accessibilityLabel={`${title} (${names.length})`} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{`${title} (${names.length})`}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={C.textSoft} />
      </Pressable>
      {open ? <View style={{ paddingBottom: 6 }}>
        {names.map((n) => (
          <Text key={n} style={{ color: C.textSoft, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.divider }}>{n}</Text>
        ))}
      </View> : null}
    </Card>
  );
}

/** Kết quả đã lưu của một lần đánh giá theo mẫu (chỉ xem). Không có tổng điểm. */
export function CustomResultView({ custom, recorder }: { custom: CustomAssessment; recorder: string }) {
  return (
    <View style={{ gap: 12 }} testID="ket-qua-mau-khoa">
      <Card style={{ gap: 4 }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{custom.templateName}</Text>
        <Muted>{`Mẫu của khoa · phiên bản ${custom.templateVersion} · ${custom.applied.length} tiêu chí áp dụng`}</Muted>
        <Muted>{`Người ghi: ${recorder}`}</Muted>
        {custom.applied.map((a, i) => (
          <View key={a.id} style={{ flexDirection: 'row', gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 1, borderTopColor: C.divider }}>
            <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{a.label}</Text>
            <Text style={{ color: itemState(custom, a.id) === 'not_assessed' ? C.textSoft : C.text, fontWeight: '700', textAlign: 'right', maxWidth: '55%' }}>{resultText(a, custom.results[a.id])}</Text>
          </View>
        ))}
        <Muted>Kết quả hiển thị theo từng mục; mẫu tự chọn không cộng thành tổng điểm và không quy đổi mức độ.</Muted>
      </Card>
      <UnusedGroup names={custom.notInTemplate.map((n) => n.label)} title="Không thuộc mẫu" testID="khong-thuoc-mau" />
    </View>
  );
}

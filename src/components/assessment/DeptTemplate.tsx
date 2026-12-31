import { AppIcon } from '@/components/base/AppIcon';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/base/Text';
import { Card, Chip, Muted } from '@/components/base/ui';
import { itemState, resultText, type CustomAssessment } from '@/lib/assessment/deptTemplate';
import { PWAT_MAX } from '@/lib/assessment/pwat';
import { doctorOption, C, T, radius, space } from '@/theme';

/**
 * Thành phần dùng chung của Đánh giá, Mẫu của khoa, tạo/chỉnh mẫu và phiếu theo mẫu.
 * Theo ảnh tham chiếu "Plasma Pro three-screen assessment flow": thẻ chọn thang, danh sách tích chọn, dòng tiêu chí có ô giá trị bên phải,
 * nhóm "Tiêu chí chưa sử dụng (n)" thu gọn, chỉ có tên chữ xám.
 */

export type Scale = 'push' | 'pwat' | 'dept';
/**
 * PUSH 3.0: dự án chưa có căn cứ về quyền tích hợp biểu mẫu chính thức và bản tiếng Việt đã kiểm định, nên lựa chọn chỉ hiện
 * với trạng thái "Chưa dùng được", không có phiếu chấm.
 */
export const PUSH_UNAVAILABLE = 'Chưa có xác nhận quyền tích hợp biểu mẫu PUSH 3.0 và bản tiếng Việt.';

const cardStyle = {
  minHeight: 64,
  flexDirection: 'row',
  alignItems: 'center',
  gap: space.s,
  padding: space.m,
  ...doctorOption,
} as const;

function ScaleCard({
  title,
  sub,
  onPress,
  testID,
}: {
  title: string;
  sub: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sub}`}
      style={({ pressed }) => ({ ...cardStyle, backgroundColor: C.card, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ flex: 1, gap: space.xxs }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{title}</Text>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{sub}</Text>
      </View>
      <AppIcon name="chevron-forward" size={20} color={C.textSoft} />
    </Pressable>
  );
}

/**
 * Thẻ thang chưa dùng được. Thẻ không bấm được (aria-disabled), nhưng nút (i) cạnh nhãn "Chưa dùng được" vẫn bấm được
 * để mở lý do ngay trong thẻ; thay cho dòng giải thích lặp ở cuối màn.
 */
function UnavailableScaleCard({
  title,
  sub,
  reason,
  testID,
}: {
  title: string;
  sub: string;
  reason: string;
  testID: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View
      testID={`${testID}-the`}
      style={{
        ...cardStyle,
        alignItems: 'stretch',
        flexDirection: 'column',
        gap: space.xs,
        backgroundColor: C.surfaceMuted,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
        {/* Nhóm tên + nhãn mang trạng thái vô hiệu; nút (i) đứng ngoài nhóm để vẫn bấm được (aria-disabled lan xuống phần tử con). */}
        <View
          testID={testID}
          accessible
          accessibilityRole="button"
          accessibilityState={{ disabled: true }}
          aria-disabled
          accessibilityLabel={`${title}, ${sub}, Chưa dùng được`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}
        >
          <Text style={{ color: C.textSoft, fontWeight: '700', fontSize: T.titleM }}>{title}</Text>
          <Chip label="Chưa dùng được" tone="gray" />
        </View>
        <Pressable
          testID={`${testID}-ly-do`}
          onPress={() => setOpen((v) => !v)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Lý do ${title} chưa dùng được`}
          accessibilityState={{ expanded: open }}
          aria-expanded={open}
          style={({ pressed }) => ({
            width: 32,
            height: 32,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 16,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <AppIcon name={open ? 'information-circle' : 'information-circle-outline'} size={24} color={C.primary} />
        </Pressable>
      </View>
      <Text aria-hidden importantForAccessibility="no" style={{ color: C.textSoft, fontSize: T.small }}>
        {sub}
      </Text>
      {open ? (
        <Text testID={`${testID}-ly-do-chu`} style={{ color: C.text, fontSize: T.small, marginTop: space.xs }}>
          {reason}
        </Text>
      ) : null}
    </View>
  );
}

/** Ba lựa chọn thang khi bấm "Thêm đánh giá mới". */
export function ScalePicker({ onPick, deptSub }: { onPick: (s: Scale) => void; deptSub: string }) {
  return (
    <View style={{ gap: space.s }} testID="chon-thang">
      <UnavailableScaleCard
        testID="thang-push"
        title="PUSH 3.0"
        sub="Theo dõi loét do tì đè"
        reason={PUSH_UNAVAILABLE}
      />
      <ScaleCard
        testID="thang-pwat"
        title="revPWAT"
        sub={`8 tiêu chí · tối đa ${PWAT_MAX} điểm`}
        onPress={() => onPick('pwat')}
      />
      <ScaleCard testID="thang-mau-khoa" title="Mẫu của khoa" sub={deptSub} onPress={() => onPick('dept')} />
    </View>
  );
}

/** Dòng tích chọn tiêu chí ở màn tạo/chỉnh mẫu. */
export function CheckRow({
  label,
  checked,
  onToggle,
  first,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
  first?: boolean;
}) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      aria-checked={checked}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: C.divider,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{label}</Text>
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: radius.s,
          borderWidth: 2,
          borderColor: checked ? C.primary : C.border,
          backgroundColor: checked ? C.primary : C.card,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <AppIcon name="checkmark" size={20} color={C.onPrimary} /> : null}
      </View>
    </Pressable>
  );
}

/** Nhóm thu gọn: chỉ tên tiêu chí bằng chữ xám, không có ô nhập, công tắc hay biểu tượng khóa. */
export function UnusedGroup({
  names,
  title = 'Tiêu chí chưa sử dụng',
  testID = 'mk-chua-dung',
}: {
  names: string[];
  title?: string;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!names.length) return null;
  return (
    <Card flat testID={testID} style={{ paddingVertical: space.xs }}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        accessibilityLabel={`${title} (${names.length})`}
        style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.s }}
      >
        <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{`${title} (${names.length})`}</Text>
        <AppIcon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={C.textSoft} />
      </Pressable>
      {open ? (
        <View style={{ paddingBottom: space.s }}>
          {names.map((n) => (
            <Text
              key={n}
              style={{ color: C.textSoft, paddingVertical: space.s, borderTopWidth: 1, borderTopColor: C.divider }}
            >
              {n}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** Kết quả đã lưu của một lần đánh giá theo mẫu (chỉ xem). Không có tổng điểm. */
export function CustomResultView({ custom, recorder }: { custom: CustomAssessment; recorder: string }) {
  return (
    <View style={{ gap: space.m }} testID="ket-qua-mau-khoa">
      <Card flat style={{ gap: space.xs }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{custom.templateName}</Text>
        <Muted>{`Mẫu của khoa · phiên bản ${custom.templateVersion} · ${custom.applied.length} tiêu chí áp dụng`}</Muted>
        <Muted>{`Người ghi: ${recorder}`}</Muted>
        {custom.applied.map((a, i) => (
          <View
            key={a.id}
            style={{
              flexDirection: 'row',
              gap: space.s,
              paddingVertical: space.s,
              borderTopWidth: i ? 1 : 1,
              borderTopColor: C.divider,
            }}
          >
            <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{a.label}</Text>
            <Text
              style={{
                color: itemState(custom, a.id) === 'not_assessed' ? C.textSoft : C.text,
                fontWeight: '700',
                textAlign: 'right',
                maxWidth: '55%',
              }}
            >
              {resultText(a, custom.results[a.id])}
            </Text>
          </View>
        ))}
        <Muted>Kết quả hiện theo từng mục. Mẫu này không cộng tổng điểm và không quy đổi mức độ.</Muted>
      </Card>
      <UnusedGroup names={custom.notInTemplate.map((n) => n.label)} title="Không thuộc mẫu" testID="khong-thuoc-mau" />
    </View>
  );
}

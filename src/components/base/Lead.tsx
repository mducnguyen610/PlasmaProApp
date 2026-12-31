import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components/base/Text';
import { ListCard } from '@/components/base/ui';
import { C, numeric, radius, raised, size, space, T } from '@/theme';

/** Màu của khối mức 1 theo bảng nghĩa màu (DESIGN_SYSTEM.md mục 1.11). Màu luôn đi kèm biểu tượng và chữ. */
const LEAD = {
  today: { bg: C.todaySoft, ink: C.primary, icon: 'calendar-outline' },
  next: { bg: C.card, ink: C.primary, icon: 'calendar-outline' },
  done: { bg: C.card, ink: C.green, icon: 'checkmark-circle-outline' },
  attention: { bg: C.amberSoft, ink: C.amber, icon: 'warning-outline' },
  danger: { bg: C.redSoft, ink: C.red, icon: 'warning-outline' },
} as const satisfies Record<string, { bg: string; ink: string; icon: AppIconName }>;
export type LeadTone = keyof typeof LEAD;

/**
 * Khối mức 1: mỗi màn đúng một khối (DESIGN_SYSTEM.md mục 1.10). 'today' là việc của hôm nay, 'next' là việc sắp tới hoặc lời dặn,
 * 'done' là đã xong, 'attention' là báo cáo hoặc việc cần xử lý, 'danger' là máy báo lỗi.
 * Nút đặt trong children, không đặt trong vùng chạm của khối.
 */
export function LeadBlock({
  tone,
  icon,
  eyebrow,
  title,
  lines = [],
  onPress,
  accessibilityLabel,
  children,
  testID,
  long,
}: {
  /** Tiêu đề là đoạn văn (lời dặn) nên dùng cỡ nhỏ hơn. */
  long?: boolean;
  tone: LeadTone;
  icon?: AppIconName;
  eyebrow: string;
  title: string;
  lines?: (string | null | undefined | false)[];
  onPress?: () => void;
  accessibilityLabel?: string;
  children?: ReactNode;
  testID?: string;
}) {
  const k = LEAD[tone];
  const shown = lines.filter((line): line is string => !!line);
  return (
    <View
      testID={testID}
      style={[
        k.bg === C.card && raised,
        { backgroundColor: k.bg, borderRadius: radius.card, padding: space.l, gap: space.m },
      ]}
    >
      <Pressable
        accessible
        disabled={!onPress}
        onPress={onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={accessibilityLabel ?? [eyebrow, title, ...shown].filter(Boolean).join('. ')}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: radius.m,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: k.ink,
              }}
            >
              <AppIcon name={icon ?? k.icon} size={20} color={C.onPrimary} />
            </View>
            <Text style={[{ flex: 1, fontSize: T.small, fontWeight: '600', color: k.ink }, numeric]}>{eyebrow}</Text>
          </View>
          <Text
            accessibilityRole="header"
            style={[
              { fontSize: long ? T.titleM : T.screenTitle, fontWeight: long ? '600' : '700', color: C.navy },
              numeric,
            ]}
          >
            {title}
          </Text>
          {shown.map((line) => (
            <Text key={line} style={[{ fontSize: T.small, color: C.textBody }, numeric]}>
              {line}
            </Text>
          ))}
        </View>
        {onPress ? <AppIcon name="chevron-forward" size={20} color={C.textBody} /> : null}
      </Pressable>
      {children}
    </View>
  );
}

/** Nhóm dòng mức 3: không khung, không bóng, chỉ đường kẻ mảnh. */
export function FlatRows({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View testID={testID}>
      <ListCard>{children}</ListCard>
    </View>
  );
}

export function FlatRow({
  icon,
  media,
  iconTone,
  title,
  sub,
  subLines,
  value,
  valueLink,
  tone,
  onPress,
  expanded,
  accessibilityLabel,
  testID,
}: {
  icon?: AppIconName;
  /** Ảnh vết thay cho biểu tượng, luôn hiện kể cả trên máy hẹp. */ media?: ReactNode;
  /** Chỉ tô biểu tượng, tên dòng giữ màu chữ: dùng khi nhiều dòng cùng cần chú ý. */ iconTone?: 'amber' | 'red';
  title: string;
  sub?: string;
  subLines?: number;
  value?: string;
  /** Giá trị là lời mời chạm, ví dụ "Ghi cảm giác". */ valueLink?: boolean;
  tone?: 'amber';
  onPress?: () => void;
  /** Có giá trị khi dòng mở nội dung ngay bên dưới, thay vì sang màn khác. */
  expanded?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const ink = tone === 'amber' ? C.amber : C.text;
  // Giá trị ngắn (giờ, ngày, số lượng) luôn đứng bên phải tên dòng, tên dài thì tự xuống dòng.
  // Dòng có ảnh vết hẹp hơn: tên dài thì giá trị xuống dòng dưới, không ép tên thành ba dòng hay đẩy ngày ra ngoài thẻ.
  // Máy rất hẹp hoặc chữ phóng to: bỏ biểu tượng để dòng phụ còn đủ một dòng.
  const { width, fontScale } = useWindowDimensions();
  const roomy = width / fontScale >= 340;
  const short = !!value && value.length <= 10 && !media;
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      aria-expanded={expanded}
      accessibilityLabel={accessibilityLabel ?? [title, value, sub].filter(Boolean).join(', ')}
      style={({ pressed }) => ({
        minHeight: 48,
        paddingVertical: space.s,
        flexDirection: 'row',
        alignItems: 'center',
        gap: roomy ? space.m : space.s,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {media ??
        (icon && (roomy || !sub || iconTone) ? (
          <AppIcon
            name={icon}
            size={roomy ? size.icon.row : size.icon.m}
            color={iconTone === 'red' ? C.red : iconTone === 'amber' || tone === 'amber' ? C.amber : C.primary}
          />
        ) : null)}
      <View style={{ flex: 1, minWidth: 0, gap: space.xxs }}>
        {/* Chữ phóng to hoặc màn hẹp thì giá trị xuống dòng dưới, không ép tên hàng ngắt giữa từ. */}
        <View
          style={{
            flexDirection: 'row',
            flexWrap: short ? 'nowrap' : 'wrap',
            alignItems: short ? 'flex-start' : 'center',
            justifyContent: 'space-between',
            columnGap: space.m,
          }}
        >
          <Text style={{ maxWidth: '100%', flexShrink: 1, color: ink, fontWeight: '600' }}>{title}</Text>
          {value ? (
            <Text
              style={[
                {
                  maxWidth: '100%',
                  flexShrink: short ? 0 : 1,
                  marginLeft: media ? undefined : 'auto',
                  color: valueLink ? C.primary : C.textBody,
                  fontWeight: valueLink ? '600' : '400',
                  fontSize: T.small,
                },
                numeric,
              ]}
            >
              {value}
            </Text>
          ) : null}
        </View>
        {sub ? (
          <Text numberOfLines={subLines} style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>
            {sub}
          </Text>
        ) : null}
      </View>
      {onPress ? (
        <AppIcon
          name={expanded === undefined ? 'chevron-forward' : expanded ? 'chevron-up' : 'chevron-down'}
          size={size.icon.m}
          color={C.textSoft}
          // Hình có lề trong; kéo ra để dòng phụ dài vẫn nằm trên một hàng.
          style={{ marginRight: -space.xxs }}
        />
      ) : null}
    </Pressable>
  );
}

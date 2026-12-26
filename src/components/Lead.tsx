import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { Text } from '@/components/Text';
import { ListCard } from '@/components/ui';
import { C, numeric, radius, space, T } from '@/theme';

/**
 * Khối mức 1: mỗi màn đúng một khối (DESIGN_SYSTEM.md mục 1.10). 'now' là việc cần làm hôm nay, nền navy; 'next' là việc chưa đến, nền xanh nhạt.
 * Nút đặt trong children, không đặt trong vùng chạm của khối.
 */
export function LeadBlock({ tone, eyebrow, title, lines = [], onPress, accessibilityLabel, children, testID, long }: {
  /** Tiêu đề là đoạn văn (lời dặn) nên dùng cỡ nhỏ hơn. */
  long?: boolean;
  tone: 'now' | 'next'; eyebrow?: string; title: string; lines?: (string | null | undefined | false)[]; onPress?: () => void;
  accessibilityLabel?: string; children?: ReactNode; testID?: string;
}) {
  const now = tone === 'now';
  const ink = now ? C.onPrimary : C.navy;
  const soft = now ? C.onActionSoft : C.textBody;
  const shown = lines.filter((line): line is string => !!line);
  return (
    <View testID={testID} style={{ backgroundColor: now ? C.action : C.primarySoft, borderRadius: radius.card, padding: space.l, gap: space.m }}>
      <Pressable accessible disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={accessibilityLabel ?? [eyebrow, title, ...shown].filter(Boolean).join('. ')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.s, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
          {eyebrow ? <Text style={[{ fontSize: T.small, fontWeight: '600', color: now ? C.onActionSoft : C.primary }, numeric]}>{eyebrow}</Text> : null}
          <Text accessibilityRole="header" style={[{ fontSize: long ? T.titleM : T.screenTitle, fontWeight: long ? '600' : '700', color: ink }, numeric]}>{title}</Text>
          {shown.map((line) => <Text key={line} style={[{ fontSize: T.small, color: soft }, numeric]}>{line}</Text>)}
        </View>
        {onPress ? <Ionicons name="chevron-forward" size={20} color={soft} /> : null}
      </Pressable>
      {children}
    </View>
  );
}

/** Nhóm dòng mức 3: không khung, không bóng, chỉ đường kẻ mảnh. */
export function FlatRows({ children, testID }: { children: ReactNode; testID?: string }) {
  return <View testID={testID}><ListCard flat>{children}</ListCard></View>;
}

export function FlatRow({ icon, title, sub, subLines, value, tone, onPress, expanded, accessibilityLabel, testID }: {
  icon?: AppIconName; title: string; sub?: string; subLines?: number; value?: string; tone?: 'amber'; onPress?: () => void;
  /** Có giá trị khi dòng mở nội dung ngay bên dưới, thay vì sang màn khác. */
  expanded?: boolean; accessibilityLabel?: string; testID?: string;
}) {
  const ink = tone === 'amber' ? C.amber : C.text;
  return (
    <Pressable testID={testID} disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={expanded === undefined ? undefined : { expanded }} aria-expanded={expanded}
      accessibilityLabel={accessibilityLabel ?? [title, value, sub].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ minHeight: 56, paddingVertical: space.m, flexDirection: 'row', alignItems: 'center', gap: space.m, opacity: pressed ? 0.7 : 1 })}>
      {icon ? <AppIcon name={icon} size={22} color={tone === 'amber' ? C.amber : C.textSoft} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: space.xxs }}>
        <Text style={{ color: ink, fontWeight: '600' }}>{title}</Text>
        {sub ? <Text numberOfLines={subLines} style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{sub}</Text> : null}
      </View>
      {value ? <Text style={[{ color: C.textBody, fontSize: T.small, flexShrink: 0 }, numeric]}>{value}</Text> : null}
      {onPress ? <Ionicons name={expanded === undefined ? 'chevron-forward' : expanded ? 'chevron-up' : 'chevron-down'} size={18} color={C.textSoft} /> : null}
    </Pressable>
  );
}

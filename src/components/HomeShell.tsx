import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { StorageNote } from '@/components/StorageNote';
import { Text } from '@/components/Text';
import { Header } from '@/components/ui';
import { HOME_TITLE } from '@/lib/variant';
import { C, T, groupCard, radius, space } from '@/theme';

export function HomeBar({ right, subtitle }: { subtitle?: string; right?: ReactNode }) {
  return <Header title={HOME_TITLE} subtitle={subtitle} right={right} rightInline><StorageNote /></Header>;
}

/** Cảnh báo cần xem ngay ở đầu Trang chủ. Màu đi cùng biểu tượng và câu chữ. */
export function HomeAlert({ text, tone = 'amber', icon = 'warning-outline', onPress, testID }: {
  text: string; tone?: 'amber' | 'red'; icon?: AppIconName; onPress?: () => void; testID?: string;
}) {
  const color = tone === 'red' ? C.red : C.amber;
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'alert'} disabled={!onPress} testID={testID} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 48, backgroundColor: tone === 'red' ? C.redSoft : C.amberSoft, padding: space.m, borderRadius: radius.card }}>
      <AppIcon name={icon} size={22} color={color} />
      <Text style={{ color, flex: 1, fontSize: T.body, fontWeight: '700' }}>{text}</Text>
      {onPress && <Ionicons name="chevron-forward" size={18} color={color} />}
    </Pressable>
  );
}

/** Chiều cao tối thiểu. Cả hàng tăng theo nhãn dài nhất khi phóng chữ. */
const TILE_H = 100;

export type HomeTile = { key: string; title: string; shortTitle?: string; icon: AppIconName; href: string; /** 15/12/2026: số việc chờ thực tế của chức năng; 0 hoặc thiếu thì không hiện. */ badge?: number; badgeLabel?: string };

export function HomeTiles({ tiles }: { tiles: HomeTile[] }) {
  return (
    <View testID="o-chuc-nang" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
      {tiles.map((t) => (
        <Pressable key={t.key} testID={`o-${t.key}`} accessibilityRole="button" accessibilityLabel={`${t.title.replace('\n', ' ')}${t.badge ? `, ${t.badge} ${t.badgeLabel ?? 'việc chờ'}` : ''}`} onPress={() => router.navigate(t.href as never)}
          style={(st) => ({ flexGrow: 1, flexBasis: '40%', minHeight: TILE_H, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? C.primarySoft : C.card, ...groupCard, alignItems: 'center', justifyContent: 'center', gap: space.xs, padding: space.s })}>
          <View style={{ width: 40, height: 40, borderRadius: radius.m, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
            <AppIcon name={t.icon} size={34} color={C.primary} />
            {t.badge ? <View testID={`huy-hieu-${t.key}`} style={{ position: 'absolute', top: -8, right: -12, minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 12, backgroundColor: C.red, borderWidth: 2, borderColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.onPrimary, fontSize: T.caption, fontWeight: '700', lineHeight: 16 }}>{t.badge > 99 ? '99+' : String(t.badge)}</Text>
            </View> : null}
          </View>
          <Text style={{ color: C.text, fontWeight: '600', fontSize: T.body, lineHeight: 24, textAlign: 'center' }}>{t.shortTitle ?? t.title}</Text>
        </Pressable>
      ))}
      {/* Số ô lẻ: thêm một ô trống vô hình để ô cuối cùng cỡ với các ô khác. */}
      {tiles.length % 2 === 1 && <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexGrow: 1, flexBasis: '40%', minHeight: TILE_H }} />}
    </View>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { Text } from '@/components/Text';
import { HeaderToneContext, PatientAvatar } from '@/components/ui';
import { C, T, raised } from '@/theme';

/**
 * 01/12/2026: khung Trang chủ dùng chung cho bác sĩ, bệnh nhân, quản trị, lấy nguyên từ Trang chủ bác sĩ bản 30/11/2026.
 * Thanh navy (dấu và tên Plasma Pro bên trái, ô bên phải tùy vai trò), phần chào (chữ viết tắt, lời chào nhỏ, tên lớn),
 * lưới ô chức năng bằng nhau (nền trắng, bo 24, bóng nhẹ, biểu tượng xanh trên ô xanh nhạt 54x54, chỉ tên, cả ô bấm được).
 */
export function HomeBar({ right, subtitle }: { subtitle?: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <HeaderToneContext.Provider value="dark">
      <View style={{ backgroundColor: C.navy, paddingTop: insets.top + 12, paddingBottom: 12, paddingHorizontal: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
          <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: C.brandMint, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="pulse" size={18} color={C.navy} /></View>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ color: C.onPrimary, fontWeight: '700', fontSize: T.titleM }}>Plasma Pro</Text>
            {subtitle && <Text numberOfLines={2} style={{ color: C.onPrimary, fontSize: T.small }}>{subtitle}</Text>}
          </View>
          {right}
        </View>
      </View>
    </HeaderToneContext.Provider>
  );
}

export function HomeGreeting({ hello, name }: { hello: string; name: string }) {
  return (
    <View testID="dai-chao" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <PatientAvatar name={name} size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{hello}</Text>
        <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleM, lineHeight: 24, fontWeight: '700' }}>{name}</Text>
      </View>
    </View>
  );
}

/** 02/12/2026 (tối ưu 22 màn, màn 01): ô chức năng thấp hơn (156 → 120), viền mảnh thay bóng, để bốn ô và nút chính nằm gọn một màn. */
const TILE_H = 120;

export type HomeTile = { key: string; title: string; icon: AppIconName; href: string; /** 15/12/2026: số việc chờ thực tế của chức năng; 0 hoặc thiếu thì không hiện. */ badge?: number; badgeLabel?: string };

export function HomeTiles({ tiles, compact }: { compact?: boolean; tiles: HomeTile[] }) {
  return (
    <View testID="o-chuc-nang" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: compact ? 12 : 16 }}>
      {tiles.map((t) => (
        <Pressable key={t.key} testID={`o-${t.key}`} accessibilityRole="button" accessibilityLabel={`${t.title.replace('\n', ' ')}${t.badge ? `, ${t.badge} ${t.badgeLabel ?? 'việc chờ'}` : ''}`} onPress={() => router.navigate(t.href as never)}
          style={(st) => ({ flexGrow: 1, flexBasis: '40%', ...(compact ? { minHeight: 96 } : { height: TILE_H }), borderRadius: 16, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? C.primarySoft : C.card, ...raised, alignItems: 'center', justifyContent: 'center', gap: compact ? 6 : 10, padding: compact ? 8 : 12 })}>
          <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: compact ? C.card : C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <AppIcon name={t.icon} size={compact ? 30 : 24} color={C.primary} />
            {t.badge ? <View testID={`huy-hieu-${t.key}`} style={{ position: 'absolute', top: -8, right: -12, minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 12, backgroundColor: C.red, borderWidth: 2, borderColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.onPrimary, fontSize: T.caption, fontWeight: '700', lineHeight: 16 }}>{t.badge > 99 ? '99+' : String(t.badge)}</Text>
            </View> : null}
          </View>
          <Text style={{ color: C.text, fontWeight: '600', fontSize: T.body, lineHeight: 21, textAlign: 'center' }}>{t.title}</Text>
        </Pressable>
      ))}
      {/* Số ô lẻ (quản trị có 5 ô): thêm một ô trống vô hình để ô cuối cùng cỡ với các ô khác. */}
      {tiles.length % 2 === 1 && <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexGrow: 1, flexBasis: '40%', height: TILE_H }} />}
    </View>
  );
}

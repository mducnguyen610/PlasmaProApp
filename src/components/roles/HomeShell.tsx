import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { StorageNote } from '@/components/base/StorageNote';
import { Text } from '@/components/base/Text';
import { Header } from '@/components/base/ui';
import { HOME_TITLE } from '@/lib/variant';
import { C, T, radius, space } from '@/theme';

export function HomeBar({ right, subtitle }: { subtitle?: string; right?: ReactNode }) {
  // Tên và nơi lưu hồ sơ chung một dòng; thiếu chỗ thì nơi lưu xuống dòng dưới.
  return (
    <Header title={HOME_TITLE} right={right} rightInline>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: space.m,
          paddingHorizontal: space.l,
          paddingBottom: space.s,
        }}
      >
        {subtitle ? <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>{subtitle}</Text> : null}
        <StorageNote />
      </View>
    </Header>
  );
}

/** Cảnh báo cần xem ngay ở đầu màn Hôm nay. Màu đi cùng biểu tượng và câu chữ. */
export function HomeAlert({
  text,
  tone = 'amber',
  icon = 'warning-outline',
  onPress,
  testID,
}: {
  text: string;
  tone?: 'amber' | 'red';
  icon?: AppIconName;
  onPress?: () => void;
  testID?: string;
}) {
  const color = tone === 'red' ? C.red : C.amber;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'alert'}
      disabled={!onPress}
      testID={testID}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        minHeight: 48,
        backgroundColor: tone === 'red' ? C.redSoft : C.amberSoft,
        padding: space.m,
        borderRadius: radius.card,
      }}
    >
      <AppIcon name={icon} size={22} color={color} />
      <Text style={{ color, flex: 1, fontSize: T.body, fontWeight: '700' }}>{text}</Text>
      {onPress && <Ionicons name="chevron-forward" size={18} color={color} />}
    </Pressable>
  );
}

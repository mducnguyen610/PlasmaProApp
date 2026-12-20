import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { Redirect, router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { Text } from '@/components/Text';
import { Card, Muted, TextLink, type IconName } from '@/components/ui';
import { availableDemo } from '@/lib/auth';
import { useStore } from '@/lib/store';
import type { Role } from '@/lib/types';
import { C, T, radius } from '@/theme';

const HOME = { doctor: '/doctor', patient: '/patient', admin: '/admin' } as const;
const roles: { role: Role; label: string; icon: IconName }[] = [
  { role: 'doctor', label: 'Bác sĩ', icon: 'medkit-outline' },
  { role: 'patient', label: 'Bệnh nhân', icon: 'person-outline' },
  { role: 'admin', label: 'Quản trị viên', icon: 'shield-checkmark-outline' },
];

export default function Login() {
  const { me, data, loginDemo } = useStore();
  const insets = useSafeAreaInsets();
  if (me) return <Redirect href={HOME[me.role]} />;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20,
        paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}>
      <StatusBar style="dark" />
      <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: 24 }}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <View style={{ width: 60, height: 60, borderRadius: radius.card, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' }}>
            <AppIcon name="plasma-device" size={40} color={C.brandMint} />
          </View>
          <Text style={{ color: C.navy, fontWeight: '700', fontSize: T.display }}>Plasma Pro</Text>
          <Muted>Bản trình diễn chỉ dùng dữ liệu mô phỏng. Dữ liệu chỉ lưu trên thiết bị này.</Muted>
        </View>
        <View style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={{ fontWeight: '700', fontSize: T.titleL, color: C.text }}>Chọn vai trò</Text>
          {roles.map(({ role, label, icon }) => {
            const enabled = !!availableDemo(data.accounts, role);
            return (
              <Card key={role} testID={'demo-' + role} accessibilityLabel={enabled ? label : label + ', không khả dụng'}
                onPress={enabled ? () => loginDemo(role) : undefined}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, padding: 14 }}>
                <View style={{ width: 44, height: 44, borderRadius: radius.m, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={icon} size={24} color={enabled ? C.primary : C.textSoft} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: T.titleM, fontWeight: '600' }}>{label}</Text>
                  {!enabled && <Muted>Tài khoản trình diễn không khả dụng.</Muted>}
                </View>
                {enabled && <Ionicons name="chevron-forward" size={20} color={C.textSoft} />}
              </Card>
            );
          })}
        </View>
        <View style={{ alignItems: 'center' }}><TextLink label="Điều khoản và quyền riêng tư" onPress={() => router.push('/terms')} /></View>
      </View>
    </ScrollView>
  );
}

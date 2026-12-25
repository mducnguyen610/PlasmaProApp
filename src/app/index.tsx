import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { Text } from '@/components/Text';
import { Button, Card, Field, Muted, TextLink, type IconName } from '@/components/ui';
import { availableDemo } from '@/lib/auth';
import { useStore } from '@/lib/store';
import type { Role } from '@/lib/types';
import { APP_NAME, features } from '@/lib/variant';
import { C, T, radius } from '@/theme';

const HOME = { doctor: '/doctor', patient: '/patient', admin: '/admin' } as const;
const roles: { role: Role; label: string; icon: IconName }[] = [
  { role: 'doctor', label: 'Bác sĩ', icon: 'medkit-outline' },
  { role: 'patient', label: 'Bệnh nhân', icon: 'person-outline' },
  { role: 'admin', label: 'Quản trị viên', icon: 'shield-checkmark-outline' },
];

/** Bản thu thập: lần đầu khai tên bác sĩ, các lần sau mở lại tài khoản đó. Chưa có máy chủ xác thực nên máy cần khóa màn hình. */
function CollectorLogin() {
  const { data, loginDemo, setupDoctor } = useStore();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const account = availableDemo(data.accounts, 'doctor');
  const start = async () => {
    setBusy(true); setError(null);
    try { await setupDoctor(name); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  if (account) return <Button label={`Tiếp tục với ${account.name}`} icon="medkit-outline" onPress={() => loginDemo('doctor')} />;
  return <Card testID="khai-bac-si" style={{ gap: 14 }}>
    <Field label="Họ tên bác sĩ" value={name} onChangeText={setName} error={error} maxLength={100} autoCapitalize="words" autoComplete="name"
      hint="Tên lưu trên máy này để ghi người gán nhãn. Tệp xuất không có tên bác sĩ." />
    <Button label="Bắt đầu" loading={busy} onPress={() => void start()} />
  </Card>;
}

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
            <AppIcon name={features.devices ? 'plasma-device' : 'scan-outline'} size={40} color={C.brandMint} />
          </View>
          <Text style={{ color: C.navy, fontWeight: '700', fontSize: T.display, textAlign: 'center' }}>{APP_NAME}</Text>
          <Muted style={{ textAlign: 'center' }}>{features.demoData ? 'Bản trình diễn chỉ dùng dữ liệu mô phỏng. Dữ liệu chỉ lưu trên thiết bị này.'
            : 'Chụp ảnh vết thương và gán nhãn cho nghiên cứu. Dữ liệu chỉ lưu trên thiết bị này.'}</Muted>
        </View>
        {!features.roles ? <CollectorLogin /> : <View style={{ gap: 12 }}>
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
          <TextLink label="Đăng nhập máy chủ (bản thử)" onPress={() => router.push('/server')} />
        </View>}
        <View style={{ alignItems: 'center' }}><TextLink label="Điều khoản và quyền riêng tư" onPress={() => router.push('/terms')} /></View>
      </View>
    </ScrollView>
  );
}

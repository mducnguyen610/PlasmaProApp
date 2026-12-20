import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Disclosure, Header, InfoRow, Muted, Screen, type IconName } from '@/components/ui';
import { doctorTasks } from '@/lib/doctorTasks';
import { useStore } from '@/lib/store';
import { C, space, T } from '@/theme';

function Row({ icon, title, value, onPress, last }: { icon: IconName; title: string; value?: string; onPress?: () => void; last?: boolean }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={value ? `${title}, ${value}` : title}
      style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.border, opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={22} color={C.primary} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '600' }}>{title}</Text>
        {value ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{value}</Text> : null}
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={20} color={C.textFaint} /> : null}
    </Pressable>
  );
}

export default function DoctorSettings() {
  const { data, me, logout } = useStore();
  const [askLogout, setAskLogout] = useState(false);
  if (!me) return null;
  const total = doctorTasks(data, me.id).total;
  return (
    <Screen rememberScroll="settings" header={<Header back title="Cài đặt" />}>
      <Card style={{ gap: 8 }}>
        <InfoRow label="Vai trò" value="Bác sĩ · Demo" />
        <InfoRow label="Quyền nghiên cứu" value={<Chip label={me.researchAccess ? 'Được cấp' : 'Chưa cấp'} tone={me.researchAccess ? 'green' : 'gray'} />} />
        <Muted>Dữ liệu chỉ lưu trên thiết bị này. Ứng dụng không đồng bộ với máy chủ.</Muted>
      </Card>
      <Card style={{ paddingVertical: space.xs, gap: 0 }}>
        <Row last icon="notifications-outline" title="Thông báo" value={total ? total + ' việc chờ' : 'Không có việc chờ'} onPress={() => router.push('/notifications')} />
      </Card>
      <Card style={{ paddingVertical: space.xs, gap: 0 }} testID="cai-dat-thong-tin">
        <Disclosure icon="information-circle-outline" title="Thông tin ứng dụng" summary={`Plasma Pro ${Constants.expoConfig?.version ?? ''}`}>
          <InfoRow label="Ngôn ngữ" value="Tiếng Việt" />
          <InfoRow label="Giao diện" value="Sáng" />
          <InfoRow label="Thông báo" value="Luôn bật" />
          <Row icon="shield-checkmark-outline" title="Điều khoản" onPress={() => router.push('/terms')} />
          <Row icon="document-text-outline" title="Căn cứ pháp lý" onPress={() => router.push('/compliance')} last />
        </Disclosure>
      </Card>
      <Button label="Đăng xuất" variant="danger" icon="log-out-outline" onPress={() => setAskLogout(true)} />
      {/* 02/12/2026: Cài đặt nay có thanh dưới (cao hơn TAB_BAR_HEIGHT khi nhãn hai dòng); chừa thêm để nút Đăng xuất không nằm sát dưới thanh. */}
      <View style={{ height: 12 }} />
      <Sheet centered visible={askLogout} title="Bạn có chắc chắn muốn đăng xuất không?" onClose={() => setAskLogout(false)} testID="hoi-dang-xuat">
        <Button variant="secondary" label="Góp ý trải nghiệm cuối buổi" onPress={() => { setAskLogout(false); router.push('/experience-survey'); }} />
        <Muted>Dữ liệu vẫn lưu trên máy. Đăng nhập lại để tiếp tục.</Muted>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button label="Hủy" variant="secondary" onPress={() => setAskLogout(false)} /></View>
          <View style={{ flex: 1 }}><Button label="Đăng xuất" variant="danger" icon="log-out-outline" onPress={() => { setAskLogout(false); logout(); router.replace('/'); }} /></View>
        </View>
      </Sheet>
    </Screen>
  );
}

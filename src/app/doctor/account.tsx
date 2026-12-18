import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Disclosure, Divider, Field, Header, InfoRow, Muted, Screen, type IconName } from '@/components/ui';
import { doctorTasks } from '@/lib/doctorTasks';
import { notify } from '@/lib/dialog';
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
  const { data, me, logout, changePassword, updateMyContact } = useStore();
  const [email, setEmail] = useState(me?.email ?? '');
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [askLogout, setAskLogout] = useState(false);
  if (!me) return null;
  const run = async (op: () => Promise<void>, done: string, after?: () => void) => {
    if (busy) return;
    setBusy(true);
    try { await op(); after?.(); notify(done); } catch (e) { notify('Chưa lưu được', e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const total = doctorTasks(data, me.id).total;
  return (
    <Screen rememberScroll="settings" header={<Header compactHub home="/doctor" title="Cài đặt" />}>
      <Card testID="cai-dat-ca-nhan" style={{ paddingVertical: space.xs, gap: 0 }}>
        <Disclosure icon="person-circle-outline" title={me.name} summary={`@${me.username} · ${me.title || 'Bác sĩ'}`}>
          <InfoRow label="Vai trò" value="Bác sĩ" />
          <InfoRow label="Quyền nghiên cứu" value={<Chip label={me.researchAccess ? 'Được cấp' : 'Chưa cấp'} tone={me.researchAccess ? 'green' : 'gray'} />} />
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="ten@benhvien.vn" optional />
          <Button label="Lưu email" variant="secondary" icon="save-outline" loading={busy} disabled={email.trim() === (me.email ?? '')}
            onPress={() => run(() => updateMyContact({ email }), 'Đã lưu email')} />
        </Disclosure>
        <Divider />
        <Disclosure icon="key-outline" title="Đổi mật khẩu" summary="Chỉ trên máy này">
          <View style={{ gap: 10, paddingBottom: 8 }}>
            <Field label="Mật khẩu hiện tại" value={oldPw} onChangeText={setOldPw} secureTextEntry />
            <Field label="Mật khẩu mới" value={newPw} onChangeText={setNewPw} secureTextEntry hint="Ít nhất 8 ký tự." />
            <Field label="Nhập lại mật khẩu mới" value={newPw2} onChangeText={setNewPw2} secureTextEntry error={newPw2 && newPw2 !== newPw ? 'Hai mật khẩu mới chưa khớp.' : null} />
            <Button label="Đổi mật khẩu" icon="key-outline" loading={busy} disabled={!oldPw || !newPw || newPw !== newPw2} reason="Nhập đủ và khớp hai lần mật khẩu mới."
              onPress={() => run(() => changePassword(oldPw, newPw), 'Đã đổi mật khẩu', () => { setOldPw(''); setNewPw(''); setNewPw2(''); })} />
          </View>
        </Disclosure>
      </Card>

      <Card style={{ paddingVertical: space.xs, gap: 0 }}>
        <Row icon="notifications-outline" title="Thông báo" value={total ? total + ' việc chờ' : 'Không có việc chờ'} onPress={() => router.push('/notifications')} />
        <Row icon="help-circle-outline" title="Hướng dẫn sử dụng" last onPress={() => router.push('/help')} />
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
      <Sheet visible={askLogout} title="Bạn có chắc chắn muốn đăng xuất không?" onClose={() => setAskLogout(false)} testID="hoi-dang-xuat">
        <Muted>Dữ liệu vẫn lưu trên máy. Đăng nhập lại để tiếp tục.</Muted>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button label="Hủy" variant="secondary" onPress={() => setAskLogout(false)} /></View>
          <View style={{ flex: 1 }}><Button label="Đăng xuất" variant="danger" icon="log-out-outline" onPress={() => { setAskLogout(false); logout(); router.replace('/'); }} /></View>
        </View>
      </Sheet>
    </Screen>
  );
}

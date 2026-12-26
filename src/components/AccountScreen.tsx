import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { DialogActions } from '@/components/DialogHost';
import { useDraftLogoutWarning } from '@/components/server/ServerDrafts';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Disclosure, Header, InfoRow, Muted, Notice, Screen, SwitchRow, type IconName } from '@/components/ui';
import { adminTasks } from '@/lib/adminTasks';
import { ROLE_LABEL } from '@/lib/adminView';
import { localDay } from '@/lib/course';
import { confirmDanger, notify } from '@/lib/dialog';
import { doctorTasks } from '@/lib/doctorTasks';
import { fmtDate } from '@/lib/format';
import { patientTasks } from '@/lib/patientTasks';
import { useStore } from '@/lib/store';
import { APP_NAME, features } from '@/lib/variant';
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

/**
 * Cài đặt dùng chung cho ba vai trò: thẻ tài khoản, thông báo, mục riêng của vai trò, thông tin ứng dụng, đăng xuất có hỏi lại.
 */
export function AccountScreen() {
  const { data, me, server, logout, resetDemo, setResearchConsent } = useStore();
  const logoutWarning = useDraftLogoutWarning();
  const [askLogout, setAskLogout] = useState(false);
  if (!me) return null;
  const doctor = me.role === 'doctor';
  const total = doctor ? doctorTasks(data, me.id).total : me.role === 'admin' ? adminTasks(data).total : patientTasks(data, me.patientId).total;
  // Phần đang thử nghiệm, để trong "Thông tin ứng dụng". Đang dùng máy chủ thì luôn có lối vào.
  const serverRow = (doctor || me.role === 'patient') && features.demoData;
  const own = me.role === 'patient' ? data.patients.find((p) => p.id === me.patientId) : undefined;
  const consent = !!own?.researchConsent;
  const setConsent = async (v: boolean) => {
    try { await setResearchConsent(v); } catch (e) { notify('Chưa lưu được', e instanceof Error ? e.message : String(e)); }
  };
  const admin = me.role === 'admin' ? adminTasks(data) : null;
  const alerts = admin ? admin.faults.length + admin.reports.length : 0;
  const mine = doctor ? 'việc cần xử lý' : me.role === 'admin' ? 'việc đang chờ' : 'việc cần làm';
  return (
    <Screen rememberScroll="settings" header={<Header back title="Cài đặt" help={doctor ? undefined : 'storage'} />}>
      <Card style={{ gap: 8 }}>
        {(!doctor || !features.demoData) && <InfoRow label="Tài khoản" value={me.name} />}
        <InfoRow label="Vai trò" value={ROLE_LABEL[me.role]} />
        {own && <InfoRow label="Mã hồ sơ" value={own.code} />}
        {!doctor && <InfoRow label="Tên đăng nhập" value={`@${me.username}`} />}
        {me.role === 'admin' && !server && <InfoRow label="Quyền truy cập dữ liệu nghiên cứu" value={<Chip label={me.researchAccess ? 'Đã cấp' : 'Chưa cấp'} tone={me.researchAccess ? 'green' : 'gray'} />} />}
        <Muted>{server ? `Hồ sơ lưu trên máy chủ ${server.url}, không lưu trên thiết bị này.` : 'Ứng dụng chỉ lưu dữ liệu trên thiết bị này và không đồng bộ với máy chủ.'}</Muted>
      </Card>
      <Card style={{ paddingVertical: space.xs, gap: 0 }}>
        <Row last={doctor} icon="notifications-outline" title="Thông báo" value={[total ? `${total} ${mine}` : '', alerts ? `${alerts} cảnh báo để theo dõi` : ''].filter(Boolean).join(', ') || `Không có ${mine}`} onPress={() => router.push('/notifications')} />
        {!doctor && <Row last={me.role === 'admin'} icon="help-circle-outline" title="Hướng dẫn sử dụng" onPress={() => router.push('/help')} />}
        {me.role === 'patient' && <Row last icon="play-circle-outline" title="Xem lại hướng dẫn lần đầu" onPress={() => router.push({ pathname: '/onboarding', params: { review: '1' } })} />}
      </Card>
      {own && <Card testID="dong-y-nghien-cuu">
        <SwitchRow label="Dùng ảnh cho nghiên cứu" detail={consent ? 'Đang cho phép' : 'Không cho phép'} value={consent} onChange={setConsent} />
        <Disclosure title="Ảnh được dùng như thế nào?">
          <Muted>Chỉ dùng ảnh bác sĩ đã kiểm tra và đã bỏ thông tin nhận dạng.</Muted>
          <Muted>Khi bạn tắt lựa chọn này, ứng dụng ngừng dùng ảnh mới. Tệp đã tải trước đó không tự thu hồi được.</Muted>
        </Disclosure>
      </Card>}
      <Card style={{ paddingVertical: space.xs, gap: 0 }} testID="cai-dat-thong-tin">
        <Disclosure icon="information-circle-outline" title="Thông tin ứng dụng" summary={`${APP_NAME} ${Constants.expoConfig?.version ?? ''}`}>
          <InfoRow label="Ngôn ngữ" value="Tiếng Việt" />
          <InfoRow label="Giao diện" value={doctor ? 'Sáng, trừ buồng chụp' : 'Sáng'} />
          <InfoRow label="Thông báo trong ứng dụng" value="Luôn bật" />
          <Row icon="shield-checkmark-outline" title="Điều khoản sử dụng" value={!doctor && me.termsAcceptedAt ? `Đã đồng ý ngày ${fmtDate(localDay(me.termsAcceptedAt))}` : undefined} onPress={() => router.push('/terms')} />
          <Row icon="document-text-outline" title="Căn cứ pháp lý" onPress={() => router.push('/compliance')} last={!serverRow} />
          {serverRow && <Row last icon="cloud-outline" title="Máy chủ (bản thử)" value={server ? 'Phác đồ, thiết bị, báo cáo' : 'Hồ sơ trên máy chủ, tách khỏi máy này'} onPress={() => router.push('/server')} />}
        </Disclosure>
      </Card>
      {/* Khôi phục xóa dữ liệu của mọi vai trò trên máy: chỉ quản trị viên thấy, nằm trong mục thu gọn, tách khỏi nút Đăng xuất. */}
      {me.role === 'admin' && <Card style={{ paddingVertical: space.xs, gap: 0 }} testID="du-lieu-trinh-dien">
        <Disclosure icon="server-outline" title="Dữ liệu trình diễn" summary="Khôi phục dữ liệu mô phỏng ban đầu">
          <Muted>Xóa mọi thay đổi của cả ba vai trò trên thiết bị này. Không thể hoàn tác.</Muted>
          <Button label="Khôi phục dữ liệu mô phỏng" variant="danger" icon="refresh"
            onPress={() => confirmDanger('Khôi phục dữ liệu mô phỏng?', 'Mọi thay đổi của bác sĩ, bệnh nhân và quản trị viên trên thiết bị này sẽ bị xóa. Thao tác này không thể hoàn tác.', resetDemo, 'Khôi phục')} />
          <View style={{ height: space.s }} />
        </Disclosure>
      </Card>}
      <Button label="Đăng xuất" variant="danger" icon="log-out-outline" onPress={() => setAskLogout(true)} />
      {/* 02/12/2026: Cài đặt nay có thanh dưới (cao hơn TAB_BAR_HEIGHT khi nhãn hai dòng); chừa thêm để nút Đăng xuất không nằm sát dưới thanh. */}
      <View style={{ height: 12 }} />
      <Sheet centered visible={askLogout} title="Đăng xuất?" onClose={() => setAskLogout(false)} testID="hoi-dang-xuat">
        {logoutWarning && <Notice tone="amber">{logoutWarning}</Notice>}
        <Muted>{server ? 'Hồ sơ vẫn ở trên máy chủ.' : 'Dữ liệu vẫn được lưu trên thiết bị này.'}</Muted>
        <DialogActions ok="Đăng xuất" cancel="Hủy" danger onCancel={() => setAskLogout(false)} onOk={() => { setAskLogout(false); logout(); router.replace('/'); }} />
        {doctor && !server && <Button variant="ghost" label="Góp ý về trải nghiệm sử dụng" onPress={() => { setAskLogout(false); router.push('/experience-survey'); }} />}
      </Sheet>
    </Screen>
  );
}

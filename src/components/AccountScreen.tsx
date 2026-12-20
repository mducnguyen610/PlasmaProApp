import { confirmDanger, notify } from '@/lib/dialog';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';

import { Button, Card, Divider, Chip, Disclosure, Header, InfoRow, Muted, Screen, SwitchRow, type IconName, PatientAvatar } from '@/components/ui';
import { localDay } from '@/lib/course';
import { fmtDate } from '@/lib/format';
import { useStore } from '@/lib/store';
import { C, T } from '@/theme';


/** Một dòng cài đặt: biểu tượng, tên, giá trị ngắn, mũi tên. Cao tối thiểu 52. */
function SettingRow({ icon, title, value, onPress, last }: { icon: IconName; title: string; value?: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${title}, ${value}` : title}
      style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.border, opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={22} color={C.primary} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '600' }}>{title}</Text>
        {value ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{value}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={C.textFaint} />
    </Pressable>
  );
}

export function AccountScreen() {
  const { data, me, logout, resetDemo, setResearchConsent } = useStore();
  if (!me) return null;
  return (
    // 30/11/2026: bệnh nhân gọi mục này là Cài đặt (cùng tên với bác sĩ), có nút về Trang chủ. 01/12/2026: quản trị cũng vậy.
    <Screen header={<Header home={me.role === 'admin' ? '/admin' : '/patient'} title="Cài đặt" />}>
      <Card hero>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <PatientAvatar name={me.name.replace(/^(BS|KTV)\.?\s+/i, '')} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: T.titleM, fontWeight: '700', color: C.text }}>{me.name}</Text>
            <Text style={{ color: C.textSoft }}>@{me.username}{me.title ? ` · ${me.title}` : ''}</Text>
          </View>
        </View>
        {me.role === 'doctor' && (
          <InfoRow
            label="Quyền xuất dữ liệu nghiên cứu"
            value={<Chip label={me.researchAccess ? 'Được cấp' : 'Chưa cấp'} tone={me.researchAccess ? 'green' : 'gray'} />}
          />
        )}
        {/* Một thẻ: hồ sơ, các dòng cài đặt và (bệnh nhân) đồng ý nghiên cứu, tách bằng đường kẻ. */}
        <Divider />
        <View>
        <SettingRow icon="shield-checkmark-outline" title="Điều khoản và quyền riêng tư" value={me.termsAcceptedAt ? `Đã đồng ý ${fmtDate(localDay(me.termsAcceptedAt))}` : 'Chưa đồng ý bản mới'} onPress={() => router.push('/terms')} />
        {me.role === 'patient' && <SettingRow icon="help-circle-outline" title="Hướng dẫn sử dụng" onPress={() => router.push({ pathname: '/onboarding', params: { review: '1' } })} />}
        {me.role === 'admin' && <SettingRow icon="help-circle-outline" title="Hướng dẫn và giải thích" onPress={() => router.push('/help')} />}
        <SettingRow icon="document-text-outline" title="Căn cứ pháp lý" onPress={() => router.push('/compliance')} last />
        </View>
      {me.role === 'patient' && <>
        <Divider />
        <SwitchRow label="Dùng ảnh cho nghiên cứu" detail={data.patients.find(p => p.id === me.patientId)?.researchConsent ? 'Đang cho phép' : 'Không cho phép'} value={!!data.patients.find(p => p.id === me.patientId)?.researchConsent} onChange={async (v: boolean) => { try { await setResearchConsent(v); } catch (e) { notify('Chưa lưu được', e instanceof Error ? e.message : String(e)); } }} />
        <Disclosure title="Điều gì được chia sẻ?">
          <Muted>Bạn có thể chọn chia sẻ ảnh. Chỉ những ảnh đã được bác sĩ kiểm tra và loại bỏ thông tin nhận dạng mới được chia sẻ.</Muted>
          <Muted>Khi bạn rút lại sự đồng ý, ứng dụng sẽ ngừng chia sẻ ảnh mới. Các tệp đã tải không tự động được thu hồi.</Muted>
        </Disclosure>
      </>}
      </Card>

      {/* Khôi phục xóa dữ liệu của mọi vai trò trên máy, nên chỉ quản trị kỹ thuật được thấy. */}
      {me?.role === 'admin' && <Card>
        <Text style={{ fontWeight: '700', color: C.text }}>Bản trình diễn</Text>
        <Muted>Dữ liệu chỉ lưu trên thiết bị này. Ứng dụng không đồng bộ với máy chủ.</Muted>
        <Button
          label="Khôi phục dữ liệu mô phỏng"
          variant="secondary"
          icon="refresh"
          onPress={() => confirmDanger('Khôi phục dữ liệu', 'Mọi thay đổi trong bản demo sẽ mất.', resetDemo, 'Khôi phục')}
        />
      </Card>}

      <Button
        label="Đăng xuất"
        variant="danger"
        icon="log-out-outline"
        onPress={() => {
          logout();
          router.replace('/');
        }}
      />
    </Screen>
  );
}

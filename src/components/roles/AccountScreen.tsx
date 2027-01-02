import { AppIcon } from '@/components/base/AppIcon';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { DialogActions } from '@/components/base/DialogHost';
import { useDraftLogoutWarning } from '@/components/server/ServerDrafts';
import { Sheet } from '@/components/base/Sheet';
import { FlatRows } from '@/components/base/Lead';
import { Text } from '@/components/base/Text';
import {
  Button,
  Card,
  Chip,
  Disclosure,
  Header,
  InfoRow,
  Muted,
  Notice,
  Screen,
  SwitchRow,
  type IconName,
  ListCard,
} from '@/components/base/ui';
import { adminTasks } from '@/lib/roles/adminTasks';
import { ROLE_LABEL } from '@/lib/roles/adminView';
import { localDay } from '@/lib/plan/course';
import { confirmDanger, notify } from '@/lib/dialog';
import { doctorTasks } from '@/lib/roles/doctorTasks';
import { fmtDate } from '@/lib/format';
import { patientTasks } from '@/lib/patient/patientTasks';
import { capturePulse, useStore } from '@/lib/store';
import { APP_NAME, features } from '@/lib/variant';
import { C, size, space, T } from '@/theme';

function Row({
  icon,
  title,
  value,
  onPress,
  last,
}: {
  icon: IconName;
  title: string;
  value?: string;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={value ? `${title}, ${value}` : title}
      style={({ pressed }) => ({
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        paddingVertical: space.s,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: C.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <AppIcon name={icon} size={size.icon.row} color={C.primary} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '600' }}>{title}</Text>
        {value ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{value}</Text> : null}
      </View>
      {onPress ? <AppIcon name="chevron-forward" size={20} color={C.textFaint} /> : null}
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
  const [pulseOn, setPulseOn] = useState(true);
  useEffect(() => void capturePulse.read().then(setPulseOn), []);
  if (!me) return null;
  const doctor = me.role === 'doctor';
  const total = doctor
    ? doctorTasks(data, me.id).total
    : me.role === 'admin'
      ? adminTasks(data).total
      : patientTasks(data, me.patientId).total;
  // Phần đang thử nghiệm, để trong "Thông tin ứng dụng". Đang dùng máy chủ thì luôn có lối vào.
  const serverRow = (doctor || me.role === 'patient') && features.demoData;
  const own = me.role === 'patient' ? data.patients.find((p) => p.id === me.patientId) : undefined;
  const consent = !!own?.researchConsent;
  const setConsent = async (v: boolean) => {
    try {
      await setResearchConsent(v);
    } catch (e) {
      notify('Chưa lưu được', e instanceof Error ? e.message : String(e));
    }
  };
  const admin = me.role === 'admin' ? adminTasks(data) : null;
  // Bản trình diễn không hiện tên bác sĩ.
  const named = !doctor || !features.demoData || !!server;
  const alerts = admin ? admin.faults.length + admin.reports.length : 0;
  const mine = doctor ? 'việc cần xử lý' : me.role === 'admin' ? 'việc đang chờ' : 'việc cần làm';
  return (
    <Screen rememberScroll="settings" header={<Header back title="Cài đặt" help={doctor ? undefined : 'storage'} />}>
      <Card style={{ gap: space.s }}>
        <Text style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>
          {named ? me.name : ROLE_LABEL[me.role]}
        </Text>
        {(named || !doctor) && (
          <Text style={{ color: C.textBody, fontSize: T.small }}>
            {[named && ROLE_LABEL[me.role], own?.code, !doctor && `@${me.username}`].filter(Boolean).join(' · ')}
          </Text>
        )}
        {me.role === 'admin' && !server && (
          <InfoRow
            label="Quyền truy cập dữ liệu nghiên cứu"
            value={
              <Chip label={me.researchAccess ? 'Đã cấp' : 'Chưa cấp'} tone={me.researchAccess ? 'green' : 'gray'} />
            }
          />
        )}
        <Muted>
          {server
            ? `Hồ sơ lưu trên máy chủ ${server.url}, không lưu trên điện thoại này.`
            : 'Dữ liệu chỉ lưu trên điện thoại này, không gửi đi nơi khác.'}
        </Muted>
      </Card>
      <FlatRows>
        <Row
          last
          icon={doctor ? 'checkbox-outline' : 'notifications-outline'}
          title={doctor ? 'Việc cần làm' : 'Thông báo'}
          value={
            [total ? `${total} ${mine}` : '', alerts ? `${alerts} cảnh báo để theo dõi` : '']
              .filter(Boolean)
              .join(', ') || `Không có ${mine}`
          }
          onPress={() => router.push('/notifications')}
        />
        <Row last icon="help-circle-outline" title="Hướng dẫn" onPress={() => router.push('/help')} />
        {me.role === 'patient' && (
          <Row
            last
            icon="play-circle-outline"
            title="Bắt đầu sử dụng"
            onPress={() => router.push({ pathname: '/onboarding', params: { review: '1' } })}
          />
        )}
        {doctor && !server && (
          <Row
            last
            icon="chatbox-ellipses-outline"
            title="Góp ý ứng dụng"
            onPress={() => router.push('/experience-survey')}
          />
        )}
        {doctor && !server && (
          <Row last icon="criteria-survey" title="Khảo sát tiêu chí" onPress={() => router.push('/criteria-survey')} />
        )}
      </FlatRows>
      <ListCard>
        {doctor && (
          <SwitchRow
            label="Rung khi chụp ảnh"
            detail="Báo lúc bấm được và lúc đã có ảnh"
            value={pulseOn}
            onChange={(next) => {
              setPulseOn(next);
              capturePulse.write(next).catch(() => undefined);
            }}
          />
        )}
        {own && (
          <View testID="dong-y-nghien-cuu">
            <SwitchRow
              label="Dùng ảnh cho nghiên cứu"
              detail={consent ? 'Đang cho phép' : 'Không cho phép'}
              value={consent}
              onChange={setConsent}
            />
            <Disclosure title="Ảnh được dùng như thế nào?">
              <Muted>Chỉ dùng ảnh bác sĩ đã kiểm tra và đã bỏ thông tin nhận dạng.</Muted>
              <Muted>
                Khi bạn tắt lựa chọn này, ứng dụng ngừng dùng ảnh mới. Tệp đã tải trước đó không thu hồi được.
              </Muted>
            </Disclosure>
          </View>
        )}
        <View testID="cai-dat-thong-tin">
          <Disclosure
            icon="information-circle-outline"
            title="Thông tin ứng dụng"
            summary={`${APP_NAME} ${Constants.expoConfig?.version ?? ''}`}
          >
            <InfoRow label="Ngôn ngữ" value="Tiếng Việt" />
            <InfoRow label="Giao diện" value={doctor ? 'Sáng, trừ buồng chụp' : 'Sáng'} />
            <InfoRow label="Thông báo trong ứng dụng" value="Luôn bật" />
            <Row
              icon="shield-checkmark-outline"
              title="Điều khoản sử dụng"
              value={
                !doctor && me.termsAcceptedAt ? `Đã đồng ý ngày ${fmtDate(localDay(me.termsAcceptedAt))}` : undefined
              }
              onPress={() => router.push('/terms')}
            />
            <Row
              icon="document-text-outline"
              title="Căn cứ pháp lý"
              onPress={() => router.push('/compliance')}
              last={!serverRow}
            />
            {serverRow && (
              <Row
                last
                icon="cloud-outline"
                title="Máy chủ"
                value={server ? 'Phác đồ, máy, báo cáo' : 'Hồ sơ trên máy chủ, tách khỏi điện thoại này'}
                onPress={() => router.push('/server')}
              />
            )}
          </Disclosure>
        </View>
        {/* Khôi phục xóa dữ liệu của mọi vai trò trên máy: chỉ quản trị viên thấy, nằm trong mục thu gọn, tách khỏi nút Đăng xuất. */}
        {me.role === 'admin' && (
          <View testID="du-lieu-trinh-dien">
            <Disclosure icon="server-outline" title="Dữ liệu trình diễn" summary="Khôi phục dữ liệu mô phỏng ban đầu">
              <Muted>Xóa mọi thay đổi của cả ba vai trò trên điện thoại này. Không thể hoàn tác.</Muted>
              <Button
                label="Khôi phục dữ liệu mô phỏng"
                variant="danger"
                icon="refresh"
                onPress={() =>
                  confirmDanger(
                    'Khôi phục dữ liệu mô phỏng?',
                    'Mọi thay đổi của bác sĩ, bệnh nhân và quản trị viên trên điện thoại này sẽ bị xóa. Thao tác này không thể hoàn tác.',
                    resetDemo,
                    'Khôi phục',
                  )
                }
              />
              <View style={{ height: space.s }} />
            </Disclosure>
          </View>
        )}
      </ListCard>
      <Button label="Đăng xuất" variant="danger" icon="log-out-outline" onPress={() => setAskLogout(true)} />
      {/* Cài đặt nay có thanh dưới (cao hơn TAB_BAR_HEIGHT khi nhãn hai dòng); chừa thêm để nút Đăng xuất không nằm sát dưới thanh. */}
      <View style={{ height: 12 }} />
      <Sheet centered visible={askLogout} title="Đăng xuất?" onClose={() => setAskLogout(false)} testID="hoi-dang-xuat">
        {logoutWarning && <Notice tone="amber">{logoutWarning}</Notice>}
        <Muted>{server ? 'Hồ sơ vẫn ở trên máy chủ.' : 'Dữ liệu vẫn được lưu trên điện thoại này.'}</Muted>
        <DialogActions
          ok="Đăng xuất"
          cancel="Hủy"
          danger
          onCancel={() => setAskLogout(false)}
          onOk={() => {
            setAskLogout(false);
            logout();
            router.replace('/');
          }}
        />
        {doctor && !server && (
          <Button
            variant="ghost"
            label="Góp ý về trải nghiệm sử dụng"
            onPress={() => {
              setAskLogout(false);
              router.push('/experience-survey');
            }}
          />
        )}
      </Sheet>
    </Screen>
  );
}

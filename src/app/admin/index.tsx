import { router } from 'expo-router';
import { View } from 'react-native';

import { useActivityDay } from '@/components/ActivityHeading';
import { NoAccess } from '@/components/Guard';
import { HomeAlert, HomeBar, HomeTiles, type HomeTile } from '@/components/HomeShell';
import { TabActions } from '@/components/TabActions';
import { Card, LinkRow, ListCard, Muted, Screen, Section, StatGrid } from '@/components/ui';
import { recordMoment } from '@/lib/activityGroups';
import { adminTasks } from '@/lib/adminTasks';
import { recentAdminActivity } from '@/lib/adminView';
import { DEVICE_EVENT_LABEL } from '@/lib/deviceState';
import { eligibleImages } from '@/lib/imageLabel';
import { useStore } from '@/lib/store';
import { space } from '@/theme';

// Bốn chức năng có tab riêng và hai chức năng chỉ mở từ Trang chủ.
const TILES: HomeTile[] = [
  { key: 'accounts', title: 'Tài khoản', icon: 'people-outline', href: '/admin/accounts' },
  { key: 'devices', title: 'Thiết bị', icon: 'plasma-device', href: '/admin/devices' },
  { key: 'criteria', title: 'Tiêu chí đánh giá', icon: 'assessment-list', href: '/admin-criteria' },
  { key: 'survey', title: 'Khảo sát và góp ý', icon: 'chatbox-ellipses-outline', href: '/admin-survey' },
  { key: 'dataset', title: 'Dữ liệu', icon: 'layers-outline', href: '/admin/dataset' },
  { key: 'logs', title: 'Lỗi đồng bộ', icon: 'warning-outline', href: '/admin/logs' },
];

/**
 * Trang chủ quản trị. Thứ tự: cảnh báo cần xử lý, việc đang chờ, số liệu chính, nhóm chức năng quản lý, hoạt động gần đây.
 * Chỉ hiện mã hồ sơ và số đếm, không có dữ liệu lâm sàng.
 */
export default function AdminHome() {
  const { data, me } = useStore();
  const today = useActivityDay();
  if (!me || me.role !== 'admin') return <NoAccess />;
  const t = adminTasks(data);
  const recent = recentAdminActivity(data, 5);
  const devices = data.devices.length;
  return (
    <Screen rememberScroll="home" header={<HomeBar subtitle={me.name} right={
      <TabActions title="Khác" testID="menu-trang-chu" label="Thao tác khác trên Trang chủ" items={[
        { label: 'Hướng dẫn sử dụng', icon: 'help-circle-outline', onPress: () => router.push('/help'), testID: 'menu-huong-dan' },
        { label: 'Chẩn đoán kết nối', icon: 'pulse-outline', onPress: () => router.push('/device-diagnostics'), testID: 'menu-chan-doan' },
        { label: 'Cài đặt', icon: 'settings-outline', onPress: () => router.navigate('/admin/account'), testID: 'menu-cai-dat' },
      ]} />} />}>
      {t.errors.length + t.faults.length + t.reports.length > 0 && <View style={{ gap: space.s }} testID="canh-bao">
        {t.errors.length > 0 && <HomeAlert tone="red" icon="cloud-offline-outline" testID="canh-bao-dong-bo" text={`${t.errors.length} lỗi đồng bộ chưa xử lý`} onPress={() => router.navigate('/admin/logs')} />}
        {t.faults.length > 0 && <HomeAlert tone="red" icon="plasma-device" testID="canh-bao-may" text={`${t.faults.length} máy đang báo lỗi`}
          onPress={() => router.navigate({ pathname: '/admin/devices', params: { loc: 'fault', request: String(Date.now()) } })} />}
        {t.reports.length > 0 && <HomeAlert testID="canh-bao-su-co" text={`${t.reports.length} sự cố máy do bệnh nhân báo`} onPress={() => router.push('/notifications')} />}
      </View>}

      <Section title="Việc đang chờ" testID="viec-dang-cho">
        {t.pending.length + t.unassigned.length === 0 ? <Card><Muted>Không có việc đang chờ.</Muted></Card> : <ListCard>
          {t.pending.length > 0 && <LinkRow testID="cho-duyet" icon="person-add-outline" tone="amber" title={`${t.pending.length} tài khoản chờ duyệt`} sub="Kiểm tra và duyệt đăng ký"
            onPress={() => router.navigate({ pathname: '/admin/accounts', params: { loc: 'pending', request: String(Date.now()) } })} />}
          {t.unassigned.length > 0 && <LinkRow testID="cho-phan-cong" icon="people-outline" tone="amber" title={`${t.unassigned.length} hồ sơ chưa có bác sĩ`} sub="Phân công bác sĩ phụ trách"
            onPress={() => router.navigate({ pathname: '/admin/accounts', params: { loc: 'assign', request: String(Date.now()) } })} />}
        </ListCard>}
      </Section>

      <Section title="Tổng quan" testID="tong-quan">
        <StatGrid items={[
          { label: 'Tài khoản', value: data.accounts.length },
          { label: 'Hồ sơ bệnh nhân', value: data.patients.filter((p) => !p.archivedAt).length },
          { label: 'Máy đang giao', value: `${data.devices.filter((d) => d.patientId).length}/${devices}` },
          { label: 'Ảnh đủ điều kiện xuất', value: eligibleImages(data).length },
        ]} />
      </Section>

      <Section title="Quản lý"><HomeTiles tiles={TILES} /></Section>

      {recent.length > 0 && <Section title="Hoạt động gần đây" testID="hoat-dong-gan-day">
        <ListCard>
          {recent.map((r) => {
            const code = data.devices.find((d) => d.id === r.deviceId)?.code;
            const title = r.kind === 'sync' ? 'Lỗi đồng bộ' : DEVICE_EVENT_LABEL[r.kind];
            const id = r.key.slice(2);
            return <LinkRow key={r.key} icon={r.kind === 'sync' ? 'cloud-offline-outline' : 'plasma-device'} tone="gray" title={[code, title].filter(Boolean).join(' · ')} sub={recordMoment(r.at, today)}
              onPress={() => r.kind === 'sync' ? router.push({ pathname: '/admin-log/[id]', params: { id } }) : router.push({ pathname: '/devices/[id]', params: { id: r.deviceId! } })} />;
          })}
        </ListCard>
      </Section>}
    </Screen>
  );
}

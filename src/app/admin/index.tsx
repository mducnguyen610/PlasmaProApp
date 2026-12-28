import { router } from 'expo-router';
import { View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { NoAccess } from '@/components/roles/Guard';
import { HomeBar } from '@/components/roles/HomeShell';
import { FlatRow, FlatRows, LeadBlock } from '@/components/base/Lead';
import { TabActions } from '@/components/base/TabActions';
import { LinkRow, ListCard, Screen, Section } from '@/components/base/ui';
import { recordMoment } from '@/lib/roles/activityGroups';
import { adminTasks } from '@/lib/roles/adminTasks';
import { recentAdminActivity } from '@/lib/roles/adminView';
import { DEVICE_EVENT_LABEL } from '@/lib/equipment/deviceState';
import { eligibleImages } from '@/lib/images/imageLabel';
import { useStore } from '@/lib/store';
import { space } from '@/theme';

const openFaults = () =>
  router.navigate({ pathname: '/admin/devices', params: { loc: 'fault', request: String(Date.now()) } });

/**
 * Màn Hôm nay của quản trị. Thứ tự: cảnh báo cần xử lý, việc đang chờ, số liệu và chức năng quản lý thành dòng phẳng, hoạt động gần đây.
 * Chỉ hiện mã hồ sơ và số đếm, không có dữ liệu lâm sàng.
 */
export default function AdminHome() {
  const { data, me } = useStore();
  const today = useActivityDay();
  if (!me || me.role !== 'admin') return <NoAccess />;
  const t = adminTasks(data);
  const recent = recentAdminActivity(data, 3);
  const [urgent, ...others] = [
    ...(t.errors.length
      ? [
          {
            testID: 'canh-bao-dong-bo',
            icon: 'cloud-offline-outline' as const,
            title: `${t.errors.length} lỗi đồng bộ chưa xử lý`,
            onPress: () => router.navigate('/admin/logs'),
          },
        ]
      : []),
    ...(t.faults.length
      ? [
          {
            testID: 'canh-bao-may',
            icon: 'plasma-device' as const,
            title: `${t.faults.length} máy đang báo lỗi`,
            onPress: openFaults,
          },
        ]
      : []),
    ...(t.reports.length
      ? [
          {
            testID: 'canh-bao-su-co',
            icon: 'warning-outline' as const,
            title: `${t.reports.length} sự cố máy do bệnh nhân báo`,
            onPress: () => router.push('/notifications'),
          },
        ]
      : []),
  ];
  return (
    <Screen
      rememberScroll="home"
      header={
        <HomeBar
          subtitle={me.name}
          right={
            <TabActions
              title="Khác"
              testID="menu-trang-chu"
              label="Thao tác khác trên màn Hôm nay"
              items={[
                {
                  label: 'Hướng dẫn',
                  icon: 'help-circle-outline',
                  onPress: () => router.push('/help'),
                  testID: 'menu-huong-dan',
                },
                {
                  label: 'Kiểm tra kết nối',
                  icon: 'pulse-outline',
                  onPress: () => router.push('/device-diagnostics'),
                  testID: 'menu-chan-doan',
                },
                {
                  label: 'Cài đặt',
                  icon: 'settings-outline',
                  onPress: () => router.navigate('/admin/account'),
                  testID: 'menu-cai-dat',
                },
              ]}
            />
          }
        />
      }
    >
      {urgent && (
        <View testID="canh-bao" style={{ gap: space.s }}>
          <LeadBlock
            tone={urgent.icon === 'plasma-device' ? 'danger' : 'attention'}
            icon={urgent.icon}
            eyebrow="Cần xử lý"
            title={urgent.title}
            testID={urgent.testID}
            onPress={urgent.onPress}
          />
          {others.length > 0 && (
            <FlatRows>
              {others.map((x) => (
                <FlatRow key={x.testID} testID={x.testID} icon={x.icon} title={x.title} onPress={x.onPress} />
              ))}
            </FlatRows>
          )}
        </View>
      )}

      {t.pending.length + t.unassigned.length > 0 && (
        <Section title="Việc đang chờ" testID="viec-dang-cho">
          <ListCard>
            {t.pending.length > 0 && (
              <LinkRow
                testID="cho-duyet"
                icon="person-add-outline"
                tone="amber"
                title={`${t.pending.length} tài khoản chờ duyệt`}
                onPress={() =>
                  router.navigate({
                    pathname: '/admin/accounts',
                    params: { loc: 'pending', request: String(Date.now()) },
                  })
                }
              />
            )}
            {t.unassigned.length > 0 && (
              <LinkRow
                testID="cho-phan-cong"
                icon="people-outline"
                tone="amber"
                title={`${t.unassigned.length} hồ sơ chưa có bác sĩ`}
                onPress={() =>
                  router.navigate({
                    pathname: '/admin/accounts',
                    params: { loc: 'assign', request: String(Date.now()) },
                  })
                }
              />
            )}
          </ListCard>
        </Section>
      )}

      <FlatRows testID="tong-quan">
        <FlatRow title="Tài khoản" value={String(data.accounts.length)} />
        <FlatRow title="Hồ sơ bệnh nhân" value={String(data.patients.filter((p) => !p.archivedAt).length)} />
        <FlatRow
          title="Máy đang giao"
          value={`${data.devices.filter((d) => d.patientId).length}/${data.devices.length}`}
        />
        <FlatRow title="Ảnh đủ điều kiện xuất" value={String(eligibleImages(data).length)} />
        <FlatRow
          testID="o-criteria"
          icon="assessment-list"
          title="Tiêu chí đánh giá"
          onPress={() => router.push('/admin-criteria')}
        />
        <FlatRow
          testID="o-survey"
          icon="chatbox-ellipses-outline"
          title="Khảo sát và góp ý"
          onPress={() => router.push('/admin-survey')}
        />
      </FlatRows>

      {recent.length > 0 && (
        <Section title="Hoạt động gần đây" testID="hoat-dong-gan-day">
          <ListCard>
            {recent.map((r) => {
              const code = data.devices.find((d) => d.id === r.deviceId)?.code;
              const title = r.kind === 'sync' ? 'Lỗi đồng bộ' : DEVICE_EVENT_LABEL[r.kind];
              const id = r.key.slice(2);
              return (
                <LinkRow
                  key={r.key}
                  icon={r.kind === 'sync' ? 'cloud-offline-outline' : 'plasma-device'}
                  tone="gray"
                  title={[code, title].filter(Boolean).join(' · ')}
                  sub={recordMoment(r.at, today)}
                  onPress={() =>
                    r.kind === 'sync'
                      ? router.push({ pathname: '/admin-log/[id]', params: { id } })
                      : router.push({ pathname: '/devices/[id]', params: { id: r.deviceId! } })
                  }
                />
              );
            })}
          </ListCard>
        </Section>
      )}
    </Screen>
  );
}

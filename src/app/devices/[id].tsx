import { doctorReportText } from '@/lib/assessment/reportView';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DeviceForm } from '@/components/equipment/DeviceForm';
import { DeviceView, type DeviceTab } from '@/components/equipment/DeviceView';
import { NoAccess } from '@/components/roles/Guard';
import { MoreMenu } from '@/components/base/MoreMenu';
import { Card, Header, InfoRow, Screen, SectionTitle, Segmented } from '@/components/base/ui';
import { reportsVisibleTo } from '@/lib/access';
import { fmtDateTime } from '@/lib/format';
import { useLookups, useStore } from '@/lib/store';

// BS07 – Lịch sử thiết bị: phiên sử dụng, thời gian, thông số thiết bị cung cấp.
export default function DeviceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tab, setTab] = useState<DeviceTab>('overview');
  const [edit, setEdit] = useState(false);
  const { me, data } = useStore();
  const { device, patient } = useLookups();
  const d = device(id);
  const owner = patient(d?.patientId);
  // Giai đoạn B (CN4 D1): bác sĩ xem danh sách và trạng thái mọi máy (máy đã thu hồi không còn gắn bệnh nhân nào để khử khuẩn).
  // Thao tác vẫn do store kiểm: máy đang giao chỉ bác sĩ phụ trách bệnh nhân giữ máy.
  if (!d) return <NoAccess notFound />;
  if (!me || (me.role === 'patient' && me.patientId !== owner?.id)) return <NoAccess />;
  // Bệnh nhân xem máy của mình ở tab Thiết bị; đường dẫn này không mở thêm thông tin.
  if (me.role === 'patient') return <Redirect href="/patient/device" />;
  const doctor = me.role === 'doctor';
  return (
    <Screen
      rememberScroll={d.id + tab}
      header={
        <Header
          back
          title={d.code}
          subtitle="Máy plasma"
          help="deviceLog"
          rightInline={!doctor}
          right={
            doctor ? undefined : (
              <MoreMenu
                title="Máy"
                label="Thao tác khác với máy"
                testID="menu-may"
                items={[
                  {
                    label: 'Sửa thông tin máy',
                    icon: 'create-outline',
                    testID: 'sua-may',
                    onPress: () => setEdit(true),
                  },
                ]}
              />
            )
          }
        />
      }
    >
      {doctor ? (
        <Segmented<DeviceTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: 'Tổng quan' },
            { value: 'log', label: 'Nhật ký' },
          ]}
        />
      ) : (
        <Segmented<DeviceTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: 'Tổng quan' },
            { value: 'care', label: 'Bảo trì' },
            { value: 'log', label: 'Nhật ký' },
          ]}
        />
      )}
      {/* FR15: báo cáo sự cố thiết bị của người đang giữ máy; quản trị và bác sĩ phụ trách thấy, bác sĩ khác không thấy. */}
      {tab === 'overview' &&
        (() => {
          // Theo mã máy lưu lúc báo, không theo người đang giữ máy (máy giao lại không kéo theo báo cáo của người trước).
          const list = reportsVisibleTo(me, data)
            .filter((r) => r.kind === 'device' && r.deviceId === d.id)
            .sort((a, b) => Number(!!a.handled) - Number(!!b.handled) || b.date.localeCompare(a.date));
          if (!list.length) return null;
          return (
            <>
              <SectionTitle icon="warning-outline">Báo cáo sự cố máy</SectionTitle>
              <Card flat>
                {list.map((r) => (
                  <InfoRow
                    key={r.id}
                    stack
                    label={`${fmtDateTime(r.date)}${r.handled ? ' · Đã xử lý' : ' · Chưa xử lý'}`}
                    value={`${doctor ? doctorReportText(r, data.wounds) : r.content}${owner && r.patientId !== owner.id ? ' (người giữ máy trước)' : ''}`}
                  />
                ))}
              </Card>
            </>
          );
        })()}
      <DeviceView key={d.id} device={d} level={doctor ? 'doctor' : 'tech'} tab={tab} />
      {!doctor && <DeviceForm visible={edit} device={d} onClose={() => setEdit(false)} />}
    </Screen>
  );
}

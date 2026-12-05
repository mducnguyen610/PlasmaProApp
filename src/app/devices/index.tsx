import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useState } from 'react';

import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Chip, Choices, Header, IconBadge, ListCard, Muted, Notice, Screen } from '@/components/ui';
import { DEVICE_STATUS, deviceStatus, type DeviceStatus } from '@/lib/deviceState';
import { fmtDateTime } from '@/lib/format';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, T } from '@/theme';

/**
 * Giai đoạn B (CN4 D1, D9): bác sĩ xem danh sách máy và trạng thái (Sẵn sàng, Đang giao, Lỗi hoặc bảo trì).
 * Máy báo lỗi lên đầu, có biểu tượng cảnh báo. Chạm một máy để xem lịch sử, khử khuẩn hoặc ghi xử lý lỗi.
 * Bác sĩ không kết nối, không điều khiển máy (D6). Danh mục máy do quản trị thêm, sửa.
 */
type Filter = 'all' | DeviceStatus;
const ORDER: Record<DeviceStatus, number> = { fault: 0, maintenance: 1, ready: 2, in_use: 3 };

export default function DoctorDevices({ tab }: { tab?: boolean } = {}) {
  const { data, me } = useStore();
  const { patient } = useLookups();
  // 05/12/2026: menu Trang chủ "Máy báo lỗi" mở màn này với bộ lọc Lỗi (loc=fault).
  const { loc } = useLocalSearchParams<{ loc?: string }>();
  const [filter, setFilter] = useState<Filter>(loc === 'fault' ? 'fault' : 'all');
  // Màn tab vẫn giữ trạng thái khi mở lại; tham số đổi thì áp lại bộ lọc (cập nhật trong lúc dựng, không dùng effect).
  const [prevLoc, setPrevLoc] = useState(loc);
  if (loc !== prevLoc) { setPrevLoc(loc); if (loc === 'fault') setFilter('fault'); }
  if (me?.role !== 'doctor') return <NoAccess />;
  const list = [...data.devices].sort((a, b) => ORDER[deviceStatus(a)] - ORDER[deviceStatus(b)] || a.code.localeCompare(b.code));
  const count = (s: DeviceStatus) => list.filter((d) => deviceStatus(d) === s).length;
  const shown = filter === 'all' ? list : list.filter((d) => deviceStatus(d) === filter);
  const faults = count('fault');
  return (
    <Screen header={<Header back={!tab} home={tab ? '/doctor' : undefined} title="Thiết bị" />}>
      {/* Logic chốt 25/11 (D5): không ghi mã lỗi, chỉ trạng thái Lỗi và mô tả. */}
      {faults > 0 && <Notice tone="red" icon="warning-outline">{`${faults} máy đang báo lỗi.`}</Notice>}
      {/* 02/12/2026 (tối ưu 22 màn, màn 20): bộ lọc một hàng cuộn ngang thay vì ba hàng; ô đang chọn nền xanh đặc. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
      <Choices value={filter} onChange={setFilter} options={[
        { value: 'all', label: `Tất cả (${list.length})` },
        { value: 'ready', label: `Sẵn sàng (${count('ready')})` },
        { value: 'in_use', label: `Đang giao (${count('in_use')})` },
        { value: 'maintenance', label: `Chờ khử khuẩn (${count('maintenance')})` },
        { value: 'fault', label: `Lỗi (${faults})` },
      ]} />
      </ScrollView>
      {shown.length === 0 ? <Muted>Không có máy ở trạng thái này.</Muted> : (
        <ListCard>
          {shown.map((d) => {
            const st = deviceStatus(d);
            const owner = patient(d.patientId);
            // 30/11/2026: mã máy là dòng chính, trạng thái là nhãn bên phải (ánh xạ DEVICE_STATUS có sẵn); sê-ri và người đang giữ là dòng phụ.
            return (
              <Pressable key={d.id} testID={`may-${d.code}`} onPress={() => router.push({ pathname: '/devices/[id]', params: { id: d.id } })} accessibilityRole="button"
                accessibilityLabel={`${d.code}, ${DEVICE_STATUS[st].label}${d.serial ? `, sê-ri ${d.serial}` : ''}${owner ? `, đang giữ ${owner.code}` : ''}`}
                style={({ pressed }) => ({ minHeight: 56, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.7 : 1 })}>
                <IconBadge icon={st === 'fault' ? 'warning-outline' : 'plug-zap'} tone={DEVICE_STATUS[st].tone} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Text style={[{ flexShrink: 1, color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{d.code}</Text>
                    <Chip label={DEVICE_STATUS[st].label} tone={DEVICE_STATUS[st].tone} />
                  </View>
                  {/* Một dòng phụ: người đang giữ (nếu có) rồi sê-ri, chữ nhạt hơn mã máy và trạng thái. */}
                  {/* Người giữ và số sê-ri là hai mục riêng: khi hẹp, xuống dòng giữa hai mục, không cắt giữa số sê-ri. */}
                  {owner || d.serial ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }}>
                    {owner ? <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`Bệnh nhân đang giữ máy: ${owner.code}`}</Text> : null}
                    {d.serial ? <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`Sê-ri ${d.serial}`}</Text> : null}
                  </View> : null}
                  {d.fault ? <Text style={[{ color: C.red, fontSize: T.small }, numeric]}>{`Lỗi lúc ${fmtDateTime(d.fault.at)}`}</Text> : null}
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
              </Pressable>
            );
          })}
        </ListCard>
      )}
    </Screen>
  );
}

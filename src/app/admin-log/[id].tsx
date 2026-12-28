import { notify, success } from '@/lib/dialog';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { NoAccess } from '@/components/roles/Guard';
import { Button, Card, Chip, Header, InfoRow, LinkRow, ListCard, Muted, Screen, Section } from '@/components/base/ui';
import { recordMoment } from '@/lib/roles/activityGroups';
import { useStore } from '@/lib/store';
import { Text } from '@/components/base/Text';
import { C, T } from '@/theme';

// Q04b Chi tiết một bản ghi lỗi (Stage 6). Chỉ đọc; thao tác duy nhất là "Đánh dấu đã xử lý" như ở danh sách Q04.
export default function AdminLogDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me, resolveSyncError } = useStore();
  const today = useActivityDay();
  if (!me || me.role !== 'admin') return <NoAccess />;
  const e = data.syncErrors.find((x) => x.id === id);
  if (!e) return <NoAccess notFound />;
  const dev = data.devices.find((d) => d.id === e.deviceId);
  const resolve = async () => {
    try {
      await resolveSyncError(e.id);
    } catch (x) {
      notify('Chưa đánh dấu được', x instanceof Error ? x.message : String(x));
      return;
    }
    success('Đã đánh dấu đã xử lý');
  };
  return (
    <Screen
      header={<Header back help="logs" title="Chi tiết lỗi" subtitle={dev?.code} />}
      footer={
        !e.resolved ? <Button label="Đánh dấu đã xử lý" icon="checkmark-done-outline" onPress={resolve} /> : undefined
      }
    >
      <Card testID={`chi-tiet-loi-${e.id}`}>
        <View style={{ flexDirection: 'row' }}>
          <Chip
            label={e.resolved ? 'Đã xử lý' : 'Chưa xử lý'}
            tone={e.resolved ? 'green' : 'red'}
            icon={e.resolved ? 'checkmark-circle-outline' : 'alert-circle-outline'}
          />
        </View>
        <Text selectable style={{ color: C.text, fontWeight: '700', fontSize: T.titleM, lineHeight: 26 }}>
          {e.message}
        </Text>
        <InfoRow label="Thời điểm" value={recordMoment(e.at, today)} />
        <InfoRow label="Máy" value={dev ? dev.code : 'Không rõ máy nào'} />
        <Muted>Lỗi vẫn được lưu lại sau khi xử lý.</Muted>
      </Card>
      {dev && (
        <Section title="Liên quan">
          <ListCard>
            <LinkRow
              testID="mo-thiet-bi"
              icon="plasma-device"
              tone="teal"
              title={dev.code}
              sub="Xem trạng thái và nhật ký máy"
              onPress={() => router.push({ pathname: '/devices/[id]', params: { id: dev.id } })}
            />
          </ListCard>
        </Section>
      )}
    </Screen>
  );
}

import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ActivityCard, ActivityHeading, useActivityDay } from '@/components/base/ActivityHeading';
import { AppIcon } from '@/components/base/AppIcon';
import { NoAccess } from '@/components/roles/Guard';
import { TabActions } from '@/components/base/TabActions';
import { Text } from '@/components/base/Text';
import { Chip, Empty, Header, LookupRow, Muted, Screen, SearchField, Segmented } from '@/components/base/ui';
import { activityTime, byPeriod, recordMoment } from '@/lib/roles/activityGroups';
import { useStore } from '@/lib/store';
import { C, size, space } from '@/theme';

type Part = 'open' | 'resolved';

/**
 * Lỗi đồng bộ (Q04): việc chưa xử lý đứng trước, việc đã xử lý ở thẻ riêng; chia nhóm thời gian như danh sách bên bác sĩ.
 * Bản ghi không xóa, không sửa được. Đánh dấu đã xử lý ở màn chi tiết, sau khi đã xem nội dung.
 */
export default function AdminLogs() {
  const { data, me } = useStore();
  const today = useActivityDay();
  const [part, setPart] = useState<Part>('open');
  const [query, setQuery] = useState('');
  if (me?.role !== 'admin') return <NoAccess />;
  const codeOf = (id?: string) => data.devices.find((d) => d.id === id)?.code;
  const open = data.syncErrors.filter((e) => !e.resolved).length;
  const q = query.trim().toLocaleLowerCase('vi');
  const rows = data.syncErrors
    .filter((e) => (part === 'open') === !e.resolved)
    .filter(
      (e) =>
        !q ||
        e.message.toLocaleLowerCase('vi').includes(q) ||
        !!codeOf(e.deviceId)?.toLocaleLowerCase('vi').includes(q),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Screen
      rememberScroll={`logs-${part}`}
      header={
        <Header
          title="Lỗi đồng bộ"
          rightInline
          right={
            <TabActions
              topic="logs"
              title="Lỗi đồng bộ"
              label="Thao tác khác trong mục Lỗi đồng bộ"
              testID="menu-loi"
              items={[
                {
                  label: 'Kiểm tra kết nối',
                  icon: 'pulse-outline',
                  testID: 'chan-doan-ket-noi',
                  onPress: () => router.push('/device-diagnostics'),
                },
              ]}
            />
          }
        />
      }
    >
      <Segmented<Part>
        value={part}
        onChange={setPart}
        options={[
          { value: 'open', label: `Chưa xử lý (${open})` },
          { value: 'resolved', label: `Đã xử lý (${data.syncErrors.length - open})` },
        ]}
      />
      <SearchField
        label="Tìm theo nội dung lỗi hoặc mã máy"
        placeholder="Tìm nội dung, mã máy"
        value={query}
        onChangeText={setQuery}
      />
      {!rows.length && (
        <Empty
          icon={q ? 'search' : 'checkmark-done-outline'}
          text={
            q
              ? 'Không tìm thấy lỗi phù hợp.'
              : part === 'open'
                ? 'Không còn lỗi chưa xử lý.'
                : 'Chưa có lỗi nào được đánh dấu đã xử lý.'
          }
        />
      )}
      {rows.length > 0 && (
        <View>
          {byPeriod(rows, (e) => activityTime(e.at), today).map((g, i) => (
            <View key={g.label}>
              <ActivityHeading label={g.label} count={g.items.length} first={i === 0} />
              <ActivityCard>
                {g.items.map((e) => {
                  const code = codeOf(e.deviceId);
                  const st = e.resolved ? 'Đã xử lý' : 'Chưa xử lý';
                  return (
                    <LookupRow
                      key={e.id}
                      testID={`loi-${e.id}`}
                      accessibilityLabel={[e.message, code, recordMoment(e.at, today), st, 'Mở chi tiết']
                        .filter(Boolean)
                        .join(', ')}
                      onPress={() => router.push({ pathname: '/admin-log/[id]', params: { id: e.id } })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
                        <AppIcon
                          name={e.resolved ? 'checkmark-circle-outline' : 'alert-circle-outline'}
                          size={size.icon.l}
                          color={e.resolved ? C.green : C.red}
                        />
                        <View style={{ flex: 1, gap: space.xs }}>
                          <Text style={{ color: C.text, fontWeight: '600' }}>{e.message}</Text>
                          <Muted>{[code, recordMoment(e.at, today)].filter(Boolean).join(' · ')}</Muted>
                          <View style={{ flexDirection: 'row' }}>
                            <Chip label={st} tone={e.resolved ? 'green' : 'red'} />
                          </View>
                        </View>
                      </View>
                    </LookupRow>
                  );
                })}
              </ActivityCard>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

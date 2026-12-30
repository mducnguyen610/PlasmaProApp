import { recordLabel } from '@/lib/patient/patientMatch';
import { AppIcon } from '@/components/base/AppIcon';
import { TabActions } from '@/components/base/TabActions';
import { ActivityCard } from '@/components/base/ActivityHeading';
import { SearchRow } from '@/components/base/SearchRow';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useIsFocused } from 'expo-router';
import { Linking, Platform, Pressable, View } from 'react-native';
import { useRef, useState, type ReactNode } from 'react';

import { DoctorQuickTabs } from '@/components/roles/DoctorQuickTabs';
import { ActiveFilters, FilterSheet, type FilterDef } from '@/components/base/Filters';
import type { MenuItem } from '@/components/base/MoreMenu';
import { Sheet } from '@/components/base/Sheet';
import { Text } from '@/components/base/Text';
import { Button, LookupRow, Empty, Header, Muted, Screen } from '@/components/base/ui';
import { DEVICE_STATUS, deviceMatches, deviceStatus, type DeviceStatus } from '@/lib/equipment/deviceState';
import { useCameraRevival } from '@/lib/capture/useCameraRevival';
import { fmtDateTime } from '@/lib/format';
import { useLookups, useStore } from '@/lib/store';
import type { Device } from '@/lib/types';
import { C, numeric, radius, size, space, T } from '@/theme';

type Filter = 'all' | DeviceStatus;
const order: DeviceStatus[] = ['fault', 'maintenance', 'ready', 'in_use'];
const open = (id: string) => router.push({ pathname: '/devices/[id]', params: { id } });

function ScanDevice({ devices, close, manual }: { manual: () => void; devices: Device[]; close: () => void }) {
  const [permission, ask] = useCameraPermissions();
  const [error, setError] = useState('');
  const locked = useRef(false);
  const focused = useIsFocused();
  const [ready, setReady] = useState(false);
  const revival = useCameraRevival(Platform.OS !== 'web' && focused && !error && !!permission?.granted, !ready, {
    onReopen: () => setReady(false),
    onDead: () => setError('Camera không phản hồi. Hãy thử lại, hoặc nhập mã máy hay số sê-ri.'),
  });
  const failed = () => setError('Không mở được camera. Có thể nhập mã máy hoặc số sê-ri.');
  return (
    <Sheet visible title="Quét mã máy" onClose={close}>
      {Platform.OS === 'web' ? (
        <Muted>Trên trình duyệt, hãy nhập mã máy hoặc số sê-ri vào ô tìm kiếm.</Muted>
      ) : error ? (
        <>
          <Muted>{error}</Muted>
          <Button
            label="Thử lại"
            onPress={() => {
              locked.current = false;
              revival.healthy();
              setReady(false);
              setError('');
            }}
          />
        </>
      ) : !permission?.granted ? (
        <>
          <Muted>Cho phép dùng camera để tìm máy theo mã máy hoặc số sê-ri.</Muted>
          {permission && (
            <Button
              label={permission.canAskAgain ? 'Cấp quyền camera' : 'Mở cài đặt'}
              onPress={() => void (permission.canAskAgain ? ask() : Linking.openSettings()).catch(failed)}
            />
          )}
        </>
      ) : (
        <>
          <Muted>Đưa một mã máy hoặc số sê-ri đã đăng ký vào khung.</Muted>
          {revival.mounted && (
            <CameraView
              style={{ width: '100%', aspectRatio: 1 }}
              facing="back"
              onCameraReady={() => {
                revival.healthy();
                setReady(true);
              }}
              onMountError={failed}
              onBarcodeScanned={({ data }) => {
                if (locked.current) return;
                locked.current = true;
                const hits = devices.filter((d) => deviceMatches(d, data, undefined, true));
                if (hits.length !== 1) {
                  setError(
                    hits.length
                      ? 'Có nhiều máy trùng mã. Hãy kiểm tra lại số sê-ri.'
                      : 'Không tìm thấy máy đã đăng ký với mã này.',
                  );
                  return;
                }
                close();
                open(hits[0].id);
              }}
            />
          )}
        </>
      )}
      <Button label="Nhập mã thủ công" variant="secondary" onPress={manual} />
    </Sheet>
  );
}

/**
 * Danh sách thiết bị dùng chung cho bác sĩ và quản trị viên: cùng ô tìm, bộ lọc, nhóm trạng thái và dòng máy.
 * Màn gọi kiểm quyền và truyền thao tác riêng của vai trò qua `actions`.
 */
export function DeviceList({
  tab,
  initial,
  actions,
  children,
}: {
  tab?: boolean;
  initial: 'fault' | 'all';
  actions?: MenuItem[];
  children?: ReactNode;
}) {
  const { data, me } = useStore();
  const admin = me?.role === 'admin';
  const { patient } = useLookups();
  const [filter, setFilter] = useState<Filter>(initial);
  const [query, setQuery] = useState('');
  const [sheet, setSheet] = useState(false);
  const search = useRef<import('react-native').TextInputInstance>(null);
  const [scan, setScan] = useState(false);
  const list = data.devices
    .filter((d) => deviceMatches(d, query, admin ? patient(d.patientId)?.code : undefined))
    .sort((a, b) => order.indexOf(deviceStatus(a)) - order.indexOf(deviceStatus(b)) || a.code.localeCompare(b.code));
  const [assignment, setAssignment] = useState('all');
  const assigned = list.filter((d) => admin || assignment === 'all' || !!d.patientId === (assignment === 'assigned'));
  const shown = filter === 'all' ? assigned : assigned.filter((d) => deviceStatus(d) === filter);
  const faults = data.devices.filter((d) => deviceStatus(d) === 'fault').length;
  const defs: FilterDef[] = [
    {
      key: 'status',
      label: 'Trạng thái máy',
      options: [
        { value: 'all', label: 'Tất cả (' + list.length + ')' },
        ...order.map((value) => ({
          value,
          short: DEVICE_STATUS[value].label,
          label: DEVICE_STATUS[value].label + ' (' + list.filter((d) => deviceStatus(d) === value).length + ')',
        })),
      ],
    },
  ];
  const show = (status: Filter) => {
    setQuery('');
    setAssignment('all');
    setFilter(status);
  };
  return (
    <Screen
      rememberScroll="devices"
      header={
        tab ? (
          <Header
            title="Máy plasma"
            rightInline
            right={
              <TabActions
                topic="devices"
                title="Máy plasma"
                label="Thao tác khác trong mục Máy plasma"
                testID="menu-thiet-bi"
                items={[
                  ...(actions ?? []),
                  {
                    label: 'Máy báo lỗi (' + faults + ')',
                    icon: 'warning-outline',
                    testID: 'loc-may-loi',
                    onPress: () => show('fault'),
                  },
                  { label: 'Tất cả máy', icon: 'list-outline', testID: 'tat-ca-thiet-bi', onPress: () => show('all') },
                ]}
              />
            }
          />
        ) : (
          <Header back help="devices" title="Máy plasma" />
        )
      }
    >
      <SearchRow
        inputRef={search}
        label={admin ? 'Tìm theo mã máy, số sê-ri hoặc mã bệnh nhân' : 'Tìm theo mã máy hoặc số sê-ri'}
        placeholder={admin ? 'Tìm mã' : 'Tìm máy'}
        value={query}
        onChangeText={setQuery}
        scanTestID="quet-ma-may"
        scanLabel="Quét mã máy"
        onScan={() => setScan(true)}
        filterLabel="Lọc máy"
        filtered={filter !== 'all'}
        onFilter={() => setSheet(true)}
      />
      {me?.role === 'doctor' && (
        <DoctorQuickTabs
          value={filter === 'all' ? assignment : filter}
          options={[
            { value: 'all', label: 'Tất cả' },
            { value: 'assigned', label: 'Đã giao' },
            { value: 'free', label: 'Chưa giao' },
            { value: 'fault', label: 'Báo lỗi' },
          ]}
          onChange={(v) => {
            setAssignment(v === 'fault' ? 'all' : v);
            setFilter(v === 'fault' ? 'fault' : 'all');
          }}
        />
      )}
      {admin && faults > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => show('fault')}
          style={{
            flexDirection: 'row',
            gap: space.s,
            alignItems: 'center',
            padding: space.m,
            backgroundColor: C.redSoft,
            borderRadius: radius.m,
          }}
        >
          <Ionicons name="warning-outline" size={22} color={C.red} />
          <Text style={{ flex: 1, color: C.red, fontWeight: '700' }}>{faults} máy đang báo lỗi</Text>
          <Ionicons name="chevron-forward" size={18} color={C.red} />
        </Pressable>
      )}
      {(admin || filter !== 'fault') && (
        <ActiveFilters defs={defs} values={{ status: filter }} onClear={() => setFilter('all')} />
      )}
      <FilterSheet
        visible={sheet}
        defs={defs}
        values={{ status: filter }}
        onApply={(v) => {
          setAssignment('all');
          setFilter(v.status as Filter);
        }}
        onClose={() => setSheet(false)}
      />
      {scan && (
        <ScanDevice
          devices={data.devices}
          close={() => setScan(false)}
          manual={() => {
            setScan(false);
            requestAnimationFrame(() => search.current?.focus());
          }}
        />
      )}
      {!shown.length && (
        <Empty
          icon={data.devices.length ? 'search' : 'plasma-device'}
          text={data.devices.length ? 'Không tìm thấy máy phù hợp.' : 'Chưa có máy.'}
        />
      )}
      {order.map((st) => {
        const devices = shown.filter((d) => deviceStatus(d) === st);
        if (!devices.length) return null;
        const color = st === 'fault' ? C.red : st === 'maintenance' ? C.amber : C.navy;
        return (
          <View key={st} testID={'nhom-may-' + st} style={{ gap: space.s }}>
            <Text accessibilityRole="header" style={{ fontSize: T.titleM, fontWeight: '700', color }}>
              {DEVICE_STATUS[st].label}
              <Text style={{ fontSize: T.small, color: C.textSoft }}>{` (${devices.length})`}</Text>
            </Text>
            <ActivityCard>
              {devices.map((d) => {
                const owner = patient(d.patientId);
                const info = [
                  owner && (admin ? 'Bệnh nhân ' + owner.code : recordLabel(data, owner)),
                  d.serial && (admin || query.trim()) && 'Số sê-ri ' + d.serial,
                ]
                  .filter(Boolean)
                  .join(' · ');
                const sync = d.lastSync ? 'Đồng bộ gần nhất · ' + fmtDateTime(d.lastSync) : 'Chưa từng đồng bộ';
                const message = d.fault ? d.fault.message + ' · ' + fmtDateTime(d.fault.at) : '';
                return (
                  <LookupRow
                    key={d.id}
                    testID={'may-' + d.code}
                    onPress={() => open(d.id)}
                    accessibilityLabel={[d.code, DEVICE_STATUS[st].label, info, sync, message]
                      .filter(Boolean)
                      .join(', ')}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, marginBottom: space.xs }}>
                      <AppIcon name="plasma-device" size={size.icon.l} color={C.primary} />
                      <Text style={[{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.body }, numeric]}>
                        {d.code}
                      </Text>
                    </View>
                    {!!info && <Muted>{info}</Muted>}
                    <Muted>{sync}</Muted>
                    {!!message && <Text style={{ color: C.red, fontSize: T.small }}>{message}</Text>}
                  </LookupRow>
                );
              })}
            </ActivityCard>
          </View>
        );
      })}
      {children}
    </Screen>
  );
}

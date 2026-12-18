import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { Linking, Platform, Pressable, View } from 'react-native';
import { useRef, useState } from 'react';

import { ActiveFilters, FilterSheet, type FilterDef } from '@/components/Filters';
import { NoAccess } from '@/components/Guard';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Empty, Header, Muted, Screen, SearchField } from '@/components/ui';
import { DEVICE_STATUS, deviceMatches, deviceStatus, type DeviceStatus } from '@/lib/deviceState';
import { fmtDateTime } from '@/lib/format';
import { useLookups, useStore } from '@/lib/store';
import type { Device } from '@/lib/types';
import { C, numeric, radius, space, T } from '@/theme';

type Filter = 'all' | DeviceStatus;
const order: DeviceStatus[] = ['fault', 'maintenance', 'ready', 'in_use'];
const iconButton = { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.m, borderWidth: 1, borderColor: C.border } as const;
const open = (id: string) => router.push({ pathname: '/devices/[id]', params: { id } });

function ScanDevice({ devices, close, manual }: { manual: () => void; devices: Device[]; close: () => void }) {
  const [permission, ask] = useCameraPermissions();
  const [error, setError] = useState('');
  const locked = useRef(false);
  const focused = useIsFocused();
  const failed = () => setError('Không mở được camera. Có thể nhập mã máy hoặc sê-ri.');
  return <Sheet visible title="Quét mã thiết bị" onClose={close}>
    {Platform.OS === 'web' ? <Muted>Quét mã trên ứng dụng Android. Trên web, nhập mã máy hoặc sê-ri vào ô tìm kiếm.</Muted>
      : error ? <>
        <Muted>{error}</Muted>
        <Button label="Thử lại" onPress={() => { locked.current = false; setError(''); }} />
      </> : !permission?.granted ? <>
        <Muted>Cho phép dùng camera để tìm thiết bị theo mã máy hoặc sê-ri.</Muted>
        {permission && <Button label={permission.canAskAgain ? 'Cấp quyền camera' : 'Mở cài đặt'}
          onPress={() => void (permission.canAskAgain ? ask() : Linking.openSettings()).catch(failed)} />}
      </> : <>
        <Muted>Đưa một mã máy hoặc sê-ri đã đăng ký vào khung.</Muted>
        {focused && <CameraView style={{ width: '100%', aspectRatio: 1 }} facing="back" onMountError={failed}
          onBarcodeScanned={({ data }) => {
            if (locked.current) return;
            locked.current = true;
            const hits = devices.filter(d => deviceMatches(d, data, undefined, true));
            if (hits.length !== 1) {
              setError(hits.length ? 'Mã trùng nhiều thiết bị. Kiểm tra lại sê-ri.' : 'Không tìm thấy thiết bị đã đăng ký với mã này.');
              return;
            }
            close();
            open(hits[0].id);
          }} />}
      </>}
    <Button label="Nhập mã thủ công" variant="secondary" onPress={manual} />
  </Sheet>;
}

export default function DoctorDevices({ tab }: { tab?: boolean } = {}) {
  const { loc, request } = useLocalSearchParams<{ loc?: string; request?: string }>();
  return <DeviceList key={request ?? loc} tab={tab} initial={loc === 'fault' ? 'fault' : 'all'} />;
}

function DeviceList({ tab, initial }: { tab?: boolean; initial: Filter }) {
  const { data, me } = useStore();
  const { patient } = useLookups();
  const [filter, setFilter] = useState<Filter>(initial);
  const [query, setQuery] = useState('');
  const [sheet, setSheet] = useState(false);
  const search = useRef<import('react-native').TextInputInstance>(null);
  const [scan, setScan] = useState(false);
  if (me?.role !== 'doctor') return <NoAccess />;
  const list = data.devices.filter(d => deviceMatches(d, query, patient(d.patientId)?.code))
    .sort((a, b) => order.indexOf(deviceStatus(a)) - order.indexOf(deviceStatus(b)) || a.code.localeCompare(b.code));
  const shown = filter === 'all' ? list : list.filter(d => deviceStatus(d) === filter);
  const faults = data.devices.filter(d => deviceStatus(d) === 'fault').length;
  const defs: FilterDef[] = [{ key: 'status', label: 'Trạng thái máy', options: [
    { value: 'all', label: 'Tất cả (' + list.length + ')' },
    ...order.map(value => ({ value, short: DEVICE_STATUS[value].label,
      label: DEVICE_STATUS[value].label + ' (' + list.filter(d => deviceStatus(d) === value).length + ')' })),
  ] }];
  return <Screen rememberScroll="devices" header={<Header compactHub back={!tab} home={tab ? '/doctor' : undefined} title="Thiết bị" />}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <View style={{ flex: 1 }}>
        <SearchField inputRef={search} label="Tìm mã máy, sê-ri hoặc mã BN" placeholder="Máy, sê-ri, BN" value={query} onChangeText={setQuery} />
      </View>
      <Pressable testID="quet-ma-may" accessibilityRole="button" accessibilityLabel="Quét mã thiết bị" onPress={() => setScan(true)} style={iconButton}>
        <Ionicons name="barcode-outline" size={26} color={C.primary} />
      </Pressable>
      <Pressable testID="nut-loc" accessibilityRole="button" accessibilityLabel="Lọc thiết bị" onPress={() => setSheet(true)}
        style={[iconButton, filter !== 'all' && { backgroundColor: C.primarySoft }]}>
        <Ionicons name="options-outline" size={24} color={C.primary} />
      </Pressable>
    </View>
    {faults > 0 && <Pressable accessibilityRole="button" onPress={() => { setQuery(''); setFilter('fault'); }}
      style={{ flexDirection: 'row', gap: space.s, alignItems: 'center', padding: space.m, backgroundColor: C.redSoft, borderRadius: radius.m }}>
      <Ionicons name="warning-outline" size={22} color={C.red} />
      <Text style={{ flex: 1, color: C.red, fontWeight: '700' }}>{faults} máy đang báo lỗi</Text>
      <Ionicons name="chevron-forward" size={18} color={C.red} />
    </Pressable>}
    <ActiveFilters defs={defs} values={{ status: filter }} onClear={() => setFilter('all')} />
    <FilterSheet visible={sheet} defs={defs} values={{ status: filter }} onApply={v => setFilter(v.status as Filter)} onClose={() => setSheet(false)} />
    {scan && <ScanDevice devices={data.devices} close={() => setScan(false)} manual={() => {
      setScan(false);
      requestAnimationFrame(() => search.current?.focus());
    }} />}
    {!shown.length && <Empty icon="search" text={data.devices.length ? 'Không tìm thấy thiết bị phù hợp.' : 'Chưa có thiết bị.'} />}
    {shown.map(d => {
      const st = deviceStatus(d);
      const owner = patient(d.patientId);
      const info = [owner?.code, d.serial && 'Sê-ri ' + d.serial].filter(Boolean).join(' · ');
      const message = d.fault ? d.fault.message + ' · ' + fmtDateTime(d.fault.at) : '';
      return <Card key={d.id} testID={'may-' + d.code} onPress={() => open(d.id)}
        accessibilityLabel={[d.code, DEVICE_STATUS[st].label, info, message].filter(Boolean).join(', ')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, padding: space.m }}>
        <View style={{ flex: 1, gap: space.s }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM, flexShrink: 1 }, numeric]}>{d.code}</Text>
            <Chip label={DEVICE_STATUS[st].label} tone={DEVICE_STATUS[st].tone} />
          </View>
          {!!info && <Muted>{info}</Muted>}
          {!!message && <Text style={{ color: C.red, fontSize: T.small }}>{message}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
      </Card>;
    })}
  </Screen>;
}

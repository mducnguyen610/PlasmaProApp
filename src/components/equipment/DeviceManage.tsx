import { recordLabel } from '@/lib/patient/patientMatch';
import { AppIcon } from '@/components/base/AppIcon';
import { confirm, notify, success } from '@/lib/dialog';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/base/Text';
import { Button, Card, Chip, Disclosure, Field, InfoRow, Muted, Notice, SectionTitle } from '@/components/base/ui';
import { DEVICE_EVENT_LABEL, DEVICE_STATUS, deviceHistory, deviceStatus } from '@/lib/equipment/deviceState';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { CARE_ITEMS, LIFECYCLE } from '@/lib/equipment/maintenance';
import { useLookups, useStore } from '@/lib/store';
import type { Device } from '@/lib/types';
import { C, size, space, T } from '@/theme';

/**
 * Giai đoạn B (CN4 D1, D3, D5, XN-09): việc của bác sĩ với máy: xem trạng thái, đánh dấu Đã khử khuẩn sau thu hồi (máy về Sẵn sàng),
 * chăm sóc máy, ghi đã xử lý lỗi. `readOnly`: quản trị viên xem cùng thẻ trạng thái, không có thao tác của bác sĩ. Không kết nối, không gửi lệnh xuống máy (D6). Thu hồi làm trên hồ sơ bệnh nhân giữ máy.
 */
export function DeviceManageCard({ device, readOnly }: { device: Device; readOnly?: boolean }) {
  const { data, me, setLifecycle, markCareDone, clearDeviceFault } = useStore();
  const { patient, account } = useLookups();
  const [note, setNote] = useState('');
  const busy = useRef(false);
  const [working, setWorking] = useState(false);
  const run = async (op: () => Promise<void>, done: string) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    try {
      await op();
      success(done, '');
    } catch (e) {
      notify('Chưa thực hiện được', e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };
  const st = deviceStatus(device);
  const lc = device.lifecycle ?? (device.patientId ? 'in_use' : 'ready');
  const owner = patient(device.patientId);
  const faultOwner = patient(device.fault?.patientId);
  return (
    <Card testID="quan-ly-may" style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <AppIcon name="plasma-device" size={size.icon.l} color={C.primary} />
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: T.titleM, fontWeight: '700', color: C.text }}>
          Trạng thái máy
        </Text>
      </View>
      <View style={{ flexDirection: 'row' }}>
        <Chip
          label={DEVICE_STATUS[st].label}
          tone={DEVICE_STATUS[st].tone}
          icon={st === 'fault' ? 'warning-outline' : undefined}
        />
      </View>
      <InfoRow
        label="Bệnh nhân đang giữ"
        value={owner ? (me?.role === 'doctor' ? recordLabel(data, owner) : owner.code) : 'Chưa giao'}
      />
      {owner && device.assignedAt && (
        <InfoRow
          label="Thời điểm giao"
          value={`${fmtDateTime(device.assignedAt)} · ${account(device.assignedBy)?.name ?? '—'}`}
        />
      )}
      {device.fault && (
        <View style={{ gap: space.s }}>
          <Notice
            tone="red"
            icon="warning-outline"
          >{`Máy báo lỗi lúc ${fmtDateTime(device.fault.at)}. ${device.fault.message}`}</Notice>
          <InfoRow
            label="Bệnh nhân giữ máy khi xảy ra lỗi"
            value={me?.role === 'doctor' ? recordLabel(data, faultOwner) : (faultOwner?.code ?? '—')}
          />
          {readOnly ? (
            <Muted>Bác sĩ phụ trách kiểm tra máy và ghi nhận cách xử lý.</Muted>
          ) : (
            <>
              <Muted>
                Hãy kiểm tra máy theo hướng dẫn của nhà sản xuất, rồi ghi lại cách xử lý. Ứng dụng không tự sửa lỗi máy.
              </Muted>
              <Field
                label="Ghi chú xử lý lỗi"
                value={note}
                onChangeText={setNote}
                placeholder="Ví dụ: đã kiểm tra cáp, máy hoạt động lại"
              />
              <Button
                label="Ghi nhận đã xử lý lỗi"
                icon="checkmark-done-outline"
                variant="secondary"
                loading={working}
                disabled={!note.trim()}
                reason="Nhập ghi chú xử lý trước."
                onPress={() =>
                  confirm(
                    'Ghi nhận đã xử lý lỗi?',
                    'Máy không còn báo lỗi. Lịch sử máy vẫn giữ lỗi và ghi chú này.',
                    () =>
                      run(async () => {
                        await clearDeviceFault(device.id, note);
                        setNote('');
                      }, 'Đã ghi xử lý lỗi'),
                    'Ghi lại',
                  )
                }
              />
            </>
          )}
        </View>
      )}
      {!readOnly && (lc === 'returned' || lc === 'disinfected') && (
        <View style={{ gap: space.s }}>
          <Muted>
            Khử khuẩn máy theo hướng dẫn của nhà sản xuất, rồi đánh dấu để máy sẵn sàng giao. Không cấp lại đầu phát cũ.
          </Muted>
          <Button
            label={LIFECYCLE[lc].action!}
            icon="sparkles-outline"
            variant="secondary"
            loading={working}
            onPress={() =>
              confirm(
                `Đã khử khuẩn máy ${device.code}?`,
                'Máy sẽ chuyển sang trạng thái Sẵn sàng.',
                () => run(() => setLifecycle(device.id, 'ready'), 'Máy đã sẵn sàng'),
                'Xác nhận',
              )
            }
          />
        </View>
      )}
      {!readOnly && lc === 'in_use' && <Muted>Để thu hồi máy, mở hồ sơ bệnh nhân đang giữ máy.</Muted>}
      {!readOnly && (
        <Disclosure
          icon="construct-outline"
          title="Chăm sóc máy"
          summary={CARE_ITEMS.map(
            (c) => `${c.label}: ${device.care?.[c.id] ? fmtDate(device.care[c.id]) : 'chưa ghi'}`,
          ).join(' · ')}
        >
          {CARE_ITEMS.map((c) => (
            <View key={c.id} style={{ gap: space.xs, paddingVertical: space.xs }}>
              <Text style={{ fontWeight: '600', color: C.text, fontSize: T.small }}>{c.label}</Text>
              <Muted>{`${c.howTo} Lần gần nhất: ${device.care?.[c.id] ? fmtDateTime(device.care[c.id]) : 'chưa ghi nhận'}.`}</Muted>
              <Button
                label="Đánh dấu đã làm"
                variant="ghost"
                icon="checkmark-done-outline"
                disabled={working}
                onPress={() =>
                  confirm(
                    `Đã làm xong “${c.label}”?`,
                    'Bộ đếm của mục này sẽ bắt đầu lại từ 0.',
                    () => run(() => markCareDone(device.id, c.id), 'Đã ghi nhận'),
                    'Đã làm xong',
                  )
                }
              />
            </View>
          ))}
        </Disclosure>
      )}
    </Card>
  );
}

/** Giai đoạn B (CN4 D4, AU-27): lịch sử máy: giao, thu hồi, khử khuẩn, kết nối, ngắt kết nối, nạp phác đồ, phiên, lỗi. Chỉ xem. */
export function DeviceHistoryCard({ device, eventsOnly }: { device: Device; eventsOnly?: boolean }) {
  const { data, me } = useStore();
  const { patient, account } = useLookups();
  const rows = deviceHistory(
    device.id,
    data.deviceEvents ?? [],
    eventsOnly ? [] : data.sessions,
    eventsOnly ? [] : (data.deviceLinks ?? []),
  );
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 10);
  return (
    <Card flat testID="lich-su-may" style={{ gap: space.s }}>
      <SectionTitle icon="time-outline">{`Lịch sử máy (${rows.length})`}</SectionTitle>
      {rows.length === 0 && <Muted>Chưa ghi nhận sự kiện nào.</Muted>}
      {shown.map((r) => (
        <View
          key={r.key}
          accessible
          style={{ gap: space.xs, paddingVertical: space.s, borderTopWidth: 1, borderTopColor: C.border }}
        >
          <Text style={{ fontSize: T.body, fontWeight: '700', color: r.kind === 'error' ? C.red : C.text }}>
            {DEVICE_EVENT_LABEL[r.kind]}
          </Text>
          <Muted>{fmtDateTime(r.at)}</Muted>
          {[
            r.patientId
              ? me?.role === 'doctor'
                ? recordLabel(data, patient(r.patientId))
                : `Bệnh nhân ${patient(r.patientId)?.code ?? '—'}`
              : '',
            r.by ? `Người ghi ${account(r.by)?.name ?? '—'}` : '',
            r.detail ?? '',
          ]
            .filter(Boolean)
            .map((t, i) => (
              <Muted key={i}>{t}</Muted>
            ))}
        </View>
      ))}
      {rows.length > 10 && (
        <Button
          label={all ? 'Thu gọn' : `Xem tất cả ${rows.length} sự kiện`}
          variant="ghost"
          onPress={() => setAll(!all)}
        />
      )}
    </Card>
  );
}

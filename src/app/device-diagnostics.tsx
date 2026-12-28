import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ActivityCard } from '@/components/base/ActivityHeading';
import { AppIcon } from '@/components/base/AppIcon';
import { NoAccess } from '@/components/roles/Guard';
import { MONO, Text } from '@/components/base/Text';
import { UsbLinkStatus } from '@/components/equipment/UsbLinkStatus';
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
  Section,
  TextLink,
  Empty,
} from '@/components/base/ui';
import { PROTOCOL, setTransportPreference, transportPreference, usbAndroidAvailable } from '@/lib/device';
import { LINK_LABEL, sendResultLabel } from '@/lib/device/labels';
import { checkSpec } from '@/lib/device/spec-check';
import type { TraceEntry } from '@/lib/device/trace';
import { useDeviceLink } from '@/lib/device/useDeviceLink';
import { fmtDateTime } from '@/lib/format';
import { useStore } from '@/lib/store';
import { C, numeric, size, space, T } from '@/theme';

/**
 * Màn chẩn đoán kết nối cho quản trị viên: đặc tả đang dùng, hỏi máy, bản ghi byte.
 * Với máy thật, màn này chỉ hỏi (INF, CAP), không nạp cấu hình điều trị: giá trị điều trị chỉ đến từ phác đồ
 * bác sĩ đã xác nhận (FR2, KT5) và mỗi lần nạp phải có nhật ký (DR15). Cấu hình thử chỉ gửi được tới thiết bị giả lập.
 */
export default function DeviceDiagnostics() {
  const { me } = useStore();
  const link = useDeviceLink();
  const { transport } = link;
  const [trace, setTrace] = useState<TraceEntry[]>([]);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    // Xóa bản ghi cũ để không hiện khung của phiên lâm sàng trước đó; danh sách trên màn bắt đầu rỗng.
    transport.clearTrace();
    return transport.onTrace((e) => setTrace((t) => [...t.slice(-199), e]));
  }, [transport]);

  if (me?.role !== 'admin') return <NoAccess />;

  const problems = checkSpec(PROTOCOL);
  const fr = PROTOCOL.framing;
  const idInfo = link.identity?.kind === 'known' ? link.identity.info : null;

  const simulated = link.kind === 'simulated';
  const sendTest = async () => {
    if (!simulated) return;
    const r = await link.send({
      patientId: 'TEST01',
      minTreatmentTimeSec: 60,
      energyLevel: 1,
      treatmentMode: 'cold',
      at: new Date(),
    });
    setNote(sendResultLabel(r));
  };

  // Thứ tự theo việc: nối máy, hỏi thông tin, xem dữ liệu đã truyền; đặc tả là thông tin tham chiếu nên thu gọn. Lệnh gửi và điều kiện giữ nguyên.
  const specSummary = `Giao thức ${PROTOCOL.protocolVersion} · ${PROTOCOL.confirmed ? 'đã xác nhận' : 'chưa được firmware xác nhận'}${problems.length ? ` · ${problems.length} lỗi` : ''}`;
  return (
    <Screen header={<Header back help="diagnostics" title="Kiểm tra kết nối" subtitle={LINK_LABEL[link.state]} />}>
      {problems.length > 0 && (
        <Notice tone="red" icon="alert-circle-outline">
          {problems.join('\n')}
        </Notice>
      )}
      <Section title="Kết nối máy">
        <Card>
          <UsbLinkStatus state={link.state} simulated={link.kind === 'simulated'} />
          <InfoRow
            label="Đang dùng"
            value={
              link.kind === 'usb-android' ? 'USB thật (Android)' : link.kind === 'simulated' ? 'Máy giả lập' : link.kind
            }
          />
          {link.detail ? <Muted>{link.detail}</Muted> : null}
          {link.state === 'connected' ? (
            <Button label="Ngắt kết nối" variant="secondary" icon="close-circle-outline" onPress={link.disconnect} />
          ) : (
            <Button label="Kết nối" icon="link-outline" onPress={link.connect} loading={link.state === 'connecting'} />
          )}
          {usbAndroidAvailable() ? (
            transportPreference() === 'auto' ? (
              <Button
                label="Chuyển sang máy giả lập"
                variant="ghost"
                icon="flask-outline"
                onPress={() => void setTransportPreference('simulated')}
              />
            ) : (
              <Button
                label="Dùng USB thật"
                variant="ghost"
                icon="plasma-device"
                onPress={() => void setTransportPreference('auto')}
              />
            )
          ) : (
            <Muted>
              Chỉ bản cài đặt trên Android nối được máy thật qua USB. Trình duyệt và bản chạy thử dùng máy giả lập.
            </Muted>
          )}
        </Card>
      </Section>

      {link.state === 'connected' && (
        <Section title="Thông tin máy">
          <Card>
            <InfoRow
              label="Giao thức của máy"
              value={
                idInfo
                  ? String(idInfo.protocolVersion)
                  : link.identity?.kind === 'no_reply'
                    ? 'Máy không trả lời'
                    : 'Không rõ'
              }
            />
            {idInfo && <InfoRow label="Firmware" value={idInfo.firmwareVersion} />}
            {idInfo && <InfoRow label="Dòng máy" value={idInfo.model} />}
            <InfoRow
              label="Mức và chế độ hỗ trợ"
              value={
                link.caps
                  ? `Mức ${link.caps.energyLevels.join(', ')}, chế độ ${link.caps.treatmentModes.map((m) => m.label).join(', ')} (${link.capsSource === 'device' ? 'máy báo về' : 'theo bảng có sẵn'})`
                  : 'Chưa có'
              }
              stack
            />
            <Button label="Hỏi thông tin máy" variant="secondary" icon="help-circle-outline" onPress={link.identify} />
            {simulated ? (
              <Button
                label="Gửi cấu hình thử tới máy giả lập"
                variant="secondary"
                icon="send-outline"
                onPress={sendTest}
              />
            ) : (
              <Muted>Với máy thật, hãy nạp phác đồ bằng tài khoản bệnh nhân để lần nạp được ghi lại.</Muted>
            )}
            {note && (
              <Notice tone="blue" icon="information-circle-outline">
                {note}
              </Notice>
            )}
          </Card>
        </Section>
      )}

      <Section
        title="Dữ liệu đã truyền"
        right={
          trace.length ? (
            <TextLink
              label="Xóa"
              accessibilityLabel="Xóa dữ liệu đã truyền trên màn hình này"
              onPress={() => {
                transport.clearTrace();
                setTrace([]);
              }}
            />
          ) : undefined
        }
      >
        {trace.length === 0 ? (
          <Empty
            icon="swap-vertical-outline"
            text={
              link.state === 'connected'
                ? 'Chưa có dữ liệu. Chạm “Hỏi thông tin máy” để thử.'
                : 'Chưa có dữ liệu. Hãy kết nối máy trước.'
            }
          />
        ) : (
          <ActivityCard>
            {[...trace].reverse().map((e, i) => (
              <View
                key={trace.length - i}
                style={{ gap: space.xs, paddingVertical: space.m, borderBottomWidth: 1, borderBottomColor: C.divider }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <AppIcon
                    name={e.dir === 'tx' ? 'arrow-up-outline' : 'arrow-down-outline'}
                    size={size.icon.m}
                    color={C.primary}
                  />
                  <Text style={{ fontWeight: '700', color: C.text }}>{e.dir === 'tx' ? 'Đã gửi' : 'Đã nhận'}</Text>
                  <Text style={[{ marginLeft: 'auto', color: C.textSoft, fontSize: T.small }, numeric]}>
                    {fmtDateTime(e.at)}
                  </Text>
                </View>
                <Text style={{ fontFamily: MONO, fontSize: T.small, color: C.text }}>{e.hex}</Text>
                <Text style={{ fontFamily: MONO, fontSize: T.small, color: C.textSoft }}>{e.ascii}</Text>
              </View>
            ))}
          </ActivityCard>
        )}
      </Section>
      <Card style={{ paddingVertical: space.xs }}>
        <Disclosure icon="document-text-outline" title="Đặc tả đang dùng" summary={specSummary}>
          <View style={{ gap: space.s, paddingBottom: space.s }}>
            <InfoRow label="Kiểu khung" value={fr.kind === 'text' ? 'Văn bản ASCII' : 'Nhị phân'} />
            <InfoRow label="Checksum" value={PROTOCOL.checksum} mono />
            <InfoRow label="Phiên bản giao thức" value={String(PROTOCOL.protocolVersion)} />
            <InfoRow
              label="UART"
              value={`${PROTOCOL.uart.baudRate} ${PROTOCOL.uart.dataBits}${PROTOCOL.uart.parity[0].toUpperCase()}${PROTOCOL.uart.stopBits}`}
              mono
            />
            <InfoRow label="Nguồn" value={PROTOCOL.source} stack />
            <View style={{ flexDirection: 'row' }}>
              {PROTOCOL.confirmed ? (
                <Chip label="Đã xác nhận" tone="green" />
              ) : (
                <Chip label="Chưa được firmware xác nhận" tone="amber" />
              )}
            </View>
            {problems.length === 0 ? (
              <Muted>Đặc tả hợp lệ.</Muted>
            ) : (
              problems.map((x) => (
                <Text key={x} style={{ color: C.red }}>
                  {x}
                </Text>
              ))
            )}
          </View>
        </Disclosure>
      </Card>
    </Screen>
  );
}

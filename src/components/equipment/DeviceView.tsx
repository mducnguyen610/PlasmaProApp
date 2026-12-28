import { recordLabel } from '@/lib/patient/patientMatch';
import { notify, success } from '@/lib/dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';
import { FlatRow, FlatRows } from '@/components/base/Lead';
import { Text } from '@/components/base/Text';

import {
  Button,
  Card,
  Disclosure,
  Divider,
  Empty,
  InfoRow,
  Muted,
  Notice,
  Section,
  SectionTitle,
  SimBadge,
} from '@/components/base/ui';
import { noteText } from '@/components/plan/SessionNoteForm';
import { DeviceHistoryCard, DeviceManageCard } from '@/components/equipment/DeviceManage';
import { ProgressRows } from '@/components/plan/CourseCard';
import { courseProgress, isScheduled, localDay, sessionsForWound } from '@/lib/plan/course';
import { reconciledThrough } from '@/lib/patient/patientSessions';
import { CARE_ITEMS, careStatus } from '@/lib/equipment/maintenance';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { useLookups, useStore } from '@/lib/store';
import type { Device } from '@/lib/types';
import { bar, C, T, space, radius } from '@/theme';
import { CLOUD_LINK, cloudState } from '@/theme.status';

const SOURCE = { device: 'Máy gửi', manual: 'Nhập tay', simulated: 'Mô phỏng' } as const;
const STATUS = {
  completed: 'Hoàn tất',
  interrupted: 'Bị ngắt',
  over_limit: 'Ngắt do vượt ngưỡng',
  unknown: 'Chưa đủ dữ liệu',
} as const;

function lastDays(n: number, end: string): string[] {
  const out: string[] = [];
  const d = new Date(`${end}T00:00:00Z`);
  for (let i = 0; i < n; i++) {
    out.push(new Date(d.getTime() - i * 86400000).toISOString().slice(0, 10));
  }
  return out;
}

export type DeviceTab = 'overview' | 'care' | 'log';

/**
 * Trạng thái và nhật ký một máy. Thẻ của màn theo mục do màn gọi giữ.
 * - doctor: trạng thái, tiến độ, thao tác với máy; phiên sử dụng của người đang giữ máy và sự kiện trong Nhật ký.
 * - tech (quản trị viên): cùng thẻ trạng thái nhưng chỉ xem, thêm thẻ Bảo trì, thông số kỹ thuật và nhật ký đầy đủ của máy.
 * Bệnh nhân xem máy của mình ở tab Thiết bị (app/patient/device.tsx).
 */
export function DeviceView({ device, level, tab }: { device: Device; level: 'doctor' | 'tech'; tab: DeviceTab }) {
  const tech = level === 'tech';
  const doctorView = level === 'doctor';
  const doctorLog = doctorView && tab === 'log';
  // Bật tắt nguồn từ xa trái phương án S1 (nạp qua USB tại nhà); chỉ giữ trong bản phát triển để minh họa.
  // Giai đoạn B (AU-03): bác sĩ không điều khiển thiết bị, nút bật tắt nguồn của bác sĩ đã bỏ.
  // Giai đoạn B (CN4 XN-09): quản trị chỉ xem; chăm sóc, khử khuẩn, xử lý lỗi do bác sĩ ở thẻ Trạng thái máy (DeviceManage.tsx).
  const { data, simulateSession } = useStore();
  const { sessionsOf, sessionsOfPatient, patient, woundsOf, coursePlan } = useLookups();
  const owner = patient(device.patientId);
  // FR11, FR14: bệnh nhân và bác sĩ chỉ thấy phiên của người đang giữ máy trên máy này; phiên của người dùng trước
  // (máy đã thu hồi, giao lại) không hiện. Mức kỹ thuật (quản trị) vẫn xem nhật ký đầy đủ của máy.
  const sessions = tech
    ? sessionsOf(device.id)
    : owner
      ? sessionsOfPatient(owner.id).filter((s) => s.deviceId === device.id)
      : [];
  const rawCount = data.sessions.filter((s) => s.deviceId === device.id).length;
  // Đợt đang áp dụng của bệnh nhân giữ thiết bị (thiết bị tại nhà khóa theo đợt này).
  const plan = owner
    ? woundsOf(owner.id)
        .map((w) => coursePlan(w.id))
        .find((x) => x?.status === 'active')
    : undefined;
  const lastSyncDay = device.lastSync ? localDay(device.lastSync) : null;
  const days = lastDays(7, localDay());
  const perDay = days.map((d) => ({
    d,
    n: sessions.filter((s) => localDay(s.start) === d && s.status === 'completed').length,
  }));
  const today = days[0];
  const pr = plan ? courseProgress(plan, sessionsForWound(sessions, plan.woundId), today, reconciledThrough()) : null;
  const maxN = Math.max(1, ...perDay.map((x) => x.n));
  const totalMin = sessions.reduce((s, x) => s + x.durationMin, 0);
  const care = CARE_ITEMS.map((it) => careStatus(it, sessions, device.care?.[it.id]));
  const [allSessions, setAllSessions] = useState(false);
  const [now] = useState(() => Date.now());
  const cloud = CLOUD_LINK[cloudState(device.online, device.lastSync, now)];
  const unsyncedDays = perDay.filter((x) => !lastSyncDay || x.d > lastSyncDay);
  const syncedDays = perDay.filter((x) => lastSyncDay && x.d <= lastSyncDay);
  const oldest = unsyncedDays[unsyncedDays.length - 1]?.d;
  const unsyncedText =
    unsyncedDays.length === perDay.length
      ? `Chưa có dữ liệu ${perDay.length} ngày qua (${device.lastSync ? `đồng bộ lần cuối ${fmtDateTime(device.lastSync)}` : 'chưa từng đồng bộ'}). Chưa coi là không sử dụng.`
      : unsyncedDays.length === 1
        ? 'Hôm nay chưa có dữ liệu đồng bộ.'
        : `Chưa có dữ liệu từ ${fmtDate(oldest).slice(0, 5)} đến nay (chưa đồng bộ). Chưa coi là không sử dụng.`;

  const progressCard = (
    <Card hero>
      <SectionTitle icon="ribbon-outline">Tiến độ phác đồ</SectionTitle>
      {!pr ? (
        <Muted>Bệnh nhân chưa có phác đồ đang áp dụng.</Muted>
      ) : (
        <>
          <ProgressRows pr={pr} />
          {pr.missed > 0 && <Muted>Ngày nghỉ không tính là bỏ lỡ.</Muted>}
        </>
      )}
    </Card>
  );

  const powerLabel =
    device.power === 'pending' ? 'Đang chờ máy xác nhận…' : device.power === 'on' ? 'Đang bật' : 'Đang tắt';

  const techRows = (
    <>
      <InfoRow label="Số sê-ri" value={device.serial || 'Chưa ghi'} />
      <InfoRow label="Dòng máy" value={device.model} />
      <InfoRow label="Firmware" value={device.firmware} />
    </>
  );

  return (
    <>
      {device.simulated && <SimBadge />}
      {tech && tab === 'overview' && <DeviceManageCard device={device} readOnly />}
      {/* Giữ ghi chú chưa gửi và trạng thái thao tác khi bác sĩ xem nhật ký. */}
      {doctorView && (
        <View style={{ display: doctorLog ? 'none' : 'flex' }}>
          <DeviceManageCard device={device} />
        </View>
      )}
      {doctorView && !doctorLog && owner && progressCard}
      {doctorView && !doctorLog && (
        <FlatRows>
          <FlatRow title="Đồng bộ gần nhất" value={device.lastSync ? fmtDateTime(device.lastSync) : 'Chưa từng'} />
          <FlatRow title="Kết nối mạng" value={cloud.label} />
          <FlatRow title="Nguồn" value={powerLabel} />
          <Disclosure title="Thông tin kỹ thuật">
            <InfoRow
              label="Đầu phát dùng riêng"
              value={device.tip ? `${device.tip.code} · cấp ${fmtDate(device.tip.issuedAt)}` : 'Chưa cấp'}
            />
            {techRows}
          </Disclosure>
        </FlatRows>
      )}
      {tech && tab === 'care' && (
        <Section title="Chăm sóc máy">
          <Card>
            {care.map((c) => {
              const pct = Math.max(0, Math.min(1, c.remaining / c.item.everySessions));
              const color = c.due ? bar.red : pct < 0.5 ? bar.amber : bar.green;
              return (
                <View
                  key={c.item.id}
                  style={{ gap: space.xs, paddingVertical: space.s, borderBottomWidth: 1, borderBottomColor: C.border }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ flex: 1, fontWeight: '600', color: C.text }}>{c.item.label}</Text>
                    <Text style={{ color: c.due ? C.red : C.textSoft, fontWeight: c.due ? '700' : '400' }}>
                      {c.item.everySessions === 1
                        ? c.due
                          ? `chưa vệ sinh sau ${c.used} phiên`
                          : 'đã vệ sinh sau phiên gần nhất'
                        : c.remaining > 0
                          ? `còn khoảng ${c.remaining} lần`
                          : `quá ${-c.remaining} lần`}
                    </Text>
                  </View>
                  <View
                    accessible
                    accessibilityRole="progressbar"
                    accessibilityLabel={`${c.item.label}: còn ${Math.max(0, c.remaining)} trên ${c.item.everySessions} lần`}
                    style={{ height: 6, borderRadius: 3, backgroundColor: C.surfaceMuted, overflow: 'hidden' }}
                  >
                    <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: color }} />
                  </View>
                  <Text style={{ fontSize: T.caption, color: C.textSoft }}>
                    {c.item.everySessions === 1 ? 'Sau mỗi phiên' : `Chu kỳ ${c.item.everySessions} phiên`},{' '}
                    {c.item.doneBy === 'patient' ? 'bệnh nhân tự làm' : 'bác sĩ làm'}.{'\n'}Lần gần nhất:{' '}
                    {c.lastDone ? fmtDate(c.lastDone) : 'chưa ghi nhận'}
                  </Text>
                </View>
              );
            })}
            <Muted>
              Hướng dẫn vệ sinh này dùng cho bản trình diễn. Khi có hướng dẫn của nhà sản xuất, hãy làm theo hướng dẫn
              đó.
            </Muted>
            <Muted>Bác sĩ giao, thu hồi, khử khuẩn, chăm sóc máy và ghi nhận xử lý lỗi. Quản trị viên chỉ xem.</Muted>
          </Card>
        </Section>
      )}

      {/* Mô phỏng phiên kiểu IoMT cũ, trái phương án S1; chỉ hiện trong bản phát triển. */}
      {__DEV__ && tech && tab === 'log' && (
        <Card flat>
          <SectionTitle>Tạo phiên mô phỏng</SectionTitle>
          <Muted>Chỉ có trong bản phát triển. Phiên này không đến từ máy thật.</Muted>
          <Button
            label="Tạo phiên mô phỏng"
            icon="play-circle-outline"
            variant="secondary"
            onPress={() => {
              const r = simulateSession(device.id);
              if (r.ok) success('Đã hoàn tất phiên mô phỏng', r.message);
              else notify('Chưa đồng bộ được phiên mô phỏng', r.message);
            }}
          />
        </Card>
      )}

      {tech && tab === 'overview' && (
        <>
          <Section title="Vận hành">
            <FlatRows>
              <FlatRow title="Đồng bộ gần nhất" value={device.lastSync ? fmtDateTime(device.lastSync) : 'Chưa từng'} />
              <FlatRow title="Kết nối mạng" value={cloud.label} />
              <FlatRow title="Nguồn" value={powerLabel} />
              <FlatRow title="Số phiên đã ghi" value={`${sessions.length} phiên · ${totalMin} phút`} />
              <FlatRow title="Tiến độ phác đồ" value={pr ? `${pr.done}/${pr.total} buổi` : 'Chưa có'} />
              <Disclosure title="Thông tin kỹ thuật">
                <View style={{ paddingBottom: space.s }}>
                  {techRows}
                  <InfoRow
                    label="Đầu phát dùng riêng"
                    value={device.tip ? `${device.tip.code} · cấp ${fmtDate(device.tip.issuedAt)}` : 'Chưa cấp'}
                  />
                </View>
              </Disclosure>
            </FlatRows>
          </Section>
        </>
      )}
      {tech && tab === 'log' && rawCount !== sessions.length && (
        <Muted>Đã bỏ {rawCount - sessions.length} bản ghi trùng do máy gửi lại.</Muted>
      )}

      {tab === 'log' && (tech || owner) && (
        <Card flat>
          <SectionTitle icon="calendar-outline">7 ngày gần nhất</SectionTitle>
          {/* Ngày sau lần đồng bộ cuối là "chưa có dữ liệu", không phải "không sử dụng" (đặc tả 7.2).
            Các ngày này luôn liền nhau ở cuối khoảng, nên gộp thành một câu thay vì lặp từng dòng. */}
          {unsyncedDays.length > 0 && <Notice icon="cloud-offline-outline">{unsyncedText}</Notice>}
          {/* Ô biểu tượng thay chữ lặp từng dòng: thanh màu = đã điều trị, trăng = nghỉ theo lịch, chấm than = bỏ lỡ. */}
          {syncedDays.map(({ d, n }) => {
            const rest = !!plan && !isScheduled(plan, d);
            const kind = n > 0 ? `${n} lần` : rest ? 'Nghỉ theo lịch' : plan ? 'Bỏ lỡ' : 'Không sử dụng';
            return (
              <View
                key={d}
                accessible
                accessibilityLabel={`${fmtDate(d)}: ${kind}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}
              >
                <Text style={{ minWidth: 46, color: C.textSoft, fontSize: T.caption }}>{fmtDate(d).slice(0, 5)}</Text>
                <View
                  style={{
                    flex: 1,
                    height: 22,
                    backgroundColor: C.surfaceMuted,
                    borderRadius: radius.s,
                    overflow: 'hidden',
                    justifyContent: 'center',
                  }}
                >
                  {n > 0 && (
                    <View
                      style={{
                        width: `${(n / maxN) * 100}%`,
                        height: '100%',
                        backgroundColor: C.primary,
                        borderRadius: radius.s,
                      }}
                    />
                  )}
                  {n === 0 && (
                    <Ionicons
                      name={rest ? 'moon-outline' : 'alert-circle'}
                      size={16}
                      color={rest ? C.textFaint : C.amber}
                      style={{ marginLeft: space.s }}
                    />
                  )}
                </View>
                <Text style={{ minWidth: 28, textAlign: 'right', fontWeight: '700', color: C.text }}>
                  {n > 0 ? `${n}×` : ''}
                </Text>
              </View>
            );
          })}
          <View
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={{ flexDirection: 'row', gap: space.m, flexWrap: 'wrap' }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
              <View style={{ width: 14, height: 10, borderRadius: 3, backgroundColor: C.primary }} />
              <Text style={{ fontSize: T.caption, color: C.textSoft }}>Đã điều trị</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
              <Ionicons name="moon-outline" size={14} color={C.textFaint} />
              <Text style={{ fontSize: T.caption, color: C.textSoft }}>Nghỉ</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
              <Ionicons name="alert-circle" size={14} color={C.amber} />
              <Text style={{ fontSize: T.caption, color: C.textSoft }}>Bỏ lỡ</Text>
            </View>
          </View>
          <Divider />
          <SectionTitle icon="list-outline">Phiên sử dụng</SectionTitle>
          {doctorView && owner && (
            <Muted>{`${recordLabel(data, owner)} · ${sessions.length} phiên · ${totalMin} phút`}</Muted>
          )}
          {sessions.length === 0 && <Empty text="Chưa có phiên nào được ghi nhận." />}
          {sessions.slice(0, allSessions ? (doctorView ? sessions.length : 30) : 5).map((s) => (
            <View
              key={s.sessionId}
              style={{ paddingVertical: space.s, borderBottomWidth: 1, borderBottomColor: C.border, gap: space.xxs }}
            >
              <View
                style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.s }}
              >
                <Text style={{ fontWeight: '600', color: C.text }}>{fmtDateTime(s.start)}</Text>
                <Text style={{ color: C.textSoft }}>{s.durationMin} phút</Text>
              </View>
              <Text style={{ fontSize: T.caption, color: C.textSoft }}>
                {tech
                  ? `Mã phiên ${s.sessionId} · ${STATUS[s.status]} · ${SOURCE[s.source]}${s.energyWh !== null ? ` · ${s.energyWh} Wh` : ''}`
                  : STATUS[s.status] + ' · ' + SOURCE[s.source]}
                {(() => {
                  const n = data.sessionNotes.find((x) => x.sessionId === s.sessionId);
                  return n ? ` · ${noteText(n)}` : '';
                })()}
              </Text>
            </View>
          ))}
          {sessions.length > 5 && (
            <Button
              label={
                allSessions
                  ? 'Thu gọn'
                  : `Xem thêm (${(doctorView ? sessions.length : Math.min(sessions.length, 30)) - 5})`
              }
              variant="ghost"
              onPress={() => setAllSessions(!allSessions)}
            />
          )}
        </Card>
      )}
      {doctorView && doctorLog && !owner && (
        <Card flat>
          <SectionTitle>Phiên sử dụng</SectionTitle>
          <Muted>Máy chưa được giao cho bệnh nhân. Xem các sự kiện của máy bên dưới.</Muted>
        </Card>
      )}
      {((doctorView && doctorLog) || (tech && tab === 'log')) && (
        <DeviceHistoryCard device={device} eventsOnly={doctorView} />
      )}
    </>
  );
}

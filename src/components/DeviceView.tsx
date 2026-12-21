import { confirm, notify, success } from '@/lib/dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';

import { Button, Card, Chip, Disclosure, Divider, Empty, InfoRow, Muted, Notice, SectionTitle, Segmented, SimBadge, StatusChip, NumberTile } from '@/components/ui';
import { noteText } from '@/components/AdherenceCalendar';
import { DeviceHistoryCard, DeviceManageCard } from '@/components/DeviceManage';
import { ProgressRows } from '@/components/CourseCard';
import { courseProgress, isScheduled, localDay, sessionsForWound } from '@/lib/course';
import { reconciledThrough } from '@/lib/patientSessions';
import { CARE_ITEMS, careStatus, LIFECYCLE } from '@/lib/maintenance';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { useLookups, useStore } from '@/lib/store';
import type { Device } from '@/lib/types';
import { bar, C, T, space } from '@/theme';
import { CLOUD_LINK, cloudState } from '@/theme.status';

const SOURCE = { device: 'Thiết bị gửi', manual: 'Nhập tay', simulated: 'Mô phỏng' } as const;
const STATUS = { completed: 'Hoàn tất', interrupted: 'Bị ngắt', over_limit: 'Ngắt do vượt ngưỡng', unknown: 'Chưa đủ dữ liệu' } as const;

function lastDays(n: number, end: string): string[] {
  const out: string[] = [];
  const d = new Date(`${end}T00:00:00Z`);
  for (let i = 0; i < n; i++) {
    out.push(new Date(d.getTime() - i * 86400000).toISOString().slice(0, 10));
  }
  return out;
}

/**
 * Mức chi tiết theo vai trò:
 * - patient: trạng thái kết nối, số lần hôm nay, 7 ngày gần nhất.
 * - doctor: trạng thái và tiến độ trong Tổng quan, phiên sử dụng và sự kiện trong Nhật ký.
 * - tech: đầy đủ thông số (mẫu, firmware, mã phiên, năng lượng, nguồn bản ghi) và mô phỏng thiết bị.
 */
export type DeviceViewLevel = 'patient' | 'doctor' | 'tech';

/** Nhật ký thiết bị: online/offline, đồng bộ, phiên sử dụng đã bỏ trùng lặp, điều khiển nguồn có xác nhận. */
export function DeviceView({ device, level, doctorLog = false }: { device: Device; level: DeviceViewLevel; doctorLog?: boolean }) {
  const tech = level === 'tech';
  const patientView = level === 'patient';
  const doctorView = level === 'doctor';
  // Bật tắt nguồn từ xa trái phương án S1 (nạp qua USB tại nhà); chỉ giữ trong bản phát triển để minh họa.
  // Giai đoạn B (AU-03): bác sĩ không điều khiển thiết bị, nút bật tắt nguồn của bác sĩ đã bỏ.
  // Giai đoạn B (CN4 XN-09): quản trị chỉ xem; chăm sóc, khử khuẩn, xử lý lỗi do bác sĩ ở thẻ Trạng thái máy (DeviceManage.tsx).
  const { data, simulateSession, markCareDone } = useStore();
  const { sessionsOf, sessionsOfPatient, patient, woundsOf, coursePlan } = useLookups();
  const owner = patient(device.patientId);
  // 27/11/2026 (FR11, FR14): bệnh nhân và bác sĩ chỉ thấy phiên của người đang giữ máy trên máy này; phiên của người dùng trước
  // (máy đã thu hồi, giao lại) không hiện. Mức kỹ thuật (quản trị) vẫn xem nhật ký đầy đủ của máy.
  const sessions = tech ? sessionsOf(device.id) : owner ? sessionsOfPatient(owner.id).filter((s) => s.deviceId === device.id) : [];
  const rawCount = data.sessions.filter((s) => s.deviceId === device.id).length;
  // Đợt đang áp dụng của bệnh nhân giữ thiết bị (thiết bị tại nhà khóa theo đợt này).
  const plan = owner ? woundsOf(owner.id).map((w) => coursePlan(w.id)).find((x) => x?.status === 'active') : undefined;
  const lastSyncDay = (device.lastSync ? localDay(device.lastSync) : null);
  const days = lastDays(7, localDay());
  const perDay = days.map((d) => ({ d, n: sessions.filter((s) => localDay(s.start) === d && s.status === 'completed').length }));
  const today = days[0];
  const pr = plan ? courseProgress(plan, sessionsForWound(sessions, plan.woundId), today, reconciledThrough()) : null;
  const restToday = plan ? !isScheduled(plan, today) : false;
  const maxN = Math.max(1, ...perDay.map((x) => x.n));
  const totalMin = sessions.reduce((s, x) => s + x.durationMin, 0);
  const todayN = perDay[0]?.n ?? 0;
  const care = CARE_ITEMS.map((it) => careStatus(it, sessions, device.care?.[it.id]));
  const patientDue = care.filter((c) => c.due);
  // Kỹ thuật: chia ba thẻ để mỗi lần chỉ đọc một nhóm (bản rút gọn 08/11/2026). Vai trò khác thấy một trang.
  const [tab, setTab] = useState<'overview' | 'care' | 'log'>('overview');
  const [allSessions, setAllSessions] = useState(false);
  const [now] = useState(() => Date.now());
  const cloud = CLOUD_LINK[cloudState(device.online, device.lastSync, now)];
  const show = (t: typeof tab) => tech ? tab === t : !doctorView || (doctorLog ? t === 'log' : t === 'overview');
  const doCare = (itemId: string, label: string) =>
    confirm(label, 'Ghi nhận đã làm xong; bộ đếm của mục này bắt đầu lại từ 0.', async () => {
      try { await markCareDone(device.id, itemId); } catch (e) { notify('Chưa ghi được', e instanceof Error ? e.message : String(e)); }
    }, 'Đã làm xong');
  const unsyncedDays = perDay.filter((x) => !lastSyncDay || x.d > lastSyncDay);
  const syncedDays = perDay.filter((x) => lastSyncDay && x.d <= lastSyncDay);
  const oldest = unsyncedDays[unsyncedDays.length - 1]?.d;
  const unsyncedText =
    unsyncedDays.length === perDay.length
      ? patientView
        ? `Thiết bị chưa gửi dữ liệu ${perDay.length} ngày qua. Khi điều trị, hãy kết nối thiết bị với điện thoại qua cáp USB.`
        : `Chưa có dữ liệu ${perDay.length} ngày qua (${device.lastSync ? `đồng bộ lần cuối ${fmtDateTime(device.lastSync)}` : 'chưa từng đồng bộ'}). Không tính là không sử dụng.`
      : unsyncedDays.length === 1
        ? patientView
          ? 'Hôm nay thiết bị chưa gửi dữ liệu.'
          : 'Hôm nay chưa có dữ liệu đồng bộ.'
        : patientView
          ? `Thiết bị chưa gửi dữ liệu từ ngày ${fmtDate(oldest).slice(0, 5)} đến nay. Khi điều trị, hãy kết nối thiết bị với điện thoại qua cáp USB.`
          : `Chưa có dữ liệu từ ${fmtDate(oldest).slice(0, 5)} đến nay (chưa đồng bộ). Không tính là không sử dụng.`;

  const progressCard = (
    <Card hero>
      <SectionTitle icon="ribbon-outline">Tiến độ đợt điều trị</SectionTitle>
      {!pr ? (
        <Muted>Bệnh nhân chưa có đợt điều trị đang áp dụng.</Muted>
      ) : (
        <>
          <ProgressRows pr={pr} />
          <Muted>Ngày nghỉ không tính là bỏ lỡ.</Muted>
        </>
      )}
    </Card>
  );

  const techGroup = { color: C.textSoft, fontSize: T.caption, fontWeight: '700' as const, letterSpacing: 0.6, marginTop: 4 };
  const powerLabel = device.power === 'pending' ? 'Đang chờ thiết bị xác nhận…' : device.power === 'on' ? 'Đang bật' : 'Đang tắt';

  const overviewCard = !doctorView && show('overview') ? (
    <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <Text style={{ fontSize: T.cardTitle, fontWeight: '800', color: C.text, flex: 1 }}>{device.code}</Text>
          {/* Kênh Wi-Fi tới máy chủ, tách chữ với kênh cáp USB ở T01 (V02). */}
          <StatusChip status={cloud} label={cloud.label} />
        </View>
        {patientView && (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
            <Text style={{ fontSize: T.display, fontWeight: '700', color: C.primary }}>{restToday ? 'Nghỉ' : plan ? `${todayN}/${plan.sessionsPerDay ?? 1}` : todayN}</Text>
            <Text style={{ fontSize: T.body, color: C.textSoft, marginBottom: 6 }}>{restToday ? 'theo lịch hôm nay' : lastSyncDay === today ? 'lần điều trị hôm nay' : 'lần điều trị đã nhận hôm nay'}</Text>
          </View>
        )}
        {/* Stage 9A (bố cục riêng Q06, chỉ mức kỹ thuật): các dòng chia hai nhóm có nhãn, "Vận hành" (đồng bộ, nguồn, gán cho, vòng
            đời) trước, "Phần cứng" (mẫu, firmware, đầu phát) sau; mức bác sĩ, bệnh nhân giữ thứ tự cũ. Dữ liệu không đổi. */}
        {tech ? <>
          <Text style={techGroup}>VẬN HÀNH</Text>
          <InfoRow label="Đồng bộ gần nhất" value={device.lastSync ? fmtDateTime(device.lastSync) : 'Chưa từng đồng bộ'} />
          <InfoRow label="Trạng thái nguồn" value={powerLabel} />
          <InfoRow label="Gán cho" value={owner ? `${owner.code}` : 'Chưa gán'} />
          <InfoRow label="Vòng đời" value={LIFECYCLE[device.lifecycle ?? 'ready'].label} />
          <Text style={techGroup}>PHẦN CỨNG</Text>
          <InfoRow label="Mẫu" value={device.model} />
          <InfoRow label="Firmware" value={device.firmware} />
          <InfoRow label="Đầu phát dùng riêng" value={device.tip ? `${device.tip.code} · cấp ${fmtDate(device.tip.issuedAt)}` : 'Chưa cấp'} />
        </> : <>
        {patientView
          ? device.tip ? <View style={{ flexDirection: 'row' }}><Chip icon="finger-print-outline" tone="teal" label={`Đầu phát riêng ${device.tip.code}`} /></View> : null
          : <InfoRow label="Đầu phát dùng riêng" value={device.tip ? `${device.tip.code} · cấp ${fmtDate(device.tip.issuedAt)}` : 'Chưa cấp'} />}
        {!patientView && <InfoRow label="Vòng đời" value={LIFECYCLE[device.lifecycle ?? 'ready'].label} />}
        <InfoRow label="Đồng bộ gần nhất" value={device.lastSync ? fmtDateTime(device.lastSync) : 'Chưa từng đồng bộ'} />
        {!patientView && <InfoRow label="Gán cho" value={owner ? `${owner.code}` : 'Chưa gán'} />}
        {!patientView && <InfoRow label="Trạng thái nguồn" value={powerLabel} />}
        </>}
        {patientView && !device.online && <Muted>Số liệu cập nhật khi thiết bị trực tuyến trở lại.</Muted>}
      </Card>
  ) : null;

  return (
    <>
      {device.simulated && <SimBadge />}
      {tech && <Segmented value={tab} onChange={setTab} options={[{ value: 'overview', label: 'Tổng quan' }, { value: 'care', label: 'Bảo trì' }, { value: 'log', label: 'Nhật ký' }]} />}
      {!doctorView && overviewCard}
      {/* Giữ ghi chú chưa gửi và trạng thái thao tác khi bác sĩ xem nhật ký. */}
      {doctorView && <View style={{ display: doctorLog ? 'none' : 'flex' }}>
        <DeviceManageCard device={device} />
      </View>}
      {doctorView && !doctorLog && owner && progressCard}
      {doctorView && !doctorLog && <Card>
        <SectionTitle>Thông tin thiết bị</SectionTitle>
        <View style={{ alignItems: 'flex-start' }}><StatusChip status={cloud} label={cloud.label} /></View>
        <InfoRow label="Đồng bộ gần nhất" value={device.lastSync ? fmtDateTime(device.lastSync) : 'Chưa từng đồng bộ'} />
        <InfoRow label="Trạng thái nguồn" value={powerLabel} />
        <InfoRow label="Đầu phát dùng riêng" value={device.tip ? `${device.tip.code} · cấp ${fmtDate(device.tip.issuedAt)}` : 'Chưa cấp'} />
      </Card>}
      {/* Chăm sóc thiết bị (mẫu myAir). Bệnh nhân chỉ thấy mục đến hạn; kỹ thuật thấy đủ thanh tuổi thọ. */}
      {patientView && patientDue.map((c) => (
        <Card key={c.item.id} style={{ borderWidth: 1.5, borderColor: C.amber }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Ionicons name="construct-outline" size={22} color={C.amber} />
            <Text style={{ flex: 1, fontWeight: '700', color: C.text }}>
              {c.item.doneBy === 'patient' ? `Đến lúc ${c.item.label.toLowerCase()}` : `Cần ${c.item.label.toLowerCase()}`}
            </Text>
          </View>
          <Muted>{c.item.everySessions === 1 ? 'Sau mỗi lần điều trị.' : c.remaining > 0 ? `Còn khoảng ${c.remaining} lần dùng.` : 'Đã đến hạn.'} {c.item.howTo}</Muted>
          {c.item.doneBy === 'patient'
            ? <Button label="Tôi đã làm xong" icon="checkmark" variant="secondary" onPress={() => doCare(c.item.id, c.item.label)} />
            : <Muted>Bác sĩ sẽ làm khi tái khám. Bạn vẫn dùng thiết bị bình thường.</Muted>}
        </Card>
      ))}
      {tech && tab === 'care' && <Card>
        <SectionTitle icon="construct-outline">Chăm sóc thiết bị</SectionTitle>
        {care.map((c) => {
          const pct = Math.max(0, Math.min(1, c.remaining / c.item.everySessions));
          const color = c.due ? bar.red : pct < 0.5 ? bar.amber : bar.green;
          return (
            <View key={c.item.id} style={{ gap: space.xs, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ flex: 1, fontWeight: '600', color: C.text }}>{c.item.label}</Text>
                <Text style={{ color: c.due ? C.red : C.textSoft, fontWeight: c.due ? '700' : '400' }}>
                  {c.item.everySessions === 1 ? (c.due ? `chưa vệ sinh sau ${c.used} phiên` : 'đã vệ sinh sau phiên gần nhất') : c.remaining > 0 ? `còn ~${c.remaining} lần` : `quá ${-c.remaining} lần`}
                </Text>
              </View>
              <View accessible accessibilityRole="progressbar" accessibilityLabel={`${c.item.label}: còn ${Math.max(0, c.remaining)} trên ${c.item.everySessions} lần`} style={{ height: 6, borderRadius: 3, backgroundColor: C.surfaceMuted, overflow: 'hidden' }}>
                <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: color }} />
              </View>
              <Text style={{ fontSize: T.caption, color: doctorView ? C.textSoft : C.textFaint }}>
                {c.item.everySessions === 1 ? 'Sau mỗi phiên' : `Chu kỳ ${c.item.everySessions} phiên`}, {c.item.doneBy === 'patient' ? 'bệnh nhân tự làm' : 'bác sĩ làm'}.{'\n'}Lần gần nhất: {c.lastDone ? fmtDate(c.lastDone) : 'chưa ghi nhận'}
              </Text>
            </View>
          );
        })}
        <Muted>Cách vệ sinh là giả định cho demo, theo hướng dẫn nhà sản xuất khi có.</Muted>
        <Divider />
        <InfoRow label="Vòng đời" value={LIFECYCLE[device.lifecycle ?? 'ready'].label} />
        <Muted>Bác sĩ giao, thu hồi, khử khuẩn, chăm sóc máy và ghi xử lý lỗi. Quản trị chỉ xem.</Muted>
      </Card>}

      {/* Mô phỏng phiên kiểu IoMT cũ, trái phương án S1; chỉ hiện trong bản phát triển. */}
      {__DEV__ && tech && tab === 'log' && <Card>
        <SectionTitle icon="pulse-outline">Mô phỏng thiết bị IoMT (bản phát triển)</SectionTitle>
        <Muted>Chưa có ESP32 thật. Thiết bị không phát khi chưa có đợt, vào ngày nghỉ hoặc khi đã đủ số lần.</Muted>
        <Button
          label="Giả lập một phiên điều trị"
          icon="play-circle-outline"
          variant="secondary"
          onPress={() => {
            const r = simulateSession(device.id);
            if (r.ok) success('Phiên hoàn tất (mô phỏng)', r.message);
            else notify('Thiết bị ngắt / chưa đồng bộ (mô phỏng)', r.message);
          }}
        />
      </Card>}


      {tech && show('overview') && <View style={{ flexDirection: 'row', gap: 10 }}>
        <NumberTile value={sessions.length} label={tech ? 'Số phiên (đã bỏ bản trùng)' : 'Số phiên'} tone="gray" icon="pulse-outline" />
        <NumberTile value={`${totalMin} phút`} label="Tổng thời gian" tone="gray" icon="time-outline" />
      </View>}
      {/* Q06: tiến độ đợt là chỉ số tuân thủ của bệnh nhân, với kỹ thuật chỉ để tham khảo nên thu gọn (trước đây nằm cuối thẻ máy). */}
      {tech && show('overview') && <Card style={{ paddingVertical: 4 }}>
        <Disclosure icon="ribbon-outline" title="Tiến độ đợt điều trị" summary={pr ? `${pr.done}/${pr.total} buổi` : 'Chưa có đợt đang áp dụng'}>
          <View style={{ gap: 8, paddingBottom: 10 }}>
            {!pr ? (
              <Muted>Bệnh nhân chưa có đợt điều trị đang áp dụng.</Muted>
            ) : (
              <>
                <ProgressRows pr={pr} />
                <Muted>Ngày nghỉ không tính là bỏ lỡ.</Muted>
              </>
            )}
          </View>
        </Disclosure>
      </Card>}
      {tech && tab === 'log' && rawCount !== sessions.length && (
        <Muted>Đã bỏ {rawCount - sessions.length} bản ghi thiết bị gửi lại trùng mã phiên.</Muted>
      )}

      {show('log') && (!doctorView || owner) && <Card>
        <SectionTitle icon="calendar-outline">{patientView ? 'Số lần điều trị 7 ngày qua' : '7 ngày gần nhất'}</SectionTitle>
        {/* Ngày sau lần đồng bộ cuối là "chưa có dữ liệu", không phải "không sử dụng" (đặc tả 7.2).
            Các ngày này luôn liền nhau ở cuối khoảng, nên gộp thành một câu thay vì lặp từng dòng. */}
        {unsyncedDays.length > 0 && (
          <Notice icon="cloud-offline-outline">{unsyncedText}</Notice>
        )}
        {/* Ô biểu tượng thay chữ lặp từng dòng: thanh màu = đã điều trị, trăng = nghỉ theo lịch, chấm than = bỏ lỡ. */}
        {syncedDays.map(({ d, n }) => {
          const rest = !!plan && !isScheduled(plan, d);
          const kind = n > 0 ? `${n} lần` : rest ? 'Nghỉ theo lịch' : plan ? 'Bỏ lỡ' : 'Không sử dụng';
          return (
            <View key={d} accessible accessibilityLabel={`${fmtDate(d)}: ${kind}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ minWidth: 46, color: C.textSoft, fontSize: T.caption }}>{fmtDate(d).slice(0, 5)}</Text>
              <View style={{ flex: 1, height: 22, backgroundColor: C.surfaceMuted, borderRadius: 8, overflow: 'hidden', justifyContent: 'center' }}>
                {n > 0 && <View style={{ width: `${(n / maxN) * 100}%`, height: '100%', backgroundColor: C.primary, borderRadius: 8 }} />}
                {n === 0 && <Ionicons name={rest ? 'moon-outline' : 'alert-circle'} size={16} color={rest ? C.textFaint : C.amber} style={{ marginLeft: 8 }} />}
              </View>
              <Text style={{ minWidth: 28, textAlign: 'right', fontWeight: '700', color: C.text }}>{n > 0 ? `${n}×` : ''}</Text>
            </View>
          );
        })}
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}><View style={{ width: 14, height: 10, borderRadius: 3, backgroundColor: C.primary }} /><Text style={{ fontSize: T.caption, color: C.textSoft }}>Đã điều trị</Text></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}><Ionicons name="moon-outline" size={14} color={C.textFaint} /><Text style={{ fontSize: T.caption, color: C.textSoft }}>Nghỉ</Text></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}><Ionicons name="alert-circle" size={14} color={C.amber} /><Text style={{ fontSize: T.caption, color: C.textSoft }}>Bỏ lỡ</Text></View>
        </View>
        {!patientView && <>
        <Divider />
        <SectionTitle icon="list-outline">Phiên sử dụng</SectionTitle>
        {doctorView && owner && <Muted>{`${owner.code} · ${sessions.length} phiên · ${totalMin} phút`}</Muted>}
        {sessions.length === 0 && <Empty text="Chưa có phiên nào được ghi nhận." />}
        {sessions.slice(0, allSessions ? (doctorView ? sessions.length : 30) : 5).map((s) => (
          <View key={s.sessionId} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border, gap: space.xxs }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.s }}>
              <Text style={{ fontWeight: '600', color: C.text }}>{fmtDateTime(s.start)}</Text>
              <Text style={{ color: C.textSoft }}>{s.durationMin} phút</Text>
            </View>
            <Text style={{ fontSize: T.caption, color: doctorView ? C.textSoft : C.textFaint }}>
              {tech
                ? `Mã phiên ${s.sessionId} · ${STATUS[s.status]} · ${SOURCE[s.source]}${s.energyWh !== null ? ` · ${s.energyWh} Wh` : ''}`
                : doctorView ? STATUS[s.status] + ' · ' + SOURCE[s.source] : STATUS[s.status]}
              {(() => {
                const n = data.sessionNotes.find((x) => x.sessionId === s.sessionId);
                return n ? ` · ${noteText(n)}` : '';
              })()}
            </Text>
          </View>
        ))}
        {sessions.length > 5 && <Button label={allSessions ? 'Thu gọn' : `Xem thêm (${(doctorView ? sessions.length : Math.min(sessions.length, 30)) - 5})`} variant="ghost" onPress={() => setAllSessions(!allSessions)} />}
        </>}
      </Card>}
      {doctorView && doctorLog && !owner && <Card>
        <SectionTitle>Phiên sử dụng</SectionTitle>
        <Muted>Thiết bị chưa được giao cho bệnh nhân. Xem các sự kiện của thiết bị bên dưới.</Muted>
      </Card>}
      {(doctorView && doctorLog || tech && tab === 'log') && <DeviceHistoryCard device={device} eventsOnly={doctorView} />}
    </>
  );
}

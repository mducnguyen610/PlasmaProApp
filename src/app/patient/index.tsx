import { inform, notify, success } from '@/lib/dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { DateBadge } from '@/components/DateBadge';
import { HomeBar, HomeGreeting, HomeTiles, type HomeTile } from '@/components/HomeShell';
import { DateTile, TaskRow } from '@/components/items';
import { PlanAckCard } from '@/components/PlanAckCard';
import { Text } from '@/components/Text';
import { TodaySessions, usePatientToday } from '@/components/TodaySessions';
import { Button, Card, Divider, Muted, Screen, SectionTitle, SimBadge } from '@/components/ui';
import { followUpDates, localDay } from '@/lib/course';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { patientHomeCourses } from '@/lib/patientHome';
import { needsPatientAck } from '@/lib/planVersion';
import { computeReminders, scheduleReminders } from '@/lib/reminders';
import { useLookups, useStore } from '@/lib/store';
import { C, size, T } from '@/theme';

// Việc trước mỗi lần chiếu (slide 34: chiếu sau chăm sóc thường quy; S2k 2022: loại dịch tiết, không làm khô vết).
// Nội dung là bản nháp cho demo, cần bác sĩ trong nhóm duyệt.
const BEFORE = ['Rửa tay, thay băng và làm sạch vết thương theo dặn', 'Không lau khô hẳn vết thương', 'Lắp đầu phát riêng của mình'];

/** Cùng thứ tự với thanh dưới (patient/_layout.tsx). */
const TILES: HomeTile[] = [
  { key: 'schedule', title: 'Lịch điều trị', icon: 'calendar-outline', href: '/patient/schedule' },
  { key: 'history', title: 'Hồ sơ và lịch sử', icon: 'document-text-outline', href: '/patient/history' },
  { key: 'device', title: 'Thiết bị', icon: 'plasma-device', href: '/patient/device' },
  { key: 'settings', title: 'Cài đặt', icon: 'settings-outline', href: '/patient/account' },
];

/**
 * 30/11/2026: Trang chủ bệnh nhân theo mẫu Trang chủ bác sĩ (thanh trên navy, dải chào, 4 ô, không có thanh dưới).
 * 01/12/2026: thanh trên, phần chào và ô chức năng dùng chung khung HomeShell với bác sĩ; bỏ hai lối "Lịch điều trị" lặp với ô Lịch điều trị.
 * "Việc hôm nay" đứng đầu: mỗi phiên theo lịch hôm nay của mọi vết là một khối riêng (vị trí vết, khung giờ, trạng thái, bước tiếp
 * theo); hai vết đến lịch cùng ngày thì có hai khối để bệnh nhân tự chọn. Không có phiên thì một câu trạng thái.
 * Ảnh, đánh giá, kết quả từng vết nằm ở Hồ sơ và lịch sử.
 */
export default function PatientHome() {
  const { data, me, addReport } = useStore();
  const { patient, woundsOf, coursePlan, device } = useLookups();
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [openSteps, setOpenSteps] = useState(false);
  const p = patient(me?.patientId);
  const tasks = usePatientToday(p?.id);
  if (!p) return null;
  const today = localDay();
  const reminders = computeReminders(data, p.id, today);
  const upcoming = reminders.filter((r) => r.date >= today);
  const next = upcoming[0];
  const wounds = woundsOf(p.id);
  const { treatingAll, followUp, awaiting } = patientHomeCourses(wounds.map((w) => ({ w, plan: coursePlan(w.id, { patientView: true }) })));
  const retakes = data.images.filter((i) => i.patientId === p.id && i.retakeRequested);
  const dev = device(p.deviceId);
  const lastSyncDay = dev?.lastSync ? localDay(dev.lastSync) : null;
  const toDo = tasks.filter((t) => t.step === 'read' || t.step === 'load' || t.step === 'loaded');
  const nextCheck = followUp?.w.followUpFrom ? followUpDates(followUp.w.followUpFrom).find((x) => x.date >= today) : undefined;

  // Không có phiên hôm nay: một câu trạng thái ngắn theo tình trạng hồ sơ.
  const emptyText = treatingAll.length
    ? 'Hôm nay không có phiên theo lịch.'
    : followUp ? `Vết thương ${followUp.w.code} đã liền. Không cần điều trị plasma nữa.`
    : awaiting ? `Đã dừng điều trị vết ${awaiting.w.code}, chờ bác sĩ xác nhận liền ở lần khám sau.`
    : wounds.length ? 'Chưa có đợt điều trị được bác sĩ xác nhận.' : 'Hồ sơ mới đang chờ bác sĩ phụ trách tiếp nhận và đánh giá.';

  return (
    <Screen header={<HomeBar right={<DateBadge />} />}>
      <HomeGreeting hello="Xin chào" name={p.name ?? p.code} />

      {/* Việc hôm nay: phần đầu tiên sau lời chào. */}
      <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>Việc hôm nay</Text>
      <Card hero testID="viec-hom-nay">
        {/* Phiên bản mới hoặc gia hạn chưa xác nhận đã đọc: thẻ xác nhận đứng trên các phiên (kể cả hôm nay không có phiên), vì gia hạn
            chưa đọc sẽ chặn phiên sau ngày kết thúc cũ. */}
        {treatingAll.filter((c) => c.plan && needsPatientAck(c.plan)).map((c) => <PlanAckCard key={'ack-' + c.w.id} plan={c.plan!} wound={c.w} />)}
        {tasks.length ? <TodaySessions tasks={tasks} /> : (
          <View testID="viec-hom-nay-trong" style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name={followUp ? 'checkmark-done-circle' : 'calendar-clear-outline'} size={26} color={followUp ? C.green : C.textSoft} />
              <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{emptyText}</Text>
            </View>
            {followUp && <Muted>{nextCheck ? `Lần kiểm tra tiếp theo: ${fmtDate(nextCheck.date)} (${nextCheck.days} ngày sau khi liền).` : 'Đã qua các mốc theo dõi.'}</Muted>}
          </View>
        )}
        {!p.deviceId && treatingAll.length > 0 && <Muted>Bạn chưa được cấp thiết bị điều trị. Hãy liên hệ bác sĩ phụ trách.</Muted>}
        {/* Cảnh báo đồng bộ thu thành một chip; chạm để đọc giải thích. */}
        {dev && tasks.length > 0 && lastSyncDay !== today && (
          <Pressable
            onPress={() => inform('Chưa nhận dữ liệu hôm nay', `${dev.lastSync ? `Điện thoại nhận dữ liệu từ máy lần cuối ${fmtDateTime(dev.lastSync)}.` : 'Điện thoại chưa nhận dữ liệu từ máy lần nào.'} Phiên chỉ được ghi khi điện thoại nối cáp với máy trong lúc điều trị. Ngày đã qua mà chưa có dữ liệu hiện là "Chưa đủ dữ liệu", không tính là bỏ lỡ khi chưa đối soát.`)}
            accessibilityRole="button" accessibilityLabel="Chưa nhận dữ liệu hôm nay. Chạm để xem chi tiết"
            style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: size.touch, paddingHorizontal: 12, borderRadius: 999, backgroundColor: C.amberSoft }}>
            <Ionicons name="cloud-offline-outline" size={18} color={C.amber} />
            <Text style={{ color: C.amber, fontWeight: '600', fontSize: T.small }}>Chưa nhận dữ liệu hôm nay</Text>
          </Pressable>
        )}
        {toDo.length > 0 && (
          <View style={{ gap: 10 }}>
            <Divider />
            <Pressable onPress={() => setOpenSteps(!openSteps)} accessibilityRole="button" accessibilityState={{ expanded: openSteps }} accessibilityLabel={`Trước khi điều trị, đã làm ${BEFORE.filter((t) => checked[t]).length} trên ${BEFORE.length} bước`} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Ionicons name="list" size={24} color={C.primary} />
              <Text style={{ flex: 1, fontSize: T.cardTitle, fontWeight: '700', color: C.text }}>Trước khi điều trị</Text>
              <Text style={{ color: BEFORE.every((t) => checked[t]) ? C.green : C.textSoft, fontWeight: '700' }}>{BEFORE.filter((t) => checked[t]).length}/{BEFORE.length}</Text>
              <Ionicons name={openSteps ? 'chevron-up' : 'chevron-down'} size={22} color={C.textSoft} />
            </Pressable>
            {openSteps && BEFORE.map((t) => {
              const on = !!checked[t];
              return (
                <Pressable key={t} onPress={() => setChecked({ ...checked, [t]: !on })} accessibilityRole="checkbox" accessibilityLabel={t} accessibilityState={{ checked: on }} style={({ pressed }) => ({ minHeight: 48, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed ? C.surfaceMuted : 'transparent' })}>
                  <Ionicons name={on ? 'checkbox' : 'square-outline'} size={26} color={on ? C.green : C.textSoft} />
                  <Text style={{ flex: 1, color: C.text }}>{t}</Text>
                </Pressable>
              );
            })}
            <Muted>Nội dung này chỉ mang tính tham khảo. Hãy làm theo hướng dẫn của bác sĩ.</Muted>
          </View>
        )}
        {followUp && (
          <Button label="Báo vết thương mở lại" icon="alert-circle-outline" variant="secondary"
            onPress={async () => {
              try {
                await addReport({ patientId: p.id, kind: 'symptom', woundId: followUp.w.id, content: `Vết thương ${followUp.w.code} (${followUp.w.location}) có dấu hiệu mở lại.` });
              } catch (e) {
                notify('Chưa lưu được', `${e instanceof Error ? e.message : String(e)} Nếu chảy máu, có mủ hoặc sốt, hãy gọi 115 hoặc đến cơ sở y tế.`);
                return;
              }
              success('Đã lưu trên điện thoại', 'Báo cáo chỉ lưu trên điện thoại này, không gửi lên máy chủ. Bác sĩ chỉ xem được báo cáo trên cùng điện thoại. Hãy gọi cho bác sĩ để hẹn khám. Nếu chảy máu, có mủ hoặc sốt, hãy gọi 115 hoặc đến cơ sở y tế, không chờ phản hồi trong ứng dụng.');
            }} />
        )}
      </Card>

      {/* Yêu cầu chụp lại của bác sĩ (ảnh mờ, thiếu thước): chỉ hiện khi có, chạm mở hồ sơ vết. */}
      {retakes.length > 0 && (
        <>
          <SectionTitle>Cần chú ý</SectionTitle>
          <Card>
            {retakes.map((im) => {
              const w = wounds.find((x) => x.id === im.woundId);
              return <TaskRow key={im.id} icon="camera-outline" tone="red" title={`${w ? w.code + ': c' : 'C'}ần hẹn bác sĩ chụp lại ảnh ${im.capture?.sourceDateKnown === false ? 'chưa rõ ngày' : fmtDate(im.captureDate)}`} detail={im.retakeRequested!} onPress={() => (w ? router.push({ pathname: '/wounds/[id]', params: { id: w.id } }) : router.navigate('/patient/history'))} />;
            })}
          </Card>
        </>
      )}

      {/* Lịch hẹn gần nhất: một dòng, chuông bật nhắc. */}
      <Card>
        {next ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <DateTile date={next.date} today={today} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>Lịch hẹn gần nhất</Text>
              <Text style={{ color: C.text, fontWeight: '600' }}>{next.title}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Bật nhắc lịch hẹn trên điện thoại" disabled={busy}
              style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? C.primarySoft : C.surfaceMuted })}
              onPress={async () => {
                setBusy(true);
                try {
                  const r = await scheduleReminders(reminders);
                  if (r.denied) notify('Chưa bật được nhắc', 'Cần cho phép thông báo trong Cài đặt (trình duyệt không hỗ trợ).');
                  else success('Đã đặt nhắc', `${r.scheduled} thông báo lúc 8:00 các ngày hẹn.`);
                } catch (e) {
                  notify('Chưa bật được nhắc', String(e));
                } finally {
                  setBusy(false);
                }
              }}>
              <Ionicons name="notifications-outline" size={24} color={C.primary} />
            </Pressable>
          </View>
        ) : <Muted>Chưa có lịch hẹn.</Muted>}
      </Card>

      {/* 4 ô cùng thứ tự với thanh dưới, cùng kiểu ô với Trang chủ bác sĩ (HomeShell). */}
      <HomeTiles tiles={TILES} />
      <SimBadge />
    </Screen>
  );
}

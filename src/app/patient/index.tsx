import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateBadge } from '@/components/DateBadge';
import { DateTile, TaskRow } from '@/components/items';
import { PlanAckCard } from '@/components/PlanAckCard';
import { Text } from '@/components/Text';
import { TodaySessions, usePatientToday } from '@/components/TodaySessions';
import { Button, Card, Divider, HeaderToneContext, Muted, Screen, SectionTitle, SimBadge, TextLink, type IconName } from '@/components/ui';
import { followUpDates, localDay } from '@/lib/course';
import { notify } from '@/lib/dialog';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { patientHomeCourses } from '@/lib/patientHome';
import { needsPatientAck } from '@/lib/planVersion';
import { computeReminders, scheduleReminders } from '@/lib/reminders';
import { useLookups, useStore } from '@/lib/store';
import { C, radius, size, T } from '@/theme';

// Việc trước mỗi lần chiếu (slide 34: chiếu sau chăm sóc thường quy; S2k 2022: loại dịch tiết, không làm khô vết).
// Nội dung là bản nháp cho demo, cần bác sĩ trong nhóm duyệt.
const BEFORE = ['Rửa tay, thay băng và làm sạch vết thương theo dặn', 'Không lau khô hẳn vết thương', 'Lắp đầu phát riêng của mình'];

type Tile = { key: string; title: string; icon: IconName; href: string };
/** Cùng thứ tự với thanh dưới (patient/_layout.tsx). */
const TILES: Tile[] = [
  { key: 'schedule', title: 'Lịch điều trị', icon: 'calendar-outline', href: '/patient/schedule' },
  { key: 'history', title: 'Hồ sơ và lịch sử', icon: 'document-text-outline', href: '/patient/history' },
  { key: 'device', title: 'Thiết bị', icon: 'hardware-chip-outline', href: '/patient/device' },
  { key: 'settings', title: 'Cài đặt', icon: 'settings-outline', href: '/patient/account' },
];

/**
 * 30/11/2026: Trang chủ bệnh nhân theo mẫu Trang chủ bác sĩ (thanh trên navy, dải chào, 4 ô, không có thanh dưới).
 * "Việc hôm nay" đứng đầu: mỗi phiên theo lịch hôm nay của mọi vết là một khối riêng (vị trí vết, khung giờ, trạng thái, bước tiếp
 * theo); hai vết đến lịch cùng ngày thì có hai khối để bệnh nhân tự chọn. Không có phiên thì một câu trạng thái và lối sang Lịch điều trị.
 * Ảnh, đánh giá, kết quả từng vết nằm ở Hồ sơ và lịch sử.
 */
export default function PatientHome() {
  const { data, me, addReport } = useStore();
  const { patient, woundsOf, coursePlan, device } = useLookups();
  const insets = useSafeAreaInsets();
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
  const name = p.name.split(' ').slice(-1)[0];

  // Không có phiên hôm nay: một câu trạng thái ngắn theo tình trạng hồ sơ.
  const emptyText = treatingAll.length
    ? 'Hôm nay không có phiên theo lịch.'
    : followUp ? `Vết thương ${followUp.w.code} đã liền. Không cần điều trị plasma nữa.`
    : awaiting ? `Đã dừng điều trị vết ${awaiting.w.code}, chờ bác sĩ xác nhận liền ở lần khám sau.`
    : wounds.length ? 'Chưa có đợt điều trị được bác sĩ xác nhận.' : 'Hồ sơ mới đang chờ bác sĩ phụ trách tiếp nhận và đánh giá.';

  return (
    <Screen header={
      <HeaderToneContext.Provider value="dark">
        <View style={{ backgroundColor: C.navy, paddingTop: insets.top + 12, paddingBottom: 12, paddingHorizontal: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: C.brandMint, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="pulse" size={18} color={C.navy} /></View>
            <Text accessibilityRole="header" style={{ flex: 1, color: C.onPrimary, fontWeight: '700', fontSize: T.titleM }}>Plasma Pro</Text>
            <DateBadge />
          </View>
        </View>
      </HeaderToneContext.Provider>
    }>
      <View testID="dai-chao" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.card, backgroundColor: C.primarySoft }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>{`Chào ${name}`}</Text>
          <Text style={{ color: C.textSoft, fontSize: T.small }}>{`${p.name} · ${p.code}`}</Text>
        </View>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="bandage" size={28} color={C.primary} />
        </View>
      </View>

      {/* Việc hôm nay: phần đầu tiên sau lời chào. */}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontSize: T.titleM, fontWeight: '700' }}>Việc hôm nay</Text>
        <TextLink label="Lịch điều trị" accessibilityLabel="Mở Lịch điều trị" onPress={() => router.navigate('/patient/schedule')} />
      </View>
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
            <TextLink label="Xem Lịch điều trị" onPress={() => router.navigate('/patient/schedule')} />
          </View>
        )}
        {!p.deviceId && treatingAll.length > 0 && <Muted>Chưa được giao máy điều trị. Liên hệ bác sĩ phụ trách.</Muted>}
        {/* Cảnh báo đồng bộ thu thành một chip; chạm để đọc giải thích. */}
        {dev && tasks.length > 0 && lastSyncDay !== today && (
          <Pressable
            onPress={() => notify('Chưa nhận dữ liệu hôm nay', `${dev.lastSync ? `Điện thoại nhận dữ liệu từ máy lần cuối ${fmtDateTime(dev.lastSync)}.` : 'Điện thoại chưa nhận dữ liệu từ máy lần nào.'} Phiên chỉ được ghi khi điện thoại nối cáp với máy trong lúc điều trị. Ngày đã qua mà chưa có dữ liệu hiện là "Chưa đủ dữ liệu", không tính là bỏ lỡ khi chưa đối soát.`)}
            accessibilityRole="button" accessibilityLabel="Chưa đồng bộ hôm nay. Chạm để xem chi tiết"
            style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: size.touch, paddingHorizontal: 12, borderRadius: 999, backgroundColor: C.amberSoft }}>
            <Ionicons name="cloud-offline-outline" size={18} color={C.amber} />
            <Text style={{ color: C.amber, fontWeight: '600', fontSize: T.small }}>Chưa đồng bộ hôm nay</Text>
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
            <Muted>Hướng dẫn chung (tham khảo), không thay lời dặn của bác sĩ.</Muted>
          </View>
        )}
        {followUp && (
          <Button label="Báo vết thương mở lại" icon="alert-circle-outline" variant="secondary"
            onPress={async () => {
              try {
                await addReport({ patientId: p.id, kind: 'symptom', woundId: followUp.w.id, content: `Vết thương ${followUp.w.code} (${followUp.w.location}) có dấu hiệu mở lại.` });
              } catch (e) {
                notify('Chưa gửi được', `${e instanceof Error ? e.message : String(e)} Nếu chảy máu, có mủ hoặc sốt, hãy gọi 115 hoặc đến cơ sở y tế.`);
                return;
              }
              notify('Đã lưu trên điện thoại', 'Báo cáo chỉ lưu trên điện thoại này, chưa gửi lên máy chủ; bác sĩ phụ trách thấy khi xem trên cùng máy. Hãy gọi cho bác sĩ để hẹn khám. Nếu chảy máu, có mủ hoặc sốt, hãy gọi 115 hoặc đến cơ sở y tế, không chờ phản hồi trong ứng dụng.');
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
                  notify(r.denied ? 'Chưa bật được nhắc' : 'Đã đặt nhắc', r.denied ? 'Cần cho phép thông báo trong Cài đặt (trình duyệt không hỗ trợ).' : `${r.scheduled} thông báo lúc 8:00 các ngày hẹn.`);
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

      {/* 4 ô cùng thứ tự với thanh dưới. */}
      <View testID="o-chuc-nang" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {TILES.map((t) => (
          <Pressable key={t.key} testID={`o-${t.key}`} accessibilityRole="button" accessibilityLabel={t.title} onPress={() => router.navigate(t.href as never)}
            style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', minHeight: 112, borderRadius: radius.card, borderWidth: 1, borderColor: C.border, backgroundColor: pressed ? C.primarySoft : C.card, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 })}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={t.icon} size={26} color={C.primary} />
            </View>
            <Text style={{ color: C.text, fontWeight: '700', fontSize: T.body, textAlign: 'center' }}>{t.title}</Text>
          </Pressable>
        ))}
      </View>
      <SimBadge />
    </Screen>
  );
}

import { inform, notify, success } from '@/lib/dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';

import { useActivityDay } from '@/components/ActivityHeading';
import { HomeAlert, HomeBar } from '@/components/HomeShell';
import { doseLine, NextSession, WeekCard } from '@/components/PlanWeek';
import { scheduleDays } from '@/components/ScheduleItemList';
import { TabActions } from '@/components/TabActions';
import { Text } from '@/components/Text';
import { TodaySessions, usePatientToday } from '@/components/TodaySessions';
import { Button, Card, LinkRow, ListCard, Muted, Screen, Section, SimBadge, TextLink } from '@/components/ui';
import { WoundRecordCard } from '@/components/WoundRecordCard';
import { recordDay } from '@/lib/activityGroups';
import { addDays, followUpDates, localDay } from '@/lib/course';
import { fmtDate, fmtDateTime, longDay } from '@/lib/format';
import { patientHomeCourses } from '@/lib/patientHome';
import { ownName } from '@/lib/patientIdentity';
import { reconciledThrough } from '@/lib/patientSessions';
import { patientTasks } from '@/lib/patientTasks';
import { woundInline, woundShortName } from '@/lib/woundLocation';
import { computeReminders } from '@/lib/reminders';
import { scheduleItems } from '@/lib/sessionSchedule';
import { weekDays, weekOf } from '@/lib/planWeek';
import { EXPIRED_TEXT, hasExpiredPlan } from '@/lib/planLifecycle';
import { useLookups, useStore } from '@/lib/store';
import { C, space, T } from '@/theme';

/**
 * Trang chủ bệnh nhân. Thứ tự theo mức cần thiết: cảnh báo, nhắc hẹn hôm nay, phiên hôm nay hoặc buổi tiếp theo, tuần này,
 * việc cần làm, vết thương đang theo dõi, ghi chú của bác sĩ, báo bất thường. Mục không có dữ liệu thì không hiện, trừ phiên điều trị.
 * 26/12/2026: bỏ "Truy cập nhanh" và "Hỗ trợ" vì trùng thanh tab, nút trợ giúp và menu ba chấm.
 */
export default function PatientHome() {
  const { data, me, server, addReport } = useStore();
  const { patient, account, woundsOf, coursePlan, sessionsOfPatient, device } = useLookups();
  const today = useActivityDay();
  const p = patient(me?.patientId);
  const sessions = usePatientToday(p?.id);
  if (!p) return null;

  const wounds = woundsOf(p.id);
  const todo = patientTasks(data, p.id);
  const { treatingAll, followUp, awaiting } = patientHomeCourses(wounds.map((w) => ({ w, plan: coursePlan(w.id, { patientView: true }) })));
  const dev = device(p.deviceId);
  const stale = !!dev && sessions.length > 0 && (dev.lastSync ? localDay(dev.lastSync) : null) !== today;
  const nextDay = sessions.length ? undefined : scheduleDays(scheduleItems({
    plans: data.plans, wounds, patientId: p.id, sessions: sessionsOfPatient(p.id), changes: data.sessionChanges ?? [], live: data.liveSessions,
    today, from: addDays(today, 1), to: addDays(today, 30), confirmedOnly: true, reconciledThrough: reconciledThrough(),
  }).filter((x) => x.status === 'upcoming'))[0];
  // Phiên bản chưa đọc đã có nút "Đọc phác đồ" ở phiên hôm nay thì không nhắc lại lần nữa.
  const unread = todo.plans.filter((plan) => !sessions.some((t) => t.step === 'read' && t.item.woundId === plan.woundId));
  const week = weekOf(today);
  const weekItems = scheduleItems({ plans: data.plans, wounds, patientId: p.id, sessions: sessionsOfPatient(p.id), changes: data.sessionChanges ?? [], live: data.liveSessions, today, from: week[0], to: week[6], confirmedOnly: true, reconciledThrough: reconciledThrough() });
  const nextPlan = nextDay?.items.length === 1 ? coursePlan(nextDay.items[0].woundId, { patientView: true }) : undefined;
  const nextDetail = nextPlan ? doseLine(nextPlan) : `${nextDay?.items.length ?? 0} phiên`;
  const visits = computeReminders(data, p.id, today).filter(r => r.date >= today && r.kind !== 'retake');
  const due = visits.filter(r => r.date === today);
  const reminders = due.length ? due : visits.slice(0, 1);
  const leadWithReminder = !sessions.length && due.length > 0;
  const reminderCard = reminders.length > 0 && <Section title="Lịch dự kiến" testID="lich-hen">
    <ListCard>
      {reminders.map(r => <LinkRow key={r.id} icon="calendar-outline" tone="blue"
        accessibilityLabel={`${longDay(r.date, today)}. ${r.homeTitle ?? r.title}. Dự kiến. Chạm để xem và bật nhắc lịch.`}
        title={longDay(r.date, today)} sub={r.homeTitle ?? r.title}
        onPress={() => router.push('/notifications')} />)}
    </ListCard>
  </Section>;
  const nextCheck = followUp?.w.followUpFrom ? followUpDates(followUp.w.followUpFrom).find((x) => x.date >= today) : undefined;
  const tracked = wounds.filter((w) => w.status !== 'closed').sort((a, b) => a.code.localeCompare(b.code));
  const note = data.evaluations.filter((e) => e.visibleToPatient && !!e.instructions?.trim() && wounds.some((w) => w.id === e.woundId))
    .sort((a, b) => b.date.localeCompare(a.date) || data.evaluations.indexOf(b) - data.evaluations.indexOf(a))[0];
  const noteWound = note && wounds.find((w) => w.id === note.woundId);

  const emptyText = treatingAll.length
    ? 'Không có phiên theo lịch trong 30 ngày tới.'
    : followUp ? `Vết thương ở ${woundInline(followUp.w)} đã liền. Không cần điều trị plasma nữa.`
    : awaiting ? `Đã dừng điều trị vết ở ${woundInline(awaiting.w)}, chờ bác sĩ xác nhận liền ở lần khám sau.`
    : hasExpiredPlan(data.plans, p.id) ? EXPIRED_TEXT
    : wounds.length ? 'Bác sĩ chưa xác nhận phác đồ.' : 'Hồ sơ đang chờ bác sĩ tiếp nhận.';

  const reopen = async () => {
    if (!followUp) return;
    try {
      await addReport({ patientId: p.id, kind: 'symptom', woundId: followUp.w.id, content: `Vết thương ${followUp.w.code} (${followUp.w.location}) có dấu hiệu mở lại.` });
    } catch (e) {
      notify('Chưa lưu được', `${e instanceof Error ? e.message : String(e)}\nNếu chảy máu, có mủ hoặc sốt, hãy gọi 115 hoặc đến cơ sở y tế.`);
      return;
    }
    success('Đã lưu báo cáo', `${server ? 'Báo cáo được gửi lên máy chủ (mất mạng thì gửi sau).' : 'Báo cáo chỉ lưu trên điện thoại này.'} Hãy gọi cho bác sĩ để hẹn khám.\nNếu chảy máu, có mủ hoặc sốt, hãy gọi 115 hoặc đến cơ sở y tế.`);
  };

  return (
    <Screen rememberScroll="home" header={<HomeBar subtitle={ownName(p)} right={
      <TabActions title="Khác" testID="menu-trang-chu" label="Thao tác khác trên Trang chủ" items={[
        { label: 'Hướng dẫn sử dụng', icon: 'help-circle-outline', onPress: () => router.push('/help'), testID: 'menu-huong-dan' },
        { label: 'Cài đặt', icon: 'settings-outline', onPress: () => router.navigate('/patient/account'), testID: 'menu-cai-dat' },
      ]} />} />}>
      {(todo.fault || (!dev && treatingAll.length > 0)) && <View style={{ gap: space.s }} testID="canh-bao">
        {todo.fault && <HomeAlert tone="red" testID="canh-bao-may" text={`Máy ${todo.fault.code} đang báo lỗi. Mở Thiết bị để xem cách xử lý.`} onPress={() => router.navigate('/patient/device')} />}
        {!dev && treatingAll.length > 0 && <HomeAlert icon="plasma-device" text="Bạn chưa được giao máy điều trị. Hãy liên hệ bác sĩ phụ trách." />}
      </View>}

      {leadWithReminder && reminderCard}
      {nextDay ? <View testID="viec-hom-nay"><NextSession date={nextDay.date} today={today} detail={nextDetail} /></View> : <Section testID="viec-hom-nay" title="Phiên hôm nay">
        <Card>
          {sessions.length ? <TodaySessions tasks={sessions} /> : (
            <View testID="viec-hom-nay-trong" style={{ gap: space.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                <Ionicons name={followUp ? 'checkmark-done-circle' : 'calendar-clear-outline'} size={24} color={followUp ? C.green : C.textSoft} />
                <Text style={{ flex: 1, color: C.text }}>{emptyText}</Text>
              </View>
              {followUp && <Muted>{nextCheck ? `Lần kiểm tra tiếp theo: ${fmtDate(nextCheck.date)}.` : 'Đã qua các mốc kiểm tra.'}</Muted>}
            </View>
          )}
          {stale && <TextLink label="Chưa nhận dữ liệu hôm nay" onPress={() => inform('Chưa nhận dữ liệu hôm nay',
            `${dev?.lastSync ? `Điện thoại nhận dữ liệu từ máy lần cuối lúc ${fmtDateTime(dev.lastSync)}.` : 'Điện thoại chưa nhận dữ liệu từ máy.'}\nPhiên chỉ được ghi khi điện thoại nối cáp với máy trong lúc điều trị.`)} />}
          {followUp && <Button label="Báo vết thương mở lại" icon="alert-circle-outline" variant="secondary" onPress={() => void reopen()} />}
        </Card>
      </Section>}
      {treatingAll.length > 0 && <WeekCard days={weekDays(weekItems, today)} today={today} />}
      {!leadWithReminder && reminderCard}

      {(unread.length > 0 || todo.retakes.length > 0) && <Section testID="viec-can-lam" title="Việc cần làm">
        {unread.length > 0 && <ListCard>
          {unread.map((plan) => <LinkRow key={plan.id} testID="doc-phac-do" icon="document-text-outline" tone="amber" title="Đọc phác đồ mới"
            sub={woundShortName(wounds.find((w) => w.id === plan.woundId) ?? wounds[0])}
            onPress={() => router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, ...(plan.woundId ? { woundId: plan.woundId } : {}) } })} />)}
        </ListCard>}
        {todo.retakes.length > 0 && <ListCard>
          {todo.retakes.map((im) => {
            const w = wounds.find((x) => x.id === im.woundId);
            return <LinkRow key={im.id} icon="camera-outline" tone="amber" title={`Hẹn bác sĩ chụp lại ảnh${w ? ` · ${woundShortName(w)}` : ''}`} sub={im.retakeRequested}
              onPress={() => (w ? router.push({ pathname: '/wounds/[id]', params: { id: w.id } }) : router.navigate('/patient/history'))} />;
          })}
        </ListCard>}
      </Section>}

      {tracked.length > 0 && <Section testID="theo-doi-vet-thuong" title="Theo dõi vết thương">
        {tracked.map((w) => <WoundRecordCard key={w.id} wound={w} today={today} />)}
      </Section>}

      {note && noteWound && <Section testID="ghi-chu-bac-si" title="Ghi chú của bác sĩ">
        <Card accessibilityLabel={`Ghi chú của ${account(note.doctorId)?.name ?? 'bác sĩ'}, ${recordDay(note.date, today)}. ${note.instructions}. Chạm để đọc đầy đủ`}
          onPress={() => router.push({ pathname: '/wound-history/[woundId]/ban-ghi/[recordId]', params: { woundId: noteWound.id, recordId: note.id, loai: 'danh-gia' } })}>
          <Text numberOfLines={4} style={{ color: C.text }}>{note.instructions}</Text>
          <Text style={{ color: C.textSoft, fontSize: T.small }}>{[account(note.doctorId)?.name ?? 'Bác sĩ', woundShortName(noteWound), recordDay(note.date, today)].join(' · ')}</Text>
        </Card>
      </Section>}

      <ListCard>
        <LinkRow testID="loi-vao-bao-bat-thuong" icon="warning-outline" tone="amber" title="Báo bất thường" onPress={() => router.push({ pathname: '/report', params: { kind: 'symptom' } })} />
      </ListCard>
      <SimBadge />
    </Screen>
  );
}

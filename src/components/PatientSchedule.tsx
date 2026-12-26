import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useActivityDay } from '@/components/ActivityHeading';
import { AdherenceCalendar } from '@/components/AdherenceCalendar';
import { NoAccess } from '@/components/Guard';
import { DateTile } from '@/components/items';
import { ScheduleItemList, scheduleDays } from '@/components/ScheduleItemList';
import { SessionHistory, SessionNotePanel } from '@/components/SessionHistory';
import { TabActions } from '@/components/TabActions';
import { Text } from '@/components/Text';
import { Button, Card, Choices, Disclosure, Header, LinkRow, ListCard, Muted, Notice, Screen, Section, Segmented } from '@/components/ui';
import { recordMoment } from '@/lib/activityGroups';
import { addDays, courseProgress, followUpDates, sessionsForWound } from '@/lib/course';
import { fmtDate, longDay, PLAN_STATUS } from '@/lib/format';
import { reconciledThrough } from '@/lib/patientSessions';
import { computeReminders } from '@/lib/reminders';
import { scheduleItems } from '@/lib/sessionSchedule';
import { useLookups, useStore } from '@/lib/store';
import { woundDisplayName } from '@/lib/woundLocation';
import { C, space, T } from '@/theme';

type Part = 'next' | 'done';

function Milestones({ rows, today, flat }: { flat?: boolean; rows: { id: string; date: string; title: string; body?: string }[]; today: string }) {
  return <ListCard flat={flat}>{rows.map((r) => (
    <View key={r.id} accessible accessibilityLabel={[fmtDate(r.date), r.title, r.body].filter(Boolean).join('. ')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m }}>
      <DateTile date={r.date} today={today} />
      <View style={{ flex: 1, gap: space.xxs }}>
        <Text style={{ color: C.text, fontWeight: '600' }}>{r.title}</Text>
        {r.body ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{r.body}</Text> : null}
      </View>
    </View>
  ))}</ListCard>;
}

/**
 * Lịch điều trị của bệnh nhân. "Sắp tới": ngày gần nhất, các ngày tiếp theo, lịch tháng, mốc tái khám dự kiến.
 * "Đã thực hiện": các phiên máy đã ghi, nơi ghi cảm giác sau phiên. Tuyến /schedule cũ chuyển hướng về đây, giữ tham số.
 */
export function PatientSchedule() {
  const { data, me } = useStore();
  const { patient, sessionsOfPatient, woundsOf, coursePlan } = useLookups();
  // Màn theo dõi phiên và thông báo mở màn này kèm mã phiên để ghi cảm giác ngay.
  const { sessionId, woundId: woundParam } = useLocalSearchParams<{ sessionId?: string; woundId?: string }>();
  const [opened, setOpened] = useState(sessionId);
  const [part, setPart] = useState<Part>(sessionId ? 'done' : 'next');
  const [noteFor, setNoteFor] = useState<string | null>(sessionId ?? null);
  // Vết thương của lịch tháng do bệnh nhân chọn (hoặc màn trước truyền), không tự lấy vết đầu tiên khi có nhiều vết.
  const [pick, setPick] = useState<string | undefined>(woundParam);
  const [showWeek, setShowWeek] = useState(false);
  const [showMonth, setShowMonth] = useState(false);
  const today = useActivityDay();
  // Tab được giữ khi chuyển màn: mã phiên mới từ màn khác vẫn phải mở đúng biểu mẫu.
  if (sessionId !== opened) {
    setOpened(sessionId);
    if (sessionId) { setPart('done'); setNoteFor(sessionId); }
  }
  const p = patient(me?.patientId);
  if (me?.role !== 'patient' || !p) return <NoAccess />;

  const wounds = woundsOf(p.id);
  const sessions = sessionsOfPatient(p.id);
  const recon = reconciledThrough();
  const reminders = computeReminders(data, p.id, today);
  const upcoming = reminders.filter((r) => r.date >= today).slice(0, 5);
  const days = scheduleDays(scheduleItems({ plans: data.plans, wounds, patientId: p.id, sessions, changes: data.sessionChanges ?? [], live: data.liveSessions, today, from: today, to: addDays(today, 7), confirmedOnly: true, reconciledThrough: recon }));
  const [nearest, ...later] = days;
  // Đợt đang áp dụng; nếu không có thì đợt gần nhất (đã dừng hoặc kết thúc) để vẫn xem lại được lịch đã làm.
  const courses = wounds.map((w) => ({ w, plan: coursePlan(w.id, { patientView: true }) })).filter((c) => c.plan)
    .sort((a, b) => a.w.code.localeCompare(b.w.code));
  const course = courses.find((c) => c.w.id === pick) ?? (courses.length === 1 ? courses[0] : undefined);
  // Chỉ mở biểu mẫu cho phiên của chính bệnh nhân đang đăng nhập.
  const noteSession = noteFor ? sessions.find((s) => s.sessionId === noteFor) : undefined;
  // Mốc đã qua lấy từ ngày đã lưu. Ứng dụng không có dữ liệu "đã đi khám" nên không đánh dấu đã hay chưa.
  const past = [
    ...data.evaluations
      .filter((e) => e.visibleToPatient && e.nextReview && e.nextReview < today && wounds.some((w) => w.id === e.woundId))
      .map((e) => ({ id: 'rv-' + e.id, date: e.nextReview!, title: 'Tái đánh giá với bác sĩ', body: woundDisplayName(wounds.find((w) => w.id === e.woundId)!, data.wounds) })),
    ...wounds.filter((w) => w.followUpFrom).flatMap((w) => followUpDates(w.followUpFrom!).filter((x) => x.date < today)
      .map((x) => ({ id: `fu-${w.id}-${x.days}`, date: x.date, title: 'Kiểm tra sau điều trị', body: `${woundDisplayName(w, data.wounds)} · ${x.days} ngày sau khi liền` }))),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);

  return <Screen rememberScroll="schedule" header={<Header title="Lịch điều trị" rightInline right={
    <TabActions topic="schedule" title="Lịch điều trị" label="Thao tác khác trong mục Lịch điều trị" testID="menu-lich" items={[
      { label: 'Xem mốc tái khám và nhắc lịch', icon: 'notifications-outline', testID: 'menu-nhac-lich', onPress: () => router.push('/notifications') },
      { label: 'Lưu ảnh sau điều trị', icon: 'camera-outline', testID: 'menu-anh-sau-phien', onPress: () => router.push('/patient-photo') },
    ]} />} />}>
    <Segmented<Part> value={part} onChange={setPart} options={[{ value: 'next', label: 'Sắp tới' }, { value: 'done', label: 'Đã thực hiện' }]} />

    {/* Giữ cả hai phần khi đổi tab để không mất ngày đang chọn và ghi chú chưa lưu. */}
    <View testID="phan-sap-toi" style={{ display: part === 'next' ? 'flex' : 'none', gap: space.xl }}>
      <Section testID="ngay-gan-nhat" title={nearest ? longDay(nearest.date, today) : 'Phiên theo lịch'}
        right={nearest ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{`${nearest.items.length} phiên`}</Text> : undefined}>
        {nearest ? <ScheduleItemList items={nearest.items} wounds={wounds} today={today} />
          : <Card><Muted>Không có phiên theo lịch trong 7 ngày tới.</Muted></Card>}
      </Section>
      {later.length > 0 && <Button variant="secondary" icon={showWeek ? 'chevron-up' : 'chevron-down'} label={showWeek ? 'Thu gọn lịch' : 'Xem các ngày tiếp theo'} onPress={() => setShowWeek(!showWeek)} />}
      {showWeek && later.map((d) => <Section key={d.date} title={longDay(d.date, today)}><ScheduleItemList items={d.items} wounds={wounds} today={today} /></Section>)}

      {courses.length > 0 && <Section title="Đợt điều trị">
        <ListCard>
          {courses.map(({ w, plan }) => {
            const pr = courseProgress(plan!, sessionsForWound(sessions, w.id), today, recon);
            return <LinkRow key={w.id} testID={`dot-dieu-tri-${w.code}`} icon="document-text-outline" tone="blue" title={woundDisplayName(w, data.wounds)}
              sub={`Đã thực hiện ${pr.done}/${pr.total} phiên${plan!.status === 'active' ? '' : ` · ${PLAN_STATUS[plan!.status].label}`}`}
              accessibilityLabel={`Phác đồ ${woundDisplayName(w, data.wounds)}, đã thực hiện ${pr.done} trên ${pr.total} phiên. Mở phác đồ`}
              onPress={() => router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } })} />;
          })}
        </ListCard>
        <Button variant="secondary" icon="calendar-outline" label={showMonth ? 'Ẩn lịch tháng' : 'Xem lịch tháng'} onPress={() => setShowMonth(!showMonth)} />
        <View testID="lich-thang" style={{ display: showMonth ? 'flex' : 'none', gap: space.m }}>
          {courses.length > 1 && <Choices value={course?.w.id ?? ''} options={courses.map((c) => ({ value: c.w.id, label: woundDisplayName(c.w, data.wounds) }))} onChange={setPick} />}
          {course ? <AdherenceCalendar key={course.w.id} sessions={sessionsForWound(sessions, course.w.id)} plan={course.plan} lastSyncDay={recon} reminders={reminders} canEdit />
            : <Muted>Chọn một vết thương để xem lịch tháng.</Muted>}
        </View>
      </Section>}

      <Section title="Mốc dự kiến" caption="Hãy xác nhận lại ngày với bác sĩ." testID="moc-du-kien">
        {upcoming.length ? <Milestones rows={upcoming.map(r => ({ ...r, body: r.shortBody ?? r.body }))} today={today} /> : <Card><Muted>Chưa có mốc dự kiến.</Muted></Card>}
      </Section>
    </View>

    <View testID="phan-da-thuc-hien" style={{ display: part === 'done' ? 'flex' : 'none', gap: space.xl }}>
      {noteSession && <Card testID="ghi-cam-giac-phien-vua-xong">
        <Text accessibilityRole="header" style={{ fontSize: T.cardTitle, fontWeight: '700', color: C.text }}>Ghi cảm giác sau phiên</Text>
        <Muted>{`Phiên ${recordMoment(noteSession.start, today)}, ${noteSession.durationMin} phút.`}</Muted>
        <SessionNotePanel key={noteSession.sessionId} session={noteSession} onDone={() => setNoteFor(null)} />
      </Card>}
      <SessionHistory sessions={sessions} wounds={wounds} today={today} emptyText="Chưa có phiên điều trị nào được ghi." />
      {sessions.length > 0 && <Notice tone="gray" icon="phone-portrait-outline">Các phiên được lưu trên điện thoại này, chưa đồng bộ máy chủ.</Notice>}
      {past.length > 0 && <Card>
        <Disclosure icon="time-outline" title="Mốc đã qua" summary={`${past.length} mốc gần nhất`}><Milestones flat rows={past} today={today} /></Disclosure>
      </Card>}
    </View>
  </Screen>;
}

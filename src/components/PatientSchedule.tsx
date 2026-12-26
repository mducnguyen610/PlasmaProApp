import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useActivityDay } from '@/components/ActivityHeading';
import { AdherenceCalendar } from '@/components/AdherenceCalendar';
import { NoAccess } from '@/components/Guard';
import { FlatRow, FlatRows, LeadBlock } from '@/components/Lead';
import { SessionHistory, SessionNotePanel } from '@/components/SessionHistory';
import { TabActions } from '@/components/TabActions';
import { Text } from '@/components/Text';
import { TodayLead, usePatientToday } from '@/components/TodaySessions';
import { Card, Choices, Disclosure, Header, Muted, Screen, Section } from '@/components/ui';
import { addDays, courseProgress, followUpDates, localDay, sessionsForWound } from '@/lib/course';
import { PLAN_STATUS } from '@/lib/format';
import { dayLong, dayPast, dayShort } from '@/lib/patientDate';
import { reconciledThrough } from '@/lib/patientSessions';
import { timeWindowText } from '@/lib/patientToday';
import { weekOf } from '@/lib/planWeek';
import { computeReminders } from '@/lib/reminders';
import { scheduleItems, SLOT_STATUS } from '@/lib/sessionSchedule';
import { useLookups, useStore } from '@/lib/store';
import { woundDisplayName, woundInline } from '@/lib/woundLocation';
import { C, numeric, space, T } from '@/theme';

/** Một ngày trong danh sách: ngày in đậm, bên dưới là các buổi và mốc hẹn của ngày đó. */
function DayRow({ date, today, lines }: { date: string; today: string; lines: { key: string; text: string; note?: string }[] }) {
  const day = dayLong(date, today);
  return <View testID={`ngay-${date}`} accessible accessibilityLabel={[day, ...lines.flatMap((l) => [l.text, l.note])].filter(Boolean).join('. ')} style={{ paddingVertical: space.m, gap: space.xxs }}>
    <Text style={[{ color: C.text, fontWeight: '600' }, numeric]}>{day}</Text>
    {lines.map((l) => <Text key={l.key} style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{l.text}{l.note ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{`. ${l.note}`}</Text> : null}</Text>)}
  </View>;
}

/**
 * Lịch điều trị của bệnh nhân (26/12/2026): một danh sách theo ngày gồm cả buổi điều trị và mốc hẹn. Việc hôm nay ở khối đầu màn,
 * rồi "Tuần này", "Sau đó"; lịch tháng và các buổi đã làm (nơi ghi cảm giác sau phiên) mở khi cần. Tuyến /schedule cũ chuyển hướng về đây, giữ tham số.
 */
export function PatientSchedule() {
  const { data, me } = useStore();
  const { patient, sessionsOfPatient, woundsOf, coursePlan } = useLookups();
  // Màn theo dõi phiên và thông báo mở màn này kèm mã phiên để ghi cảm giác ngay.
  const { sessionId, woundId: woundParam } = useLocalSearchParams<{ sessionId?: string; woundId?: string }>();
  const [opened, setOpened] = useState(sessionId);
  const [showDone, setShowDone] = useState(!!sessionId);
  const [noteFor, setNoteFor] = useState<string | null>(sessionId ?? null);
  // Vết thương của lịch tháng do bệnh nhân chọn (hoặc màn trước truyền), không tự lấy vết đầu tiên khi có nhiều vết.
  const [pick, setPick] = useState<string | undefined>(woundParam);
  const [showMonth, setShowMonth] = useState(false);
  const today = useActivityDay();
  const tasks = usePatientToday(me?.patientId);
  // Tab được giữ khi chuyển màn: mã phiên mới từ màn khác vẫn phải mở đúng biểu mẫu.
  if (sessionId !== opened) {
    setOpened(sessionId);
    if (sessionId) { setShowDone(true); setNoteFor(sessionId); }
  }
  const p = patient(me?.patientId);
  if (me?.role !== 'patient' || !p) return <NoAccess />;

  const wounds = woundsOf(p.id);
  const sessions = sessionsOfPatient(p.id);
  const recon = reconciledThrough();
  const reminders = computeReminders(data, p.id, today);
  const upcoming = reminders.filter((r) => r.date >= today && r.kind !== 'retake');
  const retakes = reminders.filter((r) => r.kind === 'retake');
  const slots = scheduleItems({ plans: data.plans, wounds, patientId: p.id, sessions, changes: data.sessionChanges ?? [], live: data.liveSessions, today, from: addDays(today, 1), to: addDays(today, 7), confirmedOnly: true, reconciledThrough: recon });
  const where = (id: string) => { const w = wounds.find((x) => x.id === id); return w ? woundInline(w) : ''; };
  const lines = [
    ...slots.map((it) => ({ date: it.date, key: it.key, text: ['Buổi điều trị', where(it.woundId)].filter(Boolean).join(' '),
      note: [it.timeWindow && timeWindowText(it.timeWindow), it.originDate && `Hoãn từ ${dayShort(it.originDate, today)}`, it.extra && 'Ngoài lịch', it.status !== 'upcoming' && SLOT_STATUS[it.status].label].filter(Boolean).join('. ') })),
    ...upcoming.filter((r) => r.date > today).slice(0, 5).map((r) => ({ date: r.date, key: r.id, text: r.title, note: r.shortBody ?? r.body })),
  ];
  const days = [...new Set(lines.map((l) => l.date))].sort().map((date) => ({ date, lines: lines.filter((l) => l.date === date) }));
  const weekEnd = weekOf(today)[6];
  const dueToday = upcoming.filter((r) => r.date === today);
  const busyToday = tasks.length > 0 || dueToday.length > 0;
  // Không có việc hôm nay thì ngày gần nhất lên khối đầu màn.
  const nearest = busyToday ? undefined : days[0];
  const rest = nearest ? days.slice(1) : days;
  const groups = [{ title: 'Tuần này', rows: rest.filter((d) => d.date <= weekEnd) }, { title: 'Sau đó', rows: rest.filter((d) => d.date > weekEnd) }];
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
      .map((e) => ({ id: 'rv-' + e.id, date: e.nextReview!, title: 'Tái khám', body: woundDisplayName(wounds.find((w) => w.id === e.woundId)!, data.wounds) })),
    ...wounds.filter((w) => w.followUpFrom).flatMap((w) => followUpDates(w.followUpFrom!).filter((x) => x.date < today)
      .map((x) => ({ id: `fu-${w.id}-${x.days}`, date: x.date, title: 'Tái khám sau khi liền', body: `${woundDisplayName(w, data.wounds)} · ${x.days} ngày sau khi liền` }))),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);

  return <Screen rememberScroll="schedule" header={<Header title="Lịch điều trị" rightInline right={
    <TabActions topic="schedule" title="Lịch điều trị" label="Thao tác khác trong mục Lịch điều trị" testID="menu-lich" items={[
      { label: 'Xem ngày tái khám và nhắc lịch', icon: 'notifications-outline', testID: 'menu-nhac-lich', onPress: () => router.push('/notifications') },
      { label: 'Chụp ảnh sau điều trị', icon: 'camera-outline', testID: 'menu-anh-sau-phien', onPress: () => router.push('/patient-photo') },
    ]} />} />}>
    {noteSession && <Card testID="ghi-cam-giac-phien-vua-xong">
      <Text accessibilityRole="header" style={{ fontSize: T.cardTitle, fontWeight: '700', color: C.text }}>Ghi cảm giác sau điều trị</Text>
      <Muted>{`Lần điều trị ${dayPast(localDay(noteSession.start), today)}, ${noteSession.durationMin} phút.`}</Muted>
      <SessionNotePanel key={noteSession.sessionId} session={noteSession} onDone={() => setNoteFor(null)} />
    </Card>}

    <View testID="phan-sap-toi" style={{ gap: space.xl }}>
      {busyToday ? <TodayLead tasks={tasks} due={dueToday} today={today} />
        : nearest ? <LeadBlock testID="ngay-gan-nhat" tone="next" eyebrow="Sắp tới" title={dayLong(nearest.date, today)} lines={nearest.lines.flatMap((l) => [l.text, l.note])} />
        : <LeadBlock testID="ngay-gan-nhat" tone="next" eyebrow="Sắp tới" long title="Không có buổi điều trị nào trong 7 ngày tới." />}
      {groups.map((g) => g.rows.length > 0 && <Section key={g.title} title={g.title}>
        <FlatRows>{g.rows.map((d) => <DayRow key={d.date} date={d.date} today={today} lines={d.lines} />)}</FlatRows>
      </Section>)}
      {upcoming.length > 0 && <Muted>Ngày tái khám là dự kiến. Hãy gọi bác sĩ để hẹn giờ.</Muted>}
    </View>

    <FlatRows>
      {retakes.length > 0 && <FlatRow icon="camera-outline" tone="amber" title="Tái khám để chụp lại ảnh" sub={retakes.map((r) => r.body).join('\n')} />}
      {courses.map(({ w, plan }) => {
        const pr = courseProgress(plan!, sessionsForWound(sessions, w.id), today, recon);
        return <FlatRow key={w.id} testID={`dot-dieu-tri-${w.code}`} icon="document-text-outline" title={courses.length > 1 ? `Phác đồ, ${woundDisplayName(w, data.wounds)}` : 'Phác đồ'}
          sub={`Đã làm ${pr.done}/${pr.total} buổi${plan!.status === 'active' ? '' : `, ${PLAN_STATUS[plan!.status].label.toLowerCase()}`}`}
          onPress={() => router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } })} />;
      })}
      {courses.length > 0 && <View>
        <FlatRow testID="mo-lich-thang" icon="calendar-outline" title="Lịch tháng" expanded={showMonth} onPress={() => setShowMonth(!showMonth)} />
        <View testID="lich-thang" style={{ display: showMonth ? 'flex' : 'none', gap: space.m, paddingBottom: space.m }}>
          {courses.length > 1 && <Choices value={course?.w.id ?? ''} options={courses.map((c) => ({ value: c.w.id, label: woundDisplayName(c.w, data.wounds) }))} onChange={setPick} />}
          {course ? <AdherenceCalendar key={course.w.id} sessions={sessionsForWound(sessions, course.w.id)} plan={course.plan} lastSyncDay={recon} reminders={reminders.filter((r) => r.woundId === course.w.id)} canEdit />
            : <Muted>Chọn một vết thương để xem lịch tháng.</Muted>}
        </View>
      </View>}
      <View>
        <FlatRow testID="mo-buoi-da-lam" icon="checkmark-done-outline" title="Các buổi đã làm" value={String(sessions.length)} expanded={showDone} onPress={() => setShowDone(!showDone)} />
        {/* Giữ nội dung khi thu gọn để không mất ghi chú chưa lưu. */}
        <View testID="phan-da-thuc-hien" style={{ display: showDone ? 'flex' : 'none', gap: space.xl, paddingBottom: space.m }}>
          <SessionHistory sessions={sessions} wounds={wounds} today={today} emptyText="Chưa ghi được lần điều trị nào." />
          {sessions.length > 0 && <Muted>Kết quả điều trị mới lưu trên điện thoại này, bác sĩ chưa nhận được.</Muted>}
          {past.length > 0 && <Disclosure title="Ngày tái khám đã qua" summary={`${past.length} ngày gần nhất`}>
            <FlatRows>{past.map((r) => <FlatRow key={r.id} title={r.title} sub={`${dayPast(r.date, today)}. ${r.body}`} />)}</FlatRows>
          </Disclosure>}
        </View>
      </View>
    </FlatRows>
  </Screen>;
}

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { CareCalendar, DateRow, type DayMark } from '@/components/plan/CareCalendar';
import { NoAccess } from '@/components/roles/Guard';
import { FlatRow, FlatRows, LeadBlock } from '@/components/base/Lead';
import { doseLine } from '@/components/plan/PlanWeek';
import { noteText } from '@/components/plan/SessionNoteForm';
import { SessionHistory, SessionNotePanel } from '@/components/plan/SessionHistory';
import { TabActions } from '@/components/base/TabActions';
import { Text } from '@/components/base/Text';
import { usePatientToday } from '@/components/plan/TodaySessions';
import { Card, Disclosure, Header, Muted, Screen, Section, TextLink } from '@/components/base/ui';
import { courseProgress, followUpDates, localDay, sessionsForWound } from '@/lib/plan/course';
import { fmtDateTime, PLAN_STATUS } from '@/lib/format';
import { dayAhead, dayLong, dayPast, dayShort } from '@/lib/patient/patientDate';
import { reconciledThrough } from '@/lib/patient/patientSessions';
import { timeWindowText } from '@/lib/patient/patientToday';
import { dayState } from '@/lib/plan/planWeek';
import { computeReminders, type Reminder } from '@/lib/plan/reminders';
import { scheduleItems, SLOT_STATUS, type ScheduleItem } from '@/lib/plan/sessionSchedule';
import { useLookups, useStore } from '@/lib/store';
import type { DeviceSession } from '@/lib/types';
import { woundDisplayName, woundInline } from '@/lib/wound/woundLocation';
import { C, numeric, space, T } from '@/theme';

/** Một lần máy chạy trong ngày đang chọn: giờ, thời lượng, cảm giác đã ghi và nút ghi hoặc sửa tại chỗ. */
function DaySession({ session }: { session: DeviceSession }) {
  const { data } = useStore();
  const [editing, setEditing] = useState(false);
  const note = data.sessionNotes.find((n) => n.sessionId === session.sessionId);
  return (
    <View
      testID={`lan-${session.sessionId}`}
      style={{ borderTopWidth: 1, borderTopColor: C.divider, paddingTop: space.s, gap: space.xs }}
    >
      <Text
        style={[{ color: C.text, fontWeight: '600' }, numeric]}
      >{`${fmtDateTime(session.start).slice(11)}, ${session.durationMin} phút`}</Text>
      <Text style={{ color: C.textBody, fontSize: T.small }}>{note ? noteText(note) : 'Chưa ghi cảm giác'}</Text>
      {editing ? (
        <SessionNotePanel session={session} onDone={() => setEditing(false)} />
      ) : (
        <TextLink label={note ? 'Sửa cảm giác' : 'Ghi cảm giác'} onPress={() => setEditing(true)} />
      )}
    </View>
  );
}

/** Việc của một ngày trên lịch. Hôm nay trình bày như mọi ngày: nút làm và lời dặn đầy đủ chỉ ở Trang chủ, đây chỉ có lối sang. */
function SelectedDay({
  date,
  today,
  items,
  visits,
  sessions,
  toHome,
}: {
  toHome: boolean;
  date: string;
  today: string;
  items: ScheduleItem[];
  visits: Reminder[];
  sessions: DeviceSession[];
}) {
  const { data } = useStore();
  const place = (woundId: string) => {
    const w = data.wounds.find((x) => x.id === woundId);
    return w && woundDisplayName(w, data.wounds);
  };
  const state = dayState(items);
  const done = state === 'done' || (!items.length && sessions.some((s) => s.status === 'completed'));
  const title = done
    ? 'Đã điều trị'
    : state === 'planned'
      ? 'Buổi điều trị'
      : items.length
        ? state === 'none'
          ? `Buổi điều trị ${SLOT_STATUS[items[0].status].label.toLocaleLowerCase('vi')}`
          : SLOT_STATUS[items[0].status].label
        : visits.length
          ? visits[0].title
          : sessions.length
            ? 'Chưa đủ dữ liệu'
            : 'Không có lịch';
  const itemLines = items.flatMap((it) => {
    const plan = data.plans.find((x) => x.id === it.versionId);
    return [
      place(it.woundId),
      date >= today && state !== 'none' && plan && doseLine(plan),
      it.timeWindow && date >= today && timeWindowText(it.timeWindow),
      it.originDate && `Hoãn từ ${dayShort(it.originDate, today)}`,
      items.length > 1 && it.status !== 'upcoming' && SLOT_STATUS[it.status].label,
      it.status === 'no_data' && 'Điện thoại chưa nhận đủ dữ liệu của ngày này.',
    ];
  });
  const visitLines = visits.flatMap((r) => [
    (items.length > 0 || r !== visits[0]) && `${r.title}, dự kiến`,
    !items.length && r.place,
    !toHome && r.detail,
    !toHome && !items.length && r === visits.at(-1) && 'Ngày dự kiến. Gọi bác sĩ để hẹn giờ khám.',
  ]);
  return (
    <LeadBlock
      testID="ngay-dang-chon"
      tone={done ? 'done' : 'next'}
      icon={!done && items.length ? 'plasma-device' : undefined}
      eyebrow={dayLong(date, today)}
      title={title}
      lines={[...itemLines, ...visitLines]}
      onPress={toHome ? () => router.navigate('/patient') : undefined}
    >
      {sessions.length > 0 && sessions.map((s) => <DaySession key={s.sessionId} session={s} />)}
    </LeadBlock>
  );
}

/**
 * Lịch điều trị của bệnh nhân (DESIGN_SYSTEM.md mục 1.12): lịch tuần mở rộng thành tháng, bên dưới là việc của ngày đang chọn
 * (mặc định là hôm nay, không có việc thì ngày gần nhất), rồi ba ngày tiếp theo. Các buổi đã làm mở khi cần. Tuyến /schedule cũ chuyển hướng về đây.
 */
export function PatientSchedule() {
  const { data, me } = useStore();
  const { patient, sessionsOfPatient, woundsOf, coursePlan } = useLookups();
  // Màn theo dõi phiên và thông báo mở màn này kèm mã phiên để ghi cảm giác ngay.
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();
  const [opened, setOpened] = useState(sessionId);
  const [showDone, setShowDone] = useState(!!sessionId);
  const [noteFor, setNoteFor] = useState<string | null>(sessionId ?? null);
  const [picked, setPicked] = useState<string | null>(null);
  const today = useActivityDay();
  const tasks = usePatientToday(me?.patientId);
  // Tab được giữ khi chuyển màn: mã phiên mới từ màn khác vẫn phải mở đúng biểu mẫu.
  if (sessionId !== opened) {
    setOpened(sessionId);
    if (sessionId) {
      setShowDone(true);
      setNoteFor(sessionId);
    }
  }
  const p = patient(me?.patientId);
  if (me?.role !== 'patient' || !p) return <NoAccess />;

  const wounds = woundsOf(p.id);
  const sessions = sessionsOfPatient(p.id);
  const recon = reconciledThrough();
  const reminders = computeReminders(data, p.id, today);
  const upcoming = reminders.filter((r) => r.date >= today && r.kind !== 'retake');
  const retakes = reminders.filter((r) => r.kind === 'retake');
  const items = scheduleItems({
    plans: data.plans,
    wounds,
    patientId: p.id,
    sessions,
    changes: data.sessionChanges ?? [],
    live: data.liveSessions,
    today,
    confirmedOnly: true,
    reconciledThrough: recon,
  });
  const where = (id: string) => {
    const w = wounds.find((x) => x.id === id);
    return w ? woundInline(w) : '';
  };
  const itemsOn = (date: string) => items.filter((x) => x.date === date);
  const sessionsOn = (date: string) =>
    sessions.filter((s) => localDay(s.start) === date).sort((a, b) => a.start.localeCompare(b.start));
  const visitsOn = (date: string) => upcoming.filter((r) => r.date === date);
  // Lần máy chạy của phác đồ đã kết thúc không còn trong lịch nên đọc thẳng từ bản ghi.
  const markOf = (date: string): DayMark => {
    const own = itemsOn(date),
      ran = sessionsOn(date);
    const planned = dayState(own);
    const state =
      own.length || !ran.length
        ? own.length && planned === 'none'
          ? 'off'
          : planned
        : ran.some((s) => s.status === 'completed')
          ? 'done'
          : 'other';
    return { state, visit: visitsOn(date).length > 0 };
  };
  const dueToday = visitsOn(today);
  const busyToday = tasks.length > 0 || dueToday.length > 0;
  const ahead = [
    ...new Set([...items.filter((x) => x.status === 'upcoming').map((x) => x.date), ...upcoming.map((r) => r.date)]),
  ]
    .filter((d) => d > today)
    .sort();
  // Không có việc hôm nay thì ngày gần nhất được chọn sẵn.
  const selected = picked ?? (busyToday ? today : (ahead[0] ?? today));
  // Buổi đã hoãn hoặc hủy vẫn nằm trong danh sách để bệnh nhân biết lịch đã đổi.
  const next = [...new Set([...ahead, ...items.filter((x) => x.date > today).map((x) => x.date)])]
    .sort()
    .filter((d) => d !== selected)
    .slice(0, 3);
  const nextRow = (date: string) => {
    const own = itemsOn(date),
      visits = visitsOn(date);
    const place = wounds.length > 1 ? [...new Set(own.map((x) => where(x.woundId)))].join(', ') : '';
    const off =
      own.length > 0 && dayState(own) === 'none' ? ` ${SLOT_STATUS[own[0].status].label.toLocaleLowerCase('vi')}` : '';
    return {
      title: own.length ? `Điều trị${place ? ` ${place}` : ''}${off}${visits.length ? ', tái khám' : ''}` : 'Tái khám',
      sub: own.length ? dayAhead(date, today) : 'Dự kiến',
    };
  };
  // Đợt đang áp dụng; nếu không có thì đợt gần nhất (đã dừng hoặc kết thúc) để vẫn xem lại được lịch đã làm.
  const courses = wounds
    .map((w) => ({ w, plan: coursePlan(w.id, { patientView: true }) }))
    .filter((c) => c.plan)
    .sort((a, b) => a.w.code.localeCompare(b.w.code));
  // Chỉ mở biểu mẫu cho phiên của chính bệnh nhân đang đăng nhập.
  const noteSession = noteFor ? sessions.find((s) => s.sessionId === noteFor) : undefined;
  // Mốc đã qua lấy từ ngày đã lưu. Ứng dụng không có dữ liệu "đã đi khám" nên không đánh dấu đã hay chưa.
  const past = [
    ...data.evaluations
      .filter(
        (e) => e.visibleToPatient && e.nextReview && e.nextReview < today && wounds.some((w) => w.id === e.woundId),
      )
      .map((e) => ({
        id: 'rv-' + e.id,
        date: e.nextReview!,
        title: 'Tái khám',
        body: woundDisplayName(
          wounds.find((w) => w.id === e.woundId)!,
          data.wounds,
        ),
      })),
    ...wounds
      .filter((w) => w.followUpFrom)
      .flatMap((w) =>
        followUpDates(w.followUpFrom!)
          .filter((x) => x.date < today)
          .map((x) => ({
            id: `fu-${w.id}-${x.days}`,
            date: x.date,
            title: 'Tái khám sau khi liền',
            body: `${woundDisplayName(w, data.wounds)} · ${x.days} ngày sau khi liền`,
          })),
      ),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10);

  return (
    <Screen
      rememberScroll="schedule"
      header={
        <Header
          title="Lịch"
          rightInline
          right={
            <TabActions
              topic="schedule"
              title="Lịch"
              label="Thao tác khác trong mục Lịch"
              testID="menu-lich"
              items={[
                {
                  label: 'Thông báo và nhắc lịch',
                  icon: 'notifications-outline',
                  testID: 'menu-nhac-lich',
                  onPress: () => router.push('/notifications'),
                },
                {
                  label: 'Chụp ảnh sau điều trị',
                  icon: 'camera-outline',
                  testID: 'menu-anh-sau-phien',
                  onPress: () => router.push('/patient-photo'),
                },
              ]}
            />
          }
        />
      }
    >
      {noteSession && (
        <Card testID="ghi-cam-giac-phien-vua-xong">
          <Text accessibilityRole="header" style={{ fontSize: T.cardTitle, fontWeight: '700', color: C.text }}>
            Ghi cảm giác sau điều trị
          </Text>
          <Muted>{`Lần điều trị ${dayPast(localDay(noteSession.start), today)}, ${noteSession.durationMin} phút.`}</Muted>
          <SessionNotePanel key={noteSession.sessionId} session={noteSession} onDone={() => setNoteFor(null)} />
        </Card>
      )}

      <CareCalendar today={today} selected={selected} onSelect={setPicked} markOf={markOf} />

      <View testID="phan-sap-toi" style={{ gap: space.xl }}>
        {!busyToday && !ahead.length && selected === today && !sessionsOn(today).length ? (
          <LeadBlock
            testID="ngay-dang-chon"
            tone="next"
            eyebrow={dayLong(today, today)}
            long
            title="Không có buổi điều trị nào sắp tới."
          />
        ) : (
          <SelectedDay
            key={selected}
            date={selected}
            today={today}
            toHome={
              selected === today && (dueToday.length > 0 || tasks.some((t) => t.step !== 'done' && t.step !== 'closed'))
            }
            items={itemsOn(selected)}
            visits={visitsOn(selected)}
            sessions={sessionsOn(selected)}
          />
        )}
        {next.length > 0 && (
          <Section title="Tiếp theo">
            <FlatRows>
              {next.map((d) => (
                <DateRow key={d} date={d} today={today} onPress={() => setPicked(d)} {...nextRow(d)} />
              ))}
            </FlatRows>
          </Section>
        )}
      </View>

      <FlatRows>
        {retakes.length > 0 && (
          <FlatRow
            icon="camera-outline"
            tone="amber"
            title="Tái khám để chụp lại ảnh"
            sub={retakes.map((r) => r.body).join('\n')}
          />
        )}
        {courses.map(({ w, plan }) => {
          const pr = courseProgress(plan!, sessionsForWound(sessions, w.id), today, recon);
          return (
            <FlatRow
              key={w.id}
              testID={`dot-dieu-tri-${w.code}`}
              icon="document-text-outline"
              title={courses.length > 1 ? `Phác đồ, ${woundDisplayName(w, data.wounds)}` : 'Phác đồ'}
              sub={plan!.status === 'active' ? undefined : PLAN_STATUS[plan!.status].label}
              value={`${pr.done}/${pr.total} buổi`}
              accessibilityLabel={`Phác đồ, đã làm ${pr.done}/${pr.total} buổi`}
              onPress={() => router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: w.id } })}
            />
          );
        })}
        <View>
          <FlatRow
            testID="mo-buoi-da-lam"
            icon="checkmark-done-outline"
            title="Các buổi đã làm"
            value={String(sessions.length)}
            expanded={showDone}
            onPress={() => setShowDone(!showDone)}
          />
          {/* Giữ nội dung khi thu gọn để không mất ghi chú chưa lưu. */}
          <View
            testID="phan-da-thuc-hien"
            style={{ display: showDone ? 'flex' : 'none', gap: space.xl, paddingBottom: space.m }}
          >
            <SessionHistory
              sessions={sessions}
              wounds={wounds}
              today={today}
              emptyText="Chưa ghi được lần điều trị nào."
            />
            {sessions.length > 0 && <Muted>Kết quả điều trị mới lưu trên điện thoại này, bác sĩ chưa nhận được.</Muted>}
            {past.length > 0 && (
              <Disclosure title="Ngày tái khám đã qua" summary={`${past.length} ngày gần nhất`}>
                <FlatRows>
                  {past.map((r) => (
                    <FlatRow key={r.id} title={r.title} sub={`${dayPast(r.date, today)}. ${r.body}`} />
                  ))}
                </FlatRows>
              </Disclosure>
            )}
          </View>
        </View>
      </FlatRows>
    </Screen>
  );
}

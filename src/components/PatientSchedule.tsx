import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AdherenceCalendar, SessionNoteForm } from '@/components/AdherenceCalendar';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { View } from 'react-native';
import { DateTile } from '@/components/items';
import { Button, Card, Choices, Disclosure, Divider, Empty, Header, LinkRow, Muted, Notice, Ring, Screen, SectionTitle, TextLink } from '@/components/ui';
import { ScheduleItemList } from '@/components/ScheduleItemList';
import { addDays, courseProgress, courseStatus, fmtDuration, followUpDates, localDay, phasesOf, sessionsForWound } from '@/lib/course';
import { reconciledThrough } from '@/lib/patientSessions';
import { scheduleItems } from '@/lib/sessionSchedule';
import { fmtDate, fmtDateTime, PLAN_STATUS } from '@/lib/format';
import { computeReminders } from '@/lib/reminders';
import { useLookups, useStore } from '@/lib/store';
import { C, space, T } from '@/theme';

/** 30/11/2026: nội dung mục Lịch điều trị (tab bệnh nhân). Tuyến /schedule cũ chuyển hướng về đây, giữ tham số. */
export function PatientSchedule() {
  const { data, me } = useStore();
  const { patient, sessionsOfPatient, woundsOf, coursePlan } = useLookups();
  // Đợt 11 (UX-19): T02 và mục "Các buổi điều trị gần đây" ở Lịch sử mở màn này kèm mã phiên để ghi cảm giác ngay, không phải tìm trong lịch tháng.
  const { sessionId, woundId: woundParam } = useLocalSearchParams<{ sessionId?: string; woundId?: string }>();
  // 27/11/2026 (FR6): vết đang xem do bệnh nhân chọn (hoặc do màn trước truyền), không tự lấy vết đầu tiên khi có nhiều vết.
  const [pick, setPick] = useState<string | undefined>(woundParam);
  const [showWeek, setShowWeek] = useState(false);
  const [showMonth, setShowMonth] = useState(false);
  const [noteFor, setNoteFor] = useState<string | null>(sessionId ?? null);
  const today = localDay(new Date());
  const p = patient(me?.patientId);
  if (me?.role !== 'patient' || !p) return <NoAccess />;
  const reminders = computeReminders(data, p.id, today);
  const dev = data.devices.find(d => d.id === p.deviceId);
  // Đợt đang áp dụng; nếu không có thì đợt gần nhất (đã dừng hoặc kết thúc) để vẫn xem lại được lịch đã làm.
  const courses = woundsOf(p.id).map((w) => ({ w, plan: coursePlan(w.id, { patientView: true }) })).filter((c) => c.plan)
    .sort((a, b) => a.w.code.localeCompare(b.w.code));
  const course = courses.find((c) => c.w.id === pick) ?? (courses.length === 1 ? courses[0] : undefined);
  const plan = course?.plan;
  // Phiên theo bệnh nhân (không theo máy đang giữ); chỉ phiên gắn đúng vết mới tính cho vết đó (FR10, FR11).
  const mySessions = sessionsOfPatient(p.id);
  const woundSessions = course ? sessionsForWound(mySessions, course.w.id) : [];
  const recon = reconciledThrough();
  const pr = plan ? courseProgress(plan, woundSessions, today, recon) : null;
  const items = scheduleItems({ plans: data.plans, wounds: woundsOf(p.id), patientId: p.id, sessions: mySessions, changes: data.sessionChanges ?? [], live: data.liveSessions, today, from: today, to: addDays(today, 7), confirmedOnly: true, reconciledThrough: recon });
  // Hiện toàn bộ phiên của ngày gần nhất, kể cả khi có nhiều vết.
  const firstDay = items[0]?.date;
  const firstSlots = items.filter(item => item.date === firstDay);
  const laterSlots = items.slice(firstSlots.length);
  const phases = plan ? phasesOf(plan) : [];
  const ph = pr && pr.phaseIndex >= 0 ? phases[pr.phaseIndex] : undefined;
  const st = pr ? courseStatus(pr, fmtDate) : null;
  // Chỉ mở biểu mẫu cho phiên thuộc máy của bệnh nhân đang đăng nhập.
  const noteSession = noteFor ? mySessions.find((s) => s.sessionId === noteFor) : undefined;
  // P2-04 (R2-04): các mốc đã qua lấy từ ngày đã lưu (ngày tái đánh giá trong đánh giá đã công bố, mốc kiểm tra sau khi liền).
  // Chỉ hiển thị; ứng dụng không có dữ liệu "đã đi khám" nên không đánh dấu đã/chưa.
  const myWounds = woundsOf(p.id);
  const past = [
    ...data.evaluations
      .filter((e) => e.visibleToPatient && e.nextReview && e.nextReview < today && myWounds.some((w) => w.id === e.woundId))
      .map((e) => ({ id: 'rv-' + e.id, date: e.nextReview!, title: `Tái đánh giá với bác sĩ ${myWounds.find((w) => w.id === e.woundId)!.code}` })),
    ...myWounds.filter((w) => w.followUpFrom).flatMap((w) => followUpDates(w.followUpFrom!).filter((x) => x.date < today)
      .map((x) => ({ id: `fu-${w.id}-${x.days}`, date: x.date, title: `Kiểm tra sau điều trị ${w.code} (${x.days} ngày sau khi liền)` }))),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const upcoming = reminders.filter((r) => r.date >= today).slice(0, 5);
  const nextR = upcoming[0];
  return <Screen header={<Header home="/patient" title="Lịch điều trị" />}>
    {noteSession && (
      <Card>
        <Text accessibilityRole="header" style={{ fontSize: T.cardTitle, fontWeight: '700', color: C.text }}>Ghi cảm giác buổi điều trị</Text>
        <Muted>{`Buổi lúc ${fmtDateTime(noteSession.start)}, ${noteSession.durationMin} phút. Bác sĩ xem được ghi chú này.`}</Muted>
        <SessionNoteForm sessionId={noteSession.sessionId} onDone={() => setNoteFor(null)} />
        {/* Giai đoạn B (CN2 A9): gửi ảnh vết sau buổi này, gắn đúng phiên. */}
        <Button label="Gửi ảnh vết sau buổi này" variant="secondary" icon="camera-outline" onPress={() => router.push({ pathname: '/patient-photo', params: { sessionId: noteSession.sessionId } })} />
      </Card>
    )}
    {/* 27/11/2026 (FR6, UR1): phiên 7 ngày tới của mọi vết; mỗi phiên xác định bằng (phác đồ, ngày). Bấm phiên hôm nay để nạp. */}
    <SectionTitle>Phiên theo lịch</SectionTitle>
    <Card>
      <ScheduleItemList items={showWeek ? items : firstSlots} wounds={woundsOf(p.id)} today={today} showDate empty="Không có phiên theo lịch trong 7 ngày tới." />
      {laterSlots.length > 0 && <TextLink label={showWeek ? 'Thu gọn lịch' : `Xem thêm ${laterSlots.length} phiên`} onPress={() => setShowWeek(!showWeek)} />}
    </Card>
    {courses.length > 1 && (
      <Card>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700' }}>Xem lịch tháng của vết</Text>
        <Choices value={course?.w.id ?? ''} options={courses.map((c) => ({ value: c.w.id, label: c.w.code, a11y: `Vết ${c.w.code}, ${c.w.location}` }))} onChange={(v) => setPick(v)} />
      </Card>
    )}
    {/* Bản rút gọn (08/11/2026): lịch tháng là điểm neo, nằm ngay dưới một dòng tóm tắt đợt.
        Giai đoạn, liều và ghi chú thu vào mục "Liệu trình". */}
    <Card hero>
      {plan ? <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {pr && <Ring size={104} value={pr.done} max={pr.total} label={`${pr.done}/${pr.total}`} sub="đã xong" />}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>{plan.status === 'active' ? `Đợt điều trị ${course!.w.code}` : `Đợt ${PLAN_STATUS[plan.status].label.toLowerCase()}, vết thương ${course!.w.code}`}</Text>
            {plan.status === 'active' && st ? <>
              <Text style={{ fontSize: T.cardTitle, fontWeight: '700', color: C.text }}>{st.title}</Text>
              <Muted>{st.detail}</Muted>
            </> : null}
          </View>
        </View>
        {/* Stage 9A (bố cục riêng N03): mốc dự kiến gần nhất hiện ngay trong thẻ đầu, không phải cuộn qua lịch tháng mới thấy.
            Danh sách đầy đủ và câu nhắc xác nhận với bác sĩ vẫn ở mục "Mốc dự kiến" bên dưới. */}
        {nextR ? (
          <View testID="n03-moc-tiep-theo" accessible accessibilityLabel={`Mốc tiếp theo ${fmtDate(nextR.date)}: ${nextR.title}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 }}>
            <DateTile date={nextR.date} today={today} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>Mốc tiếp theo (dự kiến)</Text>
              <Text style={{ color: C.text, fontWeight: '700' }}>{nextR.title}</Text>
            </View>
          </View>
        ) : null}
        {/* P2-04 (R2-04): ghi chú của bác sĩ về đợt luôn hiện ngay, nguyên văn, không sửa. */}
        {plan.notes ? <View style={{ gap: 4 }}>
          <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>Ghi chú của bác sĩ về đợt</Text>
          <Notice icon="information-circle-outline">{plan.notes}</Notice>
        </View> : null}
        {/* Giai đoạn 5 giao diện theo tác vụ: liều và các giai đoạn là thông tin tham khảo, chuyển sang màn "Đợt điều trị của tôi" (N06)
            của đúng vết này (S-12, trước đây bệnh nhân không có lối vào N06). Nội dung N06 đọc cùng đợt bác sĩ đã xác nhận. */}
        <Divider />
        <LinkRow testID="loi-vao-n06" icon="flash-outline" tone="violet" title="Liều và các giai đoạn"
          sub={`${ph ? `Giai đoạn ${pr!.phaseIndex + 1} trên ${phases.length}` : `${phases.length} giai đoạn`} · ${plan.doseLevel != null ? `mức ${plan.doseLevel}` : 'mức chưa đặt'}${plan.durationSec != null ? `, ${fmtDuration(plan.durationSec)} mỗi lần` : ''}`}
          accessibilityLabel={`Liều và các giai đoạn của đợt ${course!.w.code}. Mở màn Đợt điều trị của tôi`}
          onPress={() => router.push({ pathname: '/plan/[patientId]', params: { patientId: p.id, woundId: course!.w.id } })} />
      </> : <Muted>{courses.length > 1 ? 'Chưa chọn vết.' : 'Chưa có đợt điều trị được bác sĩ xác nhận.'}</Muted>}
    </Card>
    {/* Lịch tháng chỉ của vết đang xem; ngày chưa có dữ liệu là "Chưa đủ dữ liệu", không đổi thành bỏ lỡ khi chưa đối soát đủ. */}
    {course
      ? <>
        <Button variant="secondary" icon="calendar-outline" label={showMonth ? 'Ẩn lịch tháng' : 'Xem lịch tháng'} onPress={() => setShowMonth(!showMonth)} />
        {/* Giữ cả ngày đang chọn và ghi chú chưa lưu khi tạm ẩn lịch. */}
        <View style={{ display: showMonth ? 'flex' : 'none', gap: space.m }}>
          <AdherenceCalendar key={course.w.id} sessions={woundSessions} plan={plan} lastSyncDay={recon} reminders={reminders} canEdit />
        </View>
      </>
      : !dev ? <Empty icon="plasma-device" text="Chưa được gán thiết bị." /> : null}
    {/* P2-04 (R2-04): ngày ở đây do ứng dụng tính từ lịch bác sĩ đặt (computeReminders), không phải lịch hẹn đã đặt chỗ. */}
    <SectionTitle right={upcoming.length ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{`${upcoming.length} mốc`}</Text> : undefined}
      caption="Ngày dự kiến, hãy xác nhận với bác sĩ.">Mốc dự kiến</SectionTitle>
    {upcoming.length ? <Card>
      {upcoming.map((r, i) => (
        <View key={r.id} accessible accessibilityLabel={`${fmtDate(r.date)}: ${r.title}. ${r.body}`} style={[{ flexDirection: 'row', alignItems: 'center', gap: 14 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 }]}>
          <DateTile date={r.date} today={today} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: C.text, fontWeight: '600' }}>{r.title}</Text>
            <Text style={{ color: C.textSoft, fontSize: T.small }}>{r.body}</Text>
          </View>
        </View>
      ))}
    </Card> : <Muted>Chưa có mốc dự kiến.</Muted>}
    {past.length > 0 && (
      <Card>
        <Disclosure icon="time-outline" title="Mốc đã qua" summary={`${past.length} mốc gần nhất`}>
          {past.map((x, i) => (
            <View key={x.id} accessible accessibilityLabel={`${fmtDate(x.date)}: ${x.title}`} style={[{ flexDirection: 'row', alignItems: 'center', gap: 14 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 }]}>
              <DateTile date={x.date} today={today} />
              <Text style={{ flex: 1, color: C.text }}>{x.title}</Text>
            </View>
          ))}
        </Disclosure>
      </Card>
    )}
  </Screen>;
}

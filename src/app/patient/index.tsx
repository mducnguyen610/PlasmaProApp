import Ionicons from '@expo/vector-icons/Ionicons';
import { inform, notify, success } from '@/lib/dialog';
import { router } from 'expo-router';
import { View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { HomeAlert, HomeBar } from '@/components/roles/HomeShell';
import { FlatRow, FlatRows, LeadBlock } from '@/components/base/Lead';
import { doseLine, ProgressLine } from '@/components/plan/PlanWeek';
import { TabActions } from '@/components/base/TabActions';
import { Text } from '@/components/base/Text';
import { TodayLead, usePatientToday } from '@/components/plan/TodaySessions';
import { Button, Card, LinkRow, ListCard, Screen, Section, SimBadge, TextLink } from '@/components/base/ui';
import { addDays, courseProgress, followUpDates, localDay, sessionsForWound } from '@/lib/plan/course';
import { fmtDateTime } from '@/lib/format';
import { dayLong, dayPast, dayShort } from '@/lib/patient/patientDate';
import { patientHomeCourses } from '@/lib/patient/patientHome';
import { ownName } from '@/lib/patient/patientIdentity';
import { reconciledThrough } from '@/lib/patient/patientSessions';
import { patientTasks } from '@/lib/patient/patientTasks';
import { woundDisplayName, woundInline, woundShortName } from '@/lib/wound/woundLocation';
import { computeReminders } from '@/lib/plan/reminders';
import { scheduleDays, scheduleItems } from '@/lib/plan/sessionSchedule';
import { EXPIRED_TEXT, hasExpiredPlan } from '@/lib/plan/planLifecycle';
import { useLookups, useStore } from '@/lib/store';
import { woundVisits } from '@/lib/wound/visits';
import { C, numeric, space, T } from '@/theme';

/**
 * Trang chủ bệnh nhân, ba mức (DESIGN_SYSTEM.md mục 1.10). Mức 1: việc hôm nay, không có thì buổi tiếp theo. Mức 2: buổi tiếp theo,
 * và tiến độ, chạm để mở tab Lịch; việc cần làm. Mức 3: lời dặn, vết thương, mốc hẹn, báo bất thường. Mục không có dữ liệu thì không hiện.
 * Bỏ "Truy cập nhanh" và "Hỗ trợ" vì trùng thanh tab, nút trợ giúp và menu ba chấm.
 */
export default function PatientHome() {
  const { data, me, server, addReport } = useStore();
  const { patient, account, woundsOf, coursePlan, sessionsOfPatient, device, imagesOf } = useLookups();
  const today = useActivityDay();
  const p = patient(me?.patientId);
  const sessions = usePatientToday(p?.id);
  if (!p) return null;

  const wounds = woundsOf(p.id);
  const todo = patientTasks(data, p.id);
  const { treatingAll, followUp, awaiting } = patientHomeCourses(
    wounds.map((w) => ({ w, plan: coursePlan(w.id, { patientView: true }) })),
  );
  const dev = device(p.deviceId);
  const stale = !!dev && sessions.length > 0 && (dev.lastSync ? localDay(dev.lastSync) : null) !== today;
  const nextDay = scheduleDays(
    scheduleItems({
      plans: data.plans,
      wounds,
      patientId: p.id,
      sessions: sessionsOfPatient(p.id),
      changes: data.sessionChanges ?? [],
      live: data.liveSessions,
      today,
      from: addDays(today, 1),
      to: addDays(today, 30),
      confirmedOnly: true,
      reconciledThrough: reconciledThrough(),
    }).filter((x) => x.status === 'upcoming'),
  )[0];
  // Phiên bản chưa đọc đã có nút "Đọc phác đồ" ở buổi hôm nay thì không nhắc lại lần nữa.
  const unread = todo.plans.filter(
    (plan) => !sessions.some((t) => t.step === 'read' && t.item.woundId === plan.woundId),
  );
  const nextPlan =
    nextDay?.items.length === 1 ? coursePlan(nextDay.items[0].woundId, { patientView: true }) : undefined;
  const nextWounds = nextDay?.items
    .map((x) => wounds.find((w) => w.id === x.woundId))
    .filter((w) => !!w)
    .map(woundShortName)
    .join(', ');
  const nextDetail = nextPlan ? doseLine(nextPlan) : `${nextDay?.items.length ?? 0} buổi`;
  const visits = computeReminders(data, p.id, today).filter((r) => r.date >= today && r.kind !== 'retake');
  const due = visits.filter((r) => r.date === today);
  const nextVisit = visits.find((r) => r.date > today);
  const nextCheck = followUp?.w.followUpFrom
    ? followUpDates(followUp.w.followUpFrom).find((x) => x.date >= today)
    : undefined;
  const tracked = wounds.filter((w) => w.status !== 'closed').sort((a, b) => a.code.localeCompare(b.code));
  const note = data.evaluations
    .filter((e) => e.visibleToPatient && !!e.instructions?.trim() && wounds.some((w) => w.id === e.woundId))
    .sort((a, b) => b.date.localeCompare(a.date) || data.evaluations.indexOf(b) - data.evaluations.indexOf(a))[0];
  const noteWound = note && wounds.find((w) => w.id === note.woundId);

  const emptyText = treatingAll.length
    ? 'Không có buổi điều trị nào trong 30 ngày tới.'
    : followUp
      ? `Vết thương ở ${woundInline(followUp.w)} đã liền. Không cần điều trị plasma nữa.`
      : awaiting
        ? `Vết thương ở ${woundInline(awaiting.w)} đang tạm dừng điều trị. Bác sĩ sẽ kiểm tra vết đã liền ở lần khám sau.`
        : hasExpiredPlan(data.plans, p.id)
          ? EXPIRED_TEXT
          : wounds.length
            ? 'Bác sĩ chưa lập phác đồ cho bạn.'
            : 'Hồ sơ của bạn đang chờ bác sĩ tiếp nhận.';

  const busyToday = sessions.length > 0 || due.length > 0;
  const only = treatingAll.length === 1 ? treatingAll[0] : undefined;
  const progress = only?.plan
    ? courseProgress(only.plan, sessionsForWound(sessionsOfPatient(p.id), only.w.id), today, reconciledThrough())
    : undefined;
  const lastSeen = (woundId: string) => {
    const last = woundVisits(
      woundId,
      imagesOf(woundId),
      data.evaluations.filter((e) => e.visibleToPatient),
      [],
    ).at(-1);
    return last ? `Khám ${dayPast(last.date, today)}` : 'Chưa có lần khám nào được ghi';
  };
  const staleLink = (tone: string) =>
    stale && (
      <TextLink
        tone={tone}
        label="Hôm nay chưa nhận dữ liệu từ máy"
        onPress={() =>
          inform(
            'Hôm nay chưa nhận dữ liệu từ máy',
            `${dev?.lastSync ? `Điện thoại nhận dữ liệu từ máy lần cuối lúc ${fmtDateTime(dev.lastSync)}.` : 'Điện thoại chưa nhận dữ liệu từ máy.'}\nNếu đã điều trị mà không cắm cáp, hãy báo bác sĩ vì ứng dụng không ghi lại được lần đó.`,
          )
        }
      />
    );

  const reopen = async () => {
    if (!followUp) return;
    let held: string | null;
    try {
      held = await addReport({
        patientId: p.id,
        kind: 'symptom',
        woundId: followUp.w.id,
        content: `Vết thương ở ${woundInline(followUp.w)} có dấu hiệu mở lại.`,
      });
    } catch (e) {
      notify(
        'Chưa lưu được',
        `${e instanceof Error ? e.message : String(e)}\nNếu chảy máu, có mủ hoặc sốt, hãy gọi 115 hoặc đến cơ sở y tế.`,
      );
      return;
    }
    success(
      'Đã lưu báo cáo',
      `${held ?? (server ? 'Báo cáo sẽ được gửi cho bác sĩ khi có mạng.' : 'Báo cáo mới lưu trên điện thoại này, bác sĩ chưa nhận được.')} Hãy gọi bác sĩ để hẹn khám.\nNếu chảy máu, có mủ hoặc sốt, hãy gọi 115 hoặc đến cơ sở y tế.`,
    );
  };

  return (
    <Screen
      rememberScroll="home"
      header={
        <HomeBar
          subtitle={ownName(p)}
          right={
            <TabActions
              title="Khác"
              testID="menu-trang-chu"
              label="Thao tác khác"
              items={[
                {
                  label: 'Hướng dẫn',
                  icon: 'help-circle-outline',
                  onPress: () => router.push('/help'),
                  testID: 'menu-huong-dan',
                },
                {
                  label: 'Cài đặt',
                  icon: 'settings-outline',
                  onPress: () => router.navigate('/patient/account'),
                  testID: 'menu-cai-dat',
                },
              ]}
            />
          }
        />
      }
    >
      {(todo.fault || (!dev && treatingAll.length > 0)) && (
        <View style={{ gap: space.s }} testID="canh-bao">
          {todo.fault && (
            <HomeAlert
              tone="red"
              testID="canh-bao-may"
              text={`Máy ${todo.fault.code} đang báo lỗi. Chạm để xem cách xử lý.`}
              onPress={() => router.navigate('/patient/device')}
            />
          )}
          {!dev && treatingAll.length > 0 && (
            <HomeAlert icon="plasma-device" text="Bạn chưa được giao máy điều trị. Hãy gọi bác sĩ phụ trách." />
          )}
        </View>
      )}

      {busyToday ? (
        <TodayLead tasks={sessions} due={due} today={today}>
          {staleLink(C.primary)}
        </TodayLead>
      ) : nextDay ? (
        <LeadBlock
          testID="viec-hom-nay"
          tone="next"
          eyebrow="Buổi điều trị tiếp theo"
          title={dayLong(nextDay.date, today)}
          lines={[nextWounds, nextDetail]}
        />
      ) : (
        <LeadBlock
          testID="viec-hom-nay"
          tone="next"
          icon={followUp ? 'checkmark-circle-outline' : undefined}
          eyebrow={followUp ? 'Theo dõi sau khi liền' : 'Lịch điều trị'}
          long
          title={emptyText}
          lines={[
            followUp &&
              (nextCheck
                ? `Lần kiểm tra tiếp theo: ${dayLong(nextCheck.date, today)}.`
                : 'Bạn đã qua hết các lần kiểm tra theo lịch.'),
          ]}
        >
          {followUp && (
            <Button
              label="Báo vết thương mở lại"
              icon="alert-circle-outline"
              variant="secondary"
              onPress={() => void reopen()}
            />
          )}
        </LeadBlock>
      )}
      {((busyToday && nextDay) || progress || nextVisit) && (
        <Card
          testID="the-lich"
          accessibilityLabel={[
            'Xem lịch điều trị',
            busyToday && nextDay && `buổi tiếp theo ${dayLong(nextDay.date, today)}, ${nextDetail}`,
            progress && `đã làm ${progress.done}/${progress.total} buổi`,
            nextVisit && `${nextVisit.title} ${dayLong(nextVisit.date, today)}, dự kiến`,
          ]
            .filter(Boolean)
            .join('. ')}
          onPress={() => router.navigate('/patient/schedule')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <View style={{ flex: 1, gap: space.xxs }}>
              {busyToday && nextDay && (
                <View testID="buoi-tiep-theo" style={{ gap: space.xxs }}>
                  <Text style={{ color: C.textSoft, fontSize: T.small }}>Buổi điều trị tiếp theo</Text>
                  <Text style={[{ color: C.text, fontSize: T.titleM, fontWeight: '700' }, numeric]}>
                    {dayLong(nextDay.date, today)}
                  </Text>
                  <Text style={{ color: C.textSoft, fontSize: T.small }}>{nextDetail}</Text>
                </View>
              )}
              {progress && <ProgressLine done={progress.done} total={progress.total} />}
              {nextVisit && (
                <Text
                  testID="lich-hen"
                  style={[{ color: C.textSoft, fontSize: T.small }, numeric]}
                >{`Tái khám dự kiến: ${dayShort(nextVisit.date, today)}`}</Text>
              )}
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
          </View>
        </Card>
      )}

      {(unread.length > 0 || todo.retakes.length > 0) && (
        <Section testID="viec-can-lam" title="Việc cần làm">
          {unread.length > 0 && (
            <ListCard>
              {unread.map((plan) => (
                <LinkRow
                  key={plan.id}
                  testID="doc-phac-do"
                  icon="document-text-outline"
                  tone="amber"
                  title="Đọc phác đồ mới"
                  sub={woundShortName(wounds.find((w) => w.id === plan.woundId) ?? wounds[0])}
                  onPress={() =>
                    router.push({
                      pathname: '/plan/[patientId]',
                      params: { patientId: p.id, ...(plan.woundId ? { woundId: plan.woundId } : {}) },
                    })
                  }
                />
              ))}
            </ListCard>
          )}
          {todo.retakes.length > 0 && (
            <ListCard>
              {todo.retakes.map((im) => {
                const w = wounds.find((x) => x.id === im.woundId);
                return (
                  <LinkRow
                    key={im.id}
                    icon="camera-outline"
                    tone="amber"
                    title={`Tái khám để chụp lại ảnh${w ? ` · ${woundShortName(w)}` : ''}`}
                    sub={im.retakeRequested}
                    onPress={() =>
                      w
                        ? router.push({ pathname: '/wounds/[id]', params: { id: w.id } })
                        : router.navigate('/patient/history')
                    }
                  />
                );
              })}
            </ListCard>
          )}
        </Section>
      )}

      <FlatRows testID="muc-khac">
        {note && noteWound && (
          <FlatRow
            testID="ghi-chu-bac-si"
            icon="chatbox-ellipses-outline"
            title="Lời dặn của bác sĩ"
            sub={note.instructions}
            subLines={3}
            accessibilityLabel={`Lời dặn của ${account(note.doctorId)?.name ?? 'bác sĩ'}, ${dayPast(note.date, today)}. ${note.instructions}. Chạm để đọc đầy đủ`}
            onPress={() =>
              router.push({ pathname: '/wounds/[id]', params: { id: noteWound.id, the: 'nhan-xet', nx: note.id } })
            }
          />
        )}
        {/* Đứng trước danh sách vết thương để người có nhiều vết vẫn thấy khi chưa cuộn. */}
        <FlatRow
          testID="loi-vao-bao-bat-thuong"
          icon="warning-outline"
          tone="amber"
          title="Báo bất thường"
          onPress={() => router.push({ pathname: '/report', params: { kind: 'symptom' } })}
        />
        {tracked.map((w) => (
          <FlatRow
            key={w.id}
            testID={`the-vet-${w.code}`}
            icon="bandage-outline"
            title={woundDisplayName(w, wounds)}
            sub={lastSeen(w.id)}
            onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: w.id } })}
          />
        ))}
      </FlatRows>
      <SimBadge />
    </Screen>
  );
}

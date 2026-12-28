import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { LeadBlock } from '@/components/base/Lead';
import { Text } from '@/components/base/Text';
import { Button, Chip } from '@/components/base/ui';
import { localDay } from '@/lib/plan/course';
import { dayLong } from '@/lib/patient/patientDate';
import { reconciledThrough } from '@/lib/patient/patientSessions';
import type { Reminder } from '@/lib/plan/reminders';
import { SLOT_STATUS } from '@/lib/plan/sessionSchedule';
import { timeWindowText, todayTasks, type TodayTask } from '@/lib/patient/patientToday';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, space, T } from '@/theme';

const ACTION: Record<
  TodayTask['step'],
  {
    label: string;
    icon:
      'book-outline' | 'arrow-down-circle-outline' | 'play-circle-outline' | 'pulse-outline' | 'document-text-outline';
  } | null
> = {
  read: { label: 'Đọc phác đồ', icon: 'book-outline' },
  load: { label: 'Nạp phác đồ', icon: 'arrow-down-circle-outline' },
  loaded: { label: 'Bắt đầu điều trị', icon: 'play-circle-outline' },
  running: { label: 'Theo dõi điều trị', icon: 'pulse-outline' },
  done: { label: 'Xem kết quả', icon: 'document-text-outline' },
  closed: null,
};

/** Ngày hẹn do ứng dụng tính nên bệnh nhân cần gọi để có giờ cụ thể. */
const CALL_DOCTOR = 'Gọi bác sĩ để hẹn giờ khám.';

/** Buổi hôm nay của bệnh nhân đang đăng nhập (Trang chủ và Thiết bị dùng chung một cách tính). */
export function usePatientToday(patientId?: string): TodayTask[] {
  const { data, me } = useStore();
  const { patient, sessionsOfPatient } = useLookups();
  const p = patient(patientId);
  if (!p) return [];
  return todayTasks(data, {
    patientId: p.id,
    deviceId: p.deviceId,
    sessions: sessionsOfPatient(p.id),
    today: localDay(),
    now: new Date().toISOString(),
    reconciledThrough: reconciledThrough(),
    actor: me,
  });
}

/**
 * Buổi hôm nay. Mỗi vết một khối gồm vị trí, khung giờ, trạng thái và một nút cho bước tiếp theo.
 * Thứ tự theo mã vết, không phải thứ tự ưu tiên; ứng dụng không chọn vết thay bệnh nhân.
 */
export function TodaySessions({ tasks }: { tasks: TodayTask[] }) {
  // Chỉ một nút chính trên màn: phiên đang chạy, nếu không có thì phiên đầu tiên còn việc.
  const main =
    tasks.find((t) => t.step === 'running') ?? tasks.find((t) => t.step !== 'done' && t.step !== 'closed' && !t.reason);
  return (
    <View style={{ gap: space.m }}>
      {tasks.map((t, i) => {
        const st = SLOT_STATUS[t.item.status];
        const a = ACTION[t.step];
        const go = () => {
          const params = { woundId: t.item.woundId, planId: t.item.versionId ?? '', date: t.item.date };
          if (t.step === 'read' || t.step === 'load') router.push({ pathname: '/connect-device', params });
          else if (t.step === 'loaded' || t.step === 'running')
            router.push({ pathname: '/session-monitor', params: { woundId: t.item.woundId } });
          else if (t.step === 'done') router.push({ pathname: '/wounds/[id]', params: { id: t.item.woundId } });
        };
        return (
          <View
            key={t.item.key}
            testID={`viec-${t.item.woundCode}`}
            style={[{ gap: space.s }, i > 0 && { borderTopWidth: 1, borderTopColor: C.divider, paddingTop: space.m }]}
          >
            <View style={{ gap: space.xxs }}>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  columnGap: space.s,
                }}
              >
                <Text style={{ color: C.text, fontWeight: '700', flexShrink: 1 }}>{t.location}</Text>
                {t.item.timeWindow && (
                  <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>
                    {timeWindowText(t.item.timeWindow)}
                  </Text>
                )}
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {t.item.status !== 'due_today' && <Chip label={st.label} tone={st.tone} />}
              {t.step === 'loaded' && <Chip label={t.stepLabel} tone="green" icon="checkmark" />}
            </View>
            {a && (
              <Button
                label={a.label}
                icon={a.icon}
                accessibilityLabel={`${a.label}, ${t.location}`}
                variant={t === main ? 'primary' : 'secondary'}
                disabled={!!t.reason}
                reason={t.reason ?? undefined}
                onPress={go}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

/**
 * Khối mức 1 cho việc hôm nay, chỉ dùng ở Trang chủ (tab Lịch không lặp lại khối này): buổi điều trị, mốc hẹn, hoặc cả hai. Không có việc hôm nay thì không hiện.
 * Mọi buổi đã xong thì khối đổi sang nền trắng, biểu tượng xanh lục.
 */
export function TodayLead({
  tasks,
  due,
  today,
  children,
}: {
  tasks: TodayTask[];
  due: Reminder[];
  today: string;
  children?: ReactNode;
}) {
  if (!tasks.length && !due.length) return null;
  const open = due.length > 0 || tasks.some((t) => t.step !== 'done' && t.step !== 'closed');
  const toDates = () => router.push('/notifications');
  if (!tasks.length) {
    const [first, ...rest] = due;
    return (
      <LeadBlock
        testID="viec-hom-nay"
        tone="today"
        eyebrow={dayLong(today, today)}
        title={first.title}
        onPress={toDates}
        lines={[
          first.place,
          first.detail,
          ...rest.map((r) => `${r.title}: ${r.place ?? r.shortBody ?? r.body}`),
          CALL_DOCTOR,
        ]}
      />
    );
  }
  return (
    <LeadBlock
      testID="viec-hom-nay"
      tone={open ? 'today' : 'done'}
      icon={open ? 'plasma-device' : undefined}
      eyebrow={dayLong(today, today)}
      title={open ? 'Buổi điều trị hôm nay' : 'Đã xong buổi điều trị hôm nay'}
    >
      <TodaySessions tasks={tasks} />
      {due.map((r) => (
        <Text
          key={r.id}
          accessibilityRole="button"
          onPress={toDates}
          style={{ color: C.textBody, fontSize: T.small }}
        >{`${r.title}${r.place ? `: ${r.place}` : ''}. ${CALL_DOCTOR}`}</Text>
      ))}
      {children}
    </LeadBlock>
  );
}

import { router } from 'expo-router';
import { View } from 'react-native';

import { Text } from '@/components/Text';
import { Button, Chip, Muted } from '@/components/ui';
import { localDay } from '@/lib/course';
import { reconciledThrough } from '@/lib/patientSessions';
import { SLOT_STATUS } from '@/lib/sessionSchedule';
import { timeWindowText, todayTasks, type TodayTask } from '@/lib/patientToday';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, T } from '@/theme';

const ACTION: Record<TodayTask['step'], { label: string; icon: 'book-outline' | 'arrow-down-circle-outline' | 'play-circle-outline' | 'pulse-outline' | 'document-text-outline' } | null> = {
  read: { label: 'Đọc phác đồ', icon: 'book-outline' },
  load: { label: 'Nạp phác đồ', icon: 'arrow-down-circle-outline' },
  loaded: { label: 'Bắt đầu điều trị', icon: 'play-circle-outline' },
  running: { label: 'Theo dõi phiên', icon: 'pulse-outline' },
  done: { label: 'Xem kết quả', icon: 'document-text-outline' },
  closed: null,
};

/** Việc hôm nay của bệnh nhân đang đăng nhập (Trang chủ, Thiết bị dùng chung một cách tính). */
export function usePatientToday(patientId?: string): TodayTask[] {
  const { data, me } = useStore();
  const { patient, sessionsOfPatient } = useLookups();
  const p = patient(patientId);
  if (!p) return [];
  return todayTasks(data, { patientId: p.id, deviceId: p.deviceId, sessions: sessionsOfPatient(p.id), today: localDay(), now: new Date().toISOString(), reconciledThrough: reconciledThrough(), actor: me });
}

/**
 * 30/11/2026: danh sách "Việc hôm nay". Mỗi phiên một khối: vết (mã, vị trí), khung giờ, phiên bản phác đồ, trạng thái, bước tiếp theo
 * và một nút. Hai vết đến lịch cùng ngày thì có hai khối riêng; thứ tự theo mã vết, không phải thứ tự ưu tiên.
 */
export function TodaySessions({ tasks }: { tasks: TodayTask[] }) {
  return (
    <View style={{ gap: 12 }}>
      {tasks.map((t, i) => {
        const st = SLOT_STATUS[t.item.status];
        const a = ACTION[t.step];
        const go = () => {
          const params = { woundId: t.item.woundId, planId: t.item.versionId ?? '', date: t.item.date };
          if (t.step === 'read' || t.step === 'load') router.push({ pathname: '/connect-device', params });
          else if (t.step === 'loaded' || t.step === 'running') router.push({ pathname: '/session-monitor', params: { woundId: t.item.woundId } });
          else if (t.step === 'done') router.push({ pathname: '/wounds/[id]', params: { id: t.item.woundId } });
        };
        return (
          <View key={t.item.key} testID={`viec-${t.item.woundCode}`} style={[{ gap: 8 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.divider, paddingTop: 12 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: C.text, fontWeight: '700', fontSize: T.cardTitle }}>{`${t.item.woundCode}: ${t.location}`}</Text>
                <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{timeWindowText(t.item.timeWindow)}</Text>
                <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`Phác đồ phiên bản ${t.item.version ?? '?'}`}</Text>
                <View style={{ flexDirection: 'row', marginTop: 2 }}><Chip label={st.label} tone={st.tone} /></View>
              </View>
            </View>
            <Text style={{ color: C.text, fontSize: T.small }}>
              <Text style={{ color: C.textSoft, fontSize: T.small }}>Bước tiếp theo: </Text>
              <Text style={{ fontWeight: '700', fontSize: T.small }}>{t.stepLabel}</Text>
            </Text>
            {a && <Button label={a.label} icon={a.icon} variant={t.step === 'done' ? 'secondary' : 'primary'} disabled={!!t.reason} reason={t.reason ?? undefined}
              onPress={go} />}
          </View>
        );
      })}
      {tasks.length > 1 && <Muted>Thứ tự theo mã vết, không phải thứ tự ưu tiên điều trị. Chọn phiên của vết cần làm.</Muted>}
    </View>
  );
}

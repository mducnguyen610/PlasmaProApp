import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ActivityCard, ActivityHeading } from '@/components/ActivityHeading';
import { noteText, SessionNoteForm } from '@/components/SessionNoteForm';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Muted, TextLink } from '@/components/ui';
import { activityLabel, activityStamp, activityTime, byPeriod } from '@/lib/activityGroups';
import { sessionResultLabel, syncText } from '@/lib/patientSessions';
import { useStore } from '@/lib/store';
import type { DeviceSession, Wound } from '@/lib/types';
import { woundDisplayName, woundShortName } from '@/lib/woundLocation';
import { C, numeric, space, T } from '@/theme';

const PAGE = 20;

/** Lối lưu ảnh sau điều trị của đúng phiên đó. */
export function SessionPhotoButton({ session }: { session: DeviceSession }) {
  return <Button label="Chụp ảnh sau điều trị" variant="secondary" icon="camera-outline"
    onPress={() => router.push({ pathname: '/patient-photo', params: { sessionId: session.sessionId } })} />;
}

/** Biểu mẫu ghi cảm giác của một phiên và lối lưu ảnh sau điều trị của đúng phiên đó. */
export function SessionNotePanel({ session, onDone }: { session: DeviceSession; onDone: () => void }) {
  return <View testID="ghi-cam-giac" style={{ gap: space.m }}>
    <SessionNoteForm sessionId={session.sessionId} onDone={onDone} />
    <SessionPhotoButton session={session} />
  </View>;
}

/**
 * Các phiên điều trị đã ghi của một bệnh nhân, mới nhất trước, chia theo nhóm thời gian như lịch sử bên bác sĩ.
 * Chạm một phiên để ghi hoặc sửa cảm giác ngay tại dòng đó. Phiên chưa gắn vết thương luôn được ghi rõ.
 */
export function SessionHistory({ sessions, wounds, today, emptyText }: { sessions: DeviceSession[]; wounds: Wound[]; today: string; emptyText: string }) {
  const { data } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  if (!sessions.length) return <Card flat><Muted>{emptyText}</Muted></Card>;
  const rows = [...sessions].sort((a, b) => b.start.localeCompare(a.start));
  const at = (s: DeviceSession) => activityTime(s.start);
  const total = new Map(byPeriod(rows, at, today).map((g) => [g.label, g.items.length]));
  const groups = byPeriod(rows.slice(0, limit), at, today);
  return <View testID="lich-su-phien-dieu-tri">
    {groups.map((g, i) => (
      <View key={g.label}>
        <ActivityHeading label={g.label} count={total.get(g.label) ?? g.items.length} first={i === 0} />
        <ActivityCard>
          {g.items.map((s) => {
            const note = data.sessionNotes.find((x) => x.sessionId === s.sessionId);
            const wound = wounds.find((w) => w.id === s.woundId);
            const name = wound ? woundDisplayName(wound, wounds) : s.woundId ? 'Vết thương không còn trong danh sách' : 'Chưa rõ vết thương nào';
            const when = activityLabel(activityStamp(s.start), today);
            const result = s.status === 'unknown' ? 'Chưa đủ dữ liệu' : sessionResultLabel(s);
            const expanded = open === s.sessionId;
            return <View key={s.sessionId} style={{ borderBottomWidth: 1, borderBottomColor: C.divider }}>
              <Pressable testID={`phien-${s.sessionId}`} accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded}
                accessibilityLabel={`Lần điều trị ${when.full}, ${name}, ${result}, ${s.durationMin} phút. ${syncText(s, 'patient')}. ${note ? noteText(note) : 'Chưa ghi cảm giác'}. Chạm để ${note ? 'sửa' : 'ghi'} cảm giác`}
                onPress={() => setOpen(expanded ? null : s.sessionId)}
                style={({ pressed }) => ({ minHeight: 56, paddingVertical: space.m, gap: space.xs, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  {wound && <Text style={{ color: C.primary, fontWeight: '700', fontSize: T.small }}>{woundShortName(wound)}</Text>}
                  <Text style={[{ marginLeft: 'auto', color: C.textSoft, fontSize: T.caption }, numeric]}>{when.text}</Text>
                </View>
                <Text style={{ color: C.text, fontWeight: '500' }}>{name}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
                  <Chip label={result} tone={s.status === 'completed' ? 'green' : s.status === 'unknown' ? 'gray' : 'amber'} />
                  <Text style={{ color: C.textSoft, fontSize: T.small }}>{`${s.durationMin} phút`}</Text>
                </View>
                <Text style={{ color: note ? C.textBody : C.primary, fontSize: T.small, fontWeight: note ? '400' : '600' }}>{note ? noteText(note) : 'Chưa ghi cảm giác'}</Text>
              </Pressable>
              {expanded && <View style={{ paddingBottom: space.m }}><SessionNotePanel session={s} onDone={() => setOpen(null)} /></View>}
            </View>;
          })}
        </ActivityCard>
      </View>
    ))}
    {rows.length > limit && <TextLink label={`Xem thêm ${Math.min(PAGE, rows.length - limit)} lần điều trị`} onPress={() => setLimit(limit + PAGE)} />}
  </View>;
}

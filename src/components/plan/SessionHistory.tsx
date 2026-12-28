import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ActivityHeading } from '@/components/base/ActivityHeading';
import { FlatRow, FlatRows } from '@/components/base/Lead';
import { noteText, SessionNoteForm } from '@/components/plan/SessionNoteForm';
import { Button, Card, Muted, TextLink } from '@/components/base/ui';
import { activityTime, byPeriod, recordTime } from '@/lib/roles/activityGroups';
import { localDay } from '@/lib/plan/course';
import { dayLong } from '@/lib/patient/patientDate';
import { sessionResultLabel, syncText } from '@/lib/patient/patientSessions';
import { useStore } from '@/lib/store';
import type { DeviceSession, Wound } from '@/lib/types';
import { woundDisplayName } from '@/lib/wound/woundLocation';
import { space } from '@/theme';

const PAGE = 20;

/** Lối lưu ảnh sau điều trị của đúng phiên đó. */
export function SessionPhotoButton({ session }: { session: DeviceSession }) {
  return (
    <Button
      label="Chụp ảnh sau điều trị"
      variant="secondary"
      icon="camera-outline"
      onPress={() => router.push({ pathname: '/patient-photo', params: { sessionId: session.sessionId } })}
    />
  );
}

/** Biểu mẫu ghi cảm giác của một phiên và lối lưu ảnh sau điều trị của đúng phiên đó. */
export function SessionNotePanel({ session, onDone }: { session: DeviceSession; onDone: () => void }) {
  return (
    <View testID="ghi-cam-giac" style={{ gap: space.m }}>
      <SessionNoteForm sessionId={session.sessionId} onDone={onDone} />
      <SessionPhotoButton session={session} />
    </View>
  );
}

/** Một nhóm lần điều trị. Chạm một dòng để ghi hoặc sửa cảm giác ngay tại đó. Chỉ ghi tên vết khi bệnh nhân có nhiều vết hoặc chưa rõ vết. */
function SessionRows({
  sessions,
  all,
  wounds,
  today,
}: {
  sessions: DeviceSession[];
  /** Mọi lần của bệnh nhân, để biết ngày nào có hơn một lần. */ all: DeviceSession[];
  wounds: Wound[];
  today: string;
}) {
  const { data } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <FlatRows>
      {sessions.map((s) => {
        const note = data.sessionNotes.find((x) => x.sessionId === s.sessionId);
        const wound = wounds.find((w) => w.id === s.woundId);
        const name = wound
          ? wounds.length > 1
            ? woundDisplayName(wound, wounds)
            : ''
          : s.woundId
            ? 'Vết thương không còn trong danh sách'
            : 'Chưa rõ vết thương nào';
        const day = localDay(s.start);
        const when = dayLong(day, today);
        const time = all.filter((x) => localDay(x.start) === day).length > 1 ? recordTime(s.start) : '';
        const result = s.status === 'unknown' ? 'Chưa đủ dữ liệu' : sessionResultLabel(s);
        const expanded = open === s.sessionId;
        return (
          <View key={s.sessionId}>
            <FlatRow
              testID={`phien-${s.sessionId}`}
              title={when}
              value={note ? undefined : 'Ghi cảm giác'}
              valueLink
              expanded={expanded}
              sub={[[time, result, `${s.durationMin} phút`].filter(Boolean).join(' · '), name, note && noteText(note)]
                .filter(Boolean)
                .join('\n')}
              accessibilityLabel={`Lần điều trị ${when}${time ? `, ${time}` : ''}, ${name ? `${name}, ` : ''}${result}, ${s.durationMin} phút. ${syncText(s, 'patient')}. ${note ? noteText(note) : 'Chưa ghi cảm giác'}. Chạm để ${note ? 'sửa' : 'ghi'} cảm giác`}
              onPress={() => setOpen(expanded ? null : s.sessionId)}
            />
            {expanded && (
              <View style={{ paddingBottom: space.m }}>
                <SessionNotePanel session={s} onDone={() => setOpen(null)} />
              </View>
            )}
          </View>
        );
      })}
    </FlatRows>
  );
}

/**
 * Các lần điều trị đã ghi của một bệnh nhân, mới nhất trước. Có `first` thì chỉ hiện vài lần gần nhất, "Xem tất cả" mở đủ danh sách
 * tại chỗ, chia theo nhóm thời gian như lịch sử bên bác sĩ.
 */
export function SessionHistory({
  sessions,
  wounds,
  today,
  emptyText,
  first,
}: {
  sessions: DeviceSession[];
  wounds: Wound[];
  today: string;
  emptyText: string;
  first?: number;
}) {
  const [limit, setLimit] = useState(PAGE);
  const [all, setAll] = useState(!first);
  if (!sessions.length)
    return (
      <Card flat>
        <Muted>{emptyText}</Muted>
      </Card>
    );
  const rows = [...sessions].sort((a, b) => b.start.localeCompare(a.start));
  if (!all)
    return (
      <View testID="lich-su-phien-dieu-tri">
        <SessionRows sessions={rows.slice(0, first)} all={rows} wounds={wounds} today={today} />
        {rows.length > first! && <TextLink label={`Xem tất cả ${rows.length} lần`} onPress={() => setAll(true)} />}
      </View>
    );
  const at = (s: DeviceSession) => activityTime(s.start);
  const total = new Map(byPeriod(rows, at, today).map((g) => [g.label, g.items.length]));
  return (
    <View testID="lich-su-phien-dieu-tri">
      {byPeriod(rows.slice(0, limit), at, today).map((g, i) => (
        <View key={g.label}>
          <ActivityHeading label={g.label} count={total.get(g.label) ?? g.items.length} first={i === 0} />
          <SessionRows sessions={g.items} all={rows} wounds={wounds} today={today} />
        </View>
      ))}
      {rows.length > limit && (
        <TextLink
          label={`Xem thêm ${Math.min(PAGE, rows.length - limit)} lần điều trị`}
          onPress={() => setLimit(limit + PAGE)}
        />
      )}
    </View>
  );
}

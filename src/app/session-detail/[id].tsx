/**
 * Logic chốt 25/11/2026 (TONG-HOP-LOGIC-BAC-SI.md mục 5, M28, P10): chi tiết một phiên điều trị, chỉ xem. Trạng thái, thời điểm bệnh nhân
 * bắt đầu, thời điểm thiết bị hoàn thành, thời lượng thực tế, thiết bị đã dùng, kết quả hoặc lỗi, nguyên nhân dừng, các phiên trước.
 * Mọi giá trị lấy từ bản ghi máy báo về (DeviceSession); không suy ra kết quả khi máy chưa báo.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NoAccess, useCanManage, useCanView } from '@/components/roles/Guard';
import { noteText } from '@/components/plan/SessionNoteForm';
import { SessionNotePanel, SessionPhotoButton } from '@/components/plan/SessionHistory';
import { useActivityDay } from '@/components/base/ActivityHeading';
import { Text } from '@/components/base/Text';
import {
  Button,
  Card,
  Chip,
  Disclosure,
  Header,
  InfoRow,
  LinkRow,
  ListCard,
  Muted,
  Notice,
  Screen,
  Section,
  SectionTitle,
  TextLink,
} from '@/components/base/ui';
import { answerText, latestForm, sessionContext, sessionQuestions } from '@/lib/assessment/clinicalQuestions';
import { fmtDuration } from '@/lib/plan/course';
import { fmtDateTime } from '@/lib/format';
import { recordMoment } from '@/lib/roles/activityGroups';
import { LINK_ISSUE_TEXT, sessionResultLabel, sessionsOfPatient, syncText } from '@/lib/patient/patientSessions';
import { sessionFlags } from '@/lib/assessment/recordRules';
import { sessionEndedAt } from '@/lib/plan/sessionSchedule';
import { woundShortName } from '@/lib/wound/woundLocation';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, space, T } from '@/theme';

const RESULT = {
  done: 'Máy báo hoàn thành',
  stopped: 'Máy báo dừng trước khi hoàn thành',
  error: 'Máy báo lỗi',
} as const;

export default function SessionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me } = useStore();
  const { device, patient, wound, ownerOf } = useLookups();
  const today = useActivityDay();
  const [editing, setEditing] = useState(false);
  const s = data.sessions.find((x) => x.sessionId === id);
  const w = wound(s?.woundId);
  const dev = device(s?.deviceId);
  // FR11, FR14: chủ phiên là bệnh nhân ghi trong phiên (hoặc người giữ máy lúc phiên bắt đầu), không phải người đang giữ máy.
  // Máy đã giao cho người khác thì người sau không mở được phiên của người trước bằng đường dẫn trực tiếp.
  const ownerId = s ? ownerOf(s) : undefined;
  const p = patient(ownerId);
  const mismatch = !!w && !!ownerId && w.patientId !== ownerId;
  const canView = useCanView(p);
  const canManage = useCanManage(p);
  if (!s) return <NoAccess notFound />;
  if (!canView || !p || mismatch) return <NoAccess />;

  const status = sessionResultLabel(s);
  const tone =
    s.status === 'completed' ? 'green' : s.status === 'unknown' ? 'gray' : s.endState === 'error' ? 'red' : 'amber';
  const end = sessionEndedAt(s);
  const plan = s.planId ? data.plans.find((x) => x.id === s.planId) : undefined;
  const result =
    s.status === 'unknown'
      ? 'Chưa nhận được kết quả từ máy. Lần này không tính là hoàn thành và cũng không tính là bỏ lỡ.'
      : s.endState
        ? RESULT[s.endState]
        : s.status === 'completed'
          ? 'Hoàn thành, theo bản ghi cũ'
          : 'Dừng trước khi hoàn thành, theo bản ghi cũ';
  // Các lần điều trị trước của cùng bệnh nhân (và cùng vết nếu phiên đã gắn vết); không lấy theo máy để không lẫn phiên của người dùng khác.
  const earlier = sessionsOfPatient(data.sessions, p.id, { devices: data.devices, deviceEvents: data.deviceEvents })
    .filter(
      (x) => x.sessionId !== s.sessionId && (s.woundId ? x.woundId === s.woundId : !x.woundId) && x.start < s.start,
    )
    .sort((a, b) => b.start.localeCompare(a.start))
    .slice(0, 10);

  // Bệnh nhân xem kết quả bằng lời thường; phần đối soát kỹ thuật chỉ còn ở giao diện nhân viên.
  if (me?.role === 'patient') {
    const felt = data.sessionNotes.find((x) => x.sessionId === s.sessionId);
    const outcome =
      s.status === 'unknown'
        ? 'Ứng dụng chưa nhận được kết quả từ máy. Lần này không tính là hoàn thành và cũng không tính là bỏ lỡ.'
        : s.status === 'completed'
          ? 'Đã điều trị đủ thời gian.'
          : s.endState === 'error'
            ? 'Máy báo lỗi và dừng trước khi đủ thời gian.'
            : s.stopCause === 'patient_stop'
              ? 'Bạn đã dừng trước khi đủ thời gian.'
              : 'Máy dừng trước khi đủ thời gian.';
    return (
      <Screen
        header={
          <Header
            back
            help="sessionNote"
            title="Kết quả điều trị"
            identity={{ patient: p, wound: w?.code, location: w ? woundShortName(w) : 'Chưa gắn vết thương' }}
          />
        }
      >
        <Card testID="chi-tiet-phien">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
            <Text style={{ flexGrow: 1, fontWeight: '700', color: C.text }}>{recordMoment(s.start, today)}</Text>
            <Chip label={status} tone={tone} />
          </View>
          <Text style={{ color: C.textBody }}>{outcome}</Text>
          <Text
            style={[{ color: C.textSoft, fontSize: T.small }, numeric]}
          >{`${fmtDuration(Math.round(s.durationMin * 60))}, máy ${dev?.code ?? 'không rõ'}`}</Text>
          {!w && (
            <Muted>
              Chưa rõ lần điều trị này của vết thương nào nên chưa tính vào số buổi đã làm. Bác sĩ sẽ kiểm tra lại.
            </Muted>
          )}
          <Muted>{syncText(s, 'patient')}</Muted>
        </Card>
        <Section title="Cảm giác sau điều trị">
          <Card>
            {felt && !editing ? (
              <View testID="cam-giac-da-ghi">
                <Text style={{ color: C.text }}>{noteText(felt)}</Text>
                <TextLink label="Sửa cảm giác" onPress={() => setEditing(true)} />
                <SessionPhotoButton session={s} />
              </View>
            ) : (
              <SessionNotePanel session={s} onDone={() => (felt ? setEditing(false) : router.back())} />
            )}
          </Card>
        </Section>
        {earlier.length > 0 && (
          <Section title="Các lần điều trị trước">
            <ListCard>
              {earlier.map((x) => (
                <LinkRow
                  key={x.sessionId}
                  icon="pulse-outline"
                  tone={x.status === 'completed' ? 'green' : x.status === 'unknown' ? 'gray' : 'amber'}
                  title={recordMoment(x.start, today)}
                  sub={`${sessionResultLabel(x)} · ${fmtDuration(Math.round(x.durationMin * 60))}`}
                  onPress={() => router.replace({ pathname: '/session-detail/[id]', params: { id: x.sessionId } })}
                />
              ))}
            </ListCard>
          </Section>
        )}
      </Screen>
    );
  }

  // Gộp các mục không có dữ liệu thành một dòng thay vì nhiều dòng "Không rõ".
  const missing = [
    plan?.durationSec == null && 'thời lượng dự kiến',
    !s.planVersion && 'phiên bản phác đồ',
    s.status !== 'completed' && !s.stopCause && 'nguyên nhân dừng',
  ].filter((x): x is string => !!x);
  // Bác sĩ ghi nhận sau phiên. Ghi chú của bệnh nhân hiện cạnh đó, không tự chép sang.
  const after = latestForm(data, { kind: 'session', patientId: p.id, sessionId: s.sessionId })?.answers;
  const note = data.sessionNotes.find((x) => x.sessionId === s.sessionId);
  const flags =
    me?.role !== 'doctor'
      ? []
      : sessionFlags({ startedAt: s.start, endedAt: s.endedAt, durationSec: s.durationMin * 60, status: s.status });
  const canWrite = me?.role === 'doctor' && canManage && !p.archivedAt;
  return (
    <Screen
      header={
        <Header
          back
          title="Lần điều trị"
          identity={{
            patient: p,
            wound: w?.code,
            location: me?.role === 'doctor' && w ? doctorWoundName(w, data) : undefined,
          }}
        />
      }
    >
      <Card testID="chi-tiet-phien">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <Text style={{ flex: 1, fontWeight: '700', color: C.text }}>Trạng thái</Text>
          <Chip label={status} tone={tone} />
        </View>
        <InfoRow label="Bệnh nhân bắt đầu" value={fmtDateTime(s.start)} />
        <InfoRow label="Máy hoàn thành" value={`${fmtDateTime(end.at)}${end.estimated ? ', ước tính' : ''}`} />
        <InfoRow label="Thời lượng thực tế" value={fmtDuration(Math.round(s.durationMin * 60))} />
        {plan?.durationSec != null ? (
          <InfoRow label="Thời lượng dự kiến" value={fmtDuration(plan.durationSec)} />
        ) : null}
        <InfoRow label="Máy đã dùng" value={dev?.code ?? s.deviceId} />
        {s.status !== 'completed' && <InfoRow label="Kết quả hoặc lỗi" value={result} />}
        {flags.length > 0 && <Notice tone="amber">{`${flags.join(' ')} Xem lại lần điều trị này.`}</Notice>}
        {s.stopCause === 'patient_stop' ? (
          <InfoRow label="Nguyên nhân dừng" value="Bệnh nhân chạm “Dừng điều trị” trong ứng dụng" />
        ) : null}
        {/* Vết đã gắn nằm ở dòng nhận diện của bác sĩ, không lặp lại trong thẻ. */}
        {!(w && me?.role === 'doctor') && (
          <InfoRow
            label="Vết thương"
            value={w ? `${w.code}: ${w.location}` : 'Chưa gắn vết thương, không tính tiến độ'}
          />
        )}
        {s.linkIssue && <InfoRow label="Lý do chưa gắn" value={LINK_ISSUE_TEXT[s.linkIssue]} />}
        {s.planVersion ? <InfoRow label="Phác đồ đã nạp" value={`Phiên bản ${s.planVersion}`} /> : null}
        <Disclosure
          title="Thông tin kỹ thuật"
          summary={missing.length ? `Máy chưa gửi ${missing.join(', ')}` : undefined}
        >
          {s.status === 'completed' && <InfoRow label="Kết quả" value={result} />}
          {dev ? <InfoRow label="Dòng máy" value={dev.model} /> : null}
          <InfoRow label="Đồng bộ" value={syncText(s, 'doctor')} />
          <InfoRow
            label="Nguồn"
            value={s.source === 'simulated' ? 'Máy giả lập' : s.source === 'manual' ? 'Nhập tay' : 'Máy'}
          />
        </Disclosure>
      </Card>
      {me?.role === 'doctor' ? (
        <Card testID="sau-phien">
          <SectionTitle>Sau phiên</SectionTitle>
          {note ? <InfoRow label="Bệnh nhân ghi" value={noteText(note)} stack /> : null}
          {after ? (
            sessionQuestions(s, sessionContext(data, s).hasEarlier).map((q) => (
              <InfoRow key={q.id} label={q.label} value={answerText(q, after[q.id])} />
            ))
          ) : (
            <Muted>Bác sĩ chưa ghi nhận sau phiên.</Muted>
          )}
          {canWrite ? (
            <Button
              label={after ? 'Sửa ghi nhận sau phiên' : 'Ghi nhận sau phiên'}
              icon="create-outline"
              variant="secondary"
              onPress={() => router.push({ pathname: '/clinical-form', params: { kind: 'session', id: s.sessionId } })}
            />
          ) : null}
        </Card>
      ) : null}
      {earlier.length > 0 && (
        <Section title="Các lần điều trị trước">
          <ListCard>
            {earlier.map((x) => (
              <LinkRow
                key={x.sessionId}
                icon="pulse-outline"
                tone={x.status === 'completed' ? 'green' : x.status === 'unknown' ? 'gray' : 'amber'}
                title={fmtDateTime(x.start)}
                sub={`${sessionResultLabel(x)} · ${fmtDuration(Math.round(x.durationMin * 60))}`}
                onPress={() => router.replace({ pathname: '/session-detail/[id]', params: { id: x.sessionId } })}
              />
            ))}
          </ListCard>
        </Section>
      )}
    </Screen>
  );
}

import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { confirmDanger, notify, success } from '@/lib/dialog';
/**
 * Logic chốt 25/11/2026 (TONG-HOP-LOGIC-BAC-SI.md mục 4.2; M26, M33, M35): chi tiết phác đồ, 5 nhóm. Nút "Đổi thông số" (tạo phiên bản
 * mới có ngày bắt đầu áp dụng) nằm ở màn này. Xóa phác đồ chỉ khi chưa có phiên (P9), giữ như trước.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DoseRows, PhaseList } from '@/components/plan/CourseCard';
import { NoAccess, useCanView } from '@/components/roles/Guard';
import { doseLine, NextSession, ProgressLine, WeekCard } from '@/components/plan/PlanWeek';
import { planSummaryLines, SlotList, woundSessions } from '@/components/plan/ProtocolTab';
import { Text } from '@/components/base/Text';
import {
  Button,
  Card,
  ListCard,
  Disclosure,
  Field,
  Header,
  InfoRow,
  Muted,
  Notice,
  Screen,
  Section,
  StatusChip,
} from '@/components/base/ui';
import { localDay, phasesOf } from '@/lib/plan/course';
import { modeLabel } from '@/lib/device/capabilities';
import { fmtDate, fmtDateTime, PLAN_STATUS } from '@/lib/format';
import { changeHistory, protocolsOfWound, versionStatusLabel } from '@/lib/plan/planLifecycle';
import { planDeleteBlocker } from '@/lib/plan/planVersion';
import { weekDays } from '@/lib/plan/planWeek';
import { protocolSlots, slotSummary } from '@/lib/plan/sessionSchedule';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, space, T } from '@/theme';
import { PLAN } from '@/theme.status';

export default function PlanDetail() {
  const { protocolId } = useLocalSearchParams<{ protocolId: string }>();
  const { data, me, deletePlan } = useStore();
  const { patient, wound, account } = useLookups();
  const first = data.plans.find((x) => x.protocolId === protocolId);
  const p = patient(first?.patientId);
  const w = wound(first?.woundId);
  const canView = useCanView(p);
  const [delReason, setDelReason] = useState('');
  if (!first || !p || !w) return <NoAccess notFound />;
  if (!canView || me?.role !== 'doctor') return <NoAccess />;

  const views = protocolsOfWound(data.plans, p.id, w.id);
  const view = views.find((v) => v.protocolId === protocolId)!;
  const cur = view.current;
  const canEdit = p.doctorId === me.id && !p.archivedAt;
  const today = localDay();
  const slots = protocolSlots({
    versions: view.versions,
    sessions: woundSessions(data, w, p),
    changes: data.sessionChanges ?? [],
    live: data.liveSessions,
    today,
    nextProtocolStart: views
      .map((x) => x.startDate)
      .filter((d) => d > view.startDate)
      .sort()[0],
  });
  const sum = slotSummary(slots);
  const history = changeHistory(view.versions, fmtDate);
  const blocker = planDeleteBlocker(data.plans, data.sessions, data.deviceLinks ?? [], protocolId);
  const statusLabel = versionStatusLabel(cur) ?? PLAN_STATUS[cur.status].label;

  const live = view.open && cur.status === 'active';
  const next = live ? slots.find((s) => !s.extra && (s.status === 'due_today' || s.status === 'upcoming')) : undefined;
  const phase = phasesOf(cur).findIndex((ph) => ph.from <= today && today <= ph.to);
  const progress = <ProgressLine done={sum.completed} total={sum.planned} end={fmtDate(cur.endDate)} />;
  const unread = cur.confirmed && !cur.patientAckAt;
  // Chỉ nêu nhóm có số khác 0. "Chưa đủ dữ liệu" không phải bỏ lỡ.
  const gaps = [
    [sum.missed, 'bỏ lỡ'],
    [sum.failedOrInterrupted, 'không thành công hoặc gián đoạn'],
    [sum.noData, 'chưa đủ dữ liệu'],
  ]
    .filter(([n]) => n)
    .map(([n, label]) => `${n} ${label}`);

  // Cùng bố cục với màn Phác đồ của bệnh nhân (buổi tiếp theo, tuần này, tiến độ, rồi mục mở rộng);
  // chỉ để đọc, đổi thông số và quản lý phác đồ nằm ở màn Phác đồ (wound-plan). Bác sĩ có thêm trạng thái đã đọc, kết quả từng phiên và lịch sử thay đổi.
  return (
    <Screen header={<Header back title={view.title} identity={{ patient: p, location: doctorWoundName(w, data) }} />}>
      <View
        testID="trang-thai-phac-do"
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}
      >
        <StatusChip status={PLAN[cur.status]} label={statusLabel} />
        <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>
          {[
            `Phiên bản ${cur.version}`,
            cur.patientAckAt
              ? `Bệnh nhân đã đọc ${fmtDate(localDay(cur.patientAckAt))}`
              : !cur.confirmed
                ? 'Chưa gửi bệnh nhân'
                : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      {live && unread ? (
        <Notice tone="amber" icon="alert-circle-outline">
          Bệnh nhân chưa xác nhận đã đọc nên chưa nạp được phác đồ.
        </Notice>
      ) : null}
      {view.pending ? (
        <Notice
          tone="blue"
          icon="time-outline"
        >{`Phiên bản ${view.pending.version} áp dụng từ ${fmtDate(view.pending.effectiveFrom)}. ${view.pending.patientAckAt ? `Bệnh nhân đã đọc ${fmtDate(localDay(view.pending.patientAckAt))}.` : 'Bệnh nhân chưa xác nhận đã đọc.'}`}</Notice>
      ) : null}
      {next ? (
        <NextSession
          date={next.date}
          today={today}
          detail={[doseLine(cur), cur.treatmentMode && modeLabel(cur.treatmentMode)].filter(Boolean).join(' · ')}
        />
      ) : null}
      {live ? (
        <WeekCard days={weekDays(slots, today)} today={today}>
          {progress}
        </WeekCard>
      ) : (
        <Card testID="the-tien-do">{progress}</Card>
      )}
      {cur.notes ? (
        <Section title="Ghi chú cho bệnh nhân">
          <Card flat>
            <Text style={{ color: C.text }}>{cur.notes}</Text>
          </Card>
        </Section>
      ) : null}
      <View testID="chi-tiet-phac-do">
        <ListCard>
          <Disclosure title="Lịch cả phác đồ" summary={`${fmtDate(view.startDate)} đến ${fmtDate(cur.endDate)}`}>
            <PhaseList plan={cur} current={live && phase >= 0 ? phase : undefined} />
            <InfoRow
              label="Khung giờ thực hiện"
              value={cur.timeWindow ? `${cur.timeWindow.from} đến ${cur.timeWindow.to}` : 'Chưa đặt'}
            />
          </Disclosure>
          <Disclosure title="Thông số điều trị" summary={doseLine(cur)}>
            <DoseRows plan={cur} />
            {cur.minIntervalMin != null ? (
              <InfoRow label="Giãn cách giữa các lần" value={`${cur.minIntervalMin} phút`} />
            ) : null}
          </Disclosure>
          <Disclosure title="Kết quả từng buổi" summary={gaps.join(' · ') || `${slots.length} buổi`}>
            {sum.noData ? (
              <Muted>“Chưa đủ dữ liệu” là buổi chưa nhận được kết quả từ máy, không tính là bỏ lỡ.</Muted>
            ) : null}
            <SlotList slots={slots} plan={cur} canChange={false} onChange={() => {}} limit={14} />
          </Disclosure>
          <Disclosure title="Lịch sử thay đổi" summary={`${history.length} lần`}>
            {history.map((h, i) => (
              <View
                key={`${h.at}-${i}`}
                style={{
                  gap: space.xxs,
                  paddingVertical: space.s,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: C.divider,
                }}
              >
                <Text
                  style={[{ color: C.text, fontWeight: '600', fontSize: T.small }, numeric]}
                >{`${fmtDateTime(h.at)} · ${h.title}`}</Text>
                <Muted>{`${h.by === 'system' ? 'Tự động' : (account(h.by)?.name ?? h.by)}${h.reason ? ` · Lý do: ${h.reason}` : ''}`}</Muted>
              </View>
            ))}
            {view.versions.length > 1 && (
              <Disclosure title="Nội dung các phiên bản" summary={`${view.versions.length} phiên bản`}>
                {view.versions.map((v) => (
                  <View key={v.id} style={{ gap: space.xxs, paddingVertical: space.s }}>
                    <Text
                      style={{ color: C.text, fontWeight: '600' }}
                    >{`Phiên bản ${v.version} · ${versionStatusLabel(v) ?? PLAN_STATUS[v.status].label}`}</Text>
                    {planSummaryLines(v).map((l) => (
                      <Muted key={l}>{l}</Muted>
                    ))}
                  </View>
                ))}
              </Disclosure>
            )}
          </Disclosure>
        </ListCard>
      </View>
      {canEdit && !blocker && (
        <Card flat>
          <Disclosure icon="trash-outline" title="Xóa phác đồ">
            {
              <View style={{ gap: space.s }}>
                <Muted>Nhật ký ghi người xóa, thời điểm và lý do.</Muted>
                <Field
                  label="Lý do xóa"
                  value={delReason}
                  onChangeText={setDelReason}
                  placeholder="Ví dụ: lập nhầm vết thương"
                />
                <Button
                  label="Xóa phác đồ"
                  icon="trash-outline"
                  variant="danger"
                  disabled={!delReason.trim()}
                  reason="Nhập lý do xóa."
                  onPress={() =>
                    confirmDanger(
                      'Xóa phác đồ?',
                      `Cả ${view.versions.length} phiên bản của phác đồ này sẽ bị xóa. Thao tác này không thể hoàn tác.`,
                      async () => {
                        try {
                          await deletePlan(protocolId, delReason);
                          success('Đã xóa phác đồ');
                          router.back();
                        } catch (e) {
                          notify('Chưa xóa được', e instanceof Error ? e.message : String(e));
                        }
                      },
                      'Xóa',
                    )
                  }
                />
              </View>
            }
          </Disclosure>
        </Card>
      )}
    </Screen>
  );
}

import { router } from 'expo-router';
import { useState } from 'react';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { NoAccess } from '@/components/roles/Guard';
import { Button, Empty, Header, LinkRow, ListCard, Muted, Screen, Section } from '@/components/base/ui';
import { recordMoment } from '@/lib/roles/activityGroups';
import { adminTasks } from '@/lib/roles/adminTasks';
import { notify, success } from '@/lib/dialog';
import { dayLong } from '@/lib/patient/patientDate';
import { patientTasks } from '@/lib/patient/patientTasks';
import { computeReminders, scheduleReminders } from '@/lib/plan/reminders';
import { useLookups, useStore } from '@/lib/store';
import { woundInline } from '@/lib/wound/woundLocation';

/**
 * Thông báo của bệnh nhân: việc cần làm và các mốc dự kiến, cùng cách xếp nhóm và dòng với Thông báo của bác sĩ.
 * Danh sách tính từ dữ liệu hiện có; kho dữ liệu chưa lưu trạng thái đã đọc nên không hiện nhãn đã đọc hay chưa đọc.
 */
export function PatientNotices() {
  const { data, me } = useStore();
  const { wound } = useLookups();
  const today = useActivityDay();
  const [busy, setBusy] = useState(false);
  if (me?.role !== 'patient' || !me.patientId) return <NoAccess />;
  const t = patientTasks(data, me.patientId);
  const reminders = computeReminders(data, me.patientId, today);
  const dates = reminders.filter((r) => r.kind !== 'retake' && r.date >= today);
  const remind = async () => {
    setBusy(true);
    try {
      const r = await scheduleReminders(reminders);
      if (r.denied)
        notify(
          'Chưa bật được nhắc lịch',
          'Hãy cho phép thông báo trong Cài đặt của điện thoại. Trình duyệt web không hỗ trợ nhắc lịch.',
        );
      else success('Đã bật nhắc lịch', `Điện thoại sẽ nhắc lúc 8:00 vào ${r.scheduled} ngày hẹn.`);
    } catch (e) {
      notify('Chưa bật được nhắc lịch', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen rememberScroll="notifications" header={<Header back help="notifications" title="Thông báo" />}>
      {!t.total && !t.fault && !dates.length && (
        <Empty icon="notifications-off-outline" text="Không có việc cần làm." />
      )}
      {(t.total > 0 || t.fault) && (
        <Section title="Việc cần làm" testID="nhom-can-thuc-hien">
          <ListCard>
            {t.fault && (
              <LinkRow
                icon="warning-outline"
                tone="red"
                title={`Máy ${t.fault.code} đang báo lỗi`}
                sub={`${recordMoment(t.fault.fault!.at, today)}. Xem cách xử lý`}
                onPress={() => router.navigate('/patient/device')}
              />
            )}
            {t.plans.map((plan) => {
              const w = plan.woundId ? wound(plan.woundId) : undefined;
              return (
                <LinkRow
                  key={plan.id}
                  icon="document-text-outline"
                  tone="amber"
                  title={`Đọc phác đồ mới${w ? ` cho ${woundInline(w)}` : ''}`}
                  sub={`Bác sĩ cập nhật ${recordMoment(plan.editedAt, today).replace(/^./, (c) => c.toLocaleLowerCase('vi'))}`}
                  onPress={() =>
                    router.push({
                      pathname: '/plan/[patientId]',
                      params: { patientId: plan.patientId, ...(plan.woundId ? { woundId: plan.woundId } : {}) },
                    })
                  }
                />
              );
            })}
            {t.retakes.map((im) => {
              const w = wound(im.woundId);
              return (
                <LinkRow
                  key={im.id}
                  icon="camera-reverse-outline"
                  tone="amber"
                  title={`Tái khám để chụp lại ảnh${w ? ` ${woundInline(w)}` : ''}`}
                  sub={im.retakeRequested}
                  onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: im.woundId } })}
                />
              );
            })}
          </ListCard>
        </Section>
      )}
      {dates.length > 0 && (
        <Section
          title="Ngày tái khám sắp tới"
          testID="nhom-moc-sap-toi"
          caption="Ngày dự kiến theo lịch bác sĩ đặt. Hãy gọi bác sĩ để hẹn giờ."
        >
          <ListCard>
            {dates.map((r) => (
              <LinkRow
                key={r.id}
                icon="calendar-outline"
                tone="blue"
                title={r.homeTitle ?? r.title}
                sub={dayLong(r.date, today)}
              />
            ))}
          </ListCard>
          <Button
            label="Bật nhắc lịch"
            icon="notifications-outline"
            variant="secondary"
            loading={busy}
            onPress={() => void remind()}
          />
          <Muted>Điện thoại nhắc lúc 8:00 vào các ngày này.</Muted>
        </Section>
      )}
    </Screen>
  );
}

/** Thông báo của quản trị viên: cảnh báo để theo dõi và xử lý, rồi việc đang chờ. Chỉ hiện mã hồ sơ. */
export function AdminNotices() {
  const { data, me } = useStore();
  const { patient, device } = useLookups();
  const today = useActivityDay();
  if (me?.role !== 'admin') return <NoAccess />;
  const t = adminTasks(data);
  const alerts = t.errors.length + t.faults.length + t.reports.length;
  const waiting = t.pending.length + t.unassigned.length;
  return (
    <Screen rememberScroll="notifications" header={<Header back help="notifications" title="Thông báo" />}>
      {!alerts && !waiting && <Empty icon="notifications-off-outline" text="Không có việc cần xử lý." />}
      {alerts > 0 && (
        <Section title="Cảnh báo" testID="nhom-canh-bao">
          <ListCard>
            {t.errors.map((e) => (
              <LinkRow
                key={e.id}
                icon="cloud-offline-outline"
                tone="red"
                title={e.message}
                sub={['Lỗi đồng bộ', device(e.deviceId)?.code, recordMoment(e.at, today)].filter(Boolean).join(' · ')}
                onPress={() => router.push({ pathname: '/admin-log/[id]', params: { id: e.id } })}
              />
            ))}
            {t.faults.map((d) => (
              <LinkRow
                key={d.id}
                icon="plasma-device"
                tone="red"
                title={`${d.code}: ${d.fault!.message}`}
                sub={['Máy báo lỗi', patient(d.patientId)?.code, recordMoment(d.fault!.at, today)]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => router.push({ pathname: '/devices/[id]', params: { id: d.id } })}
              />
            ))}
            {t.reports.map((r) => (
              <LinkRow
                key={r.id}
                icon="chatbubble-ellipses-outline"
                tone="amber"
                title={r.content}
                sub={[
                  'Bệnh nhân báo sự cố',
                  patient(r.patientId)?.code,
                  device(r.deviceId)?.code,
                  recordMoment(r.date, today),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => router.push({ pathname: '/reports/[id]', params: { id: r.id } })}
              />
            ))}
          </ListCard>
          {t.faults.length + t.reports.length > 0 && (
            <Muted>Bác sĩ phụ trách xử lý lỗi máy và sự cố bệnh nhân báo. Quản trị viên theo dõi.</Muted>
          )}
        </Section>
      )}
      {waiting > 0 && (
        <Section title="Việc đang chờ" testID="nhom-viec-dang-cho">
          <ListCard>
            {t.pending.map((a) => (
              <LinkRow
                key={a.id}
                icon="person-add-outline"
                tone="amber"
                title={`Duyệt tài khoản @${a.username}`}
                sub="Chờ duyệt"
                onPress={() => router.push({ pathname: '/admin-account/[id]', params: { id: a.id } })}
              />
            ))}
            {t.unassigned.map((p) => (
              <LinkRow
                key={p.id}
                icon="people-outline"
                tone="amber"
                title={`Phân công bác sĩ cho ${p.code}`}
                sub="Chưa có bác sĩ phụ trách"
                onPress={() =>
                  router.navigate({
                    pathname: '/admin/accounts',
                    params: { loc: 'assign', request: String(Date.now()) },
                  })
                }
              />
            ))}
          </ListCard>
        </Section>
      )}
    </Screen>
  );
}

import { confirmDanger, notify, success } from '@/lib/dialog';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { PatientLoginCode } from '@/components/server/PatientLoginCode';
import { Text } from '@/components/base/Text';
import { useActivityDay } from '@/components/base/ActivityHeading';
import { captureTimeAt, recordDay } from '@/lib/roles/activityGroups';

import { CaptureVisitButton } from '@/components/capture/CaptureWoundSheet';
import { HomeAlert } from '@/components/roles/HomeShell';
import { FlatRow, FlatRows } from '@/components/base/Lead';
import { FACTORS, latestForm, missingCount, patientQuestions } from '@/lib/assessment/clinicalQuestions';
import { MoreMenu, type MenuItem } from '@/components/base/MoreMenu';
import { Sheet } from '@/components/base/Sheet';
import { canScanPatient, demoBarcodeMode } from '@/lib/patient/barcodeVault';
import { PatientBarcode } from '@/components/patient/PatientBarcode';
import { noteNeedsAttention, noteText } from '@/components/plan/SessionNoteForm';
import { NoAccess, useCanView } from '@/components/roles/Guard';
import {
  Button,
  Card,
  Chip,
  Disclosure,
  Field,
  Header,
  InfoRow,
  LinkRow,
  Muted,
  Notice,
  Screen,
  SectionTitle,
  TextLink,
} from '@/components/base/ui';
import { formatAreaDisplay } from '@/lib/naming';
import { unlinkedSessions } from '@/lib/patient/patientSessions';
import { fmtDate, fmtDateTime, PLAN_STATUS, WOUND_STATUS } from '@/lib/format';
import { deviceStatus, hasActivePlan } from '@/lib/equipment/deviceState';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, space, T } from '@/theme';
import { patientVisits } from '@/lib/wound/visits';
import { features } from '@/lib/variant';
import { CLOUD_LINK, cloudState } from '@/theme.status';
import { localDay } from '@/lib/plan/course';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { heldFor, heldTitle } from '@/lib/assessment/heldView';
import { openReportsFor, reportTitle } from '@/lib/assessment/reportView';
import type { Wound } from '@/lib/types';
import { CARE_STATUS, lastExams, patientCareStatus, woundUpdatedAt } from '@/lib/wound/woundStatus';
import { protocolsOfWound } from '@/lib/plan/planLifecycle';
import { ArchiveSheet, ReasonSheet, UndoNotice } from '@/components/wound/RecordParts';
import { PatientCheck, SIMILAR_TEXT, SimilarPhotos } from '@/components/patient/PatientCheck';
import { CUE_MAX, similarRecords } from '@/lib/patient/patientMatch';
import { WoundRecordCard } from '@/components/wound/WoundRecordCard';
import { woundShortName } from '@/lib/wound/woundLocation';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import {
  ARCHIVE_REASON_SUGGESTIONS,
  archiveBlockerOf,
  openPlansOf,
  TRACKING_KIND_LABEL,
  trackingHistory,
} from '@/lib/wound/tracking';

// BS03 – Hồ sơ bệnh nhân: thông tin, bác sĩ phụ trách, thiết bị, liệu trình, vết thương.
const IDENTITY_FIELDS = ['Họ tên', 'Ngày sinh', 'Giới tính', 'Số điện thoại'];
const barcodeTitle = demoBarcodeMode ? 'Mã thử nghiệm' : 'Ảnh mã vạch bệnh viện';
const IDENTITY = 'Nhận diện bệnh nhân';
type Panel = 'Thông tin hồ sơ' | typeof IDENTITY | typeof barcodeTitle | 'Máy' | 'Lưu trữ hồ sơ';
/** Số lần khám hiện sẵn dưới các vết. Nhiều hơn thì mở tại chỗ bằng "Xem cả ... lần". */
const VISITS_SHOWN = 2;

export default function PatientDetail() {
  const { id, the, chup } = useLocalSearchParams<{ id: string; the?: string; chup?: string }>();
  const { data, me, server, refreshServer, archivePatient, restorePatient, assignDevice, setLifecycle, setPatientCue } =
    useStore();
  useFocusEffect(
    useCallback(() => {
      void refreshServer(id);
    }, [refreshServer, id]),
  );
  const { patient, account, device, woundsOf, sessionsOfPatient, imagesOf } = useLookups();
  const p = patient(id);
  const today = useActivityDay();
  const canView = useCanView(p);
  const [allVisits, setAllVisits] = useState(the === 'lan-kham');
  const [panel, setPanel] = useState<Panel | null>(the === 'quan-ly' ? 'Thông tin hồ sơ' : null);
  const closePanel = () => setPanel(null);
  const [giving, setGiving] = useState<{ id: string; code: string } | null>(null);
  const [cue, setCue] = useState('');
  const [archiving, setArchiving] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  // Thông báo ngay sau lưu trữ, có nút Hoàn tác (khôi phục). Mất khi rời màn; sau đó khôi phục bằng nút Khôi phục hồ sơ.
  const [undo, setUndo] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  if (!p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;

  const isDoctor = me?.role === 'doctor';
  // Giai đoạn B (CN1 H9): bác sĩ khác xem được hồ sơ và lịch sử, không sửa. Mọi nút sửa chỉ cho bác sĩ phụ trách.
  const record = isDoctor ? patientTitle(p) : p.code;
  const isOwner = isDoctor && p.doctorId === me?.id;
  // Hồ sơ đã lưu trữ: chỉ xem. Ẩn các nút tạo dữ liệu mới; store cũng từ chối (requireDoctor), không chỉ dựa vào việc ẩn nút.
  const archived = !!p.archivedAt;
  const canEdit = isOwner && !archived;
  const dev = device(p.deviceId);
  const cloud = dev ? CLOUD_LINK[cloudState(dev.online, dev.lastSync, now)] : null;
  // Giai đoạn B (CN1 H6): vết mới cập nhật trước (ảnh, phác đồ, phiên, mốc liền thương, sửa vị trí).
  const updatedOf = (wid: string) => {
    const w = data.wounds.find((x) => x.id === wid)!;
    return woundUpdatedAt(w, data.images, data.plans, data.sessions);
  };
  const wounds = [...woundsOf(p.id)].sort(
    (a, b) => updatedOf(b.id).localeCompare(updatedOf(a.id)) || b.code.localeCompare(a.code),
  );
  // CN1 H7 (XN-12): trạng thái chung theo ưu tiên đang điều trị > cần tái khám > chưa điều trị > đã kết thúc.
  const overall = CARE_STATUS[patientCareStatus(wounds, data.plans, lastExams(data))];
  // Báo cáo chưa xử lý hiện một dòng ở đầu hồ sơ (thay quyết định 09/12); mở màn /reports/[id], quyền vẫn theo openReportsFor.
  const reports = isOwner ? openReportsFor(data, me?.id).filter((r) => r.patientId === p.id) : [];
  const held = isOwner ? heldFor(data, me?.id).filter((h) => h.patientId === p.id) : [];
  // UX-09 a (Đợt 11): ghi chú sau buổi điều trị có đau từ 7, đỏ da hoặc sưng hiện cùng khối báo cáo. Chỉ hiển thị;
  // không tính vào điểm chú ý, không tạo báo cáo (QĐ-3 chưa đổi).
  const mySessions = sessionsOfPatient(p.id);
  // Phiên không gắn được vết (chưa nạp, nạp không chắc chắn, lệch vết): không tính tiến độ vết nào, bác sĩ phụ trách cần đối soát.
  const unlinked = isOwner ? unlinkedSessions(mySessions) : [];
  const flaggedNotes = isOwner
    ? mySessions
        .map((s) => ({ s, n: data.sessionNotes.find((x) => x.sessionId === s.sessionId) }))
        .filter((x): x is { s: (typeof x)['s']; n: NonNullable<(typeof x)['n']> } => !!x.n && noteNeedsAttention(x.n))
        .sort((a, b) => b.s.start.localeCompare(a.s.start))
    : [];

  // Máy rảnh để giao: chưa gán ai, đã khử khuẩn (Sẵn sàng) và không báo lỗi (CN4 D2).
  const freeDevices = data.devices.filter((d) => !d.patientId && deviceStatus(d) === 'ready');
  // CN4 D2: chỉ giao khi bệnh nhân có phác đồ đang hoạt động; store kiểm lại (assignBlocker).
  const noActivePlan = !hasActivePlan(data.plans, p.id);
  // UX-07 (Đợt 8): giao máy cần xác nhận vì giao nhầm thì thu hồi kéo theo khử khuẩn. Xác nhận bằng ảnh vết đang có phác đồ và mã máy.
  const giveDevice = async (deviceId: string, code: string) => {
    setGiving(null);
    try {
      await assignDevice(deviceId, p.id);
      success(`Đã giao máy ${code}`, record);
    } catch (e) {
      notify('Chưa giao được máy', e instanceof Error ? e.message : String(e));
    }
  };
  const takeBack = () =>
    confirmDanger(
      `Thu hồi máy ${dev?.code ?? ''} từ ${record}?`,
      'Kiểm tra đúng bệnh nhân và mã máy trước khi thu hồi.\nMáy sẽ được gỡ khỏi hồ sơ, bỏ đầu phát đang dùng và chuyển sang chờ khử khuẩn.',
      async () => {
        try {
          if (dev) {
            await setLifecycle(dev.id, 'returned');
            success(`Đã thu hồi máy ${dev.code}`);
          }
        } catch (e) {
          notify('Chưa thu hồi được', e instanceof Error ? e.message : String(e));
        }
      },
      'Thu hồi',
    );
  // Lưu trữ có lý do, ngày hiệu lực, ô xác nhận hệ quả; khôi phục có lý do; cả hai ghi lịch sử (tracking.ts).
  const archiveWhy = archiveBlockerOf(data, p.id);
  const openPlans = openPlansOf(data, p.id).map(
    (pl) =>
      `${protocolsOfWound(data.plans, p.id, pl.woundId ?? '').find((x) => x.current.id === pl.id)?.title ?? 'Phác đồ'} (${PLAN_STATUS[pl.status].label})`,
  );
  const historyWound = (id: string) => {
    const w = wounds.find((item) => item.id === id);
    if (!w) return '';
    return isDoctor ? doctorWoundName(w, data) : w.code;
  };
  const woundLines = woundsOf(p.id).map(
    (w) => `${isDoctor ? doctorWoundName(w, data) : woundShortName(w)}: ${WOUND_STATUS[w.status].label}`,
  );
  const doArchive = async (input: { reason: string; effectiveDate: string; confirmed: boolean }) => {
    await archivePatient({ patientId: p.id, ...input });
    setUndo(`Đã lưu trữ hồ sơ.`);
  };
  const undoArchive = async () => {
    if (archiving) return;
    setArchiving(true);
    try {
      await restorePatient({ patientId: p.id, reason: 'Hoàn tác ngay sau khi lưu trữ' });
      setUndo(null);
    } catch (e) {
      notify('Chưa hoàn tác được', e instanceof Error ? e.message : String(e));
    } finally {
      setArchiving(false);
    }
  };
  const history = trackingHistory(data.trackingEvents, p.id);
  const woundImages = wounds.flatMap((w) => imagesOf(w.id));
  const attention = [
    flaggedNotes.length ? `${flaggedNotes.length} ghi chú cần xem` : '',
    unlinked.length ? `${unlinked.length} phiên chưa rõ của vết thương nào` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const pVisits = patientVisits(
    wounds.map((w) => w.id),
    woundImages,
    data.evaluations,
    data.visits ?? [],
    p.id,
  );

  // Bảy câu hỏi một lần mỗi bệnh nhân, luôn mở từ một dòng của hồ sơ; dòng ghi rõ còn thiếu mấy câu.
  const openFactors = () => router.push({ pathname: '/clinical-form', params: { kind: 'patient', id: p.id } });
  const factorsLeft = canEdit
    ? missingCount(patientQuestions(), latestForm(data, { kind: 'patient', patientId: p.id })?.answers)
    : 0;
  // Hồ sơ dễ nhầm: bác sĩ so ảnh và đặt ghi chú để lần sau nhận ra ngay. Máy chủ chưa có chỗ lưu ghi chú nên chỉ so ảnh.
  const similar = canEdit && similarRecords(data, p, today).length > 0;
  const openIdentity = () => {
    setCue(p.cue ?? '');
    setPanel(IDENTITY);
  };
  const saveCue = async () => {
    try {
      await setPatientCue(p.id, cue);
      closePanel();
      success(cue.trim() ? 'Đã lưu ghi chú nhận diện' : 'Đã xóa ghi chú nhận diện');
    } catch (e) {
      notify('Chưa lưu được ghi chú', e instanceof Error ? e.message : String(e));
    }
  };
  const entry = (label: Panel, icon: MenuItem['icon']): MenuItem => ({ label, icon, onPress: () => setPanel(label) });
  const menu = [
    entry('Thông tin hồ sơ', 'document-text-outline'),
    ...(canEdit && wounds.length
      ? [
          {
            label: 'Thêm vết thương',
            icon: 'add' as const,
            testID: 'menu-them-vet',
            onPress: () => router.push({ pathname: '/wound-new/[patientId]', params: { patientId: p.id } }),
          },
        ]
      : []),
    ...(canEdit && !server
      ? [{ label: IDENTITY, icon: 'person-outline' as const, testID: 'menu-nhan-dien', onPress: openIdentity }]
      : []),
    ...(isOwner && canScanPatient && !server ? [entry(barcodeTitle, 'barcode-outline')] : []),
    ...(features.devices && !isDoctor ? [entry('Máy', 'plasma-device')] : []),
    entry('Lưu trữ hồ sơ', 'archive-outline'),
  ];
  const following = wounds.filter((w) => w.status !== 'closed');
  const closed = wounds.filter((w) => w.status === 'closed');
  const planWounds = following.filter((w) => protocolsOfWound(data.plans, p.id, w.id).some((x) => x.open));
  const factorsTotal = patientQuestions().length;
  const planText = (w: Wound) => {
    const view = protocolsOfWound(data.plans, p.id, w.id).find((x) => x.open);
    return view ? PLAN_STATUS[view.current.status].label : 'Chưa có';
  };
  const visitRow = (v: (typeof pVisits)[number], i: number) => {
    const ws = v.wounds
      .map((x) => ({ v: x, w: data.wounds.find((y) => y.id === x.woundId) }))
      .filter((x): x is { v: typeof x.v; w: Wound } => !!x.w);
    const photos = v.wounds.flatMap((x) => x.imageIds).length;
    const forms = v.wounds.flatMap((x) => x.evaluationIds).length;
    const has = [photos ? `${photos} ảnh` : '', forms ? 'phiếu' : ''].filter(Boolean).join(' và ') || 'Chưa có ảnh';
    const results = ws.map(({ v: x, w }) =>
      [
        wounds.length > 1 ? (isDoctor ? doctorWoundName(w, data) : w.code) : '',
        x.areaCm2 != null ? formatAreaDisplay(x.areaCm2) : 'Chưa đo',
      ]
        .filter(Boolean)
        .join(' '),
    );
    const day = isDoctor ? recordDay(v.date, today) : fmtDate(v.date);
    const time = captureTimeAt(pVisits, i);
    return (
      <FlatRow
        key={v.key}
        testID={`lan-kham-${v.code ?? v.key}`}
        icon="calendar-outline"
        title={[day, time].filter(Boolean).join(' · ')}
        sub={[...results, has].join(' · ')}
        accessibilityLabel={`Khám ngày ${fmtDate(v.date)}${time ? ` lúc ${time}` : ''}. ${[...results, has].join(', ')}`}
        onPress={() => router.push({ pathname: '/visits/[visitKey]', params: { visitKey: v.key, patientId: p.id } })}
      />
    );
  };
  const shownVisits = allVisits ? pVisits : pVisits.slice(0, VISITS_SHOWN);
  return (
    <Screen
      rememberScroll={p.id}
      topAction={canEdit ? <CaptureVisitButton patient={p} initiallyOpen={chup === '1'} /> : undefined}
      header={
        <Header
          help="patient"
          back
          title={record}
          subtitle={isDoctor ? p.cue : undefined}
          titleTestID="thong-tin-ca-nhan"
          subtitleTestID="ghi-chu-nhan-dien"
          rightInline
          right={<MoreMenu testID="menu-ho-so" label="Quản lý hồ sơ" title="Hồ sơ" items={menu} />}
        />
      }
    >
      {(similar || reports.length > 0 || held.length > 0 || !!dev?.fault || !!attention) && (
        <View testID="viec-can-xem" style={{ gap: space.s }}>
          {reports.length > 0 && (
            <HomeAlert
              testID="bao-cao-chua-xu-ly"
              icon="warning-outline"
              text={
                reports.length > 1
                  ? `${reports.length} báo cáo bất thường`
                  : `${reportTitle(reports[0]).replace('Bệnh nhân báo', 'Báo')}, ${recordDay(reports[0].date, today).toLowerCase()}`
              }
              onPress={() => router.push({ pathname: '/reports/[id]', params: { id: reports[0].id } })}
            />
          )}
          {held.length > 0 && (
            <HomeAlert
              testID="ban-ghi-cho-xem"
              icon="time-outline"
              text={held.length > 1 ? `${held.length} bản ghi chờ xem` : `${heldTitle(held[0])} chờ xem`}
              onPress={() => router.push({ pathname: '/held/[id]', params: { id: held[0].id } })}
            />
          )}
          {!!dev?.fault && (
            <HomeAlert
              testID="xem-loi-thiet-bi"
              tone="red"
              icon="plasma-device"
              text={`${dev.code} báo lỗi`}
              onPress={() => setPanel('Máy')}
            />
          )}
          {similar && (
            <HomeAlert testID="xem-ho-so-tuong-tu" icon="images-outline" text={SIMILAR_TEXT} onPress={openIdentity} />
          )}
          {!!attention && (
            <HomeAlert
              testID="xem-ghi-chu"
              icon="document-text-outline"
              text={attention}
              onPress={() => setPanel('Thông tin hồ sơ')}
            />
          )}
        </View>
      )}
      {undo && archived ? (
        <UndoNotice text={undo} busy={archiving} onUndo={() => void undoArchive()} onClose={() => setUndo(null)} />
      ) : null}
      {isDoctor && !isOwner && (
        <Notice
          icon="eye-outline"
          tone="gray"
        >{`Hồ sơ do ${account(p.doctorId)?.name ?? 'bác sĩ khác'} phụ trách. Bạn chỉ có thể xem hồ sơ này.`}</Notice>
      )}
      {isDoctor && archived && (
        <Notice
          icon="archive-outline"
          tone="gray"
        >{`Hồ sơ đã lưu trữ ngày ${fmtDate(localDay(p.archivedAt!))}${account(p.archivedBy ?? '')?.name ? ` bởi ${account(p.archivedBy ?? '')!.name}` : ''}${p.archiveReason ? `. Lý do: ${p.archiveReason}` : ''}${p.archiveEffectiveDate ? `. Hiệu lực từ ${fmtDate(p.archiveEffectiveDate)}` : ''}. Khôi phục hồ sơ để thêm hoặc sửa dữ liệu.`}</Notice>
      )}

      <View style={{ gap: space.s }}>
        <SectionTitle>{following.length > 1 ? `${following.length} vết thương` : 'Vết thương'}</SectionTitle>
        {following.map((w) => (
          <WoundRecordCard key={w.id} wound={w} today={today} canCapture={canEdit} main={following.length === 1} />
        ))}
        {!wounds.length && (
          <Card flat>
            <Muted>
              {canEdit ? 'Chưa có vết thương. Chụp lần khám mới để thêm vết đầu tiên.' : 'Chưa có vết thương.'}
            </Muted>
          </Card>
        )}
        {closed.length > 0 && (
          <Disclosure title={'Đã kết thúc theo dõi (' + closed.length + ')'}>
            {closed.map((w) => (
              <WoundRecordCard key={w.id} wound={w} today={today} flat />
            ))}
          </Disclosure>
        )}
      </View>
      {isDoctor && (
        <FlatRows testID="tra-cuu-ho-so">
          {features.plan &&
            following.map((w) => (
              <FlatRow
                key={w.id}
                testID={`phac-do-${w.code}`}
                icon="document-text-outline"
                title="Phác đồ"
                value={planText(w)}
                sub={following.length > 1 ? doctorWoundName(w, data) : undefined}
                onPress={() => router.push({ pathname: '/wound-plan/[woundId]', params: { woundId: w.id } })}
              />
            ))}
          {features.devices && (
            <FlatRow
              testID="may-cua-benh-nhan"
              icon="plasma-device"
              title="Máy"
              value={dev ? dev.code : 'Chưa giao'}
              onPress={() => setPanel('Máy')}
            />
          )}
          {canEdit && (
            <FlatRow
              testID="ghi-yeu-to"
              icon="medkit-outline"
              title={FACTORS}
              value={
                !factorsLeft
                  ? 'Đã ghi'
                  : factorsLeft === factorsTotal
                    ? `Chưa ghi, ${factorsLeft} câu`
                    : `Còn ${factorsLeft} câu`
              }
              onPress={openFactors}
            />
          )}
        </FlatRows>
      )}
      <View testID="lan-kham-truoc" style={{ gap: space.xs }}>
        <SectionTitle
          action={!allVisits && pVisits.length > VISITS_SHOWN ? `Xem cả ${pVisits.length} lần` : undefined}
          onAction={() => setAllVisits(true)}
        >
          Lần khám trước
        </SectionTitle>
        {pVisits.length ? <FlatRows>{shownVisits.map(visitRow)}</FlatRows> : <Muted>Chưa có lần khám.</Muted>}
      </View>

      {panel && (
        <Sheet visible title={panel} testID="chi-tiet-ho-so" onClose={closePanel}>
          {panel === 'Thông tin hồ sơ' && (
            <>
              {!isDoctor && <InfoRow label="Mã hồ sơ" value={p.code} mono />}
              <InfoRow label="Bác sĩ phụ trách" value={account(p.doctorId)?.name ?? '—'} />
              <InfoRow label="Ngày tạo hồ sơ" value={fmtDate(p.createdAt)} />
              {server && canEdit && <PatientLoginCode patientId={p.id} />}
              {isOwner && p.identity === 'code_only' && (
                <>
                  <InfoRow label="Giới tính" value={p.demographics?.at(-1)?.sex ?? 'Chưa ghi'} />
                  <InfoRow
                    label="Tuổi"
                    value={
                      p.demographics?.length
                        ? `${p.demographics.at(-1)!.age} tuổi · ${fmtDate(p.demographics.at(-1)!.date)}`
                        : 'Chưa ghi'
                    }
                  />
                  {!p.archivedAt && (
                    <Button
                      variant="secondary"
                      label="Cập nhật tuổi và giới tính"
                      onPress={() => {
                        closePanel();
                        router.push({ pathname: '/patient-info', params: { id: p.id, from: 'edit' } });
                      }}
                    />
                  )}
                </>
              )}
              {isOwner && !server && (
                <InfoRow
                  label="Liên kết quét"
                  value={
                    (demoBarcodeMode ? data.demoBarcodeLinks : data.barcodeLinks)?.some(
                      (link) => link.patientId === p.id,
                    )
                      ? 'Đã liên kết'
                      : 'Chưa liên kết'
                  }
                />
              )}
              {isDoctor && features.plan && <Chip label={overall.label} tone={overall.tone} icon="medkit-outline" />}
              {flaggedNotes.length > 0 || unlinked.length > 0 ? (
                <SectionTitle icon="chatbubble-ellipses-outline">Theo dõi gần đây</SectionTitle>
              ) : null}
              {flaggedNotes.length > 0 && (
                <Card>
                  {flaggedNotes.map(({ s, n }) => (
                    <View
                      key={s.sessionId}
                      accessible
                      accessibilityLabel={`Ghi sau phiên điều trị ${fmtDate(s.start)}: ${noteText(n)}`}
                      style={{
                        gap: space.xs,
                        paddingVertical: space.s,
                        borderBottomWidth: 1,
                        borderBottomColor: C.border,
                      }}
                    >
                      <Chip
                        label={`Bệnh nhân ghi sau phiên ${isDoctor ? recordDay(s.start, today) : fmtDate(s.start).slice(0, 5)}`}
                        tone="amber"
                        icon="create-outline"
                      />
                      <Text style={{ color: C.text }}>{noteText(n)}</Text>
                    </View>
                  ))}
                </Card>
              )}
              {unlinked.length > 0 && (
                <Notice icon="link-outline">{`${unlinked.length} phiên chưa rõ của vết thương nào nên chưa tính vào tiến độ.`}</Notice>
              )}
              {features.consent && (
                <InfoRow
                  label="Đồng ý dùng dữ liệu nghiên cứu"
                  value={
                    p.researchConsent
                      ? `Đã đồng ý${p.consentDate ? ` ngày ${fmtDate(p.consentDate)}` : ''}`
                      : 'Chưa đồng ý. Ảnh vẫn lưu và gán nhãn được, nhưng không dùng cho nghiên cứu.'
                  }
                />
              )}
            </>
          )}
          {panel === barcodeTitle && isOwner && (
            <PatientBarcode
              key={data.barcodeLinks?.find((b) => b.patientId === p.id)?.fileId ?? p.id}
              patient={p}
              onScan={closePanel}
            />
          )}
          {panel === IDENTITY && canEdit && (
            <>
              <SimilarPhotos patient={p} />
              {!server && (
                <>
                  <Field
                    label="Ghi chú nhận diện"
                    optional
                    value={cue}
                    onChangeText={setCue}
                    maxLength={CUE_MAX}
                    placeholder="Ví dụ đi nạng, khám sáng thứ hai"
                    hint="Hiện cạnh giới và tuổi để phân biệt hồ sơ. Không ghi họ tên, số điện thoại hoặc số giấy tờ."
                  />
                  <Button label="Lưu ghi chú" testID="luu-ghi-chu-nhan-dien" onPress={() => void saveCue()} />
                </>
              )}
            </>
          )}
          {panel === 'Máy' && (
            <View testID="chi-tiet-thiet-bi" style={{ gap: space.s, paddingBottom: space.s }}>
              {dev ? (
                <>
                  <InfoRow label="Mã máy" value={dev.code} mono />
                  {cloud ? <InfoRow label="Kết nối" value={cloud.label} /> : null}
                  {dev.fault ? (
                    <Notice icon="warning-outline" tone="red">{`Máy báo lỗi: ${dev.fault.message}`}</Notice>
                  ) : null}
                  <LinkRow
                    icon="time-outline"
                    tone="teal"
                    title="Lịch sử điều trị"
                    testID="lich-su-dieu-tri"
                    onPress={() => {
                      closePanel();
                      router.push({ pathname: '/devices/[id]', params: { id: dev.id } });
                    }}
                  />
                </>
              ) : (
                <Muted>Bệnh nhân chưa giữ máy nào.</Muted>
              )}
              {/* Giao máy, thu hồi thuộc bác sĩ phụ trách (UR11); logic giao máy giữ nguyên. */}
              {canEdit ? (
                dev ? (
                  <Button
                    label={`Thu hồi ${dev.code}`}
                    variant="secondary"
                    icon="return-down-back-outline"
                    onPress={takeBack}
                  />
                ) : noActivePlan ? (
                  <Muted>Hãy lập và xác nhận phác đồ trước khi giao máy.</Muted>
                ) : freeDevices.length === 0 ? (
                  <>
                    <Muted>Chưa có máy nào sẵn sàng. Nếu máy thu hồi đã khử khuẩn, hãy đánh dấu ở danh sách máy.</Muted>
                    <TextLink
                      label="Mở danh sách máy"
                      onPress={() => {
                        closePanel();
                        router.push('/devices');
                      }}
                    />
                  </>
                ) : (
                  freeDevices.map((d) => (
                    <Button
                      key={d.id}
                      label={`Giao ${d.code}`}
                      variant="secondary"
                      icon="arrow-forward-circle-outline"
                      onPress={() => {
                        closePanel();
                        setGiving({ id: d.id, code: d.code });
                      }}
                    />
                  ))
                )
              ) : (
                <Muted>
                  {isOwner
                    ? 'Hồ sơ đã lưu trữ nên không giao hoặc thu hồi được máy.'
                    : 'Chỉ bác sĩ phụ trách giao hoặc thu hồi được máy.'}
                </Muted>
              )}
            </View>
          )}
          {panel === 'Lưu trữ hồ sơ' && (
            <View testID="chi-tiet-luu-tru" style={{ gap: space.s, paddingBottom: space.s }}>
              <Muted>
                {archived
                  ? 'Hồ sơ chỉ xem được. Khôi phục để thêm hoặc sửa dữ liệu.'
                  : 'Lưu trữ không xóa dữ liệu. Hồ sơ chỉ xem được cho tới khi khôi phục.'}
              </Muted>
              {isOwner ? (
                archived ? (
                  <Button
                    label="Khôi phục hồ sơ"
                    icon="arrow-undo-outline"
                    variant="secondary"
                    loading={archiving}
                    onPress={() => {
                      closePanel();
                      setRestoreOpen(true);
                    }}
                  />
                ) : (
                  <Button
                    label="Lưu trữ hồ sơ"
                    icon="archive-outline"
                    variant="danger"
                    loading={archiving}
                    disabled={!!archiveWhy}
                    reason={archiveWhy ?? undefined}
                    onPress={() => {
                      closePanel();
                      setArchiveOpen(true);
                    }}
                  />
                )
              ) : (
                <Muted>Chỉ bác sĩ phụ trách lưu trữ hoặc khôi phục được hồ sơ.</Muted>
              )}
              {/* Lịch sử kết thúc theo dõi, mở lại, lưu trữ, khôi phục (kể cả hoàn tác), mới trước. */}
              {isDoctor && (
                <Disclosure
                  title="Lịch sử theo dõi và lưu trữ"
                  summary={history.length ? `${history.length} thao tác` : 'Chưa có thao tác'}
                >
                  <View testID="lich-su-theo-doi">
                    {history.length === 0 && <Muted>Chưa có thao tác.</Muted>}
                    {history.map((x) => (
                      <View
                        key={x.id}
                        style={{
                          gap: space.xxs,
                          paddingVertical: space.s,
                          borderBottomWidth: 1,
                          borderBottomColor: C.border,
                        }}
                      >
                        <Text
                          style={{ color: C.text, fontWeight: '600', fontSize: T.small }}
                        >{`${fmtDateTime(x.at)} · ${TRACKING_KIND_LABEL[x.kind]}${x.woundId ? ` ${historyWound(x.woundId)}` : ''}`}</Text>
                        <Muted>{`${account(x.by)?.name ?? x.by} · Lý do: ${x.reason}${x.note ? ` · Ghi chú: ${x.note}` : ''}${x.effectiveDate ? ` · Hiệu lực ${fmtDate(x.effectiveDate)}` : ''}`}</Muted>
                      </View>
                    ))}
                  </View>
                </Disclosure>
              )}
              {/* Giai đoạn B (CN1 H8): nhật ký sửa hồ sơ, mới trước. */}
              {isDoctor &&
                (() => {
                  const edits = (data.patientEdits ?? [])
                    .filter((x) => x.patientId === p.id)
                    .sort((a, b) => b.at.localeCompare(a.at));
                  return (
                    <Disclosure
                      title="Lịch sử sửa hồ sơ"
                      summary={edits.length ? `${edits.length} thay đổi` : 'Chưa có thay đổi'}
                    >
                      {edits.length === 0 && <Muted>Chưa có thay đổi.</Muted>}
                      {edits.map((x) => (
                        <View
                          key={x.id}
                          style={{
                            gap: space.xxs,
                            paddingVertical: space.s,
                            borderBottomWidth: 1,
                            borderBottomColor: C.border,
                          }}
                        >
                          <Text
                            style={{ color: C.text, fontWeight: '600', fontSize: T.small }}
                          >{`${fmtDateTime(x.at)} · ${account(x.by)?.name ?? x.by}`}</Text>
                          {/* Giá trị cũ, mới của trường định danh không hiện ở giao diện bác sĩ; nhật ký vẫn lưu đủ. */}
                          <Muted>
                            {IDENTITY_FIELDS.includes(x.field)
                              ? `${x.field}: đã sửa (thông tin định danh không hiển thị)`
                              : `${x.field}: ${x.from} → ${x.to}`}
                          </Muted>
                        </View>
                      ))}
                    </Disclosure>
                  );
                })()}
            </View>
          )}
        </Sheet>
      )}

      {canEdit && (
        <PatientCheck
          visible={!!giving}
          patient={p}
          wounds={planWounds.length ? planWounds : following}
          confirmLabel={`Đúng, giao ${giving?.code ?? ''}`}
          detail={
            <View style={{ gap: space.xxs }}>
              <Text
                style={[{ color: C.text, fontSize: T.cardTitle, fontWeight: '700' }, numeric]}
              >{`Máy ${giving?.code ?? ''}`}</Text>
              <Muted>Kiểm tra mã trên máy đang cầm.</Muted>
            </View>
          }
          onConfirm={() => {
            if (giving) void giveDevice(giving.id, giving.code);
          }}
          onClose={() => setGiving(null)}
          onUnsure={() => {
            setGiving(null);
            notify('Chưa giao máy', 'So vết thương trước mặt với ảnh trong hồ sơ rồi giao lại.');
          }}
        />
      )}
      {isOwner && (
        <ArchiveSheet
          visible={archiveOpen}
          record={record}
          today={localDay()}
          blocker={archiveWhy}
          openPlans={openPlans}
          woundLines={woundLines}
          suggestions={ARCHIVE_REASON_SUGGESTIONS}
          onClose={() => setArchiveOpen(false)}
          onConfirm={doArchive}
        />
      )}
      {isOwner && (
        <ReasonSheet
          visible={restoreOpen}
          title={`Khôi phục hồ sơ này?`}
          testID="hop-khoi-phuc"
          target={`${record} · ${woundsOf(p.id).length} vết thương`}
          consequence="Hồ sơ trở lại danh sách đang theo dõi và thêm được dữ liệu mới. Trạng thái từng vết giữ như trước khi lưu trữ. Bác sĩ cần tự giao lại máy và lập lại phác đồ nếu điều trị tiếp."
          confirmLabel="Khôi phục hồ sơ"
          onClose={() => setRestoreOpen(false)}
          onConfirm={async (reason) => {
            await restorePatient({ patientId: p.id, reason });
          }}
        />
      )}
    </Screen>
  );
}

import { withAreaStatus } from '@/lib/areaLabel';
import { confirm, confirmDanger, notify, success } from '@/lib/dialog';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import { PatientLoginCode } from '@/components/server/PatientLoginCode';
import { Text } from '@/components/Text';
import { useActivityDay } from '@/components/ActivityHeading';
import { captureTimeAt, recordDay, visitMoment } from '@/lib/activityGroups';

import { FormPrompt } from '@/components/FormPrompt';
import { latestForm, missingCount, patientQuestions } from '@/lib/clinicalQuestions';
import { MoreMenu, type MenuItem } from '@/components/MoreMenu';
import { Sheet } from '@/components/Sheet';
import { canScanPatient, demoBarcodeMode } from '@/lib/barcodeVault';
import { PatientBarcode } from '@/components/PatientBarcode';
import { noteNeedsAttention, noteText } from '@/components/AdherenceCalendar';
import { NoAccess, useCanView } from '@/components/Guard';
import { Button, Card, Chip, Disclosure, Header, InfoRow, LinkRow, Muted, Notice, Screen, SectionTitle, Segmented, TextLink, WoundPhoto } from '@/components/ui';
import { formatAreaDisplay } from '@/lib/naming';
import { unlinkedSessions } from '@/lib/patientSessions';
import { fmtDate, fmtDateTime, PLAN_STATUS, WOUND_STATUS } from '@/lib/format';
import { deviceStatus, hasActivePlan } from '@/lib/deviceState';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, radius, groupCard, raised, size, space, T } from '@/theme';
import { lastVisit, patientVisits, visitsByDay, visitTime } from '@/lib/visits';
import { ConsentCard } from '@/components/ConsentCard';
import { features } from '@/lib/variant';
import { CLOUD_LINK, cloudState } from '@/theme.status';
import { localDay } from '@/lib/course';
import { patientTitle } from '@/lib/patientIdentity';
import { CARE_STATUS, patientCareStatus, woundUpdatedAt } from '@/lib/woundStatus';
import { protocolsOfWound } from '@/lib/planLifecycle';
import { ArchiveSheet, ReasonSheet, UndoNotice } from '@/components/RecordParts';
import { WoundRecordCard } from '@/components/WoundRecordCard';
import { woundShortName } from '@/lib/woundLocation';
import { doctorWoundName } from '@/lib/woundIdentity';
import { ARCHIVE_REASON_SUGGESTIONS, archiveBlockerOf, openPlansOf, TRACKING_KIND_LABEL, trackingHistory } from '@/lib/tracking';

// BS03 – Hồ sơ bệnh nhân: thông tin, bác sĩ phụ trách, thiết bị, liệu trình, vết thương.
const IDENTITY_FIELDS = ['Họ tên', 'Ngày sinh', 'Giới tính', 'Số điện thoại'];
type RecordTab = 'vet' | 'lan-kham';
const barcodeTitle = demoBarcodeMode ? 'Mã thử nghiệm' : 'Ảnh mã vạch bệnh viện';
type Panel = 'Thông tin hồ sơ' | typeof barcodeTitle | 'Thiết bị' | 'Lưu trữ hồ sơ';
const RECORD_TABS: { value: RecordTab; label: string }[] = [{ value: 'vet', label: 'Vết thương' }, { value: 'lan-kham', label: 'Lịch sử ghi nhận' }];

export default function PatientDetail() {
  const { id, the } = useLocalSearchParams<{ id: string; the?: string }>();
  const { data, me, server, refreshServer, archivePatient, restorePatient, assignDevice, setLifecycle } = useStore();
  useFocusEffect(useCallback(() => { void refreshServer(id); }, [refreshServer, id]));
  const { patient, account, device, woundsOf, sessionsOfPatient, imagesOf } = useLookups();
  const p = patient(id);
  const today = useActivityDay();
  const canView = useCanView(p);
  const [tab, setTabState] = useState<RecordTab>(RECORD_TABS.some((t) => t.value === the) ? (the as RecordTab) : 'vet');
  const setTab = (t: RecordTab) => { setTabState(t); router.setParams({ the: t }); };
  const [panel, setPanel] = useState<Panel | null>(the === 'quan-ly' ? 'Thông tin hồ sơ' : null);
  const closePanel = () => setPanel(null);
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
  const updatedOf = (wid: string) => { const w = data.wounds.find((x) => x.id === wid)!; return woundUpdatedAt(w, data.images, data.plans, data.sessions); };
  const wounds = [...woundsOf(p.id)].sort((a, b) => updatedOf(b.id).localeCompare(updatedOf(a.id)) || b.code.localeCompare(a.code));
  // CN1 H7 (XN-12): trạng thái chung theo ưu tiên đang điều trị > cần tái khám > chưa điều trị > đã kết thúc.
  const overall = CARE_STATUS[patientCareStatus(wounds, data.plans)];
  // 09/12/2026: hồ sơ bệnh nhân không còn hiện báo cáo (nhóm, dải, số đếm); báo cáo mở từ Thông báo, màn /reports/[id] (quyền theo reportsVisibleTo).
  // UX-09 a (Đợt 11): ghi chú sau buổi điều trị có đau từ 7, đỏ da hoặc sưng hiện cùng khối báo cáo. Chỉ hiển thị;
  // không tính vào điểm chú ý, không tạo báo cáo (QĐ-3 chưa đổi).
  const mySessions = sessionsOfPatient(p.id);
  // Phiên không gắn được vết (chưa nạp, nạp không chắc chắn, lệch vết): không tính tiến độ vết nào, bác sĩ phụ trách cần đối soát.
  const unlinked = isOwner ? unlinkedSessions(mySessions) : [];
  const flaggedNotes = isOwner ? mySessions
    .map((s) => ({ s, n: data.sessionNotes.find((x) => x.sessionId === s.sessionId) }))
    .filter((x): x is { s: (typeof x)['s']; n: NonNullable<(typeof x)['n']> } => !!x.n && noteNeedsAttention(x.n))
    .sort((a, b) => b.s.start.localeCompare(a.s.start)) : [];

  // Máy rảnh để giao: chưa gán ai, đã khử khuẩn (Sẵn sàng) và không báo lỗi (CN4 D2).
  const freeDevices = data.devices.filter((d) => !d.patientId && deviceStatus(d) === 'ready');
  // CN4 D2: chỉ giao khi bệnh nhân có phác đồ đang hoạt động; store kiểm lại (assignBlocker).
  const noActivePlan = !hasActivePlan(data.plans, p.id);
  // UX-07 (Đợt 8): giao máy cần xác nhận, nêu mã máy và hồ sơ, vì giao nhầm thì thu hồi kéo theo khử khuẩn. Quy tắc giao giữ nguyên.
  const giveDevice = (deviceId: string, code: string) =>
    confirm(
      `Giao máy ${code} cho ${record}?`,
      `Kiểm tra đúng bệnh nhân và mã máy trước khi giao. Phác đồ nạp xuống máy và các phiên điều trị sẽ gắn với hồ sơ này.\nNếu giao nhầm, máy phải thu hồi và chờ khử khuẩn.`,
      async () => {
        try {
          await assignDevice(deviceId, p.id);
          success(`Đã giao máy ${code} cho ${record}`);
        } catch (e) {
          notify('Chưa giao được máy', e instanceof Error ? e.message : String(e));
        }
      },
      `Giao ${code}`,
    );
  const takeBack = () =>
    confirmDanger(`Thu hồi máy ${dev?.code ?? ''} từ ${record}?`, 'Kiểm tra đúng bệnh nhân và mã máy trước khi thu hồi.\nMáy sẽ được gỡ khỏi hồ sơ, bỏ đầu phát đang dùng và chuyển sang chờ khử khuẩn.', async () => {
      try {
        if (dev) { await setLifecycle(dev.id, 'returned'); success(`Đã thu hồi máy ${dev.code}`); }
      } catch (e) {
        notify('Chưa thu hồi được', e instanceof Error ? e.message : String(e));
      }
    }, 'Thu hồi');
  // 08/12/2026: lưu trữ có lý do, ngày hiệu lực, ô xác nhận hệ quả; khôi phục có lý do; cả hai ghi lịch sử (tracking.ts).
  const archiveWhy = archiveBlockerOf(data, p.id);
  const openPlans = openPlansOf(data, p.id).map((pl) => `${protocolsOfWound(data.plans, p.id, pl.woundId ?? '').find((x) => x.current.id === pl.id)?.title ?? 'Phác đồ'} (${PLAN_STATUS[pl.status].label})`);
  const historyWound = (id: string) => {
    const w = wounds.find(item => item.id === id);
    if (!w) return '';
    return isDoctor ? doctorWoundName(w, data) : w.code;
  };
  const woundLines = woundsOf(p.id).map((w) => `${isDoctor ? doctorWoundName(w, data) : woundShortName(w)}: ${WOUND_STATUS[w.status].label}`);
  const doArchive = async (input: { reason: string; effectiveDate: string; confirmed: boolean }) => {
    await archivePatient({ patientId: p.id, ...input });
    setUndo(`Đã lưu trữ hồ sơ.`);
  };
  const undoArchive = async () => {
    if (archiving) return;
    setArchiving(true);
    try { await restorePatient({ patientId: p.id, reason: 'Hoàn tác ngay sau khi lưu trữ' }); setUndo(null); }
    catch (e) { notify('Chưa hoàn tác được', e instanceof Error ? e.message : String(e)); }
    finally { setArchiving(false); }
  };
  const history = trackingHistory(data.trackingEvents, p.id);
  // 09/12/2026: lần khám gần nhất (ngày, giờ nếu lượt có mã) theo các vết người đang dùng được xem.
  const woundImages = wounds.flatMap((w) => imagesOf(w.id));
  const lastV = lastVisit(wounds.map((w) => w.id), woundImages, data.evaluations, data.visits ?? []);
  const demographics = p.demographics?.at(-1);
  const attention = [
    flaggedNotes.length ? `${flaggedNotes.length} ghi chú cần xem` : '',
    unlinked.length ? `${unlinked.length} phiên chưa liên kết với vết thương` : '',
  ].filter(Boolean).join(' · ');
  const lastLine = lastV ? `Gần nhất · ${fmtDate(lastV.date)}${lastV.at ? ` lúc ${visitTime(lastV.at)}` : ''}` : 'Chưa có ghi nhận';
  const pVisits = patientVisits(wounds.map((w) => w.id), woundImages, data.evaluations, data.visits ?? [], p.id);

  // 26/12/2026: bảy câu hỏi một lần mỗi bệnh nhân. Chưa ghi thì nhắc một dòng ở đầu hồ sơ, ghi rồi chỉ còn trong menu.
  const openFactors = () => router.push({ pathname: '/clinical-form', params: { kind: 'patient', id: p.id } });
  const factorsLeft = canEdit ? missingCount(patientQuestions(), latestForm(data, { kind: 'patient', patientId: p.id })?.answers) : 0;
  const entry = (label: Panel, icon: MenuItem['icon']): MenuItem => ({ label, icon, onPress: () => setPanel(label) });
  const menu = [
    entry('Thông tin hồ sơ', 'document-text-outline'),
    ...(canEdit ? [{ label: 'Yếu tố liền vết', icon: 'clipboard-outline' as const, testID: 'menu-yeu-to', onPress: openFactors }] : []),
    ...(isOwner && canScanPatient && !server ? [entry(barcodeTitle, 'barcode-outline')] : []),
    ...(features.devices ? [entry('Thiết bị', 'plasma-device')] : []),
    entry('Lưu trữ hồ sơ', 'archive-outline'),
  ];
  const overview = (
    <>
      {isDoctor ? <View testID="tom-tat-benh-nhan" style={{ gap: space.s }}>
        {demographics && <View style={{ gap: space.xxs }}>
          <Text style={{ fontWeight: '700', color: C.text }}>{demographics.sex} · {demographics.age} tuổi</Text>
          <Text style={{ fontSize: T.small, color: C.textSoft }}>Ghi nhận tuổi ngày {fmtDate(demographics.date)}</Text>
        </View>}
        <View testID="kham-gan-nhat" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.s }}>
          <Text style={{ color: C.textSoft, fontSize: T.small }}>{lastV ? 'Lần khám gần nhất' : 'Chưa có ghi nhận'}</Text>
          {lastV && <Text style={[numeric, { marginLeft: 'auto', color: C.text, fontWeight: '600', fontSize: T.small }]}>
            {visitMoment(lastV, today)}
          </Text>}
        </View>
        {dev && (dev.fault ?
          <Pressable testID="xem-loi-thiet-bi" accessibilityRole="button" accessibilityLabel={`Xem lỗi thiết bị ${dev.code}`}
            onPress={() => setPanel('Thiết bị')}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: size.button,
              padding: space.m, borderRadius: radius.m, backgroundColor: C.redSoft, opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name="warning-outline" size={size.icon.m} color={C.red} />
            <Text style={{ flex: 1, color: C.red, fontWeight: '600', fontSize: T.small }}>{dev.code} báo lỗi</Text>
            <Text style={{ color: C.red, fontSize: T.small }}>Xem</Text>
            <Ionicons name="chevron-forward" size={size.icon.s} color={C.red} />
          </Pressable>
          : <Chip label={`Đang giữ ${dev.code}`} tone="teal" icon="plasma-device" />)}
      </View> : <>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Ionicons name="calendar-outline" size={18} color={C.primary} />
          <Text testID="kham-gan-nhat" style={{ flex: 1, fontSize: T.small, color: C.textSoft }}>{lastLine}</Text>
        </View>
        {dev && <Chip label={dev.fault ? `${dev.code} báo lỗi` : `Đang giữ ${dev.code}`} tone={dev.fault ? 'red' : 'teal'} icon={dev.fault ? 'warning-outline' : 'plasma-device'} />}
      </>}
      {undo && archived ? <UndoNotice text={undo} busy={archiving} onUndo={() => void undoArchive()} onClose={() => setUndo(null)} /> : null}
      {isDoctor && !isOwner && (
        <Notice icon="eye-outline" tone="gray">{`Hồ sơ do ${account(p.doctorId)?.name ?? 'bác sĩ khác'} phụ trách. Bạn chỉ có thể xem hồ sơ này.`}</Notice>
      )}
      {isDoctor && archived && (
        <Notice icon="archive-outline" tone="gray">{`Hồ sơ đã lưu trữ ngày ${fmtDate(localDay(p.archivedAt!))}${account(p.archivedBy ?? '')?.name ? ` bởi ${account(p.archivedBy ?? '')!.name}` : ''}${p.archiveReason ? `. Lý do: ${p.archiveReason}` : ''}${p.archiveEffectiveDate ? `. Hiệu lực từ ${fmtDate(p.archiveEffectiveDate)}` : ''}. Khôi phục hồ sơ để thêm hoặc sửa dữ liệu.`}</Notice>
      )}

      {features.paperConsent && <ConsentCard patient={p} canEdit={canEdit} />}
      <Segmented<RecordTab> value={tab} onChange={setTab} options={RECORD_TABS} />

      {tab === 'vet' && <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.s }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{isDoctor ? `${wounds.filter(w => w.status !== 'closed').length} vết đang theo dõi` : `Danh sách (${wounds.length})`}</Text>
          {canEdit && <TextLink label="+ Thêm vết thương" onPress={() => router.push({ pathname: '/wound-new/[patientId]', params: { patientId: p.id } })} />}
        </View>
        {wounds.filter(w => !isDoctor || w.status !== 'closed').map((w) => <WoundRecordCard key={w.id} wound={w} today={today} canCapture={isDoctor && canEdit && w.status !== 'closed'} primary={wounds.length === 1} />)}
        {isDoctor && wounds.some(w => w.status === 'closed') && <Disclosure title={'Đã kết thúc theo dõi (' + wounds.filter(w => w.status === 'closed').length + ')'}>
          {wounds.filter(w => w.status === 'closed').map(w => <WoundRecordCard key={w.id} wound={w} today={today} />)}
        </Disclosure>}
        {!wounds.length && <Card><Muted>Chưa có vết thương.</Muted></Card>}
        {isDoctor && (factorsLeft > 0 || !!attention) && <View testID="viec-con-thieu">
          <FormPrompt testID="ghi-yeu-to" label="Ghi yếu tố liền vết" left={factorsLeft} onPress={openFactors} />
          {!!attention && <Pressable testID="xem-ghi-chu" accessibilityRole="button" onPress={() => setPanel('Thông tin hồ sơ')}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: size.touch, opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name="document-text-outline" size={size.icon.m} color={C.primary} />
            <Text style={{ flex: 1, color: C.primary, fontSize: T.small, fontWeight: '500' }}>{attention}</Text>
            <Ionicons name="chevron-forward" size={size.icon.s} color={C.textSoft} />
          </Pressable>}
        </View>}
      </>}
    </>
  );
  return (
    <Screen
      rememberScroll={p.id + tab} header={<Header help="patient" back title={record} titleTestID="thong-tin-ca-nhan"
      rightInline right={<MoreMenu testID="menu-ho-so" label="Quản lý hồ sơ" title={`Quản lý hồ sơ · ${record}`} items={menu} />} />}>
      {isDoctor ? <View style={{ gap: space.m }}>{overview}</View> : overview}

      {tab === 'lan-kham' && <>
      {/* Nhóm theo ngày và giữ một thẻ riêng cho từng bộ ảnh. */}
      <SectionTitle icon="calendar-outline">{`Lịch sử ghi nhận (${pVisits.length})`}</SectionTitle>
      {pVisits.length === 0 ? <Card><Muted>Chưa có ghi nhận.</Muted></Card> : visitsByDay(pVisits).map((g) => (
        <View key={g.date} testID={`ngay-kham-${g.date}`} style={{ gap: 10 }}>
          <Text style={[{ color: isDoctor ? C.navy : C.textSoft, fontWeight: '700', fontSize: isDoctor ? T.titleM : T.small }, numeric]}>{isDoctor ? recordDay(g.date, today) : fmtDate(g.date)}</Text>
          {g.visits.map((v, i) => {
            const ws = v.wounds.map((x) => ({ v: x, w: data.wounds.find((y) => y.id === x.woundId) })).filter((x): x is { v: typeof x.v; w: NonNullable<typeof x.w> } => !!x.w);
            const names = ws.map(({ w }) => isDoctor ? doctorWoundName(w, data) : woundShortName(w));
            const where = names.map((n, k) => (k ? n.charAt(0).toLowerCase() + n.slice(1) : n)).join(', ');
            const imgs = v.wounds.flatMap((x) => x.imageIds).map((id) => data.images.find((im) => im.id === id)).filter((im): im is NonNullable<typeof im> => !!im);
            const nImg = imgs.length;
            const time = captureTimeAt(g.visits, i);
            const results = ws.map(({ v: x, w }) => {
              const area = x.areaCm2 !== null ? isDoctor ? withAreaStatus(formatAreaDisplay(x.areaCm2), x.areaMethod) : formatAreaDisplay(x.areaCm2) : 'chưa đo';
              if (!isDoctor) return w.code + ' ' + area;
              return ws.length > 1 ? doctorWoundName(w, data) + ' · ' + area : area;
            });
            const last = i === g.visits.length - 1;
            return (
              <View key={v.key} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 14, alignItems: 'center' }}>
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: C.primary, marginTop: 20 }} />
                  {!last ? <View style={{ flex: 1, width: 2, backgroundColor: C.divider, marginTop: 4 }} /> : null}
                </View>
                <Pressable testID={`lan-kham-${v.code ?? v.key}`} accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/visits/[visitKey]', params: { visitKey: v.key, patientId: p.id } })}
                  accessibilityLabel={`Ghi nhận ngày ${fmtDate(v.date)}${time ? ` lúc ${time}` : ''}. ${where || 'Chưa có ảnh'}. ${nImg} ảnh. ${results.join(', ')}`}
                  style={({ pressed }) => ({ flex: 1, padding: 16, gap: 10, backgroundColor: pressed ? C.primarySoft : C.card, ...(isDoctor ? groupCard : { borderRadius: radius.card, ...raised }) })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {!isDoctor && time ? <Text style={[{ color: C.primary, fontWeight: '700' }, numeric]}>{time}</Text> : null}
                    <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{where || 'Chưa có ảnh'}</Text>
                    {isDoctor && !!time && <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{time}</Text>}
                    <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
                  </View>
                  {nImg ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                    {imgs.slice(0, 3).map((im) => <WoundPhoto key={im.id} image={im} style={{ width: 64, height: 64, borderRadius: radius.m }} />)}
                    {nImg > 3 ? <View style={{ width: 64, height: 64, borderRadius: radius.m, backgroundColor: C.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={[{ color: C.textSoft, fontWeight: '700' }, numeric]}>{`+${nImg - 3}`}</Text>
                    </View> : null}
                  </View> : null}
                  <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{[`${nImg} ảnh`, ...results].join(' · ')}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
      </>}

      {panel && <Sheet visible title={`${panel} · ${record}`} testID="chi-tiet-ho-so" onClose={closePanel}>
        {panel === 'Thông tin hồ sơ' && <>
          {!isDoctor && <InfoRow label="Mã hồ sơ" value={p.code} mono />}
          <InfoRow label="Bác sĩ phụ trách" value={account(p.doctorId)?.name ?? '—'} />
          <InfoRow label="Ngày tạo hồ sơ" value={fmtDate(p.createdAt)} />
          {server && canEdit && <PatientLoginCode patientId={p.id} />}
          {isOwner && p.identity === 'code_only' && <>
            <InfoRow label="Giới tính" value={p.demographics?.at(-1)?.sex ?? 'Chưa ghi'} />
            <InfoRow label="Tuổi" value={p.demographics?.length ? `${p.demographics.at(-1)!.age} tuổi · ${fmtDate(p.demographics.at(-1)!.date)}` : 'Chưa ghi'} />
            {!p.archivedAt && <Button variant="secondary" label="Cập nhật tuổi và giới tính" onPress={() => { closePanel(); router.push({ pathname: '/patient-info', params: { id: p.id, from: 'edit' } }); }} />}
          </>}
          {isOwner && !server && <InfoRow label="Liên kết quét" value={(demoBarcodeMode ? data.demoBarcodeLinks : data.barcodeLinks)?.some(link => link.patientId === p.id) ? 'Đã liên kết' : 'Chưa liên kết'} />}
          {isDoctor && features.plan && <Chip label={overall.label} tone={overall.tone} icon="medkit-outline" />}
          {flaggedNotes.length > 0 || unlinked.length > 0 ? <SectionTitle icon="chatbubble-ellipses-outline">Theo dõi gần đây</SectionTitle> : null}
          {flaggedNotes.length > 0 && <Card>
            {flaggedNotes.map(({ s, n }) => (
              <View key={s.sessionId} accessible accessibilityLabel={`Ghi sau phiên điều trị ${fmtDate(s.start)}: ${noteText(n)}`} style={{ gap: 4, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
                <Chip label={`Bệnh nhân ghi sau phiên ${isDoctor ? recordDay(s.start, today) : fmtDate(s.start).slice(0, 5)}`} tone="amber" icon="create-outline" />
                <Text style={{ color: C.text }}>{noteText(n)}</Text>
              </View>
            ))}
          </Card>}
          {unlinked.length > 0 && <Notice icon="link-outline">{`${unlinked.length} phiên chưa được liên kết với vết thương nên chưa được tính vào tiến độ.`}</Notice>}
          <InfoRow label="Đồng ý dùng dữ liệu nghiên cứu" value={p.researchConsent ? `Đã đồng ý${p.consentDate ? ` ngày ${fmtDate(p.consentDate)}` : ''}` : 'Chưa đồng ý. Ảnh vẫn lưu và gán nhãn được, nhưng không vào tập huấn luyện.'} />
        </>}
        {panel === barcodeTitle && isOwner && <PatientBarcode key={data.barcodeLinks?.find(b => b.patientId === p.id)?.fileId ?? p.id} patient={p} onScan={closePanel} />}
        {panel === 'Thiết bị' && (
          <View testID="chi-tiet-thiet-bi" style={{ gap: 6, paddingBottom: 10 }}>
            {dev ? <>
              <InfoRow label="Mã máy" value={dev.code} mono />
              {cloud ? <InfoRow label="Kết nối" value={cloud.label} /> : null}
              {dev.fault ? <Notice icon="warning-outline" tone="red">{`Máy báo lỗi: ${dev.fault.message}`}</Notice> : null}
              <LinkRow icon="time-outline" tone="teal" title="Lịch sử điều trị" testID="lich-su-dieu-tri"
                onPress={() => { closePanel(); router.push({ pathname: '/devices/[id]', params: { id: dev.id } }); }} />
            </> : <Muted>Bệnh nhân chưa giữ máy nào.</Muted>}
            {/* Giao máy, thu hồi thuộc bác sĩ phụ trách (UR11); logic giao máy giữ nguyên. */}
            {canEdit ? (
              dev ? (
                <Button label={`Thu hồi ${dev.code}`} variant="secondary" icon="return-down-back-outline" onPress={takeBack} />
              ) : noActivePlan ? (
                <Muted>Lập và xác nhận phác đồ đang hoạt động trước khi giao máy.</Muted>
              ) : freeDevices.length === 0 ? (
                <>
                  <Muted>Chưa có máy Sẵn sàng. Máy đã thu hồi cần được đánh dấu Đã khử khuẩn ở danh sách thiết bị.</Muted>
                  <TextLink label="Mở danh sách thiết bị" onPress={() => { closePanel(); router.push('/devices'); }} />
                </>
              ) : (
                freeDevices.map((d) => <Button key={d.id} label={`Giao ${d.code}`} variant="secondary" icon="arrow-forward-circle-outline" onPress={() => giveDevice(d.id, d.code)} />)
              )
            ) : <Muted>{isOwner ? 'Hồ sơ đã lưu trữ: không giao hoặc thu hồi máy.' : 'Chỉ bác sĩ phụ trách giao hoặc thu hồi máy.'}</Muted>}
          </View>
        )}
        {panel === 'Lưu trữ hồ sơ' && (
          <View testID="chi-tiet-luu-tru" style={{ gap: 6, paddingBottom: 10 }}>
            <Muted>{archived ? 'Hồ sơ chỉ xem được. Khôi phục để thêm hoặc sửa dữ liệu.' : 'Lưu trữ không xóa dữ liệu; hồ sơ chỉ xem được cho tới khi khôi phục.'}</Muted>
            {isOwner ? (archived
              ? <Button label="Khôi phục hồ sơ" icon="arrow-undo-outline" variant="secondary" loading={archiving} onPress={() => { closePanel(); setRestoreOpen(true); }} />
              : <Button label="Lưu trữ hồ sơ" icon="archive-outline" variant="danger" loading={archiving} disabled={!!archiveWhy} reason={archiveWhy ?? undefined} onPress={() => { closePanel(); setArchiveOpen(true); }} />)
              : <Muted>Chỉ bác sĩ phụ trách lưu trữ hoặc khôi phục hồ sơ.</Muted>}
            {/* 08/12/2026: lịch sử kết thúc theo dõi, mở lại, lưu trữ, khôi phục (kể cả hoàn tác), mới trước. */}
            {isDoctor && (
              <Disclosure title="Lịch sử theo dõi và lưu trữ" summary={history.length ? `${history.length} thao tác` : 'Chưa có thao tác'}>
                <View testID="lich-su-theo-doi">
                  {history.length === 0 && <Muted>Chưa có thao tác.</Muted>}
                  {history.map((x) => (
                    <View key={x.id} style={{ gap: 2, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
                      <Text style={{ color: C.text, fontWeight: '600', fontSize: T.small }}>{`${fmtDateTime(x.at)} · ${TRACKING_KIND_LABEL[x.kind]}${x.woundId ? ` ${historyWound(x.woundId)}` : ''}`}</Text>
                      <Muted>{`${account(x.by)?.name ?? x.by} · Lý do: ${x.reason}${x.note ? ` · Ghi chú: ${x.note}` : ''}${x.effectiveDate ? ` · Hiệu lực ${fmtDate(x.effectiveDate)}` : ''}`}</Muted>
                    </View>
                  ))}
                </View>
              </Disclosure>
            )}
            {/* Giai đoạn B (CN1 H8): nhật ký sửa hồ sơ, mới trước. */}
            {isDoctor && (() => {
              const edits = (data.patientEdits ?? []).filter((x) => x.patientId === p.id).sort((a, b) => b.at.localeCompare(a.at));
              return (
                <Disclosure title="Lịch sử sửa hồ sơ" summary={edits.length ? `${edits.length} thay đổi` : 'Chưa có thay đổi'}>
                  {edits.length === 0 && <Muted>Chưa có thay đổi.</Muted>}
                  {edits.map((x) => (
                    <View key={x.id} style={{ gap: 2, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
                      <Text style={{ color: C.text, fontWeight: '600', fontSize: T.small }}>{`${fmtDateTime(x.at)} · ${account(x.by)?.name ?? x.by}`}</Text>
                      {/* 05/12/2026: giá trị cũ, mới của trường định danh không hiện ở giao diện bác sĩ; nhật ký vẫn lưu đủ. */}
                      <Muted>{IDENTITY_FIELDS.includes(x.field) ? `${x.field}: đã sửa (thông tin định danh không hiển thị)` : `${x.field}: ${x.from} → ${x.to}`}</Muted>
                    </View>
                  ))}
                </Disclosure>
              );
            })()}
          </View>
        )}
      </Sheet>}

      {isOwner && <ArchiveSheet visible={archiveOpen} record={record} today={localDay()} blocker={archiveWhy} openPlans={openPlans} woundLines={woundLines}
        suggestions={ARCHIVE_REASON_SUGGESTIONS} onClose={() => setArchiveOpen(false)} onConfirm={doArchive} />}
      {isOwner && <ReasonSheet visible={restoreOpen} title={`Khôi phục hồ sơ này?`} testID="hop-khoi-phuc" target={`${record} · ${woundsOf(p.id).length} vết thương`}
        consequence="Hồ sơ trở lại danh sách đang theo dõi và thêm được dữ liệu mới. Trạng thái từng vết giữ như trước khi lưu trữ. Máy không được tự giao lại và điều trị không tự khởi động lại."
        confirmLabel="Khôi phục hồ sơ" onClose={() => setRestoreOpen(false)} onConfirm={async (reason) => { await restorePatient({ patientId: p.id, reason }); }} />}
    </Screen>
  );
}

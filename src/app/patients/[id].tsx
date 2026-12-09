import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';

import { ActivationCode } from '@/components/ActivationCode';
import { noteNeedsAttention, noteText } from '@/components/AdherenceCalendar';
import { NoAccess, useCanView } from '@/components/Guard';
import { Button, Card, Chip, Disclosure, Divider, Header, InfoRow, LinkRow, ListCard, Muted, Notice, PatientAvatar, Screen, SectionTitle, Segmented, StatusChip, TextLink } from '@/components/ui';
import { reportsVisibleTo } from '@/lib/access';
import { unlinkedSessions } from '@/lib/patientSessions';
import { isPendingActivation } from '@/lib/auth';
import { confirm, notify } from '@/lib/dialog';
import { fmtDate, fmtDateTime, PLAN_STATUS, WOUND_STATUS } from '@/lib/format';
import { deviceStatus, hasActivePlan } from '@/lib/deviceState';
import { useLookups, useStore, type Activation } from '@/lib/store';
import { C, numeric, radius, T } from '@/theme';
import { lastVisit, patientVisits, visitsByDay, visitTime } from '@/lib/visits';
import { CLOUD_LINK, cloudState } from '@/theme.status';
import { localDay } from '@/lib/course';
import { patientTitle } from '@/lib/patientIdentity';
import { CARE_STATUS, patientCareStatus, woundUpdatedAt } from '@/lib/woundStatus';
import { protocolsOfWound } from '@/lib/planLifecycle';
import { ArchiveSheet, ReasonSheet, UndoNotice } from '@/components/RecordParts';
import { WoundRecordCard } from '@/components/WoundRecordCard';
import { woundShortName } from '@/lib/woundLocation';
import { ARCHIVE_REASON_SUGGESTIONS, archiveBlockerOf, openPlansOf, TRACKING_KIND_LABEL, trackingHistory } from '@/lib/tracking';

// BS03 – Hồ sơ bệnh nhân: thông tin, bác sĩ phụ trách, thiết bị, liệu trình, vết thương.
const IDENTITY_FIELDS = ['Họ tên', 'Ngày sinh', 'Giới tính', 'Số điện thoại'];
type RecordTab = 'vet' | 'lan-kham' | 'quan-ly';
const RECORD_TABS: { value: RecordTab; label: string }[] = [{ value: 'vet', label: 'Vết thương' }, { value: 'lan-kham', label: 'Lịch sử khám' }, { value: 'quan-ly', label: 'Quản lý' }];

export default function PatientDetail() {
  // the: 09/12/2026, tab đang mở (vet, lan-kham, quan-ly), ghi lên đường dẫn để quay lại vẫn đúng tab.
  const { id, the } = useLocalSearchParams<{ id: string; the?: string }>();
  const { data, me, archivePatient, restorePatient, setReportHandled, issueActivation, assignDevice, setLifecycle } = useStore();
  const { patient, account, device, woundsOf, sessionsOfPatient, imagesOf } = useLookups();
  const p = patient(id);
  const canView = useCanView(p);
  const [tab, setTabState] = useState<RecordTab>(RECORD_TABS.some((t) => t.value === the) ? (the as RecordTab) : 'vet');
  const setTab = (t: RecordTab) => { setTabState(t); router.setParams({ the: t }); };
  const [activation, setActivation] = useState<Activation | null>(null);
  const [issuing, setIssuing] = useState(false);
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
  // 27/11/2026 (FR15): báo cáo về vết chỉ bác sĩ phụ trách xem; bác sĩ khác xem hồ sơ (CN1 H9) nhưng không thấy báo cáo.
  const reports = reportsVisibleTo(me, data).filter((r) => r.patientId === p.id);
  // P1-02a (A-11): báo cáo chưa xử lý trước, đã xử lý thu gọn.
  const openReports = reports.filter((r) => !r.handled);
  const doneReports = reports.filter((r) => r.handled);
  // UX-09 a (Đợt 11): ghi chú sau buổi điều trị có đau từ 7, đỏ da hoặc sưng hiện cùng khối báo cáo. Chỉ hiển thị;
  // không tính vào điểm chú ý, không tạo báo cáo (QĐ-3 chưa đổi).
  const mySessions = sessionsOfPatient(p.id);
  // Phiên không gắn được vết (chưa nạp, nạp không chắc chắn, lệch vết): không tính tiến độ vết nào, bác sĩ phụ trách cần đối soát.
  const unlinked = isOwner ? unlinkedSessions(mySessions) : [];
  const flaggedNotes = isOwner ? mySessions
    .map((s) => ({ s, n: data.sessionNotes.find((x) => x.sessionId === s.sessionId) }))
    .filter((x): x is { s: (typeof x)['s']; n: NonNullable<(typeof x)['n']> } => !!x.n && noteNeedsAttention(x.n))
    .sort((a, b) => b.s.start.localeCompare(a.s.start)) : [];
  const login = data.accounts.find((a) => a.patientId === p.id);
  const pending = !login || isPendingActivation(login);
  const codeLive = !!login?.activationHash && !!login.activationExpiresAt && login.activationExpiresAt > new Date().toISOString();
  // Máy rảnh để giao: chưa gán ai, đã khử khuẩn (Sẵn sàng) và không báo lỗi (CN4 D2).
  const freeDevices = data.devices.filter((d) => !d.patientId && deviceStatus(d) === 'ready');
  // CN4 D2: chỉ giao khi bệnh nhân có phác đồ đang hoạt động; store kiểm lại (assignBlocker).
  const noActivePlan = !hasActivePlan(data.plans, p.id);
  // UX-07 (Đợt 8): giao máy cần xác nhận, nêu mã máy và hồ sơ, vì giao nhầm thì thu hồi kéo theo khử khuẩn. Quy tắc giao giữ nguyên.
  const giveDevice = (deviceId: string, code: string) =>
    confirm(
      `Giao máy ${code} cho ${p.code}?`,
      `Đối chiếu mã máy ${code} và mã hồ sơ ${p.code} trước khi giao. Liệu trình nạp xuống máy và các phiên điều trị sẽ gắn với hồ sơ này. Nếu giao nhầm, thu hồi sẽ chuyển máy sang chờ khử khuẩn.`,
      async () => {
        try {
          await assignDevice(deviceId, p.id);
        } catch (e) {
          notify('Chưa giao được máy', e instanceof Error ? e.message : String(e));
        }
      },
      `Giao ${code}`,
    );
  const takeBack = () =>
    confirm(`Thu hồi máy ${dev?.code ?? ''} từ ${p.code}?`, `Đối chiếu mã máy ${dev?.code ?? ''} và mã hồ sơ ${p.code}. Máy được gỡ khỏi hồ sơ này, bỏ đầu phát đang dùng và chuyển sang chờ khử khuẩn.`, async () => {
      try {
        if (dev) await setLifecycle(dev.id, 'returned');
      } catch (e) {
        notify('Chưa thu hồi được', e instanceof Error ? e.message : String(e));
      }
    }, 'Thu hồi');
  // 08/12/2026: lưu trữ có lý do, ngày hiệu lực, ô xác nhận hệ quả; khôi phục có lý do; cả hai ghi lịch sử (tracking.ts).
  const archiveWhy = archiveBlockerOf(data, p.id);
  const openPlans = openPlansOf(data, p.id).map((pl) => `${protocolsOfWound(data.plans, p.id, pl.woundId ?? '').find((x) => x.current.id === pl.id)?.title ?? 'Phác đồ'} (${PLAN_STATUS[pl.status].label})`);
  const woundLines = woundsOf(p.id).map((w) => `${w.code} · ${w.location}: ${WOUND_STATUS[w.status].label}`);
  const doArchive = async (input: { reason: string; effectiveDate: string; confirmed: boolean }) => {
    await archivePatient({ patientId: p.id, ...input });
    setUndo(`Đã lưu trữ hồ sơ ${p.code}.`);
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
  const lastLine = lastV ? `Khám gần nhất · ${fmtDate(lastV.date)}${lastV.at ? ` lúc ${visitTime(lastV.at)}` : ''}` : 'Chưa có lần khám';
  const pVisits = patientVisits(wounds.map((w) => w.id), woundImages, data.evaluations, data.visits ?? [], p.id);
  const issue = async () => {
    setIssuing(true);
    try {
      setActivation(await issueActivation(p.id));
    } catch (e) {
      notify('Chưa cấp được mã', e instanceof Error ? e.message : String(e));
    } finally {
      setIssuing(false);
    }
  };

  return (
    <Screen header={<Header back title="Hồ sơ bệnh nhân" />}>
      {/* P1-02a: thứ tự theo việc lâm sàng: định danh, vết thương, cần xử lý, đợt điều trị, rồi thiết bị và tài khoản, thông tin hồ sơ. */}
      {/* Stage 9A: khối định danh là khối chính của màn (hero): ký hiệu chữ cái đầu, họ tên lớn, dòng mã, rồi trạng thái. */}
      {/* 02/12/2026 (tối ưu 22 màn, màn 04): tầng 1 là khối tóm tắt: họ tên, một dòng mã và định danh ngắn, trạng thái và cảnh báo.
          Ngày sinh, giới, số điện thoại gộp thành hai dòng có nhãn (logic chốt 3.3). Cảnh báo giữ máy, máy lỗi, việc chờ không bị ẩn. */}
      <Card hero style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <PatientAvatar name="" size={48} muted={archived} />
          <View style={{ flex: 1 }} testID="thong-tin-ca-nhan">
            <Text accessibilityRole="header" style={{ fontSize: T.titleL, lineHeight: 26, fontWeight: '700', color: C.text }}>{patientTitle(p)}</Text>
            {/* 05/12/2026 (Quản lý bệnh nhân theo mã): bác sĩ nhận biết hồ sơ bằng mã. Hồ sơ cũ vẫn lưu họ tên, ngày sinh, giới, số điện thoại
                trong dữ liệu (không xóa) nhưng không hiện ở giao diện bác sĩ; vì vậy cũng không còn lối vào màn sửa các trường này. */}
            <Text testID="kham-gan-nhat" style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{lastLine}</Text>
          </View>
        </View>
        <View testID="trang-thai-ho-so" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {isDoctor && <Chip label={overall.label} tone={overall.tone} icon="medkit-outline" />}
          {isDoctor && archived && <Chip label={`Đã lưu trữ ${fmtDate(localDay(p.archivedAt!))}`} tone="gray" icon="archive-outline" />}
          {/* Bệnh nhân đang giữ máy: luôn thấy ở khối tóm tắt (liên quan thu hồi, lưu trữ). Máy báo lỗi tô đỏ. */}
          {dev && <Chip label={dev.fault ? `${dev.code} báo lỗi` : `Đang giữ ${dev.code}`} tone={dev.fault ? 'red' : 'teal'} icon={dev.fault ? 'warning-outline' : 'hardware-chip-outline'} />}
          {isOwner && pending && <StatusChip status={{ role: 'warning', icon: 'time-outline' }} label={codeLive ? 'Chờ kích hoạt' : 'Chưa kích hoạt'} />}
          {openReports.length + flaggedNotes.length > 0 && <Chip tone="amber" icon="alert-circle-outline"
            label={`Cần xem: ${[openReports.length ? `${openReports.length} báo cáo` : '', flaggedNotes.length ? `${flaggedNotes.length} ghi chú` : ''].filter(Boolean).join(', ')}`} />}
        </View>
      </Card>
      {undo && archived ? <UndoNotice text={undo} busy={archiving} onUndo={() => void undoArchive()} onClose={() => setUndo(null)} /> : null}
      {isDoctor && !isOwner && (
        <Notice icon="eye-outline" tone="gray">{`Hồ sơ do ${account(p.doctorId)?.name ?? 'bác sĩ khác'} phụ trách. Chỉ xem.`}</Notice>
      )}
      {isDoctor && archived && (
        <Notice icon="archive-outline" tone="gray">{`Hồ sơ đã lưu trữ ngày ${fmtDate(localDay(p.archivedAt!))}${account(p.archivedBy ?? '')?.name ? ` bởi ${account(p.archivedBy ?? '')!.name}` : ''}${p.archiveReason ? `. Lý do: ${p.archiveReason}` : ''}${p.archiveEffectiveDate ? `. Hiệu lực từ ${fmtDate(p.archiveEffectiveDate)}` : ''}. Khôi phục hồ sơ để thêm hoặc sửa dữ liệu.`}</Notice>
      )}

      <Segmented<RecordTab> value={tab} onChange={setTab} options={RECORD_TABS} />
      {isOwner && openReports.length > 0 && tab !== 'quan-ly' ? (
        <Pressable testID="bao-cao-can-xem" accessibilityRole="button" onPress={() => setTab('quan-ly')}
          accessibilityLabel={`${openReports.length} báo cáo cần xử lý. Mở nhóm Báo cáo cần xử lý ở mục Quản lý`}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: radius.m, backgroundColor: pressed ? C.amberSoft : C.amberSoft, borderWidth: 1, borderColor: C.amber, opacity: pressed ? 0.8 : 1 })}>
          <Ionicons name="alert-circle-outline" size={20} color={C.amber} />
          <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{`${openReports.length} báo cáo cần xử lý`}</Text>
          <Ionicons name="chevron-forward" size={18} color={C.amber} />
        </Pressable>
      ) : null}

      {tab === 'vet' && <>
      <SectionTitle icon="bandage-outline">{`Vết thương (${wounds.length})`}</SectionTitle>
      <ListCard>
      {/* 09/12/2026: mỗi vết là thẻ gọn (ảnh, vị trí, mã, lần khám gần nhất) kèm thẻ phác đồ có nút riêng (WoundRecordCard, PlanCard). */}
      {wounds.map((w, i) => (
        <View key={w.id} style={i ? { borderTopWidth: 1, borderTopColor: C.divider } : undefined}>
          <WoundRecordCard patient={p} wound={w} isDoctor={isDoctor} canEdit={canEdit} />
        </View>
      ))}
      {wounds.length === 0 && <Muted>Chưa có vết thương.</Muted>}
      </ListCard>
      {canEdit && <Button label="Thêm vết thương" icon="add" variant="secondary" onPress={() => router.push({ pathname: '/wound-new/[patientId]', params: { patientId: p.id } })} />}
      </>}

      {tab === 'lan-kham' && <>
      {/* 09/12/2026: "Lịch sử khám" chỉ để ghi nhận và tra cứu: lượt nhóm theo ngày, mới nhất trước; mỗi lượt một dòng
          (giờ nếu có, vị trí các vết đã ghi nhận, mã lượt, tổng số ảnh). Hai lượt sáng, chiều cùng ngày là hai dòng. Chạm dòng mở cả lượt. */}
      <SectionTitle icon="calendar-outline">{`Các lượt đã khám (${pVisits.length})`}</SectionTitle>
      {pVisits.length === 0 ? <Card><Muted>Chưa có lần khám.</Muted></Card> : visitsByDay(pVisits).map((g) => (
        <View key={g.date} testID={`ngay-kham-${g.date}`} style={{ gap: 0 }}>
          <View style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.s, backgroundColor: C.surfaceMuted }}>
            <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{fmtDate(g.date)}</Text>
          </View>
          {g.visits.map((v, i) => {
            const names = v.wounds.map((x) => data.wounds.find((y) => y.id === x.woundId)).filter((w): w is NonNullable<typeof w> => !!w).map((w) => woundShortName(w));
            const where = names.map((n, k) => (k ? n.charAt(0).toLowerCase() + n.slice(1) : n)).join(', ');
            const nImg = v.wounds.reduce((n, x) => n + x.imageIds.length, 0);
            const time = v.at && !v.inferred ? visitTime(v.at) : '';
            const sub = [v.code ?? 'Theo ngày chụp', `${nImg} ảnh`].join(' · ');
            return (
              <Pressable key={v.key} testID={`lan-kham-${v.code ?? v.key}`} accessibilityRole="button"
                onPress={() => router.push({ pathname: '/visits/[visitKey]', params: { visitKey: v.key, patientId: p.id } })}
                accessibilityLabel={`Lần khám ${v.code ?? 'theo ngày chụp'}, ngày ${fmtDate(v.date)}${time ? ` lúc ${time}` : ''}. ${where || 'Chưa có ảnh'}. ${nImg} ảnh`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10, paddingHorizontal: 4, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
                <Text numberOfLines={1} style={[{ width: 64, color: C.textSoft }, numeric]}>{time || '—'}</Text>
                <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: C.divider }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: C.text, fontWeight: '700' }}>{where || 'Chưa có ảnh'}</Text>
                  <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{sub}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
              </Pressable>
            );
          })}
        </View>
      ))}
      </>}

      {tab === 'quan-ly' && <>
      {/* 08/12/2026: "Báo cáo cần xử lý" lên đầu tab Quản lý khi còn báo cáo chờ; thông báo ở đầu hồ sơ mở đúng nhóm này. */}
      {isOwner && openReports.length > 0 ? <>
        <SectionTitle icon="alert-circle-outline">{`Báo cáo cần xử lý (${openReports.length})`}</SectionTitle>
        <Card testID="bao-cao-can-xu-ly">
          {openReports.map((r) => <ReportRow key={r.id} r={r} isDoctor={isOwner} onHandle={async () => { try { await setReportHandled(r.id); } catch (e) { notify('Chưa đánh dấu được', e instanceof Error ? e.message : String(e)); } }} />)}
        </Card>
      </> : null}
      {flaggedNotes.length > 0 || unlinked.length > 0 ? <SectionTitle icon="chatbubble-ellipses-outline">Theo dõi gần đây</SectionTitle> : null}
      {flaggedNotes.length > 0 && <Card>
        {flaggedNotes.map(({ s, n }) => (
          <View key={s.sessionId} accessible accessibilityLabel={`Ghi sau buổi điều trị ${fmtDate(s.start)}: ${noteText(n)}`} style={{ gap: 4, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
            <Chip label={`Bệnh nhân ghi sau buổi ${fmtDate(s.start).slice(0, 5)}`} tone="amber" icon="create-outline" />
            <Text style={{ color: C.text }}>{noteText(n)}</Text>
          </View>
        ))}
      </Card>}
      {unlinked.length > 0 && <Notice icon="link-outline">{`${unlinked.length} phiên chưa gắn vết thương, không tính vào tiến độ.`}</Notice>}
      {!isOwner ? <Muted>Báo cáo triệu chứng và sự cố chỉ bác sĩ phụ trách xem.</Muted> : openReports.length === 0 ? <Muted>{reports.length ? 'Không có báo cáo chưa xử lý.' : 'Chưa có báo cáo triệu chứng hay sự cố.'}</Muted> : null}

      {/* Logic chốt 25/11/2026 (mục 3.3, D8): thiết bị đang giữ ở cấp bệnh nhân, tối đa một máy, dùng cho mọi vết. */}
      {/* 02/12/2026 (tối ưu 22 màn, màn 04): "Thông tin khác" gộp thiết bị, tài khoản, thông tin hồ sơ vào một khối, mỗi mục thu gọn. */}
      <SectionTitle>Thông tin khác</SectionTitle>
      <Card style={{ gap: 4, paddingVertical: 8 }}>
        <View testID="thiet-bi-dang-giu">
          <InfoRow label="Thiết bị" value={dev ? `${dev.code}${cloud ? ` · ${cloud.label}` : ''}${dev.fault ? ' · báo lỗi' : ''}` : 'Chưa giữ máy nào'} />
        </View>
        <Divider />
        {/* Lối vào lịch sử điều trị: nhật ký thiết bị và buổi điều trị (B13), luôn hiện thay vì nằm trong mục thu gọn. */}
        {/* Chỉ hiện khi đã gán máy; chưa gán thì mục "Thiết bị và tài khoản" bên dưới đã nói rõ. */}
        {dev && (
          <>
            <LinkRow icon="time-outline" tone="teal" title="Lịch sử điều trị"
              onPress={() => router.push({ pathname: '/devices/[id]', params: { id: dev.id } })} />
            <Divider />
          </>
        )}
        <Disclosure icon="plug-zap" title="Thiết bị và tài khoản" initiallyOpen={isOwner && (pending || !dev)}
          summary={isOwner ? (!pending ? 'Đã kích hoạt' : codeLive ? 'Chờ kích hoạt' : 'Chưa kích hoạt') : dev ? undefined : 'Chưa gán thiết bị'}>
        {isOwner && (
          <>
            <LinkRow icon="key-outline" tone={pending ? 'amber' : 'green'} title="Tài khoản" sub={login ? `@${login.username}` : 'Chưa có tài khoản'}
              right={<StatusChip status={{ role: !pending ? 'success' : 'warning', icon: !pending ? 'checkmark-circle-outline' : 'time-outline' }} label={!pending ? 'Đã kích hoạt' : codeLive ? 'Chờ kích hoạt' : 'Chưa kích hoạt'} />} />
            {activation && <ActivationCode activation={activation} />}
            {pending && !activation && !archived && (
              <>
                <Muted>
                  {codeLive
                    ? `Đã cấp mã, hết hạn ${fmtDate(login!.activationExpiresAt!.slice(0, 10))}. Mã không hiện lại; nếu bệnh nhân làm mất, cấp mã mới (mã cũ hết hiệu lực).`
                    : 'Bệnh nhân chưa đăng nhập được. Cấp mã kích hoạt để bệnh nhân tự đặt mật khẩu.'}
                </Muted>
                <Button
                  label={codeLive ? 'Cấp lại mã kích hoạt' : 'Cấp mã kích hoạt'}
                  icon="key-outline"
                  variant="secondary"
                  loading={issuing}
                  onPress={() => (codeLive ? confirm('Cấp lại mã', 'Mã cũ sẽ hết hiệu lực ngay.', issue) : issue())}
                />
              </>
            )}
          </>
        )}
        {/* Giao máy, thu hồi thuộc bác sĩ phụ trách (UR11). */}
        {canEdit && (
          <Disclosure icon="plug-zap" title="Giao máy" summary={dev ? `Đang giữ ${dev.code}` : noActivePlan ? 'Cần phác đồ đang hoạt động' : freeDevices.length ? `${freeDevices.length} máy sẵn sàng` : 'Không có máy sẵn sàng'}>
            {dev ? (
              <Button label={`Thu hồi ${dev.code}`} variant="secondary" icon="return-down-back-outline" onPress={takeBack} />
            ) : noActivePlan ? (
              <Muted>Bệnh nhân chưa có phác đồ đang hoạt động. Lập và xác nhận phác đồ trước khi giao máy.</Muted>
            ) : freeDevices.length === 0 ? (
              <>
                <Muted>Chưa có máy Sẵn sàng. Máy đã thu hồi cần được đánh dấu Đã khử khuẩn ở danh sách thiết bị.</Muted>
                <TextLink label="Mở danh sách thiết bị" onPress={() => router.push('/devices')} />
              </>
            ) : (
              freeDevices.map((d) => <Button key={d.id} label={`Giao ${d.code}`} variant="secondary" icon="arrow-forward-circle-outline" onPress={() => giveDevice(d.id, d.code)} />)
            )}
          </Disclosure>
        )}
        </Disclosure>
        <Divider />
        <Disclosure title="Thông tin hồ sơ" summary={`${account(p.doctorId)?.name ?? 'Chưa có bác sĩ'} · ${p.researchConsent ? 'đồng ý nghiên cứu' : 'chưa đồng ý nghiên cứu'}`}>
          {/* 01/12/2026 (mục 8): hồ sơ theo mã không thu họ tên, ngày sinh, giới, số điện thoại; định danh hiện ở khối tóm tắt phía trên. */}
          <InfoRow label="Bác sĩ phụ trách" value={account(p.doctorId)?.name ?? '—'} />
          <InfoRow label="Ngày tạo hồ sơ" value={fmtDate(p.createdAt)} />
          <InfoRow label="Định danh" value={p.identity === 'code_only' ? 'Hồ sơ theo mã, không thu thập định danh' : 'Hồ sơ cũ, thông tin định danh không hiển thị'} />
          {/* Giai đoạn B (CN1 H8): nhật ký sửa hồ sơ, mới trước. */}
          {isDoctor && (() => {
            const edits = (data.patientEdits ?? []).filter((x) => x.patientId === p.id).sort((a, b) => b.at.localeCompare(a.at));
            return (
              <Disclosure title="Lịch sử sửa hồ sơ" summary={edits.length ? `${edits.length} thay đổi` : 'Chưa có thay đổi'}>
                {edits.length === 0 && <Muted>Chưa có thay đổi.</Muted>}
                {edits.map((x) => (
                  <View key={x.id} style={{ gap: 2, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
                    <Text style={{ color: C.text, fontWeight: '600', fontSize: T.small }}>{`${fmtDateTime(x.at)} · ${account(x.by)?.name ?? x.by}`}</Text>
                    {/* 05/12/2026 (Quản lý bệnh nhân theo mã): giá trị cũ, mới của trường định danh không hiện ở giao diện bác sĩ; nhật ký vẫn lưu đủ. */}
                    <Muted>{IDENTITY_FIELDS.includes(x.field) ? `${x.field}: đã sửa (thông tin định danh không hiển thị)` : `${x.field}: ${x.from} → ${x.to}`}</Muted>
                  </View>
                ))}
              </Disclosure>
            );
          })()}
          {/* 08/12/2026: lịch sử kết thúc theo dõi, mở lại, lưu trữ, khôi phục (kể cả hoàn tác), mới trước. */}
          {isDoctor && (
            <Disclosure title="Lịch sử theo dõi và lưu trữ" summary={history.length ? `${history.length} thao tác` : 'Chưa có thao tác'}>
              <View testID="lich-su-theo-doi">
                {history.length === 0 && <Muted>Chưa có thao tác.</Muted>}
                {history.map((x) => (
                  <View key={x.id} style={{ gap: 2, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
                    <Text style={{ color: C.text, fontWeight: '600', fontSize: T.small }}>{`${fmtDateTime(x.at)} · ${TRACKING_KIND_LABEL[x.kind]}${x.woundId ? ` ${data.wounds.find((w) => w.id === x.woundId)?.code ?? ''}` : ''}`}</Text>
                    <Muted>{`${account(x.by)?.name ?? x.by} · Lý do: ${x.reason}${x.note ? ` · Ghi chú: ${x.note}` : ''}${x.effectiveDate ? ` · Hiệu lực ${fmtDate(x.effectiveDate)}` : ''}`}</Muted>
                  </View>
                ))}
              </View>
            </Disclosure>
          )}
          {/* Giai đoạn B (CN2 N10, C1): đồng ý dùng dữ liệu do bệnh nhân tự chọn (khi kích hoạt hoặc ở trang của bệnh nhân); bác sĩ chỉ xem. */}
          <InfoRow label="Đồng ý dùng dữ liệu" value={p.researchConsent ? `Đã đồng ý${p.consentDate ? ` ngày ${fmtDate(p.consentDate)}` : ''}` : 'Chưa đồng ý: ảnh vẫn lưu, gán nhãn được, không vào tập huấn luyện'} />
        </Disclosure>
      </Card>

      {/* Giai đoạn B (XN-13): xuất báo cáo PDF ẩn khỏi bác sĩ ở đợt này; mã tạo báo cáo (src/lib/report.ts) và dữ liệu giữ nguyên. */}
      {/* 08/12/2026: báo cáo đã xử lý và lưu trữ hồ sơ nằm trong mục thu gọn; lưu trữ luôn hỏi xác nhận, không xóa dữ liệu. */}
      {isOwner && doneReports.length > 0 ? <Card style={{ paddingVertical: 4 }}>
        <Disclosure title={`Báo cáo đã xử lý (${doneReports.length})`} icon="checkmark-done-outline">
          {doneReports.map((r) => <ReportRow key={r.id} r={r} isDoctor={isOwner} />)}
        </Disclosure>
      </Card> : null}
      {isOwner && <Card testID="muc-luu-tru" style={{ paddingVertical: 4 }}>
        <Disclosure title={archived ? 'Khôi phục hồ sơ' : 'Lưu trữ hồ sơ'} icon="archive-outline" summary={archived ? 'Hồ sơ đang lưu trữ' : archiveWhy ? 'Chưa lưu trữ được' : 'Không xóa dữ liệu'}>
          <View style={{ paddingBottom: 10 }}>
            {archived
              ? <Button label="Khôi phục hồ sơ" icon="arrow-undo-outline" variant="secondary" loading={archiving} onPress={() => setRestoreOpen(true)} />
              : <Button label="Lưu trữ hồ sơ" icon="archive-outline" variant="danger" loading={archiving} disabled={!!archiveWhy} reason={archiveWhy ?? undefined} onPress={() => setArchiveOpen(true)} />}
          </View>
        </Disclosure>
      </Card>}
      {isOwner && <ArchiveSheet visible={archiveOpen} code={p.code} today={localDay()} blocker={archiveWhy} openPlans={openPlans} woundLines={woundLines}
        suggestions={ARCHIVE_REASON_SUGGESTIONS} onClose={() => setArchiveOpen(false)} onConfirm={doArchive} />}
      {isOwner && <ReasonSheet visible={restoreOpen} title={`Khôi phục hồ sơ ${p.code}`} testID="hop-khoi-phuc" target={`${p.code} · ${woundsOf(p.id).length} vết thương`}
        consequence="Hồ sơ trở lại danh sách đang theo dõi và thêm được dữ liệu mới. Trạng thái từng vết giữ như trước khi lưu trữ. Không tự giao lại máy, không khởi động lại điều trị."
        confirmLabel="Khôi phục hồ sơ" onClose={() => setRestoreOpen(false)} onConfirm={async (reason) => { await restorePatient({ patientId: p.id, reason }); }} />}
      </>}
    </Screen>
  );
}

/** Một báo cáo của bệnh nhân. Nội dung và nút giữ như trước P1-02a; chỉ tách nhóm chưa xử lý và đã xử lý. */
function ReportRow({ r, isDoctor, onHandle }: { r: { id: string; kind: 'symptom' | 'device'; painLevel?: number; date: string; content: string; handled: boolean; deviceId?: string; woundId?: string }; isDoctor: boolean; onHandle?: () => void }) {
  const { device, wound } = useLookups();
  // 30/11/2026 (FR15, FR18): máy lưu lúc báo; báo cáo cũ không có mã máy ghi "chưa xác định".
  const where = r.kind === 'device' ? `Máy: ${r.deviceId ? device(r.deviceId)?.code ?? r.deviceId : 'chưa xác định'}` : r.woundId ? `Vết: ${wound(r.woundId)?.code ?? r.woundId}` : null;
  return (
    <View testID={r.handled ? 'bao-cao-da-xu-ly' : 'bao-cao-chua-xu-ly'} style={{ gap: 4, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.divider }}>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
        <Chip label={r.kind === 'device' ? 'Sự cố thiết bị' : 'Triệu chứng'} tone={r.kind === 'device' ? 'teal' : 'red'} />
        {r.painLevel !== undefined && <Chip label={`Mức đau ${r.painLevel}/10`} tone="gray" />}
        <View style={{ flex: 1 }} />
        <Text style={{ color: C.textFaint, fontSize: T.caption }}>{fmtDateTime(r.date)}</Text>
      </View>
      <Text style={{ color: C.text }}>{r.content}</Text>
      {where ? <Muted>{where}</Muted> : null}
      {r.handled ? (
        <Chip label="Đã xử lý" tone="green" icon="checkmark" />
      ) : isDoctor ? (
        // Stage 9A: vùng chạm tối thiểu 44 (trước đây chỉ bằng dòng chữ); hành động giữ nguyên.
        <View style={{ flexDirection: 'row' }}><TextLink label="Đánh dấu đã xử lý" onPress={onHandle ?? (() => {})} /></View>
      ) : <Chip label="Đang chờ bác sĩ" tone="amber" />}
    </View>
  );
}

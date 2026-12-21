import { confirm, confirmDanger, notify, success } from '@/lib/dialog';
import { markSourceProblem } from '@/lib/captureSet';
import { CaptureQualityCard } from '@/components/CaptureQualityCard';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { MONO, Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { woundShortName } from '@/lib/woundLocation';
import { NoAccess, useCanView } from '@/components/Guard';
import { patientCanSeeImage } from '@/lib/patientView';
import { ImageLabelCard } from '@/components/ImageLabelCard';
import { SavedAssessment } from '@/components/assessment/AssessmentForm';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { BottomActionBar, Button, Card, Chip, Choices, Disclosure, Divider, Field, Header, InfoRow, Muted, Notice, Screen, SectionTitle, Segmented, StatusChip, SwitchRow, TextLink, WoundPhoto } from '@/components/ui';
import { measurementSource, neighbourImages, previousMeasuredImage } from '@/lib/measurementSource';
import { fmtDate, fmtDateTime, LABEL_STATUS } from '@/lib/format';
import { buildFilename, checkFullFilename, formatAreaDisplay, formatAreaForName, parseArea, type AreaUnit } from '@/lib/naming';
import { areaWarning, previousArea } from '@/lib/plausibility';
import { MEASURE_METHODS, previousMethod } from '@/lib/measureMethod';
import { DEMO_ASSETS } from '@/lib/seed';
import { useLookups, useStore } from '@/lib/store';
import { woundLooseImages } from '@/lib/visits';
import { C, T } from '@/theme';
import { AI_CONFIDENCE, LABEL, SOURCE, aiConfidenceLevel } from '@/theme.status';
import type { WoundImage } from '@/lib/types';
import { DATA_STATUS_LABEL, dataStatus, exportReasons, VERIFICATION_LABEL } from '@/lib/captureRecord';
import { EXPORT_BLOCKER_LABEL } from '@/lib/imageLabel';
import { evaluationBadge } from '@/lib/clinicalCatalog';
import { CAPTURE_PROFILE_LABEL } from '@/lib/capture/gate';
import { MarksOverlay } from '@/components/capture/PhotoMarker';
import { FRAME_FIT_LABEL, NO_CALIBRATION_TEXT } from '@/lib/photoMarks';
import { photoMeasureText } from '@/lib/captureSteps';

type Mode = 'area' | 'full';

// Giá trị ban đầu của biểu mẫu đo, chỉ lấy từ chính ảnh này (và PP-11: phương pháp của lần đo trước cùng vết thương).
// Không lấy số AR hay dữ liệu của ảnh, vết thương, bệnh nhân khác (QĐ-1).
function editDefaults(images: WoundImage[], im: WoundImage, pCode: string, wCode: string) {
  const ref = im.measureMethod ? null : previousMethod(images, im);
  return {
    areaText: im.areaCm2 !== null ? formatAreaForName(im.areaCm2).replace('.', ',') : '',
    fullName: im.areaCm2 !== null ? im.filename : `${pCode}_${wCode}_${im.id}_area__cm2.${im.ext}`,
    method: im.measureMethod ?? ref?.method ?? '',
    methodFrom: ref ? { imageId: ref.imageId, captureDate: ref.captureDate } : null,
  };
}

// BS05 – Xem ảnh và đổi tên theo diện tích bác sĩ đã đo (đặc tả mục 4).
// Đợt 12 (R-06): key theo mã ảnh để khi mở "Ảnh chưa đo tiếp theo", toàn bộ trạng thái nhập được tạo mới,
// không mang số hay phương pháp đang gõ sang ảnh khác.
export default function ImageDetail() {
  // P0: tuBenhNhan là bệnh nhân của ảnh trước trong chuỗi "Ảnh chưa đo tiếp theo" (ID-01);
  // nhapLai, phuongPhap, loi do B10 truyền khi ảnh đã lưu mà số đo chưa lưu được (SV-02).
  const { id, tuBenhNhan, nhapLai, phuongPhap, loi, nhan } = useLocalSearchParams<{ id: string; tuBenhNhan?: string; nhapLai?: string; phuongPhap?: string; loi?: string; nhan?: string }>();
  return <ImageDetailInner key={id} id={id} fromPatient={tuBenhNhan} openLabel={nhan === '1'} retry={nhapLai ? { areaText: nhapLai, method: phuongPhap ?? '', error: loi ?? '' } : undefined} />;
}

function ImageDetailInner({ id, fromPatient, retry, openLabel }: { id: string; fromPatient?: string; retry?: { areaText: string; method: string; error: string }; openLabel?: boolean }) {
  const { data, me, labelImage, setExcluded, requestRetake, setImageSharedWithPatient } = useStore();
  const { patient, wound, account, imagesOf } = useLookups();
  const insets = useSafeAreaInsets();
  const im = data.images.find((x) => x.id === id);
  const p = patient(im?.patientId);
  const w = wound(im?.woundId);
  const canView = useCanView(p);

  // UX-11: ảnh chưa có số đo thì biểu mẫu đo mở sẵn cho bác sĩ (ảnh đã loại thì không). Chỉ mở, không lưu gì.
  // 07/12/2026: mở từ "Gán nhãn" (nhan=1) thì không mở sẵn biểu mẫu đo, cuộn thẳng tới thẻ Nhãn ảnh.
  const markProblem = im && markSourceProblem(data, im.id);
  const [auto] = useState(() => (!markProblem && !openLabel && im && p && w && me?.role === 'doctor' && im.areaCm2 === null && im.status !== 'excluded' && (!im.frameFit || im.frameFit === 'within')) ? editDefaults(data.images, im, p.code, w.code) : null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const labelY = useRef<number | null>(null);
  const scrolledToLabel = useRef(false);
  const goToLabel = (y?: number) => {
    if (y !== undefined) labelY.current = y;
    if (labelY.current === null) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, labelY.current - 8), animated: true });
  };
  // Giai đoạn B (CN2): thẻ gán nhãn báo có thay đổi chưa lưu để chặn rời màn.
  const [labelDirty, setLabelDirty] = useState(false);
  const onLabelDirty = useCallback((v: boolean) => setLabelDirty(v), []);
  const [zoom, setZoom] = useState(false);
  const [editing, setEditing] = useState(!!auto || !!retry);
  const [focusField, setFocusField] = useState(false);
  const [mode, setMode] = useState<Mode>('area');
  const [areaText, setAreaText] = useState(retry?.areaText ?? auto?.areaText ?? '');
  const [unit, setUnit] = useState<AreaUnit>('cm2');
  const [fullName, setFullName] = useState(auto?.fullName ?? '');
  const [method, setMethod] = useState(retry?.method || (auto?.method ?? ''));
  // PP-11: nguồn của giá trị điền sẵn; null khi bác sĩ tự gõ hoặc ảnh đã có phương pháp riêng.
  const [methodFrom, setMethodFrom] = useState<{ imageId: string; captureDate: string } | null>(auto?.methodFrom ?? null);
  const [justSaved, setJustSaved] = useState(false);
  // P1-06c: số cũ khi lần lưu vừa rồi là thay số (null nếu là lần đo đầu).
  const [replacedFrom, setReplacedFrom] = useState<number | null>(null);
  // P1-07c: bác sĩ chọn "Khác (ghi rõ)" khi ô còn trống.
  const [otherMethod, setOtherMethod] = useState(false);
  const saving = useRef(false);
  const [retakeNote, setRetakeNote] = useState('');
  const [excludeReason, setExcludeReason] = useState('');
  // P0 SV-05: giá trị lúc mở biểu mẫu đo; khác thì rời màn phải hỏi. Không tự lưu.
  const [editStart, setEditStart] = useState(() => JSON.stringify({ areaText: auto?.areaText ?? '', method: auto?.method ?? '', fullName: auto?.fullName ?? '' }));
  const dirty = (editing && JSON.stringify({ areaText, method, fullName }) !== editStart) || !!retakeNote.trim() || !!excludeReason.trim() || labelDirty;
  useDiscardGuard(dirty);

  if (!im || !p || !w) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;
  // 27/11/2026 (FR14, UR18): bệnh nhân chỉ mở được ảnh bác sĩ phụ trách đã duyệt cho xem, kể cả khi vào bằng đường dẫn trực tiếp.
  if (me?.role === 'patient' && !patientCanSeeImage(im)) return <NoAccess notFound />;
  const isDoctor = me?.role === 'doctor';
  const partialPhoto = !!im.frameFit && im.frameFit !== 'within';
  // Giai đoạn B (CN1 H9): bác sĩ khác xem ảnh và nhãn, không sửa. Sửa cần bác sĩ phụ trách và hồ sơ chưa lưu trữ.
  const canEditImg = isDoctor && !markProblem && p.doctorId === me?.id && !p.archivedAt;
  const expected = { patientCode: p.code, woundCode: w.code, imageId: im.id, ext: im.ext };

  // Kết quả kiểm tra đầu vào → tên xem trước
  let preview: string | null = null;
  let error: string | null = null;
  let newArea: number | null = null;
  let needsZero = false;
  if (editing) {
    if (mode === 'area') {
      if (areaText.trim()) {
        const r = parseArea(areaText, unit);
        if (r.ok) {
          newArea = r.value;
          needsZero = r.needsZeroConfirm;
          preview = buildFilename(p.code, w.code, im.id, r.value, im.ext);
        } else error = r.error;
      }
    } else if (fullName.trim()) {
      const r = checkFullFilename(fullName, expected);
      if (r.ok) {
        newArea = r.area;
        needsZero = r.needsZeroConfirm;
        preview = buildFilename(p.code, w.code, im.id, r.area, im.ext);
      } else error = r.error;
    }
  }

  // Cảnh báo khi diện tích mới bất thường so với ngưỡng hoặc lần đo trước của cùng vết thương.
  const warning = editing && newArea !== null ? areaWarning(newArea, previousArea(data.images, im)) : null;

  const startEdit = (m: Mode = 'area') => {
    const d = editDefaults(data.images, im, p.code, w.code);
    setEditing(true);
    setOtherMethod(false);
    setFocusField(true);
    setJustSaved(false);
    setMode(m);
    setUnit('cm2');
    setAreaText(d.areaText);
    setFullName(d.fullName);
    setMethod(d.method);
    setMethodFrom(d.methodFrom);
    setEditStart(JSON.stringify({ areaText: d.areaText, method: d.method, fullName: d.fullName }));
  };

  const doSave = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      const before = im.areaCm2;
      await labelImage(im.id, newArea, method.trim() || undefined, unit === 'mm2' ? `Nhập ${areaText} mm², quy đổi sang cm²` : undefined);
      setReplacedFrom(before !== null && before !== newArea ? before : null);
      setEditing(false);
      setJustSaved(newArea !== null);
    } catch (e) {
      // Lưu thất bại: giữ nguyên số và phương pháp đang nhập để bác sĩ sửa rồi lưu lại.
      notify('Chưa lưu được', e instanceof Error ? e.message : String(e));
    } finally {
      saving.current = false;
    }
  };

  const save = () => {
    if (!preview || newArea === null) return;
    if (im.capture && !method.trim()) { notify('Thiếu phương pháp đo', 'Ghi cách bác sĩ lấy số đo tham chiếu trước khi lưu.'); return; }
    if (needsZero) {
      confirm('Diện tích bằng 0', 'Giá trị 0 là số đo có chủ ý, không dùng thay cho dữ liệu thiếu. Bác sĩ đã kiểm tra lại?', doSave, 'Lưu giá trị 0');
      return;
    }
    if (warning) {
      confirm('Kiểm tra lại diện tích', warning, doSave, 'Vẫn lưu');
      return;
    }
    doSave();
  };

  const source = im.uri ? { uri: im.uri } : DEMO_ASSETS[im.demoAsset ?? 1];
  const arArea = im.capture?.automaticMeasurement.areaCm2 ?? null;

  // UX-17: hàng đợi ảnh chưa đo của bác sĩ, cùng bộ lọc và thứ tự với B12 (mới chụp trước). Chỉ để mở ảnh kế tiếp.
  const myPatients = new Set(data.patients.filter((x) => x.doctorId === me?.id && !x.archivedAt).map((x) => x.id));
  const queue = data.images
    .filter((x) => myPatients.has(x.patientId) && x.status === 'unlabeled' && x.id !== im.id && !markSourceProblem(data, x.id))
    .sort((a, b) => b.captureDate.localeCompare(a.captureDate));
  const next = queue[0];
  const nextP = patient(next?.patientId);
  const nextW = wound(next?.woundId);

  // CR-01: chờ ghi bộ nhớ xong mới coi là đã đổi; lỗi ghi thì báo, dữ liệu trên màn giữ nguyên.
  const persist = (op: () => Promise<void>, after?: () => void) => {
    op().then(() => after?.(), (e: unknown) => notify('Chưa lưu được', e instanceof Error ? e.message : String(e)));
  };

  const exclude = () => {
    const reason = excludeReason.trim();
    if (!reason) return;
    // R-06: "Loại" có hộp xác nhận; ô lý do vẫn bắt buộc như trước.
    // Giai đoạn B (CN2 A5): "Không sử dụng" giữ ảnh, không tính cho phác đồ, biểu đồ và tập huấn luyện. Có thể dùng lại sau.
    confirmDanger('Đánh dấu Không sử dụng', `Ảnh ${im.id} được giữ lại nhưng không tính cho phác đồ, biểu đồ và tập huấn luyện. Lý do: ${reason}. Có thể dùng lại sau.`, () => {
      persist(() => setExcluded(im.id, reason), () => setExcludeReason(''));
    }, 'Không sử dụng');
  };

  const aiBlock = isDoctor ? <AiBlock wound={im.capture?.wound} arArea={arArea} /> : null;

  // P0 DS-02: người nhập và thời điểm của số bác sĩ hiện tại, chỉ lấy từ dữ liệu đã lưu; không có thì nói không có.
  // P1-07b: cùng quy tắc, chuyển sang hàm dùng chung với B08.
  const enteredBy = measurementSource(im);
  const enteredText = enteredBy ? `${account(enteredBy.by)?.name ?? 'Tài khoản không còn trong danh sách'}${enteredBy.at ? ` lúc ${fmtDateTime(enteredBy.at)}` : ''}` : 'Chưa có thông tin người nhập';
  // P0 SV-03: số mới sẽ thay số đã có.
  const replacing = editing && im.areaCm2 !== null && newArea !== null && newArea !== im.areaCm2;
  const patientChanged = !!fromPatient && fromPatient !== im.patientId;
  // P1-06a: lần đo trước của cùng vết (cùng cách chọn với cảnh báo bất thường), chỉ đọc; ô số không điền sẵn.
  const prevImg = previousMeasuredImage(data.images, im);
  const prevSrc = prevImg ? measurementSource(prevImg) : null;
  const prevText = prevImg ? [`${formatAreaDisplay(prevImg.areaCm2)}`, `chụp ${prevImg.capture?.sourceDateKnown === false ? 'chưa rõ ngày' : fmtDate(prevImg.captureDate)}`, prevImg.measureMethod?.trim() || 'chưa ghi phương pháp', prevSrc ? account(prevSrc.by)?.name ?? 'tài khoản không còn' : null].filter(Boolean).join(' · ') : null;
  // P1-06b: ảnh liền trước, liền sau của cùng vết. Mở bằng replace với key theo mã ảnh: biểu mẫu tạo mới, không mang số sang.
  const nb = neighbourImages(data.images, im);
  const dayOf = (x: WoundImage) => (x.capture?.sourceDateKnown === false ? 'chưa rõ ngày' : fmtDate(x.captureDate).slice(0, 5));
  // P1-07c: lựa chọn phương pháp dẫn xuất từ chữ trong ô; giá trị cũ ngoài danh sách hiện là "Khác" và giữ nguyên chữ.
  const methodChoice = (MEASURE_METHODS as readonly string[]).includes(method.trim()) ? method.trim() : method.trim() || otherMethod ? 'khac' : '';

  // Giai đoạn 3 giao diện theo tác vụ (QĐ-TB-2 theo khuyến nghị A): khi bác sĩ đang nhập hoặc sửa số đo, màn chuyển sang chế độ đo.
  // Ẩn tạm (không xóa) liên kết điều hướng và các mục phụ; nút Hủy, Lưu ở chân màn. Không đổi cách kiểm, cách lưu hay hàng đợi.
  const measuring = canEditImg && editing;
  return (
    <Screen scrollRef={scrollRef} header={<Header help="photo" back title={measuring ? 'Đo ảnh' : 'Chi tiết ảnh'} identity={{ patient: p.code, wound: w.code, location: woundShortName(w) }} />}
      footer={measuring ? (
        <BottomActionBar>
          <Button label="Hủy" variant="secondary" onPress={() => setEditing(false)} />
          <Button label={replacing ? 'Lưu số mới' : 'Lưu diện tích'} icon="checkmark" disabled={!preview} onPress={save} />
        </BottomActionBar>
      ) : undefined}>
      {patientChanged && <Notice tone="amber" icon="swap-horizontal">Đã chuyển sang bệnh nhân khác</Notice>}
      {/* 09/12/2026: nhãn nguồn riêng cho ảnh ngoài lượt khám: bệnh nhân gửi từ nhà, ảnh cũ chưa xác định lượt. */}
      {im.source === 'patient' ? <View testID="nguon-anh" style={{ alignSelf: 'flex-start' }}><Chip label="Ảnh bệnh nhân chụp tại nhà · không tính là lần khám" tone="violet" icon="home-outline" /></View>
        : !im.visitId && woundLooseImages(im.woundId, imagesOf(im.woundId), data.evaluations, data.visits ?? []).unassigned.some((x) => x.id === im.id) ? <View testID="nguon-anh" style={{ alignSelf: 'flex-start' }}><Chip label="Ảnh cũ · chưa xác định lượt khám" tone="gray" icon="help-circle-outline" /></View> : null}
      {isDoctor && markProblem ? <Notice tone="gray">{markProblem}</Notice> : null}
      {retry && measuring && (
        <Notice icon="alert-circle-outline">{`Ảnh ${im.id} đã lưu nhưng số đo chưa lưu${retry.error ? `: ${retry.error}` : '.'} Số và phương pháp đang nhập được điền lại bên dưới; kiểm tra rồi bấm "Lưu diện tích".`}</Notice>
      )}
      {/* UX-11: ảnh thấp hơn (16:9) để thẻ số đo lên màn đầu; chạm để xem đủ khung. */}
      <Pressable onPress={() => setZoom(true)} accessibilityRole="imagebutton" accessibilityLabel="Phóng to ảnh vết thương">
        {/* 02/12/2026 (tối ưu 22 màn, màn 15): ảnh lớn hơn (4:3), không chữ hay số liệu nào đè lên ngoài nút phóng to và nhãn ảnh mô phỏng. */}
        <WoundPhoto image={im} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12 }} />
        <View style={{ position: 'absolute', right: 10, bottom: 10, backgroundColor: C.scrim, borderRadius: 10, padding: 6, flexDirection: 'row', gap: 4, alignItems: 'center' }}>
          <Ionicons name="expand" size={14} color={C.onPrimary} />
          <Text style={{ color: C.onPrimary, fontSize: T.caption }}>Phóng to</Text>
        </View>
        {im.source === 'demo' && (
          <View style={{ position: 'absolute', left: 10, bottom: 10 }}>
            <Chip label={im.demoAsset && im.demoAsset > 6 ? 'Ảnh công khai' : 'Ảnh mẫu cũ'} tone="amber" />
          </View>
        )}
      </Pressable>

      {im.source === 'demo' && im.demoAsset && im.demoAsset > 6 ? (
        <Text selectable style={{ color: C.textSoft, fontSize: T.small }}>
          {`Md Masudul Islam · Mendeley Data V3 · CC BY 4.0\nhttps://doi.org/10.17632/hsj38fwnvr.3`}
        </Text>
      ) : null}
      {/* P1-06b: đi giữa các ảnh của cùng vết; luôn ghi mã vết để không nhầm với hàng đợi "Ảnh chưa đo tiếp theo". Ẩn khi đang đo. */}
      {!measuring && <>
      {/* 02/12/2026 (tối ưu 22 màn, màn 15): điều hướng ảnh gọn hai dòng; nhãn trình đọc màn hình giữ đầy đủ mã vết và ngày. */}
      <View testID="anh-cung-vet" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, marginTop: -6 }}>
        {nb.prev ? <TextLink label={`‹ Ảnh trước (${dayOf(nb.prev)})`} accessibilityLabel={`Ảnh trước của ${w.code}, ${nb.prev.id}, ${dayOf(nb.prev)}`} onPress={() => router.replace({ pathname: '/images/[id]', params: { id: nb.prev!.id } })} /> : <Muted style={{ paddingVertical: 12 }}>Ảnh đầu tiên</Muted>}
        {nb.next ? <TextLink label={`Ảnh sau (${dayOf(nb.next)}) ›`} accessibilityLabel={`Ảnh sau của ${w.code}, ${nb.next.id}, ${dayOf(nb.next)}`} onPress={() => router.replace({ pathname: '/images/[id]', params: { id: nb.next!.id } })} /> : <Muted style={{ paddingVertical: 12 }}>Ảnh mới nhất</Muted>}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, marginTop: -12 }}>
        <TextLink label={`Mở ${w.code}`} accessibilityLabel={`Mở vết thương ${w.code}`} onPress={() => router.push(`/wounds/${w.id}`)} />
        <TextLink label="So sánh" accessibilityLabel={`So sánh ảnh ${im.id} với ảnh khác của ${w.code}`} onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, sau: im.id } })} />
      </View>
      </>}
      {/* 08/12/2026: phân loại khung, hướng đầu, đường đo, số đo nhập tay (khi có). Vẽ trên ảnh đúng tỉ lệ gốc nên khớp vị trí đã đặt. */}
      {(im.frameFit || im.head || im.lines || im.dims || im.target) ? <Card testID="danh-dau-da-luu" style={{ gap: 6 }}>
        <SectionTitle>Đánh dấu trên ảnh</SectionTitle>
        {(im.head || im.lines || im.target) ? <View style={{ width: '100%', aspectRatio: im.capture?.width && im.capture?.height ? im.capture.width / im.capture.height : 4 / 3, borderRadius: 10, overflow: 'hidden' }}>
          <Image source={im.uri ? { uri: im.uri } : DEMO_ASSETS[im.demoAsset ?? 1]} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} contentFit="fill" />
          <MarksOverlay ratio={im.capture?.width && im.capture?.height ? im.capture.width / im.capture.height : 4 / 3} head={im.head} lines={im.lines ?? null} target={im.target?.point ?? null} />
        </View> : null}
        {im.frameFit ? <InfoRow label="Phân loại" value={FRAME_FIT_LABEL[im.frameFit]} /> : null}
        {photoMeasureText(im.frameFit) ? <InfoRow label="Số đo" value={photoMeasureText(im.frameFit)!} /> : null}
        {im.independentArea ? <View testID="so-do-doc-lap" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <InfoRow label="Số đo độc lập" value={`${formatAreaDisplay(im.independentArea.areaCm2)} · ${im.independentArea.method}`} />
          <TextLink label="Mở bản ghi đo" onPress={() => router.push({ pathname: '/measurements/[id]', params: { id: im.id } })} />
        </View> : null}
        {im.target ? <InfoRow label="Chọn vết" value={`Điểm bác sĩ chạm trong ${w.code}`} /> : null}
        <InfoRow label="Hướng đầu" value={im.head ? `${im.head.deg}°${im.head.source === 'previous_confirmed' ? ' (theo gợi ý ảnh trước)' : ''}` : 'Chưa đặt'} />
        {im.dims ? <InfoRow label="Dài × rộng (nhập tay)" value={`${im.dims.lengthCm ?? '?'} cm × ${im.dims.widthCm ?? '?'} cm${im.dims.method ? ` · ${im.dims.method}` : ''}`} /> : null}
        {im.lines ? <Muted>{NO_CALIBRATION_TEXT}</Muted> : null}
      </Card> : null}

      {justSaved && im.areaCm2 !== null && (
        <Notice tone="green" icon="checkmark-circle-outline">{replacedFrom !== null ? `Đã thay ${formatAreaDisplay(replacedFrom)} bằng ${formatAreaDisplay(im.areaCm2)} cho ảnh ${im.id}.` : `Đã lưu diện tích ${formatAreaDisplay(im.areaCm2)} cho ảnh ${im.id}.`}</Notice>
      )}
      {/* UX-17: vừa lưu số thì mở thẳng ảnh chưa đo kế tiếp, không phải về Trang chủ. Ảnh kế tiếp có biểu mẫu trống riêng. */}
      {canEditImg && justSaved && (next && nextP && nextW ? (
        <View style={{ gap: 4 }}>
          <Button label={next.patientId !== im.patientId ? `Ảnh chưa đo tiếp theo, bệnh nhân khác (${queue.length})` : `Ảnh chưa đo tiếp theo (${queue.length})`} icon="arrow-forward" variant="secondary"
            onPress={() => router.replace({ pathname: '/images/[id]', params: { id: next.id, tuBenhNhan: im.patientId } })} />
          <Muted>{`Tiếp theo: ${next.id} · ${nextP.code} · ${nextW.code} ${nextW.location}`}</Muted>
        </View>
      ) : <Muted>Không còn ảnh chưa đo.</Muted>)}

      {/* Thẻ số đo: trạng thái, số bác sĩ đã đo, biểu mẫu đo và gợi ý AI ngay dưới ô nhập (R-06). */}
      <Card style={editing ? { borderWidth: 1.5, borderColor: C.primary } : undefined}>
        {/* 02/12/2026 (tối ưu 22 màn, màn 15): một thẻ "Đo và kiểm chứng" thay hai thẻ. Số bác sĩ đo (lớn, có nguồn), kiểm chứng của bác sĩ,
            gợi ý AI (nền tím, ghi "chưa kiểm chứng") tách bằng nhãn rõ. Nguồn ảnh, thời điểm chụp, nhận diện chuyển vào "Thông tin lần chụp". */}
        {!measuring && <SectionTitle icon="resize-outline">Đo và kiểm chứng</SectionTitle>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <StatusChip status={LABEL[im.status]} label={LABEL_STATUS[im.status].label} />
          {im.retakeRequested && <Chip label="Đã yêu cầu chụp lại" tone="amber" icon="refresh" />}
        </View>
        {/* Khi chưa có số đo, chip trạng thái đã nói "Chưa có nhãn diện tích": không lặp lại ở dòng giá trị (A18). */}
        {/* Stage 9B (S8-B10): cùng nhãn với B10 và B07 ("Diện tích bác sĩ đo"); giá trị đã kèm cm². */}
        {/* Stage 9A (bố cục riêng B11): số bác sĩ đo là thông tin chính của màn nên hiện thành số lớn (cùng cỡ số đo lâm sàng ở B05),
            nguồn ngay cạnh; người nhập, phương pháp, ngày chụp xếp dưới thành các dòng phụ. Cùng dữ liệu như trước. */}
        {im.areaCm2 !== null && (
          <View accessible accessibilityLabel={`Diện tích bác sĩ đo ${formatAreaDisplay(im.areaCm2)}`} style={{ gap: 4 }}>
            <Text style={{ color: C.textSoft, fontSize: T.small }}>Diện tích bác sĩ đo</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <Text style={{ color: C.navy, fontWeight: '700', fontSize: T.clinical, lineHeight: T.clinical + 6 }}>{formatAreaDisplay(im.areaCm2)}</Text>
              <StatusChip status={SOURCE.doctor} label={SOURCE.doctor.label} />
            </View>
          </View>
        )}
        {im.areaCm2 !== null && <InfoRow label="Nhập bởi" value={enteredText} />}
        {im.measureMethod ? <InfoRow label="Phương pháp đo" value={im.measureMethod} /> : null}
        <InfoRow label="Ngày chụp" value={im.capture?.sourceDateKnown === false ? 'Chưa xác định (ảnh thư viện)' : fmtDate(im.captureDate)} />
        {im.excludeReason ? <InfoRow label="Lý do không sử dụng" value={im.excludeReason} /> : null}
        {/* 02/12/2026 (album ảnh ba tầng): album không còn ghi kiểm chứng, nhận diện, AI/AR nên Chi tiết ảnh luôn hiện các dòng này cho bác sĩ,
            kể cả ảnh cũ không có dữ liệu lần chụp (ghi "Chưa kiểm chứng", "Không đo", "Không có dữ liệu"). Chỉ đổi hiển thị, dữ liệu giữ nguyên. */}
        {isDoctor && measuring && !im.verification ? <Muted>Chưa kiểm chứng vùng khoanh. Chưa có diện tích tham chiếu.</Muted> : isDoctor ? (
          <View testID="kiem-chung-anh">
            <InfoRow label="Kiểm chứng vùng khoanh" value={im.verification ? VERIFICATION_LABEL[im.verification.status] : 'Chưa kiểm chứng'} />
            <InfoRow label="Diện tích tham chiếu" value={im.verification?.referenceAreaCm2 != null ? `${formatAreaDisplay(im.verification.referenceAreaCm2)} · ${im.verification.referenceMethod}` : 'Không đo'} />
          </View>
        ) : null}

        {isDoctor && !editing && (
          <>
            {aiBlock}
            {/* 09/12/2026: ảnh một phần, vết đã đóng, chỉ ghi nhận ảnh không nhận diện tích toàn vết trên chính ảnh. */}
            {canEditImg && partialPhoto ? <Muted>Ảnh này không dùng để đo diện tích toàn vết. Số đo độc lập (nếu có) ghi ở bước Kiểm chứng khi chụp.</Muted> : canEditImg &&
            <Button label={im.areaCm2 === null ? 'Nhập diện tích bác sĩ đã đo' : 'Sửa số đo'} icon="create-outline" onPress={() => startEdit('area')} />}
          </>
        )}

        {canEditImg && editing && (
          <>
            <Divider />
            <Text accessibilityRole="header" style={{ fontSize: T.cardTitle, fontWeight: '700', color: C.text }}>
              {mode === 'full' ? 'Sửa tên đầy đủ' : im.areaCm2 === null ? 'Nhập diện tích bác sĩ đã đo' : 'Sửa số đo'}
            </Text>
            {/* Giai đoạn 3: trạng thái rõ ràng; số chỉ thành số đo của ảnh khi bấm Lưu ở chân màn. */}
            <View style={{ flexDirection: 'row' }}><Chip label="Đang nhập, chưa lưu" tone="amber" icon="create-outline" /></View>
            {mode === 'area' ? (
              <>
                {/* Stage 9B (S8-B10): cùng nhãn với ô ở B10; đơn vị trong nhãn theo lựa chọn cm² hoặc mm² ngay dưới (mm² được quy đổi sang cm² khi lưu). */}
                <Field
                  label={`Diện tích bác sĩ đo (${unit === 'mm2' ? 'mm²' : 'cm²'})`}
                  value={areaText}
                  onChangeText={setAreaText}
                  keyboardType="decimal-pad"
                  autoFocus={focusField}
                  error={error}
                  // Không đặt số mẫu trong ô: placeholder dạng số dễ bị đọc nhầm là giá trị đã nhập (A03, audit lần 2).
                  hint="Ví dụ: 12,5"
                />
                {/* Stage 9A: chọn đơn vị ngay dưới ô nhập (đơn vị gắn với số đang gõ); lần đo trước để đối chiếu xếp sau. */}
                <Segmented<AreaUnit> value={unit} onChange={setUnit} options={[{ value: 'cm2', label: 'cm²' }, { value: 'mm2', label: 'mm² (quy đổi sang cm²)' }]} />
                {/* P1-06a: số lần trước chỉ để đối chiếu, không điền vào ô, không có nút chép. */}
                {prevText ? <Muted>{`Lần đo trước của ${w.code}: ${prevText}`}</Muted> : <Muted>{`Chưa có lần đo trước của ${w.code}.`}</Muted>}
                {aiBlock}
                {/* Lối "Sửa tên đầy đủ" vốn nằm trong mục kỹ thuật (đang ẩn khi đo), đưa vào đây để vẫn dùng được. */}
                <TextLink label="Sửa tên đầy đủ" onPress={() => setMode('full')} />
              </>
            ) : (
              <>
                <Field label="Tên tệp đầy đủ" value={fullName} onChangeText={setFullName} autoCapitalize="none" autoCorrect={false} autoFocus error={error} hint="Chỉ sửa phần số sau area_; mã và đuôi tệp phải giữ nguyên." />
                <TextLink label="Quay về nhập diện tích" onPress={() => setMode('area')} />
              </>
            )}
            {/* P1-07c (QĐ-P1-3 A): cùng hai lựa chọn với B10 cộng "Khác (ghi rõ)"; ô chữ bên dưới vẫn là giá trị được lưu. */}
            <Text style={{ color: C.text, fontWeight: '600' }}>Cách bác sĩ đã đo</Text>
            <Choices<string> value={methodChoice} onChange={(v) => { if (v === 'khac') { setOtherMethod(true); if ((MEASURE_METHODS as readonly string[]).includes(method.trim())) setMethod(''); } else { setOtherMethod(false); setMethod(v); } setMethodFrom(null); }}
              options={[...MEASURE_METHODS.map(m => ({ value: m, label: m === 'Thước đo trên vết thương' ? 'Thước đo' : m === 'Phần mềm đo trên ảnh' ? 'Phần mềm' : m, a11y: m })), { value: 'khac', label: 'Khác', a11y: 'Khác (ghi rõ)' }]} />
            <Field label="Phương pháp đo" optional={!im.capture}
              hint={methodFrom ? `Điền sẵn theo lần đo trước (${methodFrom.imageId}, ${fmtDate(methodFrom.captureDate)})` : im.capture ? undefined : "Nên ghi để so sánh được giữa các lần đo."}
              value={method} onChangeText={(v) => { setMethod(v); setMethodFrom(null); }} placeholder="Ví dụ: thước giấy kẻ ô, phần mềm đo trên máy tính…" />
            <View style={{ gap: 4 }}>
              {preview && <Disclosure title="Xem trước tên sẽ lưu" initiallyOpen={mode === 'full'}>
                <Text selectable style={{ fontFamily: MONO, fontSize: T.small, color: C.green, backgroundColor: C.greenSoft, padding: 10, borderRadius: 10 }}>
                  {preview}
                </Text>
              </Disclosure>}
              {preview && newArea !== null && <Muted>Diện tích lưu trong hồ sơ: {formatAreaDisplay(newArea)}</Muted>}
              {warning && <Text accessibilityLiveRegion="polite" style={{ color: C.amber, fontSize: T.small, fontWeight: '600' }}>{warning}</Text>}
              {replacing && (
                <Text accessibilityLiveRegion="polite" style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>
                  {`Số hiện tại ${formatAreaDisplay(im.areaCm2)}${enteredBy?.at ? ` (nhập ${fmtDate(enteredBy.at)})` : ''} sẽ được thay bằng ${formatAreaDisplay(newArea)}. Số cũ vẫn ở Lịch sử sửa diện tích.`}
                </Text>
              )}
            </View>
            {/* Hủy, Lưu chuyển xuống chân màn (giai đoạn 3); lý do nút Lưu đang khóa hiện ở đây. */}
            {!preview ? <Muted>Nhập diện tích hợp lệ để bật nút Lưu.</Muted> : null}
            {im.areaCm2 !== null && (
              <Pressable
                accessibilityRole="button"
                style={{ minHeight: 44, justifyContent: 'center' }}
                onPress={() =>
                  confirmDanger('Gỡ nhãn diện tích', 'Ảnh sẽ trở về trạng thái "Chưa có nhãn diện tích" (không đặt thành 0).', () => {
                    persist(() => labelImage(im.id, null, undefined, 'Gỡ nhãn'), () => {
                      setEditing(false);
                      setJustSaved(false);
                    });
                  })
                }>
                <Text style={{ color: C.red, fontWeight: '600', textAlign: 'center' }}>Gỡ nhãn diện tích</Text>
              </Pressable>
            )}
          </>
        )}
      </Card>

      {/* 07/12/2026 (FR15, FR16, FR18): điều kiện xuất theo quy tắc chung với màn xuất của quản trị và tệp xuất thực tế.
          Liệt kê đủ lý do còn thiếu; ảnh chờ xác nhận nhãn có lối mở thẳng phần gán nhãn ngay bên dưới. */}
      {isDoctor && !measuring && (() => {
        const st = dataStatus(data, im);
        const reasons = exportReasons(data, im);
        return <Card testID="dieu-kien-xuat" style={{ gap: 6 }}>
          <SectionTitle icon="cloud-download-outline">Điều kiện xuất dữ liệu</SectionTitle>
          <View style={{ flexDirection: 'row' }}><Chip label={DATA_STATUS_LABEL[st]} tone={st === 'eligible' ? 'green' : st === 'excluded' ? 'gray' : 'amber'} /></View>
          {/* 10/12/2026: lý do trùng chữ của nhãn trạng thái không lặp lại. */}
          {reasons.length ? reasons.filter((r) => EXPORT_BLOCKER_LABEL[r] !== DATA_STATUS_LABEL[st]).map((r) => <Muted key={r}>{`• ${EXPORT_BLOCKER_LABEL[r]}`}</Muted>) : <Muted>Ảnh có trong tệp xuất của quản trị viên được cấp quyền dữ liệu nghiên cứu.</Muted>}
          {reasons.includes('awaiting_label') && canEditImg && <Button label="Mở phần gán nhãn" icon="pricetags-outline" variant="secondary" onPress={() => goToLabel()} />}
          <Muted>Quyền xuất thuộc tài khoản quản trị viên.</Muted>
        </Card>;
      })()}
      {/* Giai đoạn B (CN2): gán nhãn theo ảnh. Ẩn khi đang đo diện tích; bác sĩ khác xem, không sửa. */}
      {isDoctor && !measuring && <View onLayout={(e) => {
        labelY.current = e.nativeEvent.layout.y;
        if (openLabel && !scrolledToLabel.current) { scrolledToLabel.current = true; setTimeout(() => goToLabel(), 300); }
      }}><Card testID="khoi-nhan-anh">
        <ImageLabelCard im={im} patient={p} canEdit={canEditImg} onDirty={onLabelDirty} onEditArea={canEditImg ? () => startEdit() : undefined}
          onRetake={(reason) => confirm('Yêu cầu chụp lại', `Trên thiết bị này, bệnh nhân sẽ thấy yêu cầu chụp lại ảnh ${im.id}${reason ? ` (${reason})` : ''}.`, () => persist(() => requestRetake(im.id, `Ảnh không đạt${reason ? `: ${reason}` : ''}`)), 'Lưu yêu cầu')} />
      </Card></View>}

      {/* 02/12/2026: đánh giá lâm sàng đã lưu gắn với ảnh (lần gần nhất có nhãn theo danh mục), trình bày bằng cùng thành phần với
          màn Xem lại trước khi lưu, ở chế độ chỉ xem. Không đổi dữ liệu; trạng thái xác nhận nhãn ảnh vẫn ở thẻ Nhãn ảnh phía trên. */}
      {isDoctor && !measuring && (() => {
        // Cùng ngày thì lần lưu sau (đứng sau trong danh sách) lên trước.
        const evs = data.evaluations.filter((e) => e.imageId === im.id && e.labels).reverse().sort((a, b) => b.date.localeCompare(a.date));
        const ev = evs[0];
        return <Card style={{ paddingVertical: 4 }} testID="danh-gia-cua-anh">
          <Disclosure icon="clipboard-outline" title="Đánh giá lâm sàng"
            summary={ev ? `${ev.labels?.pwat ? `${evaluationBadge(ev.labels, undefined)} · ` : ''}${fmtDate(ev.date)} · ${account(ev.doctorId)?.name ?? 'Tài khoản không còn'}${evs.length > 1 ? ` · ${evs.length} lần` : ''}` : 'Chưa có đánh giá gắn với ảnh này'}>
            <View style={{ paddingBottom: 10 }}>
              {ev?.labels ? <SavedAssessment labels={ev.labels} testID="ket-qua-danh-gia-anh" /> : <Muted>Chưa có đánh giá theo danh mục gắn với ảnh này. Tạo đánh giá ở mục Đánh giá.</Muted>}
            </View>
          </Disclosure>
        </Card>;
      })()}

      {/* 27/11/2026 (FR14, UR18): duyệt ảnh cho bệnh nhân xem, tách khỏi xác nhận nhãn nghiên cứu và đồng ý dùng ảnh cho nghiên cứu. */}
      {isDoctor && !measuring && <Card style={{ paddingVertical: 8 }}>
        <SwitchRow label="Hiện cho bệnh nhân" disabled={!canEditImg || im.status === 'excluded'}
          detail={im.status === 'excluded' ? 'Ảnh "Không sử dụng" không hiện cho bệnh nhân.' : im.sharedWithPatientAt ? `Đã duyệt ${fmtDateTime(im.sharedWithPatientAt)}${im.sharedWithPatientBy ? ` · ${account(im.sharedWithPatientBy)?.name ?? ''}` : ''}` : 'Bệnh nhân chưa thấy ảnh này (ảnh, số đo và so sánh).'}
          value={!!im.sharedWithPatientAt && im.status !== 'excluded'}
          onChange={(v) => persist(() => setImageSharedWithPatient(im.id, v))} />
      </Card>}

      {/* Thao tác ít dùng và thông tin kỹ thuật thu gọn (R-06). Nội dung đang gõ trong các mục này giữ nguyên khi đóng mở.
          Giai đoạn 3: ẩn khi đang đo; ô chữ trong các mục là state của màn nên không mất. */}
      {!measuring && <Card style={{ gap: 6 }}>
        {/* Giai đoạn B (XN-07): bỏ lối vào "Ghi đánh giá với ảnh này" (B07); tính chất gán theo ảnh. */}
        {canEditImg && (
          <>
            <Disclosure icon="refresh-outline" title="Yêu cầu chụp lại, không sử dụng ảnh"
              summary={[im.retakeRequested ? 'Đã yêu cầu chụp lại' : null, im.status === 'excluded' ? 'Không sử dụng' : null].filter(Boolean).join(' · ') || 'Chưa có yêu cầu'}>
              {im.retakeRequested ? (
                <Button label="Hủy yêu cầu chụp lại" variant="ghost" onPress={() => persist(() => requestRetake(im.id, null))} />
              ) : (
                <>
                  <Field label="Yêu cầu chụp lại" value={retakeNote} onChangeText={setRetakeNote} placeholder="Ảnh mờ / sai vị trí / thiếu sáng…" />
                  <Button
                    label="Lưu yêu cầu chụp lại"
                    variant="secondary"
                    icon="refresh"
                    disabled={!retakeNote.trim()}
                    onPress={() => {
                      persist(() => requestRetake(im.id, retakeNote.trim()), () => {
                        setRetakeNote('');
                        success('Đã lưu yêu cầu', 'Yêu cầu chỉ hiển thị trên trang chủ của bệnh nhân trên thiết bị này.');
                      });
                    }}
                  />
                </>
              )}
              {im.status === 'excluded' ? (
                <Button label="Dùng lại ảnh này" variant="secondary" icon="return-up-back" onPress={() => persist(() => setExcluded(im.id, null))} />
              ) : (
                <>
                  <Field label="Lý do không sử dụng" value={excludeReason} onChangeText={setExcludeReason} placeholder="Ví dụ: chụp nhầm vết, ảnh chứa nhiều vết thương" />
                  <Button label="Không sử dụng ảnh này" variant="danger" icon="remove-circle-outline" disabled={!excludeReason.trim()} onPress={exclude} />
                </>
              )}
            </Disclosure>
            <Divider />
          </>
        )}
        {/* UX-12, UX-28: thông tin lần chụp, chất lượng ảnh, tên tệp và "Sửa tên đầy đủ" gộp một mục.
            Bỏ khỏi phần hiển thị hai dòng trùng ("Số đo tham chiếu bác sĩ", "Diện tích ước lượng AR"); trường dữ liệu giữ nguyên. */}
        <Disclosure icon="document-text-outline" title="Thông tin lần chụp và kỹ thuật" >
          {isDoctor ? <>
            <InfoRow label="Nguồn ảnh" value={im.capture?.gate ? CAPTURE_PROFILE_LABEL[im.capture.gate.profile] : 'Ảnh cũ'} />
            <InfoRow label="Thời điểm chụp" value={im.capture?.capturedAt ? fmtDateTime(im.capture.capturedAt) : 'Không rõ'} />
            <InfoRow label="Nhận diện" value={im.capture ? (im.capture.wound ? `Có vùng khoanh (${im.capture.wound.detector})` : 'Không có kết quả') : 'Không có dữ liệu'} />
            <InfoRow label="Diện tích AI/AR" value={arArea !== null ? `${formatAreaDisplay(arArea)} (chưa kiểm chứng)` : 'Không có'} />
            <InfoRow label="Đánh giá gắn ảnh" value={String(data.evaluations.filter((e) => e.imageId === im.id).length)} />
          </> : null}
          <InfoRow label="Ngày lưu ảnh" value={fmtDate(im.uploadDate)} />
          <InfoRow label="Người tải" value={im.source === 'demo' ? 'Dữ liệu mẫu' : account(im.uploadedBy)?.name ?? '—'} />
          {im.capture && <>
            <InfoRow label="Cách lấy ảnh" value={im.capture.imageSource === 'gallery' ? 'Thư viện ảnh' : 'Camera có hướng dẫn'} />
            <InfoRow label="Cách chụp" value={im.capture.shutter?.trigger === 'steady_auto' ? 'Tự chụp sau khi giữ yên 3 giây' : im.capture.imageSource === 'gallery' ? 'Chọn ảnh có sẵn' : 'Bác sĩ bấm chụp'} />
            <InfoRow label="Phiên AR" value={im.capture.ar ? (im.capture.ar.framework === 'arkit' ? 'ARKit' : 'ARCore') + ' · theo dõi ổn định lúc chụp' : 'Không có'} />
            {im.capture.ar ? <>
              <InfoRow label="Khoảng cách tới tâm khung" value={im.capture.distance.valueM !== null ? `${Math.round(im.capture.distance.valueM * 100)} cm (ước lượng)` : 'Chưa nhận được bề mặt'} />
              <InfoRow label="Bản đồ chiều sâu" value={im.capture.ar.depth ? `${im.capture.ar.depth.width}×${im.capture.ar.depth.height}` : 'Không có'} />
              <InfoRow label="Thông số camera, tư thế máy" value="Đã lưu" />
            </> : null}
            <InfoRow label="Vết thương được khoanh" value={im.capture.wound ? `Có · ${(im.capture.wound.areaFraction * 100).toFixed(1).replace('.', ',')}% ảnh` : 'Không'} />
            <InfoRow label="Đã kiểm tra bằng mắt" value={[im.capture.visualReview.framing && 'Bố cục', im.capture.visualReview.lighting && 'Ánh sáng', im.capture.visualReview.sharpness && 'Độ nét'].filter(Boolean).join(' · ') || 'Chưa xác nhận'} />
            <Muted>{im.capture.ar ? 'Ảnh gốc được giữ nguyên cùng dữ liệu AR của đúng frame đã chụp. Diện tích bác sĩ nhập là số đo tham chiếu; dữ liệu AR không ghi đè số này.' : 'Ảnh gốc được giữ nguyên. Ảnh này không có dữ liệu AR để quy đổi pixel thành cm².'}</Muted>
            <CaptureQualityCard quality={im.capture.quality} />
          </>}
          <Text style={{ color: C.textSoft, fontSize: T.caption }}>Tên tệp hiện tại</Text>
          <Text selectable style={{ fontFamily: MONO, fontSize: T.small, color: C.text, backgroundColor: C.surfaceMuted, padding: 10, borderRadius: 10 }}>{im.filename}</Text>
          <InfoRow label="Mã bệnh nhân" value={p.code} />
          <InfoRow label="Mã vết thương" value={w.code} />
          <InfoRow label="Mã ảnh (cố định)" value={im.id} />
          {canEditImg && !(editing && mode === 'full') && (
            <Button label="Sửa tên đầy đủ" variant="ghost" icon="text-outline" onPress={() => (editing ? setMode('full') : startEdit('full'))} />
          )}
        </Disclosure>
        {isDoctor && (
          <>
            <Divider />
            <Disclosure icon="time-outline" title="Lịch sử sửa diện tích" summary={im.history.length === 0 ? 'Chưa có thay đổi' : `${im.history.length} thay đổi`}>
              {im.history.length === 0 && <Muted>Chưa có thay đổi.</Muted>}
              {[...im.history].reverse().map((h, i) => (
                <View key={i} style={{ gap: 2, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
                  <Text style={{ color: C.text, fontWeight: '600', fontSize: T.small }}>
                    {fmtDateTime(h.at)} · {account(h.by)?.name ?? 'Dữ liệu mô phỏng'}
                  </Text>
                  <Muted>{formatAreaDisplay(h.fromArea)} → {formatAreaDisplay(h.toArea)}</Muted>
                  <Text style={{ fontFamily: MONO, fontSize: T.caption, color: C.textFaint }}>{h.toName}</Text>
                  {h.note ? <Muted>{h.note}</Muted> : null}
                </View>
              ))}
            </Disclosure>
          </>
        )}
      </Card>}

      <Modal visible={zoom} animationType="fade" onRequestClose={() => setZoom(false)}>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          <ScrollView
            maximumZoomScale={5}
            minimumZoomScale={1}
            centerContent
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <Image source={source} style={{ width: '100%', aspectRatio: 4 / 3 }} contentFit="contain" />
          </ScrollView>
          <Pressable onPress={() => setZoom(false)} style={{ position: 'absolute', top: insets.top + 12, right: 16, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20, padding: 8 }} accessibilityLabel="Đóng">
            <Ionicons name="close" size={24} color={C.onPrimary} />
          </Pressable>
          <Text style={{ position: 'absolute', bottom: insets.bottom + 16, alignSelf: 'center', color: C.onDarkSoft, fontSize: T.caption }}>Chụm hai ngón để phóng to</Text>
        </View>
      </Modal>
    </Screen>
  );
}

// Gợi ý của AI nằm trong thẻ diện tích, nền tím riêng, luôn ghi nguồn và "chưa kiểm chứng" (V06, R-06).
// Chỉ hiển thị: không điền vào ô, không ghi đè số đo (QĐ-1).
function AiBlock({ wound, arArea }: { wound: { detector: string; modelVersion?: string; confidence?: number | null; areaCm2?: number | null; areaFraction: number } | undefined; arArea: number | null }) {
  const box = { gap: 6, backgroundColor: C.violetSoft, borderRadius: 10, padding: 10 } as const;
  if (!wound) {
    return (
      <View style={box} accessible accessibilityLabel={`Gợi ý của AI. ${arArea !== null ? `Ước lượng AR ${formatAreaDisplay(arArea)}, chưa kiểm chứng.` : 'Ảnh này chưa có kết quả nhận diện.'}`}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <StatusChip status={SOURCE.ai} label={SOURCE.ai.label} />
          {arArea === null && <Text style={{ color: C.textBody, fontSize: T.small }}>Chưa có kết quả nhận diện</Text>}
        </View>
        {arArea !== null && <InfoRow label="Ước lượng AR (tham khảo)" value={`${formatAreaDisplay(arArea)} (chưa kiểm chứng)`} />}
      </View>
    );
  }
  const level = aiConfidenceLevel(wound.confidence ?? null);
  const area = wound.areaCm2 ?? arArea;
  return (
    <View style={box}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <StatusChip status={SOURCE.ai} label={SOURCE.ai.label} />
        <StatusChip status={AI_CONFIDENCE[level]} label={AI_CONFIDENCE[level].label} />
      </View>
      <InfoRow label="Diện tích ước lượng (tham khảo)" value={area !== null ? `${formatAreaDisplay(area)} (chưa kiểm chứng)` : 'Không có (thiếu dữ liệu AR)'} />
      <InfoRow label="Vùng vết thương" value={`${(wound.areaFraction * 100).toFixed(1).replace('.', ',')}% ảnh`} />
      <InfoRow label="Mô-đun" value={wound.modelVersion ? `${wound.detector} ${wound.modelVersion}` : wound.detector} />
      <Muted>Kết quả chỉ để tham khảo. Ứng dụng không tự điền số đo.</Muted>
      <Muted>Chỉ số đo bác sĩ ghi nhận mới được dùng để theo dõi và đưa vào bộ dữ liệu.</Muted>
    </View>
  );
}

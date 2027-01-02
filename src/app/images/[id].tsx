import { AssessmentReport } from '@/components/assessment/AssessmentReport';
import { STAMP_REVIEWED_LABEL } from '@/lib/wound/areaLabel';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { hasOverlay } from '@/components/images/OverlayPhoto';
import { FlatRows } from '@/components/base/Lead';
import { MoreMenu } from '@/components/base/MoreMenu';
import { PhotoGallery } from '@/components/images/PhotoGallery';
import { PhotoPreview } from '@/components/images/PhotoViewer';
import { confirm, confirmDanger, notify, success } from '@/lib/dialog';
import { markSourceProblem, setImages } from '@/lib/capture/captureSet';
import { CaptureQualityCard } from '@/components/capture/CaptureQualityCard';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';
import { MONO, Text } from '@/components/base/Text';

import { woundShortName } from '@/lib/wound/woundLocation';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { NoAccess, useCanView } from '@/components/roles/Guard';
import { patientCanSeeImage } from '@/lib/patient/patientView';
import {
  ImageLabelCard,
  LabelHistory,
  labelActionText,
  startLabeling,
  type LabelFooter,
} from '@/components/images/ImageLabelCard';
import { SavedAssessment } from '@/components/assessment/AssessmentForm';
import { useDiscardGuard } from '@/components/base/useDiscardGuard';
import {
  BottomActionBar,
  Button,
  Card,
  Chip,
  Choices,
  Disclosure,
  Field,
  Header,
  InfoRow,
  Muted,
  Notice,
  Screen,
  Segmented,
  StatusChip,
  SwitchRow,
  TextLink,
} from '@/components/base/ui';
import { measurementSource, previousMeasuredImage } from '@/lib/measure/measurementSource';
import { fmtDate, fmtDateTime, imageCode } from '@/lib/format';
import {
  buildFilename,
  checkFullFilename,
  formatAreaDisplay,
  formatAreaForName,
  parseArea,
  type AreaUnit,
} from '@/lib/naming';
import { areaWarning, previousArea } from '@/lib/assessment/plausibility';
import { MEASURE_METHODS, previousMethod } from '@/lib/measure/measureMethod';
import { usePhotoSource } from '@/lib/images/photoFiles';
import { useLookups, useStore } from '@/lib/store';
import { woundLooseImages } from '@/lib/wound/visits';
import { C, numeric, T, radius, space } from '@/theme';
import { AI_CONFIDENCE, SOURCE, aiConfidenceLevel } from '@/theme.status';
import type { WoundImage } from '@/lib/types';
import { DATA_STATUS_LABEL, dataStatus, exportReasons, VERIFICATION_LABEL } from '@/lib/capture/captureRecord';
import { features } from '@/lib/variant';
import { EXPORT_BLOCKER_LABEL, labelState } from '@/lib/images/imageLabel';
import { evaluationBadge } from '@/lib/assessment/clinicalCatalog';
import { CAPTURE_PROFILE_LABEL } from '@/lib/capture/gate';
import { faceAreas } from '@/lib/capture/protocol';
import { MarksOverlay } from '@/components/capture/PhotoMarker';
import { bodyView, HEAD_REFERENCE_LABEL, headReference } from '@/lib/images/bodyDirection';
import { angleName } from '@/lib/images/photoShape';
import { FRAME_FIT_LABEL, NO_CALIBRATION_TEXT } from '@/lib/images/photoMarks';
import { photoKindText, photoMeasureText } from '@/lib/capture/captureSteps';
import { stampArea } from '@/lib/measure/stampArea';

type Mode = 'area' | 'full';

/** Khoảng đệm của một mục trong nhóm dòng phẳng dưới thẻ nhãn. */
const row = { paddingVertical: space.s } as const;

// Giá trị ban đầu của biểu mẫu đo, chỉ lấy từ chính ảnh này (và PP-11: phương pháp của lần đo trước cùng vết thương).
// Không lấy số AR hay dữ liệu của ảnh, vết thương, bệnh nhân khác (QĐ-1).
function editDefaults(images: WoundImage[], im: WoundImage) {
  const ref = im.measureMethod ? null : previousMethod(images, im);
  return {
    areaText: im.areaCm2 !== null ? formatAreaForName(im.areaCm2).replace('.', ',') : '',
    fullName: `${im.id}_area_${im.areaCm2 !== null ? formatAreaForName(im.areaCm2) : ''}_cm2.${im.ext}`,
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
  const { id, tuBenhNhan, nhapLai, phuongPhap, loi, nhan } = useLocalSearchParams<{
    id: string;
    tuBenhNhan?: string;
    nhapLai?: string;
    phuongPhap?: string;
    loi?: string;
    nhan?: string;
  }>();
  return (
    <ImageDetailInner
      key={id}
      id={id}
      fromPatient={tuBenhNhan}
      openLabel={nhan === '1'}
      retry={nhapLai ? { areaText: nhapLai, method: phuongPhap ?? '', error: loi ?? '' } : undefined}
    />
  );
}

function ImageDetailInner({
  id,
  fromPatient,
  retry,
  openLabel,
}: {
  id: string;
  fromPatient?: string;
  retry?: { areaText: string; method: string; error: string };
  openLabel?: boolean;
}) {
  const { data, me, labelImage, setExcluded, requestRetake, setImageSharedWithPatient } = useStore();
  const { patient, wound, account, imagesOf } = useLookups();
  const im = data.images.find((x) => x.id === id);
  const source = usePhotoSource(im);
  const p = patient(im?.patientId);
  const w = wound(im?.woundId);
  const canView = useCanView(p);

  // Ảnh đã có nhãn hoặc vùng mô mở ở chế độ xem để bác sĩ đối chiếu với ảnh gốc.
  // Mở từ "Gán nhãn" (nhan=1) thì không mở sẵn biểu mẫu đo, cuộn thẳng tới thẻ Nhãn ảnh.
  const markProblem = im && markSourceProblem(data, im.id);
  const [openEditor, setOpenEditor] = useState(!!openLabel && !im?.label?.confirmedAt);
  const [auto] = useState(() =>
    !markProblem &&
    !openLabel &&
    im &&
    p &&
    w &&
    me?.role === 'doctor' &&
    im.areaCm2 === null &&
    labelState(im) === 'unlabeled' &&
    !hasOverlay(im) &&
    im.status !== 'excluded' &&
    (!im.frameFit || im.frameFit === 'within')
      ? editDefaults(data.images, im)
      : null,
  );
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
  const [labelFooter, setLabelFooter] = useState<LabelFooter | null>(null);
  const onLabelDirty = useCallback((v: boolean) => setLabelDirty(v), []);
  const [editing, setEditing] = useState(!!auto || !!retry);
  const [focusField, setFocusField] = useState(false);
  const [mode, setMode] = useState<Mode>('area');
  const [areaText, setAreaText] = useState(retry?.areaText ?? auto?.areaText ?? '');
  const [unit, setUnit] = useState<AreaUnit>('cm2');
  const [fullName, setFullName] = useState(auto?.fullName ?? '');
  const [method, setMethod] = useState(retry?.method || (auto?.method ?? ''));
  // PP-11: nguồn của giá trị điền sẵn; null khi bác sĩ tự gõ hoặc ảnh đã có phương pháp riêng.
  const [methodFrom, setMethodFrom] = useState<{ imageId: string; captureDate: string } | null>(
    auto?.methodFrom ?? null,
  );
  const [justSaved, setJustSaved] = useState(false);
  // P1-06c: số cũ khi lần lưu vừa rồi là thay số (null nếu là lần đo đầu).
  const [replacedFrom, setReplacedFrom] = useState<number | null>(null);
  // P1-07c: bác sĩ chọn "Khác (ghi rõ)" khi ô còn trống.
  const [otherMethod, setOtherMethod] = useState(false);
  const saving = useRef(false);
  const [retakeNote, setRetakeNote] = useState('');
  const [excludeReason, setExcludeReason] = useState('');
  // Mở từ menu ba chấm: ô lý do yêu cầu chụp lại, hoặc ô lý do không sử dụng ảnh.
  const [asking, setAsking] = useState<'retake' | 'exclude' | null>(null);
  // P0 SV-05: giá trị lúc mở biểu mẫu đo; khác thì rời màn phải hỏi. Không tự lưu.
  const [editStart, setEditStart] = useState(() =>
    JSON.stringify({ areaText: auto?.areaText ?? '', method: auto?.method ?? '', fullName: auto?.fullName ?? '' }),
  );
  const dirty =
    (editing && JSON.stringify({ areaText, method, fullName }) !== editStart) ||
    !!retakeNote.trim() ||
    !!excludeReason.trim() ||
    labelDirty;
  useDiscardGuard(dirty);

  if (!im || !p || !w) return <NoAccess notFound />;
  const openLabeling = () => {
    startLabeling(im);
    setOpenEditor(true);
    requestAnimationFrame(() => goToLabel());
  };
  if (!canView) return <NoAccess />;
  // FR14, UR18: bệnh nhân chỉ mở được ảnh bác sĩ phụ trách đã duyệt cho xem, kể cả khi vào bằng đường dẫn trực tiếp.
  if (me?.role === 'patient' && !patientCanSeeImage(im)) return <NoAccess notFound />;
  // Bệnh nhân xem ảnh trong hồ sơ vết thương: cùng trình xem, không có thông số chụp và tên tệp.
  if (me?.role === 'patient')
    return <Redirect href={{ pathname: '/wounds/[id]', params: { id: w.id, the: 'anh', anh: im.id } }} />;
  const isDoctor = me?.role === 'doctor';
  const faces = faceAreas(
    im.captureSetId
      ? data.images.filter((i) => i.captureSetId === im.captureSetId).map((i) => i.capture)
      : [im.capture],
  );
  const partialPhoto = !!im.frameFit && im.frameFit !== 'within';
  // Đã hiện diện tích theo tem thì không kèm chip "Chưa có nhãn diện tích".
  const stampShown =
    !!im.stampReview &&
    im.status !== 'excluded' &&
    !im.stamp?.invalidatedAt &&
    im.stampEstimate?.areaCm2 === im.stampReview.areaCm2;
  // Giai đoạn B (CN1 H9): bác sĩ khác xem ảnh và nhãn, không sửa. Sửa cần bác sĩ phụ trách và hồ sơ chưa lưu trữ.
  const canEditImg = isDoctor && !markProblem && p.doctorId === me?.id && !p.archivedAt;
  const woundName = isDoctor ? doctorWoundName(w, data) : w.code;
  // Chỉ cho sửa phần tên từ mã ảnh. Hai mã nội bộ được ghép lại trước khi kiểm tra.
  const prefix = `${p.code}_${w.code}_`;
  const imageName = (name: string) => {
    const start = name.lastIndexOf('_' + im.id);
    return start < 0 ? im.id : name.slice(start + 1);
  };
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
      const r = checkFullFilename(prefix + fullName.trim(), expected);
      if (r.ok) {
        newArea = r.area;
        needsZero = r.needsZeroConfirm;
        preview = buildFilename(p.code, w.code, im.id, r.area, im.ext);
      } else error = fullName.trim().startsWith(im.id + '_') ? r.error : `Giữ nguyên mã ảnh ${im.id} ở đầu tên.`;
    }
  }

  // Cảnh báo khi diện tích mới bất thường so với ngưỡng hoặc lần đo trước của cùng vết thương.
  const warning = editing && newArea !== null ? areaWarning(newArea, previousArea(data.images, im)) : null;

  const startEdit = (m: Mode = 'area') => {
    const d = editDefaults(data.images, im);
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
      await labelImage(
        im.id,
        newArea,
        method.trim() || undefined,
        unit === 'mm2' ? `Nhập ${areaText} mm², quy đổi sang cm²` : undefined,
      );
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
    if (im.capture && !method.trim()) {
      notify('Thiếu phương pháp đo', 'Hãy ghi cách đo trước khi lưu.');
      return;
    }
    if (needsZero) {
      confirm(
        'Lưu diện tích bằng 0?',
        'Chỉ lưu 0 khi đã đo và diện tích đúng bằng 0. Nếu chưa đo, hãy để trống.',
        doSave,
        'Lưu giá trị 0',
      );
      return;
    }
    if (warning) {
      confirm('Lưu diện tích này?', warning, doSave, 'Vẫn lưu', 'Sửa lại');
      return;
    }
    doSave();
  };

  const arArea = im.capture?.automaticMeasurement.areaCm2 ?? null;

  // UX-17: hàng đợi ảnh chưa đo của bác sĩ, cùng bộ lọc và thứ tự với B12 (mới chụp trước). Chỉ để mở ảnh kế tiếp.
  const myPatients = new Set(data.patients.filter((x) => x.doctorId === me?.id && !x.archivedAt).map((x) => x.id));
  const queue = data.images
    .filter(
      (x) =>
        myPatients.has(x.patientId) &&
        x.status === 'unlabeled' &&
        stampArea(x) === null &&
        x.id !== im.id &&
        !markSourceProblem(data, x.id),
    )
    .sort((a, b) => b.captureDate.localeCompare(a.captureDate));
  const next = queue[0];
  const nextP = patient(next?.patientId);
  const nextW = wound(next?.woundId);

  // CR-01: chờ ghi bộ nhớ xong mới coi là đã đổi; lỗi ghi thì báo, dữ liệu trên màn giữ nguyên.
  const persist = (op: () => Promise<void>, after?: () => void) => {
    op().then(
      () => after?.(),
      (e: unknown) => notify('Chưa lưu được', e instanceof Error ? e.message : String(e)),
    );
  };

  const exclude = () => {
    const reason = excludeReason.trim();
    if (!reason) return;
    // R-06: "Loại" có hộp xác nhận; ô lý do vẫn bắt buộc như trước.
    // Giai đoạn B (CN2 A5): "Không sử dụng" giữ ảnh, không tính cho phác đồ, biểu đồ và tập huấn luyện. Có thể dùng lại sau.
    confirmDanger(
      'Đánh dấu Không sử dụng?',
      `Ảnh vẫn được giữ nhưng không tính vào ${features.plan ? 'phác đồ, ' : ''}biểu đồ và tập huấn luyện. Có thể dùng lại sau.\nLý do: ${reason}.`,
      () => {
        persist(
          () => setExcluded(im.id, reason),
          () => {
            setExcludeReason('');
            setAsking(null);
          },
        );
      },
      'Không sử dụng',
    );
  };

  const aiBlock =
    isDoctor && (im.capture?.wound || arArea !== null) ? <AiBlock wound={im.capture?.wound} arArea={arArea} /> : null;

  // P0 DS-02: người nhập và thời điểm của số bác sĩ hiện tại, chỉ lấy từ dữ liệu đã lưu; không có thì nói không có.
  // P1-07b: cùng quy tắc, chuyển sang hàm dùng chung với B08.
  const enteredBy = measurementSource(im);
  const enteredText = enteredBy
    ? `${account(enteredBy.by)?.name ?? 'Tài khoản không còn trong danh sách'}${enteredBy.at ? ` lúc ${fmtDateTime(enteredBy.at)}` : ''}`
    : 'Chưa có thông tin người nhập';
  // P0 SV-03: số mới sẽ thay số đã có.
  const replacing = editing && im.areaCm2 !== null && newArea !== null && newArea !== im.areaCm2;
  const patientChanged = !!fromPatient && fromPatient !== im.patientId;
  // P1-06a: lần đo trước của cùng vết (cùng cách chọn với cảnh báo bất thường), chỉ đọc; ô số không điền sẵn.
  const prevImg = previousMeasuredImage(data.images, im);
  const prevSrc = prevImg ? measurementSource(prevImg) : null;
  const prevText = prevImg
    ? [
        `${formatAreaDisplay(prevImg.areaCm2)}`,
        `chụp ${prevImg.capture?.sourceDateKnown === false ? 'chưa rõ ngày' : fmtDate(prevImg.captureDate)}`,
        prevImg.measureMethod?.trim() || 'chưa ghi phương pháp',
        prevSrc ? (account(prevSrc.by)?.name ?? 'tài khoản không còn') : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : null;
  const markRatio = im.capture?.width && im.capture?.height ? im.capture.width / im.capture.height : undefined;
  // P1-07c: lựa chọn phương pháp dẫn xuất từ chữ trong ô; giá trị cũ ngoài danh sách hiện là "Khác" và giữ nguyên chữ.
  const methodChoice = (MEASURE_METHODS as readonly string[]).includes(method.trim())
    ? method.trim()
    : method.trim() || otherMethod
      ? 'khac'
      : '';

  // Giai đoạn 3 giao diện theo tác vụ (QĐ-TB-2 theo khuyến nghị A): khi bác sĩ đang nhập hoặc sửa số đo, màn chuyển sang chế độ đo.
  // Ẩn tạm (không xóa) liên kết điều hướng và các mục phụ; nút Hủy, Lưu ở chân màn. Không đổi cách kiểm, cách lưu hay hàng đợi.
  const measuring = canEditImg && editing;
  // Ảnh trong bộ thì duyệt trong bộ, ảnh lẻ thì duyệt các ảnh của cùng vết.
  const captureSet = im.captureSetId
    ? data.captureSets?.find(
        (x) => x.id === im.captureSetId && x.patientId === p.id && x.woundId === w.id && x.imageIds.includes(im.id),
      )
    : undefined;
  const inSet = captureSet ? setImages(data, captureSet).map((x) => x.image) : [];
  const members = inSet.some((x) => x.id === im.id)
    ? inSet
    : imagesOf(w.id)
        .filter((x) => x.patientId === p.id)
        .sort((a, b) => a.captureDate.localeCompare(b.captureDate) || a.id.localeCompare(b.id));
  const place = isDoctor ? woundName : woundShortName(w);
  const menu = measuring
    ? []
    : [
        {
          label: 'Mở hồ sơ vết thương',
          icon: 'bandage-outline' as const,
          testID: 'menu-mo-vet',
          onPress: () => router.push(`/wounds/${w.id}`),
        },
        ...(canEditImg && !partialPhoto && im.areaCm2 !== null
          ? [
              {
                label: 'Sửa số đo',
                icon: 'keypad-outline' as const,
                testID: 'menu-sua-so-do',
                disabledReason: labelDirty ? 'Lưu nháp nhãn trước khi sửa số đo.' : undefined,
                onPress: () => startEdit('area'),
              },
            ]
          : []),
        ...(canEditImg && !im.retakeRequested
          ? [
              {
                label: 'Yêu cầu chụp lại',
                icon: 'camera-outline' as const,
                testID: 'menu-chup-lai',
                onPress: () => setAsking('retake'),
              },
            ]
          : []),
        ...(canEditImg && im.status !== 'excluded'
          ? [
              {
                label: 'Không sử dụng ảnh',
                icon: 'remove-circle-outline' as const,
                testID: 'menu-khong-dung',
                danger: true,
                onPress: () => setAsking('exclude'),
              },
            ]
          : []),
      ];
  const confirmedLabel = !!im.label?.confirmedAt;
  const compare = (
    <Button
      label="So sánh"
      variant="secondary"
      accessibilityLabel={`So sánh ảnh này với ảnh khác của ${woundName}`}
      onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, sau: im.id } })}
    />
  );
  // Số đo của ảnh, một dòng số và một dòng nguồn. Người nhập, ngày nhập nằm ở "Thông tin chụp và lịch sử sửa".
  const headline = partialPhoto
    ? im.independentArea
      ? {
          value: formatAreaDisplay(im.independentArea.areaCm2),
          source: `Bác sĩ đo độc lập, ${im.independentArea.method}`,
        }
      : null
    : stampShown && im.stampReview
      ? { value: formatAreaDisplay(im.stampReview.areaCm2), source: STAMP_REVIEWED_LABEL }
      : im.areaCm2 !== null
        ? {
            value: formatAreaDisplay(im.areaCm2),
            source: im.measureMethod
              ? `Bác sĩ đo, ${im.measureMethod.charAt(0).toLocaleLowerCase('vi')}${im.measureMethod.slice(1)}`
              : 'Bác sĩ đo, chưa ghi phương pháp',
          }
        : null;
  return (
    <Screen
      scrollRef={scrollRef}
      header={
        <Header
          help="photo"
          back
          title={measuring ? 'Đo ảnh' : place}
          titleLabel={measuring ? undefined : `Chi tiết ảnh, ${place}`}
          rightInline
          right={
            menu.length > 0 ? (
              <MoreMenu title="Ảnh này" label="Thao tác khác với ảnh này" testID="menu-anh" items={menu} />
            ) : undefined
          }
          identity={{ patient: p, wound: w.code, location: measuring ? place : undefined }}
        />
      }
      footer={
        measuring ? (
          <BottomActionBar>
            <Button label="Hủy" variant="secondary" onPress={() => setEditing(false)} />
            <Button
              label={replacing ? 'Lưu số mới' : 'Lưu diện tích'}
              icon="save-outline"
              disabled={!preview}
              onPress={save}
            />
          </BottomActionBar>
        ) : !isDoctor ? undefined : openEditor ? (
          labelFooter && (
            <View style={{ gap: space.s }}>
              {!!labelFooter.reason && <Muted>{labelFooter.reason}</Muted>}
              <BottomActionBar>
                {!labelFooter.first && <Button label="Quay lại" variant="secondary" onPress={labelFooter.onBack} />}
                <Button
                  label={labelFooter.label}
                  icon={labelFooter.last ? 'checkmark-done-outline' : undefined}
                  disabled={labelFooter.disabled}
                  loading={labelFooter.loading}
                  onPress={labelFooter.onNext}
                />
              </BottomActionBar>
            </View>
          )
        ) : canEditImg && im.status !== 'excluded' ? (
          <BottomActionBar>
            {compare}
            <Button
              label={labelActionText(im)}
              variant={confirmedLabel ? 'secondary' : 'primary'}
              onPress={openLabeling}
            />
          </BottomActionBar>
        ) : (
          compare
        )
      }
    >
      {patientChanged && (
        <Notice tone="amber" icon="swap-horizontal">
          Đã chuyển sang bệnh nhân khác
        </Notice>
      )}
      {/* Nhãn nguồn riêng cho ảnh ngoài lượt khám: bệnh nhân gửi từ nhà, ảnh cũ chưa xác định lượt. */}
      {im.source === 'patient' ? (
        <View testID="nguon-anh" style={{ alignSelf: 'flex-start' }}>
          <Chip label="Ảnh bệnh nhân chụp tại nhà" tone="gray" icon="home-outline" />
        </View>
      ) : !im.visitId &&
        woundLooseImages(im.woundId, imagesOf(im.woundId), data.evaluations, data.visits ?? []).unassigned.some(
          (x) => x.id === im.id,
        ) ? (
        <View testID="nguon-anh" style={{ alignSelf: 'flex-start' }}>
          <Chip label="Ảnh cũ · chưa rõ thời điểm" tone="gray" icon="help-circle-outline" />
        </View>
      ) : null}
      {isDoctor && markProblem ? <Notice tone="gray">{markProblem}</Notice> : null}
      {retry && measuring && (
        <Notice icon="alert-circle-outline">{`Ảnh đã lưu nhưng số đo chưa lưu${retry.error ? `: ${retry.error}` : '.'} Kiểm tra lại số đo và phương pháp đo bên dưới rồi chọn “Lưu diện tích”.`}</Notice>
      )}
      {measuring ? (
        <PhotoPreview
          source={source}
          title="Ảnh vết thương"
          label="Phóng to ảnh vết thương"
          testID="xem-anh-chi-tiet"
        />
      ) : (
        <PhotoGallery
          context="album"
          detached
          withLabels
          initialOverlay
          caption={
            im.capture?.sourceDateKnown === false
              ? 'Ngày chụp chưa rõ'
              : `Chụp ${im.capturedAt || im.capture?.capturedAt ? fmtDateTime(im.capturedAt || im.capture!.capturedAt!) : fmtDate(im.captureDate)}`
          }
          images={members}
          selected={im}
          representative={captureSet?.representativeImageId}
          replaced={captureSet?.status === 'replaced'}
          title={`${patientTitle(p)} · ${woundName}`}
          select={(next) => {
            if (next !== im.id) router.replace({ pathname: '/images/[id]', params: { id: next } });
          }}
        />
      )}
      {!measuring && captureSet?.status === 'replaced' && (
        <View style={{ alignSelf: 'flex-start' }}>
          <Chip label="Bộ ảnh đã được thay thế" tone="gray" />
        </View>
      )}
      {im.source === 'demo' && im.demoAsset && im.demoAsset > 6 ? (
        <Text selectable style={{ color: C.textSoft, fontSize: T.small }}>
          {`Md Masudul Islam · Mendeley Data V3 · CC BY 4.0\nhttps://doi.org/10.17632/hsj38fwnvr.3`}
        </Text>
      ) : null}
      {!measuring && (
        <View testID="so-do-anh" style={{ gap: space.xxs }}>
          {headline ? (
            <View
              testID={partialPhoto ? 'so-do-doc-lap' : undefined}
              accessible
              accessibilityLabel={`${partialPhoto || stampShown ? 'Diện tích' : 'Diện tích bác sĩ đo'} ${headline.value}. ${headline.source}`}
              style={{ gap: space.xxs }}
            >
              <Text
                style={[
                  { color: C.navy, fontWeight: '700', fontSize: T.clinical, lineHeight: T.clinical + 6 },
                  numeric,
                ]}
              >
                {headline.value}
              </Text>
              <Text style={{ color: C.textBody, fontSize: T.small }}>{headline.source}</Text>
              {partialPhoto ? <Muted>Số đo toàn vết, không tính từ ảnh một phần này.</Muted> : null}
            </View>
          ) : (
            im.capture?.framing?.mode !== 'planes' && (
              <Text style={{ color: C.textBody }}>
                {partialPhoto
                  ? (photoMeasureText(im.frameFit) ?? 'Ảnh một phần, không dùng để đo diện tích toàn vết.')
                  : im.status === 'excluded'
                    ? 'Ảnh không sử dụng.'
                    : 'Chưa có diện tích.'}
              </Text>
            )
          )}
          {im.capture?.framing?.mode === 'planes' && im.status !== 'excluded' && (
            <>
              {faces.areas.map((area, k) => (
                <InfoRow
                  key={k}
                  label={`Diện tích mặt ${k + 1}`}
                  value={area ? `${formatAreaDisplay(area.areaCm2)} · ${STAMP_REVIEWED_LABEL}` : 'Không đo'}
                />
              ))}
              {faces.total !== null && (
                <InfoRow label="Tổng hai mặt" value={`${formatAreaDisplay(faces.total)} · ${STAMP_REVIEWED_LABEL}`} />
              )}
            </>
          )}
          {canEditImg && !partialPhoto && im.areaCm2 === null && im.status !== 'excluded' && (
            <View style={{ paddingTop: space.s }}>
              <Button
                label="Nhập diện tích bác sĩ đã đo"
                icon="keypad-outline"
                variant="secondary"
                disabled={labelDirty}
                reason="Lưu nháp nhãn trước khi nhập số đo."
                onPress={() => startEdit('area')}
              />
            </View>
          )}
        </View>
      )}
      {justSaved && im.areaCm2 !== null && (
        <Notice tone="green" icon="checkmark-circle-outline">
          {replacedFrom !== null
            ? `Đã thay ${formatAreaDisplay(replacedFrom)} bằng ${formatAreaDisplay(im.areaCm2)}.`
            : `Đã lưu diện tích ${formatAreaDisplay(im.areaCm2)}.`}
        </Notice>
      )}
      {/* UX-17: vừa lưu số thì mở thẳng ảnh chưa đo kế tiếp, không phải về Trang chủ. Ảnh kế tiếp có biểu mẫu trống riêng. */}
      {canEditImg &&
        justSaved &&
        (next && nextP && nextW ? (
          <View style={{ gap: space.xs }}>
            <Button
              label={
                next.patientId !== im.patientId
                  ? `Ảnh chưa đo tiếp theo, bệnh nhân khác (${queue.length})`
                  : `Ảnh chưa đo tiếp theo (${queue.length})`
              }
              icon="arrow-forward"
              variant="secondary"
              onPress={() =>
                router.replace({ pathname: '/images/[id]', params: { id: next.id, tuBenhNhan: im.patientId } })
              }
            />
            <Muted>{`Tiếp theo: ${patientTitle(nextP)} · ${doctorWoundName(nextW, data)}`}</Muted>
          </View>
        ) : (
          <Muted>Không còn ảnh chưa đo.</Muted>
        ))}
      {canEditImg && !measuring && (im.retakeRequested || im.status === 'excluded' || asking) && (
        <View
          onLayout={(e) => {
            if (asking) scrollRef.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 8), animated: true });
          }}
        >
          <Card testID="chup-lai-khong-dung">
            {im.retakeRequested ? (
              <>
                <Text style={{ color: C.text, fontWeight: '600' }}>Đã yêu cầu chụp lại</Text>
                <Muted>{im.retakeRequested}</Muted>
                <Button
                  label="Hủy yêu cầu chụp lại"
                  variant="ghost"
                  onPress={() => persist(() => requestRetake(im.id, null))}
                />
              </>
            ) : (
              asking === 'retake' && (
                <>
                  <Field
                    label="Yêu cầu chụp lại"
                    value={retakeNote}
                    onChangeText={setRetakeNote}
                    placeholder="Ảnh mờ / sai vị trí / thiếu sáng…"
                  />
                  <Button
                    label="Lưu yêu cầu chụp lại"
                    icon="refresh"
                    variant="secondary"
                    disabled={!retakeNote.trim()}
                    onPress={() =>
                      persist(
                        () => requestRetake(im.id, retakeNote.trim()),
                        () => {
                          setRetakeNote('');
                          setAsking(null);
                          success(
                            'Đã lưu yêu cầu',
                            'Yêu cầu hiện ở “Trang chủ” của bệnh nhân, chỉ trên điện thoại này.',
                          );
                        },
                      )
                    }
                  />
                  <TextLink
                    label="Hủy"
                    onPress={() => {
                      setRetakeNote('');
                      setAsking(null);
                    }}
                  />
                </>
              )
            )}
            {im.status === 'excluded' ? (
              <>
                <Text style={{ color: C.text, fontWeight: '600' }}>Ảnh không sử dụng</Text>
                {im.excludeReason ? <Muted>{im.excludeReason}</Muted> : null}
                <Button
                  label="Dùng lại ảnh này"
                  variant="secondary"
                  icon="return-up-back"
                  onPress={() => persist(() => setExcluded(im.id, null))}
                />
              </>
            ) : (
              asking === 'exclude' && (
                <>
                  <Field
                    label="Lý do không sử dụng"
                    value={excludeReason}
                    onChangeText={setExcludeReason}
                    placeholder="Ví dụ: chụp nhầm vết, ảnh chứa nhiều vết thương"
                  />
                  <Button
                    label="Không sử dụng ảnh này"
                    variant="danger"
                    icon="remove-circle-outline"
                    disabled={!excludeReason.trim()}
                    onPress={exclude}
                  />
                  <TextLink
                    label="Hủy"
                    onPress={() => {
                      setExcludeReason('');
                      setAsking(null);
                    }}
                  />
                </>
              )
            )}
          </Card>
        </View>
      )}
      {/* Giai đoạn B (CN2): gán nhãn theo ảnh. Ẩn khi đang đo diện tích; bác sĩ khác xem, không sửa. */}
      {isDoctor && !measuring && (
        <View
          onLayout={(e) => {
            labelY.current = e.nativeEvent.layout.y;
            if (openLabel && !scrolledToLabel.current) {
              scrolledToLabel.current = true;
              setTimeout(() => goToLabel(), 300);
            }
          }}
        >
          <Card testID="khoi-nhan-anh">
            <ImageLabelCard
              im={im}
              patient={p}
              canEdit={canEditImg}
              onDirty={onLabelDirty}
              onFooter={setLabelFooter}
              editing={openEditor}
              onEditing={setOpenEditor}
              onStepChange={() => requestAnimationFrame(() => goToLabel())}
              onEditArea={canEditImg && !partialPhoto ? () => startEdit() : undefined}
              onRetake={(reason) =>
                confirm(
                  'Yêu cầu chụp lại?',
                  `Yêu cầu sẽ hiện ở “Trang chủ” của bệnh nhân, chỉ trên điện thoại này.${reason ? `\nLý do: ${reason}.` : ''}`,
                  () => persist(() => requestRetake(im.id, `Ảnh không đạt${reason ? `: ${reason}` : ''}`)),
                  'Lưu yêu cầu',
                )
              }
            />
          </Card>
        </View>
      )}

      {/* Biểu mẫu đo, chỉ hiện khi đang nhập hoặc sửa số đo; gợi ý AI ngay dưới ô nhập (R-06). */}
      {measuring && (
        <View style={{ gap: space.m }}>
          <Text accessibilityRole="header" style={{ fontSize: T.cardTitle, fontWeight: '700', color: C.text }}>
            {mode === 'full' ? 'Sửa phần tên ảnh' : im.areaCm2 === null ? 'Nhập diện tích bác sĩ đã đo' : 'Sửa số đo'}
          </Text>
          {/* Giai đoạn 3: trạng thái rõ ràng; số chỉ thành số đo của ảnh khi bấm Lưu ở chân màn. */}
          <View style={{ flexDirection: 'row' }}>
            <Chip label="Đang nhập, chưa lưu" tone="amber" icon="create-outline" />
          </View>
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
              <Segmented<AreaUnit>
                value={unit}
                onChange={setUnit}
                options={[
                  { value: 'cm2', label: 'cm²' },
                  { value: 'mm2', label: 'mm²' },
                ]}
              />
              {/* P1-06a: số lần trước chỉ để đối chiếu, không điền vào ô, không có nút chép. */}
              {prevText ? (
                <Muted>{`Lần đo trước của ${woundName}: ${prevText}`}</Muted>
              ) : (
                <Muted>{`Chưa có lần đo trước của ${woundName}.`}</Muted>
              )}
              {aiBlock}
              {/* Lối "Sửa phần tên ảnh" vốn nằm trong mục kỹ thuật (đang ẩn khi đo), đưa vào đây để vẫn dùng được. */}
              <TextLink label="Sửa phần tên ảnh" onPress={() => setMode('full')} />
            </>
          ) : (
            <>
              <Field
                label="Phần tên ảnh"
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="none"
                autoCorrect={false}
                autoFocus
                error={error}
                hint="Chỉ sửa phần số sau area_. Giữ nguyên mã và đuôi tệp."
              />
              <TextLink label="Quay về nhập diện tích" onPress={() => setMode('area')} />
            </>
          )}
          {/* P1-07c (QĐ-P1-3 A): cùng hai lựa chọn với B10 cộng "Khác (ghi rõ)"; ô chữ bên dưới vẫn là giá trị được lưu. */}
          <Text style={{ color: C.text, fontWeight: '600' }}>Cách bác sĩ đã đo</Text>
          <Choices<string>
            value={methodChoice}
            onChange={(v) => {
              if (v === 'khac') {
                setOtherMethod(true);
                if ((MEASURE_METHODS as readonly string[]).includes(method.trim())) setMethod('');
              } else {
                setOtherMethod(false);
                setMethod(v);
              }
              setMethodFrom(null);
            }}
            options={[
              ...MEASURE_METHODS.map((m) => ({
                value: m,
                label: m === 'Thước đo trên vết thương' ? 'Thước đo' : m === 'Phần mềm đo trên ảnh' ? 'Phần mềm' : m,
                a11y: m,
              })),
              { value: 'khac', label: 'Khác', a11y: 'Khác (ghi rõ)' },
            ]}
          />
          <Field
            label="Phương pháp đo"
            optional={!im.capture}
            hint={
              methodFrom
                ? `Điền sẵn theo lần đo trước (${fmtDate(methodFrom.captureDate)})`
                : im.capture
                  ? undefined
                  : 'Nên ghi để so sánh được giữa các lần đo.'
            }
            value={method}
            onChangeText={(v) => {
              setMethod(v);
              setMethodFrom(null);
            }}
            placeholder="Ví dụ: thước giấy kẻ ô, phần mềm đo trên máy tính…"
          />
          <View style={{ gap: space.xs }}>
            {preview && (
              <Disclosure title="Xem trước phần tên ảnh" initiallyOpen={mode === 'full'}>
                <Text
                  selectable
                  style={{
                    fontFamily: MONO,
                    fontSize: T.small,
                    color: C.green,
                    backgroundColor: C.greenSoft,
                    padding: space.s,
                    borderRadius: radius.m,
                  }}
                >
                  {imageName(preview)}
                </Text>
              </Disclosure>
            )}
            {preview && newArea !== null && <Muted>Diện tích lưu trong hồ sơ: {formatAreaDisplay(newArea)}</Muted>}
            {warning && (
              <Text accessibilityLiveRegion="polite" style={{ color: C.amber, fontSize: T.small, fontWeight: '600' }}>
                {warning}
              </Text>
            )}
            {replacing && (
              <Text accessibilityLiveRegion="polite" style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>
                {`Số hiện tại ${formatAreaDisplay(im.areaCm2)}${enteredBy?.at ? ` (nhập ${fmtDate(enteredBy.at)})` : ''} sẽ được thay bằng ${formatAreaDisplay(newArea)}. Số cũ vẫn ở Lịch sử sửa diện tích.`}
              </Text>
            )}
          </View>
          {/* Hủy, Lưu chuyển xuống chân màn (giai đoạn 3); lý do nút Lưu đang khóa hiện ở đây. */}
          {!preview ? <Muted>Nhập diện tích để lưu.</Muted> : null}
          {im.areaCm2 !== null && (
            <Pressable
              accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: 'center' }}
              onPress={() =>
                confirmDanger(
                  'Gỡ nhãn diện tích?',
                  'Ảnh trở về trạng thái “Chưa có nhãn diện tích”. Diện tích để trống, không ghi là 0.',
                  () => {
                    persist(
                      () => labelImage(im.id, null, undefined, 'Gỡ nhãn'),
                      () => {
                        setEditing(false);
                        setJustSaved(false);
                      },
                    );
                  },
                )
              }
            >
              <Text style={{ color: C.red, fontWeight: '600', textAlign: 'center' }}>Gỡ nhãn diện tích</Text>
            </Pressable>
          )}
        </View>
      )}

      {!measuring && (
        <FlatRows testID="muc-khac-cua-anh">
          {/* Đánh giá lâm sàng đã lưu gắn với ảnh (lần gần nhất, phiếu theo tiêu chí hoặc nhãn cũ), trình bày bằng cùng thành phần với
          màn Xem lại trước khi lưu, ở chế độ chỉ xem. Không đổi dữ liệu; trạng thái xác nhận nhãn ảnh vẫn ở thẻ Nhãn ảnh phía trên. */}
          {isDoctor &&
            !measuring &&
            (() => {
              // Cùng ngày thì lần lưu sau (đứng sau trong danh sách) lên trước.
              const evs = data.evaluations
                .filter((e) => (e.imageId ?? e.criteria?.imageId) === im.id && (e.labels || e.criteria))
                .reverse()
                .sort((a, b) => b.date.localeCompare(a.date));
              const ev = evs[0];
              return (
                <View style={row} testID="danh-gia-cua-anh">
                  <Disclosure
                    icon="assessment-list"
                    title="Đánh giá lâm sàng"
                    summary={
                      ev
                        ? `${ev.labels?.pwat ? `${evaluationBadge(ev.labels, undefined)} · ` : ''}${fmtDate(ev.date)} · ${account(ev.doctorId)?.name ?? 'Tài khoản không còn'}${evs.length > 1 ? ` · ${evs.length} lần` : ''}`
                        : 'Chưa có đánh giá gắn với ảnh này'
                    }
                  >
                    <View style={{ paddingBottom: space.s }}>
                      {ev?.criteria ? (
                        <View testID="ket-qua-danh-gia-anh">
                          <AssessmentReport data={data} a={ev.criteria} />
                        </View>
                      ) : ev?.labels ? (
                        <SavedAssessment labels={ev.labels} testID="ket-qua-danh-gia-anh" />
                      ) : (
                        <Muted>Chưa có đánh giá theo danh mục gắn với ảnh này. Tạo đánh giá ở mục Đánh giá.</Muted>
                      )}
                    </View>
                  </Disclosure>
                </View>
              );
            })()}
          {/* FR14, UR18: duyệt ảnh cho bệnh nhân xem, tách khỏi xác nhận nhãn nghiên cứu và đồng ý dùng ảnh cho nghiên cứu. */}
          {isDoctor && !measuring && (
            <View style={row}>
              <SwitchRow
                label="Hiện cho bệnh nhân"
                disabled={!canEditImg || im.status === 'excluded'}
                detail={
                  im.status === 'excluded'
                    ? 'Ảnh "Không sử dụng" không hiện cho bệnh nhân.'
                    : im.sharedWithPatientAt
                      ? `Đã duyệt ${fmtDateTime(im.sharedWithPatientAt)}${im.sharedWithPatientBy ? ` · ${account(im.sharedWithPatientBy)?.name ?? ''}` : ''}`
                      : 'Bệnh nhân chưa thấy ảnh này, số đo và phần so sánh.'
                }
                value={!!im.sharedWithPatientAt && im.status !== 'excluded'}
                onChange={(v) => persist(() => setImageSharedWithPatient(im.id, v))}
              />
            </View>
          )}
          {/* Phân loại khung, hướng đầu, đường đo, số đo nhập tay (khi có). Vẽ trên ảnh đúng tỉ lệ gốc nên khớp vị trí đã đặt. */}
          {im.frameFit || im.head || im.lines || im.dims || im.target || im.independentArea ? (
            <View testID="danh-dau-da-luu" style={row}>
              <Disclosure
                icon="locate-outline"
                title="Đánh dấu trên ảnh"
                summary={
                  im.frameFit
                    ? (photoKindText(im.frameFit, im.capture?.framing?.mode) ?? FRAME_FIT_LABEL[im.frameFit])
                    : undefined
                }
              >
                {im.head || im.lines || im.target ? (
                  <PhotoPreview
                    source={source}
                    ratio={markRatio}
                    label="Phóng to ảnh có đánh dấu"
                    title="Ảnh có đánh dấu"
                    layer={(ratio) => (
                      <MarksOverlay
                        ratio={ratio}
                        head={im.head}
                        lines={im.lines ?? null}
                        target={im.target?.point ?? null}
                      />
                    )}
                  />
                ) : null}
                {im.frameFit ? (
                  <InfoRow
                    label="Phân loại"
                    value={photoKindText(im.frameFit, im.capture?.framing?.mode) ?? FRAME_FIT_LABEL[im.frameFit]}
                  />
                ) : null}
                {im.independentArea ? (
                  <View>
                    <InfoRow
                      label="Bác sĩ đo độc lập"
                      value={`${formatAreaDisplay(im.independentArea.areaCm2)} · ${im.independentArea.method}`}
                    />
                    <InfoRow
                      label="Xác nhận"
                      value={`${account(im.independentArea.confirmedBy)?.name ?? 'Tài khoản không còn trong danh sách'} · ${fmtDateTime(im.independentArea.confirmedAt)}`}
                    />
                  </View>
                ) : null}
                {im.target ? <InfoRow label="Chọn vết" value={`Điểm bác sĩ chạm trong ${woundName}`} /> : null}
                <InfoRow
                  label="Hướng trên ảnh"
                  value={
                    im.head
                      ? `${HEAD_REFERENCE_LABEL[headReference(im.head)]} ${im.head.deg}°${im.head.source === 'previous_confirmed' ? ' (theo gợi ý ảnh trước)' : im.head.source === 'stamp' ? ' (suy từ tem)' : ''}`
                      : 'Chưa đặt'
                  }
                />
                {bodyView(angleName(im), im.head) ? (
                  <InfoRow label="Góc chụp theo cơ thể" value={bodyView(angleName(im), im.head)!} />
                ) : null}
                {im.dims ? (
                  <InfoRow
                    label="Dài × rộng (nhập tay)"
                    value={`${im.dims.lengthCm ?? '?'} cm × ${im.dims.widthCm ?? '?'} cm${im.dims.method ? ` · ${im.dims.method}` : ''}`}
                  />
                ) : null}
                {im.lines ? <Muted>{NO_CALIBRATION_TEXT}</Muted> : null}
              </Disclosure>
            </View>
          ) : null}
          {/* FR15, FR16, FR18: điều kiện xuất theo quy tắc chung với màn xuất của quản trị và tệp xuất thực tế.
          Liệt kê đủ lý do còn thiếu; ảnh chờ xác nhận nhãn có lối mở thẳng phần gán nhãn ngay bên dưới. */}
          {isDoctor &&
            !measuring &&
            (() => {
              const st = dataStatus(data, im);
              const reasons = exportReasons(data, im);
              return (
                <View testID="dieu-kien-xuat" style={row}>
                  <Disclosure
                    icon="flask-outline"
                    title="Dữ liệu nghiên cứu"
                    summary={DATA_STATUS_LABEL[st]}
                    initiallyOpen={features.doctorExport}
                  >
                    <View style={{ gap: space.s, paddingBottom: space.s }}>
                      {/* Lý do trùng chữ của nhãn trạng thái không lặp lại. */}
                      {reasons.length ? (
                        reasons
                          .filter((r) => EXPORT_BLOCKER_LABEL[r] !== DATA_STATUS_LABEL[st])
                          .map((r) => <Muted key={r}>{`• ${EXPORT_BLOCKER_LABEL[r]}`}</Muted>)
                      ) : (
                        <Muted>
                          {features.doctorExport
                            ? 'Ảnh có trong tệp xuất ở mục Dữ liệu.'
                            : 'Ảnh có trong tệp xuất của quản trị viên được cấp quyền dữ liệu nghiên cứu.'}
                        </Muted>
                      )}
                      {reasons.includes('awaiting_label') && canEditImg && (
                        <Button
                          label="Mở phần gán nhãn"
                          icon="pricetags-outline"
                          variant="secondary"
                          onPress={openLabeling}
                        />
                      )}
                      {!partialPhoto && (
                        <View testID="kiem-chung-anh">
                          <InfoRow
                            label="Kiểm chứng vùng khoanh"
                            value={im.verification ? VERIFICATION_LABEL[im.verification.status] : 'Chưa kiểm chứng'}
                          />
                          <InfoRow
                            label="Diện tích tham chiếu"
                            value={
                              im.verification?.referenceAreaCm2 != null
                                ? `${formatAreaDisplay(im.verification.referenceAreaCm2)} · ${im.verification.referenceMethod}`
                                : 'Không đo'
                            }
                          />
                        </View>
                      )}
                      {aiBlock}
                    </View>
                  </Disclosure>
                </View>
              );
            })()}
          {/* UX-12, UX-28: thông tin lần chụp, chất lượng ảnh, tên tệp và "Sửa phần tên ảnh" gộp một mục.
            Bỏ khỏi phần hiển thị hai dòng trùng ("Số đo tham chiếu bác sĩ", "Diện tích ước lượng AR"); trường dữ liệu giữ nguyên. */}
          <View style={row}>
            <Disclosure icon="document-text-outline" title="Thông tin chụp và lịch sử sửa">
              {im.areaCm2 !== null && !partialPhoto && (
                <>
                  <InfoRow label="Diện tích nhập bởi" value={enteredText} />
                  {im.measureMethod ? <InfoRow label="Phương pháp đo" value={im.measureMethod} /> : null}
                </>
              )}
              {stampShown && im.stampReview && (
                <>
                  {im.stampReview.secondaryCm2.map((v, i) =>
                    v ? <InfoRow key={i} label={`Tem đối chiếu ${i + 2}`} value={formatAreaDisplay(v)} /> : null,
                  )}
                  {im.stampReview.distanceCm ? (
                    <InfoRow
                      label="Khoảng cách AB"
                      value={`${im.stampReview.distanceCm.toFixed(2).replace('.', ',')} cm`}
                    />
                  ) : null}
                </>
              )}
              {isDoctor ? (
                <>
                  <InfoRow
                    label="Nguồn ảnh"
                    value={im.capture?.gate ? CAPTURE_PROFILE_LABEL[im.capture.gate.profile] : 'Ảnh cũ'}
                  />
                  <InfoRow
                    label="Thời điểm chụp"
                    value={im.capture?.capturedAt ? fmtDateTime(im.capture.capturedAt) : 'Không rõ'}
                  />
                  <InfoRow
                    label="Nhận diện"
                    value={
                      im.capture
                        ? im.capture.wound
                          ? `Có vùng khoanh (${im.capture.wound.detector})`
                          : 'Không có kết quả'
                        : 'Không có dữ liệu'
                    }
                  />
                  <InfoRow
                    label="Diện tích AI/AR"
                    value={arArea !== null ? `${formatAreaDisplay(arArea)} (chưa kiểm chứng)` : 'Không có'}
                  />
                  <InfoRow
                    label="Đánh giá gắn ảnh"
                    value={String(data.evaluations.filter((e) => e.imageId === im.id).length)}
                  />
                </>
              ) : null}
              <InfoRow label="Ngày lưu ảnh" value={fmtDate(im.uploadDate)} />
              <InfoRow
                label="Người tải"
                value={im.source === 'demo' ? 'Dữ liệu mẫu' : (account(im.uploadedBy)?.name ?? '—')}
              />
              {im.capture && (
                <>
                  <InfoRow
                    label="Cách lấy ảnh"
                    value={im.capture.imageSource === 'gallery' ? 'Thư viện ảnh' : 'Camera có hướng dẫn'}
                  />
                  <InfoRow
                    label="Cách chụp"
                    value={
                      im.capture.shutter?.trigger === 'steady_auto'
                        ? `Tự chụp sau khi giữ yên ${Math.round((im.capture.shutter.holdMs ?? 3000) / 1000)} giây`
                        : im.capture.imageSource === 'gallery'
                          ? 'Chọn ảnh có sẵn'
                          : 'Bác sĩ chụp thủ công'
                    }
                  />
                  <InfoRow
                    label="Phiên AR"
                    value={
                      im.capture.ar
                        ? (im.capture.ar.framework === 'arkit' ? 'ARKit' : 'ARCore') + ' · ổn định lúc chụp'
                        : 'Không có'
                    }
                  />
                  {im.capture.ar ? (
                    <>
                      <InfoRow
                        label="Khoảng cách tới tâm khung"
                        value={
                          im.capture.distance.valueM !== null
                            ? `${Math.round(im.capture.distance.valueM * 100)} cm (ước lượng)`
                            : 'Chưa nhận được bề mặt'
                        }
                      />
                      <InfoRow
                        label="Bản đồ chiều sâu"
                        value={
                          im.capture.ar.depth
                            ? `${im.capture.ar.depth.width}×${im.capture.ar.depth.height}`
                            : 'Không có'
                        }
                      />
                      <InfoRow label="Thông số camera, tư thế máy" value="Đã lưu" />
                    </>
                  ) : null}
                  <InfoRow
                    label="Vết thương được khoanh"
                    value={
                      im.capture.wound
                        ? `Có · ${(im.capture.wound.areaFraction * 100).toFixed(1).replace('.', ',')}% ảnh`
                        : 'Không'
                    }
                  />
                  <InfoRow
                    label="Đã kiểm tra bằng mắt"
                    value={
                      [
                        im.capture.visualReview.framing && 'Bố cục',
                        im.capture.visualReview.lighting && 'Ánh sáng',
                        im.capture.visualReview.sharpness && 'Độ nét',
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Chưa xác nhận'
                    }
                  />
                  <Muted>
                    {im.capture.ar
                      ? 'Ảnh gốc và dữ liệu AR lúc chụp được giữ nguyên. Số đo AR không thay số đo bác sĩ đã nhập.'
                      : 'Ảnh gốc được giữ nguyên. Ảnh này không có dữ liệu AR nên không tự tính được cm².'}
                  </Muted>
                  <CaptureQualityCard quality={im.capture.quality} />
                </>
              )}
              <Text style={{ color: C.textSoft, fontSize: T.caption }}>
                {isDoctor ? 'Phần tên ảnh' : 'Tên tệp hiện tại'}
              </Text>
              <Text
                selectable
                style={{
                  fontFamily: MONO,
                  fontSize: T.small,
                  color: C.text,
                  backgroundColor: C.surfaceMuted,
                  padding: space.s,
                  borderRadius: radius.m,
                }}
              >
                {isDoctor ? imageName(im.filename) : im.filename}
              </Text>
              {!isDoctor && <InfoRow label="Mã bệnh nhân" value={p.code} />}
              <InfoRow label={isDoctor ? 'Vị trí' : 'Mã vết thương'} value={woundName} />
              <InfoRow label="Mã ảnh (cố định)" value={imageCode(im.id)} />
              {canEditImg && !(editing && mode === 'full') && (
                <Button
                  label="Sửa phần tên ảnh"
                  disabled={labelDirty}
                  reason="Lưu nháp nhãn trước khi sửa tên."
                  variant="ghost"
                  icon="text-outline"
                  onPress={() => (editing ? setMode('full') : startEdit('full'))}
                />
              )}
              {isDoctor && (
                <>
                  <LabelHistory im={im} />
                  <Disclosure
                    icon="time-outline"
                    title="Lịch sử sửa diện tích"
                    summary={im.history.length === 0 ? 'Chưa có thay đổi' : `${im.history.length} thay đổi`}
                  >
                    {im.history.length === 0 && <Muted>Chưa có thay đổi.</Muted>}
                    {[...im.history].reverse().map((h, i) => (
                      <View
                        key={i}
                        style={{
                          gap: space.xxs,
                          paddingVertical: space.s,
                          borderBottomWidth: 1,
                          borderBottomColor: C.border,
                        }}
                      >
                        <Text style={{ color: C.text, fontWeight: '600', fontSize: T.small }}>
                          {fmtDateTime(h.at)} ·{' '}
                          {account(h.by)?.name ?? (features.demoData ? 'Dữ liệu mô phỏng' : 'Không rõ người sửa')}
                        </Text>
                        <Muted>
                          {formatAreaDisplay(h.fromArea)} → {formatAreaDisplay(h.toArea)}
                        </Muted>
                        <Text style={{ fontFamily: MONO, fontSize: T.caption, color: C.textFaint }}>
                          {imageName(h.toName)}
                        </Text>
                        {h.note ? <Muted>{h.note}</Muted> : null}
                      </View>
                    ))}
                  </Disclosure>
                </>
              )}
            </Disclosure>
          </View>
        </FlatRows>
      )}
    </Screen>
  );
}

// Gợi ý của AI nằm trong thẻ diện tích, nền xám riêng, luôn ghi nguồn và "chưa kiểm chứng" (V06, R-06).
// Chỉ hiển thị: không điền vào ô, không ghi đè số đo (QĐ-1).
function AiBlock({
  wound,
  arArea,
}: {
  wound:
    | {
        detector: string;
        modelVersion?: string;
        confidence?: number | null;
        areaCm2?: number | null;
        areaFraction: number;
      }
    | undefined;
  arArea: number | null;
}) {
  const box = { gap: space.s, backgroundColor: C.surfaceMuted, borderRadius: radius.m, padding: space.s } as const;
  if (!wound) {
    return (
      <View
        style={box}
        accessible
        accessibilityLabel={`Gợi ý của AI. Ước lượng AR ${formatAreaDisplay(arArea)}, chưa kiểm chứng.`}
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
          <StatusChip status={SOURCE.ai} label={SOURCE.ai.label} />
        </View>
        {arArea !== null && (
          <InfoRow label="Ước lượng AR (tham khảo)" value={`${formatAreaDisplay(arArea)} (chưa kiểm chứng)`} />
        )}
      </View>
    );
  }
  const level = aiConfidenceLevel(wound.confidence ?? null);
  const area = wound.areaCm2 ?? arArea;
  return (
    <View style={box}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <StatusChip status={SOURCE.ai} label={SOURCE.ai.label} />
        <StatusChip status={AI_CONFIDENCE[level]} label={AI_CONFIDENCE[level].label} />
      </View>
      <InfoRow
        label="Diện tích ước lượng (tham khảo)"
        value={area !== null ? `${formatAreaDisplay(area)} (chưa kiểm chứng)` : 'Không có (thiếu dữ liệu AR)'}
      />
      <InfoRow label="Vùng vết thương" value={`${(wound.areaFraction * 100).toFixed(1).replace('.', ',')}% ảnh`} />
      <InfoRow label="Mô-đun" value={wound.modelVersion ? `${wound.detector} ${wound.modelVersion}` : wound.detector} />
      <Muted>Kết quả chỉ để tham khảo. Ứng dụng không tự điền số đo.</Muted>
      <Muted>Chỉ số đo bác sĩ ghi nhận mới được dùng để theo dõi và đưa vào bộ dữ liệu.</Muted>
    </View>
  );
}

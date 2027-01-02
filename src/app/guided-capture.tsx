import { AreaMethod } from '@/components/wound/AreaMethod';
import { STAMP_AREA_LABEL, STAMP_REVIEWED_LABEL } from '@/lib/wound/areaLabel';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { FaceMeasure } from '@/components/capture/FaceMeasure';
import { CaptureTraining, DirectionPicker } from '@/components/capture/CaptureTraining';
import type { Edge } from '@/lib/capture/ghostFrame';
import { afterShot } from '@/lib/capture/cameraGate';
import { CaptureSyncLine, ServerDraftNotice } from '@/components/server/ServerDrafts';
import type { MenuItem } from '@/components/base/MoreMenu';
import { CoverageReview, WarningShown, type Coverage } from '@/components/capture/CoverageReview';
import { PreparePhoto, FramingReview, StampRetry, StampLabels } from '@/components/capture/FramingReview';
import {
  frontIndex,
  shotViews,
  suggestedPhoto,
  alternativePhoto,
  quickFrame,
  areaDifference,
  shotInstruction,
  isWhole,
  shotName,
  requiredStamps,
  MODE_NAME,
  facesPending,
  protocolProblem,
  diameter,
  otherAreas,
} from '@/lib/capture/protocol';

import { CHECK_RESERVED, usePhotoFrame } from '@/components/capture/MarkingFrame';
import { BottomTools, TopMenu } from '@/components/capture/StageMenu';
import { GuideOptions, ShutterRow, Spotlight } from '@/components/capture/Spotlight';
import { confirm, confirmDanger, notify, success } from '@/lib/dialog';
import { LEAVE_VISIT } from '@/lib/roles/inProgress';
import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { Asset } from 'expo-asset';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Platform,
  Image as RNImage,
  Pressable,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { CaptureCamera, type CapturedPhoto, type SetControls } from '@/components/capture/CaptureCamera';
import { CheckRow } from '@/components/capture/CheckRow';
import { PhotoQualitySheet, type PhotoAnswer } from '@/components/capture/PhotoQualitySheet';
import { RepresentativeStrip, ReviewActions, ShotPreview, ShotStrip } from '@/components/capture/PhotoSet';
import { SetPager } from '@/components/capture/SetPager';
import { PhotoWithOutline } from '@/components/capture/PhotoWithOutline';
import { StampPreview } from '@/components/capture/StampPreview';
import { WoundGate } from '@/components/capture/WoundGate';
import { MarkedPhoto, EndHandle } from '@/components/capture/StepMarkers';
import { StepPrompt, type PromptTone } from '@/components/capture/StepPrompt';
import {
  TissueRegionEditor,
  type TissueEditorControl,
  type TissuePhase,
} from '@/components/capture/TissueRegionEditor';
import { IssueNotice } from '@/components/wound/RecordParts';
import { OutlineEditor } from '@/components/images/OutlineEditor';
import { NoAccess, useCanManage } from '@/components/roles/Guard';
import { SurfaceContext, useInk } from '@/components/base/surface';
import { CompactTextContext, FontScaleContext, Text } from '@/components/base/Text';
import {
  BottomActionBar,
  Button,
  Card,
  Chip,
  Choices,
  Disclosure,
  Field,
  Header,
  IdentityLine,
  InfoRow,
  Muted,
  Notice,
  Screen,
  SectionTitle,
  TextLink,
  TextPill,
} from '@/components/base/ui';
import EvaluationForm, { SAVE_PHOTOS, type PendingAssessment } from '@/components/assessment/EvaluationForm';
import { captureSaveIds, previewCapture, readIndependent, withoutHalfSaved } from '@/lib/capture/captureAssessment';
import type { CaptureRecordInput } from '@/lib/capture/captureRecord';
import { useDiscardGuard } from '@/components/base/useDiscardGuard';
import {
  aiOffAfterCaptureForTest,
  getRecognizer,
  recognizeAt,
  recognizePhoto,
  TAP_ID,
  V5_ID,
  type RecognitionResult,
} from '@/lib/ai';
import { noColor } from '@/lib/capture/stampColor';
import type { StampReading } from '@/lib/capture/colorGrid';
import { readStamp, readShot } from '@/lib/capture/readStamp';
import { STAMP_DETECTOR, type StampResult } from '@/lib/capture/stampDetect';
import { movement } from '@/lib/capture/liveGuidance';
import { SQUARE_RATIO, WHOLE_RATIO } from '@/lib/capture/square';
import { stageLayout } from '@/lib/capture/stageLayout';
import { frontAdvice, shotWarnings, warningNotice, warningText } from '@/lib/capture/shotWarnings';
import { analyzeImage } from '@/lib/capture/analyzeImage';
import { distanceSource, estimateAreaCm2, HIT_SOURCE_LABEL } from '@/lib/capture/ar';

import { CAPTURE_PROFILE_LABEL, galleryGate, gateRecord } from '@/lib/capture/gate';
import { automaticMeasurement, otherRois, roiFrom } from '@/lib/capture/recognition';
import { DARK_LUMA, evaluateCandidates, unknownQuality, withStamps, type CheckedQuality } from '@/lib/capture/quality';
import { discardTempPhoto } from '@/lib/capture/tempPhoto';
import type { Framing, CaptureMetadata, CaptureQuality, DeviceCapabilities, Roi } from '@/lib/capture/types';
import { VERIFICATION_LABEL, verificationProblem } from '@/lib/capture/captureRecord';
import {
  captureSteps,
  labelEditSteps,
  photoKindText,
  photoMeasureText,
  STEP_LABEL,
  resumeMarkStep,
  staleMarks,
  suggestionFit,
  withSetReview,
  type StepName,
} from '@/lib/capture/captureSteps';
import { missingText } from '@/lib/capture/draftImages';
import {
  matchingCoverage,
  retainClinicalEntries,
  captureDraftVisit,
  addShot,
  chooseRepresentative,
  canAccessCaptureDraft,
  draftOf,
  markSourceProblem,
  draftScope,
  measureBlocker,
  newDraft,
  removeShot,
  replaceShot,
  SET_MAX,
  SET_MIN,
} from '@/lib/capture/captureSet';
import { hasWoundLocation, woundIdentity } from '@/lib/wound/woundIdentity';
import { woundLocationText, woundLocationProblem } from '@/lib/wound/woundLocation';
import { onsetText, readOnset } from '@/lib/wound/woundSites';
import {
  causeProblem,
  causeText,
  type CauseConfirmationCode,
  type CauseGroupCode,
  type CauseSubtypeCode,
  type AssessmentField,
  type LocationCode,
  type RegionCode,
  type SideCode,
  type DigitCode,
  type SurfaceCode,
  type SiteCode,
} from '@/lib/assessment/clinicalCatalog';
import { deviceWarnings, readingText, type DeviceReading } from '@/lib/equipment/deviceCheck';
import { readDevice } from '@/lib/equipment/deviceCheckRead';
import { type Segment, angleFromPoint, FRAME_FIT_LABEL, measurable, type FrameFit } from '@/lib/images/photoMarks';
import { fmtDateTime } from '@/lib/format';
import { MEASURE_METHODS } from '@/lib/measure/measureMethod';
import type { Point } from '@/lib/images/imageLabel';
import { formatAreaDisplay, parseArea } from '@/lib/naming';
import { DEMO_ASSETS } from '@/lib/seed';
import { unseenWarnings, warningKeys } from '@/lib/capture/reviewState';
import { lessonsFor, missingLessons, type Lesson } from '@/lib/capture/lessons';
import { captureTraining, todayIso, useLookups, useStore } from '@/lib/store';
import {
  polygonArea,
  regionPath,
  selfIntersects,
  regionProblems,
  sameRegions,
  TISSUE_COLOR,
  TISSUE_LABEL,
  tissueState,
  tissueSummary,
  type RegionTissue,
  type TissueRegion,
} from '@/lib/measure/tissueRegions';
import { imageSourceLine } from '@/lib/images/woundImages';
import {
  segmentCmByStamp,
  buildStampCalibration,
  FIXED_STAMP,
  FIXED_STAMP_LABEL,
  STAMP_PRESETS,
  NO_STAMP_LABEL,
  quadProblem,
  sizeProblem,
  STAMP_ESTIMATE_NOTE,
  stampEstimate,
  type NoStampReason,
  type StampCalibration,
  type StampInput,
  type StampKind,
  type StampSize,
} from '@/lib/measure/stampCalibration';
import type { CaptureSetDraft, CaptureShot, VerificationStatus, Wound, WoundImage } from '@/lib/types';
import {
  captureUI,
  FONT_SCALE,
  footerEdge,
  inkFor,
  navigation as nav,
  numeric,
  radius,
  space,
  stage,
  T,
} from '@/theme';

function estimateFor(photo: CapturedPhoto | null, found: RecognitionResult | null) {
  const hit = photo?.ar?.centerHit;
  if (!photo?.ar || !hit || !found?.found || !found.center || found.areaFraction === null) return null;
  return estimateAreaCm2({
    areaFraction: found.areaFraction,
    imageWidth: photo.width,
    imageHeight: photo.height,
    intrinsics: photo.ar.intrinsics,
    distanceM: hit.centerDistanceM,
    point: found.center,
    planeNormal: hit.planeNormal,
    cameraForward: photo.ar.cameraForward,
  });
}

type DraftOutline = { points: Point[]; source: 'ai_edited' | 'seeded' | 'manual'; start: Point[] | null };
type Decision = 'set' | 'skipped' | null;

/** Trạng thái các bước của luồng gán nhãn ảnh đã có, nạp từ ảnh (hoặc từ bản nháp làm dở). */
type ReturnStep = 'verify' | 'review';
type FitMarks = Pick<
  EditSeed,
  | 'target'
  | 'targetVersion'
  | 'targetSkipped'
  | 'head'
  | 'headDecision'
  | 'outline'
  | 'outlineFor'
  | 'verify'
  | 'areaText'
  | 'method'
  | 'indep'
  | 'regions'
  | 'tissueDone'
>;
type FitDrafts = Partial<Record<'within' | 'beyond', FitMarks>>;
interface EditSeed {
  /** Bác sĩ trả lời ảnh đo đạt hay chưa. Gắn với ảnh đo nên mất khi thay ảnh. */
  photoAnswer?: PhotoAnswer;
  unavailableReason?: string;
  noMeasure?: boolean;
  approved?: boolean;
  ab?: Segment;
  revisedFrame?: Framing;
  fitDrafts?: FitDrafts;
  returnTo?: ReturnStep | null;
  step?: StepName;
  targetVersion?: number;
  candidateIndex?: number;
  drawing?: { before: DraftOutline | null };
  manual?: { areaText: string; method: string; confirmed: boolean; error: string };
  frameFit: FrameFit | null;
  partialKept: boolean;
  partialMarking: boolean;
  targetSkipped: boolean;
  target: Point | null;
  head: { deg: number; source: 'doctor' | 'previous_confirmed' } | null;
  headDecision: Decision;
  outline: DraftOutline | null;
  outlineFor: number | null;
  verify: VerificationStatus | '';
  areaText: string;
  method: string;
  indep: { areaCm2: number; method: string } | null;
  reason?: string | null;
  working?: TissueRegion | null;
  regions: TissueRegion[];
  tissueDone: boolean;
  /** Bước Hiệu chuẩn. stampDecision null: chưa quyết định; 'stamp': đã xác nhận tem; 'none': không có tem hoặc không dùng được. */
  stampDetector?: string;
  stampCorners: Point[];
  stampSize: StampSizeDraft;
  stampDecision: 'stamp' | 'none' | null;
  stampReason: NoStampReason | null;
}
const numText = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v).replace('.', ','));
/**
 * Ảnh chụp trong buồng chụp đã có loại vết. Ảnh cũ hoặc ảnh bệnh nhân gửi thì không: coi là thấy trọn vết,
 * bác sĩ đổi trong nút ba chấm nếu ảnh chỉ thấy một phần.
 */
const defaultFit = (im?: WoundImage): FrameFit | null => (!im || im.capture?.framing ? null : 'within');
function seedFromImage(im: WoundImage): EditSeed {
  const fit = im.frameFit ?? null;
  const marked = !!im.frameFit; // ảnh đã qua luồng đánh dấu: bước không có dấu là đã bỏ qua
  const o = im.label?.outline && im.label.outline.length >= 3 ? im.label.outline : null;
  const v = im.verification?.status ?? '';
  return {
    frameFit: fit ?? defaultFit(im),
    partialKept: fit === 'beyond',
    partialMarking: fit === 'beyond' && (!!im.target || !!im.head),
    targetSkipped: fit === 'beyond' && !im.target,
    target: im.target ? [im.target.point[0], im.target.point[1]] : null,
    head: im.head ? { deg: im.head.deg, source: im.head.source } : null,
    headDecision: im.head ? 'set' : marked ? 'skipped' : null,
    outline: o
      ? {
          points: o.map(([x, y]) => [x, y] as Point),
          source:
            im.label?.outlineSource === 'seeded'
              ? 'seeded'
              : im.label?.outlineSource === 'manual'
                ? 'manual'
                : 'ai_edited',
          start: o,
        }
      : null,
    outlineFor: o || v === 'match' || (marked && fit === 'within') ? 0 : null,
    verify: o ? (im.label?.outlineSource !== 'seeded' && v === 'match' ? 'mismatch' : v || 'no_result') : v,
    areaText: im.areaCm2 !== null && fit !== 'beyond' ? numText(im.areaCm2) : '',
    method: im.areaCm2 !== null ? (im.measureMethod ?? '') : '',
    indep: im.independentArea ? { areaCm2: im.independentArea.areaCm2, method: im.independentArea.method } : null,
    regions: im.tissue?.regions.map((r) => ({ ...r, polygon: r.polygon.map(([x, y]) => [x, y] as Point) })) ?? [],
    tissueDone: !!im.tissue,
    ...stampSeed(im.stamp),
    stampDetector: im.stamp?.detector,
  };
}
// Giữ cấu trúc cũ để đọc nháp và ảnh đã hiệu chuẩn với tem khác.
interface StampSizeDraft {
  kind: StampKind | null;
  w: string;
  h: string;
}
const FIXED_SIZE: StampSizeDraft = { kind: FIXED_STAMP.kind, w: '', h: '' };
// Ảnh cũ đã lưu góc nhưng chưa biết kích thước không được tự quy đổi.
const UNKNOWN_SIZE: StampSizeDraft = { kind: null, w: '', h: '' };
/** Nạp lại bước Hiệu chuẩn từ bản ghi tem của ảnh (bản ghi đã vô hiệu không dùng lại). */
function stampSeed(
  c: StampCalibration | undefined,
): Pick<EditSeed, 'stampCorners' | 'stampSize' | 'stampDecision' | 'stampReason'> {
  if (!c || c.invalidatedAt) return { stampCorners: [], stampSize: FIXED_SIZE, stampDecision: null, stampReason: null };
  if (c.status === 'none')
    return {
      stampCorners: [],
      stampSize: FIXED_SIZE,
      stampDecision: 'none',
      stampReason: c.noStampReason ?? 'no_stamp',
    };
  if (c.status === 'pending_size')
    return { stampCorners: c.corners ?? [], stampSize: UNKNOWN_SIZE, stampDecision: 'stamp', stampReason: null };
  const sz = c.size!;
  return {
    stampCorners: (c.corners ?? []).map(([x, y]) => [x, y] as Point),
    stampSize:
      sz.kind === 'custom'
        ? { kind: 'custom', w: numText(sz.widthMm), h: numText(sz.heightMm) }
        : { kind: sz.kind, w: '', h: '' },
    stampDecision: 'stamp',
    stampReason: null,
  };
}
/** Dùng thông số đã lưu cho ảnh cũ, thông số cố định cho ảnh mới. */
function stampSizeOf(d: StampSizeDraft): StampSize | null {
  if (!d.kind) return null;
  if (d.kind !== 'custom') {
    const preset = STAMP_PRESETS.find((p) => p.kind === d.kind);
    return preset ? { kind: preset.kind, widthMm: preset.widthMm, heightMm: preset.heightMm } : null;
  }
  const v = (t: string) => (t.trim() ? Number(t.replace(',', '.')) : NaN);
  return { kind: 'custom', widthMm: v(d.w), heightMm: v(d.h) };
}
/** Kết quả AI đã lưu cùng ảnh (viền gợi ý), dùng lại khi gán nhãn ảnh đã có. */
function savedRecognition(im: WoundImage | undefined): RecognitionResult | null {
  const wd = im?.capture?.wound;
  if (!wd) return null;
  return {
    found: true,
    box: wd.box,
    hull: wd.hull as [number, number][],
    center: { x: wd.box.x + wd.box.width / 2, y: wd.box.y + wd.box.height / 2 },
    areaFraction: wd.areaFraction,
    areaCm2: wd.areaCm2,
    contrast: wd.contrast ?? null,
    confidence: wd.confidence,
    modelId: wd.detector,
    modelVersion: wd.modelVersion,
  } as RecognitionResult;
}
const photoOf = (im: WoundImage): CapturedPhoto => {
  const asset = im.uri ? null : Asset.fromModule(DEMO_ASSETS[im.demoAsset ?? 1]);
  return {
    uri: im.uri ?? asset!.uri,
    width: im.capture?.width ?? asset?.width ?? 480,
    height: im.capture?.height ?? asset?.height ?? 360,
    ext: im.ext,
    captureDate: im.captureDate,
    imageSource: im.capture?.imageSource ?? 'gallery',
    takenAt: im.capturedAt ?? im.capture?.capturedAt ?? null,
    sessionId: im.capture?.sessionId ?? '',
    sourceDateKnown: im.source !== 'demo',
    gate: im.capture?.gate,
  } as unknown as CapturedPhoto;
};
/** Ảnh của bộ (đã qua kiểm tra chất lượng) thành ảnh làm việc của các bước đánh dấu. */
const shotPhoto = (s: CaptureShot): CapturedPhoto =>
  ({
    shutter: s.capture.shutter,
    uri: s.uri,
    width: s.width,
    height: s.height,
    ext: s.ext,
    captureDate: s.captureDate ?? s.takenAt.slice(0, 10),
    sourceDateKnown: s.capture.sourceDateKnown !== false,
    imageSource: s.capture.imageSource === 'gallery' ? 'gallery' : 'live_camera',
    takenAt: s.capture.capturedAt,
    sessionId: s.capture.sessionId,
    gate: s.capture.gate!,
    ...(s.capture.ar ? { ar: s.capture.ar } : {}),
    target: s.target,
  }) as CapturedPhoto;

function ReopenAssessment({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady]);
  return <Muted>Đang mở lại phiếu…</Muted>;
}

/**
 * Luồng chụp và đánh dấu của bác sĩ.
 * Chọn hồ sơ và vị trí trước khi chụp. Mỗi bộ mới gồm năm ảnh trực tiếp và chỉ đo trên ảnh đại diện.
 * Hiệu chuẩn, chọn vết, vẽ hoặc duyệt đường viền, xác nhận nguồn diện tích rồi gán vùng mô.
 * Chỉ mở phiếu đánh giá sau khi bộ ảnh lưu thành công. Dữ liệu đánh dấu dùng tọa độ chuẩn hóa trên ảnh gốc.
 * ?anh=IMG..: luồng gán nhãn ẢNH ĐÃ CÓ (ảnh lượt khám hoặc ảnh bệnh nhân gửi), cùng các bước đánh dấu, bắt đầu ở Kiểm tra ảnh,
 * sau Kiểm chứng đi thẳng Xem lại → Lưu nhãn; không chụp lại, không điền lại phiếu, không tạo lượt khám hay phiếu (saveImageMarks).
 * Phần đang gán dở lưu nháp theo ảnh (labelDrafts) để mở lại tiếp tục; Hủy bỏ nháp, nhãn cũ giữ nguyên.
 */
/** Phần cố định dưới ảnh ở màn viền: câu hỏi, diện tích, nhãn và hàng nút. */
const AREA_FOOT = 166;
/** Hàng đoạn AB trên diện tích khi kiểm tra chiều dài, gồm cả khoảng cách. */
const LENGTH_ROW = 36;
/** Thanh đầu, lời nhắc, nút và chân màn khi chưa có viền. */
const CUT_FOOT = 372;
/** Hàng “Lưu ảnh, điền phiếu sau” dưới ảnh ở bước viền. */
const SAVE_ROW = 56;
export default function CaptureFlow() {
  // buoc=outline|tissue mở thẳng công cụ vùng đo hoặc vùng mô của ảnh đã có (từ phiếu đánh giá), lưu nhãn xong quay về phiếu.
  // Chọn vị trí trước khi chụp: luồng A nhận vị trí đã xác nhận ở màn "Vị trí vết thương": vung (nhóm), kv (vùng), vt (vị trí),
  // ben (bên), mt (tên vị trí nhập tay); bn là hồ sơ có sẵn hoặc 'moi' (hồ sơ mới theo mã, tạo khi lưu). Vết thương chỉ tạo khi lưu ảnh.
  // Ng, ngc, xn (nhóm, loại chi tiết, trạng thái xác nhận nguyên nhân), kp (thời điểm khởi phát) khai báo ở màn vết thương mới.
  const { woundId, luong, bn, visitId, lkChon, anh, thay, buoc, vung, kv, vt, ben, mat, ngon, mt, ng, ngc, xn, kp } =
    useLocalSearchParams<{
      woundId?: string;
      luong?: string;
      bn?: string;
      tu?: string;
      visitId?: string;
      lkChon?: string;
      anh?: string;
      thay?: string;
      buoc?: string;
      vung?: string;
      kv?: string;
      vt?: string;
      ben?: string;
      mat?: string;
      ngon?: string;
      mt?: string;
      ng?: string;
      ngc?: string;
      xn?: string;
      kp?: string;
    }>();
  const flow: 'A' | 'B' = woundId ? 'B' : 'A';
  // Buồng chụp nền tối cho "Chụp và đánh dấu" (luồng B, mở từ hồ sơ vết) và chỉnh nhãn ảnh đã có (?anh=), từ camera tới hết Xem lại.
  // Luồng A (vết thương mới, có màn chọn hồ sơ và vị trí) giữ nền trắng. Lưu xong sang phiếu đánh giá hoặc thoát về hồ sơ: nền trắng như cũ.
  // Luồng A (vị trí đã chọn trước) cũng vào buồng chụp nền tối; hai luồng dùng chung các bước từ camera tới Xem lại.
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight, fontScale } = useWindowDimensions();
  // Chiều cao thật của các phần quanh khung camera. Chân màn lấy mức cao nhất đã gặp để khung không co giãn khi nút phụ đổi.
  const [headerHeight, setHeaderHeight] = useState(0);
  const [footerHeight, setFooterHeight] = useState(0);
  // Đủ 5 ảnh: chân màn có thêm dòng cảnh báo và hai nút nên cao hơn lúc đang chụp, phải chừa riêng để không che dải ảnh.
  const [doneHeight, setDoneHeight] = useState(0);
  const [deviceNoticeHeight, setDeviceNoticeHeight] = useState(0);
  const footerGap = screenHeight < 640 ? space.xs : space.s;
  const shortFooter = screenWidth / fontScale < 370;
  const [auto, setAuto] = useState(false);
  const [chooseDirection, setChooseDirection] = useState(false);
  /** Đã chọn "Vết lớn", đang hỏi có thấy trọn vết trong khung không. */
  const [largeKind, setLargeKind] = useState(false);
  const [replay, setReplay] = useState(false);
  useFocusEffect(
    useCallback(() => {
      const sub = AppState.addEventListener('change', (state) => {
        if (state !== 'active') setAuto(false);
      });
      return () => {
        sub.remove();
        setAuto(false);
      };
    }, [setAuto]),
  );
  /** Chiều cao thanh đầu thật ở các bước sau khi chụp. Tên vị trí dài xuống dòng thì ảnh nhường đúng phần đó. */
  const [infoHeight, setInfoHeight] = useState(108);
  const [draftMenu, setDraftMenu] = useState(false);
  const dark = true;
  const K = inkFor(dark ? 'stage' : 'light');
  const {
    data,
    me,
    server,
    saveCaptureRecord,
    saveImageMarks,
    setLabelDraft,
    saveCaptureDraft,
    restoreCaptureDraft,
    dropCaptureDraft,
  } = useStore();
  // Ảnh đã có cần gán nhãn (đúng vết). Nạp một lần lúc mở; bản nháp làm dở hỏi trước khi dùng.
  const editIm = anh ? data.images.find((i) => i.id === anh && i.woundId === woundId) : undefined;
  const editing = !!anh;
  const editSrcProblem = editIm ? markSourceProblem(data, editIm.id) : null;
  const [seed] = useState<EditSeed | null>(() => (editIm ? seedFromImage(editIm) : null));
  const [resumeDraft, setResumeDraft] = useState(() =>
    editIm ? ((data.labelDrafts ?? []).find((x) => x.imageId === editIm.id && x.by === me?.id) ?? null) : null,
  );
  const { wound, patient } = useLookups();
  const w = flow === 'B' ? wound(woundId) : undefined;
  const p = w ? patient(w.patientId) : undefined;
  const canManage = useCanManage(p);

  const jumpTo: StepName | null =
    editIm?.capture?.framing?.whole === false ? null : seed && (buoc === 'outline' || buoc === 'tissue') ? buoc : null;
  const [assessment, setAssessment] = useState<
    (Pick<PendingAssessment, 'preview' | 'criteria'> & { input: CaptureRecordInput }) | null
  >(null);
  const [name, setName] = useState<StepName>(jumpTo ?? (seed ? 'fit' : 'capture'));
  const [returnTo, setReturnTo] = useState<ReturnStep | null>(jumpTo ? 'review' : null);
  const [fitDrafts, setFitDrafts] = useState<FitDrafts>({});
  const [photo, setPhoto] = useState<CapturedPhoto | null>(() => (editIm ? photoOf(editIm) : null));
  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(null);
  const [recognition, setPhotoWound] = useState<RecognitionResult | null>(() => savedRecognition(editIm));
  const [quality, setQuality] = useState<CheckedQuality>(() => editIm?.capture?.quality ?? unknownQuality());
  const [analyzing, setAnalyzing] = useState(false);
  const [verify, setVerify] = useState<VerificationStatus | ''>(seed?.verify ?? '');
  const [areaText, setAreaText] = useState(seed?.areaText ?? '');
  const [unavailableReason, setUnavailableReason] = useState(editIm?.unavailableAreaReason ?? '');
  const [approved, approve] = useState(!!editIm?.stampReview?.accepted);
  const [ab, setAB] = useState<Segment | undefined>(editIm?.stampReview?.segment);
  const [revisedFrame, reviseFrame] = useState<Framing>();
  const [editArea, setEditArea] = useState(false);
  const [showUnable, setShowUnable] = useState(false);
  const [remeasure, showRemeasure] = useState(false);
  const resetReview = () => {
    setShowUnable(false);
    setEditArea(false);
    setUnavailableReason('');
    approve(false);
    setAB(undefined);
    showRemeasure(false);
  };
  const [method, setMethod] = useState(seed?.method ?? '');
  const [loc] = useState<Partial<LocationCode>>(() =>
    flow === 'A' && kv && vt && ben
      ? {
          region: kv as RegionCode,
          site: vt as SiteCode,
          side: ben as SideCode,
          ...(mat ? { surface: mat as SurfaceCode } : {}),
          ...(ngon ? { digit: ngon as DigitCode } : {}),
          ...(vung ? { area: vung } : {}),
        }
      : {},
  );
  const [locDetail] = useState(mt ?? '');
  const [patientChoice] = useState<{ kind: 'existing'; id: string } | { kind: 'new' } | null>(() =>
    bn === 'moi'
      ? { kind: 'new' }
      : bn && data.patients.some((x) => x.id === bn && x.doctorId === me?.id && !x.archivedAt)
        ? { kind: 'existing', id: bn }
        : null,
  );
  const [errors, setErrors] = useState<
    Partial<Record<AssessmentField | 'location' | 'cause' | 'verify' | 'patient', string>>
  >({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [retakeFrom, setRetakeFrom] = useState<'camera' | 'library' | undefined>(undefined);
  const [cameraKey, setCameraKey] = useState(0);
  // Đánh dấu trên ảnh (xóa hết khi chụp lại).
  const [frameFit, setFrameFit] = useState<FrameFit | null>(seed?.frameFit ?? null);
  const [partialKept, setPartialKept] = useState(seed?.partialKept ?? false);
  // Vết thương quá lớn: đánh dấu trên ảnh là tùy chọn (chọn vết, hướng đầu).
  const [partialMarking, setPartialMarking] = useState(seed?.partialMarking ?? false);
  const [targetSkipped, setTargetSkipped] = useState(seed?.targetSkipped ?? false);
  // Vết thương quá lớn: số đo toàn vết đo độc lập (không từ ảnh), bác sĩ xác nhận phương pháp.
  const [indep, setIndep] = useState<{ areaCm2: number; method: string } | null>(seed?.indep ?? null);
  // Màn riêng "Ghi số đo thủ công" (mở từ Kiểm chứng).
  const [manual, setManual] = useState<{ areaText: string; method: string; confirmed: boolean; error: string } | null>(
    null,
  );
  const [target, setTarget] = useState<Point | null>(seed?.target ?? null);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const photoWound = recognition?.alternatives?.[candidateIndex - 1] ?? recognition;
  const usingV5 = recognition?.modelId === V5_ID;
  // Kết quả của cả ảnh, giữ lại để mỗi lần chạm không phải chạy lại mô-đun nhận diện.
  const wholePhoto = useRef<{ uri: string; result: RecognitionResult | null } | null>(null);
  const shownUri = useRef<string | undefined>(undefined);
  useEffect(() => {
    shownUri.current = photo?.uri;
  }, [photo?.uri]);
  const [tapState, setTapState] = useState<{ uri: string; status: 'searching' | 'found' | 'missed' } | null>(null);
  const [targetVersion, setTargetVersion] = useState(0);
  const [head, setHead] = useState<{ deg: number; source: 'doctor' | 'previous_confirmed' } | null>(seed?.head ?? null);
  const [headDecision, setHeadDecision] = useState<Decision>(seed?.headDecision ?? null);
  const [outline, setOutline] = useState<DraftOutline | null>(seed?.outline ?? null);
  const [outlineFor, setOutlineFor] = useState<number | null>(seed?.outlineFor ?? null);
  const [drawing, setDrawing] = useState<{
    before: DraftOutline | null;
    history: DraftOutline[];
    mode?: 'points' | 'free';
  } | null>(null);
  // Vùng mô (chỉ ảnh nằm trọn khung). tissueDone: bác sĩ đã qua bước (có hoặc không có vùng).
  const [regions, setRegions] = useState<TissueRegion[]>(seed?.regions ?? []);
  const [reason, setReason] = useState<string | null>(null);
  const [tissueDone, setTissueDone] = useState(seed?.tissueDone ?? false);
  const [reviewView, setReviewView] = useState<'goc' | 'dau'>('dau');
  // Bước Hiệu chuẩn bằng tem tham chiếu.
  const [stampCorners, setStampCorners] = useState<Point[]>(seed?.stampCorners ?? []);
  const [stampSize, setStampSize] = useState<StampSizeDraft>(seed?.stampSize ?? FIXED_SIZE);
  const [stampDecision, setStampDecision] = useState<'stamp' | 'none' | null>(seed?.stampDecision ?? null);
  const [stampReason, setStampReason] = useState<NoStampReason | null>(seed?.stampReason ?? null);
  const [stampDetector, setStampDetector] = useState(seed?.stampDetector);
  const [attempt, setAttempt] = useState(0);
  const [scan, setScan] = useState<{ photo: CapturedPhoto; attempt: number; result: StampResult } | null>(null);
  const candidateStamp = scan?.photo === photo && scan.attempt === attempt ? scan.result : null;
  const suggestion = candidateStamp?.status === 'found' ? candidateStamp.corners : null;
  useEffect(() => {
    if (
      !editing ||
      editIm?.capture?.framing ||
      name !== 'fit' ||
      !photo ||
      stampDecision ||
      resumeDraft ||
      candidateStamp ||
      (frameFit && frameFit !== 'within')
    )
      return;
    let active = true;
    void readStamp(photo.uri, photo.width, photo.height)
      .then((result) => {
        if (active) setScan({ photo, attempt, result });
      })
      .catch(() => {
        if (active) setScan({ photo, attempt, result: { status: 'error' } });
      });
    return () => {
      active = false;
    };
  }, [editing, editIm?.capture?.framing, name, photo, stampDecision, attempt, resumeDraft, candidateStamp, frameFit]);
  const [noStampOpen, setNoStampOpen] = useState(false);
  // Hướng dẫn từng thao tác. tissuePhase: trạng thái màn Gán vùng mô (chọn loại mô, kéo điểm, đã ghi nhận vùng).
  const [tissueUi, setTissueUi] = useState<{
    phase: TissuePhase;
    tissue: RegionTissue | null;
    index: number;
    undo?: boolean;
    redo?: boolean;
  }>({ phase: 'paint', tissue: null, index: 1 });
  const [initialRegion, setInitialRegion] = useState<TissueRegion | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const tissuePhase = tissueUi.phase;
  const tissueCtl = useRef<TissueEditorControl>(null);
  const [device, setDevice] = useState<DeviceReading | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [aiFailed, setAiFailed] = useState(false);
  // Bộ 5 ảnh: chụp nhiều ảnh, mỗi ảnh kiểm chất lượng ngay; chỉ ảnh hợp lệ vào bộ. Nháp tự lưu sau mỗi thay đổi,
  // mở lại đúng ngữ cảnh (bác sĩ, bệnh nhân, vết hoặc vị trí vết mới, lần khám). Luồng chỉnh nhãn ảnh đã có không dùng bộ ảnh.
  const setMode = !editing;
  const [cameraActions, setCameraActions] = useState<SetControls | null>(null);
  const scopeFor = (lk: string, target?: string) =>
    draftScope(me?.id ?? '', { luong, bn, vet: woundId, vung, kv, vt, ben, mat, ngon, mt, lk, thay: target });
  const findStored = (lk: string, target?: string) => {
    if (!setMode || !me) return null;
    // Chỉ nhận nháp dùng khóa cũ khi lần khám bên trong khớp chính xác.
    const stored = draftOf(data, scopeFor(lk, target)) ?? draftOf(data, scopeFor(lk)) ?? draftOf(data, scopeFor(''));
    return stored && captureDraftVisit(stored) === lk && canAccessCaptureDraft(data, stored, me) ? stored : null;
  };
  // Chỉ đọc tham số cũ để khôi phục đúng nháp. Mỗi bộ mới độc lập với các bộ đã lưu.
  const [shotSet, setShotSet] = useState<CaptureSetDraft | null>(() => findStored(visitId ?? lkChon ?? 'new', thay));
  const shotRef = useRef<CaptureSetDraft | null>(shotSet);
  const [edge, setEdge] = useState<Edge>(shotSet?.scanEdge ?? 0);
  const [course, setCourse] = useState<{ id: string; done: Lesson[] }>();
  /** Chế độ vừa chọn, đang học phần còn thiếu trước khi mở camera. */
  const [learning, setLearning] = useState<Framing['mode']>();
  const doctorId = me?.id;
  useEffect(() => {
    if (!doctorId) return;
    let active = true;
    captureTraining
      .read(doctorId)
      .catch((): Lesson[] => [])
      .then((done) => {
        if (active) setCourse({ id: doctorId, done });
      });
    return () => {
      active = false;
    };
  }, [doctorId]);
  const [restoreSource] = useState(shotSet);
  const resumedAt = restoreSource?.updatedAt;
  const [checking, setChecking] = useState(false);
  const [shotMsg, setShotMsg] = useState<{ text: string; tone: PromptTone } | null>(null);
  const [retakeKey, setRetakeKey] = useState<string | null>(null);
  const retakeReturn = useRef(false);
  const [returnToForm, setReturnToForm] = useState(false);
  /** Vết trùng tên và ngày bắt đầu mà bác sĩ đã đối chiếu ảnh trong lần mở này. */
  const [confirmedWound, confirmWound] = useState<string>();
  const [noMeasure, setNoMeasure] = useState(false);
  const [coverKey, setCoverKey] = useState(shotSet?.coverKey);
  // Cảnh báo bác sĩ đã xem trong lần mở này (reviewState.ts): lúc lưu chỉ hỏi cảnh báo chưa xem. Mở lại nháp thì hỏi lại.
  const [seenWarnings, setSeenWarnings] = useState<ReadonlySet<string>>(() => new Set());
  const coverageChoice = useRef<React.ComponentRef<typeof View>>(null);
  const [coverage, setCoverage] = useState<Coverage | undefined>(() =>
    shotSet ? matchingCoverage(shotSet) : undefined,
  );
  /** Ảnh vừa nhận đang chờ bác sĩ chọn chụp lại hay tiếp tục (nếu có cảnh báo). Nội dung cảnh báo luôn tính lại từ bộ ảnh. */
  const [noticeKey, setNoticeKey] = useState<string | null>(null);
  /** Ảnh dùng để đo khi bác sĩ chọn tiếp tục sau cảnh báo của ảnh cuối. */
  const [nextRep, setNextRep] = useState<string | null>(null);
  const resumeAuto = useRef(false);
  const onceTap = useTapGuard();
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const persistSet = (draft: CaptureSetDraft) => {
    const result = saveQueue.current.then(() => saveCaptureDraft(draft));
    saveQueue.current = result.catch(() => undefined);
    return result;
  };
  const [prepared, prepare] = useState<Framing['mode']>();
  const [detectedStamps, setDetectedStamps] = useState<StampReading[]>([]);
  const [candidate, setCandidate] = useState<CaptureShot | null>(null);
  const [pickedShot, setPickedShot] = useState<string | null>(null);
  const [reviewPhoto, setReviewPhoto] = useState<string | null>(null);
  const [browseKey, setBrowseKey] = useState<string | null>(null);
  // Ảnh của bộ đang dùng làm ảnh làm việc (photo) cho các bước đo, gán nhãn.
  const [measuredKey, setMeasuredKey] = useState<string | null>(null);
  const [photoAnswer, setPhotoAnswer] = useState<PhotoAnswer | undefined>(undefined);
  const [askPhoto, setAskPhoto] = useState(false);
  const [draftSave, setDraftSave] = useState<'idle' | 'saving' | 'saved' | 'error'>(shotSet ? 'saved' : 'idle');
  useEffect(() => {
    let alive = true;
    void readDevice().then((r) => {
      if (alive) setDevice(r);
    });
    return () => {
      alive = false;
    };
  }, []);
  // Mở lại nháp đã lưu (sau khi đóng ứng dụng, tải lại trang): lấy ảnh từ nơi lưu bền, kiểm tra từng tệp.
  // Ảnh mất (dữ liệu trình duyệt bị xóa, tệp bị xóa) được bỏ khỏi bộ và báo chụp lại; thứ tự, ảnh đại diện còn lại giữ nguyên.
  const [restoredRep, setRestoredRep] = useState<CaptureShot | null>(null);
  const [restoring, setRestoring] = useState(() => !!shotSet);
  useEffect(() => {
    const stored = restoreSource;
    if (!stored) return;
    let alive = true;
    void restoreCaptureDraft(stored)
      .then(async ({ draft, missing }) => {
        if (!alive) return;
        shotRef.current = draft;
        setShotSet(draft);
        setRestoring(false);
        if (!missing.length && draft.shots.length === SET_MAX) {
          const rep = draft.shots.find((s) => s.key === draft.representativeKey);
          if (rep && draft.annotation?.captureId === rep.capture.captureId) setRestoredRep(rep);
          else
            setNoticeKey(
              draft.shots[
                shotWarnings(draft.shots, draft.shots[0].capture.framing?.mode ?? 'standard').findIndex((x) => x.length)
              ]?.key ?? null,
            );
        } else if (!missing.length) setNoticeKey(draft.shots.at(-1)?.key ?? null);
        if (missing.length) {
          setCoverage(undefined);
          draft = { ...draft, coverage: undefined };
          setShotMsg({ text: missingText(missing), tone: 'warn' });
          try {
            const saved = await saveCaptureDraft(draft);
            if (alive && shotRef.current?.updatedAt === draft.updatedAt) {
              shotRef.current = saved;
              setShotSet(saved);
            }
          } catch {
            if (alive) setDraftSave('error');
          }
        }
      })
      .catch(() => {
        if (alive) {
          setRestoring(false);
          setDraftSave('error');
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreSource]);
  const saveLock = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const drawingOpen = drawing !== null;
  const manualOpen = manual !== null;
  const checkFrame = usePhotoFrame(photo?.width && photo.height ? photo.width / photo.height : 4 / 3, CHECK_RESERVED);
  useEffect(() => {
    if (name === 'fit') scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [name, frameFit]);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [name, drawingOpen, drawing?.mode, manualOpen, tissuePhase]);
  const captureId = useRef<string | null>(null);
  const tempUris = useRef<string[]>([]);

  // Luồng gán nhãn ảnh đã có: chỉ hỏi khi có thay đổi so với lúc mở.
  const snapshot = JSON.stringify({
    photoAnswer,
    unavailableReason,
    noMeasure,
    approved,
    ab,
    revisedFrame,
    tissueDone,
    frameFit,
    partialKept,
    partialMarking,
    target,
    head,
    headDecision,
    outline: outline?.points ?? null,
    verify,
    areaText,
    method,
    indep,
    regions,
    stampCorners,
    stampSize,
    stampDecision,
    stampReason,
  });
  const [openedAs] = useState(snapshot);
  const editDirty =
    editing && (snapshot !== openedAs || manualOpen || drawingOpen || (name === 'tissue' && tissuePhase === 'edit'));
  // Vuốt quay lại (iPhone, Android) rời cả buồng chụp chứ không lùi một bước, nên luôn hỏi trước, kể cả khi chưa có ảnh.
  const inBooth = flow === 'B' ? !!w : !!patientChoice && !woundLocationProblem(loc, locDetail);
  const allowLeave = useDiscardGuard(
    editing ? editDirty && !saved : inBooth && !saved && !assessment,
    editing || (photo && !shotSet?.shots.length) || draftSave === 'error'
      ? undefined
      : shotSet?.shots.length
        ? { ...LEAVE_VISIT, ok: 'Thoát' }
        : { title: 'Thoát buồng chụp?', message: 'Chưa có ảnh nào được chụp.', ok: 'Thoát' },
    afterShot,
  );
  // Luồng gán nhãn ảnh đã có: mỗi lần đổi bước, giữ phần đang gán làm nháp (mở lại tiếp tục được sau gián đoạn).
  const draftState = (step: StepName = name) =>
    JSON.stringify({
      photoAnswer,
      unavailableReason,
      noMeasure,
      step,
      targetVersion,
      candidateIndex,
      fitDrafts,
      returnTo,
      approved,
      ab,
      revisedFrame,
      drawing: drawing ? { before: drawing.before } : undefined,
      manual: manual ?? undefined,
      reason,
      working: tissueCtl.current?.draft(),
      frameFit,
      partialKept,
      partialMarking,
      targetSkipped,
      target,
      head,
      headDecision,
      outline,
      outlineFor,
      verify,
      areaText,
      method,
      indep,
      regions,
      tissueDone,
      stampCorners,
      stampSize,
      stampDecision,
      stampReason,
      stampDetector,
    } satisfies EditSeed);
  const shots = shotSet?.shots ?? [];
  const resumeText =
    resumedAt &&
    !restoring &&
    !checking &&
    !retakeKey &&
    !shotMsg &&
    shots.length &&
    // Chụp thêm rồi thì câu này không còn đúng.
    shots.length === restoreSource?.shots.length &&
    !photo &&
    shots.length < SET_MAX
      ? `Đã mở lại ${shots.length}/${SET_MAX} ảnh, lưu lúc ${fmtDateTime(resumedAt)}`
      : '';
  const freshMsg = useBriefly(shotMsg?.tone === 'warn' ? shotMsg : null);
  const freshResume = useBriefly(resumeText || null);
  const mode =
    editIm?.capture?.framing?.mode ?? shots.find((s) => s.capture.framing)?.capture.framing?.mode ?? prepared;
  // Hai ảnh nghiêng đi trước là lượt thử: trước ảnh chính diện chỉ nêu một việc cần chỉnh, tự chụp chờ trong lúc đó.
  const lastShot = shots[shots.length - 1];
  const beforeFront =
    lastShot &&
    mode &&
    isWhole(mode) &&
    !retakeKey &&
    !noticeKey &&
    !checking &&
    shots.length < SET_MAX &&
    shotViews(
      mode,
      shots.map((s) => s.capture.framing),
    )[shots.length] === 0
      ? frontAdvice(lastShot.capture)
      : null;
  const advice = useBriefly(beforeFront ? `${lastShot.key}|${beforeFront}` : null)?.split('|')[1];
  const representative = shots.find((s) => s.key === measuredKey);
  const criteriaForMarks = (cached: CaptureSetDraft['annotation']) => {
    if (!cached?.criteria || cached.captureId !== representative?.capture.captureId) return shotSet?.retainedCriteria;
    // Hai lần dựng ảnh tạm đều bắt đầu ở phiên bản mô 1. So sánh cả vùng vẽ.
    const old = JSON.parse(cached.state) as EditSeed;
    if (
      JSON.stringify(old.regions) === JSON.stringify(regions) &&
      JSON.stringify(old.outline?.points) === JSON.stringify(outline?.points)
    )
      return cached.criteria;
    const entries = { ...cached.criteria.entries };
    for (const id in entries) if (entries[id].source === 'region_estimate') delete entries[id];
    return {
      ...cached.criteria,
      entries,
      step: 0,
      ack: { measure: cached.criteria.ack?.measure ?? null, tissue: null },
    };
  };

  /** Áp thay đổi lên bộ ảnh rồi tự lưu nháp (chép ảnh vào bộ nhớ ứng dụng để mở lại được). */
  const applySet = (next: CaptureSetDraft) => {
    if (
      next.annotation &&
      !next.shots.some((x) => x.key === next.representativeKey && x.capture.captureId === next.annotation?.captureId)
    ) {
      const criteria = next.annotation.criteria;
      next = {
        ...next,
        annotation: undefined,
        retainedCriteria: criteria ? retainClinicalEntries(criteria) : next.retainedCriteria,
      };
    } else if (next.annotation?.criteria && next.retainedCriteria) {
      next = { ...next, retainedCriteria: undefined };
    }
    shotRef.current = next;
    setShotSet(next);
    setDraftSave('saving');
    void persistSet(next)
      .then((savedDraft) => {
        // Chỉ nhận bản đã lưu nếu chưa có thay đổi mới hơn trong lúc lưu.
        if (shotRef.current !== next) return;
        shotRef.current = savedDraft;
        setShotSet(savedDraft);
        setDraftSave('saved');
      })
      .catch(() => {
        if (shotRef.current === next) {
          setAuto(false);
          setDraftSave('error');
        }
      });
  };
  // Lưu cả trạng thái đang chỉnh theo đúng mã ảnh. Không ghi đè phiếu khi đã chuyển sang đánh giá.
  useEffect(() => {
    if (
      editing ||
      !photo ||
      !measuredKey ||
      assessment ||
      saved ||
      busy ||
      analyzing ||
      draftMenu ||
      name === 'capture' ||
      name === 'set' ||
      restoring ||
      draftSave !== 'saved'
    )
      return;
    const id = captureId.current;
    const timer = setTimeout(() => {
      const dr = shotRef.current;
      if (
        !id ||
        !dr ||
        dr.representativeKey !== measuredKey ||
        !dr.shots.some((s) => s.key === measuredKey && s.capture.captureId === id)
      )
        return;
      const state = draftState();
      if (dr.annotation?.captureId === id && dr.annotation.state === state && !dr.annotation.inForm) return;
      const annotation = { captureId: id, state, inForm: false, criteria: criteriaForMarks(dr.annotation) };
      applySet({ ...dr, annotation, updatedAt: new Date().toISOString() });
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    snapshot,
    name,
    editing,
    photo,
    measuredKey,
    assessment,
    saved,
    busy,
    analyzing,
    restoring,
    draftSave,
    reason,
    drawing,
    manual,
    outlineFor,
    draftMenu,
  ]);
  const [labelSave, setLabelSave] = useState<'ok' | 'error'>('ok');
  const labelWrite = useRef(0);
  const saveLabelStep = () => {
    if (!editIm || resumeDraft || saved || !editDirty) return;
    const write = ++labelWrite.current;
    void setLabelDraft(editIm.id, { step: name, state: draftState() }).then(
      () => {
        if (write === labelWrite.current) setLabelSave('ok');
      },
      () => {
        if (write === labelWrite.current) setLabelSave('error');
      },
    );
  };
  useEffect(() => {
    void saveLabelStep();
  }, [name]); // eslint-disable-line react-hooks/exhaustive-deps
  // Kích thước thật của ảnh đã có khi ảnh không ghi kích thước (ảnh bệnh nhân gửi), để tọa độ 0..1 khớp điểm ảnh.
  useEffect(() => {
    if (!editIm || editIm.capture?.width || !photo) return;
    RNImage.getSize(
      photo.uri,
      (wd, ht) => {
        if (wd && ht) setPhoto((ph) => (ph ? { ...ph, width: wd, height: ht } : ph));
      },
      () => undefined,
    );
  }, [editIm?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      void discardTempPhoto(tempUris.current);
    },
    [],
  );

  // Sau khi chụp: mô-đun nhận diện chạy trên ảnh, rồi kiểm chất lượng trong vùng đó. Không bịa kết quả khi mô-đun không trả về.
  useEffect(() => {
    if (!photo) return;
    let cancelled = false;
    // Ảnh đã có: dùng lại kết quả AI và chất lượng đã lưu; chưa có viền AI (ảnh bệnh nhân gửi) thì chạy mô-đun chỉ để gợi ý đường viền toàn vết.
    if (!editIm && representative?.capture.framing?.whole === false) return;
    if (editIm) {
      if (editIm.capture?.wound) return;
      void getRecognizer()
        .recognize(photo.uri, { framing: editIm.capture?.framing })
        .then((r) => {
          if (!cancelled) {
            wholePhoto.current = { uri: photo.uri, result: r };
            setPhotoWound(r);
          }
        })
        .catch(() => {
          if (!cancelled) setAiFailed(true);
        });
      return () => {
        cancelled = true;
      };
    }
    void (async () => {
      let failed = false;
      const seen = await recognizePhoto(photo, representative?.capture.framing).catch(() => {
        failed = true;
        return null;
      });
      if (cancelled) return;
      const found0 = seen?.found ?? null;
      wholePhoto.current = { uri: photo.uri, result: seen?.base ?? null };
      setAiFailed(failed);
      const found =
        aiOffAfterCaptureForTest() && found0
          ? { ...found0, found: false, box: null, hull: [], center: null, areaFraction: null, areaCm2: null }
          : found0;
      setPhotoWound(found);
      const result = await analyzeImage(photo.uri, roiFrom(found), otherRois(found)).catch(() => unknownQuality());
      if (cancelled) return;
      setQuality(result);
      setAnalyzing(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [photo?.uri, measuredKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Kết quả phải thuộc đúng ảnh và đúng vùng. Bỏ qua lần kiểm tra cũ nếu đổi ảnh hoặc đổi vết.
  const tapped = !!photo && tapState?.uri === photo.uri ? tapState.status : null;
  const checkTarget =
    !editing &&
    !!photo &&
    (tapped === 'found' || (usingV5 && (!!recognition?.alternatives?.length || photoWound !== recognition)));
  const [checked, setChecked] = useState<{
    uri: string;
    wound: RecognitionResult | null;
    roi: Roi;
    quality: CaptureQuality;
  }>();
  const uri = photo?.uri;
  useEffect(() => {
    if (!checkTarget || !uri) return;
    let cancelled = false;
    const roi = roiFrom(photoWound);
    void analyzeImage(uri, roi)
      .catch(() => unknownQuality())
      .then((q) => {
        if (!cancelled) setChecked({ uri, wound: photoWound, roi, quality: q });
      });
    return () => {
      cancelled = true;
    };
  }, [checkTarget, uri, photoWound]);
  const selected = checkTarget && checked && checked.uri === uri && checked.wound === photoWound ? checked : null;
  const selectedGate =
    selected && photo?.imageSource === 'gallery'
      ? galleryGate({ decoded: !!selected.quality.metrics, woundFound: !!photoWound?.found, quality: selected.quality })
      : null;
  // Ảnh vào được bộ khi có tem đã qua kiểm tra độ nét trên tem, nên vết ít chi tiết không chặn bước đo.
  const sharpByStamp = photo?.imageSource === 'live_camera' && !!representative?.capture.framing?.stamps.length;
  const targetProblem = !checkTarget
    ? null
    : !selected
      ? 'Đang kiểm tra vùng đã chọn…'
      : !selected.quality.metrics
        ? 'Không kiểm tra được vùng đã chọn. Chọn vùng khác hoặc chụp lại.'
        : selected.quality.sharpness === 'warn' && !sharpByStamp
          ? 'Vùng đã chọn chưa rõ nét. Chọn vùng khác hoặc chụp lại.'
          : selectedGate && !selectedGate.allowed
            ? 'Vùng đã chọn thiếu sáng hoặc bị chói. Chọn vùng khác hoặc đổi ảnh.'
            : null;

  if (flow === 'B' && (!w || !p)) return <NoAccess notFound />;
  if (editing && (!editIm || editIm.status === 'excluded')) return <NoAccess notFound />;
  // Đường dẫn gán nhãn chỉ mở cho ảnh đại diện hiện hành của bộ ảnh (ảnh cũ chưa có bộ như trước).
  if (editing && editSrcProblem) return <NoAccess reason={editSrcProblem} />;
  if (me?.role !== 'doctor' || (flow === 'B' && !canManage)) return <NoAccess />;
  if (flow === 'A' && bn === 'moi') return <Redirect href="/patients/new?from=capture" />;
  if (flow === 'A' && luong !== 'moi') return <NoAccess notFound />;
  // Luồng A thiếu vị trí hoặc hồ sơ (liên kết cũ "?luong=moi") thì mở màn chọn vị trí trước, không chụp khi chưa xác định vết.
  if (flow === 'A' && (!patientChoice || woundLocationProblem(loc, locDetail))) {
    return (
      <Redirect
        href={
          patientChoice
            ? {
                pathname: '/wound-new/[patientId]',
                params: { patientId: patientChoice.kind === 'new' ? 'moi' : patientChoice.id, chup: '1' },
              }
            : '/capture'
        }
      />
    );
  }

  // Nhận diện vết trước khi mở camera. Vết mới (luồng A) chưa có mã, dùng ngày hôm nay làm ngày bắt đầu.
  const subject = w ?? {
    id: '',
    patientId: patientChoice?.kind === 'existing' ? patientChoice.id : '',
    startDate: todayIso(),
    locationCode: loc as LocationCode,
    location: woundLocationText(loc as LocationCode, locDetail),
  };
  const identified = woundIdentity<Pick<Wound, 'id' | 'patientId' | 'location' | 'locationCode' | 'startDate'>>(
    subject,
    data,
  );
  if (setMode && !saved && !assessment) {
    const located = hasWoundLocation(subject);
    if (!located || (identified.twins.length && confirmedWound !== subject.id)) {
      const last = (id: string) =>
        data.images
          .filter((i) => i.woundId === id && i.status !== 'excluded' && !i.replacedBy)
          .sort((a, b) => (b.capturedAt ?? b.captureDate).localeCompare(a.capturedAt ?? a.captureDate))[0];
      // Bộ ảnh nháp của chính vết này cũng đủ để đối chiếu.
      const own = last(subject.id) ?? shots[0]?.uri;
      return (
        <WoundGate
          kind={located ? 'twins' : 'location'}
          patient={p ?? data.patients.find((x) => x.id === subject.patientId)}
          identity={identified}
          photo={own}
          drafted={shots.length}
          others={identified.twins.map((id) => ({ key: id, photo: last(id) }))}
          onBack={() => {
            allowLeave();
            afterShot(() => {
              if (router.canGoBack()) router.back();
              else router.replace(w ? { pathname: '/wounds/[id]', params: { id: w.id } } : '/');
            });
          }}
          onEdit={() => {
            if (w) return router.push({ pathname: '/wound-edit/[id]', params: { id: w.id } });
            allowLeave();
            afterShot(() => {
              if (router.canGoBack()) router.back();
              else
                router.replace({
                  pathname: '/wound-new/[patientId]',
                  params: { patientId: subject.patientId, chup: '1' },
                });
            });
          }}
          onConfirm={() => confirmWound(subject.id)}
        />
      );
    }
  }

  // sections: bộ ảnh không đo được toàn vết từ một ảnh (từng phần, hai mặt). stitched: chụp nối tiếp theo một hướng.
  const sections = !!mode && !isWhole(mode),
    stitched = mode === 'sections',
    planes = mode === 'planes';
  const captureIds = shots.map((x) => x.capture.captureId);
  const coverageReady =
    !!coverage &&
    shots.length === SET_MAX &&
    JSON.stringify(coverage.captureIds) === JSON.stringify(captureIds) &&
    (coverage.status === 'full' || !!coverage.reason.trim());
  const steps = captureSteps(flow, frameFit, partialKept, partialMarking, sections);
  const local = editing
    ? labelEditSteps(frameFit, partialKept, partialMarking, !!editIm?.capture?.framing, sections)
    : withSetReview(steps);
  const idx = Math.max(0, local.indexOf(name));
  const measuring = frameFit === null || measurable(frameFit);
  const estimate = frameFit === 'within' || frameFit === null ? estimateFor(photo, photoWound) : null;
  const hit = photo?.ar?.centerHit;
  const detected = !!photoWound?.found && frameFit !== 'beyond';
  const aiHull =
    !aiFailed && detected && photoWound?.hull && photoWound.hull.length >= 3
      ? photoWound.hull.map(([x, y]) => [x, y] as Point)
      : null;
  // Bộ dò màu chỉ để ngắm. Viền đưa ra xác nhận phải từ V5 hoặc từ điểm bác sĩ chạm.
  const proposed =
    (usingV5 || recognition?.modelId === TAP_ID) && (frameFit === null || frameFit === 'within') ? aiHull : null;
  const sFit = suggestionFit(proposed, null);
  const stale = staleMarks({ targetVersion, outlineFor });
  const myPatients = data.patients.filter((x) => x.doctorId === me.id && !x.archivedAt);
  const chosenPatient =
    patientChoice?.kind === 'existing' ? myPatients.find((x) => x.id === patientChoice.id) : undefined;
  const today = todayIso();
  // Ảnh đã có không chụp lại được: cảnh báo mờ (nếu có) không chặn gán nhãn; ảnh mờ vẫn không đạt chất lượng khi xuất.
  const missingQuality = !editing && !!photo && !analyzing && !quality.metrics;
  const blurry = missingQuality || (!editing && !!photo && !analyzing && quality.sharpness === 'warn' && !sharpByStamp);

  const visitText = editIm ? imageSourceLine(editIm, data.visits ?? []) : '';
  // Khối nhận diện ngắn ở đầu buồng chụp: "Gót chân trái" / "BN003".
  const placeName = [identified.name, identified.mark && (flow === 'A' ? 'Vết thương mới' : identified.mark)]
    .filter(Boolean)
    .join(' · ');
  const owner = flow === 'B' ? p : chosenPatient;
  const record = flow === 'B' || owner ? patientTitle(owner, today) : 'Hồ sơ mới';
  const paramCause =
    flow === 'A' && ng && !causeProblem({ group: ng, subtype: ngc ?? null, confirmation: xn })
      ? {
          group: ng as CauseGroupCode,
          subtype: (ngc ?? null) as CauseSubtypeCode | null,
          confirmation: xn as CauseConfirmationCode,
        }
      : undefined;
  const idLine = `${record}${flow === 'A' ? ' (vết thương mới)' : ''}`;

  const resetMarks = () => {
    setPhotoAnswer(undefined);
    setAskPhoto(false);
    setNoMeasure(false);
    resetReview();
    reviseFrame(undefined);
    setFitDrafts({});
    setFrameFit(null);
    setPartialKept(false);
    setPartialMarking(false);
    setTargetSkipped(false);
    setIndep(null);
    setManual(null);
    setTarget(null);
    setTargetVersion(0);
    setHead(null);
    setHeadDecision(null);
    setOutline(null);
    setOutlineFor(null);
    setDrawing(null);
    setVerify('');
    setAreaText('');
    setMethod('');
    setSaveFailed(false);
    setAiFailed(false);
    setReturnTo(null);
    // Ảnh mới không thừa kế vùng mô của ảnh cũ.
    setReason(null);
    setInitialRegion(null);
    setRegions([]);
    setTissueDone(false);
    // Ảnh mới không thừa kế tem của ảnh cũ.
    setScan(null);
    setStampDetector(undefined);
    setStampCorners([]);
    setStampSize(FIXED_SIZE);
    setStampDecision(null);
    setStampReason(null);
    setNoStampOpen(false);
  };
  // ---- Bộ ảnh ----
  // Cảnh báo tính lại từ các ảnh đang có, dùng chung cho dải ô, buồng chụp và phần kiểm tra trước khi lưu.
  const warned = shotWarnings(shots, mode ?? 'standard');
  const noticeIndex = shots.findIndex((s) => s.key === noticeKey && s.key !== retakeKey);
  const notice =
    noticeIndex >= 0 && !checking ? warningNotice(warned[noticeIndex], noticeIndex, mode ?? 'standard') : '';
  // Khi ảnh vừa chụp có cảnh báo, cả màn giữ ở ảnh đó cho tới khi bác sĩ chọn chụp lại hoặc đi tiếp.
  const position = notice ? noticeIndex : retakeKey ? shots.findIndex((s) => s.key === retakeKey) : shots.length;
  // Góc chụp gắn với từng ảnh, không theo vị trí: ảnh chính diện nằm ở vị trí 3.
  const views = shotViews(
    mode ?? 'standard',
    shots.map((s) => s.capture.framing),
  );
  const viewIndex = views[Math.max(0, Math.min(position, SET_MAX - 1))];
  const guidance = position >= 0 && position < SET_MAX ? shotInstruction(mode ?? 'standard', viewIndex) : undefined;
  const leave = () => {
    allowLeave();
    afterShot(() => {
      if (router.canGoBack()) router.back();
      else if (w)
        router.replace({ pathname: '/wounds/[id]', params: { id: w.id, ...(editIm ? { anh: editIm.id } : {}) } });
      else router.replace('/');
    });
  };
  const inCamera = setMode && name === 'capture' && !restoring && !candidate && !pickedShot;
  if (inCamera && course?.id !== me.id)
    return (
      <Screen>
        <Muted>Đang mở hướng dẫn…</Muted>
      </Screen>
    );
  const lessonsLeft = (value: Framing['mode']) => missingLessons(course?.done ?? [], value);
  /** Chế độ chụp đã học đủ: từng phần chọn hướng trước, toàn vết mở camera ngay. */
  const begin = (value: Framing['mode']) => {
    setLearning(undefined);
    if (value === 'sections') return setChooseDirection(true);
    prepare(value);
    setAuto(true);
  };
  const lessonMode = learning ?? mode;
  if (inCamera && course && (replay || (lessonMode && lessonsLeft(lessonMode).length))) {
    const close = () => (replay ? setReplay(false) : learning ? setLearning(undefined) : leave());
    const systemBack = () => (replay || learning || !router.canGoBack() ? close() : router.back());
    // Ôn bài không đổi tiến độ. Ảnh, hướng quét và bước chụp được giữ; tự chụp chỉ tiếp tục khi bác sĩ bấm lại.
    return (
      <SurfaceContext.Provider value="stage">
        <CaptureBack onBack={systemBack} />
        <CaptureTraining
          key={replay ? 'on' : 'hoc'}
          replay={replay}
          mode={replay ? mode : lessonMode}
          lessons={replay ? lessonsFor(mode) : lessonsLeft(lessonMode!)}
          close={close}
          onLesson={
            replay
              ? undefined
              : (lesson) => {
                  setCourse((old) => old && { ...old, done: [...new Set([...old.done, lesson])] });
                  void captureTraining
                    .complete(me.id, [lesson])
                    .catch(() => setError('Chưa lưu được tiến độ học. Lần sau cần học lại.'));
                }
          }
          done={() => {
            if (replay) return setReplay(false);
            if (learning) begin(learning);
          }}
        />
      </SurfaceContext.Provider>
    );
  }
  if (inCamera && chooseDirection) {
    const close = () => setChooseDirection(false);
    return (
      <SurfaceContext.Provider value="stage">
        <CaptureBack onBack={close} />
        <Screen header={<Header title="Hướng chụp" back onBack={close} />}>
          <DirectionPicker
            select={(value) => {
              setEdge(value);
              if (!mode) prepare('sections');
              else if (shotRef.current) applySet({ ...shotRef.current, scanEdge: value });
              setChooseDirection(false);
              setAuto(!retakeKey && !mode);
            }}
          />
        </Screen>
      </SurfaceContext.Provider>
    );
  }
  const preparing = !mode && !restoring && name === 'capture';
  const currentFrame = revisedFrame ?? editIm?.capture?.framing ?? representative?.capture.framing;
  const browsing =
    shots.find((x) => x.key === browseKey) ??
    shots.find((x) => x.key === shotSet?.representativeKey) ??
    shots[frontIndex(shots.map((s) => s.capture))] ??
    shots[0];
  const browseIndex = shots.indexOf(browsing);
  const seqText = (key: string) => `ảnh ${shots.findIndex((x) => x.key === key) + 1}`;
  const baseSet = () =>
    shotRef.current ??
    newDraft({
      id: 'nd-' + Crypto.randomUUID(),
      by: me!.id,
      scope: scopeFor('new'),
      params: Object.fromEntries(
        Object.entries({ luong, bn, woundId, vung, kv, vt, ben, mat, ngon, mt, ng, ngc, xn, kp }).filter(
          ([, v]) => typeof v === 'string' && v,
        ),
      ) as Record<string, string>,
      patientId: flow === 'B' ? (p?.id ?? null) : patientChoice?.kind === 'existing' ? patientChoice.id : null,
      woundId: w?.id ?? null,
      visitId: null,
      now: new Date().toISOString(),
    });
  /** Mỗi ảnh vừa chụp: kiểm chất lượng trong vùng vết; ảnh mờ không tính vào bộ, không thay ảnh hợp lệ đang có. */
  const onShot = async (shot: CapturedPhoto) => {
    setError('');
    tempUris.current.push(
      shot.uri,
      ...((shot.ar?.depth ? [shot.ar.depth.uri, shot.ar.depth.confidenceUri] : []).filter(Boolean) as string[]),
    );
    setChecking(true);
    setShotMsg(null);
    setPickedShot(null);
    setNoticeKey(null);
    const reading = readShot(shot.uri, shot.width, shot.height).catch(() => ({
      stamps: [],
      readings: [],
      color: noColor('error'),
      evidence: [],
      small: null,
    }));
    // Nhận diện vết chạy cùng lúc với đọc tem, không chờ nhau.
    const recognizing = recognizePhoto(
      shot,
      reading.then(({ stamps, color }) => ({ mode: mode ?? 'standard', whole: !sections, stamps, color })),
    ).then(
      (r) => r.found,
      () => null,
    );
    const { stamps, color, readings, evidence, small } = await reading;
    const found0 = await recognizing;
    const found =
      aiOffAfterCaptureForTest() && found0
        ? { ...found0, found: false, box: null, hull: [], center: null, areaFraction: null, areaCm2: null }
        : found0;
    const inWound: CheckedQuality = small
      ? evaluateCandidates(small.data, small.width, small.height, roiFrom(found), otherRois(found))
      : await analyzeImage(shot.uri, roiFrom(found), otherRois(found)).catch(() => unknownQuality());
    const q = withStamps(inWound, evidence);
    setChecking(false);
    const target = retakeKey;
    if (!q.metrics) {
      setShotMsg({ text: 'Không kiểm tra được độ nét. Hãy chụp lại.', tone: 'warn' });
      setAuto(false);
      void discardTempPhoto([shot.uri]);
      return;
    }
    // Có tem thì chỉ khe tem quyết định ảnh mờ, vết ít chi tiết chỉ là lời nhắc. Ảnh mờ nặng không còn đọc được tem,
    // nên không có tem mà vùng vết cũng thiếu chi tiết thì vẫn coi là mờ.
    if (q.sharpness === 'fail' || (q.sharpness === 'warn' && !stamps.length)) {
      // Ảnh quá tối cũng mất chi tiết như ảnh mờ, nên nêu đúng nguyên nhân để bác sĩ biết cần bật flash.
      const dark = !stamps.length && q.metrics.meanLuma < DARK_LUMA;
      setShotMsg({
        text: target
          ? `Ảnh mới ${dark ? 'quá tối' : 'bị mờ'} nên chưa thay ${seqText(target)}. ${dark ? 'Hãy bật flash hoặc ra vị trí sáng hơn rồi chụp lại.' : 'Hãy giữ yên máy và chụp lại.'}`
          : dark
            ? 'Ảnh quá tối nên chưa dùng được. Hãy bật flash hoặc ra vị trí sáng hơn rồi chụp lại.'
            : 'Ảnh bị mờ nên chưa dùng được. Hãy giữ yên máy và chụp lại.',
        tone: 'warn',
      });
      setAuto(false);
      void discardTempPhoto([shot.uri]);
      return;
    }
    const { previewGrid, ...qualityOnly } = q;
    const cs: CaptureShot = {
      previewGrid,
      key: 'S-' + Crypto.randomUUID().slice(0, 8),
      uri: shot.uri,
      ext: shot.ext,
      takenAt: shot.takenAt ?? new Date().toISOString(),
      width: shot.width,
      height: shot.height,
      captureDate: shot.captureDate,
      ...(shot.target ? { target: shot.target } : {}),
      capture: metadataFor(
        shot,
        found,
        qualityOnly,
        'CAP-' + Crypto.randomUUID(),
        estimateFor(shot, found),
        !!found?.found,
      ),
    };
    const framing = mode && quickFrame(cs.capture, mode, stamps, viewIndex);
    if (framing) {
      commitShot(
        {
          ...cs,
          capture: {
            ...cs.capture,
            framing: { ...framing, color, readings },
            visualReview: {
              framing: false,
              lighting: false,
              sharpness: false,
              reviewedAt: '',
            },
          },
        },
        target,
      );
      return;
    }
    setAuto(false);
    setDetectedStamps(readings);
    setCandidate(cs);
  };
  const commitShot = (cs: CaptureShot, target: string | null) => {
    const now = new Date().toISOString();
    try {
      const cur = baseSet();
      const next = target ? replaceShot(cur, target, cs, now) : addShot(cur, cs, now);
      setCoverage(undefined);
      setCandidate(null);
      setRetakeKey(null);
      const batch = { ...next, scanEdge: stitched ? edge : undefined, checkedPairs: undefined, coveredIds: undefined };
      // Phiếu từng phần đánh giá toàn vết. Khi thay phần đầu, chỉ đổi ảnh tham chiếu và tem.
      if (sections && target && target === cur.representativeKey && cur.annotation && cs.capture.framing) {
        const state: EditSeed = JSON.parse(cur.annotation.state);
        batch.annotation = {
          ...cur.annotation,
          captureId: cs.capture.captureId,
          state: JSON.stringify({
            ...state,
            stampCorners: cs.capture.framing.stamps[0],
            stampDetector: undefined,
            revisedFrame: undefined,
            stampDecision: 'stamp',
            stampSize: FIXED_SIZE,
          }),
        };
      }
      setCoverKey(batch.coverKey);
      const n = batch.shots.length;
      setShotMsg({ text: target ? 'Đã thay ảnh.' : `Đã thêm ảnh ${n}/${SET_MAX}.`, tone: 'done' });
      retakeReturn.current = false;
      if (!sections && target && target === measuredKey) setReturnToForm(false);
      const at = batch.shots.findIndex((x) => x.key === cs.key);
      const warned = shotWarnings(batch.shots, mode ?? 'standard')[at].length > 0;
      if (warned) {
        resumeAuto.current = auto && !target;
        setAuto(false);
        setNoticeKey(cs.key);
      }
      if (n === SET_MAX) {
        setAuto(false);
        // Ưu tiên ảnh chính diện. Thay ảnh phụ không làm đổi ảnh đo.
        const rep =
          batch.shots.find((x) => x.key === batch.representativeKey) ??
          (target === cur.representativeKey && target
            ? cs
            : (isWhole(mode ?? 'standard') && batch.shots[frontIndex(batch.shots.map((s) => s.capture))]) ||
              batch.shots[0]);
        // Ảnh cuối có cảnh báo thì dừng ở bộ ảnh để bác sĩ chọn, chưa sang bước đo.
        if (warned) {
          setNextRep(rep.key);
          applySet(batch);
          setName('capture');
        } else measureRep(batch, rep);
      } else applySet(batch);
    } catch (e) {
      setAuto(false);
      setShotMsg({ text: e instanceof Error ? e.message : String(e), tone: 'warn' });
    }
  };
  const rejectCandidate = () => {
    if (candidate) void discardTempPhoto([candidate.uri]);
    setCandidate(null);
  };
  const startRetake = (key: string, fromSet: boolean) => {
    setNoticeKey(null);
    setAuto(false);
    setRetakeKey(key);
    setPickedShot(null);
    retakeReturn.current = fromSet;
    setShotMsg(null);
    setCameraKey((k) => k + 1);
    setName('capture');
  };
  const cancelRetake = () => {
    setRetakeKey(null);
    if (retakeReturn.current) {
      retakeReturn.current = false;
      setName(returnToForm ? (sections ? 'verify' : 'tissue') : 'set');
    }
  };
  const askRemove = (key: string) =>
    confirmDanger(
      `Xóa ${seqText(key)}?`,
      shots.length - 1 < SET_MIN
        ? `Bộ ảnh sẽ còn ${shots.length - 1} ảnh, chưa đủ ${SET_MIN} ảnh để hoàn tất.`
        : 'Ảnh sẽ bị xóa khỏi bộ ảnh đang chụp.',
      () => {
        setError('');
        setCoverage(undefined);
        setNoticeKey(null);
        const next = removeShot(baseSet(), key, new Date().toISOString());
        applySet({ ...next, coveredIds: undefined });
        setPickedShot(null);
        setName('capture');
        if (key === retakeKey) setRetakeKey(null);
        setShotMsg({
          text:
            next.representativeKey === null &&
            shotRef.current?.representativeKey === null &&
            key === shotSet?.representativeKey
              ? 'Đã xóa ảnh đại diện. Chọn lại ảnh đại diện.'
              : `Đã xóa. Bộ ảnh còn ${next.shots.length} ảnh.`,
          tone: 'done',
        });
      },
      'Xóa ảnh',
      'Giữ ảnh',
    );
  const unit = stitched ? 'phần' : 'ảnh';
  const compactCapture = setMode && name === 'capture';
  const previewIndex = shots.findIndex((s) => s.key === pickedShot);
  const preview = compactCapture && !candidate ? shots[previewIndex] : undefined;
  // Khi camera đang mở, tin này nằm trong ảnh. Khi không còn camera (xem ảnh, đủ 5 ảnh), tin nằm trên hàng nút.
  const shooting = name === 'capture' && setMode && !preparing && !candidate && !preview;
  const cameraOpen = shooting && !restoring && (shots.length < SET_MAX || !!retakeKey);
  const cameraNotice = notice
    ? { testID: 'canh-bao-anh', text: notice, warn: true }
    : advice
      ? { testID: 'truoc-anh-chinh', text: advice, warn: true, hold: true }
      : freshMsg
        ? { testID: 'ket-qua-anh', text: freshMsg.text, warn: true }
        : freshResume
          ? { testID: 'mo-lai-bo-anh', text: freshResume, warn: false }
          : null;
  // Đầu màn, dải ảnh và chân màn chiếm chỗ trước, khung camera lấy phần còn lại và giữ đúng tỷ lệ.
  const layout = stageLayout({
    width: screenWidth,
    ratio: stitched ? SQUARE_RATIO : WHOLE_RATIO,
    gap: space.s,
    available:
      screenHeight -
      (headerHeight || insets.top + nav.height) -
      Math.max(footerHeight || captureUI.shutter, shooting && !cameraOpen ? doneHeight : 0) -
      footerEdge.bottom(insets.bottom, screenHeight) -
      space.m -
      space.l -
      (deviceNoticeHeight && device && deviceWarnings(device).length ? deviceNoticeHeight + space.s : 0),
  });
  const markSeen = (index: number) =>
    setSeenWarnings(
      (old) =>
        new Set([
          ...old,
          ...warningKeys(
            shots.map((s) => s.key),
            warned,
            index,
          ),
        ]),
    );
  const continueAfterNotice = () => {
    markSeen(noticeIndex);
    setNoticeKey(null);
    if (shots.length < SET_MAX) {
      if (resumeAuto.current) setAuto(true);
      return;
    }
    const rep = shots.find((s) => s.key === nextRep) ?? browsing;
    setNextRep(null);
    if (shotRef.current && rep) measureRep(shotRef.current, rep);
  };
  const finishShooting = () => {
    setError('');
    if (shots.length < SET_MIN) {
      setShotMsg({ text: `Cần tối thiểu ${SET_MIN} ảnh hợp lệ để hoàn tất.`, tone: 'warn' });
      return;
    }
    setRetakeKey(null);
    setPickedShot(null);
    if (shotSet && browsing) measureRep(shotSet, browsing);
  };
  const measureRep = (batch: CaptureSetDraft, rep: CaptureShot) => {
    const nextSet = chooseRepresentative(batch, rep.key, new Date().toISOString());
    const blocker =
      measureBlocker(nextSet) ??
      protocolProblem([rep.capture, ...nextSet.shots.filter((s) => s.key !== rep.key).map((s) => s.capture)]);
    if (blocker) {
      applySet(batch);
      setName('set');
      setError(blocker);
      return;
    }
    if (nextSet !== shotSet) applySet(nextSet);
    // Hai mặt: đo từng mặt trước, rồi mới mở phiếu.
    const toForm = stitched || (planes && !facesPending(nextSet.shots));
    if (sections) setReturnToForm(toForm && (stitched || !!batch.annotation?.criteria));
    setCapabilities(rep.capture.capabilities);
    setReviewPhoto(null);
    setBrowseKey(rep.key);
    if (measuredKey !== rep.key || photo?.uri !== rep.uri) {
      resetMarks();
      captureId.current = rep.capture.captureId;
      setAnalyzing(!sections);
      setCandidateIndex(0);
      setPhotoWound(null);
      setQuality(sections ? rep.capture.quality : unknownQuality());
      setPhoto(shotPhoto(rep));
      setMeasuredKey(rep.key);
      const dr = batch.annotation;
      if (dr && dr.captureId === rep.capture.captureId && restoreMarks(dr.state)) {
        if (dr.criteria && (dr.inForm ?? (JSON.parse(dr.state) as EditSeed).step === 'tissue'))
          setReturnToForm(!planes || toForm);
        setError('');
        return;
      }
    }
    if (batch.annotation?.criteria && batch.annotation.captureId === rep.capture.captureId) {
      setName(sections ? 'verify' : 'tissue');
      setReturnToForm(!planes || toForm);
      return;
    }
    const frame = rep.capture.framing!;
    setFrameFit(sections ? 'beyond' : 'within');
    setPartialKept(sections);
    setStampDecision('stamp');
    setStampCorners(frame.stamps[0]);
    setStampSize(FIXED_SIZE);
    setError('');
    setErrors({});
    setName(sections ? 'verify' : 'outline');
  };
  const selectRep = () => {
    if (!shotSet || !browsing) return;
    if (browsing.capture.referenceOnly) {
      setError('Chọn ảnh có tem để đo.');
      return;
    }
    const select = () => measureRep(shotSet, browsing);
    if (shotSet.representativeKey !== browsing.key && (photo || shotSet.annotation)) {
      confirmDanger(
        'Đổi ảnh đo?',
        'Cần đo và gán nhãn lại. Thông tin vết thương và đánh giá nhập tay được giữ lại.',
        select,
        'Đổi và đo lại',
        'Giữ ảnh cũ',
      );
    } else select();
  };
  const discardSet = () =>
    confirmDanger(
      `Xóa ${shots.length} ảnh đã chụp?`,
      'Viền, số đo và phiếu đang làm của lần khám này cũng bị xóa. Hồ sơ đã lưu không thay đổi.',
      () => {
        setReturnToForm(false);
        const id = shotRef.current?.id;
        shotRef.current = null;
        setShotSet(null);
        setDraftSave('idle');
        setRetakeKey(null);
        setPickedShot(null);
        setMeasuredKey(null);
        setPhoto(null);
        resetMarks();
        setAuto(false);
        setCoverKey(undefined);
        setCoverage(undefined);
        setNoticeKey(null);
        setError('');
        prepare(undefined);
        setLargeKind(false);
        setShotMsg(null);
        setName('capture');
        if (id) void dropCaptureDraft(id).catch(() => undefined);
      },
      'Xóa bộ ảnh',
      'Giữ lại',
    );

  const onCaptured = (shot: CapturedPhoto) => {
    if (setMode) return onShot(shot);
    tempUris.current.push(
      shot.uri,
      ...((shot.ar?.depth ? [shot.ar.depth.uri, shot.ar.depth.confidenceUri] : []).filter(Boolean) as string[]),
    );
    captureId.current = 'CAP-' + Crypto.randomUUID();
    setAnalyzing(true);
    setCandidateIndex(0);
    setPhotoWound(null);
    setQuality(unknownQuality());
    setError('');
    setErrors({});
    resetMarks();
    setPhoto(shot);
    setName('fit');
  };
  /** Bỏ ảnh hiện tại, mở lại camera cho cùng bệnh nhân, vết và lần khám; mọi dấu thuộc ảnh cũ bị xóa. */
  const dropPhoto = (prefer: 'camera' | 'library' | undefined) => {
    const old = photo;
    setRetakeFrom(prefer);
    setCameraKey((k) => k + 1);
    setPhoto(null);
    setCandidateIndex(0);
    setPhotoWound(null);
    captureId.current = null;
    setName('capture');
    setError('');
    setErrors({});
    resetMarks();
    if (old) void discardTempPhoto([old.uri]);
  };
  const retakeNow = () =>
    setMode && measuredKey
      ? startRetake(measuredKey, true)
      : dropPhoto(photo?.imageSource === 'gallery' ? 'library' : 'camera');
  const retake = () =>
    setMode || blurry || frameFit === 'beyond'
      ? retakeNow()
      : confirmDanger(
          'Bỏ ảnh vừa chụp?',
          'Ảnh chưa lưu và các dấu đã đặt sẽ bị xóa.',
          () => dropPhoto(undefined),
          'Bỏ và chụp lại',
          'Ở lại',
        );
  const choosingSet = (setMode && name === 'capture') || name === 'set';
  const sameRepresentative = () =>
    !!measuredKey &&
    shotSet?.representativeKey === measuredKey &&
    shots.some((x) => x.key === measuredKey && x.capture.captureId === captureId.current);
  const saveAndLeave = async () => {
    setDraftMenu(false);
    setBusy(true);
    try {
      // Khi lùi về bộ ảnh, chỉ giữ các dấu thuộc đúng ảnh đại diện đang chọn.
      const state = draftState(choosingSet ? (sections ? 'verify' : 'outline') : name);
      if (editIm) await setLabelDraft(editIm.id, { step: name, state });
      else if (shotRef.current && captureId.current && sameRepresentative()) {
        await persistSet({
          ...shotRef.current,
          annotation: {
            captureId: captureId.current,
            state,
            inForm: false,
            criteria: criteriaForMarks(shotRef.current.annotation),
          },
          updatedAt: new Date().toISOString(),
        });
      } else throw new Error();
      leave();
    } catch {
      notify('Chưa lưu được phần đang làm', 'Hãy thử lại trước khi thoát.');
    } finally {
      setBusy(false);
    }
  };
  const cancel = (ask?: boolean) => {
    if (editing) {
      // Hủy: bỏ phần đang gán (kể cả nháp làm dở), nhãn đã lưu của ảnh giữ nguyên.
      const drop = () => {
        void setLabelDraft(editIm!.id, null).catch(() => undefined);
        leave();
      };
      if (!editDirty && !resumeDraft) {
        drop();
        return;
      }
      confirmDanger(
        'Hủy chỉnh nhãn?',
        'Phần vừa sửa sẽ bị bỏ. Nhãn đã lưu được giữ nguyên.',
        drop,
        'Hủy chỉnh nhãn',
        'Ở lại',
      );
      return;
    }
    if (saved) {
      leave();
      return;
    }
    // Ảnh và dấu tự lưu; thoát giữa chừng thì lần khám vẫn chưa hoàn tất, mở lại vào đúng bước dở.
    if (setMode && shots.length && draftSave !== 'saved') {
      setDraftMenu(true);
      return;
    }
    if (setMode && shots.length) {
      confirmDanger(
        LEAVE_VISIT.title,
        LEAVE_VISIT.message,
        () => {
          if (sameRepresentative()) void saveAndLeave();
          else leave();
        },
        'Thoát',
        'Ở lại',
      );
      return;
    }
    if (!photo) {
      // Lệnh quay lại của Android: để màn tự hỏi trước khi rời.
      if (ask && router.canGoBack()) router.back();
      else leave();
      return;
    }
    confirmDanger('Hủy lần chụp?', 'Ảnh và thông tin chưa lưu sẽ bị xóa.', leave, 'Hủy lần chụp', 'Ở lại');
  };
  const parsedArea = () => {
    if (!areaText.trim()) return { ok: true as const, value: null };
    const r = parseArea(areaText);
    return r.ok ? { ok: true as const, value: r.value } : { ok: false as const, error: r.error };
  };
  const keptOutline = measuring && outline && outlineFor !== null ? outline : null;
  const outlineUndecided = outlineFor === null || outlineFor !== targetVersion;

  const metadata = (): CaptureMetadata =>
    metadataFor(
      photo!,
      photoWound,
      selected?.quality ?? quality,
      representative!.capture.captureId,
      estimate,
      detected,
      selected?.roi,
      selectedGate?.allowed ? gateRecord(selectedGate, new Date().toISOString()) : undefined,
    );
  /** Siêu dữ liệu chụp của một ảnh (ảnh đại diện lúc lưu, hoặc mỗi ảnh của bộ ngay khi đạt kiểm tra chất lượng). */
  const metadataFor = (
    shot: CapturedPhoto,
    found: RecognitionResult | null,
    q: CheckedQuality,
    capId: string,
    est: ReturnType<typeof estimateFor>,
    det: boolean,
    roi = q.checkedRoi ?? roiFrom(found),
    gate = shot.gate,
  ): CaptureMetadata => {
    const photoWound = sections ? null : found,
      quality = { ...q },
      estimate = sections ? null : est,
      detected = !sections && det,
      hit = shot.ar?.centerHit;
    delete quality.previewGrid;
    const now = new Date().toISOString();
    return {
      schemaVersion: shot.ar ? '1.1' : '1.0',
      captureId: capId,
      sessionId: shot.sessionId,
      selectedFrameId: 'PHOTO-' + Crypto.randomUUID(),
      shutter: shot.shutter ?? {
        trigger: shot.imageSource === 'gallery' ? 'gallery' : 'manual',
        stabilitySource: null,
        holdMs: null,
        sceneConfirmed: shot.imageSource !== 'gallery',
      },
      imageSource: shot.imageSource,
      mode: shot.ar ? 'ar_photo' : 'guided_photo',
      width: shot.width,
      height: shot.height,
      capturedAt: shot.takenAt,
      recordedAt: now,
      sourceDateKnown: shot.sourceDateKnown,
      roi,
      roiCoordinates: 'saved_image_normalized',
      previewGuideMapped: false,
      quality,
      capabilities: capabilities!,
      visualReview: { framing: true, lighting: true, sharpness: true, reviewedAt: now },
      distance: hit
        ? { valueM: hit.centerDistanceM, source: distanceSource(hit.centerSource), status: 'estimated' }
        : { valueM: null, source: 'none', status: 'unavailable' },
      automaticMeasurement: automaticMeasurement(photoWound, estimate, !!shot.ar, detected),
      manualReference: { areaCm2: null, method: null, confirmedBy: null, confirmedAt: null },
      geometry: null,
      ...(photoWound?.found && photoWound.box && photoWound.areaFraction !== null
        ? {
            wound: {
              detector: photoWound.modelId,
              modelVersion: photoWound.modelVersion,
              confidence: photoWound.confidence,
              areaCm2: photoWound.areaCm2 ?? estimate?.areaCm2 ?? null,
              box: photoWound.box,
              hull: photoWound.hull,
              areaFraction: photoWound.areaFraction,
              ...(photoWound.contrast !== null ? { contrast: photoWound.contrast } : {}),
            },
          }
        : {}),
      ...(shot.ar ? { ar: shot.ar } : {}),
      gate,
    };
  };

  // Kiểm từng màn trước khi sang màn sau. Lỗi hiện ngay tại màn.
  const needsTissueReview = regions.length > 0 && !tissueDone;
  const stepErrors = (n: StepName): typeof errors => {
    if (n === 'capture') return {};
    if (n === 'fit') {
      if (!frameFit) return { verify: 'Chọn một loại: nằm trọn khung, quá lớn, vết đã đóng hoặc chỉ ghi nhận ảnh.' };
      if (frameFit === 'beyond' && !partialKept) return { verify: 'Chọn Chụp lại hoặc Lưu ảnh.' };
      if (frameFit !== 'within' && !sections) return {};
      if (stampDecision === 'none') return {};
      // Ảnh đã có (mở từ hồ sơ hoặc phiếu để sửa viền, vùng mô): chưa quyết định tem là trạng thái "Chưa hiệu chuẩn", không chặn lưu nhãn.
      if (editing && stampDecision === null) return {};
      if (stampDecision !== 'stamp') return { verify: 'Xác nhận vị trí tem hoặc chọn lý do không dùng tem.' };
      const e = stampProblem();
      return e ? { verify: e } : {};
    }
    if (n === 'head')
      return headDecision ? {} : { verify: 'Chạm về phía đầu bệnh nhân, hoặc chọn “Bỏ qua hướng đầu”.' };
    if (n === 'outline') {
      if (outlineFor === null)
        return {
          verify:
            sFit === 'contains_target'
              ? 'Chọn Xác nhận đường viền hoặc Chỉnh đường viền.'
              : 'Chọn Khoanh thủ công để vẽ đường viền.',
        };
      if (outlineFor !== targetVersion) return { verify: 'Kiểm tra và xác nhận lại đường viền.' };
      return {};
    }
    if (n === 'tissue') {
      if (name !== 'tissue' && needsTissueReview) return { verify: 'Kiểm tra lại các vùng mô trước khi lưu.' };
      const pr = regionProblems(regions);
      return pr.length ? { verify: pr[0] } : {};
    }
    if (n === 'verify') {
      if (!measuring) return {};
      if (currentFrame && !approved && !areaText.trim() && !unavailableReason.trim())
        return { verify: 'Kiểm tra bờ và tem hoặc đo lại.' };
      const a = parsedArea();
      if (!a.ok) return { verify: a.error };
      const e = verificationProblem(
        {
          status: verify as VerificationStatus,
          referenceAreaCm2: a.value,
          referenceMethod: a.value === null ? null : method || null,
        },
        detected ? ({ wound: {} } as CaptureMetadata) : undefined,
      );
      return e ? { verify: e } : {};
    }
    return {};
  };
  // Trở về nơi bắt đầu sửa sau khi đã kiểm tra các dấu phụ thuộc.
  const editDestination = (from: StepName): StepName | null => {
    if (!returnTo) return null;
    const remaining = local.slice(local.indexOf(from) + 1);
    if (remaining.includes('outline') && outlineUndecided) return 'outline';
    if (currentFrame && remaining.includes('verify')) return 'verify';
    if (remaining.includes('tissue') && needsTissueReview) return 'tissue';
    return returnTo;
  };
  const goNext = (from: StepName = name) => {
    // Hỏi ảnh đo ngay sau khi duyệt viền, để ảnh chưa đạt được chụp lại trước khi gán vùng mô và điền phiếu.
    if (!editing && !sections && from === 'verify' && setMode && !photoAnswer) {
      setAskPhoto(true);
      return;
    }
    advance(from);
  };
  const advance = (from: StepName) => {
    const nxt = editDestination(from) ?? local[local.indexOf(from) + 1];
    if (!nxt) return;
    if (!editing && nxt === 'tissue' && !needsTissueReview) {
      setName('tissue');
      setReturnToForm(true);
      return;
    }
    if (!editing && (nxt === 'assess' || nxt === 'review')) {
      openAssessment();
      return;
    }
    if (nxt === returnTo || nxt === 'review') setReturnTo(null);
    setName(nxt);
  };
  const next = () => {
    if (name === 'fit' && (analyzing || blurry)) {
      if (blurry)
        setError(
          missingQuality ? 'Không kiểm tra được độ nét. Chụp lại để tiếp tục.' : 'Ảnh bị mờ. Chụp lại để tiếp tục.',
        );
      return;
    }
    const e = stepErrors(name);
    setErrors(e);
    if (Object.keys(e).length) {
      setError(Object.values(e)[0] ?? 'Còn mục cần chọn ở bước này.');
      return;
    }
    setError('');
    if (name === 'tissue') setTissueDone(true);
    goNext();
  };
  const back = () => {
    setError('');
    setErrors({});
    const prev = local[idx - 1];
    if (!prev) return;
    setName(
      setMode && (prev === 'fit' || (name === 'verify' && prev === 'outline' && currentFrame?.whole)) ? 'set' : prev,
    );
  };
  const goTo = (n: StepName) => {
    setError('');
    setErrors({});
    setReturnTo(!editing ? null : name === 'verify' ? 'verify' : 'review');
    // Giữ mục tem riêng để tra cứu trên màn Kiểm chứng và Xem lại.
    setName(n === 'calib' ? 'fit' : n);
  };
  // Luồng gán nhãn ảnh đã có: mỗi lần đổi bước, giữ phần đang gán làm nháp (mở lại tiếp tục được sau gián đoạn).
  const restoreMarks = (state: string, savedStep?: StepName) => {
    try {
      const st = JSON.parse(state) as EditSeed;
      // Nháp bộ ảnh cũ chỉ lưu được ở bước gán vùng mô.
      const sequence = captureSteps(flow, st.frameFit, st.partialKept, st.partialMarking, sections);
      const steps = !editing
        ? sequence
        : labelEditSteps(st.frameFit, st.partialKept, st.partialMarking, !!editIm?.capture?.framing, sections);
      const requested = savedStep ?? st.step ?? 'tissue';
      const step = resumeMarkStep(
        steps,
        !editing && requested === 'fit' && st.stampDecision === 'stamp' ? (sections ? 'verify' : 'outline') : requested,
      );
      setDrawing(step === 'outline' && st.drawing ? { ...st.drawing, history: [] } : null);
      setManual(step === 'verify' || step === 'outline' ? (st.manual ?? null) : null);
      setInitialRegion(st.working ?? null);
      setEditorKey((k) => k + 1);
      setFitDrafts(st.fitDrafts ?? {});
      setReturnTo(editing ? (st.returnTo ?? null) : null);
      setFrameFit(st.frameFit ?? (editing ? defaultFit(editIm) : null));
      setPartialKept(st.partialKept);
      setPartialMarking(st.partialMarking);
      setTargetSkipped(st.targetSkipped);
      setCandidateIndex(st.candidateIndex ?? 0);
      setTarget(editing ? st.target : null);
      setTargetVersion(st.targetVersion ?? 0);
      setHead(st.head);
      setHeadDecision(st.headDecision);
      setOutline(st.outline);
      setOutlineFor(st.outlineFor);
      setPhotoAnswer(st.photoAnswer);
      approve(!!st.approved);
      setAB(st.ab);
      reviseFrame(st.revisedFrame);
      setVerify(st.verify);
      setUnavailableReason(st.unavailableReason ?? '');
      setNoMeasure(
        st.noMeasure ??
          (sections &&
            !!shotSet?.annotation?.criteria?.entries['size-area'] &&
            shotSet.annotation.criteria.entries['size-area'].status === 'unable'),
      );
      setAreaText(st.areaText);
      setMethod(st.method);
      setIndep(st.indep);
      setReason(st.reason ?? null);
      setRegions(st.regions);
      setTissueDone(st.tissueDone);
      setStampDetector(st.stampDetector);
      setStampCorners(st.stampCorners ?? []);
      setStampSize(st.stampSize?.kind ? st.stampSize : st.stampDecision === 'stamp' ? UNKNOWN_SIZE : FIXED_SIZE);
      setStampDecision(st.stampDecision ?? null);
      setStampReason(st.stampReason ?? null);
      setName(step);
      return true;
    } catch {
      return false;
    }
  };
  const resume = () => {
    if (!resumeDraft) return;
    restoreMarks(resumeDraft.state, (resumeDraft.step as StepName) || 'fit');
    setResumeDraft(null);
  };
  const restart = () => {
    labelWrite.current++;
    setLabelSave('ok');
    if (editIm) void setLabelDraft(editIm.id, null).catch(() => undefined);
    setResumeDraft(null);
  };

  const confirmSuggestion = () => {
    if (!proposed || sFit !== 'contains_target') return;
    if (targetProblem) {
      setError(targetProblem);
      return;
    }
    // Giữ nguyên dự đoán ban đầu, lưu riêng viền đã xác nhận để đo và mở lại.
    resetReview();
    setTissueDone(false);
    setOutline({ points: proposed, source: 'seeded', start: proposed });
    setVerify(detected ? 'not_reviewed' : 'no_result');
    setOutlineFor(targetVersion);
    setError('');
    goNext('outline');
  };
  /** Chạm vào vết trên ảnh đã chụp để tìm lại viền. Không ra viền thì giữ nguyên gợi ý đang có. */
  const canTap = !sections && !analyzing && !keptOutline && outlineUndecided && !drawing && frameFit !== 'beyond';
  const findAt = async (point: Point) => {
    if (!photo || tapped === 'searching') return;
    const uri = photo.uri;
    setTapState({ uri, status: 'searching' });
    setError('');
    const base = wholePhoto.current?.uri === uri ? wholePhoto.current.result : null;
    const found = await recognizeAt(base, photo, point, (currentFrame ?? editIm?.capture?.framing)?.stamps);
    if (shownUri.current !== uri) return;
    setTapState({ uri, status: found ? 'found' : 'missed' });
    if (!found) return;
    resetReview();
    setCandidateIndex(0);
    setAiFailed(false);
    setPhotoWound(found);
    const dr = shotRef.current;
    if (!editing && dr)
      applySet({
        ...dr,
        updatedAt: new Date().toISOString(),
        shots: dr.shots.map((s) => (s.key === measuredKey ? { ...s, target: point } : s)),
      });
  };
  const openDraw = () => {
    const start =
      outline?.points ?? (verify === 'match' && outlineFor === targetVersion && aiHull ? aiHull : (proposed ?? []));
    const source: DraftOutline['source'] =
      outline?.source ?? (start === proposed ? 'seeded' : start.length >= 3 ? 'ai_edited' : 'manual');
    setDrawing({ before: outline, history: [], mode: 'free' });
    setOutline({ points: start, source, start: outline?.start ?? start });
    setError('');
  };
  const cancelDraw = () => {
    setOutline(drawing?.before ?? null);
    setDrawing(null);
    setError('');
  };
  const finishDraw = () => {
    if (drawing?.mode) return;
    if (!outline || outline.points.length < 3) {
      setError('Đường viền cần ít nhất 3 điểm.');
      return;
    }
    const pts = outline.points;
    if (pts.some(([x, y]) => !(x >= 0 && x <= 1 && y >= 0 && y <= 1))) {
      setError('Điểm nằm ngoài ảnh.');
      return;
    }
    if (selfIntersects(pts) || !polygonArea(pts)) {
      setError('Điều chỉnh các điểm để đường viền khép kín và không tự cắt.');
      return;
    }
    if (drawing?.before?.points !== pts) {
      resetReview();
      setTissueDone(false);
      setAreaText('');
      setMethod('');
    }
    setVerify(detected ? (outline.source === 'ai_edited' ? 'mismatch' : 'not_reviewed') : 'no_result');
    setOutlineFor(targetVersion);
    setDrawing(null);
    setError('');
  };
  const dropOutline = () =>
    confirmDanger(
      'Bỏ đường viền?',
      'Điểm chọn và các vùng mô được giữ lại để kiểm tra. Có thể khoanh lại hoặc tiếp tục mà không có đường viền.',
      () => {
        resetReview();
        setOutline(null);
        setOutlineFor(null);
        setVerify('');
        setTissueDone(false);
        setError('');
        setErrors({});
      },
      'Bỏ đường viền',
      'Giữ lại',
    );
  const continueWithoutOutline = () => {
    resetReview();
    setVerify(detected ? 'not_reviewed' : 'no_result');
    setOutline(null);
    setOutlineFor(targetVersion);
    setError('');
    goNext('outline');
  };

  // Hiệu chuẩn tem. Ảnh gốc giữ nguyên; tọa độ góc 0..1; kích thước ảnh gốc theo pixel.
  const imgW = photo?.width || 1,
    imgH = photo?.height || 1;
  const checkingStamp = name === 'fit' && frameFit === 'within' && !analyzing && !blurry;
  const stampProblem = () =>
    quadProblem(stampCorners, imgW, imgH) ?? (stampSize.kind ? sizeProblem(stampSizeOf(stampSize)) : null);
  const scanAgain = () => {
    setAttempt((n) => n + 1);
    setStampDecision(null);
    setStampReason(null);
    setStampDetector(undefined);
    setStampCorners([]);
    setNoStampOpen(false);
    setError('');
    setErrors({});
  };
  const confirmStamp = () => {
    if (!checkingStamp || !suggestion) return;
    const e = quadProblem(suggestion, imgW, imgH);
    if (e) {
      setError(e);
      setErrors({ verify: e });
      return;
    }
    resetReview();
    setStampSize(FIXED_SIZE);
    setStampCorners(suggestion);
    setStampDetector(STAMP_DETECTOR);
    setStampDecision('stamp');
    setStampReason(null);
    setNoStampOpen(false);
    setError('');
    setErrors({});
    goNext('fit');
  };
  const chooseNoStamp = (r: NoStampReason) => {
    if (!checkingStamp) return;
    setStampCorners([]);
    setStampDetector(undefined);
    setStampDecision('none');
    setStampReason(r);
    setNoStampOpen(false);
    setError('');
    setErrors({});
    goNext('fit');
  };
  const stampInput = (): StampInput | undefined => {
    if ((!sections && frameFit !== 'within') || !photo) return undefined;
    if (stampDecision === 'none')
      return { kind: 'none', reason: stampReason ?? 'no_stamp', imageWidth: imgW, imageHeight: imgH };
    if (stampDecision === 'stamp' && !stampSize.kind)
      return {
        kind: 'pending_size',
        detector: stampDetector,
        corners: stampCorners,
        imageWidth: imgW,
        imageHeight: imgH,
      };
    if (stampDecision === 'stamp')
      return {
        kind: 'stamp',
        detector: stampDetector,
        corners: stampCorners,
        size: stampSizeOf(stampSize),
        imageWidth: imgW,
        imageHeight: imgH,
      };
    return undefined;
  };
  const stampCal: StampCalibration | null = (() => {
    if (stampDecision !== 'stamp' || !stampSize.kind || !photo) return null;
    try {
      return buildStampCalibration({
        imageId: 'xem-truoc',
        corners: stampCorners,
        size: stampSizeOf(stampSize),
        imageWidth: imgW,
        imageHeight: imgH,
        by: me.id,
        at: '',
      });
    } catch {
      return null;
    }
  })();

  const saveLabels = async () => {
    if (saveLock.current || !editIm) return;
    for (const n of local) {
      const e = stepErrors(n);
      if (Object.keys(e).length) {
        setErrors(e);
        setReturnTo('review');
        setName(n);
        setError(Object.values(e)[0] ?? 'Còn mục cần chọn.');
        return;
      }
    }
    saveLock.current = true;
    setBusy(true);
    setError('');
    try {
      const a = parsedArea();
      const keepOrientation = frameFit === 'within' || frameFit === 'beyond';
      await saveImageMarks({
        imageId: editIm.id,
        frameFit: frameFit ?? 'within',
        target: keepOrientation ? target : null,
        head: keepOrientation && headDecision === 'set' ? head : null,
        outline: keptOutline ? { points: keptOutline.points, source: keptOutline.source } : null,
        verification: measuring
          ? {
              status: (verify || 'no_result') as VerificationStatus,
              referenceAreaCm2: a.ok ? a.value : null,
              referenceMethod: a.ok && a.value !== null ? method : null,
            }
          : null,
        lines: measuring ? (editIm.lines ?? null) : null,
        dims: measuring ? (editIm.dims ?? null) : null,
        ...(frameFit === 'beyond' && indep
          ? { independentArea: { areaCm2: indep.areaCm2, method: indep.method, confirmed: true } }
          : {}),
        tissue: { regions: frameFit === 'within' || frameFit === null ? regions : [], confirm: false },
        review: {
          accepted: approved,
          segment: unavailableReason.trim() ? undefined : ab,
          unavailableReason: unavailableReason.trim() || undefined,
          framing: currentFrame,
        },
        ...(stampInput() ? { stamp: stampInput() } : {}),
      });
      allowLeave();
      setSaveFailed(false);
      setSaved(true);
      // Lưu xong về đúng ảnh vừa gán nhãn (màn một lần khám).
      afterShot(() => {
        if (router.canGoBack()) router.back();
        else router.replace({ pathname: '/wounds/[id]', params: { id: editIm.woundId, anh: editIm.id } });
      });
    } catch (e) {
      setSaveFailed(true);
      notify(
        'Chưa lưu được',
        `Lỗi khi lưu${e instanceof Error && e.message ? `: ${e.message.replace(/[.\s]+$/, '')}` : ''}. Các dấu đã đặt vẫn còn. Hãy thử lưu lại.`,
      );
      saveLock.current = false;
    } finally {
      setBusy(false);
    }
  };

  /** Phần bộ ảnh gửi kèm khi lưu. Mã bộ và mã ảnh do kho cấp. */
  const setPart = (batch: CaptureSetDraft, repIdx: number): NonNullable<CaptureRecordInput['set']> => ({
    id: '',
    coverSeq:
      (batch.coverKey && batch.shots.some((s) => s.key === batch.coverKey)
        ? batch.shots.findIndex((s) => s.key === batch.coverKey)
        : repIdx) + 1,
    ...(sections ? { coverageConfirmed: false } : {}),
    repSeq: repIdx + 1,
    history: batch.history,
    supporting: batch.shots.flatMap((x, i) => (i === repIdx ? [] : [{ id: '', seq: i + 1, photo: shotInput(x) }])),
  });
  const shotInput = (x: CaptureShot): CaptureRecordInput['photo'] => ({
    uri: x.uri,
    ext: x.ext,
    captureDate: x.captureDate ?? x.takenAt.slice(0, 10),
    capture: x.capture,
  });
  const subjectInput = (): Pick<CaptureRecordInput, 'flow' | 'patient' | 'wound'> => ({
    flow: flow === 'A' ? 'new_wound' : 'existing_wound',
    patient: flow === 'A' ? patientChoice! : { kind: 'existing', id: p!.id },
    // Vị trí đã xác nhận trước khi chụp; nguyên nhân bổ sung sau ở hồ sơ vết (không hỏi trong buồng chụp).
    // Nguyên nhân, thời điểm khởi phát khai báo ở màn vết thương mới (Bước 3) đi kèm khi tạo vết.
    wound:
      flow === 'A'
        ? {
            kind: 'new',
            locationCode: loc as LocationCode,
            ...(locDetail.trim() ? { locationDetail: locDetail.trim() } : {}),
            ...(paramCause ? { cause: paramCause } : {}),
            ...(kp ? { onsetDate: kp } : {}),
          }
        : { kind: 'existing', id: w!.id },
  });
  /** Bộ ảnh kèm viền, số đo và vùng mô đang có trên ảnh đo. */
  const markedInput = (): CaptureRecordInput => {
    const a = parsedArea();
    return {
      photo: {
        uri: photo!.uri,
        ext: photo!.ext,
        captureDate: photo!.captureDate,
        capture: {
          ...(sections ? representative!.capture : metadata()),
          visualReview: representative!.capture.visualReview,
          framing: currentFrame,
          ...(currentFrame?.whole && !regions.length && reason?.trim()
            ? { tissueUnavailableReason: reason.trim() }
            : {}),
        },
      },
      ...subjectInput(),
      // Vết thương quá lớn, vết đã đóng, chỉ ghi nhận ảnh: không kiểm chứng viền, không diện tích (không tự ghi 0), không đường viền.
      verification: measuring
        ? {
            status: verify as VerificationStatus,
            referenceAreaCm2: a.ok ? a.value : null,
            referenceMethod: a.ok && a.value !== null ? method : null,
          }
        : { status: 'no_result', referenceAreaCm2: null, referenceMethod: null },
      labels: null,
      // Vết thương quá lớn: số đo toàn vết đo độc lập, bác sĩ đã xác nhận phương pháp ở màn Ghi số đo thủ công.
      ...(frameFit === 'beyond' && indep
        ? { independentArea: { areaCm2: indep.areaCm2, method: indep.method, confirmed: true } }
        : {}),
      outline: keptOutline,
      // Chỉ lưu vùng mô. Không xác nhận nhãn huấn luyện trong luồng chụp thử.
      ...(frameFit === 'within' && regions.length ? { tissue: { regions, confirm: false } } : {}),
      review: {
        accepted: approved,
        segment: unavailableReason.trim() ? undefined : ab,
        unavailableReason: unavailableReason.trim() || undefined,
        framing: currentFrame,
      },
      ...(stampInput() ? { stamp: stampInput() } : {}),
      marks: {
        frameFit: frameFit ?? 'within',
        target: null,
        head: null,
        lines: null,
        dims: null,
      },
      ...(shotSet
        ? {
            set: setPart(
              shotSet,
              shotSet.shots.findIndex((x) => x.key === measuredKey),
            ),
          }
        : {}),
    };
  };
  /** Bộ ảnh chưa đo: chỉ có ảnh và tem. */
  const plainInput = (batch: CaptureSetDraft, rep: CaptureShot): CaptureRecordInput => ({
    ...subjectInput(),
    photo: shotInput(rep),
    verification: { status: 'no_result', referenceAreaCm2: null, referenceMethod: null },
    labels: null,
    outline: null,
    stamp: {
      kind: 'stamp',
      corners: rep.capture.framing?.stamps[0] ?? [],
      size: stampSizeOf(FIXED_SIZE),
      imageWidth: rep.capture.width,
      imageHeight: rep.capture.height,
    },
    marks: { frameFit: sections ? 'beyond' : 'within', target: null, head: null, lines: null, dims: null },
    set: setPart(batch, batch.shots.indexOf(rep)),
  });
  const savePhotos = async (onSaved?: () => void) => {
    const batch = shotRef.current;
    if (!batch || saveLock.current) return;
    saveLock.current = true;
    setBusy(true);
    setError('');
    try {
      const measuring = photo && capabilities ? batch.shots.find((x) => x.key === measuredKey) : undefined;
      const input = measuring ? markedInput() : plainInput(batch, browsing);
      // Viền gợi ý chưa khớp vết, hoặc kết quả chưa chọn, thì chưa phải câu trả lời của bác sĩ.
      if (targetProblem && input.outline?.source === 'seeded') input.outline = null;
      if (!input.verification?.status)
        input.verification = { status: 'no_result', referenceAreaCm2: null, referenceMethod: null };
      if (photoAnswer) {
        input.imageQuality = photoAnswer.quality;
        if (photoAnswer.quality === 'fail') input.imageQualityReason = photoAnswer.reason;
      }
      if (input.set && coverKey) input.set.coverSeq = batch.shots.findIndex((x) => x.key === coverKey) + 1 || undefined;
      if (input.set && sections && coverageReady) {
        input.set.coverage = coverage;
        input.set.coverageConfirmed = coverage?.status === 'full';
      }
      const notes = batch.annotation?.criteria;
      if (sections) input.independentArea = readIndependent(notes?.independent, true).value;
      if (input.wound.kind === 'new' && notes?.newWound) {
        const { cause, onset: text, onsetUnknown } = notes.newWound;
        const onset = readOnset(text ?? '', todayIso(), onsetUnknown);
        if (!causeProblem(cause)) input.wound.cause = { group: cause.group!, subtype: cause.subtype ?? null };
        if (!onset.error) {
          delete input.wound.onsetDate;
          Object.assign(input.wound, onset.value ? { onsetDate: onset.value } : { onsetUnknown: true });
        }
      }
      const r = await saveCaptureRecord(input, batch, true);
      onSaved?.();
      allowLeave();
      setSaved(true);
      success('Đã lưu 5 ảnh', 'Bộ ảnh chưa có phiếu đánh giá.');
      if (r.captureSetId)
        router.replace({
          pathname: '/visits/[visitKey]',
          params: { visitKey: r.captureSetId, patientId: r.patientId, woundId: r.woundId },
        });
      else router.replace({ pathname: '/wounds/[id]', params: { id: r.woundId } });
    } catch (e) {
      notify('Chưa lưu được bộ ảnh', e instanceof Error ? e.message : 'Ảnh vẫn còn trong bản nháp. Hãy thử lại.');
    } finally {
      saveLock.current = false;
      setBusy(false);
    }
  };
  const askSavePhotos = (onSaved?: () => void) =>
    confirm(
      SAVE_PHOTOS,
      [
        'Bộ ảnh vào hồ sơ với trạng thái “Chưa đánh giá”, mở lại để điền phiếu bất cứ lúc nào. Sau khi lưu không chụp lại từng ảnh được.',
        sections && !coverageReady && 'Độ phủ của 5 ảnh ghi là chưa xác nhận.',
        planes && 'Chưa đo theo tem từng mặt thì sau này chỉ nhập được số đo độc lập.',
      ]
        .filter(Boolean)
        .join('\n'),
      () => void savePhotos(onSaved),
      'Lưu ảnh',
      'Quay lại',
    );

  function openAssessment() {
    if (!me || busy || !photo || !capabilities || !representative) return;
    if (targetProblem && keptOutline?.source === 'seeded') {
      setName('outline');
      setError(targetProblem);
      return;
    }
    if (analyzing || blurry) {
      setName('fit');
      setError(
        missingQuality ? 'Không kiểm tra được độ nét. Chụp lại để tiếp tục.' : 'Ảnh bị mờ. Chụp lại để tiếp tục.',
      );
      return;
    }
    // Bộ ảnh có 5 ảnh, ảnh đại diện là ảnh đang đo.
    const setProblem = setMode
      ? !shotSet
        ? `Cần tối thiểu ${SET_MIN} ảnh hợp lệ.`
        : (measureBlocker(shotSet) ??
          (shotSet.representativeKey !== measuredKey ? 'Ảnh đại diện đã đổi. Xác nhận lại ảnh đại diện để đo.' : null))
      : null;
    if (setProblem) {
      setName(shots.length <= 1 ? 'capture' : 'set');
      setError(setProblem);
      return;
    }
    for (const n of local) {
      const e = stepErrors(n);
      if (Object.keys(e).length) {
        setErrors(e);
        setReturnTo(null);
        setName(n);
        setError(Object.values(e)[0] ?? 'Còn mục cần chọn.');
        return;
      }
    }
    setError('');
    try {
      const input = markedInput();
      // Lần trước máy chủ đã nhận bộ ảnh mà chưa nhận phiếu: vẫn mở được phiếu để lưu nốt.
      const preview = previewCapture(
        server && shotSet ? withoutHalfSaved(data, captureSaveIds(shotSet.id)) : data,
        input,
        me,
        new Date().toISOString(),
        today,
      );
      const criteria = criteriaForMarks(shotSet?.annotation);
      setAssessment({ input, preview, criteria });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa mở được phiếu đánh giá.');
    }
  }

  if (restoredRep && shotSet)
    return (
      <ReopenAssessment
        onReady={() => {
          setRestoredRep(null);
          measureRep(shotSet, restoredRep);
        }}
      />
    );
  // Mở thẳng phiếu khi chụp từng phần hoặc vừa chụp lại ảnh phụ.
  if (returnToForm && !retakeKey && !notice && draftSave === 'error') {
    return (
      <Screen>
        <Muted>Chưa lưu được ảnh vừa chụp.</Muted>
        <Button
          label="Thử lại"
          onPress={() => {
            if (shotSet) applySet(shotSet);
          }}
        />
        <Button
          label="Xem lại 5 ảnh"
          variant="secondary"
          onPress={() => {
            setReturnToForm(false);
            setName('set');
          }}
        />
      </Screen>
    );
  }
  if (returnToForm && !retakeKey && !notice && (analyzing || draftSave === 'saving')) {
    return (
      <Screen>
        <Muted>Đang mở phiếu đánh giá…</Muted>
      </Screen>
    );
  }
  if (returnToForm && !retakeKey && !notice && draftSave === 'saved') {
    return (
      <ReopenAssessment
        onReady={() => {
          setReturnToForm(false);
          openAssessment();
        }}
      />
    );
  }
  if (assessment && browsing) {
    const warnings = warned.map(warningText);
    const flagged = warnings.filter(Boolean);
    const unseen = unseenWarnings(
      shots.map((s) => s.key),
      warned,
      seenWarnings,
    ).map((i) => `Ảnh ${i + 1} · ${warnings[i]}`);
    const measured = shots.find((s) => s.key === measuredKey) ?? browsing;
    const urgent = shots.findIndex(
      (shot) =>
        shot.capture.referenceOnly ||
        [
          shot.capture.quality.sharpness,
          shot.capture.quality.lighting,
          shot.capture.quality.reflection,
          shot.capture.quality.movement,
        ].some((s) => s === 'warn' || s === 'fail'),
    );
    const flaggedIndex = urgent >= 0 ? urgent : warnings.findIndex(Boolean);
    const selectedShot = shots.find((s) => s.key === reviewPhoto) ?? shots[flaggedIndex] ?? browsing;
    const photoRoles = [
      selectedShot.key === measuredKey && 'Ảnh đo',
      selectedShot.key === (coverKey ?? measuredKey) && 'Ảnh bìa',
      selectedShot.capture.referenceOnly && 'Chỉ tham khảo',
    ]
      .filter(Boolean)
      .join(' · ');
    const selectedIndex = shots.indexOf(selectedShot);
    const measuredOutline = assessment.preview.data.images.find((x) => x.id === assessment.preview.imageId)?.label
      ?.outline;
    const setQuality = (sections || !flagged.length) && (
      <Text
        testID="chat-luong-bo"
        style={{
          fontWeight: flagged.length ? '600' : '400',
          color: inkFor('light')[flagged.length ? 'amber' : 'textBody'],
        }}
      >
        {flagged.length ? `Cần xem lại ${flagged.length}/${shots.length} ảnh` : 'Chưa có cảnh báo'}
      </Text>
    );
    return (
      <EvaluationForm
        pending={{
          draftId: shotSet?.id,
          photoWarnings: unseen,
          measured: { key: measured.key, uri: measured.uri },
          answer: photoAnswer,
          ready: !sections || coverageReady,
          reviewKey: JSON.stringify([coverage, coverKey]),
          focusCoverageChoice: () => {
            const choice = coverageChoice.current;
            if (!choice) return;
            if (Platform.OS === 'web') choice.focus();
            else AccessibilityInfo.sendAccessibilityEvent(choice, 'focus');
          },
          missingReview: coverage?.status === 'partial' ? 'Nhập lý do chưa phủ đủ vết thương.' : 'Chọn độ phủ để lưu',
          reviewSet: (retake, measureCoverage) =>
            sections ? (
              <View testID="kiem-chung-bo-anh" style={{ gap: space.s }}>
                <SectionTitle>1. Chất lượng ảnh</SectionTitle>
                {setQuality}
                <CoverageReview
                  mode={mode!}
                  choiceRef={coverageChoice}
                  measureCoverage={measureCoverage}
                  shown={markSeen}
                  initial={reviewPhoto ? selectedIndex : flaggedIndex}
                  warnings={warnings}
                  shots={shots}
                  value={coverage}
                  change={setCoverage}
                  retake={retake}
                />
              </View>
            ) : (
              <View testID="kiem-chung-bo-anh">
                <SetPager
                  photos={shots.map((s) => ({
                    key: s.key,
                    uri: s.uri,
                    width: s.width,
                    height: s.height,
                    outline: s.key === measuredKey ? measuredOutline : null,
                    stamps: s.capture.framing?.stamps,
                  }))}
                  index={selectedIndex}
                  select={setReviewPhoto}
                />
                <View style={{ padding: space.l, paddingBottom: 0, gap: space.s }}>
                  <RepresentativeStrip
                    views={views}
                    mode={mode ?? 'standard'}
                    shots={shots}
                    index={selectedIndex}
                    select={setReviewPhoto}
                    warnings={warnings}
                  />
                  {!!photoRoles && (
                    <Text testID="ten-anh-dang-xem" style={{ color: inkFor('light').text, fontWeight: '600' }}>
                      {photoRoles}
                    </Text>
                  )}
                  {setQuality}
                  {!!warnings[selectedIndex] && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                      <WarningShown key={selectedShot.key} onShown={() => markSeen(selectedIndex)} />
                      <AppIcon name="alert-circle" size={20} color={inkFor('light').amber} />
                      <Text
                        testID="ly-do-canh-bao"
                        accessibilityLiveRegion="polite"
                        style={{ flex: 1, color: inkFor('light').amber, fontWeight: '600' }}
                      >
                        {warnings[selectedIndex]}
                      </Text>
                    </View>
                  )}
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      columnGap: space.l,
                    }}
                  >
                    <TextLink
                      label="Chụp lại"
                      accessibilityLabel="Chụp lại ảnh này"
                      onPress={() => retake(selectedShot.key)}
                    />
                    {selectedShot.key !== (coverKey ?? measuredKey) && (
                      <TextLink label="Đặt làm ảnh bìa" onPress={() => setCoverKey(selectedShot.key)} />
                    )}
                  </View>
                  {selectedShot.key === measuredKey && photoAnswer && (
                    <View testID="danh-gia-anh-do" style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                      <Text
                        style={{
                          flex: 1,
                          color: inkFor('light')[photoAnswer.quality === 'pass' ? 'text' : 'amber'],
                        }}
                      >
                        {photoAnswer.quality === 'pass'
                          ? 'Ảnh đo đạt chất lượng'
                          : `Ảnh đo chưa đạt · ${photoAnswer.reason}`}
                      </Text>
                      <TextLink
                        label="Đổi"
                        end
                        accessibilityLabel="Đổi đánh giá ảnh đo"
                        onPress={() => setAskPhoto(true)}
                      />
                    </View>
                  )}
                  {askPhoto && (
                    <PhotoQualitySheet
                      uri={selectedShot.uri}
                      close={() => setAskPhoto(false)}
                      retake={() => {
                        setAskPhoto(false);
                        retake(selectedShot.key);
                      }}
                      answer={(value) => {
                        setPhotoAnswer(value);
                        setAskPhoto(false);
                      }}
                    />
                  )}
                </View>
              </View>
            ),
          retake: (key) => {
            const start = () => {
              setReturnToForm(true);
              setAssessment(null);
              startRetake(key, true);
            };
            if (!sections && key === measuredKey)
              confirmDanger(
                'Chụp lại ảnh đo?',
                'Cần đo và gán nhãn lại. Thông tin vết thương và đánh giá nhập tay được giữ lại.',
                start,
                'Chụp lại',
                'Giữ ảnh',
              );
            else start();
          },
          completeWound: assessment.input.wound.kind === 'new',
          unmeasured: sections ? noMeasure && !indep : !!unavailableReason.trim(),
          preview: assessment.preview,
          criteria: assessment.criteria,
          pause: leave,
          persist: async (criteria) => {
            const dr = shotRef.current;
            const captureId = assessment.input.photo.capture.captureId;
            if (!dr || !captureId || dr.representativeKey !== measuredKey) throw new Error('Ảnh đại diện đã thay đổi.');
            const annotation = { captureId, inForm: true, state: draftState(sections ? 'verify' : 'tissue'), criteria };
            const saved = await persistSet({
              ...dr,
              annotation,
              retainedCriteria: undefined,
              coverage: sections ? coverage : undefined,
              coverKey,
              updatedAt: new Date().toISOString(),
            });
            shotRef.current = saved;
            setShotSet(saved);
            return saved.id;
          },
          back: (step) => {
            setInitialRegion(null);
            setAssessment(null);
            setReturnTo(null);
            setName(planes ? 'verify' : sections ? 'set' : step);
            setError('');
          },
          savePhotos: askSavePhotos,
          finish: async (quality) => {
            const dr = shotRef.current;
            if (!dr) throw new Error('Không còn ảnh của lần khám này.');
            const source = assessment.input;
            if (!source.set || (sections && !coverageReady)) throw new Error('Kiểm tra đủ bộ ảnh trước khi lưu.');
            const visualReview = {
              framing: true,
              lighting: true,
              sharpness: true,
              reviewedAt: new Date().toISOString(),
            };
            const reviewed = (item: CaptureRecordInput['photo']) => ({
              ...item,
              capture: { ...item.capture, visualReview },
            });
            const input = {
              ...source,
              imageQuality: quality.quality,
              ...(quality.quality === 'fail' ? { imageQualityReason: quality.reason } : {}),
              photo: reviewed(source.photo),
              set: {
                ...source.set,
                coverSeq: shots.findIndex((s) => s.key === coverKey) + 1 || source.set.repSeq,
                supporting: source.set.supporting.map((s) => ({ ...s, photo: reviewed(s.photo) })),
                ...(sections ? { coverageConfirmed: coverage?.status === 'full', coverage } : {}),
              },
            };
            if (!sections && !input.tissue?.regions.length) {
              input.photo.capture.tissueUnavailableReason = dr.annotation?.criteria?.tissueReason?.trim();
            }
            if (sections) {
              const criteria = dr.annotation?.criteria;
              const reading = readIndependent(criteria?.independent, true);
              if (
                reading.error ||
                (!reading.value && !['unable', 'not_measured'].includes(criteria?.entries['size-area']?.status ?? ''))
              ) {
                throw new Error(reading.error ?? 'Chọn có hoặc chưa có số đo độc lập.');
              }
              input.independentArea = reading.value;
              if (input.review && !reading.value && criteria?.entries['size-area']?.status === 'unable')
                input.review = { ...input.review, unavailableReason: criteria.independentReason?.trim() || undefined };
            }
            const intake = dr.annotation?.criteria?.newWound;
            if (input.wound.kind === 'new') {
              const onset = readOnset(intake?.onset ?? '', todayIso(), intake?.onsetUnknown);
              const issue = causeProblem(intake?.cause) ?? onset.error;
              if (!intake || issue) throw new Error(issue ?? 'Hoàn thiện thông tin vết thương.');
              const { group, subtype } = intake.cause;
              const wound = {
                kind: 'new' as const,
                locationCode: input.wound.locationCode,
                locationDetail: input.wound.locationDetail,
                cause: { group: group!, subtype: subtype ?? null },
                ...(onset.value ? { onsetDate: onset.value } : { onsetUnknown: true }),
              };
              const result = await saveCaptureRecord({ ...input, wound }, dr);
              setSaved(true);
              return result;
            }
            const result = await saveCaptureRecord(input, dr);
            setSaved(true);
            return result;
          },
        }}
      />
    );
  }

  // Ảnh thu nhỏ hiện trọn ảnh gốc (contain), không cắt.
  const thumb = (size: number) =>
    photo ? (
      <View
        style={{ width: size, height: size, backgroundColor: '#000000', borderRadius: radius.m, overflow: 'hidden' }}
      >
        <Image
          source={{ uri: photo.uri }}
          style={{ width: '100%', height: '100%' }}
          contentFit="contain"
          accessibilityLabel="Ảnh chưa lưu"
        />
      </View>
    ) : null;

  const aiArea = estimate ? `${formatAreaDisplay(estimate.areaCm2)} (chưa kiểm chứng)` : null;
  const areaReason = estimate
    ? null
    : !photo?.ar
      ? 'Ứng dụng không tự ước lượng diện tích từ ảnh này. Đo theo tem hoặc nhập số đo.'
      : !detected
        ? 'Không khoanh được vết thương nên không ước lượng diện tích.'
        : 'Chưa đủ dữ liệu khoảng cách hoặc góc chụp quá nghiêng nên không ước lượng diện tích.';
  const sourceText = photo?.gate
    ? CAPTURE_PROFILE_LABEL[photo.gate.profile]
    : editIm
      ? editIm.source === 'patient'
        ? 'Ảnh bệnh nhân gửi'
        : 'Ảnh đã lưu'
      : '';
  const timeText = photo?.takenAt ? fmtDateTime(photo.takenAt) : 'Không rõ (ảnh thư viện)';
  const refArea = (() => {
    const r = parsedArea();
    return r.ok ? r.value : null;
  })();
  const editorImage = photo
    ? ({
        id: 'anh-tam',
        uri: photo.uri,
        capture: { width: photo.width, height: photo.height },
      } as unknown as WoundImage)
    : null;
  // Ước tính từ tem theo dấu hiện tại (xem trước; khi lưu tính lại ở captureRecord.ts). Không có tem dùng được: null, không ghi 0.
  const suggested =
    !editing && name === 'outline' && !drawing && outlineUndecided && !keptOutline && sFit === 'contains_target'
      ? proposed
      : null;
  const boundary = keptOutline?.points ?? suggested ?? (verify === 'match' ? aiHull : null) ?? [];
  const stampEst =
    stampCal && boundary.length ? stampEstimate(stampCal, { length: null, width: null, outline: boundary }, '') : null;
  const combined =
    !editing && !!currentFrame?.whole && name === 'outline' && !drawing && (!!suggested || !outlineUndecided);
  const best =
    !sections && shots.length === SET_MAX && (name === 'set' || name === 'outline')
      ? suggestedPhoto(shots.map((s) => s.capture))
      : undefined;
  const bestIndex = best ? shots.findIndex((s) => s.capture === best) : -1;
  const alternative =
    !editing && representative && !approved && !keptOutline && !manual && name === 'outline'
      ? alternativePhoto(
          representative.capture,
          shots.map((s) => s.capture),
        )
      : undefined;
  const alternativeShot = alternative && shots.find((s) => s.capture === alternative);
  const betterView = alternativeShot && !(best && representative?.capture === best) && (
    <Button
      variant="secondary"
      label={`Gợi ý · Xem ${seqText(alternativeShot.key)} ít cảnh báo hơn`}
      onPress={() => {
        setBrowseKey(alternativeShot.key);
        setName('set');
      }}
    />
  );
  const keepSuggestion = () => {
    if (!suggested) return;
    setOutline({ points: suggested, source: 'seeded', start: suggested });
    setVerify(detected ? 'not_reviewed' : 'no_result');
    setOutlineFor(targetVersion);
    setTissueDone(false);
  };
  const comparisons = otherAreas(currentFrame?.stamps.slice(1) ?? [], boundary, imgW, imgH);
  const delta = comparisons.reduce<ReturnType<typeof areaDifference>>((largest, area) => {
    const diff = areaDifference(stampEst?.areaCm2 ?? 0, area ?? 0);
    return diff && (!largest || diff.absolute > largest.absolute) ? diff : largest;
  }, null);
  const invalidComparison = comparisons.some((v) => !v || v <= 0);
  const expandCalibration = invalidComparison || currentFrame?.color?.status === 'unavailable';
  const distance = segmentCmByStamp(ab, stampCal);
  const stampText =
    stampDecision === 'stamp' && !stampSize.kind
      ? 'Đã xác nhận tem · Chờ kích thước tem'
      : stampDecision === 'stamp' && stampCal
        ? `Tem ${stampCal.size!.widthMm} × ${stampCal.size!.heightMm} mm · quy đổi chưa kiểm chứng`
        : stampDecision === 'none'
          ? `Không hiệu chuẩn · ${NO_STAMP_LABEL[stampReason ?? 'no_stamp']}`
          : 'Chưa hiệu chuẩn';
  const estText = stampEst?.areaCm2 != null ? `Diện tích ${formatAreaDisplay(stampEst.areaCm2)}` : null;
  const errText = errors.verify ? (
    <Text accessibilityRole="alert" style={{ color: K.red, fontSize: T.small, fontWeight: '600' }}>
      {errors.verify}
    </Text>
  ) : null;
  const staleNotice = (k: 'outline') =>
    stale.includes(k) ? (
      <View testID="can-kiem-lai">
        <Notice icon="refresh-outline">Kiểm tra lại đường viền.</Notice>
      </View>
    ) : null;
  const marksFor = (upto: StepName) => {
    const i = local.indexOf(upto);
    const has = (s: StepName) => local.indexOf(s) >= 0 && local.indexOf(s) <= i;
    return {
      target: editing ? target : null,
      targetLabel: 'Vết thương',
      head: has('head') && headDecision === 'set' && head ? head.deg : null,
      outline: has('outline') ? (keptOutline?.points ?? (verify === 'match' && aiHull ? aiHull : null)) : null,
      regions:
        has('tissue') && regions.length
          ? regions.map((r) => ({ id: r.id, path: regionPath(r), color: TISSUE_COLOR[r.tissue] }))
          : null,
      headFromTarget: true,
    };
  };
  // Vùng mô so với nhãn đã lưu của ảnh (chỉ đổi trạng thái khi dữ liệu vùng thực sự đổi).
  const tissueChanged = !editIm?.tissue || !sameRegions(editIm.tissue.regions, regions);
  const tissueStateNow =
    editIm?.tissue && !tissueChanged ? tissueState(editIm.tissue) : regions.length ? 'draft' : 'none';
  const tissueReconfirm = !!editIm?.tissue?.confirmedVersion && tissueChanged && regions.length > 0;
  /** Giá trị từng dấu đã đặt (Kiểm chứng, Xem lại). */
  const markValue = (s: StepName): string => {
    if (s === 'calib') return stampText;
    if (s === 'head')
      return headDecision === 'set' && head
        ? `${head.deg}°${head.source === 'previous_confirmed' ? ' (theo ảnh trước)' : ''}`
        : headDecision === 'skipped'
          ? 'Bỏ qua'
          : 'Chưa đặt';
    if (s === 'outline')
      return verify === 'match'
        ? 'Xác nhận viền gợi ý'
        : keptOutline
          ? `${keptOutline.source === 'seeded' ? 'Viền gợi ý' : keptOutline.source === 'ai_edited' ? 'Viền gợi ý đã chỉnh' : 'Khoanh thủ công'} · ${keptOutline.points.length} điểm`
          : outlineFor !== null
            ? 'Chưa có đường viền'
            : 'Chưa kiểm tra';
    if (s === 'tissue')
      return regions.length
        ? `${regions.length} vùng · ${tissueSummary(regions)}${tissueReconfirm ? ' · đã sửa' : tissueStateNow === 'confirmed' ? ' · đã xác nhận' : ''}`
        : 'Chưa gán vùng mô';
    return '';
  };
  const MARK_ICON: Partial<Record<StepName, AppIconName>> = {
    calib: 'scan-outline',
    head: 'navigate-outline',
    outline: 'capture-edit-outline',
    tissue: 'color-palette-outline',
  };
  /** Câu nhắc bước Đường viền theo trạng thái thực tế (gợi ý phù hợp, thuộc vết khác, chưa có gợi ý, đã quyết định). */
  const outlinePrompt = (): { text: string; tone: PromptTone } => {
    if (canTap && tapped === 'searching') return { text: 'Đang tìm viền…', tone: 'todo' };
    if (canTap && tapped === 'missed')
      return { text: 'Chưa thấy bờ rõ ở điểm này. Chạm chỗ khác hoặc khoanh thủ công.', tone: 'warn' };
    if (outline && outlineFor !== null && outlineFor !== targetVersion)
      return { text: 'Kiểm tra lại đường viền', tone: 'warn' };
    if (outlineFor === targetVersion)
      return verify === 'match'
        ? { text: 'Đã xác nhận đường viền', tone: 'done' }
        : keptOutline
          ? { text: 'Đã ghi nhận đường viền', tone: 'done' }
          : { text: 'Đã chọn tiếp tục, chưa có đường viền', tone: 'done' };
    if (usingV5)
      return proposed
        ? { text: 'Đã có viền gợi ý. Xem, chỉnh nếu cần, rồi xác nhận.', tone: 'todo' }
        : { text: 'Chưa tìm được viền. Chạm vào giữa vết để tìm lại, hoặc khoanh thủ công.', tone: 'warn' };
    if (sFit === 'contains_target')
      return { text: 'Đã có viền gợi ý. Xem, chỉnh nếu cần, rồi xác nhận.', tone: 'todo' };
    return {
      text: canTap
        ? 'Ảnh này chưa có viền. Chạm vào giữa vết để tìm viền, hoặc khoanh thủ công.'
        : 'Khoanh theo bờ vết thương.',
      tone: 'todo',
    };
  };
  // Màn ghi số đo thủ công (mở từ Kiểm chứng hoặc từ mục thu gọn ở Đường viền); cùng quy tắc nguồn số đo.
  const saveManual = () => {
    if (!manual) return;
    const partial = frameFit === 'beyond';
    const r = parseArea(manual.areaText);
    if (!r.ok || r.value === null) {
      setManual({ ...manual, error: r.ok ? 'Nhập diện tích (cm²).' : r.error });
      return;
    }
    if (r.value <= 0) {
      setManual({ ...manual, error: 'Diện tích phải lớn hơn 0.' });
      return;
    }
    if (!manual.method) {
      setManual({ ...manual, error: 'Chọn phương pháp đo.' });
      return;
    }
    if (partial && !manual.confirmed) {
      setManual({ ...manual, error: 'Xác nhận đây là kết quả đo độc lập toàn vết.' });
      return;
    }
    approve(false);
    setUnavailableReason('');
    if (partial) {
      setNoMeasure(false);
      setIndep({ areaCm2: r.value, method: manual.method });
    } else {
      keepSuggestion();
      setAreaText(manual.areaText.trim());
      setMethod(manual.method);
      if (!editing) {
        showRemeasure(false);
        goNext('verify');
      }
    }
    setManual(null);
    setError('');
    setErrors({});
  };
  const manualScreen = () => {
    const partial = frameFit === 'beyond';
    if (!manual) return null;
    const clearManual = () => {
      if (partial) setIndep(null);
      else {
        setAreaText('');
        setMethod('');
      }
      setManual(null);
      setError('');
      setErrors({});
    };
    const had = partial ? !!indep : !!areaText.trim();
    return (
      <View testID="man-so-do-thu-cong" style={{ gap: space.m }}>
        {partial ? (
          <Notice icon="crop-outline">
            Vết thương quá lớn. Chỉ ghi số đo toàn bộ vết thương nếu đã đo bằng phương pháp độc lập. Không lấy số đo từ
            ảnh này.
          </Notice>
        ) : null}
        <Card style={{ gap: space.s }}>
          <Field
            label="Diện tích toàn vết (cm²)"
            value={manual.areaText}
            onChangeText={(t) => setManual({ ...manual, areaText: t, confirmed: false, error: '' })}
            keyboardType="decimal-pad"
            placeholder="Ví dụ 5,5"
          />
          <Text style={{ color: K.text, fontWeight: '600' }}>Phương pháp đo</Text>
          <Choices
            value={manual.method}
            options={MEASURE_METHODS.map((m) => ({
              value: m,
              label: sections && m === 'Phần mềm đo trên ảnh' ? 'Phần mềm đo trên ảnh toàn vết khác' : m,
            }))}
            onChange={(m) => setManual({ ...manual, method: m, confirmed: false, error: '' })}
          />
          {partial ? (
            <CheckRow
              on={manual.confirmed}
              label="Đây là kết quả đo độc lập toàn vết, không tính từ ảnh này"
              onPress={() => setManual({ ...manual, confirmed: !manual.confirmed, error: '' })}
            />
          ) : null}
        </Card>
        {manual.error ? (
          <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>
            {manual.error}
          </Text>
        ) : null}
        {/* "Lưu số đo" và "Bước trước" cố định ở chân màn; "Xóa số đo" là thao tác phụ trong màn. */}
        {had ? <Button label="Xóa số đo" icon="trash-outline" variant="ghost" onPress={clearManual} /> : null}
      </View>
    );
  };

  const chooseFit = (v: FrameFit) => {
    if (v === frameFit) return;
    // Khi đổi loại ảnh từ Xem lại, đi qua các bước của lựa chọn mới.
    setReturnTo(null);
    setNoStampOpen(false);
    setFrameFit(v);
    setErrors({});
    setError('');
    // Chỉ bản nháp của ảnh này giữ dữ liệu nhánh khác. Khi lưu chỉ dùng nhánh đang chọn.
    const current = frameFit ?? 'within';
    if (current === v) return;
    if (current === 'within' || current === 'beyond') {
      setFitDrafts({
        ...fitDrafts,
        [current]: {
          target,
          targetVersion,
          targetSkipped,
          head,
          headDecision,
          outline,
          outlineFor,
          verify,
          areaText,
          method,
          indep,
          regions,
          tissueDone,
        },
      });
    }
    const marks = v === 'within' || v === 'beyond' ? fitDrafts[v] : undefined;
    setPartialKept(false);
    setPartialMarking(false);
    setTarget(marks?.target ?? null);
    setTargetVersion(marks?.targetVersion ?? 0);
    setTargetSkipped(marks?.targetSkipped ?? false);
    setHead(marks?.head ?? null);
    setHeadDecision(marks?.headDecision ?? null);
    setOutline(marks?.outline ?? null);
    setOutlineFor(marks?.outlineFor ?? null);
    setVerify(marks?.verify ?? (v === 'within' ? '' : 'no_result'));
    setAreaText(marks?.areaText ?? '');
    setMethod(marks?.method ?? '');
    setIndep(marks?.indep ?? null);
    setRegions(marks?.regions ?? []);
    setTissueDone(marks?.tissueDone ?? false);
    setInitialRegion(null);
  };
  const missingStamp = checkingStamp && !stampDecision && !!candidateStamp && !suggestion;
  const stampOptions = (
    <View style={{ gap: space.s }}>
      {noStampOpen ? (
        <View testID="chon-ly-do-khong-tem" style={{ gap: space.s }}>
          <Button
            label="Không có tem"
            icon="close-circle-outline"
            variant="secondary"
            onPress={() => chooseNoStamp('no_stamp')}
          />
          <Button
            label="Tem không sử dụng được"
            icon="alert-circle-outline"
            variant="secondary"
            onPress={() => chooseNoStamp('unusable')}
          />
        </View>
      ) : (
        <View testID="khong-co-tem">
          <Button
            label="Bỏ qua hiệu chuẩn"
            icon="capture-skip"
            variant={missingStamp ? 'secondary' : 'ghost'}
            onPress={() => setNoStampOpen(true)}
          />
        </View>
      )}
    </View>
  );
  // Lối lưu bộ ảnh khi chưa có phiếu, luôn thấy ngay sau ảnh thứ năm.
  const canSavePhotos = setMode && !editing && shots.length >= SET_MAX;
  const savePhotosNow = () => {
    if (busy || draftSave !== 'saved') setError('Ảnh đang được lưu. Hãy chờ một chút.');
    else askSavePhotos();
  };
  const areaActions = (combined || name === 'verify') && currentFrame && !sections && !manual && !refArea;
  /** Thẻ dưới ảnh chỉ hiện khi có cảnh báo, lựa chọn hoặc ô nhập, để ảnh và diện tích vừa một màn. */
  const hasMeasureNotes =
    (!!suggested &&
      (tapped === 'searching' || tapped === 'missed' || !!recognition?.alternatives?.length || !!targetProblem)) ||
    invalidComparison ||
    comparisons.length > 0 ||
    refArea !== null ||
    showUnable ||
    !!unavailableReason;
  /** Diện tích đang xét. Đứng ở chân màn cùng hai nút trả lời để luôn thấy mà không phải kéo. */
  const areaLine = estText ? (
    <View style={{ gap: space.s }}>
      {remeasure && !!distance && (
        <View
          testID="doan-ab"
          accessibilityLiveRegion="polite"
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: space.s }}
        >
          <Text style={{ flexShrink: 1, color: K.textBody, fontSize: T.caption }}>Kéo A hoặc B để đối chiếu</Text>
          <Text style={[{ color: K.text, fontSize: T.body, fontWeight: '700' }, numeric]}>
            {'AB = ' + distance.toFixed(2).replace('.', ',') + ' cm'}
          </Text>
        </View>
      )}
      <View
        testID="doi-chieu-tem"
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          columnGap: space.s,
        }}
      >
        <View testID="uoc-tinh-tem" style={{ flexShrink: 1 }}>
          <AreaMethod method={approved ? STAMP_REVIEWED_LABEL : 'Diện tích ước tính theo tem'} tone={K.amber} />
        </View>
        <Text style={[{ color: K.text, fontSize: screenWidth < 360 ? T.titleL : T.stat, fontWeight: '700' }, numeric]}>
          {formatAreaDisplay(stampEst!.areaCm2!)}
        </Text>
      </View>
      {!showUnable && !unavailableReason && (
        <Text
          accessibilityRole="header"
          style={{
            color: K.text,
            fontSize: T.label,
            fontWeight: '700',
            textAlign: 'center',
            borderTopWidth: 1,
            borderTopColor: K.border,
            paddingTop: space.s,
          }}
        >
          Đường viền đã đúng bờ vết chưa?
        </Text>
      )}
    </View>
  ) : (
    <Text style={{ color: K.text, fontSize: T.body, fontWeight: '700' }}>Chưa có đường viền để tính diện tích</Text>
  );
  const body = (() => {
    switch (combined ? 'verify' : name) {
      case 'capture':
        if (preparing)
          return (
            <PreparePhoto
              large={largeKind}
              setLarge={setLargeKind}
              start={(value) => (lessonsLeft(value).length ? setLearning(value) : begin(value))}
            />
          );
        if (candidate && mode)
          return (
            <StampRetry
              key={candidate.key}
              shot={candidate}
              mode={mode}
              position={position}
              view={viewIndex}
              initial={detectedStamps}
              retake={rejectCandidate}
              accept={(framing) =>
                commitShot(
                  {
                    ...candidate,
                    capture: {
                      ...candidate.capture,
                      framing,
                      visualReview: { framing: false, lighting: false, sharpness: false, reviewedAt: '' },
                    },
                  },
                  retakeKey,
                )
              }
            />
          );
        return (
          <>
            {device && deviceWarnings(device).length > 0 ? (
              <View
                testID="kiem-tra-may"
                onLayout={(e) => setDeviceNoticeHeight(Math.ceil(e.nativeEvent.layout.height))}
                style={{ gap: space.s, paddingHorizontal: space.m }}
              >
                {device
                  ? deviceWarnings(device).map((c) => (
                      <View key={c} style={{ gap: space.xxs }}>
                        <IssueNotice code={c} />
                        <Muted>
                          {c === 'battery_low'
                            ? `Pin hiện tại: ${readingText(device).battery}`
                            : `Dung lượng trống: ${readingText(device).storage}`}
                        </Muted>
                      </View>
                    ))
                  : null}
              </View>
            ) : null}
            {setMode && resumedAt && restoring ? (
              <View testID="dang-mo-lai-bo-anh" style={{ paddingHorizontal: space.m }}>
                <Notice tone="gray" icon="hourglass-outline">
                  Đang mở lại các ảnh đã chụp…
                </Notice>
              </View>
            ) : null}
            {setMode && !restoring && shots.length >= SET_MAX && !retakeKey ? (
              <View testID="du-5-anh" style={{ gap: space.s, paddingHorizontal: space.m }}>
                <Muted>Chạm ảnh phía dưới để xem, chụp lại hoặc xóa.</Muted>
                <View style={{ height: Math.max(180, screenHeight - 400) }}>
                  <ShotPreview
                    key={(shots[noticeIndex] ?? shots[SET_MAX - 1]).key}
                    photo={shots[noticeIndex] ?? shots[SET_MAX - 1]}
                    title={notice || 'Ảnh cuối bộ'}
                  />
                </View>
              </View>
            ) : null}
            {!restoring && (!setMode || shots.length < SET_MAX || retakeKey) ? (
              <CaptureCamera
                key={cameraKey}
                auto={auto}
                setAuto={setAuto}
                scanEdge={stitched ? edge : undefined}
                frame={layout.frame}
                notice={cameraNotice}
                suspendAuto={
                  !!notice ||
                  !!advice ||
                  draftMenu ||
                  !!pickedShot ||
                  !!resumeDraft ||
                  checking ||
                  busy ||
                  draftSave === 'saving' ||
                  draftSave === 'error'
                }
                mode={mode}
                compact={setMode}
                adding={shots.length > 0 && !retakeKey}
                onControls={setMode ? setCameraActions : undefined}
                onCaptured={onCaptured}
                onCapabilities={setCapabilities}
                prefer={setMode && (shots.length || retakeKey || cameraKey > 0) ? (retakeFrom ?? 'camera') : retakeFrom}
                primaryPhoto={
                  !sections && (retakeKey ? retakeKey === measuredKey || (!planes && viewIndex === 0) : viewIndex === 0)
                }
                previous={stitched && position > 0 ? shots[position - 1]?.uri : undefined}
                guideIndex={setMode && guidance ? viewIndex : undefined}
                instruction={guidance?.detail}
                still={notice ? shots[noticeIndex].uri : undefined}
              />
            ) : null}
          </>
        );
      case 'set':
        return null;
      case 'fit':
        if (currentFrame && !blurry && !analyzing)
          return (
            <FramingReview
              key={photo!.uri}
              uri={photo!.uri}
              width={imgW}
              height={imgH}
              existing={currentFrame}
              retake={editing ? undefined : retakeNow}
              accept={(framing) => {
                if (JSON.stringify(framing.stamps) !== JSON.stringify(currentFrame.stamps)) resetReview();
                reviseFrame(framing);
                if (shotSet && representative && framing !== currentFrame)
                  applySet({
                    ...shotSet,
                    updatedAt: new Date().toISOString(),
                    shots: shots.map((x) => (x.key !== measuredKey ? x : { ...x, capture: { ...x.capture, framing } })),
                  });
                setFrameFit(sections ? 'beyond' : 'within');
                setPartialKept(sections);
                setStampDecision('stamp');
                setStampCorners(framing.stamps[0]);
                setStampSize(FIXED_SIZE);
                setStampDetector(undefined);
                setError('');
                setErrors({});
                if (sections && !editing) setReturnToForm(true);
                goNext('fit');
              }}
            />
          );
        return (
          <>
            {checkingStamp ? (
              <View testID="anh-vua-chup">
                <StampPreview
                  uri={photo!.uri}
                  width={imgW}
                  height={imgH}
                  corners={stampDecision === 'stamp' ? stampCorners : stampDecision ? [] : (suggestion ?? [])}
                />
              </View>
            ) : (
              <View style={checkFrame.outer}>
                <View testID="anh-vua-chup" style={checkFrame.inner}>
                  <ShotPreview photo={photo!} title="Ảnh cần kiểm tra" />
                </View>
              </View>
            )}
            {analyzing ? (
              <Muted>Đang kiểm tra ảnh…</Muted>
            ) : blurry ? (
              <View testID="anh-mo" accessibilityRole="alert" style={{ alignItems: 'center', gap: space.s }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <AppIcon name="warning-outline" size={24} color={K.amber} />
                  <Text style={{ flexShrink: 1, color: K.amber, fontSize: T.titleM, fontWeight: '700' }}>
                    {missingQuality ? 'Chưa kiểm tra được độ nét' : 'Ảnh bị mờ'}
                  </Text>
                </View>
                <Text style={{ color: K.text }}>Giữ máy ổn định và chụp lại.</Text>
              </View>
            ) : (
              <>
                {quality.lighting === 'warn' ? (
                  <Text style={{ color: K.amber }}>Kiểm tra lại ánh sáng trên ảnh.</Text>
                ) : null}
                {checkingStamp && !missingStamp && !noStampOpen ? (
                  <>
                    {!stampDecision && !suggestion ? <Muted>Đang tìm tem trên ảnh…</Muted> : null}
                    {stampDecision === 'none' ? (
                      <Muted>{NO_STAMP_LABEL[stampReason ?? 'no_stamp']}. Không ước tính diện tích từ ảnh.</Muted>
                    ) : null}
                    {stampDecision === 'stamp' ? (
                      <View testID="tem-da-xac-nhan">
                        <Muted>{stampText}</Muted>
                      </View>
                    ) : null}
                    {stampOptions}
                    {stampDecision ? <Button label="Dò lại tem" variant="ghost" onPress={scanAgain} /> : null}
                  </>
                ) : null}
                {frameFit === 'beyond' ? (
                  <Card testID="nhanh-vuot-khung" style={{ gap: space.s }}>
                    <Text style={{ color: K.text, fontWeight: '700', fontSize: T.titleM }}>
                      {FRAME_FIT_LABEL.beyond}
                    </Text>
                    <Text style={{ color: K.textBody }}>
                      Ảnh chỉ cho thấy một phần vết thương. Không thể đo diện tích toàn vết từ ảnh này.
                    </Text>
                    <Button
                      label="Lưu ảnh"
                      onPress={() => {
                        setPartialKept(true);
                        setPartialMarking(true);
                        setError('');
                        setErrors({});
                        setReturnTo(null);
                        setName('head');
                      }}
                    />
                    {!editing ? (
                      <Button label="Chụp lại" variant="secondary" icon="camera-outline" onPress={retakeNow} />
                    ) : null}
                  </Card>
                ) : null}
                {frameFit === 'closed' || frameFit === 'skipped' ? (
                  <Notice
                    tone="blue"
                    icon="information-circle-outline"
                  >{`${FRAME_FIT_LABEL[frameFit]}. Bỏ qua đo và gán nhãn.`}</Notice>
                ) : null}
              </>
            )}
          </>
        );
      case 'head': {
        const ratio = photo!.width && photo!.height ? photo!.width / photo!.height : 4 / 3;
        return (
          <>
            {/* Mũi tên đi từ dấu chọn vết theo hướng đã chạm (góc vẫn so với ảnh gốc). */}
            <MarkedPhoto
              key="head"
              testID="anh-huong-dau"
              uri={photo!.uri}
              width={photo!.width}
              height={photo!.height}
              marks={{ target, head: head?.deg ?? null, headFromTarget: true }}
              label={head ? 'Kéo đầu mũi tên để chỉnh hướng' : 'Chạm trên ảnh về phía đầu bệnh nhân'}
              prompt={
                <StepPrompt
                  gesture={head ? 'head' : undefined}
                  text={head ? 'Kéo đầu mũi tên để chỉnh hướng' : 'Chạm trên ảnh về phía đầu bệnh nhân'}
                  tone={head ? 'done' : 'todo'}
                />
              }
              onTap={(pt) => {
                const origin: Point = target ?? [0.5, 0.5];
                if (Math.hypot((pt[0] - origin[0]) * ratio, pt[1] - origin[1]) < 0.01) {
                  setError('Chạm xa điểm gốc hơn để xác định hướng.');
                  return;
                }
                setHead({ deg: angleFromPoint(pt, ratio, origin), source: 'doctor' });
                setHeadDecision('set');
                setError('');
                setErrors({});
              }}
            />
            {errText}
            <Button
              label="Bỏ qua hướng đầu"
              icon="capture-skip"
              variant="ghost"
              onPress={() => {
                setHead(null);
                setHeadDecision('skipped');
                setError('');
                setErrors({});
                goNext('head');
              }}
            />
          </>
        );
      }
      case 'outline':
        if (manual) return manualScreen();
        // Nút chính "Lưu đường viền" và "Bước trước" cố định ở chân màn; "Hoàn tác" là thao tác phụ cạnh ảnh.
        if (drawing && outline && editorImage)
          return (
            <View testID="man-khoanh-tay" style={{ flex: 1 }}>
              <OutlineEditor
                fill
                image={editorImage}
                target={null}
                value={outline.points}
                mode={drawing.mode}
                onMode={(mode) => {
                  setDrawing({ ...drawing, mode });
                  setError('');
                }}
                onReplace={(points) => {
                  setDrawing({ ...drawing, mode: undefined, history: [...drawing.history.slice(-30), outline] });
                  setOutline({ points, source: 'manual', start: points });
                  setError('');
                }}
                onEditStart={() => setDrawing((d) => (d ? { ...d, history: [...d.history.slice(-30), outline] } : d))}
                onChange={(points) => {
                  setOutline({ ...outline, points });
                  setError('');
                }}
                undo={{
                  disabled: drawing.history.length === 0,
                  onPress: () => {
                    const h = drawing.history;
                    setOutline(h[h.length - 1]);
                    setDrawing({ ...drawing, history: h.slice(0, -1) });
                    setError('');
                  },
                }}
              />
            </View>
          );
        // Viền gợi ý (nét đứt vàng) khác viền đã chỉnh hoặc đã xác nhận (nét liền xanh).
        return (
          <>
            <MarkedPhoto
              key="outline"
              prompt={<StepPrompt {...outlinePrompt()} />}
              reserved={canSavePhotos ? CUT_FOOT + SAVE_ROW : undefined}
              testID="anh-duong-vien"
              uri={photo!.uri}
              width={photo!.width}
              height={photo!.height}
              label={canTap ? 'Chạm vào vết để tìm viền' : undefined}
              onTap={canTap ? (pt) => void findAt(pt) : undefined}
              marks={{
                outline: keptOutline?.points ?? (verify === 'match' && outlineFor !== null && aiHull ? aiHull : null),
                aiHull:
                  !keptOutline &&
                  !(verify === 'match' && outlineFor !== null) &&
                  (sFit === 'contains_target' || sFit === 'other_region')
                    ? proposed
                    : null,
              }}
            />
            {betterView}
            {usingV5 && !!recognition?.alternatives?.length && !keptOutline && outlineUndecided ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                  {[recognition, ...recognition.alternatives].map((_, i) => (
                    <Button
                      key={i}
                      label={`Vùng ${i + 1}`}
                      variant={candidateIndex === i ? 'primary' : 'secondary'}
                      onPress={() => {
                        setCandidateIndex(i);
                        setError('');
                      }}
                    />
                  ))}
                </View>
                {targetProblem ? <Muted>{targetProblem}</Muted> : null}
              </>
            ) : null}
            {currentFrame && !keptOutline && (
              <TextLink label="Không thể khoanh viền" onPress={continueWithoutOutline} />
            )}
            {!areaActions && canSavePhotos && <TextLink label={SAVE_PHOTOS} onPress={savePhotosNow} />}
            {staleNotice('outline')}
            {errText}
            {/* Nút chính của bước (Xác nhận đường viền, Khoanh thủ công) cố định ở chân màn; trong màn chỉ còn lựa chọn phụ. */}
            {dark && outlineUndecided ? (
              <View style={{ gap: space.s }} testID="nut-duong-vien">
                {sFit === 'contains_target' && !keptOutline ? (
                  <Button label="Chỉnh đường viền" icon="capture-edit-outline" variant="secondary" onPress={openDraw} />
                ) : null}
                {!currentFrame && !keptOutline && verify !== 'match' ? (
                  <Button
                    label="Tiếp tục, chưa có đường viền"
                    icon="capture-skip"
                    variant="secondary"
                    onPress={continueWithoutOutline}
                  />
                ) : null}
              </View>
            ) : sFit === 'contains_target' && !keptOutline ? (
              <View style={{ gap: space.s }} testID="nut-duong-vien">
                <Button label="Xác nhận đường viền" icon="checkmark-circle-outline" onPress={confirmSuggestion} />
                <Button label="Chỉnh đường viền" icon="capture-edit-outline" variant="secondary" onPress={openDraw} />
              </View>
            ) : (
              <View style={{ gap: space.s }} testID="nut-duong-vien">
                <Button
                  label={keptOutline ? 'Chỉnh đường viền' : 'Khoanh thủ công'}
                  icon={keptOutline ? 'capture-edit-outline' : 'capture-draw-outline'}
                  variant={keptOutline ? 'secondary' : 'primary'}
                  onPress={openDraw}
                />
                {!currentFrame && !keptOutline ? (
                  <Button
                    label="Tiếp tục, chưa có đường viền"
                    icon="capture-skip"
                    variant="secondary"
                    onPress={continueWithoutOutline}
                  />
                ) : null}
              </View>
            )}
            {keptOutline || verify === 'match' ? (
              <Button label="Bỏ đường viền" variant="ghost" onPress={dropOutline} />
            ) : null}
            {keptOutline && outlineUndecided && proposed ? (
              <Button
                label="Xem viền gợi ý"
                variant="secondary"
                onPress={() =>
                  confirmDanger(
                    'Thay đường viền đã chỉnh?',
                    'Viền cũ sẽ được thay bằng viền gợi ý theo điểm mới.',
                    () => {
                      setOutline(null);
                      setOutlineFor(null);
                      setVerify('');
                      setError('');
                    },
                    'Thay viền',
                    'Giữ lại',
                  )
                }
              />
            ) : null}
            {/* Nhập diện tích thủ công trong mục thu gọn của màn Đường viền; nguồn số đo giữ như cũ (bác sĩ đo, kèm phương pháp). */}
            {!currentFrame && (
              <Pressable
                testID="mo-nhap-dien-tich"
                accessibilityRole="button"
                onPress={() => setManual({ areaText, method, confirmed: false, error: '' })}
                accessibilityLabel={
                  areaText.trim() ? `Diện tích thủ công ${areaText} cm². Sửa` : 'Nhập diện tích thủ công'
                }
                style={({ pressed }) => ({
                  minHeight: 48,
                  justifyContent: 'center',
                  alignItems: 'center',
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <Text style={[{ color: K.primary, fontWeight: '600' }, numeric]}>
                  {areaText.trim() ? `Diện tích thủ công: ${areaText} cm² · ${method}` : 'Nhập diện tích thủ công'}
                </Text>
              </Pressable>
            )}
          </>
        );
      case 'tissue': {
        const wholeOutline = keptOutline?.points ?? (verify === 'match' && aiHull ? aiHull : null);
        return (
          <>
            {needsTissueReview ? (
              <Notice>Đường viền đã đổi. Kiểm tra lại các vùng mô trước khi xác nhận.</Notice>
            ) : null}
            <View testID="buoc-vung-mo" style={{ flex: 1 }}>
              <TissueRegionEditor
                fill
                source={{ uri: photo!.uri }}
                width={photo!.width}
                height={photo!.height}
                outline={wholeOutline}
                value={regions}
                key={editorKey}
                initial={initialRegion}
                control={tissueCtl}
                onPhase={(phase, tissue, index, history) => {
                  setTissueUi({ phase, tissue, index, ...history });
                  if (phase !== 'edit') setInitialRegion(null);
                }}
                onChange={(r) => {
                  setReason(null);
                  if (!needsTissueReview) setTissueDone(true);
                  setRegions(r);
                  setError('');
                  setErrors({});
                }}
              />
            </View>
            {errText}
          </>
        );
      }
      case 'verify': {
        const partial = frameFit === 'beyond';
        if (manual) return manualScreen();
        const shown = partial
          ? indep
            ? `${formatAreaDisplay(indep.areaCm2)} · ${indep.method} (đo độc lập)`
            : null
          : refArea !== null
            ? `${formatAreaDisplay(refArea)} · ${method}`
            : null;
        const openManual = () =>
          setManual(
            partial
              ? {
                  areaText: indep ? String(indep.areaCm2).replace('.', ',') : '',
                  method: indep?.method ?? '',
                  confirmed: !!indep,
                  error: '',
                }
              : { areaText, method, confirmed: false, error: '' },
          );
        if (planes && !editing)
          return (
            <FaceMeasure
              key={captureIds.join()}
              shots={shots}
              busy={busy || draftSave === 'saving'}
              save={(key, faceArea) => {
                if (shotRef.current)
                  applySet({
                    ...shotRef.current,
                    updatedAt: new Date().toISOString(),
                    shots: shotRef.current.shots.map((x) =>
                      x.key === key ? { ...x, capture: { ...x.capture, faceArea } } : x,
                    ),
                  });
              }}
              done={next}
              retake={(key) => startRetake(key, false)}
            />
          );
        if (sections && !editing)
          return (
            <>
              <Muted>Đánh giá tình trạng toàn vết trên phiếu. Các ảnh từng phần chỉ dùng để đối chiếu.</Muted>
              {errText}
            </>
          );
        if (sections)
          return (
            <>
              {shots.length > 0 && (
                <View style={{ flexDirection: 'row', gap: space.xs }}>
                  {shots.map((x, i) => (
                    <Image
                      accessibilityLabel={shotName(mode!, views[i])}
                      key={x.key}
                      source={{ uri: x.uri }}
                      contentFit="contain"
                      style={{ flex: 1, aspectRatio: 1, borderRadius: radius.m }}
                    />
                  ))}
                </View>
              )}
              <SectionTitle>Có số đo độc lập của toàn vết không?</SectionTitle>
              <Card style={{ gap: space.s }}>
                {shown && <InfoRow label="Diện tích toàn vết" value={shown} />}
                <Button
                  label={indep ? 'Sửa số đo độc lập' : 'Nhập số đo độc lập'}
                  variant="secondary"
                  icon={indep ? 'radio-button-on' : 'radio-button-off'}
                  onPress={openManual}
                />
                <Button
                  label="Chưa có số đo"
                  variant="secondary"
                  icon={noMeasure && !indep ? 'radio-button-on' : 'radio-button-off'}
                  onPress={() => {
                    const clear = () => {
                      setIndep(null);
                      setNoMeasure(true);
                      setError('');
                    };
                    if (indep) confirmDanger('Bỏ số đo độc lập?', 'Phiếu sẽ ghi nhận không thể đo.', clear, 'Bỏ số đo');
                    else clear();
                  }}
                />
                {noMeasure && !indep && <Muted>Phiếu ghi nhận “Không thể đo”. Diện tích được để trống.</Muted>}
              </Card>
              <Muted>Không cộng diện tích các phần có vùng chồng lấn.</Muted>
              {errText}
            </>
          );
        return (
          <>
            <View style={areaActions ? { marginTop: -space.xs, marginBottom: hasMeasureNotes ? 0 : -space.l } : null}>
              <MarkedPhoto
                reserved={
                  areaActions
                    ? infoHeight +
                      AREA_FOOT +
                      (remeasure ? LENGTH_ROW : 0) +
                      footerEdge.bottom(insets.bottom, screenHeight)
                    : undefined
                }
                testID={combined ? 'anh-duong-vien' : 'anh-kiem-chung'}
                uri={photo!.uri}
                width={photo!.width}
                height={photo!.height}
                marks={{
                  ...marksFor('verify'),
                  ...(suggested ? { aiHull: suggested } : {}),
                  ...(ab && remeasure ? { length: ab, active: 'length' as const } : {}),
                }}
                label={canTap && suggested ? 'Chạm vào vết để tìm lại viền' : 'Ảnh có các dấu đã đặt'}
                onTap={canTap && suggested ? (pt) => void findAt(pt) : undefined}
              >
                {ab && remeasure
                  ? (size) =>
                      (['a', 'b'] as const).map((k) => (
                        <View key={k} pointerEvents="box-none" style={{ position: 'absolute', inset: 0 }}>
                          <EndHandle
                            label={'Điểm ' + k.toUpperCase()}
                            point={ab[k]}
                            size={size}
                            color={K.primary}
                            onMove={(p) => setAB({ ...ab, [k]: p })}
                          />
                          <Text
                            pointerEvents="none"
                            style={{
                              position: 'absolute',
                              left: ab[k][0] * size.w,
                              top: ab[k][1] * size.h - 30,
                              color: K.text,
                              backgroundColor: K.bg,
                            }}
                          >
                            {k.toUpperCase()}
                          </Text>
                        </View>
                      ))
                  : currentFrame?.whole && stampCorners.length === 4
                    ? (size) => <StampLabels size={size} quads={[stampCorners, ...currentFrame.stamps.slice(1)]} />
                    : undefined}
              </MarkedPhoto>
            </View>
            <BottomTools
              visible={editArea}
              title="Cần sửa gì?"
              testID="bang-sua-do"
              onClose={() => setEditArea(false)}
              tiles={[
                {
                  short: 'Đường viền',
                  label: 'Chỉnh đường viền',
                  icon: 'capture-edit-outline',
                  main: true,
                  onPress: () => {
                    if (editing) goTo('outline');
                    else {
                      setName('outline');
                      openDraw();
                    }
                  },
                },
                { short: 'Vị trí tem', label: 'Kiểm tra lại tem', icon: 'scan-outline', onPress: () => goTo('fit') },
                {
                  short: 'Chiều dài',
                  label: 'Kiểm tra chiều dài',
                  icon: 'resize-outline',
                  disabled: !stampCal || !boundary.length,
                  onPress: () => {
                    showRemeasure(true);
                    setAB(ab ?? (stampCal ? (diameter(boundary, stampCal) ?? undefined) : undefined));
                    scrollRef.current?.scrollTo({ y: 0 });
                  },
                },
                { short: 'Nhập tay', label: 'Nhập số đo độc lập', icon: 'keypad-outline', onPress: openManual },
              ]}
            >
              {alternativeShot && (
                <Button
                  label={`Xem ${seqText(alternativeShot.key)} ít cảnh báo hơn`}
                  variant="ghost"
                  onPress={() => {
                    setEditArea(false);
                    setBrowseKey(alternativeShot.key);
                    setName('set');
                  }}
                />
              )}
              <Button
                label="Không đo được vết này"
                variant="ghost"
                onPress={() => {
                  setEditArea(false);
                  setShowUnable(true);
                  showRemeasure(false);
                  requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
                }}
              />
            </BottomTools>
            {currentFrame && !sections && !areaActions && areaLine}
            {currentFrame && !sections && hasMeasureNotes && (
              <Card>
                {suggested && tapped === 'searching' && <Muted>Đang tìm viền…</Muted>}
                {suggested && tapped === 'missed' && <Muted>Chưa thấy bờ rõ ở điểm này. Vẫn giữ viền gợi ý cũ.</Muted>}
                {suggested && !!recognition?.alternatives?.length && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                    {[recognition, ...recognition.alternatives].map((_, i) => (
                      <Button
                        key={i}
                        label={`Vùng ${i + 1}`}
                        variant={i === candidateIndex ? 'primary' : 'secondary'}
                        onPress={() => {
                          setCandidateIndex(i);
                          resetReview();
                        }}
                      />
                    ))}
                  </View>
                )}
                {suggested && targetProblem && <Muted>{targetProblem}</Muted>}
                {invalidComparison && <Notice>Chưa tính được diện tích từ tem đối chiếu. Kiểm tra lại tem.</Notice>}
                {comparisons.length > 0 && (
                  <Disclosure
                    key={String(expandCalibration)}
                    title="Xem chi tiết hiệu chuẩn"
                    summary={delta ? `Lệch ${delta.percent.toFixed(1).replace('.', ',')}%` : undefined}
                    initiallyOpen={expandCalibration}
                  >
                    {delta && (
                      <Text style={{ color: K.textBody }}>
                        {comparisons.length > 1 ? 'Chênh lệch lớn nhất với tem chính' : 'Chênh lệch hai tem'}{' '}
                        {delta.percent.toFixed(1).replace('.', ',')}%
                      </Text>
                    )}
                    <InfoRow
                      label={comparisons.length ? 'Tem 1 · Chính' : 'Tem 1'}
                      value={stampEst?.areaCm2 ? formatAreaDisplay(stampEst.areaCm2) : 'Chưa đo'}
                    />
                    {comparisons.map((v, i) => {
                      const difference = areaDifference(stampEst?.areaCm2 ?? 0, v ?? 0);
                      return (
                        <InfoRow
                          key={i}
                          label={'Tem ' + (i + 2) + ' · Đối chiếu'}
                          value={
                            difference && v
                              ? formatAreaDisplay(v) + ' · Lệch ' + formatAreaDisplay(difference.absolute)
                              : 'Cần kiểm tra lại'
                          }
                        />
                      );
                    })}
                    {!!delta?.absolute && (
                      <Muted>Các tem cho số đo khác nhau. Kiểm tra bờ và các góc tem nếu thấy bất thường.</Muted>
                    )}
                  </Disclosure>
                )}
                {refArea !== null && <Button label="Sửa số đo thủ công" variant="secondary" onPress={openManual} />}
                {(showUnable || !!unavailableReason) && !refArea && (
                  <>
                    <Field
                      label="Lý do chưa đo được"
                      value={unavailableReason}
                      placeholder="Ví dụ không xác định rõ bờ"
                      onChangeText={(v) => {
                        setUnavailableReason(v);
                        approve(false);
                      }}
                    />
                    <TextLink
                      label="Hủy ghi không thể đo"
                      onPress={() => {
                        setShowUnable(false);
                        setUnavailableReason('');
                      }}
                    />
                    <Button
                      label="Tiếp tục không có số đo"
                      variant="secondary"
                      disabled={!unavailableReason.trim()}
                      onPress={() => {
                        keepSuggestion();
                        setAB(undefined);
                        showRemeasure(false);
                        setError('');
                        goNext('verify');
                      }}
                    />
                    <Muted>Phiếu sẽ ghi không thể đo và để trống diện tích.</Muted>
                  </>
                )}
                {shown && <Muted>{shown}</Muted>}
              </Card>
            )}
            {!currentFrame && (
              <>
                <StepPrompt text="Kiểm tra và xác nhận kết quả" tone="todo" />
                {/* Các dấu đã đặt trên ảnh; chạm một mục để quay về đúng bước sửa. */}
                {(['calib', 'head', 'outline', 'tissue'] as StepName[]).some((st) => local.includes(st)) ? (
                  <Card testID="dau-da-dat" style={{ gap: 0, paddingVertical: space.xs }}>
                    <SectionTitle>Dấu đã đặt trên ảnh</SectionTitle>
                    {(['calib', 'head', 'outline', 'tissue'] as StepName[])
                      .filter((st) => (st === 'calib' ? frameFit === 'within' : local.includes(st)))
                      .map((st) => (
                        <MarkRow
                          key={st}
                          testID={`dau-${st}`}
                          icon={MARK_ICON[st]!}
                          label={STEP_LABEL[st]}
                          value={markValue(st)}
                          onPress={() => goTo(st)}
                        />
                      ))}
                  </Card>
                ) : null}
                <Card testID="kiem-chung" style={{ gap: space.xxs }}>
                  {partial ? (
                    <InfoRow label="Phân loại" value={FRAME_FIT_LABEL.beyond} />
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                      <View style={{ flex: 1 }}>
                        <InfoRow
                          label="Đường viền"
                          value={
                            keptOutline?.source === 'seeded'
                              ? 'Viền gợi ý'
                              : keptOutline?.source === 'manual'
                                ? 'Khoanh thủ công'
                                : verify
                                  ? `${VERIFICATION_LABEL[verify]}${keptOutline ? ` · ${keptOutline.source === 'ai_edited' ? 'viền gợi ý đã chỉnh' : 'khoanh thủ công'}` : verify === 'match' ? ' · viền gợi ý' : ''}`
                                  : 'Chưa kiểm tra'
                          }
                        />
                      </View>
                      <TextLink label="Sửa" accessibilityLabel="Sửa đường viền" onPress={() => goTo('outline')} />
                    </View>
                  )}
                  {frameFit === 'within' ? (
                    <View testID="uoc-tinh-tem-kiem-chung">
                      <InfoRow
                        label="Ước tính từ tem"
                        value={
                          estText ??
                          (stampCal
                            ? 'Chưa có đường viền'
                            : stampDecision === 'stamp'
                              ? 'Chờ kích thước tem'
                              : 'Chưa hiệu chuẩn')
                        }
                      />
                      {estText ? (
                        <Text
                          style={{ color: K.amber, fontSize: T.small, fontWeight: '600' }}
                        >{`${STAMP_ESTIMATE_NOTE}. Không dùng làm số đo chính thức, không vào biểu đồ diễn tiến.`}</Text>
                      ) : null}
                    </View>
                  ) : null}
                  {!partial && aiArea ? <InfoRow label="AR đối chiếu (viền tự động)" value={aiArea} /> : null}
                </Card>
                <Card testID="so-do-thu-cong" style={{ gap: space.s }}>
                  <SectionTitle>{partial ? 'Số đo toàn vết' : 'Diện tích bác sĩ đo'}</SectionTitle>
                  <Text
                    testID="trang-thai-so-do"
                    style={[{ color: shown ? K.text : K.textSoft, fontWeight: '600' }, numeric]}
                  >
                    {shown ?? 'Chưa có số đo. Có thể tiếp tục.'}
                  </Text>
                  {errText}
                  <Button
                    label={shown ? 'Sửa số đo thủ công' : 'Ghi số đo thủ công'}
                    icon="keypad-outline"
                    variant="secondary"
                    onPress={openManual}
                  />
                  {/* "Chưa có số đo. Có thể tiếp tục." chỉ hiện khi thực sự thiếu số đo; ảnh một phần giữ cảnh báo riêng. */}
                  {partial ? (
                    <View testID="canh-bao-anh-mot-phan">
                      <Notice icon="crop-outline">
                        Ảnh chỉ ghi lại một phần vết thương. Không dùng ảnh này để đo toàn bộ vết thương. Số đo sẽ không
                        xuất hiện trên biểu đồ.
                      </Notice>
                    </View>
                  ) : null}
                </Card>
              </>
            )}
          </>
        );
      }
      case 'review': {
        const marks = marksFor('review');
        const kind = photoKindText(frameFit ?? undefined);
        // Chạm cả dòng (không chỉ chữ "Sửa") để quay về đúng bước sửa.
        const row = (label: string, value: string, step: StepName | null, testID?: string) => {
          const can = !!step && local.includes(step);
          return (
            <Pressable
              testID={testID}
              disabled={!can}
              accessibilityRole={can ? 'button' : undefined}
              accessibilityLabel={can ? `${label}: ${value}. Sửa` : undefined}
              onPress={() => can && goTo(step!)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.s,
                minHeight: 44,
                backgroundColor: pressed ? K.surfaceMuted : 'transparent',
              })}
            >
              <Text style={{ width: 104, color: K.textSoft, fontSize: T.small }}>{label}</Text>
              <Text style={[{ flex: 1, color: K.text, fontSize: T.small, fontWeight: '600' }, numeric]}>{value}</Text>
              {can ? <TextPill small label="Sửa" /> : null}
            </Pressable>
          );
        };
        return (
          <>
            <Card testID="xem-lai" style={{ gap: space.s }}>
              <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
                {thumb(64)}
                <View style={{ flex: 1, gap: space.xxs }}>
                  {/* Xem lại ghi đủ bệnh nhân, vị trí giải phẫu, lần khám (cả hai luồng). */}
                  <Text style={[{ color: K.text, fontWeight: '700' }, numeric]}>{placeName}</Text>
                  <Text style={[{ color: K.textBody, fontSize: T.small }, numeric]}>{idLine}</Text>
                  <Text style={[{ color: K.textSoft, fontSize: T.small }, numeric]}>{timeText}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
                <Chip label={editing ? 'Nhãn chưa lưu' : 'Chưa lưu'} tone="amber" icon="time-outline" />
                {kind ? <Chip label={kind} tone="gray" /> : null}
                {photoMeasureText(frameFit ?? undefined) ? (
                  <Chip label={photoMeasureText(frameFit ?? undefined)!} tone="gray" />
                ) : null}
              </View>
            </Card>
            <Card testID="anh-goc-va-dau" style={{ gap: space.s }}>
              <Choices
                value={reviewView}
                onChange={setReviewView}
                options={[
                  { value: 'goc', label: 'Ảnh gốc' },
                  { value: 'dau', label: 'Ảnh có đánh dấu' },
                ]}
              />
              {reviewView === 'goc' ? (
                <PhotoWithOutline
                  testID="xem-anh-goc"
                  uri={photo!.uri}
                  width={photo!.width}
                  height={photo!.height}
                  hull={null}
                />
              ) : (
                <MarkedPhoto
                  testID="xem-anh-danh-dau"
                  uri={photo!.uri}
                  width={photo!.width}
                  height={photo!.height}
                  marks={marks}
                />
              )}
            </Card>
            <Card testID="tom-tat-danh-dau" style={{ gap: 0 }}>
              {setMode && shotSet
                ? row(
                    'Bộ ảnh',
                    `${shots.length} ảnh · ảnh đại diện là ${seqText(measuredKey ?? '')}`,
                    'set',
                    'dong-bo-anh',
                  )
                : null}
              {currentFrame
                ? row('Chế độ chụp', mode ? MODE_NAME[mode] : '', 'fit')
                : row('Phân loại', frameFit ? FRAME_FIT_LABEL[frameFit] : 'Chưa chọn', 'fit')}
              {frameFit === 'within' ? row('Hiệu chuẩn', stampText, 'calib', 'dong-hieu-chuan') : null}
              {frameFit === 'within' && estText && !approved
                ? row('Ước tính từ tem', `${estText} (chưa kiểm chứng)`, 'calib', 'dong-uoc-tinh-tem')
                : null}
              {frameFit === 'beyond' && !local.includes('head')
                ? row('Đánh dấu trên ảnh', 'Không đánh dấu (tùy chọn)', 'fit')
                : null}
              {local.includes('head')
                ? row(
                    'Hướng đầu',
                    headDecision === 'set' && head
                      ? `${head.deg}°${head.source === 'previous_confirmed' ? ' (theo ảnh trước)' : ''}`
                      : headDecision === 'skipped'
                        ? 'Bỏ qua'
                        : 'Chưa đặt',
                    'head',
                  )
                : null}
              {local.includes('outline')
                ? row(
                    'Đường viền',
                    verify === 'match'
                      ? 'Xác nhận viền gợi ý'
                      : keptOutline
                        ? `${keptOutline.source === 'seeded' ? 'Viền gợi ý' : keptOutline.source === 'ai_edited' ? 'Viền gợi ý đã chỉnh' : 'Khoanh thủ công'} · ${keptOutline.points.length} điểm`
                        : outlineFor !== null
                          ? 'Chưa có đường viền'
                          : 'Chưa kiểm tra',
                    'outline',
                  )
                : null}
              {local.includes('verify')
                ? row(
                    frameFit === 'beyond' ? 'Số đo toàn vết' : 'Diện tích',
                    frameFit === 'beyond'
                      ? indep
                        ? `${formatAreaDisplay(indep.areaCm2)} · ${indep.method} (đo độc lập)`
                        : 'Chưa có số đo'
                      : approved && stampEst?.areaCm2
                        ? formatAreaDisplay(stampEst.areaCm2) + ' · ' + STAMP_AREA_LABEL
                        : refArea !== null
                          ? `${formatAreaDisplay(refArea)} · ${method}`
                          : 'Chưa có số đo',
                    'verify',
                    'dong-dien-tich',
                  )
                : null}
              {local.includes('tissue') ? row('Vùng mô', markValue('tissue'), 'tissue', 'dong-vung-mo') : null}
              {!measuring ? (
                <Muted>
                  {frameFit === 'beyond'
                    ? indep
                      ? 'Vết thương quá lớn: biểu đồ chỉ dùng số đo độc lập bác sĩ đã xác nhận, không suy từ ảnh.'
                      : 'Vết thương quá lớn: chưa có số đo toàn vết, không tạo điểm biểu đồ.'
                    : 'Không đo, không tự ghi 0 cm², không tự đổi trạng thái theo dõi.'}
                </Muted>
              ) : null}
            </Card>
            {local.includes('tissue') && regions.length ? (
              <Card testID="xem-lai-vung-mo" style={{ gap: space.s }}>
                <SectionTitle>Vùng mô</SectionTitle>
                <TissueRegionEditor
                  readOnly
                  source={{ uri: photo!.uri }}
                  width={photo!.width}
                  height={photo!.height}
                  outline={keptOutline?.points ?? null}
                  value={regions}
                />
              </Card>
            ) : null}
            {editing ? (
              <Card testID="nguon-anh-gan-nhan" style={{ gap: space.xxs }}>
                <InfoRow label="Nguồn ảnh" value={visitText} />
                <InfoRow label="Người gán nhãn" value={me?.name ?? ''} />
                <Muted>Nguồn ảnh và thời điểm chụp được giữ nguyên.</Muted>
              </Card>
            ) : null}
            {!editing ? (
              <View testID="tom-tat-danh-gia" style={{ gap: space.s }}>
                <InfoRow
                  label="Nguyên nhân"
                  value={
                    flow === 'B'
                      ? `${causeText(w!.cause)} (từ hồ sơ vết)`
                      : paramCause
                        ? causeText(paramCause)
                        : 'Bổ sung ở đầu phiếu đánh giá'
                  }
                />
                {flow === 'A' ? <InfoRow label="Thời điểm xuất hiện" value={onsetText(kp)} /> : null}
                <Muted>Sau khi lưu bộ ảnh và nhãn, ứng dụng sẽ mở phiếu đánh giá.</Muted>
              </View>
            ) : null}
          </>
        );
      }
    }
    return null;
  })();

  const primaryFor: Partial<
    Record<
      StepName,
      { label: string; onPress: () => void; disabled?: boolean; icon?: ComponentProps<typeof Button>['icon'] }
    >
  > = {
    fit: {
      label: frameFit === 'within' || frameFit === null ? 'Dùng ảnh này' : 'Tiếp',
      onPress: checkingStamp && !stampDecision ? confirmStamp : next,
      disabled:
        !frameFit ||
        analyzing ||
        blurry ||
        (frameFit === 'within' && !stampDecision && !suggestion) ||
        (frameFit === 'beyond' && !partialKept),
    },
    head: { label: 'Xác nhận hướng', disabled: !head, onPress: next },
    // Đường viền chưa quyết định: nền trắng giữ thao tác trong màn; nền tối đưa nút chính xuống chân màn (Xác nhận đường viền hoặc Khoanh).
    ...(outlineFor !== null && outlineFor === targetVersion
      ? { outline: { label: 'Tiếp', onPress: next } }
      : dark
        ? {
            outline:
              sFit === 'contains_target' && !keptOutline
                ? {
                    label: 'Xác nhận đường viền',
                    icon: 'checkmark-circle-outline' as const,
                    onPress: confirmSuggestion,
                  }
                : {
                    label: keptOutline ? 'Chỉnh đường viền' : 'Khoanh thủ công',
                    icon: keptOutline ? ('capture-edit-outline' as const) : ('capture-draw-outline' as const),
                    onPress: openDraw,
                  },
          }
        : {}),
    tissue:
      tissuePhase === 'edit'
        ? {
            label: shortFooter ? 'Xác nhận' : `Xác nhận vùng ${tissueUi.index}`,
            icon: 'checkmark',
            onPress: () => tissueCtl.current?.finish(),
          }
        : {
            label: needsTissueReview ? 'Xác nhận lại vùng mô' : 'Xong',
            disabled: !editing && !regions.length,
            onPress: next,
          },
    verify: {
      label: sections && !editing ? 'Điền phiếu' : 'Tiếp',
      disabled: sections ? analyzing : !!currentFrame && !approved && refArea === null,
      onPress: next,
    },
  };
  const action = primaryFor[name];
  if (returnTo && action?.onPress === next && (name === 'fit' || name === 'outline' || name === 'verify')) {
    const destination = editDestination(name);
    action.label =
      destination === 'review'
        ? 'Xong, về Xem lại'
        : destination === 'verify'
          ? 'Xong, về xác nhận diện tích'
          : 'Tiếp: kiểm tra lại';
  }
  const saveLabel = 'Lưu nhãn';
  const drawingNow = name === 'outline' && !!drawing;
  const manualNow = (name === 'verify' || name === 'outline') && !!manual;
  // Ảnh một phần có nút Lưu ảnh và Chụp lại dưới hai thẻ phân loại.
  const beyondOpen = name === 'fit' && frameFit === 'beyond' && !blurry;
  // Màn phụ dùng cùng thao tác lùi với bước chính.
  const annotating = name === 'tissue';
  const tissueTitle =
    tissuePhase === 'edit'
      ? screenHeight < 700 && tissueUi.tissue
        ? `Vùng ${tissueUi.index} · ${TISSUE_LABEL[tissueUi.tissue]}`
        : `Khoanh vùng ${tissueUi.index}`
      : 'Gán vùng mô';
  const backTissue = () => {
    if (tissueCtl.current?.back()) return;
    if (tissuePhase === 'edit') {
      confirmDanger(
        'Bỏ thay đổi ở vùng này?',
        'Các vùng đã xác nhận được giữ nguyên.',
        () => tissueCtl.current?.discard(),
        'Bỏ thay đổi',
      );
    } else back();
  };
  const subFooter = drawingNow
    ? { label: 'Lưu đường viền', onPress: finishDraw, cancel: cancelDraw, err: error }
    : manualNow
      ? {
          label: 'Lưu số đo',
          onPress: saveManual,
          cancel: () => {
            setManual(null);
            setError('');
          },
          err: '',
        }
      : null;
  const pending = busy || checking || restoring || !!cameraActions?.busy || draftSave === 'saving';
  const exitFlow = (ask?: boolean) => {
    if (pending) return;
    if (setMode && draftSave === 'error' && shots.length) {
      setDraftMenu(true);
      return;
    }
    if (resumeDraft || (editing && !editDirty)) {
      leave();
      return;
    }
    if (editing) {
      confirmDanger(
        'Thoát gán nhãn?',
        'Các thay đổi chưa lưu sẽ mất. Muốn giữ lại, hãy mở menu ba chấm và chọn “Lưu phần đang sửa và thoát”.',
        leave,
        'Thoát',
        'Ở lại',
      );
      return;
    }
    cancel(ask);
  };
  // Hai cách lùi dùng chung thứ tự ưu tiên, từ thao tác con tới bước chính.
  const stepBack = (ask?: boolean) => {
    if (auto) setAuto(false);
    if (pending) return;
    if (draftMenu) return setDraftMenu(false);

    if (resumeDraft) return leave();
    if (compactCapture) {
      if (candidate) return rejectCandidate();
      if (prepared && !shots.length) {
        prepare(undefined);
        return;
      }
      if (preparing && largeKind) return setLargeKind(false);
      if (pickedShot) return setPickedShot(null);
      if (retakeKey) return cancelRetake();
      if (shots.length) return setDraftMenu(true);
      return exitFlow(ask);
    }
    if (subFooter) {
      confirmDanger('Bỏ thay đổi ở bước này?', 'Phần đang chỉnh sẽ bị bỏ.', subFooter.cancel, 'Bỏ thay đổi', 'Ở lại');
      return;
    }
    if (name === 'fit' && noStampOpen) return setNoStampOpen(false);
    if (annotating) return backTissue();
    // Đủ ảnh thì bộ ảnh là màn đầu của phần sau khi chụp. Lùi về buồng chụp chỉ hiện lại đúng 5 ảnh này.
    if (idx === 0 || (setMode && name === 'set' && shots.length >= SET_MAX)) return exitFlow(ask);
    back();
  };
  const previousStep = () => stepBack();
  const previousButton = (
    <Button
      label={drawingNow ? 'Hủy' : 'Bước trước'}
      icon="chevron-back"
      variant="ghost"
      disabled={pending}
      onPress={previousStep}
    />
  );
  const canReview = shots.length >= SET_MIN && draftSave === 'saved' && !pending && !retakeKey;
  const shotLine = (testID: string, text: string, color: string, alert?: boolean) => (
    <Text
      testID={testID}
      accessibilityRole={alert ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={{ color, fontSize: T.small, fontWeight: '700', textAlign: 'center' }}
    >
      {text}
    </Text>
  );
  const statusLine =
    candidate || restoring || checking || cameraOpen
      ? null
      : preview
        ? !!warned[previewIndex]?.length &&
          shotLine('canh-bao-dang-xem', warningNotice(warned[previewIndex], previewIndex, mode ?? 'standard'), K.amber)
        : notice
          ? shotLine('canh-bao-anh', notice, K.amber, true)
          : shotMsg?.tone === 'warn'
            ? shotLine('ket-qua-anh', shotMsg.text, K.amber, true)
            : null;
  const footer = subFooter ? (
    <View style={{ gap: space.s }}>
      {subFooter.err ? (
        <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>
          {subFooter.err}
        </Text>
      ) : null}
      <BottomActionBar>
        {previousButton}
        <Button
          disabled={drawingNow && (!!drawing?.mode || !outline || outline.points.length < 3)}
          label={subFooter.label}
          // Màn hẹp bỏ biểu tượng để hai nút chung một hàng, nhường chỗ cho ảnh.
          icon={screenWidth < 360 ? undefined : 'save-outline'}
          onPress={subFooter.onPress}
        />
      </BottomActionBar>
    </View>
  ) : areaActions ? (
    <View style={{ gap: space.s }}>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: K.red }}>
          {error}
        </Text>
      ) : null}
      {areaLine}
      <BottomActionBar>
        <Button label="Sai" variant="secondary" onPress={() => setEditArea(true)} />
        {canSavePhotos && (
          <Button label="Để sau" accessibilityLabel={SAVE_PHOTOS} variant="secondary" onPress={savePhotosNow} />
        )}
        <Button
          label="Đúng"
          disabled={
            busy ||
            analyzing ||
            !!(suggested && targetProblem) ||
            showUnable ||
            !!unavailableReason.trim() ||
            !stampEst?.areaCm2 ||
            invalidComparison
          }
          onPress={() => {
            keepSuggestion();
            setUnavailableReason('');
            approve(true);
            setError('');
            setErrors({});
            showRemeasure(false);
            goNext('verify');
          }}
        />
      </BottomActionBar>
    </View>
  ) : setMode && name === 'capture' ? (
    <View style={{ paddingBottom: cameraOpen ? Math.floor(layout.spare / 2) : 0 }}>
      <View
        style={{ gap: footerGap }}
        onLayout={
          cameraOpen && !checking && !error && draftSave !== 'error'
            ? (e) => {
                const h = Math.ceil(e.nativeEvent.layout.height);
                setFooterHeight((old) => Math.max(old, h));
              }
            : shooting && !cameraOpen
              ? (e) => setDoneHeight(Math.ceil(e.nativeEvent.layout.height))
              : undefined
        }
      >
        {error ? (
          <Text accessibilityRole="alert" style={{ color: K.red }}>
            {error}
          </Text>
        ) : null}
        {draftSave === 'error' && shots.length > 0 ? (
          <Text accessibilityRole="alert" style={{ color: K.red }}>
            Chưa lưu được bộ ảnh. Chọn “Thử lưu lại”.
          </Text>
        ) : null}
        <CaptureSyncLine id={shotSet?.id} />
        {statusLine}
        {preview ? (
          <ReviewActions
            onClose={previousStep}
            onRetake={() => startRetake(preview.key, false)}
            // Mỗi ảnh hai mặt gắn với một mặt. Xóa ảnh giữa bộ sẽ đẩy ảnh sau sang sai mặt, nên chỉ cho chụp lại.
            onDelete={planes && previewIndex < shots.length - 1 ? undefined : () => askRemove(preview.key)}
          />
        ) : restoring || checking ? (
          <Text testID="dang-kiem-anh" accessibilityLiveRegion="polite" style={{ color: K.text }}>
            {restoring ? 'Đang mở ảnh đã chụp…' : 'Đang kiểm tra ảnh. Chờ một chút nhé'}
          </Text>
        ) : shots.length >= SET_MAX && !retakeKey ? (
          notice ? (
            <View style={{ gap: space.s }}>
              {!warned[noticeIndex].some((x) => x.kind === 'stamp') && (
                <Button
                  label={sections ? 'Tiếp tục kiểm tra độ phủ' : 'Tiếp tục đo'}
                  disabled={!canReview}
                  onPress={() => onceTap('right', continueAfterNotice)}
                />
              )}
              <Button
                label={`Chụp lại ${unit} ${noticeIndex + 1}`}
                icon="camera-outline"
                variant="secondary"
                disabled={pending}
                onPress={() => onceTap('left', () => startRetake(shots[noticeIndex].key, false))}
              />
            </View>
          ) : (
            <Button label="Tiếp" disabled={!canReview} onPress={finishShooting} />
          )
        ) : draftSave === 'error' ? (
          <Button
            label="Thử lưu lại"
            onPress={() => {
              if (shotRef.current) applySet(shotRef.current);
            }}
          />
        ) : (
          <View testID="camera-actions" style={{ alignItems: 'center' }}>
            <ShutterRow
              mode={
                notice ? (
                  <SlotButton
                    testID="chup-lai-canh-bao"
                    label={`Chụp lại ${unit} ${noticeIndex + 1}`}
                    icon="camera-outline"
                    disabled={pending}
                    onPress={() => onceTap('left', () => startRetake(shots[noticeIndex].key, false))}
                  />
                ) : cameraActions?.confirmAngle ? (
                  <Pressable
                    testID="xac-nhan-goc"
                    accessibilityRole="button"
                    disabled={pending}
                    accessibilityLabel={`Xác nhận góc chụp ảnh ${position + 1}, ${shotName(mode ?? 'standard', viewIndex).toLowerCase()}`}
                    onPress={() => onceTap('left', cameraActions.confirmAngle!)}
                    style={[
                      captureUI.action,
                      {
                        backgroundColor: K.primary,
                        borderRadius: space.m,
                        paddingHorizontal: space.s,
                        maxWidth: '100%',
                      },
                    ]}
                  >
                    <Text style={[captureUI.label, { color: K.bg }]}>Xác nhận góc</Text>
                  </Pressable>
                ) : retakeKey ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Hủy chụp lại"
                    testID="dang-chup-lai"
                    disabled={pending}
                    onPress={() => onceTap('left', previousStep)}
                    style={captureUI.action}
                  >
                    <AppIcon name="close-circle-outline" size={captureUI.icon} color={K.primary} />
                    <Text style={captureUI.label}>Hủy</Text>
                  </Pressable>
                ) : (
                  stitched &&
                  !auto &&
                  !cameraActions?.needsPermission && (
                    <SlotButton
                      testID="doi-huong"
                      label={'Đổi hướng'}
                      icon="compass-outline"
                      disabled={pending}
                      onPress={() => onceTap('left', () => setChooseDirection(true))}
                    />
                  )
                )
              }
              shutter={
                notice ? null : draftSave === 'saving' ? (
                  <Muted>Đang lưu…</Muted>
                ) : (
                  !cameraActions?.needsPermission && cameraActions?.shutter
                )
              }
              timer={
                notice ? (
                  <SlotButton
                    testID="tiep-tuc-canh-bao"
                    label={`Tiếp tục ${unit} ${shots.length + 1}`}
                    icon="arrow-forward-circle-outline"
                    disabled={pending}
                    onPress={() => onceTap('right', continueAfterNotice)}
                  />
                ) : (
                  cameraActions?.autoAvailable && (
                    <Pressable
                      testID="tu-chup"
                      accessibilityRole="button"
                      accessibilityLabel={auto ? 'Tạm dừng tự chụp' : 'Tiếp tục tự chụp'}
                      disabled={pending}
                      onPress={() => onceTap('right', () => setAuto(!auto))}
                      style={captureUI.action}
                    >
                      <AppIcon
                        name={auto ? 'pause-circle-outline' : 'play-circle-outline'}
                        size={captureUI.icon}
                        color={K.primary}
                      />
                      <Text style={captureUI.label}>{auto ? 'Tạm dừng' : 'Tự chụp'}</Text>
                    </Pressable>
                  )
                )
              }
            />
          </View>
        )}
      </View>
    </View>
  ) : setMode && name === 'set' ? (
    <View style={{ gap: space.s }}>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>
          {error}
        </Text>
      ) : null}
      {draftSave === 'error' && (
        <Button
          label="Chưa lưu được bộ ảnh. Thử lại"
          variant="secondary"
          onPress={() => {
            if (shotRef.current) applySet(shotRef.current);
          }}
        />
      )}
      <BottomActionBar>
        {shots.length >= SET_MAX && browsing ? (
          <Button
            label={`Chụp lại ${unit} này`}
            icon="camera-reverse-outline"
            variant="secondary"
            disabled={pending}
            onPress={() => startRetake(browsing.key, true)}
          />
        ) : (
          previousButton
        )}
        <Button
          label={sections ? 'Về phiếu đánh giá' : 'Dùng ảnh này'}
          disabled={
            pending || draftSave !== 'saved' || !browsing || !!browsing.capture.referenceOnly || shots.length < SET_MIN
          }
          onPress={sections && shotSet ? () => measureRep(shotSet, representative ?? shots[0]) : selectRep}
        />
      </BottomActionBar>
      {shots.length >= SET_MAX && (
        <Button
          testID="luu-anh-dien-sau"
          label={SAVE_PHOTOS}
          icon="save-outline"
          variant="outline"
          disabled={pending || draftSave !== 'saved'}
          onPress={() => askSavePhotos()}
        />
      )}
    </View>
  ) : name === 'capture' ? null : (
    <View style={{ gap: space.s }}>
      {labelSave === 'error' && editing && editDirty && !saved && (
        <View>
          <Text accessibilityRole="alert" style={{ color: K.red }}>
            Chưa lưu được phần gán nhãn.
          </Text>
          <Button label="Thử lưu lại" variant="secondary" disabled={busy} onPress={() => void saveLabelStep()} />
        </View>
      )}
      {saveFailed && name === 'review' ? (
        <IssueNotice code="save_failed" tone="red" onAction={{ retry_save: () => void saveLabels() }} />
      ) : null}
      {error && !(name === 'fit' && blurry) ? (
        <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>
          {error}
        </Text>
      ) : null}
      {checkingStamp && !noStampOpen && !stampDecision && suggestion ? (
        <Text testID="tem-tu-dong" style={{ color: K.text, textAlign: 'center', fontWeight: '600' }}>
          Đã nhận diện tem. Kiểm tra khung vàng và cỡ tem {FIXED_STAMP_LABEL}.
        </Text>
      ) : null}
      {checkingStamp && (missingStamp || noStampOpen) ? (
        <>
          <Text style={{ color: K.text, textAlign: 'center', fontWeight: '600' }}>
            {noStampOpen
              ? 'Chọn lý do bỏ qua hiệu chuẩn.'
              : candidateStamp?.status === 'multiple'
                ? 'Có nhiều vùng giống tem.'
                : candidateStamp?.status === 'error'
                  ? 'Không đọc được tem. Hãy thử lại.'
                  : 'Không tìm thấy tem.'}
          </Text>
          {stampOptions}
          {missingStamp && !noStampOpen && candidateStamp?.status === 'error' ? (
            <Button label="Dò lại tem" variant="ghost" onPress={scanAgain} />
          ) : null}
          {missingStamp && !noStampOpen && !editing ? (
            <View testID="chup-lai-tem">
              <Button label="Chụp lại" variant="ghost" onPress={retake} />
            </View>
          ) : null}
        </>
      ) : null}
      {name === 'tissue' && tissuePhase === 'paint' && !regions.length && !editing ? (
        reason === null ? (
          <Button
            label="Không thể khoanh vùng mô"
            variant="secondary"
            icon="help-circle-outline"
            onPress={() => setReason('')}
          />
        ) : (
          <View style={{ gap: space.s }}>
            <Field
              label="Lý do không thể khoanh vùng mô"
              placeholder="Nhập lý do"
              value={reason}
              onChangeText={setReason}
            />
            <BottomActionBar>
              <Button label="Hủy" variant="secondary" onPress={() => setReason(null)} />
              <Button label="Điền phiếu" disabled={!reason.trim()} onPress={next} />
            </BottomActionBar>
          </View>
        )
      ) : null}

      {annotating && tissuePhase === 'paint' ? (
        <View
          style={{
            flexDirection: 'row',
            gap: space.m,
            alignItems: 'center',
            paddingHorizontal: footerEdge.sideExtra(screenWidth),
          }}
        >
          <HistoryButton
            testID="hoan-tac-cac-vung"
            label="Hoàn tác"
            icon="capture-undo"
            disabled={!tissueUi.undo}
            onPress={() => tissueCtl.current?.undo()}
          />
          <HistoryButton
            testID="lam-lai-cac-vung"
            label="Làm lại"
            icon="capture-redo"
            disabled={!tissueUi.redo}
            onPress={() => tissueCtl.current?.redo()}
          />
          <View style={{ flex: 1 }}>
            {action && <Button label={action.label} disabled={action.disabled} onPress={action.onPress} />}
          </View>
        </View>
      ) : (
        <BottomActionBar>
          {/* Bước viền của bộ ảnh đã có nút lùi ở thanh đầu, nhường chỗ cho ảnh. */}
          {(idx > 0 && !(setMode && name === 'outline')) || noStampOpen ? previousButton : null}
          {name === 'review' ? (
            <Button
              label={busy ? 'Đang lưu…' : saveLabel}
              icon={shortFooter ? undefined : 'save-outline'}
              loading={busy}
              disabled={!editing && !capabilities}
              onPress={() => void saveLabels()}
            />
          ) : name === 'fit' && blurry ? (
            <Button label="Chụp lại" icon="camera-outline" onPress={retakeNow} />
          ) : beyondOpen || missingStamp || (name === 'fit' && noStampOpen) ? null : primaryFor[name] ? (
            <Button
              label={primaryFor[name]!.label}
              icon={shortFooter ? undefined : (primaryFor[name]!.icon ?? 'chevron-forward')}
              disabled={busy || primaryFor[name]!.disabled}
              onPress={primaryFor[name]!.onPress}
            />
          ) : null}
        </BottomActionBar>
      )}
    </View>
  );

  const startOver = () => {
    setDraftMenu(false);
    confirmDanger(
      'Làm lại từ đầu?',
      editIm
        ? 'Các dấu và số đo đang chỉnh sẽ bị bỏ. Hồ sơ đã lưu chỉ thay đổi khi lưu lại.'
        : 'Số đo và vùng mô đang gán sẽ bị bỏ. Bộ ảnh được giữ nguyên để chọn lại ảnh đại diện.',
      () => {
        resetMarks();
        setError('');
        setErrors({});
        if (editIm) {
          restart();
          setName('fit');
        } else {
          setMeasuredKey(null);
          setPhoto(null);
          setName('set');
          if (shotRef.current)
            applySet({
              ...shotRef.current,
              annotation: undefined,
              representativeKey: null,
              updatedAt: new Date().toISOString(),
            });
        }
      },
      'Làm lại',
    );
  };
  const hasMenu = !candidate && !resumeDraft;
  const fitChoice = !choosingSet && name === 'fit' && !noStampOpen && !blurry && !analyzing;
  const measured = !!outline || !!manual || regions.length > 0;
  const waiting = pending ? 'Đang xử lý…' : undefined;
  // Ba nhóm: việc trên ảnh hoặc dấu đang xem, rời lần khám, xóa. Mỗi việc chỉ có một tên ở mọi bước.
  const photoTasks: MenuItem[] = [
    ...(fitChoice
      ? [
          ...(currentFrame
            ? []
            : [
                frameFit === 'within'
                  ? {
                      label: 'Ảnh chỉ thấy một phần vết',
                      icon: 'image-outline' as const,
                      onPress: () => chooseFit('beyond'),
                    }
                  : {
                      label: 'Ảnh thấy trọn vết',
                      icon: 'image-outline' as const,
                      onPress: () => chooseFit('within'),
                    },
              ]),
          ...(['closed', 'skipped'] as const).map((v) => ({
            label: FRAME_FIT_LABEL[v],
            icon: 'crop-outline' as const,
            onPress: () => chooseFit(v),
          })),
        ]
      : []),
    ...(annotating && tissuePhase === 'paint'
      ? regions.map((r, i) => ({
          label: `Sửa vùng ${i + 1} · ${TISSUE_LABEL[r.tissue]}`,
          icon: 'create-outline' as const,
          onPress: () => tissueCtl.current?.edit(r.id),
        }))
      : []),
    ...(annotating && tissuePhase === 'edit'
      ? [
          {
            label: 'Đổi loại mô',
            icon: 'swap-horizontal' as const,
            onPress: () => tissueCtl.current?.changeType(),
          },
          {
            label: 'Xóa vùng',
            icon: 'trash-outline' as const,
            danger: true,
            onPress: () =>
              confirmDanger(
                `Xóa vùng ${tissueUi.index}?`,
                'Các vùng còn lại được giữ nguyên.',
                () => tissueCtl.current?.remove(),
                'Xóa vùng',
              ),
          },
        ]
      : []),
    ...(setMode &&
    !editing &&
    !subFooter &&
    shots.length >= SET_MAX &&
    (name === 'outline' || name === 'verify' || name === 'tissue')
      ? [
          {
            label: SAVE_PHOTOS,
            detail: 'Bộ ảnh vào hồ sơ, chưa có phiếu đánh giá.',
            icon: 'save-outline' as const,
            disabledReason: waiting ?? (draftSave === 'saved' ? undefined : 'Ảnh chưa lưu xong.'),
            onPress: () => askSavePhotos(),
          },
        ]
      : []),
    ...(setMode && !subFooter && (name === 'outline' || name === 'verify')
      ? [
          {
            label: 'Xem lại 5 ảnh',
            detail: 'Xem, chụp lại hoặc đổi ảnh đo.',
            icon: 'images-outline' as const,
            disabledReason: waiting,
            onPress: () => {
              setError('');
              setErrors({});
              setName('set');
            },
          },
        ]
      : []),
    ...(name === 'set' && browsing && shotSet && shotSet.coverKey !== browsing.key
      ? [
          {
            label: 'Đặt làm ảnh bìa',
            icon: 'image-outline' as const,
            disabledReason: waiting,
            onPress: () => {
              setCoverKey(browsing.key);
              applySet({ ...shotSet, coverKey: browsing.key, updatedAt: new Date().toISOString() });
            },
          },
        ]
      : []),
    ...(!choosingSet && (!setMode || measured)
      ? [
          {
            label: setMode ? 'Đo lại từ đầu' : 'Làm lại từ đầu',
            detail: setMode ? 'Giữ bộ ảnh. Bỏ viền, số đo và vùng mô.' : undefined,
            icon: 'refresh-outline' as const,
            onPress: startOver,
          },
        ]
      : []),
  ];
  const leaveTasks: MenuItem[] = [
    ...(editing
      ? [
          {
            label: 'Lưu phần đang sửa và thoát',
            icon: 'save-outline' as const,
            disabledReason: waiting,
            onPress: () => void saveAndLeave(),
          },
        ]
      : []),
    ...(choosingSet && shots.length > 0 && draftSave === 'error'
      ? [
          {
            label: 'Thử lưu lại',
            icon: 'refresh-outline' as const,
            disabledReason: waiting,
            onPress: () => {
              if (shotRef.current) applySet(shotRef.current);
            },
          },
        ]
      : []),
    ...(!shooting || (shots.length > 0 && draftSave !== 'error')
      ? [
          {
            label: !setMode ? 'Thoát' : draftSave === 'saved' ? 'Thoát, làm tiếp sau' : 'Thoát lần khám',
            detail: setMode && draftSave === 'saved' ? 'Ảnh đã lưu. Làm tiếp từ Trang chủ.' : undefined,
            icon: 'exit-outline' as const,
            testID: 'thoat-quy-trinh',
            disabledReason: waiting,
            onPress: () => exitFlow(),
          },
        ]
      : []),
  ];
  const dropTasks: MenuItem[] = [
    ...(setMode
      ? shots.length
        ? [
            {
              label: `Xóa ${shots.length} ảnh, chụp lại`,
              icon: 'trash-outline' as const,
              danger: true,
              disabledReason: waiting,
              onPress: discardSet,
            },
          ]
        : []
      : [
          {
            label: editing ? 'Hủy chỉnh nhãn' : 'Hủy lần chụp',
            icon: 'close' as const,
            danger: true,
            onPress: cancel,
          },
        ]),
  ];
  const compactTitles: Partial<Record<StepName, string>> = { head: 'Hướng đầu', set: 'Ảnh đại diện' };
  const shortStep = screenWidth / fontScale < 360 ? compactTitles[name] : undefined;
  const measuringFaces = planes && !editing && name === 'verify';
  const frameScreen =
    !resumeDraft &&
    (preparing ||
      !!candidate ||
      (name === 'fit' && !!currentFrame && !blurry && !analyzing) ||
      measuringFaces ||
      // Khi vẽ viền, ảnh nằm ngoài vùng cuộn để thao tác vẽ không kéo màn.
      (drawingNow && !manualNow && !!editorImage) ||
      // Gán vùng mô tự lo vùng cuộn: ảnh thu theo chỗ còn lại, chỉ khóa cuộn khi tay đang trên ảnh.
      name === 'tissue');
  const title =
    !editing && !sections && (name === 'outline' || name === 'verify') && !manualNow && !drawingNow
      ? 'Viền và diện tích'
      : preparing
        ? 'Chuẩn bị chụp'
        : candidate
          ? 'Tìm tem'
          : name === 'fit' && currentFrame
            ? requiredStamps(currentFrame.mode, currentFrame.view) === 1
              ? 'Kiểm tra tem'
              : 'Kiểm tra hai tem'
            : preview
              ? 'Xem ảnh'
              : annotating
                ? tissueTitle
                : drawingNow
                  ? 'Chỉnh đường viền'
                  : manualNow
                    ? 'Nhập diện tích'
                    : planes && !editing && name === 'verify'
                      ? 'Diện tích từng mặt'
                      : sections && name === 'verify'
                        ? 'Số đo toàn vết'
                        : (shortStep ?? STEP_LABEL[name]);
  const viewName = !stitched && position >= 0 && position < SET_MAX ? shotName(mode ?? 'standard', viewIndex) : '';
  const angle = viewName && ' · ' + viewName;
  // Màn rất hẹp: tiêu đề giữ một dòng để nhường chỗ cho khung ngắm. Chế độ vẫn đọc được từ dải ô "Ảnh" hoặc "Phần".
  const shootingTitle =
    angle && screenWidth < 340
      ? retakeKey
        ? 'Chụp lại ' + unit + ' ' + (position + 1)
        : viewName
      : (retakeKey ? 'Chụp lại ' + unit + ' ' + (position + 1) : MODE_NAME[mode ?? 'standard']) + angle;
  const context = `${placeName}. ${idLine}. ${visitText}`;
  const identity = (
    <Header
      back
      onBack={previousStep}
      disabled={pending}
      title={shooting ? shootingTitle : title}
      titleTestID="ten-buoc"
      titleLabel={
        shooting && guidance ? `${shootingTitle}. ${stitched ? 'Phần' : 'Ảnh'} ${position + 1}/${SET_MAX}` : undefined
      }
      context={
        shooting ? (
          <Text
            testID="ngu-canh-chup"
            accessibilityLabel={context}
            style={{ textAlign: 'center', color: K.textSoft, fontSize: T.min }}
          >
            {record} · {placeName}
          </Text>
        ) : undefined
      }
      backTestID={preview ? 'dong-xem-anh' : 'lui-buoc-chup'}
      backLabel={preview ? 'Quay lại bộ ảnh' : 'Quay lại'}
      help={
        shooting || preparing
          ? undefined
          : noStampOpen
            ? 'calib'
            : resumeDraft
              ? 'draft'
              : candidate
                ? 'fit'
                : name === 'fit' && currentFrame
                  ? 'calib'
                  : manualNow
                    ? 'verify'
                    : editing && name === 'review'
                      ? 'edit'
                      : name
      }
      rightInline
      right={
        shooting || preparing ? (
          <Pressable
            testID="hoc-lai"
            accessibilityRole="button"
            accessibilityLabel="Ôn cách chụp"
            disabled={pending || restoring}
            style={captureUI.action}
            onPress={() => {
              setAuto(false);
              setReplay(true);
            }}
          >
            <AppIcon line name="help-circle-outline" size={24} color={K.text} />
          </Pressable>
        ) : hasMenu ? (
          <Pressable
            testID={choosingSet ? 'menu-bo-anh' : 'menu-gan-nhan'}
            accessibilityRole="button"
            accessibilityLabel={choosingSet ? 'Tùy chọn bộ ảnh' : 'Tùy chọn gán nhãn'}
            accessibilityState={{ expanded: draftMenu, disabled: pending }}
            disabled={pending}
            onPress={() => {
              setAuto(false);
              setDraftMenu(true);
            }}
            style={captureUI.action}
          >
            <AppIcon name="ellipsis-vertical" color={pending ? K.textSoft : K.text} size={24} />
          </Pressable>
        ) : null
      }
    >
      {!shooting && (
        <View
          testID="ngu-canh-chup"
          accessible
          accessibilityLabel={context}
          style={{ alignItems: 'center', gap: space.xs }}
        >
          <IdentityLine text={record} detail={placeName} />
          {!choosingSet && !editing && draftSave === 'error' && (
            <TextLink
              label="Chưa lưu được. Thử lại"
              onPress={() => {
                if (shotRef.current) applySet(shotRef.current);
              }}
            />
          )}
          {editIm && (
            <Text testID="nguon-anh-dang-sua" style={{ color: K.textSoft, fontSize: T.caption }}>
              {visitText}
            </Text>
          )}
          {partialKept && frameFit === 'beyond' && !planes && (
            <View testID="chip-anh-mot-phan">
              <Chip label={FRAME_FIT_LABEL.beyond} tone="amber" icon="crop-outline" />
            </View>
          )}
        </View>
      )}
      <TopMenu
        visible={draftMenu}
        onClose={() => setDraftMenu(false)}
        testID="bang-tuy-chon"
        groups={[photoTasks, leaveTasks, dropTasks]}
        head={
          <>
            {choosingSet && shots.length > 0 && draftSave !== 'saved' && (
              <Text
                testID="trang-thai-nhap"
                accessibilityLiveRegion="polite"
                style={{ color: draftSave === 'error' ? K.red : K.text, fontWeight: '700' }}
              >
                {draftSave === 'error' ? 'Chưa lưu được ảnh' : 'Đang lưu…'}
              </Text>
            )}
            {!editing && draftSave === 'saved' && <ServerDraftNotice kind="capture" id={shotSet?.id} />}
          </>
        }
      >
        {fitChoice && (
          <Card style={{ paddingVertical: space.xs }}>
            <Disclosure title="Chi tiết kỹ thuật" icon="document-text-outline">
              <View testID="chi-tiet-ky-thuat">
                <InfoRow label="Nguồn ảnh" value={sourceText} />
                <InfoRow label="Thời điểm chụp" value={timeText} />
                {recognition ? (
                  <InfoRow
                    label="Mô-đun nhận diện"
                    value={
                      usingV5
                        ? 'V5, chạy trên điện thoại'
                        : recognition.modelId === TAP_ID
                          ? 'Tìm viền từ điểm chạm'
                          : `${recognition.modelId} v${recognition.modelVersion} (bộ dò màu thử nghiệm)`
                    }
                  />
                ) : null}
                <InfoRow label="Diện tích tự động" value={aiArea ? `AR: ${aiArea}` : 'Chưa có số đo'} />
                {hit && estimate ? (
                  <InfoRow
                    label="Khoảng cách"
                    value={`${Math.round(hit.centerDistanceM * 100)} cm (${HIT_SOURCE_LABEL[hit.centerSource]})`}
                  />
                ) : null}
                <InfoRow
                  label="Ánh sáng"
                  value={quality.lighting === 'warn' ? 'Cần xem lại' : 'Chưa phát hiện vấn đề'}
                />
                {areaReason ? <Muted>{areaReason}</Muted> : null}
                <Muted>
                  Tính năng kiểm tra chất lượng ảnh đang thử nghiệm và chưa được hiệu chuẩn cho từng loại mô và màu da.
                </Muted>
              </View>
            </Disclosure>
          </Card>
        )}
        <GuideOptions close={() => setDraftMenu(false)} />
      </TopMenu>
    </Header>
  );
  return (
    <FontScaleContext.Provider value={FONT_SCALE}>
      <CompactTextContext.Provider value={screenWidth / fontScale < 340}>
        <SurfaceContext.Provider value={dark ? 'stage' : 'light'}>
          <Spotlight
            menu={draftMenu}
            paused={
              askPhoto ||
              name === 'capture' ||
              auto ||
              preparing ||
              !!candidate ||
              (name === 'fit' && !!currentFrame) ||
              !!resumeDraft ||
              !!preview ||
              pending ||
              manualNow ||
              noStampOpen ||
              !!error ||
              (name === 'fit' && (blurry || analyzing))
            }
            automatic={name !== 'review'}
            fallback={
              name === 'fit'
                ? 'fit'
                : name === 'head'
                  ? 'head'
                  : name === 'outline'
                    ? 'outline'
                    : name === 'tissue'
                      ? tissuePhase === 'paint' && !tissueUi.tissue
                        ? 'pick'
                        : 'tissue'
                      : name === 'verify' || name === 'review' || name === 'set' || name === 'capture'
                        ? name
                        : undefined
            }
          >
            <CaptureBack onBack={() => stepBack(true)} />
            <Screen
              scrollRef={scrollRef}
              padded={!shooting}
              footer={
                resumeDraft ||
                preparing ||
                candidate ||
                (name === 'fit' && currentFrame && !blurry && !analyzing) ||
                measuringFaces
                  ? null
                  : footer
              }
              // key riêng cho màn chụp: tránh nhận số đo trễ của thanh đầu màn xem ảnh, làm khung camera nhỏ đi khi quay lại.
              header={
                <View
                  key={shooting ? 'chup' : 'khac'}
                  onLayout={(e) => (shooting ? setHeaderHeight : setInfoHeight)(Math.ceil(e.nativeEvent.layout.height))}
                >
                  {identity}
                </View>
              }
              renderList={
                frameScreen
                  ? (style) => <View style={[style, { flex: 1, gap: space.s }]}>{body}</View>
                  : name === 'set' && browsing
                    ? (style) => (
                        <View style={[style, { flex: 1, gap: space.xs }]}>
                          <Muted>
                            {sections ? `Xem và chụp lại ${unit} chưa đạt nếu cần.` : 'Ưu tiên ảnh chính diện để đo.'}
                          </Muted>
                          {bestIndex >= 0 && (
                            <TextLink
                              label={`Gợi ý ảnh ${bestIndex + 1} · ${views[bestIndex] === 0 ? 'Chính diện' : 'Rõ và ít cảnh báo'}`}
                              onPress={() => setBrowseKey(shots[bestIndex].key)}
                            />
                          )}
                          <RepresentativeStrip
                            views={views}
                            mode={mode ?? 'standard'}
                            shots={shots}
                            index={browseIndex}
                            select={setBrowseKey}
                          />
                          <ShotPreview
                            key={browsing.key}
                            photo={browsing}
                            title={seqText(browsing.key)}
                            onSwipe={(step) => {
                              const adjacent = shots[browseIndex + step];
                              if (adjacent) setBrowseKey(adjacent.key);
                            }}
                          />
                        </View>
                      )
                    : preview
                      ? (style) => (
                          <View style={[style, { flex: 1, gap: space.l }]}>
                            {candidate && retakeKey ? (
                              <Text style={{ color: K.text, fontWeight: '700' }}>
                                {`Thay ${seqText(retakeKey)} bằng ảnh mới?`}
                                {shotSet?.representativeKey === retakeKey
                                  ? ' Cần chọn lại ảnh đại diện. Các nhãn đã đặt trên ảnh cũ sẽ bị bỏ.'
                                  : ''}
                              </Text>
                            ) : (
                              <ShotStrip
                                warnings={warned.map(warningText)}
                                mode={mode ?? 'standard'}
                                views={views}
                                shots={shots}
                                activeKey={null}
                                checking={false}
                                selectedKey={pickedShot}
                                onPress={setPickedShot}
                              />
                            )}
                            <ShotPreview
                              key={preview.key}
                              photo={preview}
                              title={candidate ? 'Ảnh mới' : seqText(preview.key)}
                              onSwipe={
                                candidate
                                  ? undefined
                                  : (step) => {
                                      const adjacent = shots[previewIndex + step];
                                      if (adjacent) setPickedShot(adjacent.key);
                                    }
                              }
                            />
                          </View>
                        )
                      : undefined
              }
            >
              {editing && resumeDraft ? (
                <Card testID="tiep-tuc-nhap" style={{ gap: space.s }}>
                  <Text
                    style={{ color: K.text, fontWeight: '700' }}
                  >{`Có phần gán nhãn chưa lưu lúc ${fmtDateTime(resumeDraft.at)}`}</Text>
                  <Muted>{`Tiếp tục từ bước ${STEP_LABEL[resumeMarkStep(labelEditSteps('within', false), resumeDraft.step)]} hoặc bắt đầu lại từ nhãn đã lưu.`}</Muted>
                  <View style={{ flexDirection: 'row', gap: space.s }}>
                    <Button label="Tiếp tục" icon="play-outline" onPress={resume} style={{ flex: 1 }} />
                    <Button
                      label="Bắt đầu lại"
                      icon="refresh-outline"
                      variant="secondary"
                      onPress={restart}
                      style={{ flex: 1 }}
                    />
                  </View>
                </Card>
              ) : null}
              {resumeDraft ? null : shooting ? (
                <View style={{ gap: space.s }}>
                  {body}
                  {!restoring && (shots.length > 0 || !cameraActions?.needsPermission) ? (
                    <View style={{ paddingHorizontal: space.m, paddingTop: Math.floor(layout.spare / 8) }}>
                      <ShotStrip
                        cell={layout.cell}
                        arrow={stitched && !retakeKey ? movement(true, Math.max(1, position), edge) : null}
                        warnings={warned.map(warningText)}
                        mode={mode ?? 'standard'}
                        views={views}
                        shots={shots}
                        instructionTitle={guidance?.title}
                        activeKey={notice ? shots[noticeIndex].key : retakeKey}
                        checking={checking}
                        locked={restoring || !!cameraActions?.busy || !!retakeKey}
                        selectedKey={notice && shots.length >= SET_MAX ? shots[noticeIndex].key : null}
                        onPress={(key) => {
                          setAuto(false);
                          setPickedShot(key);
                        }}
                      />
                    </View>
                  ) : null}
                </View>
              ) : (
                body
              )}
              {askPhoto && representative && (
                <PhotoQualitySheet
                  uri={representative.uri}
                  close={() => setAskPhoto(false)}
                  retake={() => {
                    setAskPhoto(false);
                    retakeNow();
                  }}
                  answer={(value) => {
                    setPhotoAnswer(value);
                    setAskPhoto(false);
                    advance('verify');
                  }}
                />
              )}
            </Screen>
          </Spotlight>
        </SurfaceContext.Provider>
      </CompactTextContext.Provider>
    </FontScaleContext.Provider>
  );
}

/** Tin ngắn trong ảnh: hiện 6 giây rồi nhường chỗ cho hướng dẫn chụp. */
function useBriefly<V>(value: V | null) {
  const [seen, setSeen] = useState<V | null>(null);
  useEffect(() => {
    if (value === null) return;
    const timer = setTimeout(() => setSeen(value), 6000);
    return () => clearTimeout(timer);
  }, [value]);
  return value === seen ? null : value;
}

/** Bỏ qua lần chạm thứ hai rơi vào nút mới vừa thay chỗ nút cũ, tính riêng cho mỗi bên của nút chụp. */
function useTapGuard() {
  const last = useRef({ left: -600, right: -600 });
  return useCallback((side: 'left' | 'right', run: () => void) => {
    const now = performance.now();
    if (now - last.current[side] < 600) return;
    last.current[side] = now;
    run();
  }, []);
}

/** Nút phụ hai bên nút chụp. Nút chụp luôn ở giữa nên không đổi chỗ khi nút phụ thay đổi. */
function SlotButton({
  testID,
  label,
  icon,
  disabled,
  onPress,
}: {
  testID: string;
  label: string;
  icon: AppIconName;
  disabled: boolean;
  onPress: () => void;
}) {
  const K = useInk();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[captureUI.action, { maxWidth: '100%' }]}
    >
      <AppIcon name={icon} size={captureUI.icon} color={K.primary} />
      <Text style={captureUI.label}>{label}</Text>
    </Pressable>
  );
}

// Chỉ nhận Back trên màn đang mở. Modal tự xử lý onRequestClose.
/** Nút tròn Hoàn tác, Làm lại ở chân màn Gán vùng mô. */
function HistoryButton({
  testID,
  label,
  icon,
  disabled,
  onPress,
}: {
  testID: string;
  label: string;
  icon: AppIconName;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 52,
        height: 52,
        borderRadius: 26,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: stage.surfaceHi,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <AppIcon name={icon} size={24} color={stage.text} />
    </Pressable>
  );
}

function CaptureBack({ onBack }: { onBack: () => void }) {
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        onBack();
        return true;
      });
      return () => subscription.remove();
    }, [onBack]),
  );
  return null;
}

/** Một dấu đã đặt trên ảnh (Kiểm chứng): biểu tượng hình dạng dấu, tên bước, giá trị; chạm để quay về đúng bước sửa. */
function MarkRow({
  icon,
  label,
  value,
  warn,
  onPress,
  testID,
}: {
  icon: AppIconName;
  label: string;
  value: string;
  warn?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const K = useInk();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}. Chạm để sửa`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        paddingVertical: space.s,
        backgroundColor: pressed ? K.surfaceMuted : 'transparent',
      })}
    >
      <AppIcon name={icon} size={20} color={warn ? K.amber : K.primary} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: K.textSoft, fontSize: T.small }}>{label}</Text>
        <Text style={[{ color: warn ? K.amber : K.text, fontSize: T.small, fontWeight: '600' }, numeric]}>{value}</Text>
      </View>
      <AppIcon name="chevron-forward" size={20} color={K.textSoft} />
    </Pressable>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { Asset } from 'expo-asset';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { BackHandler, Platform, Image as RNImage, Modal, Pressable, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { previousOf } from '@/components/assessment/AssessmentForm';
import { AssessmentSheetForm } from '@/components/assessment/AssessmentSheetForm';
import { CaptureCamera, type CapturedPhoto, type SetControls } from '@/components/capture/CaptureCamera';
import { CheckRow } from '@/components/capture/CheckRow';
import { FlowProgress } from '@/components/capture/FlowProgress';
import { FrameFitCards } from '@/components/capture/FrameFitCards';
import { PhotoZoom, ReviewActions, SetGrid, ShotPreview, ShotStrip } from '@/components/capture/PhotoSet';
import { PhotoWithOutline } from '@/components/capture/PhotoWithOutline';
import { StampEditor, type StampSizeDraft } from '@/components/capture/StampEditor';
import { EndHandle, MarkedPhoto, placeOnTap } from '@/components/capture/StepMarkers';
import { DragHint, StepPrompt, type PromptTone } from '@/components/capture/StepPrompt';
import { lowerFirst, TissueRegionEditor, type TissueEditorControl, type TissuePhase } from '@/components/capture/TissueRegionEditor';
import { IssueNotice } from '@/components/RecordParts';
import { OutlineEditor } from '@/components/OutlineEditor';
import { NoAccess, useCanManage } from '@/components/Guard';
import { SurfaceContext, useInk } from '@/components/surface';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Choices, Disclosure, Field, Header, InfoRow, Muted, Notice, Screen, SectionTitle, TextLink, WoundPhoto } from '@/components/ui';
import { ReferencePhoto } from '@/components/assessment/ReferencePhoto';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { aiOffAfterCaptureForTest, getRecognizer, type RecognitionResult } from '@/lib/ai';
import { analyzeImage } from '@/lib/capture/analyzeImage';
import { distanceSource, estimateAreaCm2, HIT_SOURCE_LABEL } from '@/lib/capture/ar';
import { CAPTURE_PROFILE_LABEL } from '@/lib/capture/gate';
import { DEFAULT_ROI, unknownQuality } from '@/lib/capture/quality';
import { discardTempPhoto } from '@/lib/capture/tempPhoto';
import type { CaptureMetadata, CaptureQuality, DeviceCapabilities, Roi } from '@/lib/capture/types';
import { nextPatientCode, nextWoundCode, VERIFICATION_LABEL, verificationProblem, visitWoundImage } from '@/lib/captureRecord';
import { captureSteps, labelEditSteps, photoKindText, photoMeasureText, STEP_LABEL, staleMarks, suggestionFit, withSetReview, type StepName } from '@/lib/captureSteps';
import { missingText } from '@/lib/draftImages';
import { addShot, chooseRepresentative, draftOf, markSourceProblem, draftScope, measureBlocker, newDraft, removeShot, replaceShot, SET_MAX, SET_MIN } from '@/lib/captureSet';
import { nextVisitCode, todayVisits, visitTime } from '@/lib/visits';
import { woundLocationProblem, woundShortName } from '@/lib/woundLocation';
import { naturalLocation, onsetText } from '@/lib/woundSites';
import { assessmentProblems, causeProblem, causeText, locationProblem, type CauseConfirmationCode, type CauseGroupCode, type CauseSubtypeCode, type AssessmentDraft, type AssessmentField, type LocationCode, type RegionCode, type SideCode, type SiteCode } from '@/lib/clinicalCatalog';
import { deviceWarnings, readingText, type DeviceReading } from '@/lib/deviceCheck';
import { readDevice } from '@/lib/deviceCheckRead';
import { confirm } from '@/lib/dialog';
import { angleFromPoint, dimsProblem, FRAME_FIT_LABEL, measurable, normDeg, NO_CALIBRATION_TEXT, segmentProblem, type FrameFit, type Segment } from '@/lib/photoMarks';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { MEASURE_METHODS } from '@/lib/measureMethod';
import { defaultOutline, simplifyOutline, type Point } from '@/lib/imageLabel';
import { formatAreaDisplay, parseArea } from '@/lib/naming';
import { DEMO_ASSETS } from '@/lib/seed';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { regionProblems, sameRegions, TISSUE_COLOR, TISSUE_LABEL, TISSUE_STATE, tissueState, tissueSummary, type RegionTissue, type TissueRegion } from '@/lib/tissueRegions';
import { imageSourceLine } from '@/lib/woundImages';
import { buildStampCalibration, NO_STAMP_LABEL, quadProblem, sizeProblem, STAMP_ESTIMATE_NOTE, stampEstimate, type NoStampReason, type StampCalibration, type StampInput, type StampSize } from '@/lib/stampCalibration';
import type { CaptureSetDraft, CaptureShot, VerificationStatus, WoundImage } from '@/lib/types';
import { inkFor, numeric, space, T } from '@/theme';

function roiFrom(d: RecognitionResult | null): Roi {
  if (!d?.found || !d.box) return DEFAULT_ROI;
  const b = d.box, pad = 0.15;
  const x = Math.max(0, b.x - b.width * pad), y = Math.max(0, b.y - b.height * pad);
  return { x, y, width: Math.min(1 - x, b.width * (1 + 2 * pad)), height: Math.min(1 - y, b.height * (1 + 2 * pad)) };
}
function estimateFor(photo: CapturedPhoto | null, found: RecognitionResult | null) {
  const hit = photo?.ar?.centerHit;
  if (!photo?.ar || !hit || !found?.found || !found.center || found.areaFraction === null) return null;
  return estimateAreaCm2({
    areaFraction: found.areaFraction, imageWidth: photo.width, imageHeight: photo.height,
    intrinsics: photo.ar.intrinsics, distanceM: hit.centerDistanceM, point: found.center,
    planeNormal: hit.planeNormal, cameraForward: photo.ar.cameraForward,
  });
}

type DraftOutline = { points: Point[]; source: 'ai_edited' | 'manual'; start: Point[] | null };
type HalfLine = { a: Point | null; b: Point | null };
type Decision = 'set' | 'skipped' | null;
const EMPTY_LINE: HalfLine = { a: null, b: null };
const fullLine = (l: HalfLine): Segment | null => (l.a && l.b ? { a: l.a, b: l.b } : null);

/** 09/12/2026: trạng thái các bước của luồng gán nhãn ảnh đã có, nạp từ ảnh (hoặc từ bản nháp làm dở). */
interface EditSeed {
  step?: StepName;
  targetVersion?: number; lengthFor?: number | null; widthFor?: number | null;
  drawing?: { before: DraftOutline | null };
  manual?: { areaText: string; method: string; confirmed: boolean; error: string };
  frameFit: FrameFit | null; partialKept: boolean; partialMarking: boolean; targetSkipped: boolean;
  target: Point | null; head: { deg: number; source: 'doctor' | 'previous_confirmed' } | null; headDecision: Decision;
  outline: DraftOutline | null; outlineFor: number | null; verify: VerificationStatus | '';
  lengthLine: HalfLine; lengthDecision: Decision; widthLine: HalfLine; widthDecision: Decision;
  dimL: string; dimW: string; dimMethod: string; areaText: string; method: string; indep: { areaCm2: number; method: string } | null;
  working?: TissueRegion | null; regions: TissueRegion[]; tissueDone: boolean; tissueConfirm: boolean;
  /** 15/12/2026: bước Hiệu chuẩn. stampDecision null: chưa quyết định; 'stamp': đã xác nhận tem; 'none': không có tem hoặc không dùng được. */
  stampCorners: Point[]; stampSize: StampSizeDraft; stampDecision: 'stamp' | 'none' | null; stampReason: NoStampReason | null;
}
const numText = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v).replace('.', ','));
function seedFromImage(im: WoundImage): EditSeed {
  const fit = im.frameFit ?? null;
  const marked = !!im.frameFit; // ảnh đã qua luồng đánh dấu: bước không có dấu là đã bỏ qua
  const o = im.label?.outline && im.label.outline.length >= 3 ? im.label.outline : null;
  const v = im.verification?.status ?? '';
  return {
    frameFit: fit, partialKept: fit === 'beyond', partialMarking: fit === 'beyond' && (!!im.target || !!im.head), targetSkipped: fit === 'beyond' && !im.target,
    target: im.target ? [im.target.point[0], im.target.point[1]] : null,
    head: im.head ? { deg: im.head.deg, source: im.head.source } : null, headDecision: im.head ? 'set' : marked ? 'skipped' : null,
    outline: o ? { points: o.map(([x, y]) => [x, y] as Point), source: im.label?.outlineSource === 'manual' ? 'manual' : 'ai_edited', start: o } : null,
    outlineFor: o || v === 'match' || (marked && fit === 'within') ? 0 : null,
    verify: o ? (v === 'match' ? 'mismatch' : v || 'no_result') : v,
    lengthLine: im.lines?.length ? { a: im.lines.length.a, b: im.lines.length.b } : EMPTY_LINE, lengthDecision: im.lines?.length ? 'set' : marked ? 'skipped' : null,
    widthLine: im.lines?.width ? { a: im.lines.width.a, b: im.lines.width.b } : EMPTY_LINE, widthDecision: im.lines?.width ? 'set' : marked ? 'skipped' : null,
    dimL: numText(im.dims?.lengthCm), dimW: numText(im.dims?.widthCm), dimMethod: im.dims?.method ?? '',
    areaText: im.areaCm2 !== null && fit !== 'beyond' ? numText(im.areaCm2) : '', method: im.areaCm2 !== null ? im.measureMethod ?? '' : '',
    indep: im.independentArea ? { areaCm2: im.independentArea.areaCm2, method: im.independentArea.method } : null,
    regions: im.tissue?.regions.map((r) => ({ ...r, polygon: r.polygon.map(([x, y]) => [x, y] as Point) })) ?? [],
    tissueDone: !!im.tissue, tissueConfirm: false,
    ...stampSeed(im.stamp),
  };
}
const EMPTY_SIZE: StampSizeDraft = { kind: null, w: '', h: '' };
/** 15/12/2026: nạp lại bước Hiệu chuẩn từ bản ghi tem của ảnh (bản ghi đã vô hiệu không dùng lại). */
function stampSeed(c: StampCalibration | undefined): Pick<EditSeed, 'stampCorners' | 'stampSize' | 'stampDecision' | 'stampReason'> {
  if (!c || c.invalidatedAt) return { stampCorners: [], stampSize: EMPTY_SIZE, stampDecision: null, stampReason: null };
  if (c.status === 'none') return { stampCorners: [], stampSize: EMPTY_SIZE, stampDecision: 'none', stampReason: c.noStampReason ?? 'no_stamp' };
  const sz = c.size!;
  return { stampCorners: (c.corners ?? []).map(([x, y]) => [x, y] as Point), stampSize: sz.kind === 'custom' ? { kind: 'custom', w: numText(sz.widthMm), h: numText(sz.heightMm) } : { kind: sz.kind, w: '', h: '' }, stampDecision: 'stamp', stampReason: null };
}
/** Kích thước tem từ lựa chọn trên màn; null khi chưa chọn (không mặc định). */
function stampSizeOf(d: StampSizeDraft): StampSize | null {
  if (!d.kind) return null;
  if (d.kind === '20x20') return { kind: d.kind, widthMm: 20, heightMm: 20 };
  if (d.kind === '10x10') return { kind: d.kind, widthMm: 10, heightMm: 10 };
  const v = (t: string) => (t.trim() ? Number(t.replace(',', '.')) : NaN);
  return { kind: 'custom', widthMm: v(d.w), heightMm: v(d.h) };
}
/** Kết quả AI đã lưu cùng ảnh (viền gợi ý), dùng lại khi gán nhãn ảnh đã có. */
function savedRecognition(im: WoundImage | undefined): RecognitionResult | null {
  const wd = im?.capture?.wound;
  if (!wd) return null;
  return { found: true, box: wd.box, hull: wd.hull as [number, number][], center: { x: wd.box.x + wd.box.width / 2, y: wd.box.y + wd.box.height / 2 }, areaFraction: wd.areaFraction, areaCm2: wd.areaCm2, contrast: wd.contrast ?? null, confidence: wd.confidence, modelId: wd.detector, modelVersion: wd.modelVersion } as RecognitionResult;
}
const photoOf = (im: WoundImage): CapturedPhoto => {
  const asset = im.uri ? null : Asset.fromModule(DEMO_ASSETS[im.demoAsset ?? 1]);
  return {
    uri: im.uri ?? asset!.uri,
    width: im.capture?.width ?? asset?.width ?? 480, height: im.capture?.height ?? asset?.height ?? 360,
    ext: im.ext, captureDate: im.captureDate,
    imageSource: im.capture?.imageSource ?? 'gallery', takenAt: im.capturedAt ?? im.capture?.capturedAt ?? null,
    sessionId: im.capture?.sessionId ?? '', sourceDateKnown: im.source !== 'demo', gate: im.capture?.gate,
  } as unknown as CapturedPhoto;
};
/** 16/12/2026: ảnh của bộ (đã qua kiểm tra chất lượng) thành ảnh làm việc của các bước đánh dấu. */
const shotPhoto = (s: CaptureShot): CapturedPhoto => ({
  uri: s.uri, width: s.width, height: s.height, ext: s.ext, captureDate: s.captureDate ?? s.takenAt.slice(0, 10), sourceDateKnown: s.capture.sourceDateKnown !== false,
  imageSource: s.capture.imageSource === 'gallery' ? 'gallery' : 'live_camera', takenAt: s.capture.capturedAt, sessionId: s.capture.sessionId, gate: s.capture.gate!,
  ...(s.capture.ar ? { ar: s.capture.ar } : {}),
} as CapturedPhoto);

/**
 * Luồng chụp và đánh dấu của bác sĩ.
 * 09/12/2026: mỗi màn một nhiệm vụ (captureSteps.ts): Chụp ảnh → Phân loại → Chọn vết → Hướng đầu → Đường viền (Khoanh tay là màn riêng)
 * → Chiều dài → Chiều rộng → Kiểm chứng (Ghi số đo thủ công là màn riêng) → Đánh giá → Xem lại → Lưu ảnh và đánh giá.
 * Đầu mỗi màn ghi "BN · VT · vị trí · LK". Mọi dấu lưu theo tọa độ 0..1 của ảnh gốc.
 * - Luồng B (?woundId=, có thể kèm visitId): giữ nghiệp vụ bản thuyết trình (B09..B12): vị trí, nguyên nhân lấy từ hồ sơ vết;
 *   một lần hoàn tất tạo đúng một ảnh và một phiếu đánh giá trỏ tới ảnh đó, cùng bệnh nhân, vết, lần khám.
 *   Chưa xác định lần khám mà hôm nay hồ sơ đã có lần khám: bác sĩ chọn "Thêm vào lần khám đang có" hoặc "Bắt đầu lần khám mới".
 * - Vết thương quá lớn: Chụp lại, hoặc Lưu ảnh rồi Tiếp tục (thẳng tới Kiểm chứng) hoặc Đánh dấu trên ảnh (chọn vết, hướng đầu, bỏ qua được).
 * - Luồng A (?luong=moi): chụp vết mới trước khi gắn hồ sơ, giữ cách làm hiện có (Đánh giá, Bệnh nhân, Vết thương trước khi lưu).
 * Ảnh chưa lưu là dữ liệu tạm. Lùi bước không mất dữ liệu đã nhập trên cùng ảnh; chụp lại thì xóa mọi dấu của ảnh cũ.
 * Lưu một lần ghi (saveCaptureRecord, khóa theo captureId): bấm lưu hai lần hay gửi lại không tạo ảnh, lần khám trùng.
 * 09/12/2026: bước "Gán vùng mô" ngay sau Đường viền (chỉ ảnh nằm trọn khung, bỏ qua được). Mỗi vết một ảnh mới trong một lượt:
 * lượt đã có ảnh của vết thì lưu là "Chụp lại" thay ảnh đó (?thay=IMG.., ảnh cũ chuyển Không sử dụng, không xóa; hủy thì giữ nguyên).
 * ?anh=IMG..: luồng gán nhãn ẢNH ĐÃ CÓ (ảnh lượt khám hoặc ảnh bệnh nhân gửi), cùng các bước đánh dấu, bắt đầu ở Kiểm tra ảnh,
 * sau Kiểm chứng đi thẳng Xem lại → Lưu nhãn; không chụp lại, không điền lại phiếu, không tạo lượt khám hay phiếu (saveImageMarks).
 * Phần đang gán dở lưu nháp theo ảnh (labelDrafts) để mở lại tiếp tục; Hủy bỏ nháp, nhãn cũ giữ nguyên.
 */
export default function CaptureFlow() {
  // tu=ho-so: mở từ hồ sơ: Hủy quay về đúng chỗ đó. visitId: "Thêm ảnh vào lần khám này" (giữ mã lượt).
  // lanKham=moi: mở từ "Bắt đầu lần khám" (đã chọn lần khám mới).
  // 14/12/2026: buoc=outline|tissue mở thẳng công cụ vùng đo hoặc vùng mô của ảnh đã có (từ phiếu đánh giá), lưu nhãn xong quay về phiếu.
  // 15/12/2026 (chọn vị trí trước khi chụp): luồng A nhận vị trí đã xác nhận ở màn "Vị trí vết thương": vung (nhóm), kv (vùng), vt (vị trí),
  // ben (bên), mt (tên vị trí nhập tay); bn là hồ sơ có sẵn hoặc 'moi' (hồ sơ mới theo mã, tạo khi lưu). Vết thương chỉ tạo khi lưu ảnh.
  // 16/12/2026: ng, ngc, xn (nhóm, loại chi tiết, trạng thái xác nhận nguyên nhân), kp (thời điểm khởi phát) khai báo ở màn vết thương mới.
  const { woundId, luong, bn, visitId, lanKham, anh, thay, buoc, vung, kv, vt, ben, mt, ng, ngc, xn, kp } = useLocalSearchParams<{ woundId?: string; luong?: string; bn?: string; tu?: string; visitId?: string; lanKham?: string; anh?: string; thay?: string; buoc?: string; vung?: string; kv?: string; vt?: string; ben?: string; mt?: string; ng?: string; ngc?: string; xn?: string; kp?: string }>();
  const flow: 'A' | 'B' = woundId ? 'B' : 'A';
  // 14/12/2026: buồng chụp nền tối cho "Chụp và đánh dấu" (luồng B, mở từ hồ sơ vết) và chỉnh nhãn ảnh đã có (?anh=), từ camera tới hết Xem lại.
  // Luồng A (vết thương mới, có màn chọn hồ sơ và vị trí) giữ nền trắng. Lưu xong sang phiếu đánh giá hoặc thoát về hồ sơ: nền trắng như cũ.
  // 15/12/2026: luồng A (vị trí đã chọn trước) cũng vào buồng chụp nền tối; hai luồng dùng chung các bước từ camera tới Xem lại.
  const insets = useSafeAreaInsets();
  const { width: screenWidth, fontScale } = useWindowDimensions();
  const shortFooter = screenWidth / fontScale < 370;
  const [draftMenu, setDraftMenu] = useState(false);
  const dark = true;
  const K = inkFor(dark ? 'stage' : 'light');
  const { data, me, saveCaptureRecord, saveImageMarks, setLabelDraft, saveCaptureDraft, restoreCaptureDraft, dropCaptureDraft } = useStore();
  // 09/12/2026: ảnh đã có cần gán nhãn (đúng vết). Nạp một lần lúc mở; bản nháp làm dở hỏi trước khi dùng.
  const editIm = anh ? data.images.find((i) => i.id === anh && i.woundId === woundId) : undefined;
  const editing = !!anh;
  const editSrcProblem = editIm ? markSourceProblem(data, editIm.id) : null;
  const [seed] = useState<EditSeed | null>(() => (editIm ? seedFromImage(editIm) : null));
  const [resumeDraft, setResumeDraft] = useState(() => (editIm ? (data.labelDrafts ?? []).find((x) => x.imageId === editIm.id && x.by === me?.id) ?? null : null));
  const { wound, patient } = useLookups();
  const w = flow === 'B' ? wound(woundId) : undefined;
  const p = w ? patient(w.patientId) : undefined;
  const canManage = useCanManage(p);

  const jumpTo: StepName | null = seed && (buoc === 'outline' || buoc === 'tissue') ? buoc : null;
  const [name, setName] = useState<StepName>(jumpTo ?? (seed ? 'fit' : 'capture'));
  const [fromReview, setFromReview] = useState(!!jumpTo);
  const [photo, setPhoto] = useState<CapturedPhoto | null>(() => (editIm ? photoOf(editIm) : null));
  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(null);
  const [photoWound, setPhotoWound] = useState<RecognitionResult | null>(() => savedRecognition(editIm));
  const [quality, setQuality] = useState<CaptureQuality>(() => editIm?.capture?.quality ?? unknownQuality());
  const [analyzing, setAnalyzing] = useState(false);
  const [verify, setVerify] = useState<VerificationStatus | ''>(seed?.verify ?? '');
  const [areaText, setAreaText] = useState(seed?.areaText ?? '');
  const [method, setMethod] = useState(seed?.method ?? '');
  const [draft, setDraft] = useState<AssessmentDraft>({});
  const [loc] = useState<Partial<LocationCode>>(() => (flow === 'A' && kv && vt && ben ? { region: kv as RegionCode, site: vt as SiteCode, side: ben as SideCode, ...(vung ? { area: vung } : {}) } : {}));
  const [locDetail] = useState(mt ?? '');
  const [patientChoice] = useState<{ kind: 'existing'; id: string } | { kind: 'new' } | null>(() => (bn === 'moi' ? { kind: 'new' } : bn && data.patients.some((x) => x.id === bn && x.doctorId === me?.id && !x.archivedAt) ? { kind: 'existing', id: bn } : null));
  const [errors, setErrors] = useState<Partial<Record<AssessmentField | 'location' | 'cause' | 'verify' | 'patient', string>>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ imageId: string; woundId: string; visitCode: string | null; visitId: string | null; photoOnly?: boolean } | null>(null);
  const [retakeFrom, setRetakeFrom] = useState<'camera' | 'library' | undefined>(undefined);
  const [cameraKey, setCameraKey] = useState(0);
  // Lần khám: visitId truyền vào thì cố định; không có thì chọn (khi hôm nay đã có lần khám) hoặc bắt đầu lần mới.
  const [visitChoice, setVisitChoice] = useState<string | null>(lanKham === 'moi' ? 'new' : null);
  const [changingVisit, setChangingVisit] = useState(false);
  const [visitRestored, setVisitRestored] = useState(false);
  // Đánh dấu trên ảnh (xóa hết khi chụp lại).
  const [frameFit, setFrameFit] = useState<FrameFit | null>(seed?.frameFit ?? null);
  const [partialKept, setPartialKept] = useState(seed?.partialKept ?? false);
  // Vết thương quá lớn: đánh dấu trên ảnh là tùy chọn (chọn vết, hướng đầu).
  const [partialMarking, setPartialMarking] = useState(seed?.partialMarking ?? false);
  const [targetSkipped, setTargetSkipped] = useState(seed?.targetSkipped ?? false);
  // Vết thương quá lớn: số đo toàn vết đo độc lập (không từ ảnh), bác sĩ xác nhận phương pháp.
  const [indep, setIndep] = useState<{ areaCm2: number; method: string } | null>(seed?.indep ?? null);
  // Màn riêng "Ghi số đo thủ công" (mở từ Kiểm chứng).
  const [manual, setManual] = useState<{ areaText: string; method: string; confirmed: boolean; error: string } | null>(null);
  const [target, setTarget] = useState<Point | null>(seed?.target ?? null);
  const [targetVersion, setTargetVersion] = useState(0);
  const [head, setHead] = useState<{ deg: number; source: 'doctor' | 'previous_confirmed' } | null>(seed?.head ?? null);
  const [headDecision, setHeadDecision] = useState<Decision>(seed?.headDecision ?? null);
  const [outline, setOutline] = useState<DraftOutline | null>(seed?.outline ?? null);
  const [outlineFor, setOutlineFor] = useState<number | null>(seed?.outlineFor ?? null);
  const [drawing, setDrawing] = useState<{ before: DraftOutline | null; history: Point[][] } | null>(null);
  const [lengthLine, setLengthLine] = useState<HalfLine>(seed?.lengthLine ?? EMPTY_LINE);
  const [lengthDecision, setLengthDecision] = useState<Decision>(seed?.lengthDecision ?? null);
  const [lengthFor, setLengthFor] = useState<number | null>(seed?.lengthDecision === 'set' ? 0 : null);
  const [widthLine, setWidthLine] = useState<HalfLine>(seed?.widthLine ?? EMPTY_LINE);
  const [widthDecision, setWidthDecision] = useState<Decision>(seed?.widthDecision ?? null);
  const [widthFor, setWidthFor] = useState<number | null>(seed?.widthDecision === 'set' ? 0 : null);
  const [dimL, setDimL] = useState(seed?.dimL ?? '');
  const [dimW, setDimW] = useState(seed?.dimW ?? '');
  const [dimMethod, setDimMethod] = useState(seed?.dimMethod ?? '');
  // 09/12/2026: vùng mô (chỉ ảnh nằm trọn khung). tissueDone: bác sĩ đã qua bước (có hoặc không có vùng). tissueConfirm: xác nhận ở Xem lại.
  const [regions, setRegions] = useState<TissueRegion[]>(seed?.regions ?? []);
  const [tissueDone, setTissueDone] = useState(seed?.tissueDone ?? false);
  const [tissueConfirm, setTissueConfirm] = useState(seed?.tissueConfirm ?? false);
  const [reviewView, setReviewView] = useState<'goc' | 'dau'>('dau');
  // 15/12/2026 (PR 98, mục 6): bước Hiệu chuẩn bằng tem tham chiếu.
  const [stampCorners, setStampCorners] = useState<Point[]>(seed?.stampCorners ?? []);
  const [stampSize, setStampSize] = useState<StampSizeDraft>(seed?.stampSize ?? EMPTY_SIZE);
  const [stampDecision, setStampDecision] = useState<'stamp' | 'none' | null>(seed?.stampDecision ?? null);
  const [stampReason, setStampReason] = useState<NoStampReason | null>(seed?.stampReason ?? null);
  const [noStampOpen, setNoStampOpen] = useState(false);
  // 14/12/2026: hướng dẫn từng thao tác. tissuePhase: trạng thái màn Gán vùng mô (chọn loại mô, kéo điểm, đã ghi nhận vùng).
  // activeEnd: đầu mút vừa đặt hoặc đang kéo (làm nổi trên ảnh). lineDragged: đã kéo đầu mút lần nào chưa (ẩn mũi tên minh họa).
  const [tissueUi, setTissueUi] = useState<{ phase: TissuePhase; tissue: RegionTissue | null; index: number }>({ phase: 'pick', tissue: null, index: 1 });
  const [initialRegion, setInitialRegion] = useState<TissueRegion | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const tissuePhase = tissueUi.phase;
  const tissueCtl = useRef<TissueEditorControl>(null);
  const [activeEndAt, setActiveEndAt] = useState<{ step: StepName; end: 'a' | 'b' } | null>(null);
  const [lineDragged, setLineDragged] = useState(false);
  const [locationDoubt, setLocationDoubt] = useState(false);
  const [device, setDevice] = useState<DeviceReading | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [aiFailed, setAiFailed] = useState(false);
  // 16/12/2026 (bộ ảnh 3 đến 5 ảnh): chụp nhiều ảnh, mỗi ảnh kiểm chất lượng ngay; chỉ ảnh hợp lệ vào bộ. Nháp tự lưu sau mỗi thay đổi,
  // mở lại đúng ngữ cảnh (bác sĩ, bệnh nhân, vết hoặc vị trí vết mới, lần khám). Luồng chỉnh nhãn ảnh đã có không dùng bộ ảnh.
  const setMode = !editing;
  const [cameraActions, setCameraActions] = useState<SetControls | null>(null);
  const scope = draftScope(me?.id ?? '', { luong, bn, vet: woundId, vung, kv, vt, ben, mt, lk: visitId, thay });
  const [shotSet, setShotSet] = useState<CaptureSetDraft | null>(() => (setMode && me ? draftOf(data, scope) ?? null : null));
  const shotRef = useRef<CaptureSetDraft | null>(shotSet);
  const [resumedAt] = useState<string | null>(() => shotSet?.updatedAt ?? null);
  const [checking, setChecking] = useState(false);
  const [shotMsg, setShotMsg] = useState<{ text: string; tone: PromptTone } | null>(null);
  const [retakeKey, setRetakeKey] = useState<string | null>(null);
  const retakeReturn = useRef(false);
  const [candidate, setCandidate] = useState<CaptureShot | null>(null);
  const [pickedShot, setPickedShot] = useState<string | null>(null);
  const [zoomKey, setZoomKey] = useState<string | null>(null);
  // Ảnh của bộ đang dùng làm ảnh làm việc (photo) cho các bước đo, gán nhãn.
  const [measuredKey, setMeasuredKey] = useState<string | null>(null);
  const [draftSave, setDraftSave] = useState<'idle' | 'saving' | 'saved' | 'error'>(shotSet ? 'saved' : 'idle');
  useEffect(() => { let alive = true; void readDevice().then((r) => { if (alive) setDevice(r); }); return () => { alive = false; }; }, []);
  // 16/12/2026 (review PR 101, P1-03): mở lại nháp đã lưu (sau khi đóng ứng dụng, tải lại trang): lấy ảnh từ nơi lưu bền, kiểm tra từng tệp.
  // Ảnh mất (dữ liệu trình duyệt bị xóa, tệp bị xóa) được bỏ khỏi bộ và báo chụp lại; thứ tự, ảnh đại diện còn lại giữ nguyên.
  const [restoring, setRestoring] = useState(() => !!shotSet);
  useEffect(() => {
    const stored = shotRef.current;
    if (!stored) return;
    let alive = true;
    void restoreCaptureDraft(stored).then(async ({ draft, missing }) => {
      if (!alive) return;
      shotRef.current = draft; setShotSet(draft); setRestoring(false);
      if (missing.length) {
        setShotMsg({ text: missingText(missing), tone: 'warn' });
        try { const saved = await saveCaptureDraft(draft); if (alive && shotRef.current?.updatedAt === draft.updatedAt) { shotRef.current = saved; setShotSet(saved); } } catch { if (alive) setDraftSave('error'); }
      }
    }).catch(() => { if (alive) { setRestoring(false); setDraftSave('error'); } });
    return () => { alive = false; };
    // Chỉ chạy một lần khi mở màn với nháp đã lưu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const saveLock = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const hasPrevious = flow === 'B' && !!w && data.evaluations.some((e) => e.woundId === w.id);
  // 08/12/2026: bước Đánh giá dùng phiếu gom tiêu chí trên một màn (AssessmentSheetForm); thiếu mục thì tô đỏ khi bấm tiếp.
  const [assessShown, setAssessShown] = useState(false);
  const drawingOpen = drawing !== null;
  const manualOpen = manual !== null;
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [name, drawingOpen, manualOpen, tissuePhase]);
  const captureId = useRef<string | null>(null);
  const tempUris = useRef<string[]>([]);

  // Luồng gán nhãn ảnh đã có: chỉ hỏi khi có thay đổi so với lúc mở.
  const snapshot = JSON.stringify({ frameFit, partialKept, partialMarking, target, head, headDecision, outline: outline?.points ?? null, verify, lengthLine, widthLine, lengthDecision, widthDecision, dimL, dimW, dimMethod, areaText, method, indep, regions, tissueConfirm, stampCorners, stampSize, stampDecision, stampReason });
  const [openedAs] = useState(snapshot);
  const editDirty = editing && (snapshot !== openedAs || manualOpen || drawingOpen || (name === 'tissue' && tissuePhase === 'edit'));
  const allowLeave = useDiscardGuard(editing ? editDirty && !saved : photo !== null && !saved);
  // Luồng gán nhãn ảnh đã có: mỗi lần đổi bước, giữ phần đang gán làm nháp (mở lại tiếp tục được sau gián đoạn).
  const draftState = (step: StepName = name) => JSON.stringify({
    step, targetVersion, lengthFor, widthFor,
    drawing: drawing ? { before: drawing.before } : undefined, manual: manual ?? undefined,
    working: tissueCtl.current?.draft(), frameFit, partialKept, partialMarking, targetSkipped, target, head, headDecision, outline, outlineFor, verify, lengthLine, lengthDecision, widthLine, widthDecision, dimL, dimW, dimMethod, areaText, method, indep, regions, tissueDone, tissueConfirm, stampCorners, stampSize, stampDecision, stampReason } satisfies EditSeed);
  useEffect(() => {
    if (!editIm || resumeDraft || saved || !editDirty) return;
    void setLabelDraft(editIm.id, { step: name, state: draftState() }).catch(() => undefined);
  }, [name]); // eslint-disable-line react-hooks/exhaustive-deps
  // Kích thước thật của ảnh đã có khi ảnh không ghi kích thước (ảnh bệnh nhân gửi), để tọa độ 0..1 khớp điểm ảnh.
  useEffect(() => {
    if (!editIm || editIm.capture?.width || !photo) return;
    RNImage.getSize(photo.uri, (wd, ht) => { if (wd && ht) setPhoto((ph) => (ph ? { ...ph, width: wd, height: ht } : ph)); }, () => undefined);
  }, [editIm?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { void discardTempPhoto(tempUris.current); }, []);

  // Sau khi chụp: mô-đun nhận diện chạy trên ảnh, rồi kiểm chất lượng trong vùng đó. Không bịa kết quả khi mô-đun không trả về.
  useEffect(() => {
    if (!photo) return;
    let cancelled = false;
    // Ảnh đã có: dùng lại kết quả AI và chất lượng đã lưu; chưa có viền AI (ảnh bệnh nhân gửi) thì chạy mô-đun chỉ để gợi ý đường viền toàn vết.
    if (editIm) {
      if (editIm.capture?.wound) return;
      void getRecognizer().recognize(photo.uri).then((r) => { if (!cancelled) setPhotoWound(r); }).catch(() => { if (!cancelled) setAiFailed(true); });
      return () => { cancelled = true; };
    }
    void (async () => {
      let failed = false;
      const found0 = await getRecognizer().recognize(photo.uri).catch(() => { failed = true; return null; });
      if (cancelled) return;
      setAiFailed(failed);
      const found = aiOffAfterCaptureForTest() && found0 ? { ...found0, found: false, box: null, hull: [], center: null, areaFraction: null, areaCm2: null } : found0;
      setPhotoWound(found);
      const result = await analyzeImage(photo.uri, roiFrom(found)).catch(() => unknownQuality());
      if (cancelled) return;
      setQuality(result); setAnalyzing(false);
    })();
    return () => { cancelled = true; };
  }, [photo?.uri]); // eslint-disable-line react-hooks/exhaustive-deps

  if (flow === 'B' && (!w || !p)) return <NoAccess notFound />;
  if (editing && (!editIm || editIm.status === 'excluded')) return <NoAccess notFound />;
  // 16/12/2026 (review PR 101, P0-02): đường dẫn gán nhãn chỉ mở cho ảnh đại diện hiện hành của bộ ảnh (ảnh cũ chưa có bộ như trước).
  if (editing && editSrcProblem) return <NoAccess reason={editSrcProblem} />;
  if (me?.role !== 'doctor' || (flow === 'B' && !canManage)) return <NoAccess />;
  if (flow === 'A' && luong !== 'moi') return <NoAccess notFound />;
  // 15/12/2026: luồng A thiếu vị trí hoặc hồ sơ (liên kết cũ "?luong=moi") thì mở màn chọn vị trí trước, không chụp khi chưa xác định vết.
  if (flow === 'A' && (!patientChoice || woundLocationProblem(loc, locDetail))) {
    return <Redirect href={patientChoice ? { pathname: '/wound-new/[patientId]', params: { patientId: patientChoice.kind === 'new' ? 'moi' : patientChoice.id, chup: '1' } } : '/capture'} />;
  }

  const local = editing ? labelEditSteps(frameFit, partialKept, partialMarking) : withSetReview(captureSteps(flow, frameFit, partialKept, partialMarking));
  const idx = Math.max(0, local.indexOf(name));
  const activeEnd = activeEndAt?.step === name ? activeEndAt.end : null;
  const setActiveEnd = (end: 'a' | 'b') => setActiveEndAt({ step: name, end });
  const measuring = frameFit === null || measurable(frameFit);
  const estimate = frameFit === 'within' || frameFit === null ? estimateFor(photo, photoWound) : null;
  const hit = photo?.ar?.centerHit;
  const detected = !!photoWound?.found && frameFit !== 'beyond';
  const aiHull = detected && photoWound?.hull && photoWound.hull.length >= 3 ? photoWound.hull.map(([x, y]) => [x, y] as Point) : null;
  const sFit = suggestionFit(aiHull, target);
  const stale = staleMarks({ targetVersion, outlineFor, lengthFor, widthFor });
  const prevEval = flow === 'B' ? data.evaluations.filter((e) => e.woundId === w!.id).sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date))[0] : undefined;
  const myPatients = data.patients.filter((x) => x.doctorId === me.id && !x.archivedAt);
  const chosenPatient = patientChoice?.kind === 'existing' ? myPatients.find((x) => x.id === patientChoice.id) : undefined;
  const newCode = nextPatientCode(data.patients, data.counters.patient).code;
  const newWoundCode = chosenPatient ? nextWoundCode(data.wounds, chosenPatient.id) : 'VT01';
  const woundCode = flow === 'B' ? w!.code : newWoundCode;
  const today = todayIso();
  // Ảnh đã có không chụp lại được: cảnh báo mờ (nếu có) không chặn gán nhãn; ảnh mờ vẫn không đạt chất lượng khi xuất.
  const blurry = !editing && !!photo && !analyzing && quality.sharpness === 'warn';
  const prevImage = flow === 'B' ? data.images.filter((i) => i.woundId === w!.id && i.status !== 'excluded').sort((a, b) => b.captureDate.localeCompare(a.captureDate))[0] : undefined;
  const headSrc = flow === 'B' ? data.images.filter((i) => i.woundId === w!.id && i.head).sort((a, b) => b.captureDate.localeCompare(a.captureDate))[0] : undefined;
  const headSuggestion = headSrc?.head ? { deg: headSrc.head.deg, date: fmtDate(headSrc.captureDate) } : null;

  // Lần khám.
  const visitPatientId = flow === 'B' ? p!.id : chosenPatient?.id ?? bn;
  const records = data.visits ?? [];
  const fixedVisit = visitId ? records.find((v) => v.id === visitId && v.patientId === visitPatientId) : undefined;
  // 15/12/2026: luồng A với hồ sơ có sẵn cũng hỏi lần khám khi hôm nay đã có lần khám (chụp nhiều vết trong cùng lần khám).
  const sameDay = !fixedVisit && (flow === 'B' || chosenPatient) ? todayVisits(records, flow === 'B' ? p!.id : chosenPatient!.id, today) : [];
  const needVisitChoice = sameDay.length > 0;
  // 16/12/2026: mở lại bộ ảnh nháp: lần khám đã chọn lúc chụp được giữ trong nháp, không hỏi lại (lần khám đó vẫn còn trong ngày).
  const draftVisit = shotSet?.params.lkChon ?? null;
  if (!visitRestored && visitChoice === null && draftVisit && (draftVisit === 'new' || sameDay.some((v) => v.id === draftVisit))) { setVisitRestored(true); setVisitChoice(draftVisit); }
  const pickedVisit = fixedVisit ?? (visitChoice && visitChoice !== 'new' ? sameDay.find((v) => v.id === visitChoice) : undefined);
  const newVisitCode = visitPatientId ? nextVisitCode(records, visitPatientId) : 'LK01';
  const visitUndecided = needVisitChoice && visitChoice === null;
  const editVisit = editIm?.visitId ? records.find((v) => v.id === editIm.visitId) : undefined;
  const visitText = editIm ? imageSourceLine(editIm, records)
    : pickedVisit ? `${pickedVisit.code} · ${visitTime(pickedVisit.startedAt)}` : visitUndecided ? 'Chưa chọn lần khám' : `${newVisitCode} (lần khám mới)`;
  // 09/12/2026: mỗi vết một ảnh mới trong một lượt khám. Lượt đã có ảnh của vết: lưu là Chụp lại, thay đúng ảnh đó.
  const replaceTarget = !editing && flow === 'B' ? (thay ? data.images.find((i) => i.id === thay && i.woundId === w!.id && i.status !== 'excluded') : pickedVisit ? visitWoundImage(data.images, w!.id, pickedVisit.id) : undefined) : undefined;
  // 15/12/2026: khối nhận diện ngắn ở đầu buồng chụp: "Gót chân trái" / "BN003 · VT02" (mã thật của hồ sơ; vết mới ghi mã sẽ cấp khi lưu).
  const placeName = flow === 'B' ? woundShortName(w!) : locationProblem(loc) ? 'Chưa chọn vị trí' : naturalLocation(loc as LocationCode, locDetail);
  const patientCode = flow === 'B' ? p!.code : chosenPatient ? chosenPatient.code : newCode;
  const paramCause = flow === 'A' && ng && !causeProblem({ group: ng, subtype: ngc ?? null, confirmation: xn }) ? { group: ng as CauseGroupCode, subtype: (ngc ?? null) as CauseSubtypeCode | null, confirmation: xn as CauseConfirmationCode } : undefined;
  const idLine = `${patientCode} · ${woundCode}${flow === 'A' ? ' (vết mới)' : ''}`;

  const resetMarks = () => {
    setFrameFit(null); setPartialKept(false); setPartialMarking(false); setTargetSkipped(false); setIndep(null); setManual(null); setTarget(null); setTargetVersion(0); setHead(null); setHeadDecision(null);
    setOutline(null); setOutlineFor(null); setDrawing(null); setVerify('');
    setLengthLine(EMPTY_LINE); setLengthDecision(null); setLengthFor(null); setWidthLine(EMPTY_LINE); setWidthDecision(null); setWidthFor(null);
    setDimL(''); setDimW(''); setDimMethod(''); setAreaText(''); setMethod(''); setSaveFailed(false); setAiFailed(false); setFromReview(false);
    // Ảnh mới không thừa kế vùng mô của ảnh cũ.
    setInitialRegion(null); setRegions([]); setTissueDone(false); setTissueConfirm(false);
    // Ảnh mới không thừa kế tem của ảnh cũ.
    setStampCorners([]); setStampSize(EMPTY_SIZE); setStampDecision(null); setStampReason(null); setNoStampOpen(false);
  };
  // ---- 16/12/2026: bộ ảnh ----
  const shots = shotSet?.shots ?? [];
  const seqText = (key: string) => `ảnh ${shots.findIndex((x) => x.key === key) + 1}`;
  /** Áp thay đổi lên bộ ảnh rồi tự lưu nháp (chép ảnh vào bộ nhớ ứng dụng để mở lại được). */
  const applySet = (next0: CaptureSetDraft) => {
    if (next0.annotation && !next0.shots.some((x) => x.key === next0.representativeKey && x.capture.captureId === next0.annotation?.captureId)) {
      next0 = { ...next0, annotation: undefined };
    }
    const next = visitChoice && next0.params.lkChon !== visitChoice ? { ...next0, params: { ...next0.params, lkChon: visitChoice } } : next0;
    shotRef.current = next; setShotSet(next); setDraftSave('saving');
    void saveCaptureDraft(next).then((savedDraft) => {
      // Chỉ nhận bản đã lưu nếu chưa có thay đổi mới hơn trong lúc lưu.
      if (shotRef.current !== next) return;
      shotRef.current = savedDraft; setShotSet(savedDraft);
      setDraftSave('saved');
    }).catch(() => { if (shotRef.current === next) setDraftSave('error'); });
  };
  const baseSet = () => shotRef.current ?? newDraft({
    id: 'nd-' + Crypto.randomUUID(), by: me!.id, scope,
    params: Object.fromEntries(Object.entries({ luong, bn, woundId, vung, kv, vt, ben, mt, visitId, thay, ng, ngc, xn, kp }).filter(([, v]) => typeof v === 'string' && v)) as Record<string, string>,
    patientId: flow === 'B' ? p?.id ?? null : patientChoice?.kind === 'existing' ? patientChoice.id : null, woundId: w?.id ?? null, visitId: visitId ?? null, now: new Date().toISOString(),
  });
  /** Mỗi ảnh vừa chụp: kiểm chất lượng trong vùng vết; ảnh mờ không tính vào bộ, không thay ảnh hợp lệ đang có. */
  const onShot = async (shot: CapturedPhoto) => {
    tempUris.current.push(shot.uri, ...(shot.ar?.depth ? [shot.ar.depth.uri, shot.ar.depth.confidenceUri] : []).filter(Boolean) as string[]);
    setChecking(true); setShotMsg(null); setPickedShot(null);
    const found0 = await getRecognizer().recognize(shot.uri).catch(() => null);
    const found = aiOffAfterCaptureForTest() && found0 ? { ...found0, found: false, box: null, hull: [], center: null, areaFraction: null, areaCm2: null } : found0;
    const q = await analyzeImage(shot.uri, roiFrom(found)).catch(() => unknownQuality());
    setChecking(false);
    // Mở lại camera ngay (cùng bệnh nhân, vết, lần khám) để chụp ảnh tiếp theo hoặc chụp lại.
    setCameraKey((k) => k + 1);
    const target = retakeKey;
    if (q.sharpness === 'warn') {
      setShotMsg({ text: target ? `Ảnh mới bị mờ nên chưa thay ${seqText(target)}. Chụp lại.` : 'Ảnh vừa chụp bị mờ nên không tính vào bộ. Chụp lại.', tone: 'warn' });
      void discardTempPhoto([shot.uri]);
      return;
    }
    const cs: CaptureShot = {
      key: 'S-' + Crypto.randomUUID().slice(0, 8), uri: shot.uri, ext: shot.ext, takenAt: shot.takenAt ?? new Date().toISOString(), width: shot.width, height: shot.height, captureDate: shot.captureDate,
      capture: metadataFor(shot, found, q, 'CAP-' + Crypto.randomUUID(), estimateFor(shot, found), !!found?.found),
    };
    if (target) setCandidate(cs);
    else commitShot(cs, null);
  };
  const commitShot = (cs: CaptureShot, target: string | null) => {
    const now = new Date().toISOString();
    try {
      const cur = baseSet();
      const next = target ? replaceShot(cur, target, cs, now) : addShot(cur, cs, now);
      applySet(next);
      setCandidate(null); setRetakeKey(null);
      const n = next.shots.length;
      setShotMsg({ text: target ? `Đã thay ${seqText(target).replace('ảnh', 'ảnh')} bằng ảnh mới.` : `Đã thêm ảnh ${n}/${SET_MAX}.`, tone: 'done' });
      // Đủ 5 ảnh, hoặc chụp lại mở từ màn Xem lại bộ ảnh: sang Xem lại bộ ảnh.
      if (n >= SET_MAX || (target && retakeReturn.current)) { retakeReturn.current = false; setName('set'); }
    } catch (e) {
      setShotMsg({ text: e instanceof Error ? e.message : String(e), tone: 'warn' });
    }
  };
  const rejectCandidate = () => {
    if (candidate) void discardTempPhoto([candidate.uri]);
    setCandidate(null);
  };
  const startRetake = (key: string, fromSet: boolean) => {
    setRetakeKey(key); setPickedShot(null); retakeReturn.current = fromSet; setShotMsg(null);
    setCameraKey((k) => k + 1); setName('capture');
  };
  const askRemove = (key: string) => confirm(`Xóa ${seqText(key)}?`, shots.length - 1 < SET_MIN ? `Bộ ảnh sẽ còn ${shots.length - 1} ảnh, chưa đủ ${SET_MIN} ảnh để hoàn tất.` : 'Ảnh bị xóa khỏi bộ ảnh đang chụp.', () => {
    const next = removeShot(baseSet(), key, new Date().toISOString());
    applySet(next); setPickedShot(null);
    if (key === retakeKey) setRetakeKey(null);
    setShotMsg({ text: next.representativeKey === null && shotRef.current?.representativeKey === null && key === shotSet?.representativeKey ? 'Đã xóa ảnh đại diện. Chọn lại ảnh đại diện.' : `Đã xóa. Bộ ảnh còn ${next.shots.length} ảnh.`, tone: 'done' });
  }, 'Xóa ảnh', 'Giữ ảnh');
  const pickRep = (key: string) => {
    const dr = baseSet();
    const pick = () => {
      const next = chooseRepresentative(dr, key, new Date().toISOString());
      applySet(dr.representativeKey === key ? next : { ...next, annotation: undefined });
      setError('');
    };
    if (dr.annotation && dr.representativeKey !== key) {
      confirm('Đổi ảnh đại diện?', 'Các dấu và số đo trong bản nháp cũ sẽ bị bỏ.', pick, 'Đổi ảnh');
    } else pick();
  };
  const finishShooting = () => {
    if (shots.length < SET_MIN) { setShotMsg({ text: `Cần tối thiểu ${SET_MIN} ảnh hợp lệ để hoàn tất.`, tone: 'warn' }); return; }
    setRetakeKey(null); setPickedShot(null); setName('set');
  };
  /** "Đo và gán nhãn": ảnh đại diện thành ảnh làm việc. Đổi ảnh đại diện sau khi đã đánh dấu: hỏi, bỏ dấu cũ (ảnh mới không thừa kế). */
  const measureRep = () => {
    const blocker = shotSet ? measureBlocker(shotSet) : `Cần tối thiểu ${SET_MIN} ảnh hợp lệ.`;
    if (blocker) { setError(blocker); return; }
    const rep = shotSet!.shots.find((x) => x.key === shotSet!.representativeKey)!;
    const go = () => {
      if (measuredKey !== rep.key || photo?.uri !== rep.uri) {
        resetMarks();
        captureId.current = rep.capture.captureId;
        setAnalyzing(true); setPhotoWound(null); setQuality(unknownQuality());
        setPhoto(shotPhoto(rep)); setMeasuredKey(rep.key);
        const dr = shotSet?.annotation;
        if (dr && dr.captureId === rep.capture.captureId && restoreMarks(dr.state)) {
          setError(''); return;
        }
      }
      setError(''); setName('fit');
    };
    const marked = !!photo && measuredKey !== null && (measuredKey !== rep.key || photo.uri !== rep.uri) && frameFit !== null;
    if (marked) confirm('Đổi ảnh đại diện?', 'Hiệu chuẩn, đường viền, vùng mô và số đo đã đặt trên ảnh đại diện cũ sẽ bỏ; ảnh mới không thừa kế. Các ảnh trong bộ giữ nguyên.', go, 'Đổi và đo lại', 'Giữ ảnh cũ');
    else go();
  };
  const discardSet = () => confirm('Bỏ bộ ảnh nháp?', 'Các ảnh chưa lưu của bộ này sẽ bị xóa. Hồ sơ không thay đổi.', () => {
    const id = shotRef.current?.id;
    shotRef.current = null; setShotSet(null); setDraftSave('idle'); setRetakeKey(null); setPickedShot(null); setMeasuredKey(null); setPhoto(null); resetMarks();
    setShotMsg(null); setName('capture');
    if (id) void dropCaptureDraft(id).catch(() => undefined);
  }, 'Bỏ bộ ảnh', 'Giữ lại');

  const onCaptured = (shot: CapturedPhoto) => {
    if (setMode) { void onShot(shot); return; }
    tempUris.current.push(shot.uri, ...(shot.ar?.depth ? [shot.ar.depth.uri, shot.ar.depth.confidenceUri] : []).filter(Boolean) as string[]);
    captureId.current = 'CAP-' + Crypto.randomUUID();
    setAnalyzing(true); setPhotoWound(null); setQuality(unknownQuality()); setError(''); setErrors({});
    resetMarks();
    setPhoto(shot); setName('fit');
  };
  /** Bỏ ảnh hiện tại, mở lại camera cho cùng bệnh nhân, vết và lần khám; mọi dấu thuộc ảnh cũ bị xóa. */
  const dropPhoto = (prefer: 'camera' | 'library' | undefined) => {
    const old = photo;
    setRetakeFrom(prefer); setCameraKey((k) => k + 1);
    setPhoto(null); setPhotoWound(null); captureId.current = null; setName('capture'); setError(''); setErrors({});
    resetMarks();
    if (old) void discardTempPhoto([old.uri]);
  };
  const retakeNow = () => (setMode && measuredKey ? startRetake(measuredKey, true) : dropPhoto(photo?.imageSource === 'gallery' ? 'library' : 'camera'));
  const retake = () => setMode || blurry || frameFit === 'beyond' ? retakeNow()
    : confirm('Bỏ ảnh vừa chụp?', 'Ảnh này chưa được lưu và sẽ bị xóa cùng các dấu đã đặt.', () => dropPhoto(undefined), 'Bỏ và chụp lại', 'Ở lại');
  const leave = () => {
    allowLeave();
    if (router.canGoBack()) router.back();
    else if (w) router.replace({ pathname: '/wounds/[id]', params: { id: w.id, ...(editIm ? { anh: editIm.id } : {}) } });
    else router.replace('/');
  };
  const cancel = () => {
    if (editing) {
      // Hủy: bỏ phần đang gán (kể cả nháp làm dở), nhãn đã lưu của ảnh giữ nguyên.
      const drop = () => { void setLabelDraft(editIm!.id, null).catch(() => undefined); leave(); };
      if (!editDirty && !resumeDraft) { drop(); return; }
      confirm('Hủy chỉnh nhãn?', 'Phần vừa sửa chưa được lưu sẽ bị bỏ. Nhãn đã lưu của ảnh giữ nguyên.', drop, 'Hủy chỉnh nhãn', 'Ở lại');
      return;
    }
    if (!photo || saved) { leave(); return; }
    // 16/12/2026: bộ ảnh đã tự lưu nháp; chỉ các dấu trên ảnh đại diện chưa lưu.
    if (setMode && shots.length) { confirm('Thoát buồng chụp?', 'Bộ ảnh đã lưu nháp, mở lại để tiếp tục. Các dấu đang đặt trên ảnh đại diện chưa được lưu.', leave, 'Thoát', 'Ở lại'); return; }
    confirm('Hủy lần chụp?', 'Ảnh và phần đã nhập chưa được lưu sẽ bị bỏ.', leave, 'Hủy lần chụp', 'Ở lại');
  };
  const num = (t: string) => { if (!t.trim()) return null; const v = Number(t.replace(',', '.')); return Number.isFinite(v) ? v : NaN; };
  const parsedDims = () => {
    const lengthCm = num(dimL), widthCm = num(dimW);
    return { lengthCm, widthCm, ...(lengthCm !== null || widthCm !== null ? { method: dimMethod } : {}) };
  };
  const parsedArea = () => {
    if (!areaText.trim()) return { ok: true as const, value: null };
    const r = parseArea(areaText);
    return r.ok ? { ok: true as const, value: r.value } : { ok: false as const, error: r.error };
  };
  const keptOutline = measuring && verify !== 'match' && outline && outlineFor !== null ? outline : null;
  const outlineUndecided = outlineFor === null || outlineFor !== targetVersion;

  const metadata = (): CaptureMetadata => metadataFor(photo!, photoWound, quality, captureId.current!, estimate, detected);
  /** Siêu dữ liệu chụp của một ảnh (ảnh đại diện lúc lưu, hoặc mỗi ảnh của bộ ngay khi đạt kiểm tra chất lượng). */
  const metadataFor = (shot: CapturedPhoto, found: RecognitionResult | null, q: CaptureQuality, capId: string, est: ReturnType<typeof estimateFor>, det: boolean): CaptureMetadata => {
    const photoWound = found, quality = q, estimate = est, detected = det, hit = shot.ar?.centerHit;
    const roi = roiFrom(photoWound);
    const now = new Date().toISOString();
    return {
      schemaVersion: shot.ar ? '1.1' : '1.0', captureId: capId, sessionId: shot.sessionId, selectedFrameId: 'PHOTO-' + Crypto.randomUUID(),
      shutter: { trigger: shot.imageSource === 'gallery' ? 'gallery' : 'manual', stabilitySource: null, holdMs: null, sceneConfirmed: shot.imageSource !== 'gallery' },
      imageSource: shot.imageSource, mode: shot.ar ? 'ar_photo' : 'guided_photo', width: shot.width, height: shot.height,
      capturedAt: shot.takenAt, recordedAt: now, sourceDateKnown: shot.sourceDateKnown, roi, roiCoordinates: 'saved_image_normalized', previewGuideMapped: false,
      quality, capabilities: capabilities!, visualReview: { framing: true, lighting: true, sharpness: true, reviewedAt: now },
      distance: hit ? { valueM: hit.centerDistanceM, source: distanceSource(hit.centerSource), status: 'estimated' } : { valueM: null, source: 'none', status: 'unavailable' },
      automaticMeasurement: estimate
        ? { areaCm2: estimate.areaCm2, status: 'estimated_unvalidated', method: 'ar_pinhole_color_mask', reasonCodes: ['MEASUREMENT_PROFILE_UNVALIDATED', 'COLOR_SEGMENTATION_HEURISTIC'], depthM: estimate.depthM, cosTilt: estimate.cosTilt }
        : { areaCm2: null, status: 'unavailable', method: null, reasonCodes: [...(shot.ar ? [] : ['GEOMETRY_UNAVAILABLE']), ...(detected ? [] : ['WOUND_NOT_DETECTED'])] },
      manualReference: { areaCm2: null, method: null, confirmedBy: null, confirmedAt: null }, geometry: null,
      ...(photoWound?.found && photoWound.box && photoWound.areaFraction !== null
        ? { wound: { detector: photoWound.modelId, modelVersion: photoWound.modelVersion, confidence: photoWound.confidence, areaCm2: photoWound.areaCm2 ?? estimate?.areaCm2 ?? null, box: photoWound.box, hull: photoWound.hull, areaFraction: photoWound.areaFraction, ...(photoWound.contrast !== null ? { contrast: photoWound.contrast } : {}) } }
        : {}),
      ...(shot.ar ? { ar: shot.ar } : {}),
      gate: shot.gate,
    };
  };

  // Kiểm từng màn trước khi sang màn sau. Lỗi hiện ngay tại màn.
  const stepErrors = (n: StepName): typeof errors => {
    if (n === 'capture') return visitUndecided ? { verify: 'Chọn lần khám: thêm vào lần khám đang có hoặc bắt đầu lần khám mới.' } : {};
    if (n === 'fit') {
      if (!frameFit) return { verify: 'Chọn một loại: nằm trọn khung, quá lớn, vết đã đóng hoặc chỉ ghi nhận ảnh.' };
      if (frameFit === 'beyond' && !partialKept) return { verify: 'Chọn Chụp lại hoặc Lưu ảnh.' };
      return {};
    }
    if (n === 'calib') {
      if (stampDecision === 'none') return {};
      // Ảnh đã có (mở từ hồ sơ hoặc phiếu để sửa viền, vùng mô): chưa quyết định tem là trạng thái "Chưa hiệu chuẩn", không chặn lưu nhãn.
      if (editing && stampDecision === null) return {};
      if (stampDecision !== 'stamp') return { verify: 'Đánh dấu bốn góc tem và bấm Xác nhận tem, hoặc chọn Không có tem / Không sử dụng được.' };
      const e = stampProblem();
      return e ? { verify: e } : {};
    }
    if (n === 'target') return target || (frameFit === 'beyond' && targetSkipped) ? {} : { verify: `Chạm một điểm bên trong vết ${woundCode}${frameFit === 'beyond' ? ', hoặc bấm Bỏ qua chọn vết' : ''}.` };
    if (n === 'head') return headDecision ? {} : { verify: 'Chạm về phía đầu bệnh nhân, hoặc bấm Bỏ qua hướng đầu.' };
    if (n === 'outline') {
      if (outlineFor === null) return { verify: sFit === 'contains_target' ? 'Chọn Xác nhận đường viền hoặc Khoanh lại.' : 'Chọn Khoanh thủ công hoặc Tiếp tục, chưa có đường viền.' };
      if (outlineFor !== targetVersion) return { verify: 'Điểm chọn vết đã đổi. Kiểm tra và xác nhận lại đường viền.' };
      return {};
    }
    if (n === 'tissue') {
      const pr = regionProblems(regions);
      return pr.length ? { verify: pr[0] } : {};
    }
    if (n === 'verify') {
      if (!measuring) return {};
      const a = parsedArea();
      if (!a.ok) return { verify: a.error };
      const e = verificationProblem({ status: verify as VerificationStatus, referenceAreaCm2: a.value, referenceMethod: a.value === null ? null : method || null }, detected ? ({ wound: {} } as CaptureMetadata) : undefined);
      return e ? { verify: e } : {};
    }
    if (n === 'length' || n === 'width') {
      const dec = n === 'length' ? lengthDecision : widthDecision;
      const forV = n === 'length' ? lengthFor : widthFor;
      const label = n === 'length' ? 'đường dài' : 'đường rộng';
      if (!dec) return { verify: `Đặt và xác nhận ${label}, hoặc bấm Bỏ qua.` };
      if (dec === 'set' && forV !== targetVersion) return { verify: `Điểm chọn vết đã đổi. Kiểm tra và xác nhận lại ${label}.` };
      const e = dimsProblem(parsedDims());
      return e ? { verify: e } : {};
    }
    if (n === 'assess') return Object.fromEntries(assessmentProblems(draft, today, { hasPrevious }).map((x) => [x.field, x.message]));
    return {};
  };
  const goNext = (from: StepName = name) => {
    const i = local.indexOf(from);
    // Sửa từ Xem lại: quay về Xem lại, trừ khi còn dấu phụ thuộc điểm chọn vết cần kiểm lại ở bước sau.
    const pending = local.slice(i + 1).find((n) => (n === 'outline' || n === 'length' || n === 'width') && stale.includes(n));
    const nxt = fromReview ? pending ?? 'review' : local[i + 1];
    if (!nxt) return;
    if (nxt === 'review') setFromReview(false);
    setName(nxt);
  };
  const next = () => {
    if (name === 'fit' && (analyzing || blurry)) { if (blurry) setError('Ảnh bị mờ. Chụp lại để tiếp tục.'); return; }
    if (name === 'assess') {
      const left = assessmentProblems(draft, today, { hasPrevious });
      if (left.length) { setAssessShown(true); setError(`Còn ${left.length} mục cần chọn trong phiếu.`); return; }
      setError(''); setAssessShown(false);
      if (fromReview) { setFromReview(false); setName('review'); } else goNext();
      return;
    }
    const e = stepErrors(name);
    setErrors(e);
    if (Object.keys(e).length) { setError(Object.values(e)[0] ?? 'Còn mục cần chọn ở bước này.'); return; }
    setError('');
    if (name === 'tissue') setTissueDone(true);
    goNext();
  };
  const back = () => {
    setError(''); setErrors({});
    const prev = local[idx - 1];
    if (!prev) return;
    setName(prev);
  };
  const goTo = (n: StepName) => { setError(''); setErrors({}); setFromReview(true); setName(n); };
  // Luồng gán nhãn ảnh đã có: mỗi lần đổi bước, giữ phần đang gán làm nháp (mở lại tiếp tục được sau gián đoạn).
  const restoreMarks = (state: string, savedStep?: StepName) => {
    try {
      const st = JSON.parse(state) as EditSeed;
      // Nháp bộ ảnh cũ chỉ lưu được ở bước gán vùng mô.
      const steps = labelEditSteps(st.frameFit, st.partialKept, st.partialMarking);
      const requested = savedStep ?? st.step ?? 'tissue';
      const step = steps.includes(requested) ? requested : 'fit';
      setDrawing(step === 'outline' && st.drawing ? { ...st.drawing, history: [] } : null);
      setManual(step === 'verify' || step === 'outline' ? st.manual ?? null : null);
      setInitialRegion(st.working ?? null); setEditorKey((k) => k + 1);
      setFrameFit(st.frameFit); setPartialKept(st.partialKept); setPartialMarking(st.partialMarking); setTargetSkipped(st.targetSkipped);
      setTarget(st.target); setTargetVersion(st.targetVersion ?? 0); setHead(st.head); setHeadDecision(st.headDecision); setOutline(st.outline); setOutlineFor(st.outlineFor);
      setVerify(st.verify); setLengthLine(st.lengthLine); setLengthDecision(st.lengthDecision); setLengthFor(st.lengthFor === undefined ? (st.lengthDecision === 'set' ? 0 : null) : st.lengthFor);
      setWidthLine(st.widthLine); setWidthDecision(st.widthDecision); setWidthFor(st.widthFor === undefined ? (st.widthDecision === 'set' ? 0 : null) : st.widthFor);
      setDimL(st.dimL); setDimW(st.dimW); setDimMethod(st.dimMethod); setAreaText(st.areaText); setMethod(st.method); setIndep(st.indep);
      setRegions(st.regions); setTissueDone(st.tissueDone); setTissueConfirm(st.tissueConfirm);
      setStampCorners(st.stampCorners ?? []); setStampSize(st.stampSize ?? EMPTY_SIZE); setStampDecision(st.stampDecision ?? null); setStampReason(st.stampReason ?? null);
      setName(step); return true;
    } catch { return false; }
  };
  const resume = () => {
    if (!resumeDraft) return;
    restoreMarks(resumeDraft.state, (resumeDraft.step as StepName) || 'fit');
    setResumeDraft(null);
  };
  const restart = () => { if (editIm) void setLabelDraft(editIm.id, null).catch(() => undefined); setResumeDraft(null); };


  // Điểm chọn vết đổi: tăng phiên bản để viền và đường đo đã xác nhận phải kiểm lại.
  const moveTarget = (pt: Point) => {
    setTarget(pt); setTargetSkipped(false); setErrors({});
    if (target && (Math.abs(target[0] - pt[0]) > 0.005 || Math.abs(target[1] - pt[1]) > 0.005)) setTargetVersion((v) => v + 1);
    setError('');
  };
  const confirmSuggestion = () => { setVerify('match'); setOutline(null); setOutlineFor(targetVersion); setError(''); goNext('outline'); };
  const openDraw = () => {
    const start = outline?.points ?? (sFit === 'contains_target' && aiHull ? simplifyOutline(aiHull) : target ? defaultOutline(8, target[0], target[1], 0.12).map(([x, y]) => [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))] as Point) : defaultOutline());
    const source: DraftOutline['source'] = outline?.source ?? (sFit === 'contains_target' && aiHull ? 'ai_edited' : 'manual');
    setDrawing({ before: outline, history: [] });
    setOutline({ points: start, source, start: outline?.start ?? start });
    setError('');
  };
  const cancelDraw = () => { setOutline(drawing?.before ?? null); setDrawing(null); setError(''); };
  const finishDraw = () => {
    if (!outline || outline.points.length < 3) { setError('Đường viền cần ít nhất 3 điểm.'); return; }
    setVerify(detected ? 'mismatch' : 'no_result'); setOutlineFor(targetVersion); setDrawing(null); setError('');
  };
  const continueWithoutOutline = () => { setVerify(detected ? 'mismatch' : 'no_result'); setOutline(null); setOutlineFor(targetVersion); setError(''); goNext('outline'); };
  const confirmLine = (k: 'length' | 'width') => {
    const l = k === 'length' ? lengthLine : widthLine;
    const seg = fullLine(l);
    if (!seg) { setError('Chạm hai đầu mút trên ảnh trước khi xác nhận.'); return; }
    const e = segmentProblem(seg) ?? dimsProblem(parsedDims());
    if (e) { setError(e); return; }
    if (k === 'length') { setLengthDecision('set'); setLengthFor(targetVersion); } else { setWidthDecision('set'); setWidthFor(targetVersion); }
    setError(''); setErrors({});
    goNext(k);
  };
  const skipLine = (k: 'length' | 'width') => {
    const e = dimsProblem(parsedDims());
    if (e) { setError(e); return; }
    if (k === 'length') { setLengthLine(EMPTY_LINE); setLengthDecision('skipped'); setLengthFor(null); } else { setWidthLine(EMPTY_LINE); setWidthDecision('skipped'); setWidthFor(null); }
    setError(''); setErrors({});
    goNext(k);
  };

  // 15/12/2026: hiệu chuẩn tem. Ảnh gốc giữ nguyên; tọa độ góc 0..1; kích thước ảnh gốc theo pixel.
  const imgW = photo?.width || 1, imgH = photo?.height || 1;
  const stampProblem = () => quadProblem(stampCorners, imgW, imgH) ?? sizeProblem(stampSizeOf(stampSize));
  const editStamp = (fn: () => void) => { fn(); setError(''); setErrors({}); if (stampDecision) { setStampDecision(null); setStampReason(null); } };
  const confirmStamp = () => {
    const e = stampProblem();
    if (e) { setError(e); setErrors({ verify: e }); return; }
    setStampDecision('stamp'); setStampReason(null); setNoStampOpen(false); setError(''); setErrors({});
    goNext('calib');
  };
  const chooseNoStamp = (r: NoStampReason) => { setStampDecision('none'); setStampReason(r); setNoStampOpen(false); setError(''); setErrors({}); goNext('calib'); };
  const stampInput = (): StampInput | undefined => {
    if (!local.includes('calib') || !photo) return undefined;
    if (stampDecision === 'none') return { kind: 'none', reason: stampReason ?? 'no_stamp', imageWidth: imgW, imageHeight: imgH };
    if (stampDecision === 'stamp') return { kind: 'stamp', corners: stampCorners, size: stampSizeOf(stampSize), imageWidth: imgW, imageHeight: imgH };
    return undefined;
  };
  const stampCal: StampCalibration | null = (() => {
    if (stampDecision !== 'stamp' || !photo) return null;
    try { return buildStampCalibration({ imageId: 'xem-truoc', corners: stampCorners, size: stampSizeOf(stampSize), imageWidth: imgW, imageHeight: imgH, by: me.id, at: '' }); } catch { return null; }
  })();

  const saveLabels = async () => {
    if (saveLock.current || !editIm) return;
    for (const n of local) {
      const e = stepErrors(n);
      if (Object.keys(e).length) { setErrors(e); setFromReview(true); setName(n); setError(Object.values(e)[0] ?? 'Còn mục cần chọn.'); return; }
    }
    saveLock.current = true; setBusy(true); setError('');
    try {
      const a = parsedArea();
      const withTarget = local.includes('target');
      const lines = measuring ? { length: lengthDecision === 'set' ? fullLine(lengthLine) : null, width: widthDecision === 'set' ? fullLine(widthLine) : null } : null;
      await saveImageMarks({
        imageId: editIm.id,
        frameFit: frameFit ?? 'within',
        target: withTarget ? target : null,
        head: withTarget && headDecision === 'set' ? head : null,
        outline: keptOutline ? { points: keptOutline.points, source: keptOutline.source } : null,
        verification: measuring ? { status: (verify || 'no_result') as VerificationStatus, referenceAreaCm2: a.ok ? a.value : null, referenceMethod: a.ok && a.value !== null ? method : null } : null,
        lines: lines && (lines.length || lines.width) ? lines : null,
        dims: measuring ? parsedDims() : null,
        ...(frameFit === 'beyond' && indep ? { independentArea: { areaCm2: indep.areaCm2, method: indep.method, confirmed: true } } : {}),
        tissue: { regions: frameFit === 'within' || frameFit === null ? regions : [], confirm: tissueConfirm },
        ...(stampInput() ? { stamp: stampInput() } : {}),
      });
      allowLeave(); setSaveFailed(false);
      setSaved({ imageId: editIm.id, woundId: editIm.woundId, visitCode: editVisit?.code ?? null, visitId: editIm.visitId ?? null });
      // Lưu xong về đúng ảnh vừa gán nhãn (tab Ảnh của hồ sơ vết).
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/wounds/[id]', params: { id: editIm.woundId, anh: editIm.id } });
    } catch (e) {
      setSaveFailed(true);
      setError(`Chưa lưu được${e instanceof Error && e.message ? `: ${e.message.replace(/[.\s]+$/, '')}` : ''}. Các dấu vẫn giữ; bấm lưu để thử lại.`);
      saveLock.current = false;
    } finally { setBusy(false); }
  };

  const save = async (photoOnly = false) => {
    if (editing) { await saveLabels(); return; }
    if (saveLock.current || !photo || !capabilities) return;
    if (analyzing || quality.sharpness === 'warn') { setName('fit'); setError('Ảnh bị mờ. Chụp lại để tiếp tục.'); return; }
    // 16/12/2026: bộ ảnh phải đủ 3 đến 5 ảnh, ảnh đại diện là ảnh đang đo.
    const setProblem = setMode ? (!shotSet ? `Cần tối thiểu ${SET_MIN} ảnh hợp lệ.` : measureBlocker(shotSet) ?? (shotSet.representativeKey !== measuredKey ? 'Ảnh đại diện đã đổi. Bấm Đo và gán nhãn để đo ảnh đại diện mới.' : null)) : null;
    if (setProblem) { setName('set'); setError(setProblem); return; }
    const repIdx = setMode && shotSet ? shotSet.shots.findIndex((x) => x.key === measuredKey) : -1;
    const setInput = setMode && shotSet ? {
      id: '', repSeq: repIdx + 1, history: shotSet.history,
      supporting: shotSet.shots.flatMap((x, i) => (i === repIdx ? [] : [{ id: '', seq: i + 1, photo: { uri: x.uri, ext: x.ext, captureDate: x.captureDate ?? x.takenAt.slice(0, 10), capture: x.capture } }])),
    } : null;
    for (const n of local) {
      const e = stepErrors(n);
      if (Object.keys(e).length) { setErrors(e); setFromReview(true); setName(n === 'capture' ? 'review' : n); if (n === 'assess') setAssessShown(true); setError(Object.values(e)[0] ?? 'Còn mục cần chọn.'); if (n === 'capture') setChangingVisit(true); return; }
    }
    saveLock.current = true; setBusy(true); setError('');
    try {
      const a = parsedArea();
      const withTarget = local.includes('target');
      const lines = measuring ? { length: lengthDecision === 'set' ? fullLine(lengthLine) : null, width: widthDecision === 'set' ? fullLine(widthLine) : null } : null;
      const r = await saveCaptureRecord({
        flow: flow === 'A' ? 'new_wound' : 'existing_wound',
        photo: { uri: photo.uri, ext: photo.ext, captureDate: photo.captureDate, capture: metadata() },
        patient: flow === 'A' ? patientChoice! : { kind: 'existing', id: p!.id },
        // 15/12/2026: vị trí đã xác nhận trước khi chụp; nguyên nhân bổ sung sau ở hồ sơ vết (không hỏi trong buồng chụp).
        // 16/12/2026: nguyên nhân, thời điểm khởi phát khai báo ở màn vết thương mới (Bước 3) đi kèm khi tạo vết.
        wound: flow === 'A' ? { kind: 'new', locationCode: loc as LocationCode, ...(locDetail.trim() ? { locationDetail: locDetail.trim() } : {}), ...(paramCause ? { cause: paramCause } : {}), ...(kp ? { onsetDate: kp } : {}) } : { kind: 'existing', id: w!.id },
        // Vết thương quá lớn, vết đã đóng, chỉ ghi nhận ảnh: không kiểm chứng viền, không diện tích (không tự ghi 0), không đường viền.
        verification: measuring
          ? { status: verify as VerificationStatus, referenceAreaCm2: a.ok ? a.value : null, referenceMethod: a.ok && a.value !== null ? method : null }
          : { status: 'no_result', referenceAreaCm2: null, referenceMethod: null },
        // 14/12/2026: lưu ảnh và các dấu trước; phiếu đánh giá 6 bước mở ngay sau, dùng đúng ảnh này (không nhập lại số đo).
        labels: null,
        // Vết thương quá lớn: số đo toàn vết đo độc lập, bác sĩ đã xác nhận phương pháp ở màn Ghi số đo thủ công.
        ...(frameFit === 'beyond' && indep ? { independentArea: { areaCm2: indep.areaCm2, method: indep.method, confirmed: true } } : {}),
        outline: keptOutline,
        // 09/12/2026: vùng mô của ảnh mới (chỉ nằm trọn khung); xác nhận ở Xem lại.
        ...(frameFit === 'within' && regions.length ? { tissue: { regions, confirm: tissueConfirm } } : {}),
        ...(replaceTarget ? { replaces: replaceTarget.id } : {}),
        ...(stampInput() ? { stamp: stampInput() } : {}),
        marks: {
          frameFit: frameFit ?? 'within',
          target: withTarget ? target : null,
          head: withTarget && headDecision === 'set' ? head : null,
          lines: lines && (lines.length || lines.width) ? lines : null,
          dims: measuring ? parsedDims() : null,
        },
        ...(pickedVisit ? { visitId: pickedVisit.id } : replaceTarget?.visitId ? { visitId: replaceTarget.visitId } : {}),
        ...(setInput ? { set: setInput } : {}),
      });
      if (setMode && shotSet) void dropCaptureDraft(shotSet.id).catch(() => undefined);
      allowLeave(); setSaveFailed(false);
      setSaved({ imageId: r.imageId, woundId: r.woundId, visitCode: pickedVisit?.code ?? null, visitId: pickedVisit?.id ?? null, photoOnly });
      // 14/12/2026: lưu xong mở phiếu đánh giá 6 bước của đúng ảnh và lượt khám.
      // 15/12/2026: "Chỉ lưu ảnh" ở lại màn với hai lựa chọn: chụp vết khác trong cùng lần khám, hoặc về hồ sơ vết thương.
      if (!photoOnly) router.replace({ pathname: '/evaluate/[woundId]', params: { woundId: r.woundId, imageId: r.imageId } });
    } catch (e) {
      setSaveFailed(true);
      setError(`Chưa lưu được${e instanceof Error && e.message ? `: ${e.message.replace(/[.\s]+$/, '')}` : ''}. Ảnh và các dấu vẫn giữ; bấm lưu để thử lại.`);
      saveLock.current = false;
    } finally { setBusy(false); }
  };

  // 14/12/2026: ảnh thu nhỏ hiện trọn ảnh gốc (contain), không cắt.
  const thumb = (size: number) => photo ? <View style={{ width: size, height: size, backgroundColor: '#000000', borderRadius: 10, overflow: 'hidden' }}>
    <Image source={{ uri: photo.uri }} style={{ width: '100%', height: '100%' }} contentFit="contain" accessibilityLabel="Ảnh chưa lưu" />
  </View> : null;

  const aiArea = estimate ? `${formatAreaDisplay(estimate.areaCm2)} (ước lượng AR, chưa kiểm chứng)` : null;
  const areaReason = estimate ? null : !photo?.ar ? 'Không có dữ liệu AR (camera thường hoặc ảnh thư viện) nên không ước lượng diện tích.' : !detected ? 'Không khoanh được vết thương nên không ước lượng diện tích.' : 'Chưa đủ dữ liệu khoảng cách hoặc góc chụp quá nghiêng nên không ước lượng diện tích.';
  const qualityWarn = quality.lighting === 'warn' || quality.sharpness === 'warn';
  const sourceText = photo?.gate ? CAPTURE_PROFILE_LABEL[photo.gate.profile] : editIm ? (editIm.source === 'patient' ? 'Ảnh bệnh nhân gửi' : 'Ảnh đã lưu') : '';
  const timeText = photo?.takenAt ? fmtDateTime(photo.takenAt) : 'Không rõ (ảnh thư viện)';
  const refArea = (() => { const r = parsedArea(); return r.ok ? r.value : null; })();
  const editorImage = photo ? ({ id: 'anh-tam', uri: photo.uri, capture: { width: photo.width, height: photo.height } } as unknown as WoundImage) : null;
  // Ước tính từ tem theo dấu hiện tại (xem trước; khi lưu tính lại ở captureRecord.ts). Không có tem dùng được: null, không ghi 0.
  const stampEst = stampCal ? stampEstimate(stampCal, { length: lengthDecision === 'set' || name === 'length' ? fullLine(lengthLine) : null, width: widthDecision === 'set' || name === 'width' ? fullLine(widthLine) : null, outline: keptOutline?.points ?? (verify === 'match' && aiHull ? aiHull : null) }, '') : null;
  const stampText = stampDecision === 'stamp' && stampCal ? `Tem ${stampCal.size!.widthMm} × ${stampCal.size!.heightMm} mm · quy đổi chưa kiểm chứng` : stampDecision === 'none' ? `Không hiệu chuẩn · ${NO_STAMP_LABEL[stampReason ?? 'no_stamp']}` : 'Chưa hiệu chuẩn';
  const estText = stampEst ? [stampEst.lengthCm !== null ? `Dài ${numText(stampEst.lengthCm)} cm` : null, stampEst.widthCm !== null ? `Rộng ${numText(stampEst.widthCm)} cm` : null, stampEst.areaCm2 !== null ? `Diện tích ${formatAreaDisplay(stampEst.areaCm2)}` : null].filter(Boolean).join(' · ') : null;
  const errText = errors.verify ? <Text accessibilityRole="alert" style={{ color: K.red, fontSize: T.small, fontWeight: '600' }}>{errors.verify}</Text> : null;
  const lead = (text: string) => <Text testID="huong-dan-buoc" accessibilityRole="header" style={{ color: K.text, fontWeight: '700', fontSize: T.titleM }}>{text}</Text>;
  const staleNotice = (k: 'outline' | 'length' | 'width') => stale.includes(k)
    ? <View testID="can-kiem-lai"><Notice icon="refresh-outline">{`Điểm chọn vết đã đổi sau khi bạn xác nhận ${k === 'outline' ? 'đường viền' : k === 'length' ? 'đường dài' : 'đường rộng'}. Kiểm tra lại để không lưu dấu của vết bên cạnh.`}</Notice></View> : null;
  const marksFor = (upto: StepName) => {
    const i = local.indexOf(upto);
    const has = (s: StepName) => local.indexOf(s) >= 0 && local.indexOf(s) <= i;
    return {
      target: has('target') ? target : null, targetLabel: woundCode,
      head: has('head') && headDecision === 'set' && head ? head.deg : null,
      outline: has('outline') ? keptOutline?.points ?? (verify === 'match' && aiHull ? aiHull : null) : null,
      length: has('length') && lengthDecision === 'set' ? fullLine(lengthLine) : null,
      width: has('width') && widthDecision === 'set' ? fullLine(widthLine) : null,
      regions: has('tissue') && regions.length ? regions.map((r) => ({ id: r.id, polygon: r.polygon, color: TISSUE_COLOR[r.tissue] })) : null,
      headFromTarget: true,
    };
  };
  // 14/12/2026: vùng mô so với nhãn đã lưu của ảnh (chỉ đổi trạng thái khi dữ liệu vùng thực sự đổi).
  const tissueChanged = !editIm?.tissue || !sameRegions(editIm.tissue.regions, regions);
  const tissueStateNow = editIm?.tissue && !tissueChanged ? tissueState(editIm.tissue) : regions.length ? 'draft' : 'none';
  const tissueReconfirm = !!editIm?.tissue?.confirmedVersion && tissueChanged && regions.length > 0;
  /** Giá trị từng dấu đã đặt (Kiểm chứng, Xem lại). */
  const markValue = (s: StepName): string => {
    if (s === 'calib') return stampText;
    if (s === 'target') return target ? `Đã chạm trong ${woundCode}` : frameFit === 'beyond' && targetSkipped ? 'Bỏ qua' : 'Chưa chọn';
    if (s === 'head') return headDecision === 'set' && head ? `${head.deg}°${head.source === 'previous_confirmed' ? ' (theo ảnh trước)' : ''}` : headDecision === 'skipped' ? 'Bỏ qua' : 'Chưa đặt';
    if (s === 'outline') return verify === 'match' ? 'Xác nhận viền gợi ý' : keptOutline ? `${keptOutline.source === 'ai_edited' ? 'Viền gợi ý đã chỉnh' : 'Khoanh tay'} · ${keptOutline.points.length} điểm` : outlineFor !== null ? 'Chưa có đường viền' : 'Chưa kiểm tra';
    if (s === 'tissue') return regions.length ? `${regions.length} vùng · ${tissueSummary(regions)}${tissueReconfirm ? ' · cần xác nhận lại' : tissueStateNow === 'confirmed' ? ' · đã xác nhận' : ''}` : 'Chưa gán vùng mô';
    const dec = s === 'length' ? lengthDecision : widthDecision;
    const cm = s === 'length' ? parsedDims().lengthCm : parsedDims().widthCm;
    return `${dec === 'set' ? 'Đã đặt trên ảnh' : dec === 'skipped' ? 'Bỏ qua' : 'Chưa đặt'}${cm !== null && Number.isFinite(cm) ? ` · ${cm} cm (đo tay)` : ''}`;
  };
  const MARK_ICON: Partial<Record<StepName, keyof typeof Ionicons.glyphMap>> = { calib: 'scan-outline', target: 'locate-outline', head: 'navigate-outline', outline: 'shapes-outline', tissue: 'color-palette-outline', length: 'resize-outline', width: 'swap-vertical-outline' };
  /** 14/12/2026: câu nhắc bước Đường viền theo trạng thái thực tế (gợi ý phù hợp, thuộc vết khác, chưa có gợi ý, đã quyết định). */
  const outlinePrompt = (): { text: string; tone: PromptTone } => {
    if (outlineFor !== null && outlineFor !== targetVersion) return { text: 'Điểm chọn vết đã đổi. Kiểm tra lại đường viền', tone: 'warn' };
    if (outlineFor !== null) return verify === 'match' ? { text: 'Đã xác nhận đường viền', tone: 'done' } : keptOutline ? { text: 'Đã ghi nhận đường viền', tone: 'done' } : { text: 'Đã chọn tiếp tục, chưa có đường viền', tone: 'done' };
    if (sFit === 'contains_target') return { text: 'Kiểm tra đường viền quanh vết', tone: 'todo' };
    if (sFit === 'other_region') return { text: 'Viền gợi ý thuộc vết khác. Khoanh thủ công quanh vết', tone: 'warn' };
    return { text: 'Chưa có viền gợi ý. Vẽ theo mép vết thương', tone: 'todo' };
  };
  const visitOptions = <View accessibilityRole="radiogroup" testID="chon-lan-kham" style={{ gap: 8 }}>
    {sameDay.map((v) => {
      const on = visitChoice === v.id;
      return <Pressable key={v.id} testID={`lan-kham-${v.code}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { setVisitChoice(v.id); setChangingVisit(false); setError(''); setErrors({}); }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, padding: 10, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? K.primary : K.border, backgroundColor: on ? K.primarySoft : K.card }}>
        <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? K.primary : K.textSoft} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: K.text, fontWeight: '700' }}>{`Thêm vào lần khám đang có · ${v.code}`}</Text>
          <Muted>{(() => { const has = w ? visitWoundImage(data.images, w.id, v.id) : undefined; return has ? `Bắt đầu ${visitTime(v.startedAt)} hôm nay. Đã có ảnh ${has.id} của ${w!.code}: lưu sẽ là Chụp lại, thay ảnh đó.` : `Bắt đầu ${visitTime(v.startedAt)} hôm nay`; })()}</Muted>
        </View>
      </Pressable>;
    })}
    {(() => { const on = visitChoice === 'new'; return <Pressable testID="lan-kham-moi" accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { setVisitChoice('new'); setChangingVisit(false); setError(''); setErrors({}); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, padding: 10, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? K.primary : K.border, backgroundColor: on ? K.primarySoft : K.card }}>
      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? K.primary : K.textSoft} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: K.text, fontWeight: '700' }}>{`Bắt đầu lần khám mới · ${newVisitCode}`}</Text>
      </View>
    </Pressable>; })()}
  </View>;

  const lineStep = (k: 'length' | 'width') => {
    const l = k === 'length' ? lengthLine : widthLine;
    const setL = k === 'length' ? setLengthLine : setWidthLine;
    const dec = k === 'length' ? lengthDecision : widthDecision;
    const color = k === 'length' ? K.primary : K.green;
    const word = k === 'length' ? 'dài' : 'rộng';
    const edit = (nl: HalfLine) => {
      setL(nl); setError('');
      // Sửa đường đã xác nhận: cần xác nhận lại.
      if (dec) { if (k === 'length') { setLengthDecision(null); setLengthFor(null); } else { setWidthDecision(null); setWidthFor(null); } }
    };
    const base = marksFor(k === 'length' ? 'outline' : 'length');
    const marks = { ...base, [k]: fullLine(l), active: k };
    // 14/12/2026: câu nhắc lần lượt "Chạm đầu thứ nhất" → "Chạm đầu còn lại" → "Kéo đầu mút để chỉnh"; chỉ đầu mút vừa đặt hoặc đang kéo được làm nổi.
    const prompt: { text: string; tone: PromptTone } = !l.a ? { text: `Chạm vào hai đầu chiều ${word} của vết thương`, tone: 'todo' } : !l.b ? { text: 'Chạm đầu còn lại', tone: 'todo' }
      : dec === 'set' && !stale.includes(k) ? { text: `Đã ghi nhận đường ${word}. Kéo đầu mút để chỉnh`, tone: 'done' } : { text: 'Kéo đầu mút để chỉnh', tone: 'todo' };
    const tapLine = (pt: Point) => {
      const nl = placeOnTap(l, pt);
      setActiveEnd(!l.a ? 'a' : !l.b ? 'b' : nl.a !== l.a ? 'a' : 'b');
      edit(nl);
    };
    const hintAt = l.a && l.b && !lineDragged ? (activeEnd === 'a' ? l.a : l.b) : null;
    return <>
      <MarkedPhoto testID={`anh-duong-${k === 'length' ? 'dai' : 'rong'}`} uri={photo!.uri} width={photo!.width} height={photo!.height} marks={marks} onTap={tapLine}
        label={`Ảnh đặt đường ${word}. ${prompt.text}`}>
        {(size) => <>
          {l.a ? <EndHandle testID={`dau-mut-${k}-1`} label={`Đường ${word}, đầu mút 1`} point={l.a} size={size} color={color} active={activeEnd === 'a' || (!l.b && !!l.a)}
            onGrab={() => setActiveEnd('a')} onMove={(pt) => { setLineDragged(true); edit({ ...l, a: pt }); }} /> : null}
          {l.b ? <EndHandle testID={`dau-mut-${k}-2`} label={`Đường ${word}, đầu mút 2`} point={l.b} size={size} color={color} active={activeEnd === 'b'}
            onGrab={() => setActiveEnd('b')} onMove={(pt) => { setLineDragged(true); edit({ ...l, b: pt }); }} /> : null}
          {hintAt ? <DragHint x={hintAt[0] * size.w} y={hintAt[1] * size.h} /> : null}
        </>}
      </MarkedPhoto>
      <StepPrompt text={prompt.text} tone={prompt.tone} />
      {staleNotice(k)}
      {errText}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Đặt lại" icon="refresh-outline" variant="ghost" disabled={!l.a} onPress={() => edit(EMPTY_LINE)} style={{ flex: 1 }} />
        <Button label={`Bỏ qua đường ${word}`} icon="play-skip-forward-outline" variant="ghost" onPress={() => skipLine(k)} style={{ flex: 1 }} />
      </View>
      <Card testID={`so-do-${k === 'length' ? 'dai' : 'rong'}`} style={{ gap: 8 }}>
        {/* 15/12/2026 (PR 98, mục 6.4): có tem hợp lệ thì hiện ước tính từ tem (chưa kiểm chứng), vẫn nhập tay độc lập; không có tem thì không quy đổi. */}
        {stampCal ? <>
          <Text testID="ghi-chu-duong-danh-dau" style={{ color: K.textBody, fontSize: T.small }}>Đường đánh dấu dùng để ước tính từ tem. Số đo thực tế nhập tay lưu riêng.</Text>
          <View testID="uoc-tinh-tem" style={{ gap: 2 }}>
            <Text style={[{ color: K.text, fontWeight: '700' }, numeric]}>{(() => { const v = k === 'length' ? stampEst?.lengthCm : stampEst?.widthCm; return v !== null && v !== undefined ? `${k === 'length' ? 'Dài' : 'Rộng'} ước tính ${numText(v)} cm` : 'Đặt đủ hai đầu mút để ước tính'; })()}</Text>
            <Text style={{ color: K.amber, fontSize: T.small, fontWeight: '600' }}>{STAMP_ESTIMATE_NOTE}</Text>
          </View>
        </> : <>
          <Text testID="ghi-chu-duong-danh-dau" style={{ color: K.textBody, fontSize: T.small }}>Đường đánh dấu chỉ xác định vị trí trên ảnh. Nhập số đo thực tế nếu có.</Text>
          <View testID="chua-hieu-chuan"><Muted>{stampDecision === 'none' ? `${NO_STAMP_LABEL[stampReason ?? 'no_stamp']}: chỉ nhập số đo thủ công` : NO_CALIBRATION_TEXT}. Đường trên ảnh không đổi sang cm.</Muted></View>
        </>}
        <Field label={`${k === 'length' ? 'Dài' : 'Rộng'} đo thực tế (cm)`} optional value={k === 'length' ? dimL : dimW} onChangeText={k === 'length' ? setDimL : setDimW} keyboardType="decimal-pad" placeholder="Để trống nếu không đo" />
        {(k === 'length' ? dimL : dimW).trim() ? <>
          <Text style={{ color: K.text, fontWeight: '600' }}>Phương pháp, nguồn đo</Text>
          <Choices value={dimMethod} options={MEASURE_METHODS.map((m) => ({ value: m, label: m }))} onChange={setDimMethod} />
        </> : null}
      </Card>
    </>;
  };

  // Màn ghi số đo thủ công (mở từ Kiểm chứng hoặc từ mục thu gọn ở Đường viền); cùng quy tắc nguồn số đo.
  const saveManual = () => {
    if (!manual) return;
    const partial = frameFit === 'beyond';
    const r = parseArea(manual.areaText);
    if (!r.ok || r.value === null) { setManual({ ...manual, error: r.ok ? 'Nhập diện tích (cm²).' : r.error }); return; }
    if (r.value <= 0) { setManual({ ...manual, error: 'Diện tích phải lớn hơn 0.' }); return; }
    if (!manual.method) { setManual({ ...manual, error: 'Chọn phương pháp đo.' }); return; }
    if (partial && !manual.confirmed) { setManual({ ...manual, error: 'Xác nhận đây là kết quả đo độc lập toàn vết.' }); return; }
    if (partial) setIndep({ areaCm2: r.value, method: manual.method });
    else { setAreaText(manual.areaText.trim()); setMethod(manual.method); }
    setManual(null); setError(''); setErrors({});
  };
  const manualScreen = () => {
    const partial = frameFit === 'beyond';
    if (!manual) return null;
    const clearManual = () => { if (partial) setIndep(null); else { setAreaText(''); setMethod(''); } setManual(null); setError(''); setErrors({}); };
    const had = partial ? !!indep : !!areaText.trim();
    return <View testID="man-so-do-thu-cong" style={{ gap: 12 }}>
      {partial ? <Notice icon="crop-outline">Vết thương quá lớn: chỉ ghi khi đã đo toàn vết bằng phương pháp độc lập (không lấy từ ảnh này).</Notice> : null}
      <Card style={{ gap: 10 }}>
        <Field label="Diện tích toàn vết (cm²)" value={manual.areaText} onChangeText={(t) => setManual({ ...manual, areaText: t, error: '' })} keyboardType="decimal-pad" placeholder="Ví dụ 5,5" />
        <Text style={{ color: K.text, fontWeight: '600' }}>Phương pháp đo</Text>
        <Choices value={manual.method} options={MEASURE_METHODS.map((m) => ({ value: m, label: m }))} onChange={(m) => setManual({ ...manual, method: m, error: '' })} />
        {partial ? <CheckRow on={manual.confirmed} label="Đây là kết quả đo độc lập toàn vết, không tính từ ảnh này" onPress={() => setManual({ ...manual, confirmed: !manual.confirmed, error: '' })} /> : null}
        <Muted>Không tính diện tích bằng dài × rộng.</Muted>
      </Card>
      {manual.error ? <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>{manual.error}</Text> : null}
      {/* 14/12/2026: "Lưu số đo" và "Bước trước" cố định ở chân màn; "Xóa số đo" là thao tác phụ trong màn. */}
      {had ? <Button label="Xóa số đo" icon="trash-outline" variant="ghost" onPress={clearManual} /> : null}
    </View>;
  };

  const body = (() => {
    switch (name) {
      case 'capture':
        return <>
          {needVisitChoice && (visitChoice === null || changingVisit) ? <Card testID="the-chon-lan-kham" style={{ gap: 8 }}>
            <SectionTitle>{`Ảnh của ${woundCode} vào lần khám nào?`}</SectionTitle>
            {errText}
            {visitOptions}
          </Card> : null}
          {flow === 'B' && prevImage && !visitUndecided && !shots.length ? <View testID="anh-lan-truoc" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <WoundPhoto image={prevImage} style={{ width: 64, height: 64, borderRadius: 10 }} />
            <Muted style={{ flex: 1 }}>{`Ảnh trước của ${w!.code} chụp ${fmtDate(prevImage.captureDate)}. Giữ góc và khoảng cách giống lần trước.`}</Muted>
          </View> : null}
          {!visitUndecided ? <View testID="kiem-tra-may" style={{ gap: 8 }}>
            {device ? deviceWarnings(device).map((c) => <View key={c} style={{ gap: 2 }}>
              <IssueNotice code={c} />
              <Muted>{c === 'battery_low' ? `Pin hiện tại: ${readingText(device).battery}` : `Dung lượng trống: ${readingText(device).storage}`}</Muted>
            </View>) : null}
            {needVisitChoice && (!setMode || !shots.length) ? <TextLink label="Đổi lần khám" onPress={() => setChangingVisit(true)} /> : null}
          </View> : null}
          {setMode && resumedAt && restoring ? <View testID="dang-mo-lai-bo-anh"><Notice tone="gray" icon="hourglass-outline">Đang mở lại bộ ảnh nháp…</Notice></View> : null}
          {setMode && retakeKey ? <View testID="dang-chup-lai" style={{ gap: 4 }}>
            <Notice icon="camera-reverse-outline">{`Đang chụp lại ${seqText(retakeKey)}. Chỉ thay ảnh cũ khi bạn xác nhận.`}</Notice>
            <TextLink label="Hủy chụp lại" onPress={() => { setRetakeKey(null); if (retakeReturn.current) { retakeReturn.current = false; setName('set'); } }} />
          </View> : null}
          {setMode && !visitUndecided && shots.length >= SET_MAX && !retakeKey ? <View testID="du-5-anh"><Notice tone="blue" icon="checkmark-done-outline">{`Đã đủ ${SET_MAX} ảnh. Chạm một ảnh để chụp lại hoặc xóa.`}</Notice></View> : null}
          {!visitUndecided && (!setMode || shots.length < SET_MAX || retakeKey) ? <CaptureCamera key={cameraKey} compact={setMode} adding={shots.length >= SET_MIN && !retakeKey} onControls={setMode ? setCameraActions : undefined} onCaptured={onCaptured} onCapabilities={setCapabilities} prefer={setMode && (shots.length || retakeKey || cameraKey > 0) ? retakeFrom ?? 'camera' : retakeFrom}
            instruction={setMode ? (retakeKey ? 'Chụp lại, giữ tem trong khung' : shots.length ? 'Đổi góc, giữ tem trong khung' : 'Đặt vết thương và tem vào khung') : 'Đặt vết thương và tem chuẩn vào khung'} /> : null}
          {setMode && resumedAt && !restoring && !shotMsg && shots.length && !photo ? <View testID="mo-lai-bo-anh"><Notice tone="blue" icon="albums-outline">{`Đã mở lại bộ ảnh chụp dở lúc ${fmtDateTime(resumedAt)} (${shots.length}/${SET_MAX} ảnh).`}</Notice></View> : null}
        </>;
      case 'set':
        return <>
          <Text testID="huong-dan-dai-dien" style={{ color: K.text, fontWeight: '600' }}>Chọn một ảnh đại diện để đo kích thước và gán nhãn vết thương.</Text>
          <SetGrid shots={shots} representativeKey={shotSet?.representativeKey ?? null} onChoose={pickRep} onZoom={setZoomKey} onRetake={(k) => startRetake(k, true)} onRemove={askRemove} />
          {shots.length < SET_MIN ? <View testID="bo-chua-du"><Notice icon="alert-circle-outline">{`Bộ ảnh mới có ${shots.length} ảnh, cần tối thiểu ${SET_MIN} ảnh hợp lệ. Chụp thêm để hoàn tất.`}</Notice></View> : null}
          {shotSet?.representativeKey && measuredKey && measuredKey !== shotSet.representativeKey && frameFit !== null ? <View testID="doi-dai-dien"><Notice icon="swap-horizontal-outline">Đã chọn ảnh đại diện khác. Bấm Đo và gán nhãn để đo lại trên ảnh mới; dấu trên ảnh cũ không được chép sang.</Notice></View> : null}
          <Muted>Ảnh hỗ trợ được lưu nguyên gốc cùng lần khám; không cần tem, không đo, không gán nhãn.</Muted>
          {shots.length < SET_MAX ? <Button label="Chụp thêm" icon="camera-outline" variant="secondary" onPress={() => { setRetakeKey(null); setName('capture'); }} /> : null}
          <Text testID="trang-thai-nhap" style={{ color: draftSave === 'error' ? K.red : K.textSoft, fontSize: T.small }}>{draftSave === 'error' ? 'Chưa lưu được nháp bộ ảnh.' : draftSave === 'saving' ? 'Đang lưu nháp…' : 'Đã lưu nháp bộ ảnh'}</Text>
        </>;
      case 'fit':
        return <>
          <PhotoWithOutline testID="anh-vua-chup" uri={photo!.uri} width={photo!.width} height={photo!.height} hull={detected && !blurry ? photoWound!.hull : null} />
          {dark ? <StepPrompt {...(analyzing ? { text: 'Đang kiểm tra ảnh', tone: 'todo' as const } : blurry ? { text: 'Ảnh bị mờ. Chụp lại để tiếp tục', tone: 'warn' as const }
            : frameFit === 'beyond' ? { text: partialKept ? 'Đã lưu ảnh một phần' : 'Vết thương quá lớn. Chụp lại hoặc lưu ảnh', tone: partialKept ? 'done' as const : 'warn' as const }
            : frameFit ? { text: 'Đã phân loại ảnh. Chọn lại nếu cần', tone: 'done' as const } : { text: 'Kiểm tra độ rõ và vùng chụp', tone: 'todo' as const })} /> : null}
          {analyzing ? <Card testID="ket-qua-phan-tich"><Muted>Đang kiểm tra ảnh…</Muted></Card>
            : blurry ? <View testID="anh-mo"><Notice tone="red" icon="eye-off-outline">Ảnh bị mờ nên không dùng được. Chụp lại ngay để tiếp tục.</Notice></View>
            : <>
              {frameFit !== 'beyond' && <>
                <Card testID="ket-qua-phan-tich" style={{ paddingVertical: 10, gap: 2 }}>
                  <InfoRow label="Chất lượng ảnh" value={<Text style={{ color: qualityWarn ? K.amber : K.text, fontWeight: '600' }}>{qualityWarn ? 'Cần xem lại' : 'Đủ nét'}</Text>} />
                  <InfoRow label="Viền gợi ý" value={detected ? 'Có (bác sĩ kiểm tra ở bước Đường viền)' : 'Chưa có'} />
                  {/* Mô-đun hiện không nhận diện nhãn đo hay tỷ lệ: không báo "Đã nhận diện nhãn", không sinh số đo theo nhãn. */}
                  <InfoRow label="Nhãn đo, tỷ lệ" value={<Text testID="trang-thai-nhan" style={{ color: K.textBody }}>Chưa xác định</Text>} />
                  <Text testID="kiem-tra-nhan" style={{ color: K.textSoft, fontSize: T.small }}>Ứng dụng chưa tự nhận diện nhãn dán. Nhìn ảnh: nhãn phải nằm trọn, không bị che hay lóa. Nhãn bị cắt thì chụp lại và lùi máy; nếu vẫn dùng ảnh, diện tích chỉ ghi tay.</Text>
                </Card>
                {aiFailed ? <IssueNotice code="ai_failed" tone="gray" onAction={{ retake: editing ? cancel : retake, manual_measure: () => { setFrameFit('within'); setError(''); } }} /> : null}
                {!aiFailed && !photoWound?.found ? <View testID="ai-khong-vien"><Notice tone="gray" icon="information-circle-outline">AI không tìm được đường viền trên ảnh này. Ảnh đủ nét nên vẫn tiếp tục được; bác sĩ khoanh thủ công ở bước Đường viền.</Notice></View> : null}
                {dark ? null : lead('Vết thương trong ảnh thế nào?')}
                <FrameFitCards value={frameFit} error={errors.verify} onChange={(v) => {
                  setFrameFit(v); setErrors({}); setError('');
                  if (v !== 'beyond') { setPartialKept(false); setPartialMarking(false); setTargetSkipped(false); setIndep(null); }
                  // Không đo toàn vết: bỏ phần đo đã nhập để không lưu nhầm (không tự ghi diện tích 0).
                  if (!measurable(v)) { setVerify('no_result'); setAreaText(''); setMethod(''); setOutline(null); setOutlineFor(null); setLengthLine(EMPTY_LINE); setWidthLine(EMPTY_LINE); setLengthDecision(null); setWidthDecision(null); setLengthFor(null); setWidthFor(null); setDimL(''); setDimW(''); setDimMethod(''); }
                  if (v === 'closed' || v === 'skipped') { setTarget(null); setHead(null); setHeadDecision(null); }
                  if (v === 'within' && verify === 'no_result' && outlineFor === null) setVerify('');
                  // Không nằm trọn khung: không có vùng mô.
                  if (v !== 'within') { setRegions([]); setTissueConfirm(false); }
                }} />
              </>}
              {frameFit === 'beyond' ? <Card testID="nhanh-vuot-khung" style={{ gap: 10 }}>
                <Text style={{ color: K.text, fontWeight: '700', fontSize: T.titleM }}>{FRAME_FIT_LABEL.beyond}</Text>
                <TextLink label="Thay đổi phân loại" onPress={() => { setFrameFit(null); setPartialKept(false); setPartialMarking(false); }} />
                <Text style={{ color: K.textBody }}>Không chụp trọn được trong một ảnh. Lưu ảnh để theo dõi vị trí đã chụp.</Text>
                <Button label="Lưu ảnh" onPress={() => { setPartialKept(true); setPartialMarking(true); setError(''); setErrors({}); setFromReview(false); setName('target'); }} />
                {!editing ? <Button label="Chụp lại" variant="secondary" icon="camera-outline" onPress={retakeNow} /> : null}
              </Card> : null}
              {frameFit === 'closed' || frameFit === 'skipped' ? <Notice tone="blue" icon="information-circle-outline">Bỏ qua đánh dấu, đo và kiểm chứng, đi tới Đánh giá. Không tự ghi 0 cm², không tự kết luận liền thương hay kết thúc theo dõi.</Notice> : null}
              <Card style={{ paddingVertical: 4 }}>
                <Disclosure title="Chi tiết kỹ thuật" icon="document-text-outline">
                  <View testID="chi-tiet-ky-thuat">
                    <InfoRow label="Nguồn ảnh" value={sourceText} />
                    <InfoRow label="Thời điểm chụp" value={timeText} />
                    {photoWound ? <InfoRow label="Mô-đun nhận diện" value={`${photoWound.modelId} v${photoWound.modelVersion} (bộ dò màu thử nghiệm)`} /> : null}
                    <InfoRow label="Diện tích tự động" value={aiArea ? `AI: ${aiArea}` : 'Chưa có số đo'} />
                    {hit && estimate ? <InfoRow label="Khoảng cách" value={`${Math.round(hit.centerDistanceM * 100)} cm (${HIT_SOURCE_LABEL[hit.centerSource]})`} /> : null}
                    <InfoRow label="Ánh sáng" value={quality.lighting === 'warn' ? 'Cần xem lại' : 'Chưa phát hiện vấn đề'} />
                    {areaReason ? <Muted>{areaReason}</Muted> : null}
                    <Muted>Kiểm tra chất lượng đang thử nghiệm, chưa hiệu chuẩn cho từng loại mô và màu da.</Muted>
                  </View>
                </Disclosure>
              </Card>
            </>}
        </>;
      case 'calib':
        return <>
          <StampEditor uri={photo!.uri} width={photo!.width} height={photo!.height} corners={stampCorners} onCorners={(c) => editStamp(() => setStampCorners(c))}
            size={stampSize} onSize={(sz) => editStamp(() => setStampSize(sz))} />
          {stampDecision === 'stamp' && stampCal ? <View testID="tem-da-xac-nhan"><Notice tone="blue" icon="checkmark-circle-outline">{`Đã xác nhận vị trí tem ${stampCal.size!.widthMm} × ${stampCal.size!.heightMm} mm. Số đo quy đổi là ước tính, chưa kiểm chứng.`}</Notice></View> : null}
          {stampDecision === 'none' ? <View testID="khong-hieu-chuan"><Notice tone="gray" icon="information-circle-outline">{`${NO_STAMP_LABEL[stampReason ?? 'no_stamp']}. Vẫn đánh dấu và nhập số đo thủ công được; không tự quy đổi sang cm.`}</Notice></View> : null}
          {errText}
          <Text testID="gia-dinh-tem" style={{ color: K.textSoft, fontSize: T.small }}>Tem cần nằm cùng mặt phẳng với vết thương. Kết quả quy đổi từ tem chỉ là ước tính, chưa kiểm chứng.</Text>
          {noStampOpen ? <View testID="chon-ly-do-khong-tem" style={{ gap: 8 }}>
            <Button label="Không có tem" icon="close-circle-outline" variant="secondary" onPress={() => chooseNoStamp('no_stamp')} />
            <Button label="Tem không sử dụng được" icon="alert-circle-outline" variant="secondary" onPress={() => chooseNoStamp('unusable')} />
          </View> : <View testID="khong-co-tem"><Button label="Không có tem / Không sử dụng được" icon="remove-circle-outline" variant="ghost" onPress={() => setNoStampOpen(true)} /></View>}
          {!editing ? <View testID="chup-lai-tem"><Button label="Chụp lại" icon="camera-outline" variant="ghost" onPress={retake} /></View> : null}
        </>;
      case 'target':
        return <>
          {/* 14/12/2026: ảnh ở giữa, câu nhắc ngay dưới ảnh, đổi theo thao tác vừa làm; ảnh giữ vị trí ổn định, chữ không đè lên ảnh. */}
          <MarkedPhoto testID="anh-chon-vet" uri={photo!.uri} width={photo!.width} height={photo!.height} marks={{ target, targetLabel: woundCode, targetFresh: !!target }} onTap={moveTarget}
            label={target ? `Đã chọn vết ${woundCode}. Chạm vị trí khác để chỉnh` : `Chạm một điểm bên trong vết ${woundCode}`} />
          <StepPrompt text={target ? 'Đã chọn vết. Chạm vị trí khác để chỉnh' : frameFit === 'beyond' ? 'Chạm vào phần vết thương nhìn thấy' : 'Chạm vào vết thương cần đánh dấu'} tone={target ? 'done' : 'todo'} />
          {stale.length ? <View testID="can-kiem-lai"><Notice icon="refresh-outline">{`Đã đổi điểm chọn vết. Cần kiểm tra lại: ${stale.map((s) => (s === 'outline' ? 'đường viền' : s === 'length' ? 'đường dài' : 'đường rộng')).join(', ')}.`}</Notice></View> : null}
          {errText}
          {frameFit === 'beyond' ? <Button label="Bỏ qua chọn vết" icon="play-skip-forward-outline" variant="ghost" onPress={() => { setTarget(null); setTargetSkipped(true); setError(''); setErrors({}); goNext('target'); }} /> : null}
        </>;
      case 'head': {
        const ratio = photo!.width && photo!.height ? photo!.width / photo!.height : 4 / 3;
        return <>
          {/* 14/12/2026: mũi tên đi từ dấu chọn vết theo hướng đã chạm (góc vẫn so với ảnh gốc). */}
          <MarkedPhoto testID="anh-huong-dau" uri={photo!.uri} width={photo!.width} height={photo!.height} marks={{ target, targetLabel: woundCode, head: head?.deg ?? null, headFromTarget: true }}
            label={head ? `Hướng đầu ${head.deg}°. Chạm chỗ khác để chỉnh` : 'Chạm về phía đầu bệnh nhân'}
            onTap={(pt) => { setHead({ deg: angleFromPoint(pt, ratio, target ?? undefined), source: 'doctor' }); setHeadDecision('set'); setError(''); }} />
          <StepPrompt text={head ? 'Đã chọn hướng đầu. Chạm chỗ khác để chỉnh' : headDecision === 'skipped' ? 'Đã bỏ qua hướng đầu' : 'Chỉ hướng về phía đầu bệnh nhân'} tone={head || headDecision === 'skipped' ? 'done' : 'todo'} />
          <Text testID="goc-huong-dau" style={{ color: K.textBody, fontSize: T.small }}>
            {head ? `Mũi tên từ vết chỉ hướng đầu: ${head.deg}° so với ảnh gốc${head.source === 'previous_confirmed' ? ' (theo ảnh trước, bác sĩ đã xác nhận)' : ''}.` : headDecision === 'skipped' ? 'Đã bỏ qua hướng đầu.' : 'Chưa đặt hướng đầu.'}
          </Text>
          {errText}
          {!head && headSuggestion ? <View testID="goi-y-huong-dau" style={{ gap: 6, padding: 10, borderRadius: 10, backgroundColor: K.sectionHeaderBg }}>
            <Text style={{ color: K.text, fontSize: T.small }}>{`Ảnh trước (${headSuggestion.date}) có hướng đầu ${headSuggestion.deg}°. Chỉ dùng khi tư thế chụp giống lần trước.`}</Text>
            <Button label="Xác nhận dùng hướng ảnh trước" icon="checkmark" variant="secondary" onPress={() => { setHead({ deg: headSuggestion.deg, source: 'previous_confirmed' }); setHeadDecision('set'); setError(''); }} />
          </View> : null}
          {head ? <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="−15°" variant="secondary" onPress={() => setHead({ deg: normDeg(head.deg - 15), source: 'doctor' })} style={{ flex: 1 }} />
            <Button label="+15°" variant="secondary" onPress={() => setHead({ deg: normDeg(head.deg + 15), source: 'doctor' })} style={{ flex: 1 }} />
            <Button label="Xóa" icon="trash-outline" variant="secondary" onPress={() => { setHead(null); setHeadDecision(null); }} style={{ flex: 1 }} />
          </View> : null}
          <Button label="Bỏ qua hướng đầu" icon="play-skip-forward-outline" variant="ghost" onPress={() => { setHead(null); setHeadDecision('skipped'); setError(''); setErrors({}); goNext('head'); }} />
        </>;
      }
      case 'outline':
        if (manual) return manualScreen();
        // 14/12/2026: nút chính "Lưu đường viền" và "Bước trước" cố định ở chân màn; "Hoàn tác" là thao tác phụ cạnh ảnh.
        if (drawing && outline && editorImage) return <View testID="man-khoanh-tay" style={{ gap: 10 }}>
          <OutlineEditor image={editorImage} value={outline.points} aiHull={sFit === 'contains_target' ? aiHull ?? undefined : undefined}
            below={<StepPrompt text="Kéo các điểm theo mép vết thương" />}
            onEditStart={() => setDrawing((d) => (d ? { ...d, history: [...d.history.slice(-30), outline.points] } : d))}
            onChange={(pts) => setOutline({ ...outline, points: pts })} />
          <Button label="Hoàn tác" icon="arrow-undo-outline" variant="ghost" disabled={drawing.history.length === 0}
            onPress={() => { const h = drawing.history; setOutline({ ...outline, points: h[h.length - 1] }); setDrawing({ ...drawing, history: h.slice(0, -1) }); }} />
          <Muted>Đường viền lưu vào nhãn ảnh khi lưu; cần xác nhận nhãn mới đủ điều kiện xuất.</Muted>
        </View>;
        // 14/12/2026: viền gợi ý (nét đứt cam) khác viền đã chỉnh hoặc đã xác nhận (nét liền xanh).
        return <>
          <MarkedPhoto testID="anh-duong-vien" uri={photo!.uri} width={photo!.width} height={photo!.height}
            marks={{ target, targetLabel: woundCode, outline: keptOutline?.points ?? (verify === 'match' && outlineFor !== null && aiHull ? aiHull : null), aiHull: !keptOutline && !(verify === 'match' && outlineFor !== null) && (sFit === 'contains_target' || sFit === 'other_region') ? aiHull : null }} />
          <StepPrompt {...outlinePrompt()} />
          {aiHull && !keptOutline && sFit === 'contains_target' && outlineFor === null ? <Text testID="chu-giai-vien" style={{ color: K.textSoft, fontSize: T.caption, textAlign: 'center' }}>Nét đứt: viền gợi ý. Nét liền: viền đã xác nhận hoặc đã chỉnh</Text> : null}
          {staleNotice('outline')}
          {sFit === 'other_region' && !keptOutline ? <View testID="vien-vung-khac"><Notice icon="git-compare-outline">{`Điểm chọn ${woundCode} nằm ngoài đường viền gợi ý (nét đứt). Đường viền này có thể thuộc vết bên cạnh nên không dùng cho ${woundCode}.`}</Notice></View> : null}
          {outlineFor !== null && outlineFor === targetVersion ? <Text testID="trang-thai-vien" style={{ color: K.textBody, fontSize: T.small }}>
            {verify === 'match' ? 'Đã xác nhận đường viền gợi ý.' : keptOutline ? `Đã lưu đường viền ${keptOutline.source === 'ai_edited' ? 'gợi ý đã chỉnh' : 'khoanh tay'} (${keptOutline.points.length} điểm).` : 'Tiếp tục, ảnh chưa có đường viền.'}
          </Text> : null}
          {errText}
          {/* 14/12/2026: nút chính của bước (Xác nhận đường viền, Khoanh thủ công) cố định ở chân màn; trong màn chỉ còn lựa chọn phụ. */}
          {dark && outlineUndecided
            ? <View style={{ gap: 10 }} testID="nut-duong-vien">
              {sFit === 'contains_target' && !keptOutline
                ? <Button label="Khoanh lại" icon="create-outline" variant="secondary" onPress={openDraw} />
                : !keptOutline ? <Button label="Tiếp tục, chưa có đường viền" icon="play-skip-forward-outline" variant="secondary" onPress={continueWithoutOutline} /> : null}
            </View>
            : sFit === 'contains_target' && !keptOutline
            ? <View style={{ gap: 10 }} testID="nut-duong-vien">
              <Button label="Xác nhận đường viền" icon="checkmark-circle-outline" onPress={confirmSuggestion} />
              <Button label="Khoanh lại" icon="create-outline" variant="secondary" onPress={openDraw} />
            </View>
            : <View style={{ gap: 10 }} testID="nut-duong-vien">
              <Button label={keptOutline ? 'Khoanh lại' : 'Khoanh thủ công'} icon="shapes-outline" variant={keptOutline ? 'secondary' : 'primary'} onPress={openDraw} />
              {!keptOutline ? <Button label="Tiếp tục, chưa có đường viền" icon="play-skip-forward-outline" variant="secondary" onPress={continueWithoutOutline} /> : null}
            </View>}
          {/* 08/12/2026: nhập diện tích thủ công trong mục thu gọn của màn Đường viền; nguồn số đo giữ như cũ (bác sĩ đo, kèm phương pháp). */}
          <Pressable testID="mo-nhap-dien-tich" accessibilityRole="button" onPress={() => setManual({ areaText, method, confirmed: false, error: '' })}
            accessibilityLabel={areaText.trim() ? `Diện tích thủ công ${areaText} cm². Sửa` : 'Nhập diện tích thủ công'}
            style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: K.border, backgroundColor: pressed ? K.surfaceMuted : K.card })}>
            <Text style={[{ flex: 1, color: K.text }, numeric]}>{areaText.trim() ? `Diện tích thủ công: ${areaText} cm² · ${method}` : 'Nhập diện tích thủ công'}</Text>
            <Ionicons name="chevron-forward" size={18} color={K.textSoft} />
          </Pressable>
        </>;
      case 'tissue': {
        const wholeOutline = keptOutline?.points ?? (verify === 'match' && aiHull ? aiHull : null);
        return <>
          <View testID="buoc-vung-mo">
            <TissueRegionEditor source={{ uri: photo!.uri }} width={photo!.width} height={photo!.height} outline={wholeOutline} value={regions} near={target}
              key={editorKey} initial={initialRegion} control={tissueCtl}
              onPhase={(phase, tissue, index) => {
                setTissueUi({ phase, tissue, index });
                if (phase !== 'edit') setInitialRegion(null);
              }}
              onChange={(r) => { if (!sameRegions(regions, r)) setTissueConfirm(false); setRegions(r); setError(''); setErrors({}); }} />
          </View>
          {errText}
        </>;
      }
      case 'length':
        return lineStep('length');
      case 'width':
        return lineStep('width');
      case 'verify': {
        const partial = frameFit === 'beyond';
        if (manual) return manualScreen();
        const shown = partial ? (indep ? `${formatAreaDisplay(indep.areaCm2)} · ${indep.method} (đo độc lập)` : null) : refArea !== null ? `${formatAreaDisplay(refArea)} · ${method}` : null;
        const openManual = () => setManual(partial
          ? { areaText: indep ? String(indep.areaCm2).replace('.', ',') : '', method: indep?.method ?? '', confirmed: !!indep, error: '' }
          : { areaText, method, confirmed: false, error: '' });
        return <>
          <MarkedPhoto testID="anh-kiem-chung" uri={photo!.uri} width={photo!.width} height={photo!.height} marks={marksFor('verify')} label="Ảnh có các dấu đã đặt" />
          <StepPrompt text="Kiểm tra và xác nhận kết quả" tone="todo" />
          {/* 14/12/2026: các dấu đã đặt trên ảnh; chạm một mục để quay về đúng bước sửa. */}
          {(['calib', 'target', 'head', 'outline', 'tissue', 'length', 'width'] as StepName[]).some((st) => local.includes(st)) ? <Card testID="dau-da-dat" style={{ gap: 0, paddingVertical: 4 }}>
            <SectionTitle>Dấu đã đặt trên ảnh</SectionTitle>
            {(['calib', 'target', 'head', 'outline', 'tissue', 'length', 'width'] as StepName[]).filter((st) => local.includes(st)).map((st) => (
              <MarkRow key={st} testID={`dau-${st}`} icon={MARK_ICON[st]!} label={STEP_LABEL[st]} value={markValue(st)} warn={st === 'tissue' && tissueReconfirm} onPress={() => goTo(st)} />
            ))}
          </Card> : null}
          <Card testID="kiem-chung" style={{ gap: 2 }}>
            {partial
              ? <InfoRow label="Phân loại" value={FRAME_FIT_LABEL.beyond} />
              : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}><InfoRow label="Đường viền" value={verify ? `${VERIFICATION_LABEL[verify]}${keptOutline ? ` · ${keptOutline.source === 'ai_edited' ? 'viền gợi ý đã chỉnh' : 'khoanh tay'}` : verify === 'match' ? ' · viền gợi ý' : ''}` : 'Chưa kiểm tra'} /></View>
                <TextLink label="Sửa" accessibilityLabel="Sửa đường viền" onPress={() => goTo('outline')} />
              </View>}
            <InfoRow label="Diện tích tự động (AI/AR)" value={partial ? 'Không đo từ ảnh này' : aiArea ?? 'Chưa có số đo tự động'} />
            {local.includes('calib') ? <View testID="uoc-tinh-tem-kiem-chung">
              <InfoRow label="Ước tính từ tem" value={estText ?? (stampCal ? 'Chưa có đường đo hoặc đường viền' : 'Không có (chưa hiệu chuẩn)')} />
              {estText ? <Text style={{ color: K.amber, fontSize: T.small, fontWeight: '600' }}>{`${STAMP_ESTIMATE_NOTE}. Không dùng làm số đo chính thức, không vào biểu đồ diễn tiến.`}</Text> : null}
            </View> : null}
          </Card>
          <Card testID="so-do-thu-cong" style={{ gap: 8 }}>
            <SectionTitle>{partial ? 'Số đo toàn vết' : 'Diện tích bác sĩ đo'}</SectionTitle>
            <Text testID="trang-thai-so-do" style={[{ color: shown ? K.text : K.textSoft, fontWeight: '600' }, numeric]}>{shown ?? 'Chưa có số đo. Có thể tiếp tục.'}</Text>
            {errText}
            <Button label={shown ? 'Sửa số đo thủ công' : 'Ghi số đo thủ công'} icon="create-outline" variant="secondary" onPress={openManual} />
            {/* 14/12/2026: "Chưa có số đo. Có thể tiếp tục." chỉ hiện khi thực sự thiếu số đo; ảnh một phần giữ cảnh báo riêng. */}
            {partial ? <View testID="canh-bao-anh-mot-phan"><Notice icon="crop-outline">Ảnh chỉ chụp được một phần vết: không tạo điểm biểu đồ, không đo toàn vết từ ảnh này.</Notice></View> : null}
          </Card>
        </>;
      }
      case 'assess': {
        const measure = frameFit === 'beyond'
          ? { referenceAreaCm2: indep?.areaCm2 ?? null, referenceMethod: indep ? `${indep.method} (đo độc lập)` : null, aiAreaCm2: null, aiNote: 'ước lượng AR, chưa kiểm chứng' }
          : { referenceAreaCm2: refArea, referenceMethod: refArea !== null ? method || null : null, aiAreaCm2: estimate?.areaCm2 ?? null, aiNote: 'ước lượng AR, chưa kiểm chứng' };
        return <>
          {flow === 'B' ? <View testID="tu-ho-so-vet" style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Muted style={{ flex: 1 }}>{`Vị trí, nguyên nhân theo hồ sơ ${w!.code} · ${causeText(w!.cause)}`}</Muted>
              <TextLink label="Kiểm tra vị trí" onPress={() => setLocationDoubt(!locationDoubt)} />
            </View>
            {locationDoubt ? <Notice>{`Chụp nhầm vết: quay lại chọn đúng vết thương. Vị trí của ${w!.code} ghi sai: lưu xong sửa ở hồ sơ vết thương.`}</Notice> : null}
          </View> : null}
          <ReferencePhoto uri={photo!.uri} caption="Ảnh vừa chụp (chưa lưu)" />
          <AssessmentSheetForm value={draft} onChange={setDraft} hasPrevious={hasPrevious} previous={previousOf(prevEval)} measurement={measure} showProblems={assessShown} />
        </>;
      }
      case 'review': {
        const marks = marksFor('review');
        const kind = photoKindText(frameFit ?? undefined);
        // 14/12/2026: chạm cả dòng (không chỉ chữ "Sửa") để quay về đúng bước sửa.
        const row = (label: string, value: string, step: StepName | null, testID?: string) => {
          const can = !!step && local.includes(step);
          return <Pressable testID={testID} disabled={!can} accessibilityRole={can ? 'button' : undefined} accessibilityLabel={can ? `${label}: ${value}. Sửa` : undefined} onPress={() => can && goTo(step!)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, backgroundColor: pressed ? K.surfaceMuted : 'transparent' })}>
            <Text style={{ width: 104, color: K.textSoft, fontSize: T.small }}>{label}</Text>
            <Text style={[{ flex: 1, color: K.text, fontSize: T.small, fontWeight: '600' }, numeric]}>{value}</Text>
            {can ? <Text style={{ color: K.primary, fontSize: T.small, fontWeight: '600' }}>Sửa</Text> : null}
          </Pressable>;
        };
        const d = parsedDims();
        const lineText = (dec: Decision, cm: number | null) => `${dec === 'set' ? 'Đã đặt trên ảnh' : dec === 'skipped' ? 'Bỏ qua' : 'Chưa đặt'}${cm !== null && Number.isFinite(cm) ? ` · ${cm} cm (đo tay)` : ''}`;
        return <>
          <Card testID="xem-lai" style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              {thumb(64)}
              <View style={{ flex: 1, gap: 2 }}>
                {/* 15/12/2026: Xem lại ghi đủ bệnh nhân, mã vết, vị trí giải phẫu, lần khám (cả hai luồng). */}
                <Text style={[{ color: K.text, fontWeight: '700' }, numeric]}>{placeName}</Text>
                <Text style={[{ color: K.textBody, fontSize: T.small }, numeric]}>{idLine}</Text>
                <Text style={[{ color: K.textSoft, fontSize: T.small }, numeric]}>{timeText}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Chip label={editing ? 'Nhãn chưa lưu' : 'Chưa lưu'} tone="amber" icon="time-outline" />
              {kind ? <Chip label={kind} tone="gray" /> : null}
              {photoMeasureText(frameFit ?? undefined) ? <Chip label={photoMeasureText(frameFit ?? undefined)!} tone="gray" /> : null}
            </View>
            {!editing ? <View testID="dich-luu-lan-kham" style={{ gap: 6 }}>
              {row('Lần khám', visitUndecided ? 'Chưa chọn lần khám' : visitText, null, 'dich-luu')}
              {needVisitChoice ? (changingVisit ? visitOptions : <TextLink label="Đổi lần khám" onPress={() => setChangingVisit(true)} />) : null}
            </View> : null}
          </Card>
          <Card testID="anh-goc-va-dau" style={{ gap: 8 }}>
            <Choices value={reviewView} onChange={setReviewView} options={[{ value: 'goc', label: 'Ảnh gốc' }, { value: 'dau', label: 'Ảnh có đánh dấu' }]} />
            {reviewView === 'goc'
              ? <PhotoWithOutline testID="xem-anh-goc" uri={photo!.uri} width={photo!.width} height={photo!.height} hull={null} />
              : <MarkedPhoto testID="xem-anh-danh-dau" uri={photo!.uri} width={photo!.width} height={photo!.height} marks={marks} />}
          </Card>
          <Card testID="tom-tat-danh-dau" style={{ gap: 0 }}>
            {setMode && shotSet ? row('Bộ ảnh', `${shots.length} ảnh · ảnh đại diện là ${seqText(measuredKey ?? '')}`, 'set', 'dong-bo-anh') : null}
            {row('Phân loại', frameFit ? FRAME_FIT_LABEL[frameFit] : 'Chưa chọn', 'fit')}
            {local.includes('calib') ? row('Hiệu chuẩn', stampText, 'calib', 'dong-hieu-chuan') : null}
            {local.includes('calib') && estText ? row('Ước tính từ tem', `${estText} (chưa kiểm chứng)`, 'calib', 'dong-uoc-tinh-tem') : null}
            {local.includes('target') && (frameFit !== 'beyond' || target) ? row('Chọn vết', target ? `Đã chạm trong ${woundCode}` : 'Chưa chọn', 'target') : null}
            {frameFit === 'beyond' && !local.includes('target') ? row('Đánh dấu trên ảnh', 'Không đánh dấu (tùy chọn)', 'fit') : null}
            {local.includes('target') && frameFit === 'beyond' && !target ? row('Chọn vết', 'Bỏ qua', 'target') : null}
            {local.includes('head') ? row('Hướng đầu', headDecision === 'set' && head ? `${head.deg}°${head.source === 'previous_confirmed' ? ' (theo ảnh trước)' : ''}` : headDecision === 'skipped' ? 'Bỏ qua' : 'Chưa đặt', 'head') : null}
            {local.includes('outline') ? row('Đường viền', verify === 'match' ? 'Xác nhận viền gợi ý' : keptOutline ? `${keptOutline.source === 'ai_edited' ? 'Viền gợi ý đã chỉnh' : 'Khoanh tay'} · ${keptOutline.points.length} điểm` : outlineFor !== null ? 'Chưa có đường viền' : 'Chưa kiểm tra', 'outline') : null}
            {local.includes('tissue') ? row('Vùng mô', markValue('tissue'), 'tissue', 'dong-vung-mo') : null}
            {local.includes('verify') ? row(frameFit === 'beyond' ? 'Số đo toàn vết' : 'Diện tích', frameFit === 'beyond' ? (indep ? `${formatAreaDisplay(indep.areaCm2)} · ${indep.method} (đo độc lập)` : 'Chưa có số đo') : refArea !== null ? `${formatAreaDisplay(refArea)} · ${method}` : 'Chưa có số đo', 'verify', 'dong-dien-tich') : null}
            {local.includes('length') ? row('Chiều dài', lineText(lengthDecision, d.lengthCm), 'length') : null}
            {local.includes('width') ? row('Chiều rộng', lineText(widthDecision, d.widthCm), 'width') : null}
            {(d.lengthCm !== null || d.widthCm !== null) && dimMethod ? <Muted>{`Số đo dài, rộng: ${dimMethod}. Không tính diện tích bằng dài × rộng.`}</Muted> : null}
            {!measuring ? <Muted>{frameFit === 'beyond' ? (indep ? 'Vết thương quá lớn: biểu đồ chỉ dùng số đo độc lập bác sĩ đã xác nhận, không suy từ ảnh.' : 'Vết thương quá lớn: chưa có số đo toàn vết, không tạo điểm biểu đồ.') : 'Không đo, không tự ghi 0 cm², không tự đổi trạng thái theo dõi.'}</Muted> : null}
          </Card>
          {local.includes('tissue') && regions.length ? <Card testID="xac-nhan-vung-mo" style={{ gap: 8 }}>
            <SectionTitle>Vùng mô</SectionTitle>
            <TissueRegionEditor readOnly source={{ uri: photo!.uri }} width={photo!.width} height={photo!.height} outline={keptOutline?.points ?? null} value={regions} />
            {(() => {
              // Nhãn vùng mô đã xác nhận và không đổi gì (so sau khi làm tròn tọa độ): giữ xác nhận. Có đổi: phải xác nhận lại mới dùng cho huấn luyện.
              const st = tissueStateNow;
              return st === 'confirmed'
                ? <Text testID="vung-mo-da-xac-nhan" style={{ color: K.green, fontWeight: '600' }}>{`${TISSUE_STATE.confirmed.label} (phiên bản ${editIm!.tissue!.version}).`}</Text>
                : <>
                  <CheckRow on={tissueConfirm} label="Xác nhận vùng mô cho tập huấn luyện" onPress={() => setTissueConfirm(!tissueConfirm)} />
                  {tissueReconfirm
                    ? <View testID="vung-mo-can-xac-nhan-lai"><Notice icon="refresh-outline">{`Vùng mô đã sửa sau lần xác nhận trước (phiên bản ${editIm?.tissue?.confirmedVersion}). Cần xác nhận lại để dùng phiên bản mới cho huấn luyện.`}</Notice></View>
                    : <Muted>Chưa xác nhận vẫn lưu được, nhưng vùng mô không vào tập huấn luyện.</Muted>}
                </>;
            })()}
          </Card> : null}
          {editing ? <Card testID="nguon-anh-gan-nhan" style={{ gap: 2 }}>
            <InfoRow label="Nguồn ảnh" value={visitText} />
            <InfoRow label="Người gán nhãn" value={me?.name ?? ''} />
            <Muted>Không đổi nguồn ảnh, thời điểm chụp, lượt khám; không tạo lượt hay phiếu mới.</Muted>
          </Card> : null}
          {!editing ? <View testID="tom-tat-danh-gia" style={{ gap: 6 }}>
            <InfoRow label="Nguyên nhân" value={flow === 'B' ? `${causeText(w!.cause)} (từ hồ sơ vết)` : paramCause ? causeText(paramCause) : 'Chưa ghi, bổ sung ở hồ sơ vết'} />
            {flow === 'A' ? <InfoRow label="Thời điểm xuất hiện" value={onsetText(kp)} /> : null}
            <Muted>“Lưu và đánh giá” lưu ảnh và nhãn trước, rồi mở phiếu đánh giá 6 bước với số đo, vùng mô đã xác nhận. “Chỉ lưu ảnh” để đánh giá sau.</Muted>
          </View> : null}
          {replaceTarget ? <View testID="thay-anh-cu"><Notice icon="swap-horizontal-outline">{replaceTarget.captureSetId ? 'Khi lưu, bộ ảnh mới sẽ thay toàn bộ ảnh của lần khám này. Bộ cũ và các nhãn được giữ trong lịch sử.' : `Chụp lại: ảnh mới thay ${replaceTarget.id} của ${w!.code} trong lần khám này. Ảnh cũ chuyển Không sử dụng, không bị xóa; nhãn cũ ở lại với ảnh cũ.`}</Notice></View> : null}
        </>;
      }
    }
    return null;
  })();

  const primaryFor: Partial<Record<StepName, { label: string; onPress: () => void; disabled?: boolean; icon?: ComponentProps<typeof Button>['icon'] }>> = {
    fit: { label: frameFit === 'within' || frameFit === null ? 'Dùng ảnh này' : 'Tiếp', onPress: next, disabled: analyzing || blurry || (frameFit === 'beyond' && !partialKept) },
    calib: stampDecision ? { label: 'Tiếp', onPress: next } : { label: 'Xác nhận tem', icon: 'checkmark-circle-outline', onPress: confirmStamp },
    target: { label: 'Xác nhận điểm', onPress: next },
    head: { label: 'Xác nhận hướng đầu', onPress: next },
    // Đường viền chưa quyết định: nền trắng giữ thao tác trong màn; nền tối đưa nút chính xuống chân màn (Xác nhận đường viền hoặc Khoanh).
    ...(outlineFor !== null && outlineFor === targetVersion ? { outline: { label: 'Tiếp', onPress: next } }
      : dark ? { outline: sFit === 'contains_target' && !keptOutline ? { label: 'Xác nhận đường viền', icon: 'checkmark-circle-outline' as const, onPress: confirmSuggestion }
        : { label: keptOutline ? 'Khoanh lại' : 'Khoanh thủ công', icon: 'shapes-outline' as const, onPress: openDraw } } : {}),
    tissue: tissuePhase === 'edit' ? { label: shortFooter ? 'Xác nhận' : `Xác nhận vùng ${tissueUi.index}`, icon: 'checkmark', onPress: () => tissueCtl.current?.finish() }
      : tissuePhase === 'pick' ? { label: tissueUi.tissue && !shortFooter ? `Khoanh vùng ${lowerFirst(TISSUE_LABEL[tissueUi.tissue])}` : 'Khoanh vùng', disabled: !tissueUi.tissue, icon: 'add-circle-outline', onPress: () => tissueCtl.current?.add() }
      : { label: 'Tiếp tục', onPress: next },
    length: lengthDecision === 'set' && !stale.includes('length') ? { label: fromReview ? 'Xong, về Xem lại' : 'Tiếp', onPress: next } : { label: 'Xác nhận đường dài', onPress: () => confirmLine('length') },
    width: widthDecision === 'set' && !stale.includes('width') ? { label: fromReview ? 'Xong, về Xem lại' : 'Tiếp', onPress: next } : { label: 'Xác nhận đường rộng', onPress: () => confirmLine('width') },
    verify: { label: 'Tiếp', onPress: next },
    assess: { label: fromReview ? 'Xong, về Xem lại' : 'Tiếp', onPress: next },
  };
  const pendingAfter = local.slice(idx + 1).some((n) => (n === 'outline' || n === 'length' || n === 'width') && stale.includes(n));
  if (fromReview && primaryFor[name] && name !== 'length' && name !== 'width' && name !== 'assess' && name !== 'target' && name !== 'head' && name !== 'fit' && name !== 'tissue') primaryFor[name] = { ...primaryFor[name]!, label: pendingAfter ? 'Tiếp: kiểm tra lại' : 'Xong, về Xem lại' };
  // Nút cuối: "Lưu ảnh và đánh giá" (một ảnh, một phiếu); đích lưu ghi ngay trên màn Xem lại.
  const saveLabel = editing ? 'Lưu nhãn' : replaceTarget?.captureSetId ? 'Lưu bộ ảnh mới và đánh giá' : replaceTarget ? 'Lưu ảnh chụp lại và đánh giá' : 'Lưu và đánh giá';
  const drawingNow = name === 'outline' && !!drawing;
  const manualNow = (name === 'verify' || name === 'outline') && !!manual;
  // Vết thương quá lớn: các lựa chọn (Chụp lại, Lưu ảnh, Tiếp tục, Đánh dấu trên ảnh) nằm trong màn, không lặp ở chân màn.
  const beyondOpen = name === 'fit' && frameFit === 'beyond' && !blurry;
  // Màn phụ dùng cùng thao tác lùi với bước chính.
  const annotating = name === 'tissue';
  const compactCapture = setMode && name === 'capture';
  const tissueTitle = tissuePhase === 'edit' ? `Khoanh vùng ${tissueUi.index}`
    : tissuePhase === 'done' ? `Xem lại ${regions.length} vùng mô` : `Chọn mô cho vùng ${regions.length + 1}`;
  const backTissue = () => {
    if (tissueCtl.current?.back()) return;
    if (tissuePhase === 'edit') {
      confirm('Bỏ thay đổi ở vùng này?', 'Các vùng đã xác nhận vẫn được giữ lại.', () => {
        setInitialRegion(null); setEditorKey((k) => k + 1);
      }, 'Bỏ thay đổi');
    } else back();
  };
  const subFooter = drawingNow ? { label: 'Lưu đường viền', onPress: finishDraw, cancel: cancelDraw, err: error }
    : manualNow ? { label: 'Lưu số đo', onPress: saveManual, cancel: () => { setManual(null); setError(''); }, err: '' } : null;
  const pending = busy || checking || restoring || !!cameraActions?.busy || draftSave === 'saving';
  const choosingSet = compactCapture || name === 'set';
  const sameRepresentative = () => !!measuredKey && shotSet?.representativeKey === measuredKey &&
    shots.some((x) => x.key === measuredKey && x.capture.captureId === captureId.current);
  const exitFlow = () => {
    if (pending) return;
    if (choosingSet && draftSave === 'error' && shots.length) { setDraftMenu(true); return; }
    if (resumeDraft || (editing && !editDirty)) { leave(); return; }
    if (editing) {
      confirm('Thoát gán nhãn?', 'Các thay đổi chưa lưu sẽ mất. Dùng menu ⋯ để lưu nháp trước khi thoát.', leave, 'Thoát', 'Ở lại');
      return;
    }
    cancel();
  };
  // Hai cách lùi dùng chung thứ tự ưu tiên, từ thao tác con tới bước chính.
  const previousStep = () => {
    if (pending) return;
    if (draftMenu) return setDraftMenu(false);
    if (zoomKey) return setZoomKey(null);
    if (resumeDraft) return leave();
    if (changingVisit) return setChangingVisit(false);
    if (compactCapture) {
      if (candidate) rejectCandidate();
      if (pickedShot) return setPickedShot(null);
      if (retakeKey) {
        setRetakeKey(null);
        if (retakeReturn.current) { retakeReturn.current = false; setName('set'); }
        return;
      }
      return exitFlow();
    }
    if (subFooter) {
      confirm('Bỏ thay đổi ở bước này?', 'Phần đang chỉnh chưa lưu sẽ bị bỏ.', subFooter.cancel, 'Bỏ thay đổi', 'Ở lại');
      return;
    }
    if (name === 'calib' && noStampOpen) return setNoStampOpen(false);
    if (annotating) return backTissue();
    if (idx === 0) return exitFlow();
    back();
  };
  const previousButton = <Button label="Bước trước" icon="chevron-back" variant="ghost"
    disabled={pending} onPress={previousStep} style={{ maxWidth: '44%' }} />;
  const canReview = shots.length >= SET_MIN && !pending && !retakeKey;
  const previewIndex = shots.findIndex((s) => s.key === pickedShot);
  const preview = compactCapture ? candidate ?? shots[previewIndex] : undefined;
  const footer = subFooter ? <View style={{ gap: 8 }}>
    {subFooter.err ? <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>{subFooter.err}</Text> : null}
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {previousButton}
      <Button label={subFooter.label} icon="checkmark" onPress={subFooter.onPress} style={{ flex: 1 }} />
    </View>
  </View> : setMode && name === 'capture' && !visitUndecided ? <View style={{ gap: 8 }}>
    {error ? <Text accessibilityRole="alert" style={{ color: K.red }}>{error}</Text> : null}
    {draftSave === 'error' && shots.length > 0 ? <Text accessibilityRole="alert" style={{ color: K.red }}>Chưa lưu được bộ ảnh. Mở menu để thử lại.</Text> : null}
    {shotMsg?.tone === 'warn' ? <Text testID="ket-qua-anh" accessibilityRole="alert" style={{ color: K.amber, fontWeight: '700' }}>{shotMsg.text}</Text> : null}
    {candidate && retakeKey ? <View style={{ flexDirection: 'row', gap: 12 }}>
      <Button label="Giữ ảnh cũ" variant="ghost" onPress={previousStep} style={{ flex: 1 }} />
      <Button label="Dùng ảnh mới" onPress={() => commitShot(candidate, retakeKey)} style={{ flex: 1 }} />
    </View> : preview ? <ReviewActions onClose={previousStep} onRetake={() => startRetake(preview.key, false)} onDelete={() => askRemove(preview.key)} />
    : restoring || checking ? <Text testID="dang-kiem-anh" accessibilityLiveRegion="polite" style={{ color: K.text }}>{restoring ? 'Đang mở ảnh nháp…' : 'Đang kiểm tra ảnh…'}</Text> :
      <View testID="camera-actions" style={{ flexDirection: 'row', gap: space.xl, marginTop: space.s, justifyContent: 'space-between', alignItems: 'center' }}>
        <View testID="vung-thu-vien" style={{ flex: 1, maxWidth: 76 }}>{cameraActions?.library}</View>
        <View style={{ width: 70, height: 70 }}>{cameraActions?.shutter}</View>
        <View style={{ flex: 1, maxWidth: 76 }}>
          <Pressable testID="tiep-bo-anh" accessibilityRole="button" accessibilityLabel="Hoàn tất chụp"
            accessibilityHint="Xem bộ ảnh và chọn ảnh đại diện" disabled={!canReview}
            accessibilityState={{ disabled: !canReview }}
            onPress={finishShooting} style={{ minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
              backgroundColor: !canReview ? K.surfaceMuted : K.primary }}>
            <Text style={{ color: !canReview ? K.textSoft : K.bg, fontWeight: '700' }}>Tiếp</Text>
          </Pressable>
        </View>
      </View>}
  </View> : setMode && name === 'set' ? <View style={{ gap: 8 }}>
    {error ? <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>{error}</Text> : null}
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {previousButton}
      <Button label="Đo và gán nhãn" disabled={pending || !shotSet || !!measureBlocker(shotSet)} onPress={measureRep} style={{ flex: 1 }} />
    </View>
  </View> : name === 'capture' ? null : <View style={{ gap: 8 }}>
    {saveFailed && name === 'review' ? <IssueNotice code="save_failed" tone="red" onAction={{ retry_save: () => void save() }} /> : null}
    {error && !(name === 'fit' && blurry) ? <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>{error}</Text> : null}
    {name === 'review' && !editing ? <Button label="Chỉ lưu ảnh" variant="secondary" icon="image-outline" disabled={busy || !capabilities} onPress={() => void save(true)} /> : null}
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {idx > 0 ? previousButton : null}
      {name === 'review'
        ? <Button label={busy ? 'Đang lưu…' : saveLabel} icon={shortFooter ? undefined : 'save-outline'} loading={busy} disabled={!editing && !capabilities} onPress={() => void save()} style={{ flex: 1 }} />
        : name === 'fit' && blurry ? <Button label="Chụp lại" icon="camera-reverse-outline" onPress={retakeNow} style={{ flex: 1 }} />
        : beyondOpen ? null
        : primaryFor[name] ? <Button label={primaryFor[name]!.label} icon={shortFooter ? undefined : primaryFor[name]!.icon ?? 'chevron-forward'} disabled={busy || primaryFor[name]!.disabled} onPress={primaryFor[name]!.onPress} style={{ flex: 1 }} /> : null}
    </View>
  </View>;

  // 15/12/2026: sau "Chỉ lưu ảnh": chụp vết khác trong cùng lần khám (giữ bệnh nhân, lần khám đang mở; thêm được vết mới), hoặc về hồ sơ vết.
  // Không tự kết thúc lần khám.
  if (saved?.photoOnly) {
    const savedIm = data.images.find((i) => i.id === saved.imageId);
    const savedW = data.wounds.find((x) => x.id === saved.woundId);
    const savedP = savedW ? data.patients.find((x) => x.id === savedW.patientId) : undefined;
    const L = inkFor('light');
    const savedVisit = savedIm?.visitId ? records.find((v) => v.id === savedIm.visitId) : undefined;
    return <SurfaceContext.Provider value="light"><Screen header={<Header back title="Đã lưu ảnh" onBack={() => router.replace({ pathname: '/wounds/[id]', params: { id: saved.woundId, moi: saved.imageId } })} />}
      footer={<View style={{ gap: 10 }}>
        <Button label="Chụp vết thương khác" icon="camera-outline" onPress={() => router.replace({ pathname: '/capture', params: { ...(savedP ? { bn: savedP.id } : {}), ...(savedVisit ? { visitId: savedVisit.id } : {}) } })} />
        <Button label="Về hồ sơ vết thương" icon="document-text-outline" variant="secondary" onPress={() => router.replace({ pathname: '/wounds/[id]', params: { id: saved.woundId, moi: saved.imageId } })} />
      </View>}>
      <View testID="da-luu-anh" style={{ alignItems: 'center', gap: 10, paddingTop: 12 }}>
        <Ionicons name="checkmark-circle" size={56} color={L.green} />
        <Text accessibilityRole="header" style={{ color: L.text, fontWeight: '700', fontSize: T.titleL, textAlign: 'center' }}>{savedW ? `${woundShortName(savedW)}` : 'Đã lưu ảnh'}</Text>
        <Text style={[{ color: L.textBody, textAlign: 'center' }, numeric]}>{`${savedP?.code ?? ''} · ${savedW?.code ?? ''} · ${saved.imageId}`}</Text>
        {savedVisit ? <Text style={[{ color: L.textSoft, fontSize: T.small, textAlign: 'center' }, numeric]}>{`Lần khám ${savedVisit.code} vẫn mở. Chụp vết khác sẽ lưu vào cùng lần khám.`}</Text> : null}
        <Muted>Có thể đánh giá vết thương sau ở hồ sơ vết.</Muted>
      </View>
    </Screen></SurfaceContext.Provider>;
  }

  const saveAndLeave = async () => {
    setDraftMenu(false); setBusy(true);
    try {
      // Khi lùi về bộ ảnh, chỉ giữ các dấu thuộc đúng ảnh đại diện đang chọn.
      const state = draftState(choosingSet ? 'fit' : name);
      if (editIm) await setLabelDraft(editIm.id, { step: name, state });
      else if (shotRef.current && captureId.current && sameRepresentative()) {
        await saveCaptureDraft({ ...shotRef.current, annotation: { captureId: captureId.current, state }, updatedAt: new Date().toISOString() });
      } else throw new Error();
      leave();
    } catch { setError('Không lưu được nháp. Hãy thử lại trước khi thoát.'); }
    finally { setBusy(false); }
  };
  const startOver = () => {
    setDraftMenu(false);
    confirm('Làm lại từ đầu?', editIm
      ? 'Bỏ các dấu và số đo đang chỉnh để kiểm tra lại ảnh gốc. Hồ sơ đã lưu chỉ thay đổi khi lưu lại.'
      : 'Bỏ số đo và vùng mô đang gán. Giữ nguyên bộ ảnh và quay lại chọn ảnh đại diện.', () => {
      resetMarks(); setError(''); setErrors({});
      if (editIm) { restart(); setName('fit'); }
      else {
        setMeasuredKey(null); setPhoto(null); setName('set');
        if (shotRef.current) applySet({ ...shotRef.current, annotation: undefined, representativeKey: null, updatedAt: new Date().toISOString() });
      }
    }, 'Làm lại');
  };
  const identity = <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.s, paddingTop: insets.top + space.s, paddingBottom: space.s, gap: space.xs }}>
    <StatusBar style="light" />
    <Pressable testID={preview ? 'dong-xem-anh' : 'thoat-quy-trinh'} accessibilityRole="button" accessibilityLabel={preview ? 'Đóng' : 'Thoát quy trình'} disabled={pending}
      onPress={preview ? previousStep : exitFlow} style={{ width: 48, height: 48, justifyContent: 'center', alignItems: 'center' }}>
      <Ionicons name="close" color={pending ? K.textSoft : K.text} size={26} />
    </Pressable>
    <View testID="ngu-canh-chup" accessible accessibilityLabel={`${placeName}. ${idLine}. ${visitText}`} style={{ flex: 1 }}>
      <Text style={{ fontWeight: '700', color: K.text, fontSize: T.body }}>{placeName}</Text>
      <Text style={[{ color: K.textSoft, fontSize: T.small }, numeric]}>{idLine}</Text>
      {editIm ? <Text testID="nguon-anh-dang-sua" style={{ color: K.textSoft, fontSize: T.caption }}>{visitText}</Text> : null}
    </View>
    {partialKept && frameFit === 'beyond' ? <View testID="chip-anh-mot-phan"><Chip label={FRAME_FIT_LABEL.beyond} tone="amber" icon="crop-outline" /></View> : null}
    {!candidate && !resumeDraft && (!choosingSet || shots.length > 0) ? <Pressable testID={choosingSet ? 'menu-bo-anh' : 'menu-gan-nhan'} accessibilityRole="button" accessibilityLabel={choosingSet ? 'Tùy chọn bộ ảnh' : 'Tùy chọn gán nhãn'}
      accessibilityState={{ expanded: draftMenu, disabled: pending }} disabled={pending} onPress={() => setDraftMenu(true)}
      style={{ width: 48, height: 48, justifyContent: 'center', alignItems: 'center' }}>
      <Ionicons name="ellipsis-horizontal" color={pending ? K.textSoft : K.text} size={24} />
    </Pressable> : null}
    <Modal visible={draftMenu} transparent animationType="fade" onRequestClose={() => setDraftMenu(false)}>
      <View style={{ flex: 1, backgroundColor: K.scrim, paddingTop: insets.top + space.l, paddingHorizontal: space.l, paddingBottom: insets.bottom + space.l }}>
        <Pressable accessibilityLabel="Đóng menu" accessibilityRole="button" style={{ position: 'absolute', inset: 0 }} onPress={() => setDraftMenu(false)} />
        <ScrollView style={{ flexGrow: 0, backgroundColor: K.card, borderRadius: 16 }} contentContainerStyle={{ padding: space.l, gap: space.s }}>
          {!choosingSet ? <>
            {annotating && tissuePhase === 'edit' ? <>
              <Button label="Đổi loại mô" variant="ghost" icon="swap-horizontal" onPress={() => { setDraftMenu(false); tissueCtl.current?.changeType(); }} />
              <Button label="Xóa vùng" variant="ghost" icon="trash-outline" onPress={() => {
                setDraftMenu(false);
                confirm(`Xóa vùng ${tissueUi.index}?`, 'Các vùng còn lại được giữ nguyên.', () => tissueCtl.current?.remove(), 'Xóa vùng');
              }} />
            </> : annotating && !regions.length ? <Button label="Tiếp, chưa gán vùng mô" variant="ghost" onPress={() => { setDraftMenu(false); next(); }} /> : null}
            <Button label="Làm lại từ đầu" icon="refresh-outline" variant="secondary" onPress={startOver} />
            <Button label="Lưu nháp và thoát" icon="save-outline" disabled={pending || !!resumeDraft} onPress={() => void saveAndLeave()} />
            <Button label={editing ? 'Hủy chỉnh nhãn' : 'Hủy lần ghi nhận'} variant="ghost" icon="close" onPress={() => {
              setDraftMenu(false);
              if (editing) return cancel();
              confirm('Hủy lần ghi nhận?', 'Bộ ảnh nháp và các dấu chưa lưu sẽ bị xóa.', async () => {
                try { if (shotRef.current) await dropCaptureDraft(shotRef.current.id); leave(); }
                catch { setError('Không xóa được nháp. Hãy thử lại.'); }
              }, 'Hủy lần ghi nhận', 'Ở lại');
            }} />
          </> : <>
          <Text testID="trang-thai-nhap" accessibilityLiveRegion="polite" style={{ color: draftSave === 'error' ? K.red : K.text, fontWeight: '700' }}>
            {draftSave === 'error' ? 'Chưa lưu được nháp bộ ảnh' : draftSave === 'saving' ? 'Đang lưu nháp…' : 'Đã lưu nháp bộ ảnh'}
          </Text>
          {draftSave === 'error' ? <Button label="Thử lưu lại" icon="refresh-outline" disabled={pending} onPress={() => { if (shotRef.current) applySet(shotRef.current); }} />
            : <Button label="Lưu nháp và thoát" icon="exit-outline" disabled={pending || draftSave !== 'saved'} onPress={() => {
                if (sameRepresentative()) void saveAndLeave();
                else { setDraftMenu(false); leave(); }
              }} />}
          {compactCapture && needVisitChoice ? <Button label="Đổi lần khám" icon="calendar-outline" variant="secondary" disabled={pending} onPress={() => { setDraftMenu(false); setPickedShot(null); setChangingVisit(true); scrollRef.current?.scrollTo({ y: 0 }); }} /> : null}
          <Button label="Bỏ bộ ảnh nháp" icon="trash-outline" variant="secondary" disabled={pending} onPress={() => { setDraftMenu(false); discardSet(); }} />
          </>}
          <Button label="Đóng" variant="ghost" onPress={() => setDraftMenu(false)} />
        </ScrollView>
      </View>
    </Modal>
  </View>;
  return <SurfaceContext.Provider value={dark ? 'stage' : 'light'}>
    <CaptureBack onBack={previousStep} />
    <Screen scrollRef={scrollRef} footer={resumeDraft ? null : footer} header={identity}
      renderList={preview ? (style) => <View style={[style, { flex: 1, gap: space.l }]}>
        {candidate && retakeKey ? <Text style={{ color: K.text, fontWeight: '700' }}>
          {`Thay ${seqText(retakeKey)} bằng ảnh mới?`}
          {shotSet?.representativeKey === retakeKey ? ' Cần chọn lại ảnh đại diện. Các nhãn nháp trên ảnh cũ sẽ bị bỏ.' : ''}
        </Text> : <ShotStrip shots={shots} activeKey={null} checking={false} selectedKey={pickedShot} onPress={setPickedShot} />}
        <ShotPreview key={preview.key} uri={preview.uri} title={candidate ? 'Ảnh mới' : seqText(preview.key)}
          onSwipe={candidate ? undefined : (step) => {
            const adjacent = shots[previewIndex + step];
            if (adjacent) setPickedShot(adjacent.key);
          }} />
      </View> : undefined}>
    {/* 15/12/2026 (nền tối): tên bước và số bước một hàng, thanh chia đoạn ngay dưới, để dành chỗ cho ảnh. Nền trắng giữ như cũ. */}
    {dark && !compactCapture ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text testID="ten-buoc" accessibilityRole="header" style={{ flex: 1, color: K.text, fontWeight: '700', fontSize: T.titleM }}>{annotating ? tissueTitle : drawingNow ? 'Khoanh bờ vết' : manualNow ? 'Nhập diện tích thủ công' : STEP_LABEL[name]}</Text>
      {name !== 'capture' ? <Text style={[{ color: K.textSoft, fontSize: T.small, fontWeight: '600' }, numeric]}>{`${idx + 1}/${local.length}`}</Text> : null}
    </View> : null}
    {!annotating && name !== 'capture' ? <FlowProgress nameShown barOnly={dark} steps={local.map((s) => STEP_LABEL[s])} current={idx} flow={flow} sub={drawingNow ? 'Khoanh tay' : manualNow ? 'Ghi số đo thủ công' : undefined} /> : null}
    {editing && resumeDraft ? <Card testID="tiep-tuc-nhap" style={{ gap: 8 }}>
      <Text style={{ color: K.text, fontWeight: '700' }}>{`Có phần gán nhãn chưa lưu lúc ${fmtDateTime(resumeDraft.at)}`}</Text>
      <Muted>{`Dừng ở bước ${STEP_LABEL[resumeDraft.step as StepName] ?? resumeDraft.step}. Tiếp tục để làm nốt, hoặc bắt đầu lại từ nhãn đã lưu.`}</Muted>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Tiếp tục" icon="play-outline" onPress={resume} style={{ flex: 1 }} />
        <Button label="Bắt đầu lại" icon="refresh-outline" variant="secondary" onPress={restart} style={{ flex: 1 }} />
      </View>
    </Card> : null}
    {setMode && name === 'capture' && !visitUndecided ? <ShotStrip shots={shots} activeKey={retakeKey} checking={checking} locked={restoring || !!cameraActions?.busy || !!retakeKey} selectedKey={null} onPress={setPickedShot} /> : null}
    {resumeDraft ? null : body}
    <PhotoZoom uri={zoomKey ? shots.find((x) => x.key === zoomKey)?.uri ?? null : null} title={zoomKey ? seqText(zoomKey).replace(/^ả/, 'Ả') : ''} onClose={() => setZoomKey(null)} />
  </Screen></SurfaceContext.Provider>;
}

// Chỉ nhận Back trên màn đang mở. Modal tự xử lý onRequestClose.
function CaptureBack({ onBack }: { onBack: () => void }) {
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]));
  return null;
}

/** 14/12/2026: một dấu đã đặt trên ảnh (Kiểm chứng): biểu tượng hình dạng dấu, tên bước, giá trị; chạm để quay về đúng bước sửa. */
function MarkRow({ icon, label, value, warn, onPress, testID }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; warn?: boolean; onPress: () => void; testID?: string }) {
  const K = useInk();
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Chạm để sửa`} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, backgroundColor: pressed ? K.surfaceMuted : 'transparent' })}>
    <Ionicons name={icon} size={20} color={warn ? K.amber : K.primary} />
    <View style={{ flex: 1 }}>
      <Text style={{ color: K.textSoft, fontSize: T.small }}>{label}</Text>
      <Text style={[{ color: warn ? K.amber : K.text, fontSize: T.small, fontWeight: '600' }, numeric]}>{value}</Text>
    </View>
    <Ionicons name="chevron-forward" size={18} color={K.textSoft} />
  </Pressable>;
}

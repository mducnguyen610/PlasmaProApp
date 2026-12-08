import Ionicons from '@expo/vector-icons/Ionicons';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';

import { AssessmentReview, AssessmentStep, CausePicker, FieldTitle, LocationPicker, OptionChip, previousOf, useAssessmentWizard, type CauseDraft } from '@/components/assessment/AssessmentForm';
import { CaptureCamera, type CapturedPhoto } from '@/components/capture/CaptureCamera';
import { FLOW_A_STEPS, FLOW_B_STEPS, FlowProgress } from '@/components/capture/FlowProgress';
import { PhotoWithOutline } from '@/components/capture/PhotoWithOutline';
import { OutlineEditor } from '@/components/OutlineEditor';
import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Choices, Disclosure, Field, Header, InfoRow, ListCard, Muted, Notice, Screen, SearchField, SectionTitle, TextLink, WoundPhoto } from '@/components/ui';
import { ReferencePhoto } from '@/components/assessment/ReferencePhoto';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { aiOffAfterCaptureForTest, getRecognizer, type RecognitionResult } from '@/lib/ai';
import { analyzeImage } from '@/lib/capture/analyzeImage';
import { distanceSource, estimateAreaCm2, HIT_SOURCE_LABEL } from '@/lib/capture/ar';
import { CAPTURE_PROFILE_LABEL } from '@/lib/capture/gate';
import { DEFAULT_ROI, unknownQuality } from '@/lib/capture/quality';
import { discardTempPhoto } from '@/lib/capture/tempPhoto';
import type { CaptureMetadata, CaptureQuality, DeviceCapabilities, Roi } from '@/lib/capture/types';
import { nextPatientCode, nextWoundCode, verificationProblem } from '@/lib/captureRecord';
import { assessmentProblems, causeProblem, causeText, locationProblem, locationText, toLabels, type AssessmentDraft, type AssessmentField, type LocationCode } from '@/lib/clinicalCatalog';
import { confirm } from '@/lib/dialog';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { MEASURE_METHODS } from '@/lib/measureMethod';
import { defaultOutline, simplifyOutline, type Point } from '@/lib/imageLabel';
import { formatAreaDisplay, parseArea } from '@/lib/naming';
import { matchesCode, patientTitle } from '@/lib/patientIdentity';
import { todayIso, useLookups, useStore } from '@/lib/store';
import type { VerificationStatus, WoundImage } from '@/lib/types';
import { C, numeric, T } from '@/theme';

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

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 4, 5, 6): một quy trình ảnh dùng chung cho hai luồng.
 * - Luồng A (?luong=moi): Chụp → Kết quả → Kiểm chứng → Đánh giá (có vị trí) → Bệnh nhân (chọn hoặc tạo theo mã) → Vết thương mới → Lưu.
 * - Luồng B (?woundId=): bệnh nhân và vết đã chọn ở màn trước; Chụp → Kết quả → Kiểm chứng → Đánh giá (vị trí lấy từ hồ sơ) → Lưu vào đúng woundId.
 * Ảnh chưa lưu là dữ liệu tạm: chỉ ở bộ nhớ của màn, xóa tệp tạm khi chụp lại hoặc rời màn. Lùi bước không mất dữ liệu đã chọn.
 * Lưu một lần ghi (saveCaptureRecord); bấm lưu nhiều lần không tạo bản ghi trùng.
 */
export default function CaptureFlow() {
  const { woundId, luong, bn } = useLocalSearchParams<{ woundId?: string; luong?: string; bn?: string }>();
  const flow: 'A' | 'B' = woundId ? 'B' : 'A';
  const { data, me, saveCaptureRecord } = useStore();
  const { wound, patient } = useLookups();
  const w = flow === 'B' ? wound(woundId) : undefined;
  const p = w ? patient(w.patientId) : undefined;
  const canManage = useCanManage(p);

  const [step, setStep] = useState(0);
  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(null);
  const [photoWound, setPhotoWound] = useState<RecognitionResult | null>(null);
  const [quality, setQuality] = useState<CaptureQuality>(unknownQuality());
  const [analyzing, setAnalyzing] = useState(false);
  const [verify, setVerify] = useState<VerificationStatus | ''>('');
  const [areaText, setAreaText] = useState('');
  const [method, setMethod] = useState('');
  const [draft, setDraft] = useState<AssessmentDraft>({});
  const [loc, setLoc] = useState<Partial<LocationCode>>({});
  const [locationDoubt, setLocationDoubt] = useState(false);
  // Mở từ hồ sơ vừa tạo (bn): chọn sẵn đúng hồ sơ đó nếu bác sĩ phụ trách; bác sĩ vẫn đổi được ở bước Bệnh nhân.
  const [patientChoice, setPatientChoice] = useState<{ kind: 'existing'; id: string } | { kind: 'new' } | null>(() => (bn && data.patients.some((x) => x.id === bn && x.doctorId === me?.id && !x.archivedAt) ? { kind: 'existing', id: bn } : null));
  const [q, setQ] = useState('');
  const [cause, setCause] = useState<CauseDraft>({});
  const [errors, setErrors] = useState<Partial<Record<AssessmentField | 'location' | 'cause' | 'verify' | 'patient', string>>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  // 07/12/2026 (FR9): lần mở lại bước Chụp sau ảnh mờ: camera thì mở camera ngay, thư viện thì "Chọn ảnh khác" là thao tác chính.
  const [retakeFrom, setRetakeFrom] = useState<'camera' | 'library' | undefined>(undefined);
  const [cameraKey, setCameraKey] = useState(0);
  // 07/12/2026 (FR16, FR17): đường viền bác sĩ chỉnh ngay ở bước Kiểm chứng; ở bản nháp của màn cho đến khi lưu cả lần chụp.
  // editingOutline giữ hình trước khi mở công cụ để Hủy khôi phục đúng hình đó.
  type DraftOutline = { points: Point[]; source: 'ai_edited' | 'manual'; start: Point[] | null };
  const [outline, setOutline] = useState<DraftOutline | null>(null);
  const [editingOutline, setEditingOutline] = useState<{ before: DraftOutline | null } | null>(null);
  const saveLock = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // 02/12/2026 (đánh giá từng bước): Bước 6 dùng chung wizard với màn Đánh giá mới; Xem lại là Bước 7 chung của quy trình chụp.
  const hasPrevious = flow === 'B' && !!w && data.evaluations.some((e) => e.woundId === w.id);
  const wizard = useAssessmentWizard({ value: draft, hasPrevious, withReview: false });
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [step, wizard.index]);
  const captureId = useRef<string | null>(null);
  const tempUris = useRef<string[]>([]);

  // Rời màn khi chưa lưu: hỏi trước; nếu bỏ thì xóa tệp tạm khi màn đóng.
  const allowLeave = useDiscardGuard(photo !== null && !saved);
  useEffect(() => () => { void discardTempPhoto(tempUris.current); }, []);

  // Sau khi chụp: khoanh vết thương trên chính ảnh, rồi phân tích chất lượng trong vùng đó. Không bịa kết quả khi mô-đun không trả về.
  useEffect(() => {
    if (!photo) return;
    let cancelled = false;
    void (async () => {
      const found0 = await getRecognizer().recognize(photo.uri).catch(() => null);
      if (cancelled) return;
      // Kiểm thử web: giả lập AI không trả đường viền (xem aiOffAfterCaptureForTest).
      const found = aiOffAfterCaptureForTest() && found0 ? { ...found0, found: false, box: null, hull: [], center: null, areaFraction: null, areaCm2: null } : found0;
      setPhotoWound(found);
      const result = await analyzeImage(photo.uri, roiFrom(found)).catch(() => unknownQuality());
      if (cancelled) return;
      setQuality(result); setAnalyzing(false);
    })();
    return () => { cancelled = true; };
  }, [photo]);

  if (flow === 'B' && (!w || !p)) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || (flow === 'B' && !canManage)) return <NoAccess />;
  if (flow === 'A' && luong !== 'moi') return <NoAccess notFound />;

  const steps = flow === 'A' ? FLOW_A_STEPS : FLOW_B_STEPS;
  const offset = flow === 'A' ? 0 : 2;
  // Bước theo tên, để hai luồng dùng chung phần hiển thị.
  const local = flow === 'A' ? ['capture', 'result', 'verify', 'assess', 'patient', 'wound', 'review'] : ['capture', 'result', 'verify', 'assess', 'review'];
  const name = local[step];
  const estimate = estimateFor(photo, photoWound);
  const hit = photo?.ar?.centerHit;
  const detected = !!photoWound?.found;
  const prevEval = flow === 'B' ? data.evaluations.filter((e) => e.woundId === w!.id).sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date))[0] : undefined;
  const myPatients = data.patients.filter((x) => x.doctorId === me.id && !x.archivedAt);
  const chosenPatient = patientChoice?.kind === 'existing' ? myPatients.find((x) => x.id === patientChoice.id) : undefined;
  const newCode = nextPatientCode(data.patients, data.counters.patient).code;
  const newWoundCode = chosenPatient ? nextWoundCode(data.wounds, chosenPatient.id) : 'VT01';
  const today = todayIso();
  const blurry = !!photo && !analyzing && quality.sharpness === 'warn';
  // Luồng B: ảnh lần trước của chính vết thương này (mới nhất, không tính ảnh "Không sử dụng") để chụp giống góc và khoảng cách.
  const prevImage = flow === 'B' ? data.images.filter((i) => i.woundId === w!.id && i.status !== 'excluded').sort((a, b) => b.captureDate.localeCompare(a.captureDate))[0] : undefined;

  const onCaptured = (shot: CapturedPhoto) => {
    tempUris.current.push(shot.uri, ...(shot.ar?.depth ? [shot.ar.depth.uri, shot.ar.depth.confidenceUri] : []).filter(Boolean) as string[]);
    captureId.current = 'CAP-' + Crypto.randomUUID();
    setAnalyzing(true); setPhotoWound(null); setQuality(unknownQuality()); setVerify(''); setError(''); setOutline(null); setEditingOutline(null);
    setPhoto(shot); setStep(1);
  };
  // 05/12/2026, 07/12/2026 (FR9): ảnh bị xác định là mờ thì bắt buộc chụp lại (không cho sang Kiểm chứng, không lưu), bỏ ảnh không cần hỏi lại.
  // Ảnh mờ khác với "AI không khoanh được vùng": ảnh đủ nét mà không có đường viền vẫn đi tiếp được để bác sĩ khoanh tay.
  const discardAndRetake = () => {
    const old = photo;
    setRetakeFrom(old?.imageSource === 'gallery' ? 'library' : 'camera'); setCameraKey((k) => k + 1);
    setPhoto(null); setPhotoWound(null); captureId.current = null; setStep(0); setVerify(''); setError(''); setOutline(null); setEditingOutline(null);
    if (old) void discardTempPhoto([old.uri]);
  };
  const retake = () => blurry ? discardAndRetake() : confirm('Bỏ ảnh vừa chụp?', 'Ảnh này chưa được lưu và sẽ bị xóa. Các lựa chọn đánh giá đã chọn vẫn giữ.', () => {
    const old = photo;
    setRetakeFrom(undefined); setCameraKey((k) => k + 1);
    setPhoto(null); setPhotoWound(null); captureId.current = null; setStep(0); setVerify(''); setOutline(null); setEditingOutline(null);
    if (old) void discardTempPhoto([old.uri]);
  }, 'Bỏ và chụp lại', 'Ở lại');

  const parsedArea = () => {
    if (!areaText.trim()) return { ok: true as const, value: null };
    const r = parseArea(areaText);
    return r.ok ? { ok: true as const, value: r.value } : { ok: false as const, error: r.error };
  };

  const metadata = (): CaptureMetadata => {
    const shot = photo!;
    const roi = roiFrom(photoWound);
    const now = new Date().toISOString();
    return {
      schemaVersion: shot.ar ? '1.1' : '1.0', captureId: captureId.current!, sessionId: shot.sessionId, selectedFrameId: 'PHOTO-' + Crypto.randomUUID(),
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

  // Kiểm từng bước trước khi sang bước sau. Lỗi hiện ngay tại trường.
  const stepErrors = (n: string): typeof errors => {
    if (n === 'verify') {
      const a = parsedArea();
      if (!a.ok) return { verify: a.error };
      const e = verificationProblem({ status: verify as VerificationStatus, referenceAreaCm2: a.value, referenceMethod: a.value === null ? null : method || null }, detected ? ({ wound: {} } as CaptureMetadata) : undefined);
      return e ? { verify: e } : {};
    }
    if (n === 'assess') return Object.fromEntries(assessmentProblems(draft, today, { hasPrevious }).map((x) => [x.field, x.message]));
    if (n === 'patient') return patientChoice ? {} : { patient: 'Chọn hồ sơ có sẵn hoặc tạo hồ sơ mới theo mã.' };
    // 02/12/2026: luồng A chọn vị trí ở bước Vết thương (cùng nguyên nhân), vì bước Đánh giá chỉ còn một tiêu chí mỗi màn.
    if (n === 'wound') {
      const out: typeof errors = {};
      const l = locationProblem(loc); if (l) out.location = l;
      const c = causeProblem(cause); if (c) out.cause = c;
      return out;
    }
    return {};
  };
  const next = () => {
    if (name === 'result' && analyzing) return;
    if (name === 'result' && blurry) { setError('Ảnh bị mờ. Chụp lại để tiếp tục.'); return; }
    if (name === 'assess') {
      // Tiếp trong Bước 6 đi từng tiêu chí; hết tiêu chí mới sang bước sau của quy trình.
      const r = wizard.next();
      if (r === 'blocked') { setError('Chọn mục này trước khi sang tiêu chí sau.'); return; }
      setError('');
      if (r === 'done-review') goTo('review');
      else if (r === 'done') setStep(step + 1);
      return;
    }
    if (name === 'verify' && editingOutline) { setError('Bấm "Xong chỉnh viền" hoặc "Hủy" trước khi sang bước sau.'); return; }
    const e = stepErrors(name);
    setErrors(e);
    if (Object.keys(e).length) { setError('Còn mục cần chọn ở bước này.'); return; }
    setError('');
    if (local[step + 1] === 'assess') wizard.start('first');
    setStep(step + 1);
  };
  const back = () => {
    setError(''); setErrors({});
    if (name === 'assess' && wizard.back()) return;
    // Lùi vào Bước 6 từ bước sau: mở tiêu chí cuối, giá trị đã chọn giữ nguyên.
    if (local[step - 1] === 'assess') wizard.start('last');
    setStep(Math.max(1, step - 1));
  };

  const save = async () => {
    if (saveLock.current || !photo || !capabilities) return;
    // FR9: chặn cả bước lưu, không chỉ nút Tiếp: ảnh mờ không bao giờ được ghi vào hồ sơ.
    if (analyzing || quality.sharpness === 'warn') { setStep(local.indexOf('result')); setError('Ảnh bị mờ. Chụp lại để tiếp tục.'); return; }
    for (const n of local) {
      const e = stepErrors(n);
      if (Object.keys(e).length) { setErrors(e); setStep(local.indexOf(n)); if (n === 'assess') wizard.showFirstProblem(); setError('Còn mục cần chọn.'); return; }
    }
    if (editingOutline) { setStep(local.indexOf('verify')); setError('Bấm "Xong chỉnh viền" hoặc "Hủy" trước khi lưu.'); return; }
    saveLock.current = true; setBusy(true); setError('');
    try {
      const a = parsedArea();
      const labels = toLabels(draft, today, { hasPrevious });
      const r = await saveCaptureRecord({
        flow: flow === 'A' ? 'new_wound' : 'existing_wound',
        photo: { uri: photo.uri, ext: photo.ext, captureDate: photo.captureDate, capture: metadata() },
        patient: flow === 'A' ? patientChoice! : { kind: 'existing', id: p!.id },
        wound: flow === 'A' ? { kind: 'new', locationCode: loc as LocationCode, cause: { group: cause.group!, subtype: cause.subtype ?? null, confirmation: cause.confirmation! } } : { kind: 'existing', id: w!.id },
        verification: { status: verify as VerificationStatus, referenceAreaCm2: a.ok ? a.value : null, referenceMethod: a.ok && a.value !== null ? method : null },
        labels,
        outline: keptOutline,
      });
      setSaved(true); allowLeave();
      router.replace({ pathname: '/wounds/[id]', params: { id: r.woundId, moi: r.imageId } });
    } catch (e) {
      setError(`Chưa lưu được${e instanceof Error && e.message ? `: ${e.message.replace(/[.\s]+$/, '')}` : ''}. Ảnh và lựa chọn vẫn giữ; bấm Lưu ảnh và đánh giá để thử lại.`);
      saveLock.current = false;
    } finally { setBusy(false); }
  };

  const thumb = (size: number) => photo ? <View style={{ width: size, height: size, backgroundColor: C.text, borderRadius: 10, overflow: 'hidden' }}>
    <Image source={{ uri: photo.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityLabel="Ảnh chưa lưu" />
  </View> : null;

  const aiArea = estimate ? `${formatAreaDisplay(estimate.areaCm2)} (ước lượng AR, chưa kiểm chứng)` : null;
  const areaReason = estimate ? null : !photo?.ar ? 'Không có dữ liệu AR (camera thường hoặc ảnh thư viện) nên không ước lượng diện tích.' : !detected ? 'Không khoanh được vết thương nên không ước lượng diện tích.' : 'Chưa đủ dữ liệu khoảng cách hoặc góc chụp quá nghiêng nên không ước lượng diện tích.';
  const qualityWarn = quality.lighting === 'warn' || quality.sharpness === 'warn';
  const qualityText = analyzing ? 'Đang kiểm tra…' : qualityWarn ? 'Cần xem lại' : 'Cần bác sĩ kiểm tra';
  const sourceText = photo ? CAPTURE_PROFILE_LABEL[photo.gate.profile] : '';
  const timeText = photo?.takenAt ? fmtDateTime(photo.takenAt) : 'Không rõ (ảnh thư viện)';
  const refArea = (() => { const r = parsedArea(); return r.ok ? r.value : null; })();
  const verifyOptions = (detected ? (['match', 'mismatch', 'no_result'] as const) : (['no_result'] as const));
  const VERIFY_TEXT: Record<VerificationStatus, string> = { match: 'Phù hợp', mismatch: 'Không phù hợp, cần chỉnh sửa', no_result: 'Không có kết quả để kiểm chứng' };
  const rejectedNotice = <Notice icon="close-circle-outline">Không chấp nhận kết quả tự động. Kết quả này ghi cho dự đoán AI ban đầu; vùng khoanh AI không được dùng làm nhãn. Chỉnh đường viền ngay dưới ảnh, hoặc sau khi lưu ở trang ảnh (Nhãn ảnh).</Notice>;
  // Viền bác sĩ chỉ áp dụng khi kiểm chứng "Không phù hợp" hoặc khi AI không có viền; đổi sang "Phù hợp" thì không lưu viền đã chỉnh.
  const outlineAllowed = !detected || verify === 'mismatch';
  const keptOutline = outlineAllowed && outline ? outline : null;
  const aiHull = detected && photoWound?.hull ? photoWound.hull.map(([x, y]) => [x, y] as Point) : undefined;
  const editorImage = photo ? ({ id: 'anh-tam', uri: photo.uri, capture: { width: photo.width, height: photo.height } } as unknown as WoundImage) : null;
  const openEditor = () => {
    const before = outline;
    if (!outline) {
      const start = aiHull?.length ? simplifyOutline(aiHull) : defaultOutline();
      setOutline({ points: start, source: aiHull?.length ? 'ai_edited' : 'manual', start });
    }
    setEditingOutline({ before }); setError('');
  };
  const cancelEditor = () => { setOutline(editingOutline?.before ?? null); setEditingOutline(null); setError(''); };
  const outlineText = (o: DraftOutline) => `${o.source === 'ai_edited' ? 'Viền AI đã chỉnh' : 'Khoanh thủ công'} · ${o.points.length} điểm`;
  const goTo = (n: string) => { setError(''); setStep(local.indexOf(n)); };

  const body = (() => {
    switch (name) {
      case 'capture':
        return <CaptureCamera key={cameraKey} onCaptured={onCaptured} onCapabilities={setCapabilities} prefer={retakeFrom} />;
      case 'result':
        return <>
          <PhotoWithOutline uri={photo!.uri} width={photo!.width} height={photo!.height} hull={detected ? photoWound!.hull : null} />
          {/* 02/12/2026 (tối ưu 22 màn, màn 09): ảnh là nội dung chính; kết quả là ba dòng tóm tắt không tiêu đề thẻ.
              Diện tích chỉ hiện số khi có ước lượng hợp lệ (AR), ghi rõ AI và chưa kiểm chứng; không có thì "Chưa có số đo". */}
          <Card testID="ket-qua-phan-tich" style={{ paddingVertical: 10, gap: 2 }}>
            <InfoRow label="Vùng vết thương" value={analyzing ? 'Đang phân tích…' : detected ? 'Đã khoanh vùng' : 'Chưa xác định'} />
            <InfoRow label="Diện tích" value={aiArea ? `AI: ${aiArea}` : 'Chưa có số đo'} />
            <InfoRow label="Chất lượng ảnh" value={<Text style={{ color: qualityWarn && !analyzing ? C.amber : C.text, fontWeight: '600' }}>{qualityText}</Text>} />
            {blurry ? <View testID="anh-mo"><Notice tone="red" icon="refresh-outline">Ảnh bị mờ. Chụp lại để tiếp tục.</Notice></View>
              : !analyzing && qualityWarn ? <Notice icon="refresh-outline">{`${quality.warnings[0] || 'Ánh sáng chưa tốt.'} Nên chụp lại.`}</Notice> : null}
            {!analyzing && !detected && !blurry ? <View testID="ai-khong-vien"><Notice tone="gray" icon="information-circle-outline">AI không tìm được đường viền trên ảnh này. Ảnh đủ nét nên vẫn tiếp tục được; bác sĩ khoanh thủ công ở bước Kiểm chứng.</Notice></View> : null}
          </Card>
          <Card style={{ paddingVertical: 4 }}>
            <Disclosure title="Chi tiết kỹ thuật" icon="document-text-outline">
              <View testID="chi-tiet-ky-thuat">
                <InfoRow label="Nguồn ảnh" value={sourceText} />
                <InfoRow label="Thời điểm chụp" value={timeText} />
                {photoWound ? <InfoRow label="Mô-đun nhận diện" value={`${photoWound.modelId} v${photoWound.modelVersion} (bộ dò màu thử nghiệm)`} /> : null}
                {photoWound?.confidence != null ? <InfoRow label="Độ tin cậy" value={String(photoWound.confidence)} /> : null}
                {hit && estimate ? <InfoRow label="Khoảng cách" value={`${Math.round(hit.centerDistanceM * 100)} cm (${HIT_SOURCE_LABEL[hit.centerSource]})`} /> : null}
                <InfoRow label="Ánh sáng" value={quality.lighting === 'warn' ? 'Cần xem lại' : 'Chưa phát hiện vấn đề'} />
                <InfoRow label="Độ nét" value={quality.sharpness === 'warn' ? 'Cần xem lại' : 'Chưa phát hiện vấn đề'} />
                {areaReason ? <Muted>{areaReason}</Muted> : null}
                <Muted>Kiểm tra chất lượng đang thử nghiệm, chưa hiệu chuẩn cho từng loại mô và màu da. Ảnh đạt điều kiện chụp chưa có nghĩa là đạt yêu cầu lâm sàng.</Muted>
              </View>
            </Disclosure>
          </Card>
        </>;
      case 'verify':
        return <>
          {editingOutline && outline && editorImage
            ? <View testID="chinh-vien-kiem-chung" style={{ gap: 8 }}>
              <OutlineEditor image={editorImage} value={outline.points} aiHull={aiHull} onChange={(pts) => setOutline({ ...outline, points: pts })} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button label="Hủy" variant="secondary" icon="close" onPress={cancelEditor} style={{ flex: 1 }} />
                <Button label="Xong chỉnh viền" icon="checkmark" onPress={() => { setEditingOutline(null); setError(''); }} style={{ flex: 1 }} />
              </View>
              <Muted>“Xong chỉnh viền” chỉ hoàn tất việc sửa hình. Đường viền vào nhãn ảnh khi lưu cả lần chụp; ảnh chỉ đủ điều kiện xuất sau khi bác sĩ xác nhận nhãn.</Muted>
            </View>
            : keptOutline && editorImage
            ? <OutlineEditor image={editorImage} value={keptOutline.points} aiHull={aiHull} readOnly />
            : <PhotoWithOutline uri={photo!.uri} width={photo!.width} height={photo!.height} hull={detected ? photoWound!.hull : null} />}
          {!editingOutline && outlineAllowed && (!detected || verify === 'mismatch') ? <View testID="nut-chinh-vien" style={{ gap: 4 }}>
            <Button label={outline ? (detected ? 'Chỉnh tiếp đường viền' : 'Khoanh lại thủ công') : detected ? 'Chỉnh đường viền' : 'Khoanh thủ công'}
              icon={detected ? 'create-outline' : 'shapes-outline'} variant="secondary" onPress={openEditor} />
            {keptOutline ? <View testID="vien-bac-si"><Muted>{`Đường viền bác sĩ: ${outlineText(keptOutline)} (chưa lưu)`}</Muted></View> : null}
          </View> : null}
          <Card testID="kiem-chung">
            <SectionTitle>Vùng khoanh có đúng?</SectionTitle>
            {errors.verify ? <Text accessibilityRole="alert" style={{ color: C.red, fontSize: T.small, fontWeight: '600' }}>{errors.verify}</Text> : null}
            {!detected ? <Muted>Mô-đun không khoanh được vùng vết thương trên ảnh này.</Muted> : null}
            <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
              {verifyOptions.map((v) => <OptionChip key={v} kind="radio" on={verify === v} label={VERIFY_TEXT[v]} onPress={() => setVerify(v)} />)}
            </View>
            {verify === 'mismatch' ? rejectedNotice : null}
          </Card>
          {/* 02/12/2026 (tối ưu 22 màn, màn 10): số AI/AR (chỉ đọc, nền tím) và ô bác sĩ đo tách thành hai phần có nhãn riêng.
              Ô bác sĩ đo luôn bắt đầu trống, không chép số AI; để trống thì lưu là không đo (null), không thành 0. */}
          <Card testID="dien-tich">
            <SectionTitle>Diện tích</SectionTitle>
            <View style={{ backgroundColor: C.violetSoft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 }}>
              <InfoRow label="Tự động (AI/AR)" value={aiArea ?? 'Chưa có số đo tự động'} />
            </View>
            <Field label="Bác sĩ đo (cm²)" optional value={areaText} onChangeText={setAreaText} keyboardType="decimal-pad" placeholder="Để trống nếu không đo" />
            {areaText.trim() ? <>
              <Text style={{ color: C.text, fontWeight: '600' }}>Phương pháp đo</Text>
              <Choices value={method} options={MEASURE_METHODS.map((m) => ({ value: m, label: m }))} onChange={setMethod} />
            </> : null}
          </Card>
        </>;
      case 'assess':
        return <>
          {flow === 'B' && locationDoubt ? <Notice>{`Ứng dụng không đổi vị trí hay mã vết thương ở bước này. Nếu chụp nhầm vết, quay lại chọn đúng vết thương. Nếu vị trí của ${w!.code} ghi sai, lưu xong hãy sửa ở hồ sơ vết thương (Sửa thông tin vết thương).`}</Notice> : null}
          {/* 02/12/2026 (revPWAT): ảnh vừa chụp là ảnh tham chiếu của mọi tiêu chí; số đo chỉ hiện ở tiêu chí Kích thước, không tự chấm. */}
          <AssessmentStep wizard={wizard} value={draft} onChange={setDraft} hasPrevious={hasPrevious} previous={previousOf(prevEval)}
            photo={<ReferencePhoto uri={photo!.uri} caption="Ảnh vừa chụp (chưa lưu)" />}
            measurement={{ referenceAreaCm2: refArea, referenceMethod: refArea !== null ? method || null : null, aiAreaCm2: estimate?.areaCm2 ?? null, aiNote: 'ước lượng AR, chưa kiểm chứng' }} />
        </>;
      case 'patient': {
        const list = myPatients.filter((x) => matchesCode(x, q));
        const newOn = patientChoice?.kind === 'new';
        return <>
          <Card>
            <FieldTitle error={errors.patient}>Chọn hồ sơ bệnh nhân</FieldTitle>
            <Pressable testID="tao-ho-so-moi" accessibilityRole="radio" accessibilityState={{ checked: newOn }} onPress={() => setPatientChoice({ kind: 'new' })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: newOn ? C.primary : C.border, backgroundColor: newOn ? C.primarySoft : C.card }}>
              <Ionicons name={newOn ? 'radio-button-on' : 'radio-button-off'} size={22} color={newOn ? C.primary : C.textSoft} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontWeight: '700' }}>Tạo hồ sơ mới theo mã</Text>
                <Muted>{`Mã cấp khi lưu: ${newCode}. Không nhập họ tên, ngày sinh, điện thoại.`}</Muted>
              </View>
            </Pressable>
            <SearchField label="Tìm hồ sơ có sẵn theo mã" value={q} onChangeText={setQ} placeholder="Ví dụ BN-001" />
          </Card>
          <ListCard>
            {list.map((x) => {
              const on = patientChoice?.kind === 'existing' && patientChoice.id === x.id;
              return <Pressable key={x.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={x.code} onPress={() => setPatientChoice({ kind: 'existing', id: x.id })}
                style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? C.primary : C.textSoft} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', color: C.text }}>{x.code}</Text>
                  <Muted>{`${data.wounds.filter((v) => v.patientId === x.id).length} vết thương`}</Muted>
                </View>
              </Pressable>;
            })}
          </ListCard>
          {list.length === 0 ? <Muted>Không có hồ sơ phù hợp.</Muted> : null}
        </>;
      }
      case 'wound':
        return <>
          <Card testID="vet-thuong-moi">
            <SectionTitle>Vết thương mới</SectionTitle>
            <InfoRow label="Hồ sơ" value={chosenPatient?.code ?? `${newCode} (tạo khi lưu)`} />
            <InfoRow label="Mã vết thương" value={`${newWoundCode} (tự sinh khi lưu)`} />
          </Card>
          <Card><LocationPicker value={loc} onChange={setLoc} error={errors.location} /></Card>
          <Card><CausePicker value={cause} onChange={setCause} error={errors.cause} /></Card>
        </>;
      case 'review': {
        const l = (() => { try { return toLabels(draft, today, { hasPrevious }); } catch { return null; } })();
        const who = flow === 'B' ? patientTitle(p!) : chosenPatient ? chosenPatient.code : newCode;
        const code = flow === 'B' ? p!.code : chosenPatient ? chosenPatient.code : `${newCode} (hồ sơ mới theo mã)`;
        const woundLine = flow === 'B' ? `${w!.code} · ${w!.location}` : `${newWoundCode} (mới) · ${locationProblem(loc) ? 'Chưa chọn vị trí' : locationText(loc as LocationCode)}`;
        return <>
          {/* 02/12/2026 (tối ưu 22 màn, màn 13): ba nhóm, mỗi nhóm có tóm tắt và nút Sửa về đúng bước:
              (1) bệnh nhân và vết thương, (2) kiểm chứng và diện tích, (3) đánh giá. Dữ liệu chưa có ghi rõ "chưa có", số AI ghi "chưa kiểm chứng". */}
          <Card testID="xem-lai" style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              {thumb(72)}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{who !== code ? `${who} · ${code}` : code}</Text>
                <Text style={{ color: C.textBody, fontSize: T.small }}>{woundLine}</Text>
                <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{timeText}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Chip label="Chưa lưu" tone="amber" icon="time-outline" />
              <Text style={{ color: C.textBody, fontSize: T.small }}>{`Lưu vào ${flow === 'B' ? `${w!.code} (vết thương có sẵn)` : `${chosenPatient ? chosenPatient.code : newCode}, vết thương mới ${newWoundCode}`}`}</Text>
            </View>
          </Card>
          <Card testID="tom-tat-kiem-chung" style={{ gap: 2 }}>
            <SectionTitle action="Sửa" actionLabel="Sửa kiểm chứng" onAction={() => goTo('verify')}>Kiểm chứng</SectionTitle>
            <InfoRow label="Vùng khoanh" value={verify ? VERIFY_TEXT[verify] : 'Chưa chọn'} />
            <InfoRow label="Đường viền bác sĩ" value={keptOutline ? outlineText(keptOutline) : 'Chưa chỉnh'} />
            <InfoRow label="Diện tích bác sĩ đo" value={refArea !== null ? `${formatAreaDisplay(refArea)} · ${method}` : 'Không đo'} />
            <InfoRow label="Diện tích AI/AR" value={aiArea ?? 'Chưa có số đo tự động'} />
          </Card>
          {verify === 'mismatch' ? rejectedNotice : null}
          {/* 02/12/2026 (đánh giá từng bước): phần Đánh giá dùng chung màn Xem lại của biểu mẫu (ba nhóm, Sửa về đúng tiêu chí). */}
          <View testID="tom-tat-danh-gia" style={{ gap: 6 }}>
            <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Đánh giá</Text>
            {!l ? <Text accessibilityRole="alert" style={{ color: C.red, fontSize: T.small, fontWeight: '600' }}>Đánh giá chưa đủ mục bắt buộc. Chạm dòng “Chưa chọn” để chọn.</Text> : null}
            <AssessmentReview value={draft} onEdit={(f) => { setError(''); setStep(local.indexOf('assess')); wizard.edit(f); }} />
          </View>
          <Card style={{ paddingVertical: 4 }}>
            <Disclosure title="Xem chi tiết" icon="document-text-outline">
              <View testID="chi-tiet-xem-lai">
                <InfoRow label="Nguồn ảnh" value={sourceText} />
                <InfoRow label="Nhận diện" value={detected ? 'Có vùng khoanh' : 'Không có kết quả'} />
                <InfoRow label="Nguyên nhân" value={flow === 'B' ? causeText(w!.cause) : causeText(cause as never)} />
              </View>
            </Disclosure>
          </Card>
        </>;
      }
    }
    return null;
  })();

  const footer = name === 'capture' ? null : <View style={{ gap: 8 }}>
    {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
    <View style={{ flexDirection: name === 'review' ? 'column-reverse' : 'row', gap: 10 }}>
      {name === 'result' && blurry
        // Ảnh mờ: thao tác chính là chụp lại (ảnh camera) hoặc chọn ảnh khác (ảnh thư viện); Tiếp vẫn hiện nhưng khóa.
        ? <Button label={photo?.imageSource === 'gallery' ? 'Chọn ảnh khác' : 'Chụp lại'} icon={photo?.imageSource === 'gallery' ? 'images-outline' : 'camera-reverse-outline'} disabled={busy} onPress={discardAndRetake} style={{ flex: 1 }} />
        : name === 'result'
        ? <Button label="Chụp lại" icon="camera-reverse-outline" variant="secondary" disabled={busy} onPress={retake} style={{ flexShrink: 0 }} />
        : <Button label="Bước trước" icon="chevron-back" variant="secondary" disabled={busy} onPress={back} style={{ flexShrink: 0 }} />}
      {name === 'review'
        ? <Button label={busy ? 'Đang lưu…' : 'Lưu ảnh và đánh giá'} icon="save-outline" loading={busy} disabled={!capabilities} onPress={() => void save()} />
        : <Button label={name === 'assess' && wizard.fromReview ? 'Xong, về Xem lại' : 'Tiếp'} icon="chevron-forward" variant={blurry && name === 'result' ? 'secondary' : 'primary'} disabled={(analyzing || blurry) && name === 'result'} onPress={next} style={blurry && name === 'result' ? { flexShrink: 0 } : { flex: 1 }} />}
    </View>
  </View>;

  return <Screen scrollRef={scrollRef} footer={footer} header={<Header back title={flow === 'A' ? 'Vết thương mới' : 'Theo dõi vết thương cũ'} />}>
    <FlowProgress steps={steps} current={step + offset} flow={flow} />
    {flow === 'B' && name !== 'review' ? <ClinicalContext compact patient={p!} wound={w!}
      action={name === 'assess' ? <TextLink label="Kiểm tra vị trí" onPress={() => setLocationDoubt(!locationDoubt)} /> : undefined} /> : null}
    {flow === 'B' && name === 'capture' && prevImage ? <View testID="anh-lan-truoc" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <WoundPhoto image={prevImage} style={{ width: 72, height: 72, borderRadius: 10 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.small }}>{`Ảnh lần trước của ${w!.code}`}</Text>
        <Muted>{`Chụp ${fmtDate(prevImage.captureDate)}. Giữ góc và khoảng cách giống lần trước.`}</Muted>
      </View>
    </View> : flow === 'B' && name === 'capture' && prevEval ? <Muted>{`Đánh giá gần nhất: ${fmtDate(prevEval.date)}. Giữ góc và khoảng cách giống lần trước.`}</Muted> : null}
    {body}
  </Screen>;
}

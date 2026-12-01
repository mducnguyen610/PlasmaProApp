import Ionicons from '@expo/vector-icons/Ionicons';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AssessmentForm, CausePicker, FieldTitle, LabelTable, LocationPicker, type CauseDraft } from '@/components/assessment/AssessmentForm';
import { CaptureCamera, type CapturedPhoto } from '@/components/capture/CaptureCamera';
import { FLOW_A_STEPS, FLOW_B_STEPS, FlowProgress } from '@/components/capture/FlowProgress';
import { CaptureQualityCard } from '@/components/CaptureQualityCard';
import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Choices, Field, Header, InfoRow, ListCard, Muted, Notice, Screen, SearchField, SectionTitle } from '@/components/ui';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { WoundOutline } from '@/components/WoundOverlay';
import { getRecognizer, type RecognitionResult } from '@/lib/ai';
import { analyzeImage } from '@/lib/capture/analyzeImage';
import { distanceSource, estimateAreaCm2, HIT_SOURCE_LABEL } from '@/lib/capture/ar';
import { CAPTURE_PROFILE_LABEL } from '@/lib/capture/gate';
import { DEFAULT_ROI, unknownQuality } from '@/lib/capture/quality';
import { discardTempPhoto } from '@/lib/capture/tempPhoto';
import type { CaptureMetadata, CaptureQuality, DeviceCapabilities, Roi } from '@/lib/capture/types';
import { nextPatientCode, nextWoundCode, verificationProblem, VERIFICATION_LABEL } from '@/lib/captureRecord';
import { assessmentProblems, causeProblem, causeText, locationProblem, locationText, toLabels, type AssessmentDraft, type AssessmentField, type LocationCode } from '@/lib/clinicalCatalog';
import { confirm } from '@/lib/dialog';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { MEASURE_METHODS } from '@/lib/measureMethod';
import { formatAreaDisplay, parseArea } from '@/lib/naming';
import { matchesCode } from '@/lib/patientIdentity';
import { todayIso, useLookups, useStore } from '@/lib/store';
import type { VerificationStatus } from '@/lib/types';
import { bar, C } from '@/theme';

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
  const saveLock = useRef(false);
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
      const found = await getRecognizer().recognize(photo.uri).catch(() => null);
      if (cancelled) return;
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
  const hasPrevious = flow === 'B' && data.evaluations.some((e) => e.woundId === w!.id);
  const prevEval = flow === 'B' ? data.evaluations.filter((e) => e.woundId === w!.id).sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date))[0] : undefined;
  const myPatients = data.patients.filter((x) => x.doctorId === me.id && !x.archivedAt);
  const chosenPatient = patientChoice?.kind === 'existing' ? myPatients.find((x) => x.id === patientChoice.id) : undefined;
  const newCode = nextPatientCode(data.patients, data.counters.patient).code;
  const newWoundCode = chosenPatient ? nextWoundCode(data.wounds, chosenPatient.id) : 'VT01';
  const today = todayIso();

  const onCaptured = (shot: CapturedPhoto) => {
    tempUris.current.push(shot.uri, ...(shot.ar?.depth ? [shot.ar.depth.uri, shot.ar.depth.confidenceUri] : []).filter(Boolean) as string[]);
    captureId.current = 'CAP-' + Crypto.randomUUID();
    setAnalyzing(true); setPhotoWound(null); setQuality(unknownQuality()); setVerify(''); setError('');
    setPhoto(shot); setStep(1);
  };
  const retake = () => confirm('Bỏ ảnh vừa chụp?', 'Ảnh này chưa được lưu và sẽ bị xóa. Các lựa chọn đánh giá đã chọn vẫn giữ.', () => {
    const old = photo;
    setPhoto(null); setPhotoWound(null); captureId.current = null; setStep(0); setVerify('');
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
    if (n === 'assess') {
      const out: typeof errors = Object.fromEntries(assessmentProblems(draft, today, { hasPrevious }).map((x) => [x.field, x.message]));
      if (flow === 'A') { const l = locationProblem(loc); if (l) out.location = l; }
      return out;
    }
    if (n === 'patient') return patientChoice ? {} : { patient: 'Chọn hồ sơ có sẵn hoặc tạo hồ sơ mới theo mã.' };
    if (n === 'wound') { const c = causeProblem(cause); return c ? { cause: c } : {}; }
    return {};
  };
  const next = () => {
    if (name === 'result' && analyzing) return;
    const e = stepErrors(name);
    setErrors(e);
    if (Object.keys(e).length) { setError('Còn mục cần chọn ở bước này.'); return; }
    setError(''); setStep(step + 1);
  };
  const back = () => { setError(''); setErrors({}); setStep(Math.max(1, step - 1)); };

  const save = async () => {
    if (saveLock.current || !photo || !capabilities) return;
    for (const n of local) { const e = stepErrors(n); if (Object.keys(e).length) { setErrors(e); setStep(local.indexOf(n)); setError('Còn mục cần chọn.'); return; } }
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
      });
      setSaved(true); allowLeave();
      router.replace({ pathname: '/wounds/[id]', params: { id: r.woundId, moi: r.imageId } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa lưu được. Ảnh và lựa chọn vẫn ở đây để thử lại.');
      saveLock.current = false;
    } finally { setBusy(false); }
  };

  const thumb = photo ? <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
    <View style={{ width: 96, aspectRatio: photo.width / photo.height, maxHeight: 96, backgroundColor: C.text, borderRadius: 10, overflow: 'hidden' }}>
      <Image source={{ uri: photo.uri }} style={{ width: '100%', height: '100%' }} contentFit="contain" />
      {detected ? <WoundOutline hull={photoWound!.hull} color={bar.green} /> : null}
    </View>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ color: C.text, fontWeight: '700' }}>Ảnh chưa lưu</Text>
      <Muted>{`${CAPTURE_PROFILE_LABEL[photo.gate.profile]}${photo.takenAt ? ` · ${fmtDateTime(photo.takenAt)}` : ''}`}</Muted>
    </View>
  </View> : null;

  const aiArea = estimate ? `${formatAreaDisplay(estimate.areaCm2)} (ước lượng AR, chưa kiểm chứng)` : 'Không có';
  const areaReason = estimate ? null : !photo?.ar ? 'Không có dữ liệu AR (camera thường hoặc ảnh thư viện) nên ứng dụng không ước lượng diện tích.' : !detected ? 'Không khoanh được vết thương nên không ước lượng diện tích.' : 'Chưa đủ dữ liệu khoảng cách hoặc góc chụp quá nghiêng nên không ước lượng diện tích.';

  const body = (() => {
    switch (name) {
      case 'capture':
        return <CaptureCamera onCaptured={onCaptured} onCapabilities={setCapabilities} />;
      case 'result':
        return <>
          <View style={{ width: '100%', aspectRatio: photo!.width / photo!.height, backgroundColor: C.text, borderRadius: 18, overflow: 'hidden' }}>
            <Image source={{ uri: photo!.uri }} style={{ width: '100%', height: '100%' }} contentFit="contain" />
            {detected ? <WoundOutline hull={photoWound!.hull} color={bar.green} /> : null}
          </View>
          <Card testID="ket-qua-phan-tich">
            <SectionTitle>Kết quả phân tích</SectionTitle>
            <InfoRow label="Nguồn ảnh" value={CAPTURE_PROFILE_LABEL[photo!.gate.profile]} />
            <InfoRow label="Thời điểm chụp" value={photo!.takenAt ? fmtDateTime(photo!.takenAt) : 'Không rõ (ảnh thư viện)'} />
            <InfoRow label="Nhận diện vùng vết thương" value={analyzing ? 'Đang phân tích…' : detected ? 'Đã khoanh vùng (viền xanh)' : 'Không có kết quả'} />
            <InfoRow label="Mô-đun nhận diện" value={photoWound ? `${photoWound.modelId} v${photoWound.modelVersion} (bộ dò màu thử nghiệm)` : 'Không có'} />
            <InfoRow label="Độ tin cậy" value={photoWound?.confidence != null ? String(photoWound.confidence) : 'Mô-đun không cung cấp'} />
            <InfoRow label="Diện tích AI/AR" value={aiArea} />
            {hit && estimate ? <InfoRow label="Khoảng cách" value={`${Math.round(hit.centerDistanceM * 100)} cm (${HIT_SOURCE_LABEL[hit.centerSource]})`} /> : null}
            {areaReason ? <Muted>{areaReason}</Muted> : null}
            {!analyzing && !detected ? <Notice tone="gray" icon="information-circle-outline">Không có kết quả nhận diện trên ảnh này. Có thể tiếp tục: bước kiểm chứng sẽ ghi “Không có kết quả để kiểm chứng”.</Notice> : null}
          </Card>
          <CaptureQualityCard quality={quality} busy={analyzing} />
          <Muted>Ảnh đạt điều kiện chụp không có nghĩa là đạt yêu cầu lâm sàng. Kết quả trên chưa được kiểm chứng lâm sàng.</Muted>
        </>;
      case 'verify':
        return <>
          {thumb}
          <Card testID="kiem-chung">
            <SectionTitle>Bác sĩ kiểm chứng kết quả</SectionTitle>
            <InfoRow label="Nhận diện" value={detected ? 'Có vùng khoanh' : 'Không có kết quả'} />
            <InfoRow label="Diện tích AI/AR" value={aiArea} />
            <FieldTitle error={errors.verify}>Vùng khoanh và diện tích AI/AR so với nhận định của bác sĩ</FieldTitle>
            <Choices<VerificationStatus> value={verify as VerificationStatus} onChange={setVerify}
              options={(detected ? (['match', 'mismatch', 'no_result'] as const) : (['no_result'] as const)).map((v) => ({ value: v, label: VERIFICATION_LABEL[v] }))} />
            <Field label="Diện tích tham chiếu bác sĩ đo (cm²)" optional value={areaText} onChangeText={setAreaText} keyboardType="decimal-pad" placeholder="Để trống nếu không đo" />
            {areaText.trim() ? <>
              <Text style={{ color: C.text, fontWeight: '600' }}>Phương pháp đo</Text>
              <Choices value={method} options={MEASURE_METHODS.map((m) => ({ value: m, label: m }))} onChange={setMethod} />
            </> : null}
            <Muted>Ô diện tích để trống, không điền sẵn số AI. Số AI và số bác sĩ được lưu riêng.</Muted>
          </Card>
        </>;
      case 'assess':
        return <>
          {thumb}
          {flow === 'A'
            ? <Card><LocationPicker value={loc} onChange={setLoc} error={errors.location} /></Card>
            : <Card testID="vi-tri-ho-so">
              <SectionTitle>Vị trí (theo hồ sơ vết thương)</SectionTitle>
              <InfoRow label={w!.code} value={w!.location} />
              <InfoRow label="Nguyên nhân" value={causeText(w!.cause)} />
              <Button label="Vị trí trên hồ sơ có vẻ không đúng?" variant="ghost" icon="help-circle-outline" onPress={() => setLocationDoubt(true)} />
              {locationDoubt ? <Notice>{`Ứng dụng không đổi vị trí hay mã vết thương ở bước này. Nếu chụp nhầm vết, quay lại chọn đúng vết thương. Nếu vị trí của ${w!.code} ghi sai, lưu xong hãy kiểm tra và sửa ở hồ sơ vết thương.`}</Notice> : null}
            </Card>}
          <Card>
            <AssessmentForm value={draft} onChange={setDraft} errors={errors} hasPrevious={hasPrevious}
              previous={prevEval ? { labels: prevEval.labels, date: prevEval.date, legacySummary: [prevEval.characteristics, prevEval.instructions].filter(Boolean).join(' · ') } : undefined} />
          </Card>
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
            <SearchField label="Tìm hồ sơ có sẵn theo mã" value={q} onChangeText={setQ} placeholder="Ví dụ BN001" />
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
            <InfoRow label="Vị trí (từ bước đánh giá)" value={locationProblem(loc) ? 'Chưa chọn' : locationText(loc as LocationCode)} />
          </Card>
          <Card><CausePicker value={cause} onChange={setCause} error={errors.cause} /></Card>
        </>;
      case 'review': {
        const a = parsedArea();
        const l = (() => { try { return toLabels(draft, today, { hasPrevious }); } catch { return null; } })();
        return <>
          {thumb}
          <Card testID="xem-lai">
            <SectionTitle>Sẽ lưu</SectionTitle>
            <InfoRow label="Hồ sơ" value={flow === 'B' ? p!.code : chosenPatient ? chosenPatient.code : `${newCode} (hồ sơ mới theo mã)`} />
            <InfoRow label="Vết thương" value={flow === 'B' ? `${w!.code} · ${w!.location}` : `${newWoundCode} (mới) · ${locationProblem(loc) ? '' : locationText(loc as LocationCode)}`} />
            <InfoRow label="Nguyên nhân" value={flow === 'B' ? causeText(w!.cause) : causeText(cause as never)} />
            <InfoRow label="Nguồn ảnh" value={CAPTURE_PROFILE_LABEL[photo!.gate.profile]} />
            <InfoRow label="Nhận diện" value={detected ? 'Có vùng khoanh' : 'Không có kết quả'} />
            <InfoRow label="Diện tích AI/AR" value={aiArea} />
            <InfoRow label="Kiểm chứng" value={verify ? VERIFICATION_LABEL[verify] : 'Chưa chọn'} />
            <InfoRow label="Diện tích tham chiếu" value={a.ok && a.value !== null ? `${formatAreaDisplay(a.value)} · ${method}` : 'Không đo'} />
          </Card>
          {l ? <Card><SectionTitle>Nhãn đánh giá</SectionTitle><LabelTable labels={l} /></Card> : null}
          <Muted>{flow === 'A' ? 'Hồ sơ (nếu mới), vết thương, ảnh và đánh giá được tạo cùng lúc khi bấm Lưu.' : `Ảnh và đánh giá lưu vào ${w!.code}; không tạo vết thương mới.`}</Muted>
        </>;
      }
    }
    return null;
  })();

  const footer = name === 'capture' ? (step === 0 && photo === null ? null : null) : <View style={{ gap: 8 }}>
    {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {name === 'result'
        ? <Button label="Chụp lại" icon="camera-reverse-outline" variant="secondary" disabled={busy} onPress={retake} style={{ flex: 1 }} />
        : <Button label="Bước trước" icon="chevron-back" variant="secondary" disabled={busy} onPress={back} style={{ flexShrink: 0 }} />}
      {name === 'review'
        ? <Button label="Lưu" icon="save-outline" loading={busy} disabled={!capabilities} onPress={() => void save()} style={{ flex: 1 }} />
        : <Button label="Tiếp" icon="chevron-forward" disabled={analyzing && name === 'result'} onPress={next} style={{ flex: 1 }} />}
    </View>
  </View>;

  return <Screen footer={footer} header={<Header back title={flow === 'A' ? 'Vết thương mới' : 'Theo dõi vết thương cũ'} />}>
    <FlowProgress steps={steps} current={step + offset} flow={flow} />
    {flow === 'B' ? <ClinicalContext patient={p!} wound={w!} /> : null}
    {flow === 'B' && name === 'capture' && prevEval ? <Muted>{`Đánh giá gần nhất: ${fmtDate(prevEval.date)}. Giữ góc và khoảng cách giống lần trước.`}</Muted> : null}
    {body}
  </Screen>;
}

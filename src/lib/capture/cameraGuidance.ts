// @ts-ignore TS5097: Node test imports.
import { holdProgress, withoutSkew, MAX_GAP, movement, STAMP_TTL, type GuideSample, type StampPreview } from './liveGuidance.ts';
// @ts-ignore TS5097: Node test imports.
import { bandCorrelation, type Edge } from './ghostFrame.ts';
// @ts-ignore TS5097: Node test imports.
import { AR_EVENT_MAX_AGE_MS, RECOMMENDED_MAX_M, tiltCos, type ARTrackingEvent } from './ar.ts';

// @ts-ignore TS5097: Node test imports.
import { estimateOverlap, imageMotion } from './registration.ts';
// @ts-ignore TS5097: Node test imports.
import { relativePose, type PoseAnchor } from './relativePose.ts';

// @ts-ignore TS5097: Node test imports.
import { isWhole, MAX_MEASURE_TILT, requiredStamps, type Mode } from './protocol.ts';

export interface GuidanceInput {
  now: number;
  mode: Mode;
  index?: number;
  allowed: boolean;
  busy: boolean;
  edge: Edge;
  referenceVisible: boolean;
  holding: boolean;
  fallback: boolean;
  anchor?: PoseAnchor | null;
  primaryGrid?: Uint8Array | null;
  referenceGrid: Uint8Array | null;
  guide: (GuideSample & { band?: Uint8Array | null }) | null;
  preview: StampPreview | null;
  tracking: { event: ARTrackingEvent; at: number } | null;
  nearEdge: boolean;
  manualOutline: boolean;
  instruction: string;
}

// Kept separate so the controller can memoize registration across timer and UI updates.
export function registerFrame(
  previous: Uint8Array | null,
  primary: Uint8Array | null,
  current: Uint8Array | null,
  edge: Edge,
) {
  return { overlap: estimateOverlap(previous, current, edge), motion: imageMotion(primary, current) };
}

export function cameraGuidance(input: GuidanceInput, registered?: ReturnType<typeof registerFrame>) {
  const { now, mode, index, edge, allowed, holding, busy, referenceVisible, preview, tracking } = input;
  const sample = input.guide && now >= input.guide.at && now - input.guide.at <= MAX_GAP ? input.guide : null;
  const seen = preview && now >= preview.at && now - preview.at < STAMP_TTL ? preview : null;
  // Trên hai mặt, ít nhất một tem luôn bị nhìn nghiêng nên không coi tem dẹt là lỗi. Độ nghiêng kiểm lại trên ảnh đã chụp.
  const chart = seen && mode === 'planes' ? withoutSkew(seen) : seen;
  const split = mode === 'sections';
  const required = requiredStamps(mode, index);
  const missing = !!chart && chart.count < required;
  const count = chart?.count ?? null;
  const stampStatus = !chart ? 'unknown' : missing ? 'missing' : chart.hint ? 'review' : 'detected';
  const stampHint =
    count === null
      ? 'Kiểm tra tem khi chụp'
      : !count
        ? 'Chưa thấy tem'
        : missing
          ? 'Mới thấy 1/2 tem'
          : `Thấy ${count} tem`;
  const ar =
    tracking && tracking.event.state === 'normal' && now >= tracking.at && now - tracking.at <= AR_EVENT_MAX_AGE_MS
      ? tracking.event
      : null;
  const d = ar?.centerDistanceM;
  const distanceM = d != null && d > 0 && Number.isFinite(d) ? d : null;
  const cos = tiltCos(ar?.cameraForward, ar?.planeNormal);
  const tiltDeg = cos !== null && Number.isFinite(cos) ? (Math.acos(Math.min(1, cos)) * 180) / Math.PI : null;
  const farther = allowed && distanceM !== null && distanceM > RECOMMENDED_MAX_M;
  // Khung xem chỉ có tem khoảng 29 điểm ảnh nên góc đọc được rất thô: chỉ nhắc khi lệch rõ, ảnh đã chụp được kiểm lại chặt hơn.
  const tilts = isWhole(mode) && index === 0 ? (chart?.markers ?? []).flatMap(m => m.tilt ?? []) : [];
  const correction = input.nearEdge
    ? 'Lùi máy để lấy trọn bờ'
    : farther
      ? 'Đưa máy lại gần nếu vẫn lấy đủ bờ'
      : tilts.length && Math.min(...tilts) > MAX_MEASURE_TILT
      ? 'Đưa máy song song với mặt vết'
      : input.manualOutline
        ? 'Chụp rồi khoanh thủ công.'
        : null;
  const move =
    mode !== 'planes' && allowed && !correction && !holding && !busy && (!split || referenceVisible)
      ? movement(split, index ?? 0, edge)
      : null;
  const direction = move ? ({ trái: 'left', phải: 'right', lên: 'up', xuống: 'down' } as const)[move] : null;
  // Orient the scan relative to the screen, not the patient's anatomical side.
  const border = !split ? null : !index ? ['trái','trên','phải','dưới'][edge]
    : index===4 ? ['phải','dưới','trái','trên'][edge] : null;
  const tip = correction ?? (!split ? input.instruction
    : border ? 'Lấy trọn bờ '+border+(index===4?', giữ vùng chung':' và đủ tem')
    : ['Dịch sang phải','Dịch xuống dưới','Dịch sang trái','Dịch lên trên'][edge] + ', giữ vùng chung');
  const warning = sample?.hint || chart?.hint;
  const blocked = !allowed || busy || holding || missing || !!warning;
  const progress = blocked ? 0 : holdProgress(sample, now);
  const stability = !sample
    ? 'unknown'
    : blocked
      ? 'paused'
      : progress === 1
        ? 'steady'
        : progress > 0
          ? 'holding'
          : 'acquiring';
  const message = holding
    ? 'Thả tay để quay lại camera'
    : warning ||
      (missing
        ? 'Lấy rõ cả 4 góc mỗi tem.'
        : input.fallback
          ? 'Không rõ viền. Đang dùng ảnh mờ.'
          : progress === 1
            ? 'Khung hình ổn định'
            : 'Giữ yên khi đã căn khung');
  const comparing = split && referenceVisible && !holding && !busy && !!sample?.band && !!input.referenceGrid;
  const comparingPrimary = !split && mode !== 'planes' && !!index && !busy && !!sample?.band && !!input.primaryGrid;
  const result =
    registered ??
    registerFrame(
      comparing ? input.referenceGrid : null,
      comparingPrimary ? (input.primaryGrid ?? null) : null,
      sample?.band ?? null,
      edge,
    );
  const pose =
    !split && mode !== 'planes' && !busy && index
      ? (relativePose(input.anchor, ar, index) ?? (comparingPrimary ? result.motion : null))
      : null;
  const correlation =
    split && referenceVisible && !holding && sample?.band
      ? bandCorrelation(input.referenceGrid, sample.band, edge)
      : null;
  return {
    mode,
    index,
    direction,
    move,
    tip,
    border,
    correction,
    message,
    warning: warning ?? null,
    progress,
    stability,
    quality: sample?.quality ?? null,
    sampledAt: sample?.at ?? null,
    ar: { distanceM, tiltDeg, farther },
    stamps: {
      required,
      count,
      status: stampStatus,
      missing,
      label: stampHint,
      detectedAt: chart?.at ?? null,
      // Only draw corners that were found after the most recent movement.
      overlay: chart && sample && sample.since <= chart.at ? chart : null,
    },
    pose,
    overlap: comparing ? result.overlap : null,
    bandCorrelation: correlation,
  } as const;
}
export type CameraGuidance = ReturnType<typeof cameraGuidance>;

import {
  holdProgress,
  withoutSkew,
  withoutUneven,
  MAX_GAP,
  movement,
  STAMP_TTL,
  type GuideSample,
  type StampPreview,
} from './liveGuidance.ts';
import { bandCorrelation, type Edge } from './ghostFrame.ts';

import { estimateOverlap, imageMotion } from './registration.ts';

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
  primaryGrid?: Uint8Array | null;
  referenceGrid: Uint8Array | null;
  guide: (GuideSample & { band?: Uint8Array | null }) | null;
  preview: StampPreview | null;
  nearEdge: boolean;
  manualOutline: boolean;
  instruction: string;
  /** Đã đo được góc máy theo phối cảnh. Không dùng thêm độ dẹt của tem, vì độ dẹt đổi theo chỗ tem nằm trong khung. */
  posed?: boolean;
  /** Cảm biến xoay cho biết tay đã yên chưa. null: không có cảm biến, so hai khung hình liền nhau. */
  quiet?: boolean | null;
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
  const { now, mode, index, edge, allowed, holding, busy, referenceVisible, preview } = input;
  const sample = input.guide && now >= input.guide.at && now - input.guide.at <= MAX_GAP ? input.guide : null;
  const seen = preview && now >= preview.at && now - preview.at < STAMP_TTL ? withoutUneven(preview) : null;
  // Trên hai mặt, ít nhất một tem luôn bị nhìn nghiêng nên không coi tem dẹt là lỗi. Độ nghiêng kiểm lại trên ảnh đã chụp.
  // Ảnh nghiêng cố ý cũng vậy: nhắc hướng thẳng lúc đó là trái với góc cần chụp.
  const chart = seen && (mode === 'planes' || input.posed || (isWhole(mode) && !!index)) ? withoutSkew(seen) : seen;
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
  // Khung xem chỉ có tem khoảng 29 điểm ảnh nên góc đọc được rất thô: chỉ nhắc khi lệch rõ, ảnh đã chụp được kiểm lại chặt hơn.
  const tilts = isWhole(mode) && index === 0 && !input.posed ? (chart?.markers ?? []).flatMap((m) => m.tilt ?? []) : [];
  const correction = input.nearEdge
    ? 'Vết thương sát mép. Hãy lùi máy một chút'
    : tilts.length && Math.min(...tilts) > MAX_MEASURE_TILT
      ? 'Máy đang nghiêng. Hãy hướng thẳng vào vết thương'
      : input.manualOutline
        ? 'Chụp rồi khoanh thủ công.'
        : null;
  const move =
    mode !== 'planes' && allowed && !correction && !holding && !busy && (!split || referenceVisible)
      ? movement(split, index ?? 0, edge)
      : null;
  const direction = move ? ({ trái: 'left', phải: 'right', lên: 'up', xuống: 'down' } as const)[move] : null;
  // Orient the scan relative to the screen, not the patient's anatomical side.
  const border = !split
    ? null
    : !index
      ? ['trái', 'trên', 'phải', 'dưới'][edge]
      : index === 4
        ? ['phải', 'dưới', 'trái', 'trên'][edge]
        : null;
  const tip =
    correction ??
    (!split
      ? input.instruction
      : border
        ? 'Lấy trọn bờ ' + border + (index === 4 ? ', giữ vùng chung' : ' và đủ tem')
        : ['Dịch sang phải', 'Dịch xuống dưới', 'Dịch sang trái', 'Dịch lên trên'][edge] + ', giữ vùng chung');
  const warning = sample?.hint || chart?.hint;
  const blocked = !allowed || busy || holding || missing || !!warning;
  // Cầm tay thì hai khung cách nhau cả giây gần như không bao giờ trùng nhau, nên có cảm biến thì tin cảm biến.
  const progress = blocked || !sample ? 0 : input.quiet == null ? holdProgress(sample, now) : Number(input.quiet);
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
  const pose = comparingPrimary ? result.motion : null;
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
    stamps: {
      required,
      count,
      status: stampStatus,
      missing,
      lost: chart?.lost ?? null,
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

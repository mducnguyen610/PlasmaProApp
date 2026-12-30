import type { CaptureQuality, QualityMetrics, Roi } from './types';

export const DEFAULT_ROI: Roi = { x: 0.15, y: 0.15, width: 0.7, height: 0.7 };
// Exploratory, non-blocking image checks, NOT calibrated for wound tissue or skin tones.
// Never return "pass" from these heuristics or enable a physical measurement.
export const PREVIEW_PROFILE = {
  id: 'image-preview-experimental-v1',
  darkCutoff: 25,
  clipCutoff: 248,
  darkFraction: 0.6,
  clippedFraction: 0.2,
  lowDetailVariance: 25,
} as const;
/** Độ sáng trung bình dưới mức này là ảnh quá tối, thang 0–255. */
export const DARK_LUMA = 55;
/**
 * Ảnh tối giảm độ tương phản nên phép đo độ nét giảm theo bình phương độ sáng, dù ảnh vẫn nét. Bù lại phần đó để ảnh tối
 * không bị coi là ảnh mờ. Bù tối đa 3 lần: tối hơn nữa thì phần còn lại chủ yếu là nhiễu.
 */
export const detailVariance = (m: Pick<QualityMetrics, 'meanLuma' | 'laplacianVariance'>) =>
  m.laplacianVariance * Math.min(3, Math.max(1, DARK_LUMA / Math.max(1, m.meanLuma))) ** 2;
export function validRoi(roi: Roi) {
  return (
    [roi.x, roi.y, roi.width, roi.height].every(Number.isFinite) &&
    roi.x >= 0 &&
    roi.y >= 0 &&
    roi.width > 0 &&
    roi.height > 0 &&
    roi.x + roi.width <= 1.000001 &&
    roi.y + roi.height <= 1.000001
  );
}
export function unknownQuality(reason = 'Chưa phân tích được ảnh. Hãy kiểm tra ảnh bằng mắt.'): CaptureQuality {
  return {
    profileId: PREVIEW_PROFILE.id,
    profileValidated: false,
    lighting: 'unknown',
    sharpness: 'unknown',
    reflection: 'unknown',
    movement: 'unknown',
    metrics: null,
    warnings: [reason],
  };
}
export function evaluatePixels(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  roi: Roi,
): CaptureQuality {
  if (!validRoi(roi) || width < 4 || height < 4 || data.length !== width * height * 4) return unknownQuality();
  return regionQuality(luminance(data, width, height), width, height, roi);
}

function luminance(data: Uint8Array | Uint8ClampedArray, width: number, height: number) {
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++)
    gray[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2];
  return gray;
}

// Chưa chọn điểm thì cần ít nhất một vùng đạt. Giải mã ảnh và tính độ sáng từng pixel một lần.
export type CheckedQuality = CaptureQuality & { checkedRoi?: Roi; previewGrid?: number[] };

// So sánh bố cục toàn khung, chỉ nhắc xem lại. Không dùng để đánh giá độ phủ.
function grid(gray: Float32Array, width: number, height: number) {
  const sums = Array<number>(256).fill(0),
    counts = sums.slice();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const cell = Math.floor((y * 16) / height) * 16 + Math.floor((x * 16) / width);
      sums[cell] += gray[y * width + x];
      counts[cell]++;
    }
  return sums.map((sum, i) => Math.round(sum / Math.max(1, counts[i])));
}

export function similarPreview(a?: number[], b?: number[]) {
  if (a?.length !== 256 || b?.length !== 256) return false;
  // Ngưỡng thử nghiệm theo sai khác bình phương trung bình trên thang xám 8 bit.
  return a.reduce((sum, x, i) => sum + (x - b[i]) ** 2, 0) / 256 <= 16;
}
export function evaluateCandidates(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  roi: Roi,
  alternatives: Roi[],
): CheckedQuality {
  if (!validRoi(roi)) return unknownQuality();
  if (width < 4 || height < 4 || data.length !== width * height * 4) return unknownQuality();
  const gray = luminance(data, width, height);
  const first = regionQuality(gray, width, height, roi);
  let best: CheckedQuality = first;
  for (const candidate of alternatives) {
    if (best.metrics && best.sharpness !== 'warn' && best.lighting !== 'warn') break;
    const q = regionQuality(gray, width, height, candidate);
    if (q.metrics && q.sharpness !== 'warn' && (!best.metrics || best.sharpness === 'warn' || q.lighting !== 'warn')) {
      best = { ...q, checkedRoi: candidate };
    }
  }
  return { ...best, previewGrid: grid(gray, width, height) };
}

function regionQuality(gray: Float32Array, width: number, height: number, roi: Roi): CaptureQuality {
  if (!validRoi(roi)) return unknownQuality();
  const left = Math.max(1, Math.floor(roi.x * width)),
    top = Math.max(1, Math.floor(roi.y * height));
  const right = Math.min(width - 1, Math.ceil((roi.x + roi.width) * width)),
    bottom = Math.min(height - 1, Math.ceil((roi.y + roi.height) * height));
  let count = 0,
    sum = 0,
    dark = 0,
    clipped = 0,
    lap = 0,
    lap2 = 0;
  for (let y = top; y < bottom; y++)
    for (let x = left; x < right; x++) {
      const i = y * width + x,
        g = gray[i];
      count++;
      sum += g;
      dark += Number(g < PREVIEW_PROFILE.darkCutoff);
      clipped += Number(g > PREVIEW_PROFILE.clipCutoff);
      const v = gray[i - 1] + gray[i + 1] + gray[i - width] + gray[i + width] - 4 * g;
      lap += v;
      lap2 += v * v;
    }
  if (count < 16) return unknownQuality();
  const metrics: QualityMetrics = {
    meanLuma: sum / count,
    darkFraction: dark / count,
    clippedFraction: clipped / count,
    laplacianVariance: Math.max(0, lap2 / count - (lap / count) ** 2),
    samples: count,
  };
  const warnings: string[] = [];
  if (metrics.darkFraction > PREVIEW_PROFILE.darkFraction)
    warnings.push('Vùng chọn có thể thiếu sáng. Hãy bổ sung ánh sáng.');
  if (metrics.clippedFraction > PREVIEW_PROFILE.clippedFraction)
    warnings.push('Vùng chọn có nhiều điểm quá sáng. Kiểm tra chói và chi tiết bị mất.');
  const lowDetail = detailVariance(metrics) < PREVIEW_PROFILE.lowDetailVariance;
  if (lowDetail) warnings.push('Vùng chọn ít chi tiết hoặc chưa rõ nét. Phóng to để kiểm tra.');
  return {
    profileId: PREVIEW_PROFILE.id,
    profileValidated: false,
    lighting:
      metrics.darkFraction > PREVIEW_PROFILE.darkFraction || metrics.clippedFraction > PREVIEW_PROFILE.clippedFraction
        ? 'warn'
        : 'unknown',
    sharpness: lowDetail ? 'warn' : 'unknown',
    reflection: 'unknown',
    movement: 'unknown',
    metrics,
    warnings,
  };
}
export interface MeasurementEvidence {
  featureEnabled: boolean;
  validatedProfile: boolean;
  qualityAccepted: boolean;
  maskReviewed: boolean;
  trackingValid: boolean;
  geometryMatchesRoi: boolean;
  metricScaleAvailable: boolean;
  alignmentValid: boolean;
  geometryAcceptable: boolean;
  scopeSupported: boolean;
  source: 'gallery' | 'live_ar_camera';
  sessionId: string | null;
  imageFrameId: string | null;
  geometryFrameId: string | null;
}
export function measurementAllowed(e: MeasurementEvidence) {
  return (
    e.source === 'live_ar_camera' &&
    !!e.sessionId &&
    !!e.imageFrameId &&
    e.imageFrameId === e.geometryFrameId &&
    e.featureEnabled &&
    e.validatedProfile &&
    e.qualityAccepted &&
    e.maskReviewed &&
    e.trackingValid &&
    e.geometryMatchesRoi &&
    e.metricScaleAvailable &&
    e.alignmentValid &&
    e.geometryAcceptable &&
    e.scopeSupported
  );
}

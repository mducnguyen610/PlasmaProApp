import type { CaptureQuality, QualityMetrics, Roi } from './types';

export const DEFAULT_ROI: Roi = { x: 0.15, y: 0.15, width: 0.7, height: 0.7 };
// Exploratory, non-blocking image checks, NOT calibrated for wound tissue or skin tones.
// Never return "pass" from these heuristics or enable a physical measurement.
export const PREVIEW_PROFILE = {
  id: 'image-preview-experimental-v2',
  darkCutoff: 25,
  clipCutoff: 248,
  darkFraction: 0.6,
  clippedFraction: 0.2,
  lowDetailVariance: 25,
  lowDetailRatio: 0.19,
} as const;
/** Độ sáng trung bình dưới mức này là ảnh quá tối, thang 0–255. */
export const DARK_LUMA = 55;
/**
 * Ảnh tối giảm độ tương phản nên phép đo độ nét giảm theo bình phương độ sáng, dù ảnh vẫn nét. Bù lại phần đó để ảnh tối
 * không bị coi là ảnh mờ. Bù tối đa 3 lần: tối hơn nữa thì phần còn lại chủ yếu là nhiễu.
 */
export const detailVariance = (m: Pick<QualityMetrics, 'meanLuma' | 'laplacianVariance'>) =>
  m.laplacianVariance * Math.min(3, Math.max(1, DARK_LUMA / Math.max(1, m.meanLuma))) ** 2;
// Khe đen trên tem sâu ít nhất 0,9 ở ảnh nét. Ngưỡng chọn trên ảnh giả lập, chưa hiệu chuẩn trên điện thoại.
const BLURRED_SEAM = 0.65;
const SOFT_SEAM = 0.75;
/** Ô trắng của tem dưới mức này là ảnh quá tối, cùng mức báo đỏ của khung xem. */
const DARK_STAMP = 100;
export interface StampCheck {
  /** Độ sâu khe đen, 0–1. null: không đo được. */
  depth: number | null;
  /** Độ sâu khe suy từ độ nét của cạnh, không bị lóa làm thấp đi. */
  edge?: number | null;
  /** Độ sáng ô trắng trên ảnh gốc, 0–255. */
  white: number;
}

/**
 * Thêm kết quả đọc trên tem. 'fail' chỉ khi mọi tem đều nhòe, là lý do duy nhất đủ chắc để không nhận ảnh có tem.
 * 'warn' là lời nhắc: vết có thể lệch nét, hoặc vết trơn nên ít chi tiết.
 */
export function withStamps<Q extends CaptureQuality>(q: Q, stamps: StampCheck[]): Q {
  const best = (values: (number | null | undefined)[]) => {
    const known = values.filter((d) => d != null);
    return known.length ? Math.max(...known) : null;
  };
  const seam = best(stamps.map((s) => s.depth)),
    edge = best(stamps.map((s) => s.edge));
  // Khe nhạt mà cạnh vẫn nét là tem bị lóa, không phải ảnh nhòe. Khi không lóa, edge chặt hơn seam nên không cứu ảnh nhòe.
  const depth = seam !== null && edge !== null ? Math.max(seam, edge) : seam;
  const glare = seam !== null && seam < SOFT_SEAM && depth! >= SOFT_SEAM;
  const dark = stamps.length > 0 && Math.max(...stamps.map((s) => s.white)) < DARK_STAMP;
  const blurred = depth !== null && depth < BLURRED_SEAM,
    // Khe còn đậm nhưng cạnh đã nhòe (ảnh rung nhẹ) thì nhắc, không bắt chụp lại.
    soft = depth !== null && (depth < SOFT_SEAM || (edge !== null && edge < BLURRED_SEAM));
  if (!q.metrics || (!dark && !soft && !glare)) return q;
  return {
    ...q,
    lighting: dark || glare ? 'warn' : q.lighting,
    sharpness: blurred ? 'fail' : soft ? 'warn' : q.sharpness,
    warnings: [
      ...q.warnings,
      ...(dark ? ['Ảnh bị tối. Hãy bổ sung ánh sáng.'] : []),
      ...(glare ? ['Tem bị lóa đèn nên màu đọc trên tem có thể lệch. Đổi góc đèn nếu chụp lại.'] : []),
      ...(soft ? ['Tem chưa rõ nét. Phóng to để kiểm tra.'] : []),
    ],
  };
}

/** Thu nhỏ bằng trung bình vùng, để dùng lại ảnh đã giải mã khi đọc tem. */
export function shrink(image: { data: Uint8Array | Uint8ClampedArray; width: number; height: number }, width: number) {
  if (image.width <= width) return image;
  const height = Math.max(4, Math.round((image.height * width) / image.width));
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const top = Math.floor((y * image.height) / height),
      bottom = Math.max(top + 1, Math.floor(((y + 1) * image.height) / height));
    for (let x = 0; x < width; x++) {
      const left = Math.floor((x * image.width) / width),
        right = Math.max(left + 1, Math.floor(((x + 1) * image.width) / width));
      let r = 0,
        g = 0,
        b = 0;
      for (let v = top; v < bottom; v++)
        for (let u = left; u < right; u++) {
          const j = 4 * (v * image.width + u);
          r += image.data[j];
          g += image.data[j + 1];
          b += image.data[j + 2];
        }
      const n = (bottom - top) * (right - left),
        k = 4 * (y * width + x);
      data[k] = Math.round(r / n);
      data[k + 1] = Math.round(g / n);
      data[k + 2] = Math.round(b / n);
      data[k + 3] = 255;
    }
  }
  return { data, width, height };
}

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

/** Phương sai Laplace trên lưới ô size × size trong vùng. null: vùng quá nhỏ. */
function blockDetail(gray: Float32Array, width: number, box: [number, number, number, number], size: number) {
  const [left, top, right, bottom] = box;
  const w = Math.floor((right - left) / size),
    h = Math.floor((bottom - top) / size);
  if (Math.min(w, h) < 6) return null;
  const blocks = new Float32Array(w * h);
  for (let y = 0; y < h * size; y++)
    for (let x = 0; x < w * size; x++)
      blocks[Math.floor(y / size) * w + Math.floor(x / size)] += gray[(top + y) * width + left + x] / (size * size);
  let sum = 0,
    squares = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = blocks[i - 1] + blocks[i + 1] + blocks[i - w] + blocks[i + w] - 4 * blocks[i];
      sum += v;
      squares += v * v;
    }
  const n = (w - 2) * (h - 2);
  return squares / n - (sum / n) ** 2;
}

/**
 * Tỷ lệ chi tiết nhỏ trên chi tiết lớn. Ảnh mờ mất chi tiết nhỏ trước, còn da sẫm hay ảnh tối giảm cả hai như nhau,
 * nên tỷ lệ này ít lệch theo màu da hơn số đo chi tiết đơn thuần.
 */
function detailRatio(gray: Float32Array, width: number, box: [number, number, number, number]) {
  const fine = blockDetail(gray, width, box, 2),
    coarse = blockDetail(gray, width, box, 4);
  // Gần như đen hoặc phẳng thì chỉ còn sai số làm tròn, tỷ lệ không có nghĩa.
  return fine === null || coarse === null || coarse < 1 ? null : fine / coarse;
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
  // Phải thiếu chi tiết theo cả hai cách. Vùng quá nhỏ để tính tỷ lệ thì chỉ dùng cách đầu.
  const lowDetail =
    detailVariance(metrics) < PREVIEW_PROFILE.lowDetailVariance &&
    (detailRatio(gray, width, [left, top, right, bottom]) ?? 0) < PREVIEW_PROFILE.lowDetailRatio;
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

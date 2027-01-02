import type { CaptureMetadata, Framing } from './types';
import type { Point, Segment } from '../images/photoMarks';
import {
  orderCorners,
  buildStampCalibration,
  FIXED_STAMP,
  polygonCm2ByStamp,
  quadProblem,
  segmentCmByStamp,
  type StampCalibration,
  type Quad,
} from '../measure/stampCalibration.ts';

export const ANGLES = ['Chính diện', 'Từ trái', 'Từ phải', 'Từ trên', 'Từ dưới'] as const;
export type Mode = Framing['mode'];
/** Các chế độ có ảnh thấy trọn vết trên một mặt phẳng, đo được diện tích toàn vết từ một ảnh. */
export const isWhole = (mode: Mode) => mode === 'standard' || mode === 'large';

/**
 * Thứ tự chụp toàn vết, theo vị trí trong ANGLES. Ảnh chính diện dùng để đo và gán nhãn nên chụp đầu tiên, lúc tay chưa mỏi;
 * bốn ảnh nghiêng đo và đối chiếu góc theo ảnh đó. Từ 26/12/2026 đến 02/01/2027 ảnh chính diện ở vị trí 3.
 */
export const SHOT_ORDER = [0, 1, 2, 3, 4] as const;

/**
 * Góc chụp của từng vị trí trong bộ: ảnh đã chụp giữ góc của nó, các vị trí còn trống lấy góc chưa có theo SHOT_ORDER.
 * Bộ ảnh trước 26/12/2026 không ghi view: góc là vị trí trong bộ (chính diện trước).
 */
export function shotViews(mode: Mode, taken: (Pick<Framing, 'view'> | undefined)[]): number[] {
  if (!isWhole(mode)) return [0, 1, 2, 3, 4];
  const seen = taken.map((f, i) => f?.view ?? i);
  return [...seen, ...SHOT_ORDER.filter((v) => !seen.includes(v))].slice(0, ANGLES.length);
}
/** Vị trí ảnh chính diện trong bộ, -1 khi chưa chụp. */
export const frontIndex = (photos: { framing?: Pick<Framing, 'view'> }[]) =>
  photos.findIndex((c, i) => (c.framing?.view ?? i) === 0);

/** Bộ ảnh hai mặt: 1 ảnh toàn cảnh, mỗi mặt 1 ảnh vuông góc để đo và 1 ảnh nghiêng để xem bờ. */
export const PLANE_VIEWS = ['Toàn cảnh', 'Mặt 1', 'Mặt 2', 'Mặt 1 nghiêng', 'Mặt 2 nghiêng'] as const;
/** Vị trí trong bộ của ảnh dùng để đo mặt 1 và mặt 2. */
export const FACE_SHOTS = [1, 2] as const;

/** Số tem tối thiểu của một ảnh. view: vị trí trong bộ, chỉ có nghĩa với planes. */
export const requiredStamps = (mode: Mode, view = 0) =>
  mode === 'standard' || (mode === 'planes' && view > 0) ? 1 : 2;

/** Tên ảnh theo góc chụp (toàn vết: shotViews) hoặc vị trí trong bộ (từng phần, hai mặt), dùng cho tiêu đề, dải ô và nhãn trợ năng. */
export const shotName = (mode: Mode, index: number): string =>
  mode === 'sections' ? `Phần ${index + 1}` : mode === 'planes' ? PLANE_VIEWS[index] : ANGLES[index];

export const MODE_NAME: Record<Mode, string> = {
  standard: 'Vừa khung',
  large: 'Vết lớn',
  sections: 'Từng phần',
  planes: 'Hai mặt',
};

/** Dùng chung quy tắc từng ảnh cho bài học, trợ giúp và bước chọn cách chụp. */
export const stampRule = {
  standard: `Mỗi ảnh cần thấy trọn vết thương và ít nhất ${requiredStamps('standard')} tem rõ.`,
  large: `Mỗi ảnh cần thấy trọn vết thương và ít nhất ${requiredStamps('large')} tem ở hai phía đối diện.`,
  sections: `Mỗi ảnh cần thấy ít nhất ${requiredStamps('sections')} tem riêng biệt.`,
  planes: 'Dán ít nhất 1 tem trên mỗi mặt. Ảnh toàn cảnh cần thấy tem của cả hai mặt.',
} as const;

/**
 * Đổi góc chụp là một động tác: máy đi vòng sang một bên, ống kính vẫn hướng vào vết. Chỉ dịch thẳng thì góc không đổi,
 * chỉ nghiêng tại chỗ thì vết ra khỏi khung. Từ "dịch" chỉ dùng khi chụp từng phần, lúc máy giữ song song với da.
 */
export const ORBIT_TEXT = {
  trái: 'Đưa máy sang trái, hướng vào vết',
  phải: 'Đưa máy sang phải, hướng vào vết',
  lên: 'Đưa máy lên trên, hướng vào vết',
  xuống: 'Đưa máy xuống dưới, hướng vào vết',
} as const;

export function shotInstruction(mode: Framing['mode'], index: number) {
  if (mode === 'planes')
    return {
      title: PLANE_VIEWS[index],
      detail: [
        'Lấy cả hai mặt và hai tem',
        'Hướng thẳng vào mặt 1',
        'Hướng thẳng vào mặt 2',
        'Nghiêng nhẹ máy ở mặt 1',
        'Nghiêng nhẹ máy ở mặt 2',
      ][index],
    };
  if (mode !== 'sections')
    return {
      title: ANGLES[index],
      detail: ['Lấy trọn bờ vết thương', ORBIT_TEXT.trái, ORBIT_TEXT.phải, ORBIT_TEXT.lên, ORBIT_TEXT.xuống][index],
    };
  const part = [
    'Lấy bờ đầu',
    'Dịch máy, giữ vùng chung',
    'Tiếp tục giữ vùng chung',
    'Chụp tiếp, giữ vùng chung',
    'Lấy bờ cuối và vùng chung',
  ][index];
  return { title: `Phần ${index + 1}/5`, detail: `${part} · Đủ tem` };
}

export function distinct(a: Point[], b: Point[]) {
  // Hai đa giác lồi tách biệt khi tồn tại một trục phân cách.
  return [a, b].some((q) =>
    q.some(([x, y], i) => {
      const [u, v] = q[(i + 1) % q.length];
      const dot = ([s, t]: Point) => s * (v - y) - t * (u - x);
      return Math.max(...a.map(dot)) < Math.min(...b.map(dot)) || Math.max(...b.map(dot)) < Math.min(...a.map(dot));
    }),
  );
}

export function framingProblem(f: Framing | undefined, w: number, h: number) {
  if (
    !f ||
    !Object.hasOwn(MODE_NAME, f.mode) ||
    f.whole !== isWhole(f.mode) ||
    ((f.mode === 'planes' || (f.whole && f.view !== undefined)) &&
      !(Number.isInteger(f.view) && f.view! >= 0 && f.view! < PLANE_VIEWS.length))
  )
    return 'Kiểm tra lại chế độ chụp và phạm vi ảnh.';
  if (!Array.isArray(f.stamps) || f.stamps.length < requiredStamps(f.mode, f.view))
    return f.mode === 'sections'
      ? 'Mỗi phần cần thấy rõ ít nhất 2 tem.'
      : f.mode === 'planes'
        ? f.view
          ? 'Ảnh từng mặt cần thấy rõ tem của mặt đó.'
          : 'Ảnh toàn cảnh cần thấy tem của cả hai mặt.'
        : f.mode === 'large'
          ? 'Vết lớn cần thấy trọn vết thương và ít nhất 2 tem.'
          : 'Cần thấy trọn vết thương và đủ tem.';
  for (const [i, q] of f.stamps.entries()) {
    const error = quadProblem(q, w, h);
    if (error) return error;
    if (f.stamps.slice(0, i).some((p) => !distinct(p, q))) return 'Hai tem trùng nhau. Kiểm tra lại vị trí.';
  }
  return null;
}

export function quickFrame(c: CaptureMetadata, mode: Mode, candidates: Quad[], view?: number): Framing | null {
  const q = c.quality;
  if (
    candidates.length < requiredStamps(mode, view) ||
    c.imageSource !== 'live_camera' ||
    !q.metrics ||
    q.sharpness === 'fail'
  )
    return null;
  const frame: Framing = {
    mode,
    whole: isWhole(mode),
    stamps: candidates.map((p) => orderCorners(p, c.width, c.height)),
    ...(mode === 'planes' ? { view: view ?? 0 } : isWhole(mode) && view !== undefined ? { view } : {}),
  };
  return framingProblem(frame, c.width, c.height) ? null : frame;
}

// Chỉ nhắc bác sĩ đối chiếu. Tương quan giữa hai lưới ảnh không chứng minh độ phủ.
export function checkOverlap(a?: number[], b?: number[]) {
  if (a?.length !== 256 || b?.length !== 256) return false;
  let informative = false;
  for (let dy = -12; dy <= 12; dy++)
    for (let dx = -12; dx <= 12; dx++) {
      const n = (16 - Math.abs(dx)) * (16 - Math.abs(dy));
      if (n < 64) continue;
      let x = 0,
        y = 0,
        xx = 0,
        yy = 0,
        xy = 0;
      for (let row = Math.max(0, -dy); row < Math.min(16, 16 - dy); row++)
        for (let col = Math.max(0, -dx); col < Math.min(16, 16 - dx); col++) {
          const u = a[16 * row + col],
            v = b[16 * (row + dy) + col + dx];
          x += u;
          y += v;
          xx += u * u;
          yy += v * v;
          xy += u * v;
        }
      const vx = xx - (x * x) / n,
        vy = yy - (y * y) / n;
      if (Math.min(vx, vy) < n * 100) continue;
      informative = true;
      if (xy - (x * y) / n >= 0.7 * Math.sqrt(vx * vy)) return false;
    }
  return informative;
}

export function nearEdge(b: NonNullable<CaptureMetadata['wound']>['box']) {
  return Math.min(b.x, b.y, 1 - b.x - b.width, 1 - b.y - b.height) < 0.02;
}

const DEG = 180 / Math.PI;
/** Hai trục của tem theo điểm ảnh, chia cho chiều cao ảnh. ratio: rộng chia cao. */
const stampAxes = (q: Quad, ratio: number) => [
  [(q[1][0] - q[0][0] + q[2][0] - q[3][0]) * ratio, q[1][1] - q[0][1] + q[2][1] - q[3][1]],
  [(q[3][0] - q[0][0] + q[2][0] - q[1][0]) * ratio, q[3][1] - q[0][1] + q[2][1] - q[1][1]],
];
/** Góc nghiêng từ phép biến đổi [[a, b], [c, d]]: tỷ số hai giá trị kỳ dị là cos góc nghiêng. */
const flattening = (a: number, b: number, c: number, d: number) => {
  const sum = Math.hypot(a + d, c - b),
    diff = Math.hypot(a - d, b + c);
  return Math.acos(Math.min(1, Math.abs(sum - diff) / (sum + diff))) * DEG;
};

/** Góc (độ) giữa ống kính và phương vuông góc với mặt tem, suy từ độ dẹt của tem vuông. Bỏ qua phối cảnh nên chỉ dùng để nhắc và chọn tem. */
export function stampTilt(q: Quad, width: number, height: number) {
  const [[a, c], [b, d]] = stampAxes(q, width / height);
  return flattening(a, b, c, d);
}
/** Trên mức này, ảnh dùng để đo được nhắc chụp lại. Sai số đã hiệu chỉnh chỉ được kiểm đến 15 đến 20° (Foltynski 2018). */
export const MAX_MEASURE_TILT = 20;
/** Ảnh chính diện của toàn vết: trên mức này thì nhắc chụp lại. Không hiệu chỉnh góc, diện tích lệch 3,8% ở 15° (Foltynski 2018). */
export const MAX_FRONT_TILT = 15;
/** Hai tem trong một ảnh nghiêng khác nhau quá mức này thì coi như không cùng mặt phẳng. */
export const PLANE_GAP = 15;

/** Tem nằm trên mặt đang đo là tem ít bị dẹt nhất trong ảnh chụp thẳng vào mặt đó. */
export const faceStamp = (f: Framing, width: number, height: number) =>
  f.stamps.reduce(
    (best, q, i) => (stampTilt(q, width, height) < stampTilt(f.stamps[best], width, height) ? i : best),
    0,
  );

/** Hai tem nằm trên hai mặt khác nhau trong ảnh chính diện. Hai mặt nghiêng đều nhau thì không phân biệt được. */
export function splitPlanes(f: Framing, width: number, height: number) {
  const tilts = f.stamps.map((q) => stampTilt(q, width, height));
  return (
    tilts.length > 1 && Math.max(...tilts) > MAX_MEASURE_TILT && Math.max(...tilts) - Math.min(...tilts) > PLANE_GAP
  );
}

/** Có ít nhất một cặp tem nằm ở hai phía của tâm vết. */
export function stampsAround(stamps: Quad[], center: Point, width: number, height: number) {
  const rays = stamps.map((q) =>
    [0, 1].map((k) => (q.reduce((sum, p) => sum + p[k], 0) / 4 - center[k]) * (k ? height : width)),
  );
  return rays.some((a, i) => rays.slice(i + 1).some((b) => a[0] * b[0] + a[1] * b[1] < 0));
}

/**
 * Góc nghiêng thêm (độ) so với ảnh chính diện, suy từ độ dẹt của tem giữa hai ảnh.
 * Xoay máy quanh trục ống kính, lùi máy hoặc dịch ngang không làm tem dẹt nên không được tính là đổi góc.
 * Không phân biệt được nghiêng trái với nghiêng phải, vì vậy chỉ so với ảnh chính diện.
 */
export function tiltFromFrontal(front: Framing | undefined, other: Framing | undefined, ratio = 1): number | null {
  const axes = (q: Quad) => stampAxes(q, ratio);
  const tilt = (a: Quad, b: Quad) => {
    const [[p, q], [r, s]] = axes(a),
      [[t, u], [v, w]] = axes(b),
      d = p * s - q * r;
    if (!d) return NaN;
    // Phép biến đổi từ tem ảnh đầu sang tem ảnh sau.
    return flattening((t * s - v * q) / d, (v * p - t * r) / d, (u * s - w * q) / d, (w * p - u * r) / d);
  };
  if (!front?.stamps.length || !other?.stamps.length) return null;
  const angles = other.stamps.map((b) => Math.min(...front.stamps.map((a) => tilt(a, b))));
  const angle = Math.max(...angles);
  return Number.isFinite(angle) ? angle : null;
}
/** Dưới mức này coi như chưa đổi góc. Chọn trên ảnh mô phỏng để không nhắc nhầm khi đã nghiêng từ 15°. Chỉ dùng để nhắc. */
export const MIN_VIEW_TILT = 11;
export const sameView = (front: Framing | undefined, other: Framing | undefined, ratio = 1) =>
  (tiltFromFrontal(front, other, ratio) ?? 90) < MIN_VIEW_TILT;

// Prefer a clean frontal view. Rank alternatives only if that view has a warning.
export function suggestedPhoto(
  photos: CaptureMetadata[],
  front: CaptureMetadata | undefined = photos[frontIndex(photos)],
) {
  if (!front?.framing?.whole) return;
  const eligible = photos.filter(
    (c) =>
      c.framing?.whole &&
      !c.referenceOnly &&
      c.wound &&
      !nearEdge(c.wound.box) &&
      !framingProblem(c.framing, c.width, c.height) &&
      c.quality.metrics &&
      !qualityWarning(c),
  );
  if (eligible.includes(front)) return front;
  return eligible.sort((a, b) => b.quality.metrics!.laplacianVariance - a.quality.metrics!.laplacianVariance)[0];
}

function qualityWarning(c: CaptureMetadata) {
  return (
    !!c.quality.warnings.length ||
    [c.quality.lighting, c.quality.reflection, c.quality.movement, c.quality.sharpness].some(
      (s) => s === 'warn' || s === 'fail',
    )
  );
}

export function alternativePhoto(main: CaptureMetadata, others: CaptureMetadata[]) {
  if (!main.framing?.whole || !(qualityWarning(main) || (main.wound && nearEdge(main.wound.box)))) return;
  return suggestedPhoto([main, ...others.filter((c) => c !== main)], main);
}

export function protocolProblem(caps: CaptureMetadata[]) {
  if (caps.length !== ANGLES.length) return 'Cần đủ 5 ảnh trước khi lưu.';
  for (const c of caps) {
    if (!c.framing) return 'Nháp cũ thiếu xác nhận tem. Quay lại bộ ảnh và chụp lại các ảnh cũ.';
    if (c.imageSource !== 'live_camera' || c.gate?.profile === 'gallery_static' || c.shutter?.trigger === 'gallery')
      return 'Chỉ dùng ảnh chụp trực tiếp.';
    if (
      c.framing.whole !== caps[0].framing?.whole ||
      (c.framing.mode === 'planes') !== (caps[0].framing?.mode === 'planes')
    )
      return 'Chế độ chụp không đồng nhất.';
    if (
      !c.framing.whole &&
      (c.automaticMeasurement?.areaCm2 != null || c.wound?.areaCm2 != null || c.manualReference?.areaCm2 != null)
    )
      return 'Không ghi diện tích toàn vết từ ảnh từng phần hoặc từng mặt.';
    if (c.referenceOnly) return 'Ảnh thiếu tem. Chụp lại ảnh này trước khi lưu.';
    const issue = framingProblem(c.framing, c.width, c.height);
    if (issue) return issue;
    const { stamps, readings, color } = c.framing;
    if (
      (readings && readings.length !== stamps.length) ||
      (color?.status === 'estimated' && color.samples.length !== stamps.length)
    )
      return 'Dữ liệu hiệu chuẩn không khớp số tem. Kiểm tra lại ảnh.';
  }
  if (caps[0].framing?.mode === 'planes' && new Set(caps.map((c) => c.framing!.view)).size !== caps.length)
    return 'Bộ ảnh hai mặt thiếu ảnh của một mặt. Kiểm tra lại từng ảnh.';
  if (
    caps[0].framing?.whole &&
    caps.every((c) => c.framing!.view !== undefined) &&
    new Set(caps.map((c) => c.framing!.view)).size !== caps.length
  )
    return 'Bộ ảnh có hai ảnh cùng góc. Kiểm tra lại từng ảnh.';
  for (const c of caps) {
    const issue = faceAreaProblem(c);
    if (issue) return issue;
  }
  return null;
}

/** Tính lại diện tích một mặt từ đường viền và tem của mặt đó. */
export const faceAreaOf = (
  c: Pick<CaptureMetadata, 'framing' | 'width' | 'height'>,
  outline: Point[],
  stamp: number,
) => {
  const q = c.framing?.stamps[stamp];
  return q ? otherAreas([q], outline, c.width, c.height)[0] : null;
};

function faceAreaProblem(c: CaptureMetadata) {
  if (!c.faceArea) return null;
  const { outline, stamp, areaCm2 } = c.faceArea;
  if (c.framing?.mode !== 'planes' || !FACE_SHOTS.some((i) => i === c.framing!.view))
    return 'Số đo từng mặt chỉ ghi trên ảnh chụp thẳng của mặt đó.';
  if (outline.length < 3 || !(areaCm2 > 0) || faceAreaOf(c, outline, stamp) !== areaCm2)
    return 'Số đo từng mặt không khớp đường viền và tem.';
  return null;
}

/** Còn mặt chưa đo và chưa chọn "Không đo". */
export const facesPending = (shots: { capture: CaptureMetadata }[]) =>
  FACE_SHOTS.some((i) => shots[i]?.capture.faceArea === undefined);

/** Số đo hai mặt của một bộ ảnh. total chỉ có khi đo đủ hai mặt và bác sĩ đã xác nhận đường ranh chung. */
export function faceAreas(photos: (Pick<CaptureMetadata, 'framing' | 'faceArea'> | undefined)[]) {
  const areas = FACE_SHOTS.map(
    (view) => photos.find((c) => c?.framing?.mode === 'planes' && c.framing.view === view)?.faceArea ?? null,
  );
  const [a, b] = areas;
  return { areas, total: a && b && a.joined && b.joined ? Math.round((a.areaCm2 + b.areaCm2) * 100) / 100 : null };
}

export function otherAreas(quads: Quad[], outline: Point[], width: number, height: number) {
  return quads.map((corners) => {
    try {
      const c = buildStampCalibration({
        imageId: '',
        corners,
        size: FIXED_STAMP,
        imageWidth: width,
        imageHeight: height,
        by: '',
        at: '',
      });
      const area = polygonCm2ByStamp(outline, c);
      return area === null ? null : Math.round(area * 100) / 100;
    } catch {
      return null;
    }
  });
}

// Tìm cặp xa nhất trên mặt phẳng đã hiệu chuẩn, giữ tọa độ ảnh để vẽ.
export function diameter(points: Point[], stamp: StampCalibration): Segment | null {
  let result: Segment | null = null,
    max = 0;
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++) {
      const segment = { a: points[i], b: points[j] };
      const distance = segmentCmByStamp(segment, stamp);
      if (distance && distance > max) {
        max = distance;
        result = segment;
      }
    }
  return result;
}

// Mỗi cặp gắn với hai lần bấm máy theo đúng thứ tự, kể cả sau khi chụp lại.
export function coveragePairs(ids: string[]) {
  return ids.slice(1).map((id, i) => JSON.stringify([ids[i], id]));
}
export function coverageComplete(ids: string[], checked: string[]) {
  return (
    ids.length === ANGLES.length &&
    ids.every(Boolean) &&
    new Set(ids).size === ids.length &&
    coveragePairs(ids).every((key) => checked.includes(key))
  );
}

export function tissueDecisionProblem(count: number, reason?: string) {
  if (!count && !reason?.trim()) return 'Gán vùng mô hoặc ghi lý do không thể khoanh vùng mô.';
  if (count && reason?.trim()) return 'Kiểm tra lại vùng mô và lý do chưa xác định.';
  return null;
}

export function areaDifference(main: number, other: number) {
  if (![main, other].every((v) => Number.isFinite(v) && v > 0)) return null;
  const absolute = Math.abs(main - other);
  return { absolute, percent: (absolute / main) * 100 };
}

// Góc máy so với mặt da, đo từ tem vuông 15 mm trên khung xem. Chỉ để hướng dẫn và cho phép tự chụp, không dùng để tính diện tích.
import { homographyFrom, type Quad } from '../measure/stampCalibration.ts';
import { STAMP_TTL, type movement } from './liveGuidance.ts';

export type Vec = [number, number, number];
export type Toward = NonNullable<ReturnType<typeof movement>>;
/** Độ. x âm: máy ở bên trái vết. y âm: máy ở phía trên vết, theo chiều màn hình. */
export interface View {
  x: number;
  y: number;
}
export interface ViewStatus {
  inside: boolean;
  /** Hướng dịch máy để tới góc cần chụp. */
  toward: Toward;
}

/** Góc của bốn ảnh nghiêng và khoảng lệch cho phép, độ. Giá trị tạm, chưa được bác sĩ xác nhận. */
export const SIDE_ANGLE = 20;
export const SIDE_TOLERANCE = 7;
export const FRONT_TOLERANCE = 10;
/** Đã vào vòng thì phải lệch thêm mức này mới coi là ra, để màu không nhấp nháy. */
const LEAVE_MARGIN = 2;

/** Tiêu cự chia cho chiều rộng khung 3:4, ứng với ống kính 26 mm của đa số điện thoại. */
export const DEFAULT_FOCAL = 1;
/** Cạnh ngắn của cảm biến 4:3 có đường chéo bằng phim 35 mm. */
const SHORT_35MM = 43.27 * 0.6;

/** Tiêu cự từ thông tin ảnh. Ảnh hẹp hơn 3:4 là ảnh đã cắt bớt cạnh ngắn của cảm biến. */
export function focalFromExif(exif: Record<string, unknown> | null | undefined, width: number, height: number) {
  // iPhone và Android đặt tên khác nhau.
  const mm = Number(exif?.FocalLenIn35mmFilm ?? exif?.FocalLengthIn35mmFilm);
  if (!(mm >= 18 && mm <= 60) || !(width > 0 && height > 0)) return null;
  const cut = (0.75 * Math.max(width, height)) / Math.min(width, height);
  return (mm / SHORT_35MM) * Math.max(1, cut);
}

/** Mốc góc của từng ảnh toàn vết, theo thứ tự ANGLES. */
export const viewTarget = (index: number): View =>
  [
    { x: 0, y: 0 },
    { x: -SIDE_ANGLE, y: 0 },
    { x: SIDE_ANGLE, y: 0 },
    { x: 0, y: -SIDE_ANGLE },
    { x: 0, y: SIDE_ANGLE },
  ][index];
export const viewTolerance = (index: number) => (index ? SIDE_TOLERANCE : FRONT_TOLERANCE);

const DEG = 180 / Math.PI;
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (v: Vec): Vec => {
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
};

/** Pháp tuyến mặt tem trong hệ trục camera: x sang phải, y xuống dưới, z ra trước. focal: tiêu cự chia chiều rộng khung. */
export function stampNormal(corners: Quad, width: number, height: number, focal: number): Vec | null {
  const map = homographyFrom(
    [
      [-7.5, -7.5],
      [7.5, -7.5],
      [7.5, 7.5],
      [-7.5, 7.5],
    ],
    corners.map(([x, y]) => [(x - 0.5) * width, (y - 0.5) * height]),
  );
  if (!map) return null;
  const f = focal * width;
  const normal = unit(cross([map[0] / f, map[3] / f, map[6]], [map[1] / f, map[4] / f, map[7]]));
  if (!normal.every(Number.isFinite)) return null;
  return normal[2] < 0 ? [-normal[0], -normal[1], -normal[2]] : normal;
}

export const viewOf = ([x, y, z]: Vec): View => ({ x: Math.atan2(x, z) * DEG, y: Math.atan2(y, z) * DEG });

/** Trục đang chỉ phải thua trục kia quá mức này mới đổi, để câu nhắc không nhảy qua lại. */
const AXIS_MARGIN = 4;

export function viewStatus(view: View, index: number, wasInside = false, last?: Toward): ViewStatus {
  const target = viewTarget(index);
  const dx = target.x - view.x,
    dy = target.y - view.y;
  const favour = !last ? 0 : last === 'trái' || last === 'phải' ? AXIS_MARGIN : -AXIS_MARGIN;
  return {
    inside: Math.hypot(dx, dy) <= viewTolerance(index) + (wasInside ? LEAVE_MARGIN : 0),
    toward: Math.abs(dx) + favour >= Math.abs(dy) ? (dx < 0 ? 'trái' : 'phải') : dy < 0 ? 'lên' : 'xuống',
  };
}

/** Tốc độ xoay (rad/s) theo trục camera. expo-sensors đặt alpha là trục z trên iPhone nhưng là trục x trên Android. */
export function cameraRate(rate: { alpha: number; beta: number; gamma: number }, os: string): Vec | null {
  const [x, z] = os === 'ios' ? [rate.gamma, rate.alpha] : [rate.alpha, rate.gamma];
  const v: Vec = [x / DEG, -rate.beta / DEG, -z / DEG];
  return v.every(Number.isFinite) ? v : null;
}

// Ma trận 3 × 3 theo hàng.
type Turn = readonly number[];
const STILL: Turn = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const times = (a: Turn, b: Turn): Turn =>
  a.map((_, i) => [0, 1, 2].reduce((s, k) => s + a[3 * Math.floor(i / 3) + k] * b[3 * k + (i % 3)], 0));
const apply = (m: Turn, v: Vec): Vec =>
  [0, 1, 2].map((i) => m[3 * i] * v[0] + m[3 * i + 1] * v[1] + m[3 * i + 2] * v[2]) as Vec;
const undo = (m: Turn, v: Vec): Vec => [0, 1, 2].map((i) => m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2]) as Vec;
function turnBy(rate: Vec, seconds: number): Turn {
  const angle = Math.hypot(...rate) * seconds;
  if (angle < 1e-9) return STILL;
  const [x, y, z] = unit(rate),
    c = Math.cos(angle),
    s = Math.sin(angle),
    t = 1 - c;
  return [
    t * x * x + c,
    t * x * y - s * z,
    t * x * z + s * y,
    t * x * y + s * z,
    t * y * y + c,
    t * y * z - s * x,
    t * x * z - s * y,
    t * y * z + s * x,
    t * z * z + c,
  ];
}

const MEMORY_MS = 3000;
/**
 * Có cảm biến xoay thì góc vẫn theo máy giữa hai lần đọc tem, nên giữ được lâu hơn.
 * Galaxy A54 đọc một khung mỗi 1,9 giây: mức này chịu được một khung đọc hỏng mà đĩa góc không tắt.
 */
const TRACKED_MS = 5000;
/** Luồng JS bận xử lý khung nên cảm biến có thể thiếu tín hiệu tới hơn một giây. Quá mức này thì không đoán máy đã xoay bao nhiêu. */
const SENSOR_GAP_MS = 1500;
const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

/**
 * Gộp góc đọc từ vài khung gần nhất. Có cảm biến xoay thì các lần đọc cũ được xoay theo máy nên vẫn dùng được khi máy đang dịch,
 * và góc cập nhật giữa hai khung. Không có cảm biến thì chỉ lấy trung vị ba lần đọc.
 */
export function createViewAngle() {
  let turn = STILL;
  let sensorAt: number | null = null;
  let lastRate: Vec = [0, 0, 0];
  let trail: { at: number; turn: Turn }[] = [];
  // normal giữ trong hệ trục cố định của chuỗi cảm biến.
  let reads: { at: number; normal: Vec }[] = [];
  let index = 0;
  let inside = false;
  let toward: Toward | undefined;
  const listeners = new Set<() => void>();
  const read = (now: number): View | null => {
    const tracked = sensorAt !== null && now - sensorAt < SENSOR_GAP_MS;
    if (!reads.length || now - reads[reads.length - 1].at >= (tracked ? TRACKED_MS : STAMP_TTL)) return null;
    const recent = reads
      .filter((r) => now - r.at < (tracked ? TRACKED_MS : MEMORY_MS))
      .slice(sensorAt === null ? -3 : -5);
    const views = recent.map((r) => viewOf(undo(turn, r.normal)));
    return { x: median(views.map((v) => v.x)), y: median(views.map((v) => v.y)) };
  };
  const changed = (now: number) => {
    const view = read(now);
    if (view) ({ inside, toward } = viewStatus(view, index, inside, toward));
    else inside = false;
    listeners.forEach((l) => l());
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Đổi ảnh đang chụp. Góc đã đọc vẫn đúng nên giữ lại. */
    aim(next: number) {
      if (next === index) return;
      index = next;
      toward = undefined;
      const view = reads.length ? read(reads[reads.length - 1].at) : null;
      inside = !!view && viewStatus(view, index).inside;
    },
    reset() {
      turn = STILL;
      sensorAt = null;
      trail = [];
      reads = [];
      inside = false;
      listeners.forEach((l) => l());
    },
    rotate(rate: Vec, at: number) {
      const gap = sensorAt === null ? 0 : at - sensorAt;
      if (gap < 0) return;
      // Thiếu tín hiệu lâu thì chỉ giữ lần đọc mới nhất, không xóa hết: đĩa góc sẽ tắt giữa hai khung.
      if (gap > SENSOR_GAP_MS || (sensorAt === null && reads.length)) reads = reads.slice(-1);
      else {
        const mean = rate.map((v, i) => (v + lastRate[i]) / 2) as Vec;
        turn = times(turn, turnBy(mean, gap / 1000));
      }
      lastRate = rate;
      sensorAt = at;
      trail = [...trail.filter((s) => at - s.at < MEMORY_MS), { at, turn }];
      changed(at);
    },
    /** normals: một pháp tuyến mỗi tem của cùng một khung. takenAt: lúc chụp khung, sớm hơn lúc đọc xong. */
    observe(normals: Vec[], takenAt: number, now: number) {
      if (!normals.length) return;
      const mean = unit([0, 1, 2].map((k) => normals.reduce((s, n) => s + n[k], 0)) as Vec);
      const then = trail.find((s) => s.at >= takenAt)?.turn ?? turn;
      reads = [...reads.slice(-4), { at: now, normal: apply(then, mean) }];
      changed(now);
    },
    read,
    status(now: number): ViewStatus | null {
      const view = read(now);
      return view && { ...viewStatus(view, index, false, toward), inside };
    },
  };
}
export type ViewAngle = ReturnType<typeof createViewAngle>;

/** Góc giữa hai hướng nhìn vào mặt da, độ. */
export const angleBetween = (a: Vec, b: Vec) =>
  Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * DEG;

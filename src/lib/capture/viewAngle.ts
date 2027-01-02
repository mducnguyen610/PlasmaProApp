// Góc máy so với mặt da, đo từ tem vuông 15 mm trên khung xem. Chỉ để hướng dẫn và cho phép tự chụp, không dùng để tính diện tích.
import { homographyFrom, solve, type Quad } from '../measure/stampCalibration.ts';
import type { Point } from '../images/photoMarks';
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
  /** Hướng đưa máy để tới góc cần chụp. */
  toward: Toward;
}

/** Góc của bốn ảnh nghiêng và khoảng lệch cho phép, độ. Giá trị tạm, chưa được bác sĩ xác nhận. */
export const SIDE_ANGLE = 20;
export const SIDE_TOLERANCE = 10;
export const FRONT_TOLERANCE = 10;
/** Đã vào vòng thì phải lệch thêm mức này mới coi là ra, để màu không nhấp nháy. */
const LEAVE_MARGIN = 2;
/** Lần đọc tem mới nhất cũng phải gần góc cần chụp. Lệch thêm mức này là nhiễu của một lần đọc. */
const LATEST_MARGIN = 5;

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
/**
 * Mốc lệch tối đa so với mặt tem, độ. Trên tay, tem nằm ở chỗ da nghiêng: log Sony XQ-AS52 có ảnh nhìn thẳng vào vết mà tem
 * báo 14 đến 16°. Lớn hơn mức này thì bốn góc còn lại dễ ra ngoài vùng đọc được tem.
 */
const MAX_FRONT_OFFSET = 20;
/** Góc cần chụp khi lấy ảnh chính diện đã chụp làm mốc: cộng góc của ảnh đó, nhiều nhất tới MAX_FRONT_OFFSET. */
export function aimFrom(index: number, front: View | null | undefined): View {
  const target = viewTarget(index);
  if (!index || !front) return target;
  const k = Math.min(1, MAX_FRONT_OFFSET / Math.max(Math.hypot(front.x, front.y), 1e-9));
  return { x: target.x + k * front.x, y: target.y + k * front.y };
}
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

/** Một hướng khớp được với bốn góc tem. error: sai số khớp mỗi góc chia cho cạnh tem trên ảnh. */
export interface Pose {
  normal: Vec;
  error: number;
}

/** Pháp tuyến mặt tem trong hệ trục camera: x sang phải, y xuống dưới, z ra trước. focal: tiêu cự chia chiều rộng khung. */
export const stampNormal = (corners: Quad, width: number, height: number, focal: number): Vec | null =>
  stampPoses(corners, width, height, focal)[0]?.normal ?? null;

/** Hai nghiệm gần nhau dưới mức này là một, độ. */
const SAME_POSE = 5;

/**
 * Các hướng khớp được, sai số nhỏ đứng trước, nhiều nhất hai. Tem nhỏ nghiêng về hai phía đối nhau trông gần giống nhau.
 * Trên Sony XQ-AS52, góc tem lệch 0,002 khung đã đủ đổi nghiệm đứng đầu, nên nơi gọi phải chọn bằng cảm biến xoay.
 */
export function stampPoses(corners: Quad, width: number, height: number, focal: number): Pose[] {
  const f = focal * width;
  const seen = corners.flatMap(([x, y]) => [((x - 0.5) * width) / f, ((y - 0.5) * height) / f]);
  const map = homographyFrom(
    PLANE.map(([x, y]) => [x, y]),
    corners.map((_, i) => [seen[2 * i], seen[2 * i + 1]]),
  );
  if (!map) return [];
  // Hai cột đầu của phép chiếu là hai cạnh tem. Chia cho độ dài để có khoảng cách, rồi dựng trục vuông góc gần nhất.
  const a: Vec = [map[0], map[3], map[6]],
    b: Vec = [map[1], map[4], map[7]];
  const size = (Math.hypot(...a) + Math.hypot(...b)) / 2;
  const normal = unit(cross(a, b));
  if (!normal.every(Number.isFinite) || !(size > 0)) return [];
  const facing = (normal[2] < 0 ? normal.map((v) => -v) : normal) as Vec;
  const at: Vec = [map[2] / size, map[5] / size, 1 / size];
  const edge = unit(a);
  const side = corners.reduce((sum, _, i) => {
    const k = (i + 1) % 4;
    return sum + Math.hypot(seen[2 * k] - seen[2 * i], seen[2 * k + 1] - seen[2 * i + 1]) / 4;
  }, 0);
  const poses: Pose[] = [];
  const mirrored: Vec = [-facing[0], -facing[1], facing[2]];
  for (const start of [facing, mirrored, ...STARTS]) {
    const pose = fitPose(seen, unit(start), edge, at);
    if (!pose) continue;
    const turned = pose.normal[2] < 0 ? (pose.normal.map((v) => -v) as Vec) : pose.normal;
    poses.push({ normal: turned, error: Math.sqrt(pose.error / 4) / side });
  }
  poses.sort((p, q) => p.error - q.error);
  const other = poses.find((p) => angleBetween(p.normal, poses[0].normal) > SAME_POSE);
  return other ? [poses[0], other] : poses.slice(0, 1);
}

const PLANE: Point[] = [
  [-7.5, -7.5],
  [7.5, -7.5],
  [7.5, 7.5],
  [-7.5, 7.5],
];
const STARTS: Vec[] = [
  [0.35, 0, 1],
  [-0.35, 0, 1],
  [0, 0.35, 1],
  [0, -0.35, 1],
];

/**
 * Khớp vị trí và hướng của tem vuông cứng với bốn góc đọc được (Levenberg–Marquardt, 6 ẩn). Bốn góc tự do cho 8 ẩn nên
 * nhiễu nửa điểm ảnh làm pháp tuyến lệch hơn chục độ. Buộc hai cạnh bằng nhau và vuông góc thì ổn định hơn nhiều.
 */
function fitPose(seen: number[], normal: Vec, edge: Vec, at: Vec): { error: number; normal: Vec } | null {
  const y = unit(cross(normal, edge)),
    x = cross(y, normal);
  // Hệ trục theo hàng của ma trận, cột là hai cạnh tem và pháp tuyến.
  let turn: Turn = [x[0], y[0], normal[0], x[1], y[1], normal[1], x[2], y[2], normal[2]];
  let place = at;
  const miss = (r: Turn, t: Vec) =>
    PLANE.flatMap(([u, v], i) => {
      const z = r[6] * u + r[7] * v + t[2];
      return [(r[0] * u + r[1] * v + t[0]) / z - seen[2 * i], (r[3] * u + r[4] * v + t[1]) / z - seen[2 * i + 1]];
    });
  const moved = (d: number[]) => ({
    r: times(turnBy([d[0], d[1], d[2]], 1), turn),
    t: [place[0] + d[3] * place[2], place[1] + d[4] * place[2], place[2] * (1 + d[5])] as Vec,
  });
  const energy = (e: number[]) => e.reduce((s, v) => s + v * v, 0);
  let now = miss(turn, place),
    error = energy(now),
    damp = 1e-3;
  for (let round = 0; round < 20 && error > 1e-16; round++) {
    const columns = [0, 1, 2, 3, 4, 5].map((k) => {
      const { r, t } = moved([0, 1, 2, 3, 4, 5].map((j) => (j === k ? 1e-5 : 0)));
      return miss(r, t).map((v, i) => (v - now[i]) / 1e-5);
    });
    const dot = (p: number[], q: number[]) => p.reduce((s, v, i) => s + v * q[i], 0);
    const step = solve(
      columns.map((p, i) => columns.map((q, j) => dot(p, q) * (i === j ? 1 + damp : 1))),
      columns.map((p) => -dot(p, now)),
    );
    if (!step) break;
    const { r, t } = moved(step);
    const next = miss(r, t),
      after = energy(next);
    if (after < error) {
      const settled = error - after < 1e-4 * error;
      turn = r;
      place = t;
      now = next;
      error = after;
      damp /= 5;
      if (settled) break;
    } else damp *= 5;
  }
  const result: Vec = [turn[2], turn[5], turn[8]];
  return Number.isFinite(error) && result.every(Number.isFinite) && place[2] > 0 ? { error, normal: result } : null;
}

export const viewOf = ([x, y, z]: Vec): View => ({ x: Math.atan2(x, z) * DEG, y: Math.atan2(y, z) * DEG });
const normalOf = ({ x, y }: View): Vec => unit([Math.tan(x / DEG), Math.tan(y / DEG), 1]);

/** Trục đang chỉ phải thua trục kia quá mức này mới đổi, để câu nhắc không nhảy qua lại. */
const AXIS_MARGIN = 4;

export function viewStatus(
  view: View,
  index: number,
  wasInside = false,
  last?: Toward,
  front?: View | null,
): ViewStatus {
  const target = aimFrom(index, front);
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
/** Hai lần đọc lệch dưới AGREE độ là cùng một hướng. Lệch quá JUMP độ là hướng khác, lớn hơn nhiễu của một lần đọc. */
const AGREE = 6;
const JUMP = 12;
/** Lần đọc mới lệch mọi lần cũ quá mức này: tem dán trên tay đã xoay cùng máy, hoặc lần này đọc sai. Chờ lần sau mới biết, nên chưa hiện góc. */
const LOST = 32;
/** Nghiêng quá mức này thì không đọc được tem nữa, nên số suy từ cảm biến cũng không đáng tin. */
const MAX_VIEW = 65;
/**
 * Có cảm biến xoay thì góc vẫn theo máy giữa hai lần đọc tem, nên giữ được lâu hơn.
 * Galaxy A54 đọc một khung mỗi 1,9 giây: mức này chịu được một khung đọc hỏng mà đĩa góc không tắt.
 */
const TRACKED_MS = 5000;
/** Luồng JS bận xử lý khung nên cảm biến có thể thiếu tín hiệu tới hơn một giây. Quá mức này thì không đoán máy đã xoay bao nhiêu. */
const SENSOR_GAP_MS = 1500;
/** Đủ số lần đọc này thì trung vị đã ổn, chỉ cần đọc lại theo REREAD_MS để sửa độ trôi của cảm biến. */
const SETTLED_READS = 3;
const REREAD_MS = 1800;
/**
 * Chọn nghiệm theo chuỗi lần đọc: nghiệm đúng đứng yên khi bù phần máy đã xoay, nghiệm sai trôi gấp đôi góc xoay.
 * SPREAD: nhiễu hướng của một lần đọc, độ. FAR: quá mức này thì không phạt thêm. FIT: nhiễu góc tem so với cạnh tem,
 * sai số khớp của nghiệm đúng trên Sony XQ-AS52 thường 0,002 đến 0,006, của nghiệm sai 0,005 đến 0,011.
 */
const SPREAD = 6;
/** Lần đọc cũ quá mức này không dùng để chọn nghiệm: tay có thể đã xoay cùng máy, và cảm biến trôi dần trong lúc đó. */
const STALE_MS = 5000;
const FAR = 3;
const FIT = 0.01;
/** Khớp kém quá mức này là góc tem đọc hỏng vì nhòe. Chỉ dùng khi không còn lần đọc nào khác. */
const BAD_FIT = 0.02;
/** Nghiệm thứ hai khớp kém hơn chưa tới mức này thì một mình khung đó không phân biệt được. */
const CLOSE_FIT = 4;
/** Góc tem đọc thô trên khung nhỏ chỉ dùng thay khi hình khớp tốt tới mức này. */
const COARSE_FIT = 0.01;
/**
 * Khớp lại góc tem với bản vẽ thường chính xác hơn góc thô, nhưng có lúc bám nhầm cạnh và sai số khớp vọt lên.
 * Sony XQ-AS52, ảnh bên phải: góc khớp lại báo 30 đến 35° với sai số 0,023, góc thô báo 15 đến 22° với sai số 0,007,
 * và cảm biến xoay cho thấy góc thô đúng. coarse chỉ được tính khi cần.
 */
export function trustedPoses(fine: Pose[], coarse: () => Pose[]): Pose[] {
  if (!fine.length || fine[0].error <= BAD_FIT) return fine;
  const rough = coarse();
  return rough.length && rough[0].error <= COARSE_FIT ? rough : fine;
}
/** Nghiệm thứ hai có sai số gấp quá mức này thì một khung là đủ để chọn nghiệm đầu. */
const SURE_FIT = 2;
/**
 * Chỉ gộp những lần đọc cách lần mới nhất dưới mức này. Trên Sony XQ-AS52, lần đọc từ trước khi chụp ảnh kế lệch khoảng 5°,
 * có khi 12°, so với lần đọc mới dù đã bù theo cảm biến; lần đọc cách một khung chỉ lệch khoảng 3°.
 */
const MERGE_MS = 2500;
/** Hai số thì lấy trung bình: trung vị của hai số luôn là số lớn hơn, làm góc lệch về một phía. */
const median = (values: number[]) =>
  values.length === 2 ? (values[0] + values[1]) / 2 : values.sort((a, b) => a - b)[values.length >> 1];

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
  let reads: { at: number; normal: Vec; poses: Pose[] }[] = [];
  /** Xét từng nghiệm làm hướng đúng, lấy hướng mà cả chuỗi lần đọc khớp nhất, rồi chọn nghiệm của mỗi lần theo hướng đó. */
  const settle = () => {
    // Không có cảm biến thì không biết máy đã xoay bao nhiêu, nên lần đọc cũ không phân biệt được hai nghiệm.
    if (sensorAt === null || reads.every((r) => r.poses.length === 1)) return;
    const cost = (r: (typeof reads)[number], p: Pose, toward: Vec) =>
      Math.min(FAR, angleBetween(p.normal, toward) / SPREAD) ** 2 + (p.error ** 2 - r.poses[0].error ** 2) / FIT ** 2;
    const nearest = (r: (typeof reads)[number], toward: Vec) =>
      r.poses.map((p) => ({ normal: p.normal, cost: cost(r, p, toward) })).sort((p, q) => p.cost - q.cost)[0];
    let best = { total: Infinity, normals: [] as Vec[] };
    for (const { normal } of reads.flatMap((r) => r.poses)) {
      const picked = reads.map((r) => nearest(r, normal));
      const total = picked.reduce((sum, p) => sum + p.cost, 0);
      if (total < best.total) best = { total, normals: picked.map((p) => p.normal) };
    }
    reads = reads.map((r, i) => ({ ...r, normal: best.normals[i] ?? r.normal }));
  };
  let index = 0;
  /** Góc của ảnh chính diện đã chụp, làm mốc cho bốn góc còn lại. null: theo mặt tem. */
  let front: View | null = null;
  let inside = false;
  /** Đã đọc tem lần nào từ khi đổi sang góc này chưa. Cảm biến không biết tay bệnh nhân đã xoay, nên số cũ chưa đủ để báo xanh. */
  let measured = true;
  let toward: Toward | undefined;
  const listeners = new Set<() => void>();
  const isTracked = (now: number) => sensorAt !== null && now - sensorAt < SENSOR_GAP_MS;
  /** Trung vị các lần đọc còn hạn và gần lần mới nhất, tính theo tư thế máy lúc này. */
  const middle = (now: number): View => {
    const newest = reads[reads.length - 1].at;
    const recent = reads
      .filter((r) => now - r.at < (isTracked(now) ? TRACKED_MS : MEMORY_MS) && newest - r.at <= MERGE_MS)
      // Năm lần đọc dùng để chọn nghiệm, nhưng góc hiện chỉ lấy ba lần cuối: tay xoay cùng máy thì cảm biến không biết.
      .slice(-3);
    const views = recent.map((r) => viewOf(undo(turn, r.normal)));
    return { x: median(views.map((v) => v.x)), y: median(views.map((v) => v.y)) };
  };
  const unsure = (now: number) => {
    if (reads.length < 2) return false;
    const last = reads[reads.length - 1];
    if (reads.slice(0, -1).every((r) => angleBetween(r.normal, last.normal) > LOST)) return true;
    // Một lần đọc cũ tình cờ gần lần mới thì chưa đủ: số sắp hiện cũng phải gần lần đọc mới nhất.
    return angleBetween(normalOf(middle(now)), undo(turn, last.normal)) > LOST;
  };
  const ambiguous = () => {
    const [first, second] = reads[reads.length - 1]?.poses ?? [];
    return !!second && (second.error ** 2 - first.error ** 2) / FIT ** 2 < CLOSE_FIT;
  };
  const read = (now: number): View | null => {
    if (!reads.length || now - reads[reads.length - 1].at >= (isTracked(now) ? TRACKED_MS : STAMP_TTL)) return null;
    if (unsure(now)) return null;
    const view = middle(now);
    return Math.hypot(view.x, view.y) > MAX_VIEW ? null : view;
  };
  const latestNear = () => {
    const newest = reads[reads.length - 1];
    // Lần đọc hỏng chỉ đủ để chỉ hướng, không đủ để báo đúng góc.
    if (newest.poses[0].error > BAD_FIT) return false;
    const last = viewOf(undo(turn, newest.normal));
    const target = aimFrom(index, front);
    return Math.hypot(last.x - target.x, last.y - target.y) <= viewTolerance(index) + LATEST_MARGIN;
  };
  const changed = (now: number) => {
    const view = read(now);
    if (view) {
      ({ inside, toward } = viewStatus(view, index, inside, toward, front));
      // Trung vị có thể còn giữ góc cũ. Sony XQ-AS52: đĩa báo 26° và viền xanh trong khi khung mới nhất chỉ 4°.
      inside &&= measured && latestNear();
    } else inside = false;
    listeners.forEach((l) => l());
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Đổi ảnh đang chụp. Góc đã đọc giữ lại để chỉ hướng, còn báo đúng góc thì chờ lần đọc mới. */
    aim(next: number) {
      if (next === index) return;
      index = next;
      toward = undefined;
      measured = false;
      inside = false;
    },
    /** Lấy góc của ảnh chính diện làm mốc. */
    from(next: View | null) {
      front = next;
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
    /** stamps: các nghiệm của từng tem trong cùng một khung. takenAt: lúc chụp khung, sớm hơn lúc đọc xong. */
    observe(stamps: Pose[][], takenAt: number, now: number) {
      const poses = joinStamps(stamps.filter((s) => s.length));
      if (!poses.length) return;
      const known = reads[reads.length - 1];
      const bad = poses[0].error > BAD_FIT;
      if (bad && known && now - known.at < TRACKED_MS) return;
      const then = trail.find((s) => s.at >= takenAt)?.turn ?? turn;
      const fixed = poses.map((p) => ({ ...p, normal: apply(then, p.normal) }));
      // Đã có lần đọc tốt thì bỏ các lần đọc hỏng. Lần đọc quá cũ chỉ được chọn nghiệm khi khung mới không tự phân biệt được.
      if (!bad) reads = reads.filter((r) => r.poses[0].error <= BAD_FIT);
      const sure = !bad && (!poses[1] || poses[1].error > SURE_FIT * poses[0].error);
      if (sure || reads.length === 1) reads = reads.filter((r) => now - r.at <= STALE_MS);
      measured = true;
      reads = [...reads.slice(-4), { at: now, normal: fixed[0].normal, poses: fixed }];
      settle();
      // Hai lần đọc mới khớp nhau mà cùng lệch xa các lần cũ: máy hoặc tem đã sang hướng khác, trung vị sẽ giữ số cũ quá lâu.
      const [before, last] = reads.slice(-2);
      if (reads.length > 1) {
        const apart = angleBetween(before.normal, last.normal);
        // Đang xoay cả tay lẫn máy thì hai lần mới cũng lệch nhau, nhưng vẫn gần nhau hơn hẳn so với các lần cũ.
        const far = (r: { normal: Vec }) => {
          const gap = angleBetween(r.normal, last.normal);
          return gap > JUMP && apart < Math.max(AGREE, gap / 2);
        };
        if (reads.slice(0, -2).some(far)) reads = reads.slice(-2);
      }
      changed(now);
    },
    /**
     * Có cần đọc góc từ tem ở khung này không. Khớp lại bốn góc tem là phép nặng nhất trong khung xem, nên khi cảm biến
     * xoay đang theo được máy và đã có đủ lần đọc thì đọc thưa hơn. Máy không có cảm biến thì đọc mọi khung.
     */
    due(now: number) {
      if (
        sensorAt === null ||
        now - sensorAt >= SENSOR_GAP_MS ||
        reads.length < SETTLED_READS ||
        unsure(now) ||
        ambiguous()
      )
        return true;
      return now - reads[reads.length - 1].at >= REREAD_MS;
    },
    read,
    /** Cho bản gỡ lỗi: từng lần đọc còn giữ theo tư thế máy lúc này, kèm tuổi (ms), và tốc độ xoay (độ/giây). */
    detail: (now: number) => ({
      reads: reads.map((r) => ({ age: now - r.at, ...viewOf(undo(turn, r.normal)) })),
      spin: sensorAt === null ? null : Math.hypot(...lastRate) * DEG,
      sensorAge: sensorAt === null ? null : now - sensorAt,
    }),
    status(now: number): ViewStatus | null {
      const view = read(now);
      return view && { ...viewStatus(view, index, false, toward, front), inside };
    },
  };
}
export type ViewAngle = ReturnType<typeof createViewAngle>;

/** Góc giữa hai hướng nhìn vào mặt da, độ. */
export const angleBetween = (a: Vec, b: Vec) =>
  Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * DEG;

/** Gộp các tem của một khung: với mỗi nghiệm của tem đầu, lấy nghiệm gần nó nhất ở các tem kia rồi lấy trung bình. */
function joinStamps([first, ...rest]: Pose[][]): Pose[] {
  if (!first || !rest.length) return first ?? [];
  return first
    .map((pose) => {
      const group = [pose];
      for (const s of rest)
        group.push(
          s.reduce((p, q) => (angleBetween(q.normal, pose.normal) < angleBetween(p.normal, pose.normal) ? q : p)),
        );
      const normal = unit([0, 1, 2].map((k) => group.reduce((sum, p) => sum + p.normal[k], 0)) as Vec);
      return { normal, error: Math.sqrt(group.reduce((sum, p) => sum + p.error ** 2, 0) / group.length) };
    })
    .sort((p, q) => p.error - q.error);
}

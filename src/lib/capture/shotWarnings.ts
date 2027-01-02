import { angleBetween, DEFAULT_FOCAL, stampNormal, stampPoses, type Vec } from './viewAngle.ts';
import type { Quad } from '../measure/stampCalibration';
import type { CaptureShot } from '../types';
import { PREVIEW_PROFILE, similarPreview } from './quality.ts';
import {
  checkOverlap,
  FACE_SHOTS,
  frontIndex,
  isWhole,
  MAX_FRONT_TILT,
  MAX_MEASURE_TILT,
  MIN_VIEW_TILT,
  nearEdge,
  sameView,
  splitPlanes,
  stampsAround,
  stampTilt,
  type Mode,
} from './protocol.ts';

/**
 * Cảnh báo của từng ảnh trong bộ, tính lại từ chính các ảnh đang có nên luôn đúng số ảnh sau khi chụp lại hoặc xóa.
 * Buồng chụp (ngay sau khi nhận ảnh), dải ô 1 đến 5 và phần kiểm tra trước khi lưu dùng chung hàm này.
 */
export type WarningKind =
  | 'duplicate'
  | 'same_view'
  | 'planes'
  | 'tilt'
  | 'stamp_side'
  | 'overlap'
  | 'stamp'
  | 'lighting'
  | 'reflection'
  | 'sharpness'
  | 'other';
export interface ShotWarning {
  kind: WarningKind;
  /** Dùng ở phần kiểm tra trước khi lưu, sau "Ảnh 2 · ". */
  text: string;
  /** Nối sau "Ảnh 2 " trong buồng chụp. Chỉ nêu tình trạng của ảnh đã chụp, không ra lệnh di chuyển máy. */
  notice: string;
  /** Vị trí (từ 0) của ảnh đối chiếu. */
  against?: number;
}

/**
 * Góc giữa hai hướng nhìn theo phối cảnh, độ. Không có ảnh gốc thì so với hướng vuông góc với da.
 * Độ dẹt của tem không đủ để kết luận: tem nằm lệch về phía máy thì gần như không dẹt dù máy đã nghiêng 20°.
 */
function turned(base: CaptureShot['capture'] | null, other: CaptureShot['capture']) {
  const normals = (c: CaptureShot['capture']) =>
    (c.framing?.stamps ?? []).flatMap((q) => {
      const n = stampNormal(q, c.width, c.height, DEFAULT_FOCAL);
      return n ? [n] : [];
    });
  const from: Vec[] = base ? normals(base) : [[0, 0, 1]];
  const angles = normals(other).map((n) => Math.min(...from.map((m) => angleBetween(m, n))));
  return Math.max(0, ...angles.filter(Number.isFinite));
}
/**
 * Độ nghiêng của máy so với tem, độ. Độ dẹt tính theo tia nhìn tới tem nên tem nằm xa tâm khung bị tính thừa: trên Sony XQ-AS52
 * một ảnh thẳng lệch 10° bị tính 15°, và đĩa góc báo đạt còn ảnh chụp lại bị nhắc chụp lại. Chỉ nhắc khi cả hai cách đo cùng vượt.
 */
const leastTilt = (q: Quad, width: number, height: number) =>
  Math.min(
    stampTilt(q, width, height),
    ...stampPoses(q, width, height, DEFAULT_FOCAL).map((p) => angleBetween(p.normal, [0, 0, 1])),
  );
const flagged = (state: string) => state === 'warn' || state === 'fail';

/** Ảnh dùng để đo: ảnh chính diện của toàn vết, hoặc ảnh chụp thẳng của từng mặt. */
const measures = (mode: Mode, i: number, front: number) =>
  isWhole(mode) ? i === front : mode === 'planes' && FACE_SHOTS.some((x) => x === i);

export function shotWarnings(shots: Pick<CaptureShot, 'previewGrid' | 'capture'>[], mode: Mode): ShotWarning[][] {
  const sections = mode === 'sections';
  const front = isWhole(mode) ? frontIndex(shots.map((s) => s.capture)) : -1;
  const unit = sections ? 'phần' : 'ảnh';
  return shots.map((shot, i) => {
    const { quality: q, framing, width, height, wound } = shot.capture;
    const out: ShotWarning[] = [];
    let same = i - 1;
    while (same >= 0 && !similarPreview(shot.previewGrid, shots[same].previewGrid)) same--;
    if (same >= 0)
      out.push({
        kind: 'duplicate',
        against: same,
        text: `Gần trùng ${unit} ${same + 1}`,
        notice: `gần trùng ${unit} ${same + 1}`,
      });
    else {
      // Ảnh nghiêng của mỗi mặt đối chiếu với ảnh chụp thẳng của chính mặt đó.
      const base = isWhole(mode) ? (i === front ? -1 : front) : mode === 'planes' && i > 2 ? i - 2 : -1;
      if (
        base >= 0 &&
        sameView(shots[base].capture.framing, framing, width / height) &&
        turned(shots[base].capture, shot.capture) < MIN_VIEW_TILT
      )
        out.push({
          kind: 'same_view',
          against: base,
          text: `Góc gần giống ảnh ${base + 1}`,
          notice: `có góc gần giống ảnh ${base + 1}`,
        });
      // Chưa có ảnh chính diện để đối chiếu thì đọc độ nghiêng của chính tem trong ảnh.
      else if (
        isWhole(mode) &&
        front < 0 &&
        framing?.stamps.length &&
        Math.max(...framing.stamps.map((s) => stampTilt(s, width, height)), turned(null, shot.capture)) < MIN_VIEW_TILT
      )
        out.push({ kind: 'same_view', text: 'Góc gần như chính diện', notice: 'có góc gần như chính diện' });
    }
    // Chọn nhầm loại vết hoặc dán tem lệch một phía đọc được ở mọi góc, nên báo ngay từ ảnh đầu, không chờ ảnh chính diện.
    if (framing?.stamps.length && (measures(mode, i, front) || (isWhole(mode) && front < 0))) {
      if (isWhole(mode) && splitPlanes(framing, width, height))
        out.push({
          kind: 'planes',
          text: 'Các tem không cùng mặt phẳng. Vết nằm trên hai mặt thì chụp theo “Hai mặt”',
          notice: 'có tem không cùng mặt phẳng',
        });
      else if (
        measures(mode, i, front) &&
        Math.min(...framing.stamps.map((s) => leastTilt(s, width, height))) >
          (isWhole(mode) ? MAX_FRONT_TILT : MAX_MEASURE_TILT)
      )
        out.push({ kind: 'tilt', text: 'Máy nghiêng nhiều so với tem', notice: 'chưa chụp thẳng vào mặt vết' });
      if (
        mode === 'large' &&
        wound &&
        !stampsAround(
          framing.stamps,
          [wound.box.x + wound.box.width / 2, wound.box.y + wound.box.height / 2],
          width,
          height,
        )
      )
        out.push({
          kind: 'stamp_side',
          text: 'Các tem nằm cùng một phía của vết',
          notice: 'có các tem nằm cùng một phía',
        });
    }
    if (sections && i && checkOverlap(shots[i - 1].previewGrid, shot.previewGrid))
      out.push({
        kind: 'overlap',
        against: i - 1,
        text: `Kiểm tra vùng chung với phần ${i}`,
        notice: `khó thấy vùng chung với phần ${i}`,
      });
    if (shot.capture.referenceOnly) out.push({ kind: 'stamp', text: 'Thiếu tem đo', notice: 'thiếu tem đo' });
    if (flagged(q.lighting)) out.push({ kind: 'lighting', text: 'Kiểm tra ánh sáng', notice: 'có ánh sáng chưa đạt' });
    if (flagged(q.reflection)) out.push({ kind: 'reflection', text: 'Kiểm tra vùng lóa', notice: 'có vùng lóa' });
    if (flagged(q.sharpness) || flagged(q.movement))
      out.push({ kind: 'sharpness', text: 'Kiểm tra độ nét', notice: 'chưa đủ nét' });
    if (q.warnings.length && ![q.lighting, q.reflection, q.sharpness, q.movement].some(flagged))
      out.push({ kind: 'other', text: q.warnings[0], notice: 'cần kiểm tra: ' + q.warnings[0] });
    return out;
  });
}

/** Một việc cần chỉnh trước ảnh chính diện, đọc từ ảnh vừa chụp. null khi ảnh đó đạt. */
export function frontAdvice({ quality: q, wound }: Pick<CaptureShot['capture'], 'quality' | 'wound'>): string | null {
  if (wound && nearEdge(wound.box)) return 'Ảnh trước cắt sát bờ vết. Hãy lùi máy một chút';
  // Chói cũng ghi vào lighting, phân biệt với thiếu sáng bằng tỷ lệ điểm cháy sáng.
  if (
    flagged(q.reflection) ||
    (flagged(q.lighting) && (q.metrics?.clippedFraction ?? 0) > PREVIEW_PROFILE.clippedFraction)
  )
    return 'Ảnh trước bị lóa. Hãy đổi hướng đèn';
  if (flagged(q.lighting)) return 'Ảnh trước bị tối. Hãy ra vị trí sáng hơn';
  return null;
}

export const warningText = (list: ShotWarning[]) => list.map((w) => w.text).join(' · ');
/** "Ảnh 2 gần trùng ảnh 1". Nhiều lý do thì nối bằng dấu phẩy. */
export const warningNotice = (list: ShotWarning[], index: number, mode: Mode) =>
  list.length ? `${mode === 'sections' ? 'Phần' : 'Ảnh'} ${index + 1} ${list.map((w) => w.notice).join(', ')}` : '';

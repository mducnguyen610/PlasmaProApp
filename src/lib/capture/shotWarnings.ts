import type { CaptureShot } from '../types';
// @ts-ignore TS5097: Node test imports.
import { similarPreview } from './quality.ts';
// @ts-ignore TS5097: Node test imports.
import { checkOverlap, FACE_SHOTS, isWhole, MAX_MEASURE_TILT, sameView, splitPlanes, stampsAround, stampTilt, type Mode } from './protocol.ts';

/**
 * Cảnh báo của từng ảnh trong bộ, tính lại từ chính các ảnh đang có nên luôn đúng số ảnh sau khi chụp lại hoặc xóa.
 * Buồng chụp (ngay sau khi nhận ảnh), dải ô 1 đến 5 và phần kiểm tra trước khi lưu dùng chung hàm này.
 */
export type WarningKind = 'duplicate' | 'same_view' | 'planes' | 'tilt' | 'stamp_side' | 'overlap' | 'stamp' | 'lighting' | 'reflection' | 'sharpness' | 'other';
export interface ShotWarning {
  kind: WarningKind;
  /** Dùng ở phần kiểm tra trước khi lưu, sau "Ảnh 2 · ". */
  text: string;
  /** Nối sau "Ảnh 2 " trong buồng chụp. Chỉ nêu tình trạng của ảnh đã chụp, không ra lệnh di chuyển máy. */
  notice: string;
  /** Vị trí (từ 0) của ảnh đối chiếu. */
  against?: number;
}

const flagged = (state: string) => state === 'warn' || state === 'fail';

/** Ảnh dùng để đo: ảnh chính diện của toàn vết, hoặc ảnh chụp thẳng của từng mặt. */
const measures = (mode: Mode, i: number) => isWhole(mode) ? i === 0 : mode === 'planes' && FACE_SHOTS.some(x => x === i);

export function shotWarnings(shots: Pick<CaptureShot, 'previewGrid' | 'capture'>[], mode: Mode): ShotWarning[][] {
  const sections = mode === 'sections';
  const unit = sections ? 'phần' : 'ảnh';
  return shots.map((shot, i) => {
    const { quality: q, framing, width, height, wound } = shot.capture;
    const out: ShotWarning[] = [];
    let same = i - 1;
    while (same >= 0 && !similarPreview(shot.previewGrid, shots[same].previewGrid)) same--;
    if (same >= 0) out.push({ kind: 'duplicate', against: same, text: `Gần trùng ${unit} ${same + 1}`, notice: `gần trùng ${unit} ${same + 1}` });
    else {
      // Ảnh nghiêng của mỗi mặt đối chiếu với ảnh chụp thẳng của chính mặt đó.
      const base = isWhole(mode) ? (i ? 0 : -1) : mode === 'planes' && i > 2 ? i - 2 : -1;
      if (base >= 0 && sameView(shots[base].capture.framing, framing, width / height))
        out.push({ kind: 'same_view', against: base, text: `Góc gần giống ảnh ${base + 1}`, notice: `có góc gần giống ảnh ${base + 1}` });
    }
    if (framing?.stamps.length && measures(mode, i)) {
      if (isWhole(mode) && splitPlanes(framing, width, height))
        out.push({ kind: 'planes', text: 'Các tem không cùng mặt phẳng. Vết nằm trên hai mặt thì chụp theo “Hai mặt”', notice: 'có tem không cùng mặt phẳng' });
      else if (Math.min(...framing.stamps.map(s => stampTilt(s, width, height))) > MAX_MEASURE_TILT)
        out.push({ kind: 'tilt', text: 'Máy nghiêng nhiều so với tem', notice: 'chưa chụp thẳng vào mặt vết' });
      if (mode === 'large' && wound && !stampsAround(framing.stamps, [wound.box.x + wound.box.width / 2, wound.box.y + wound.box.height / 2], width, height))
        out.push({ kind: 'stamp_side', text: 'Các tem nằm cùng một phía của vết', notice: 'có các tem nằm cùng một phía' });
    }
    if (sections && i && checkOverlap(shots[i - 1].previewGrid, shot.previewGrid))
      out.push({ kind: 'overlap', against: i - 1, text: `Kiểm tra vùng chung với phần ${i}`, notice: `khó thấy vùng chung với phần ${i}` });
    if (shot.capture.referenceOnly) out.push({ kind: 'stamp', text: 'Thiếu tem đo', notice: 'thiếu tem đo' });
    if (flagged(q.lighting)) out.push({ kind: 'lighting', text: 'Kiểm tra ánh sáng', notice: 'có ánh sáng chưa đạt' });
    if (flagged(q.reflection)) out.push({ kind: 'reflection', text: 'Kiểm tra vùng lóa', notice: 'có vùng lóa' });
    if (flagged(q.sharpness) || flagged(q.movement)) out.push({ kind: 'sharpness', text: 'Kiểm tra độ nét', notice: 'chưa đủ nét' });
    if (q.warnings.length && ![q.lighting, q.reflection, q.sharpness, q.movement].some(flagged))
      out.push({ kind: 'other', text: q.warnings[0], notice: 'cần kiểm tra: ' + q.warnings[0] });
    return out;
  });
}

export const warningText = (list: ShotWarning[]) => list.map((w) => w.text).join(' · ');
/** "Ảnh 2 gần trùng ảnh 1". Nhiều lý do thì nối bằng dấu phẩy. */
export const warningNotice = (list: ShotWarning[], index: number, mode: Mode) =>
  list.length ? `${mode === 'sections' ? 'Phần' : 'Ảnh'} ${index + 1} ${list.map((w) => w.notice).join(', ')}` : '';

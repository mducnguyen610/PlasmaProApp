import type { CaptureShot } from '../types';
// @ts-ignore TS5097: Node test imports.
import { similarPreview } from './quality.ts';
// @ts-ignore TS5097: Node test imports.
import { checkOverlap, sameView } from './protocol.ts';

/**
 * Cảnh báo của từng ảnh trong bộ, tính lại từ chính các ảnh đang có nên luôn đúng số ảnh sau khi chụp lại hoặc xóa.
 * Buồng chụp (ngay sau khi nhận ảnh), dải ô 1 đến 5 và phần kiểm tra trước khi lưu dùng chung hàm này.
 */
export type WarningKind = 'duplicate' | 'same_view' | 'overlap' | 'stamp' | 'stamp_color' | 'lighting' | 'reflection' | 'sharpness' | 'other';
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

export function shotWarnings(shots: Pick<CaptureShot, 'previewGrid' | 'capture'>[], sections: boolean): ShotWarning[][] {
  const unit = sections ? 'phần' : 'ảnh';
  return shots.map((shot, i) => {
    const q = shot.capture.quality;
    const out: ShotWarning[] = [];
    let same = i - 1;
    while (same >= 0 && !similarPreview(shot.previewGrid, shots[same].previewGrid)) same--;
    if (same >= 0) out.push({ kind: 'duplicate', against: same, text: `Gần trùng ${unit} ${same + 1}`, notice: `gần trùng ${unit} ${same + 1}` });
    else if (!sections && i && sameView(shots[0].capture.framing, shot.capture.framing))
      out.push({ kind: 'same_view', against: 0, text: 'Góc gần giống ảnh 1', notice: 'có góc gần giống ảnh 1' });
    if (sections && i && checkOverlap(shots[i - 1].previewGrid, shot.previewGrid))
      out.push({ kind: 'overlap', against: i - 1, text: `Kiểm tra vùng chung với phần ${i}`, notice: `khó thấy vùng chung với phần ${i}` });
    if (shot.capture.referenceOnly) out.push({ kind: 'stamp', text: 'Thiếu tem đo', notice: 'thiếu tem đo' });
    // Đủ góc tem vẫn có thể hỏng màu do lóa hoặc bóng. Kích thước đo được nhưng không hiệu chỉnh màu được, nên chỉ nhắc.
    else {
      const color = shot.capture.framing?.color;
      if (color?.status === 'unavailable' && color.reason === 'inconsistent')
        out.push({ kind: 'stamp_color', text: 'Màu giữa các tem lệch nhau', notice: 'có màu giữa các tem lệch nhau' });
      else if (color?.status === 'unavailable' && color.reason !== 'missing')
        out.push({ kind: 'stamp_color', text: 'Kiểm tra bóng và lóa trên tem', notice: 'có màu tem không dùng được, kiểm tra bóng và lóa' });
    }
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
export const warningNotice = (list: ShotWarning[], index: number, sections: boolean) =>
  list.length ? `${sections ? 'Phần' : 'Ảnh'} ${index + 1} ${list.map((w) => w.notice).join(', ')}` : '';

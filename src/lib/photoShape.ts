// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { ANGLES, PLANE_VIEWS } from './capture/protocol.ts';

// @ts-ignore TS5097
import { fmtDate } from './format.ts';

type ShapeImg = {
  captureSetId?: string;
  setSeq?: number;
  capture?: { width?: number; height?: number; sourceDateKnown?: boolean; framing?: { mode?: string; view?: number } };
};

/** Tỉ lệ rộng/cao của ảnh gốc. Ảnh buồng chụp toàn vết là 3:4; ảnh không ghi kích thước thì dùng fallback. */
export function photoRatio(im: ShapeImg, fallback = 3 / 4): number {
  const w = im.capture?.width, h = im.capture?.height;
  return w && h ? w / h : fallback;
}

/**
 * Tên góc chụp của ảnh trong bộ 5 ảnh toàn vết hoặc hai mặt. Bộ cũ không ghi góc thì lấy theo vị trí trong bộ. Chụp từng phần, ảnh thư viện,
 * ảnh ngoài bộ thì không có tên: không đoán.
 */
export function angleName(im: ShapeImg): string | undefined {
  const c = im.capture;
  if (!im.captureSetId || !im.setSeq || !c?.framing || c.framing.mode === 'sections' || c.sourceDateKnown === false) return undefined;
  return (c.framing.mode === 'planes' ? PLANE_VIEWS : ANGLES)[c.framing.view ?? im.setSeq - 1];
}

/** Tên ảnh trên màn: ngày chụp và góc. Mã ảnh chỉ còn ở phần kỹ thuật và lời đọc màn hình. */
export function photoName(im: ShapeImg & { captureDate: string }): string {
  return [im.capture?.sourceDateKnown === false ? 'Chưa rõ ngày chụp' : fmtDate(im.captureDate), angleName(im)].filter(Boolean).join(' · ');
}

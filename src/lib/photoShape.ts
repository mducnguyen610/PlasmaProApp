import { ANGLES } from './capture/protocol';

type ShapeImg = {
  captureSetId?: string;
  setSeq?: number;
  capture?: { width?: number; height?: number; sourceDateKnown?: boolean; framing?: { mode?: string } };
};

/** Tỉ lệ rộng/cao của ảnh gốc. Ảnh buồng chụp toàn vết là 3:4; ảnh không ghi kích thước thì dùng fallback. */
export function photoRatio(im: ShapeImg, fallback = 3 / 4): number {
  const w = im.capture?.width, h = im.capture?.height;
  return w && h ? w / h : fallback;
}

/**
 * Tên góc chụp của ảnh trong bộ 5 ảnh toàn vết (vị trí trong buồng chụp). Chụp từng phần, ảnh thư viện,
 * ảnh ngoài bộ thì không có tên: không đoán.
 */
export function angleName(im: ShapeImg): string | undefined {
  const c = im.capture;
  if (!im.captureSetId || !im.setSeq || !c?.framing || c.framing.mode === 'sections' || c.sourceDateKnown === false) return undefined;
  return ANGLES[im.setSeq - 1];
}

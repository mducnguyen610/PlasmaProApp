import type { CaptureMetadata, Framing } from './types';
import type { Point, Segment } from '../photoMarks';
// @ts-ignore TS5097: Node
import { orderCorners, buildStampCalibration, FIXED_STAMP, polygonCm2ByStamp, quadProblem, segmentCmByStamp, type StampCalibration, type Quad } from '../stampCalibration.ts';

export const ANGLES = ['Chính diện', 'Nghiêng trái', 'Nghiêng phải', 'Từ phía trên', 'Từ phía dưới'] as const;
export const requiredStamps = (mode: Framing['mode']) => mode === 'standard' ? 1 : 2;

export function shotInstruction(mode: Framing['mode'], index: number) {
  if (mode !== 'sections') return { title: ANGLES[index], detail: 'Lấy trọn vết và 1 hoặc 2 tem' };
  const part = index === 0 ? 'Bắt đầu từ bờ trái' : index === 4 ? 'Giữ vùng chung và bờ cuối' : 'Dịch sang phải, giữ vùng chung';
  return { title: `Phần ${index + 1}/5`, detail: `${part} · 2 tem` };
}

export function distinct(a: Point[], b: Point[]) {
  // Hai đa giác lồi tách biệt khi tồn tại một trục phân cách.
  return [a,b].some(q => q.some(([x,y], i) => {
    const [u,v] = q[(i+1)%q.length];
    const dot = ([s,t]: Point) => s*(v-y)-t*(u-x);
    return Math.max(...a.map(dot)) < Math.min(...b.map(dot)) || Math.max(...b.map(dot)) < Math.min(...a.map(dot));
  }));
}

export function framingProblem(f: Framing | undefined, w: number, h: number) {
  if (!f || !['large','standard','sections'].includes(f.mode) || f.whole !== (f.mode !== 'sections'))
    return 'Kiểm tra lại chế độ chụp và phạm vi ảnh.';
  if (!Array.isArray(f.stamps) || f.stamps.length < requiredStamps(f.mode) || (f.whole && f.stamps.length !== requiredStamps(f.mode)))
    return f.mode === 'sections' ? 'Mỗi phần cần thấy rõ ít nhất 2 tem.' : 'Cần thấy trọn vết thương và đủ tem.';
  for (const [i,q] of f.stamps.entries()) {
    const error = quadProblem(q, w, h);
    if (error) return error;
    if (f.stamps.slice(0,i).some(p => !distinct(p,q))) return 'Hai tem trùng nhau. Kiểm tra lại vị trí.';
  }
  return null;
}

/** Tách phạm vi chụp khỏi số tem nhận diện trên ảnh. */
export function detectedMode(mode: Framing['mode'], count: number): Framing['mode'] {
  // Giữ mã cũ cho dữ liệu đã lưu. Số tem phụ thuộc vào từng ảnh toàn vết.
  return mode === 'sections' ? mode : count >= 2 ? 'large' : 'standard';
}

export function quickFrame(c: CaptureMetadata, scope: Framing['mode'], candidates: Quad[]): Framing | null {
  const mode = detectedMode(scope, candidates.length);
  const q = c.quality;
  if (candidates.length !== requiredStamps(mode) || c.imageSource !== 'live_camera' ||
      !q.metrics || q.sharpness === 'warn' || q.sharpness === 'fail') return null;
  const frame = { mode, whole: mode !== 'sections', stamps: candidates.map(p => orderCorners(p, c.width, c.height)) };
  return framingProblem(frame, c.width, c.height) ? null : frame;
}

export function protocolProblem(caps: CaptureMetadata[]) {
  if (caps.length !== ANGLES.length) return 'Cần đủ 5 ảnh trước khi lưu.';
  for (const c of caps) {
    if (!c.framing) return 'Nháp cũ thiếu xác nhận tem. Quay lại bộ ảnh và chụp lại các ảnh cũ.';
    if (c.imageSource !== 'live_camera' || c.gate?.profile === 'gallery_static' || c.shutter?.trigger === 'gallery') return 'Chỉ dùng ảnh chụp trực tiếp.';
    if (c.framing.whole !== caps[0].framing?.whole) return 'Chế độ chụp không đồng nhất.';
    if (c.framing.mode === 'sections' && (c.automaticMeasurement?.areaCm2 != null || c.wound?.areaCm2 != null || c.manualReference?.areaCm2 != null))
      return 'Không ghi diện tích toàn vết từ ảnh từng phần.';
    const issue = framingProblem(c.framing, c.width, c.height);
    if (issue) return issue;
  }
  return null;
}

export function otherAreas(quads: Quad[], outline: Point[], width: number, height: number) {
  return quads.map(corners => {
    try {
      const c = buildStampCalibration({ imageId: '', corners, size: FIXED_STAMP, imageWidth: width, imageHeight: height, by: '', at: '' });
      const area = polygonCm2ByStamp(outline,c);
      return area === null ? null : Math.round(area * 100) / 100;
    } catch { return null; }
  });
}

// Tìm cặp xa nhất trên mặt phẳng đã hiệu chuẩn, giữ tọa độ ảnh để vẽ.
export function diameter(points: Point[], stamp: StampCalibration): Segment | null {
  let result: Segment | null = null, max = 0;
  for (let i=0;i<points.length;i++) for (let j=i+1;j<points.length;j++) {
    const segment = { a: points[i], b: points[j] };
    const distance = segmentCmByStamp(segment,stamp);
    if (distance && distance > max) { max = distance; result = segment; }
  }
  return result;
}

// Mỗi cặp gắn với hai lần bấm máy theo đúng thứ tự, kể cả sau khi chụp lại.
export function coveragePairs(ids: string[]) {
  return ids.slice(1).map((id,i) => JSON.stringify([ids[i],id]));
}
export function coverageComplete(ids: string[], checked: string[]) {
  return ids.length === ANGLES.length && ids.every(Boolean) && new Set(ids).size === ids.length
    && coveragePairs(ids).every(key => checked.includes(key));
}

export function tissueDecisionProblem(count: number, reason?: string) {
  if (!count && !reason?.trim()) return 'Gán vùng mô hoặc ghi lý do không thể xác định mô.';
  if (count && reason?.trim()) return 'Kiểm tra lại vùng mô và lý do chưa xác định.';
  return null;
}

export function areaDifference(main: number, other: number) {
  if (![main,other].every(v => Number.isFinite(v) && v > 0)) return null;
  const absolute = Math.abs(main-other);
  return {absolute, percent: absolute/main*100};
}

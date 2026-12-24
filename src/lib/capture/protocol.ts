import type { CaptureMetadata, Framing } from './types';
import type { Point, Segment } from '../photoMarks';
// @ts-ignore TS5097: Node
import { orderCorners, buildStampCalibration, FIXED_STAMP, polygonCm2ByStamp, quadProblem, segmentCmByStamp, type StampCalibration, type Quad } from '../stampCalibration.ts';

export const ANGLES = ['Chính diện', 'Từ trái', 'Từ phải', 'Từ trên', 'Từ dưới'] as const;
export const requiredStamps = (mode: Framing['mode']) => mode === 'standard' ? 1 : 2;

export function shotInstruction(mode: Framing['mode'], index: number) {
  if (mode !== 'sections') return { title: ANGLES[index], detail: [
    'Chính diện, đủ bờ và 1 tem', 'Từ bên trái, hướng vào tâm', 'Từ bên phải, hướng vào tâm',
    'Từ phía trên khung, hướng vào tâm', 'Từ phía dưới khung, hướng vào tâm',
  ][index] };
  const part = ['Lấy bờ đầu', 'Dịch máy, giữ vùng chung', 'Tiếp tục giữ vùng chung', 'Chụp tiếp, giữ vùng chung', 'Lấy bờ cuối và vùng chung'][index];
  return { title: `Phần ${index + 1}/5`, detail: `${part} · Ít nhất 2 tem` };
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

export function quickFrame(c: CaptureMetadata, scope: Framing['mode'], candidates: Quad[]): Framing | null {
  // large chỉ dùng để đọc hồ sơ cũ. Chụp lại luôn theo quy tắc hiện tại.
  const mode = scope === 'sections' ? 'sections' : 'standard';
  const q = c.quality;
  if ((mode === 'sections' ? candidates.length < 2 : candidates.length !== requiredStamps(mode)) || c.imageSource !== 'live_camera' ||
      !q.metrics || q.sharpness === 'warn' || q.sharpness === 'fail') return null;
  const frame: Framing = { mode, whole: mode !== 'sections', stamps: candidates.map(p => orderCorners(p, c.width, c.height)) };
  return framingProblem(frame, c.width, c.height) ? null : frame;
}

// Chỉ nhắc bác sĩ đối chiếu. Tương quan giữa hai lưới ảnh không chứng minh độ phủ.
export function checkOverlap(a?: number[], b?: number[]) {
  if (a?.length !== 256 || b?.length !== 256) return false;
  let informative = false;
  for (let dy=-12;dy<=12;dy++) for (let dx=-12;dx<=12;dx++) {
    const n = (16-Math.abs(dx))*(16-Math.abs(dy));
    if (n<64) continue;
    let x=0,y=0,xx=0,yy=0,xy=0;
    for(let row=Math.max(0,-dy);row<Math.min(16,16-dy);row++)
      for(let col=Math.max(0,-dx);col<Math.min(16,16-dx);col++) {
        const u=a[16*row+col], v=b[16*(row+dy)+col+dx];
        x+=u; y+=v; xx+=u*u; yy+=v*v; xy+=u*v;
      }
    const vx=xx-x*x/n, vy=yy-y*y/n;
    if (Math.min(vx,vy)<n*100) continue;
    informative=true;
    if (xy-x*y/n >= .7*Math.sqrt(vx*vy)) return false;
  }
  return informative;
}

export function nearEdge(b: NonNullable<CaptureMetadata['wound']>['box']) {
  return Math.min(b.x,b.y,1-b.x-b.width,1-b.y-b.height)<.02;
}

// Prefer a clean frontal view. Rank alternatives only if that view has a warning.
export function suggestedPhoto(photos: CaptureMetadata[]) {
  const [front] = photos;
  if (!front?.framing?.whole) return;
  const eligible = photos.filter(c => c.framing?.whole && !c.referenceOnly && c.wound && !nearEdge(c.wound.box)
    && !framingProblem(c.framing,c.width,c.height) && c.quality.metrics && !qualityWarning(c));
  if (eligible.includes(front)) return front;
  return eligible.sort((a,b) => b.quality.metrics!.laplacianVariance - a.quality.metrics!.laplacianVariance)[0];
}

function qualityWarning(c: CaptureMetadata) {
  return !!c.quality.warnings.length ||
    [c.quality.lighting,c.quality.reflection,c.quality.movement,c.quality.sharpness].some(s=>s==='warn'||s==='fail');
}

export function alternativePhoto(main: CaptureMetadata, others: CaptureMetadata[]) {
  if (!main.framing?.whole || !(qualityWarning(main) || (main.wound && nearEdge(main.wound.box)))) return;
  return suggestedPhoto([main, ...others.filter(c => c !== main)]);
}

export function protocolProblem(caps: CaptureMetadata[]) {
  if (caps.length !== ANGLES.length) return 'Cần đủ 5 ảnh trước khi lưu.';
  for (const c of caps) {
    if (!c.framing) return 'Nháp cũ thiếu xác nhận tem. Quay lại bộ ảnh và chụp lại các ảnh cũ.';
    if (c.framing.mode === 'large') return 'Nháp cũ có ảnh toàn vết dùng hai tem. Chụp lại ảnh đó với đúng 1 tem.';
    if (c.framing.mode === 'standard' && (c.framing.stamps?.length !== 1 ||
        (c.framing.readings && c.framing.readings.length !== 1) ||
        (c.framing.color?.status === 'estimated' && c.framing.color.samples.length !== 1)))
      return 'Ảnh toàn vết cần đúng 1 tem. Kiểm tra lại ảnh.';
    if (c.imageSource !== 'live_camera' || c.gate?.profile === 'gallery_static' || c.shutter?.trigger === 'gallery') return 'Chỉ dùng ảnh chụp trực tiếp.';
    if (c.framing.whole !== caps[0].framing?.whole) return 'Chế độ chụp không đồng nhất.';
    if (c.framing.mode === 'sections' && (c.automaticMeasurement?.areaCm2 != null || c.wound?.areaCm2 != null || c.manualReference?.areaCm2 != null))
      return 'Không ghi diện tích toàn vết từ ảnh từng phần.';
    if (c.referenceOnly) return 'Ảnh thiếu tem. Chụp lại ảnh này trước khi lưu.';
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
  if (!count && !reason?.trim()) return 'Gán vùng mô hoặc ghi lý do không thể khoanh vùng mô.';
  if (count && reason?.trim()) return 'Kiểm tra lại vùng mô và lý do chưa xác định.';
  return null;
}

export function areaDifference(main: number, other: number) {
  if (![main,other].every(v => Number.isFinite(v) && v > 0)) return null;
  const absolute = Math.abs(main-other);
  return {absolute, percent: absolute/main*100};
}

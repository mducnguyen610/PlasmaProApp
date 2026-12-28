import { BarcodeError, type ScanDecision, type CodeBounds } from './barcode.ts';
import { codeOnlyPatient, nextPatientCode } from '../capture/captureRecord.ts';
import type { AppData } from '../types';

// Liên kết thử nghiệm độc lập với kho ảnh đối chiếu của Android.
export interface DemoLink {
  patientId: string;
  digest: string;
  site: string;
  at: string;
  fileId?: string;
}
export interface DemoScan {
  digest: string;
  target?: string;
  previous?: string | null;
  lookupOnly: boolean;
  archiveOnly?: boolean;
}
export type DemoPlan = ScanDecision;

export function demoPayload(value: string): string {
  // Mã thử nghiệm đơn, không nhận URL, JSON hoặc chuỗi nhiều trường.
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value))
    throw new BarcodeError('Mã không hợp lệ. Dùng mã thử nghiệm như DEMO-001.');
  return value;
}

export function demoPlan(d: AppData, actor: string, site: string, scan: DemoScan): DemoPlan {
  const account = d.accounts.find((a) => a.id === actor);
  if (!account || account.role !== 'doctor' || account.locked || account.pendingApproval)
    throw new BarcodeError('Cần quyền bác sĩ.');
  if (!/^[a-f0-9]{64}$/.test(scan.digest)) throw new BarcodeError('Mã không hợp lệ.');
  const links = d.demoBarcodeLinks ?? [];
  if (links.some((l) => l.site !== site)) throw new BarcodeError('Mã trên điện thoại này thuộc cơ sở khác.');
  const hits = links.filter((l) => l.digest === scan.digest);
  if (hits.length > 1) throw new BarcodeError('Mã trùng hồ sơ. Cần kiểm tra dữ liệu.');
  const hit = hits[0];
  if (scan.archiveOnly && !scan.lookupOnly) throw new BarcodeError('Chỉ được tra cứu hồ sơ lưu trữ.');
  if (scan.lookupOnly && (!hit || scan.target)) throw new BarcodeError('Không tìm thấy mã đã liên kết.');
  if (!hit && !scan.target) return { action: 'create' };
  if (hit && scan.target && hit.patientId !== scan.target) throw new BarcodeError('Mã đã liên kết với hồ sơ khác.');
  const patient = d.patients.find((p) => p.id === (scan.target ?? hit.patientId));
  if (!patient || patient.doctorId !== actor) throw new BarcodeError('Không tìm thấy hồ sơ do bạn phụ trách.');
  if (scan.archiveOnly && !patient.archivedAt) throw new BarcodeError('Không tìm thấy hồ sơ đã lưu trữ cho mã này.');
  if (patient.archivedAt && (scan.target || (scan.lookupOnly && !scan.archiveOnly)))
    throw new BarcodeError('Hồ sơ đã lưu trữ.');
  const current = links.filter((l) => l.patientId === patient.id);
  if (current.length > 1 || (current.length && !hit)) throw new BarcodeError('Hồ sơ đã liên kết với mã khác.');
  if (scan.target && (hit?.fileId ?? null) !== (scan.previous ?? null))
    throw new BarcodeError('Ảnh mã đã thay đổi. Mở lại hồ sơ để kiểm tra.');
  if (hit && !scan.lookupOnly && !patient.archivedAt && (scan.target || !hit.fileId))
    return { action: 'photo', patient };
  return { action: hit ? 'open' : 'link', patient };
}

// Xét lại quyền và liên kết trong hàng đợi ghi. Không tạo hồ sơ khi quét trùng.
export function saveDemoLink(
  d: AppData,
  actor: string,
  site: string,
  scan: DemoScan,
  at: string,
  create: () => { id: string; researchCode: string; today: string },
  fileId: string,
): AppData {
  const plan = demoPlan(d, actor, site, scan);
  if (plan.action === 'open') return d;
  if (!/^[a-f0-9-]{36}$/.test(fileId) || d.demoBarcodeLinks?.some((l) => l.fileId === fileId))
    throw new BarcodeError('Chưa lưu được ảnh mã.');
  const next = plan.action === 'create' ? nextPatientCode(d.patients, d.counters.patient) : null;
  const patient =
    plan.action === 'create' ? codeOnlyPatient({ ...create(), doctorId: actor, code: next!.code }) : plan.patient;
  return {
    ...d,
    ...(next ? { patients: [...d.patients, patient], counters: { ...d.counters, patient: next.n } } : {}),
    demoBarcodeLinks: [
      ...(d.demoBarcodeLinks ?? []).filter((l) => l.patientId !== patient.id),
      { patientId: patient.id, digest: scan.digest, site, at, fileId },
    ],
  };
}

// CameraView vuông trên iOS trả tọa độ theo điểm trong khung xem trước.
// Không tự chuyển sang lưu cả ảnh khi camera thiếu tọa độ.
export function demoCrop(bounds: CodeBounds, side: number, width: number, height: number, fill = false) {
  const x = bounds?.origin?.x,
    y = bounds?.origin?.y;
  const w = bounds?.size?.width,
    h = bounds?.size?.height;
  if (
    ![x, y, w, h, side, width, height].every(Number.isFinite) ||
    side <= 0 ||
    Math.min(width, height) < 200 ||
    (!fill && Math.abs(width / height - 1) > 0.02) ||
    w < 2 ||
    h < 2 ||
    Math.max(w, h) < side * 0.16 ||
    x < 0 ||
    y < 0 ||
    x + w > side ||
    y + h > side
  )
    throw new BarcodeError('Đưa trọn mã vào giữa khung và giữ yên để quét lại.');
  const pad = Math.max(w, h) * 0.12;
  // CameraX có thể trả ảnh chữ nhật dù khung xem trước vuông và căn giữa.
  const edge = Math.min(width, height);
  const dx = (width - edge) / 2,
    dy = (height - edge) / 2;
  const originX = Math.max(0, Math.floor(dx + ((x - pad) * edge) / side));
  const originY = Math.max(0, Math.floor(dy + ((y - pad) * edge) / side));
  const right = Math.min(width, Math.ceil(dx + ((x + w + pad) * edge) / side));
  const bottom = Math.min(height, Math.ceil(dy + ((y + h + pad) * edge) / side));
  if ((right - originX) * (bottom - originY) > width * height * 0.85)
    throw new BarcodeError('Đưa camera ra xa một chút rồi quét lại.');
  return { originX, originY, width: right - originX, height: bottom - originY };
}

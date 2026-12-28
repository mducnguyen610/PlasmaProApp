import type { AppData, Patient } from '../types';

export interface BarcodeLink {
  patientId: string;
  site: string;
  digest: string;
  fileId: string;
  history: { at: string; doctorId: string; action: 'link' | 'replace' }[];
}
export type BarcodeTarget = { id: string; previous: string | null };
export type Scan = { token: string; digest: string };
export class BarcodeError extends Error {}

type Index = Pick<AppData, 'barcodeLinks' | 'patients' | 'accounts'>;
export function barcodeOwner(d: Index, actor: string, id: string) {
  const doctor = d.accounts.find((a) => a.id === actor);
  const p = d.patients.find((x) => x.id === id);
  if (!doctor || doctor.role !== 'doctor' || doctor.locked || doctor.pendingApproval || !p || p.doctorId !== actor)
    throw new BarcodeError('Chỉ bác sĩ phụ trách được xem ảnh mã bệnh nhân.');
  return p;
}

// Repeat inside the serialized write. A second scan must never allocate a second patient.
export function barcodePlan(d: Index, actor: string, site: string, digest: string, target?: BarcodeTarget) {
  const doctor = d.accounts.find((a) => a.id === actor);
  if (!doctor || doctor.role !== 'doctor' || doctor.locked || doctor.pendingApproval)
    throw new BarcodeError('Cần quyền bác sĩ.');
  const links = d.barcodeLinks ?? [];
  if (links.some((b) => b.site !== site)) throw new BarcodeError('Mã trên điện thoại này thuộc cơ sở khác.');
  if (!/^[A-Za-z0-9_-]{43}$/.test(digest)) throw new BarcodeError('Mã không hợp lệ.');
  const hits = links.filter((b) => b.digest === digest);
  if (hits.length > 1) throw new BarcodeError('Mã trùng hồ sơ. Cần kiểm tra dữ liệu.');
  const hit = hits[0];
  if (!target && !hit) return { kind: 'create' } as const;
  const patient = barcodeOwner(d, actor, target?.id ?? hit.patientId);
  const current = links.filter((b) => b.patientId === patient.id);
  if (current.length > 1) throw new BarcodeError('Hồ sơ có nhiều liên kết. Cần kiểm tra dữ liệu.');
  if (!target) return { kind: 'open', patient } as const;
  if (patient.archivedAt) throw new BarcodeError('Hồ sơ đã lưu trữ. Không thể sửa ảnh mã.');
  if ((current[0]?.fileId ?? null) !== target.previous)
    throw new BarcodeError('Hồ sơ đã thay đổi. Mở lại hồ sơ để kiểm tra.');
  if (hit && hit.patientId !== target.id) throw new BarcodeError('Mã đã liên kết với hồ sơ khác.');
  if (current[0] && !hit) throw new BarcodeError('Mã vừa quét không khớp hồ sơ. Ảnh cũ được giữ nguyên.');
  return { kind: current[0] ? 'replace' : 'link', patient, old: current[0] } as const;
}

export function linkBarcode(
  d: AppData,
  actor: string,
  site: string,
  scan: Scan,
  target: BarcodeTarget | undefined,
  candidate: Patient,
  at: string,
  allocate: () => { code: string; n: number },
): AppData {
  const plan = barcodePlan(d, actor, site, scan.digest, target);
  if (plan.kind === 'open') return d;
  const next = plan.kind === 'create' ? allocate() : null;
  const old = plan.kind === 'create' ? undefined : plan.old;
  const patientId = plan.kind === 'create' ? candidate.id : plan.patient.id;
  const link: BarcodeLink = {
    patientId,
    site,
    digest: scan.digest,
    fileId: scan.token,
    history: [...(old?.history ?? []), { at, doctorId: actor, action: old ? 'replace' : 'link' }],
  };
  return {
    ...d,
    ...(next
      ? {
          patients: [...d.patients, { ...candidate, doctorId: actor, code: next.code }],
          counters: { ...d.counters, patient: next.n },
        }
      : {}),
    barcodeLinks: [...(d.barcodeLinks ?? []).filter((b) => b.patientId !== patientId), link],
  };
}

// Chỉ luồng mở hồ sơ hoặc chụp ảnh được tạo bệnh nhân mới.
export type ScanScope = 'record' | 'active' | 'archive';
export type ScanDecision = { action: 'create' } | { action: 'open' | 'link' | 'photo'; patient: Patient };

export function checkScanScope(scope: ScanScope, plan: ScanDecision) {
  if (scope === 'record') return;
  if (plan.action !== 'open' || Boolean(plan.patient.archivedAt) !== (scope === 'archive'))
    throw new BarcodeError(
      scope === 'archive'
        ? 'Không tìm thấy hồ sơ đã lưu trữ cho mã này.'
        : 'Không tìm thấy hồ sơ đang theo dõi cho mã này.',
    );
}

// Không cho thay đổi đối tượng hoặc thao tác giữa lúc xem trước và lúc ghi.
export function assertSameScan(expected: ScanDecision, actual: ScanDecision) {
  if (
    expected.action !== actual.action ||
    (expected.action !== 'create' &&
      (actual.action === 'create' ||
        expected.patient.id !== actual.patient.id ||
        expected.patient.code !== actual.patient.code ||
        expected.patient.archivedAt !== actual.patient.archivedAt))
  )
    throw new BarcodeError('Hồ sơ đã thay đổi. Hãy quét lại.');
}

export function nativeDecision(
  d: Index,
  actor: string,
  site: string,
  digest: string,
  scope: ScanScope,
  target?: BarcodeTarget,
): ScanDecision {
  const plan = barcodePlan(d, actor, site, digest, target);
  const result: ScanDecision =
    plan.kind === 'create'
      ? { action: 'create' }
      : { action: plan.kind === 'replace' ? 'photo' : plan.kind, patient: plan.patient };
  checkScanScope(scope, result);
  return result;
}

export type NativeReview = {
  scan: Scan;
  plan: ScanDecision;
  target?: BarcodeTarget;
  scope: ScanScope;
  first: boolean;
};

// Loại đường dẫn và dữ liệu nhiều trường, không biến đổi mã hợp lệ.
export function checkPatientPayload(value: string) {
  if (
    !value.trim() ||
    value.length > 256 ||
    /^(?:[a-z][a-z0-9+.-]*:\/\/|https?:|mailto:|BEGIN:VCARD|\[|\{)/i.test(value.trim()) ||
    Array.from(value).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    throw new BarcodeError('Mã này không phải mã định danh đơn. Hãy quét mã bệnh nhân.');
}

export type CodeBounds = { origin: { x: number; y: number }; size: { width: number; height: number } };
export type CodeReading = { value: string; type: string; at: number; bounds: CodeBounds };
export function barcodeFrame(bounds: CodeBounds, side: number) {
  const x = bounds?.origin?.x,
    y = bounds?.origin?.y;
  const w = bounds?.size?.width,
    h = bounds?.size?.height;
  if (
    ![x, y, w, h, side].every(Number.isFinite) ||
    side <= 0 ||
    Math.min(w, h) < 2 ||
    x < 0 ||
    y < 0 ||
    x + w > side ||
    y + h > side
  )
    return 'frame';
  if (Math.max(w, h) < side * 0.2) return 'near';
  if (Math.max(w, h) > side * 0.88) return 'far';
  if (Math.abs(x + w / 2 - side / 2) > side * 0.22 || Math.abs(y + h / 2 - side / 2) > side * 0.22) return 'frame';
  return 'inside';
}

// Expo có thể giới hạn hai sự kiện giống nhau cách nhau 500 ms.
export function scanStability(first: CodeReading | null, next: CodeReading, side: number) {
  if (!first || next.at - first.at > 2000) return 'start';
  if (first.value !== next.value || first.type !== next.type) return 'multiple';
  const a = first.bounds,
    b = next.bounds;
  if (
    Math.abs(a.origin.x - b.origin.x) > side * 0.08 ||
    Math.abs(a.origin.y - b.origin.y) > side * 0.08 ||
    Math.abs(a.size.width - b.size.width) > side * 0.12 ||
    Math.abs(a.size.height - b.size.height) > side * 0.12
  )
    return 'start';
  return next.at - first.at < 350 ? 'hold' : 'ready';
}

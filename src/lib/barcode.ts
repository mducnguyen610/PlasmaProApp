import type { AppData, Patient } from './types';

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
  const doctor = d.accounts.find(a => a.id === actor);
  const p = d.patients.find(x => x.id === id);
  if (!doctor || doctor.role !== 'doctor' || doctor.locked || doctor.pendingApproval || !p || p.doctorId !== actor)
    throw new BarcodeError('Chỉ bác sĩ phụ trách được xem ảnh mã bệnh nhân.');
  return p;
}

// Repeat inside the serialized write. A second scan must never allocate a second patient.
export function barcodePlan(d: Index, actor: string, site: string, digest: string, target?: BarcodeTarget) {
  const doctor = d.accounts.find(a => a.id === actor);
  if (!doctor || doctor.role !== 'doctor' || doctor.locked || doctor.pendingApproval)
    throw new BarcodeError('Cần quyền bác sĩ.');
  const links = d.barcodeLinks ?? [];
  if (links.some(b => b.site !== site)) throw new BarcodeError('Cơ sở hiện tại không khớp với kho mã trên máy.');
  if (!/^[A-Za-z0-9_-]{43}$/.test(digest)) throw new BarcodeError('Mã không hợp lệ.');
  const hits = links.filter(b => b.digest === digest);
  if (hits.length > 1) throw new BarcodeError('Mã trùng hồ sơ. Cần kiểm tra dữ liệu.');
  const hit = hits[0];
  if (!target && !hit) return { kind: 'create' } as const;
  const patient = barcodeOwner(d, actor, target?.id ?? hit.patientId);
  const current = links.filter(b => b.patientId === patient.id);
  if (current.length > 1) throw new BarcodeError('Hồ sơ có nhiều liên kết. Cần kiểm tra dữ liệu.');
  if (!target) return { kind: 'open', patient } as const;
  if (patient.archivedAt) throw new BarcodeError('Hồ sơ đã lưu trữ. Không thể sửa ảnh mã.');
  if ((current[0]?.fileId ?? null) !== target.previous) throw new BarcodeError('Hồ sơ đã thay đổi. Mở lại hồ sơ để kiểm tra.');
  if (hit && hit.patientId !== target.id) throw new BarcodeError('Mã đã liên kết với hồ sơ khác.');
  if (current[0] && !hit) throw new BarcodeError('Mã vừa quét không khớp hồ sơ. Ảnh cũ được giữ nguyên.');
  return { kind: current[0] ? 'replace' : 'link', patient, old: current[0] } as const;
}

export function linkBarcode(d: AppData, actor: string, site: string, scan: Scan, target: BarcodeTarget | undefined,
  candidate: Patient, at: string, allocate: () => { code: string; n: number }): AppData {
  const plan = barcodePlan(d, actor, site, scan.digest, target);
  if (plan.kind === 'open') return d;
  const next = plan.kind === 'create' ? allocate() : null;
  const old = plan.kind === 'create' ? undefined : plan.old;
  const patientId = plan.kind === 'create' ? candidate.id : plan.patient.id;
  const link: BarcodeLink = {
    patientId, site, digest: scan.digest, fileId: scan.token,
    history: [...(old?.history ?? []), { at, doctorId: actor, action: old ? 'replace' : 'link' }],
  };
  return {
    ...d,
    ...(next ? { patients: [...d.patients, { ...candidate, doctorId: actor, code: next.code }],
      counters: { ...d.counters, patient: next.n } } : {}),
    barcodeLinks: [...(d.barcodeLinks ?? []).filter(b => b.patientId !== patientId), link],
  };
}

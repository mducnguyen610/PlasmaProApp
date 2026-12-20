// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng Node
import { BarcodeError } from './barcode.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng Node
import { codeOnlyPatient, nextPatientCode } from './captureRecord.ts';
import type { AppData, Patient } from './types';

// Liên kết thử nghiệm độc lập với kho ảnh đối chiếu của Android.
export interface DemoLink { patientId: string; digest: string; site: string; at: string }
export interface DemoScan { digest: string; target?: string; lookupOnly: boolean }
export type DemoPlan = { action: 'create' } | { action: 'open' | 'link'; patient: Patient };

export function demoPayload(value: string): string {
  // Mã thử nghiệm đơn, không nhận URL, JSON hoặc chuỗi nhiều trường.
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value)) throw new BarcodeError('Mã không hợp lệ. Dùng mã thử nghiệm như DEMO-001.');
  return value;
}

export function demoPlan(d: AppData, actor: string, site: string, scan: DemoScan): DemoPlan {
  const account = d.accounts.find(a => a.id === actor);
  if (!account || account.role !== 'doctor' || account.locked || account.pendingApproval) throw new BarcodeError('Cần quyền bác sĩ.');
  if (!/^[a-f0-9]{64}$/.test(scan.digest)) throw new BarcodeError('Mã không hợp lệ.');
  const links = d.demoBarcodeLinks ?? [];
  if (links.some(l => l.site !== site)) throw new BarcodeError('Mã trên máy thuộc cơ sở khác.');
  const hits = links.filter(l => l.digest === scan.digest);
  if (hits.length > 1) throw new BarcodeError('Mã trùng hồ sơ. Cần kiểm tra dữ liệu.');
  const hit = hits[0];
  if (scan.lookupOnly && (!hit || scan.target)) throw new BarcodeError('Không tìm thấy mã đã liên kết.');
  if (!hit && !scan.target) return { action: 'create' };
  if (hit && scan.target && hit.patientId !== scan.target) throw new BarcodeError('Mã đã liên kết với hồ sơ khác.');
  const patient = d.patients.find(p => p.id === (scan.target ?? hit.patientId));
  if (!patient || patient.doctorId !== actor) throw new BarcodeError('Không tìm thấy hồ sơ do bạn phụ trách.');
  if (patient.archivedAt && (scan.target || scan.lookupOnly)) throw new BarcodeError('Hồ sơ đã lưu trữ.');
  const current = links.filter(l => l.patientId === patient.id);
  if (current.length > 1 || (current.length && !hit)) throw new BarcodeError('Hồ sơ đã liên kết với mã khác.');
  return { action: hit ? 'open' : 'link', patient };
}

// Xét lại quyền và liên kết trong hàng đợi ghi. Không tạo hồ sơ khi quét trùng.
export function saveDemoLink(d: AppData, actor: string, site: string, scan: DemoScan, at: string,
  create: () => { id: string; researchCode: string; today: string }): AppData {
  const plan = demoPlan(d, actor, site, scan);
  if (plan.action === 'open') return d;
  const next = plan.action === 'create' ? nextPatientCode(d.patients, d.counters.patient) : null;
  const patient = plan.action === 'create'
    ? codeOnlyPatient({ ...create(), doctorId: actor, code: next!.code }) : plan.patient;
  return {
    ...d,
    ...(next ? { patients: [...d.patients, patient], counters: { ...d.counters, patient: next.n } } : {}),
    demoBarcodeLinks: [...(d.demoBarcodeLinks ?? []), { patientId: patient.id, digest: scan.digest, site, at }],
  };
}

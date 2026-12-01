/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 12.2): dòng hiển thị của một ảnh ở màn Hình ảnh. Hàm thuần.
 * Không có dữ liệu thì ghi rõ, không đổi thành 0 và không bịa kết quả AI.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { VERIFICATION_LABEL } from './captureRecord.ts';
import type { Patient, Wound, WoundImage } from './types.ts';

export interface ImageRow {
  id: string; capturedAt: string; patientCode: string; woundCode: string;
  detection: string; aiArea: number | null; aiAreaText: string; referenceArea: number | null; verification: string; source: string;
}

export function imageRow(im: WoundImage, patients: Pick<Patient, 'id' | 'code'>[], wounds: Pick<Wound, 'id' | 'code'>[], fmtArea: (n: number) => string): ImageRow {
  const cap = im.capture;
  const ai = cap?.automaticMeasurement.areaCm2 ?? null;
  const ref = im.verification ? im.verification.referenceAreaCm2 : im.areaCm2;
  return {
    id: im.id,
    capturedAt: cap?.capturedAt ?? im.captureDate,
    patientCode: patients.find((p) => p.id === im.patientId)?.code ?? 'Không rõ',
    woundCode: wounds.find((w) => w.id === im.woundId)?.code ?? 'Không rõ',
    detection: !cap ? 'Không có dữ liệu nhận diện' : cap.wound ? 'Đã khoanh vùng' : 'Không có kết quả',
    aiArea: ai,
    aiAreaText: ai !== null ? `${fmtArea(ai)} (chưa kiểm chứng)` : 'Không có',
    referenceArea: ref ?? null,
    verification: im.verification ? VERIFICATION_LABEL[im.verification.status] : 'Chưa kiểm chứng',
    source: !cap ? (im.source === 'patient' ? 'Bệnh nhân gửi' : 'Ảnh cũ') : cap.imageSource === 'gallery' ? 'Ảnh thư viện' : cap.ar ? 'Camera AR' : 'Camera thường',
  };
}

export type RangeKey = 'all' | '7' | '30' | '90';
export function inRange(row: { capturedAt: string }, range: RangeKey, today: string): boolean {
  if (range === 'all') return true;
  const since = new Date(Date.parse(today + 'T00:00:00Z') - Number(range) * 86400000).toISOString().slice(0, 10);
  return row.capturedAt.slice(0, 10) >= since;
}

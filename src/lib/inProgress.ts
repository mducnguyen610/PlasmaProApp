/**
 * 15/12/2026 (Trang chủ bác sĩ, mục "Việc cần làm"): công việc bác sĩ đang làm dở, để chạm vào tiếp tục đúng bệnh nhân, đúng vết,
 * đúng lần khám và đúng bước. Hàm thuần, chạy được bằng node.
 *
 * Bốn loại, chỉ lấy dữ liệu thực tế đang có, chỉ của chính bác sĩ, chỉ hồ sơ mình phụ trách chưa lưu trữ:
 * - Bộ ảnh đang chụp dở có bệnh nhân xác định.
 * - Phiếu đánh giá đang lưu nháp (evaluationDrafts, doctorId): mở lại đúng nháp (tham số nhap), nháp giữ ảnh, lần khám và bước.
 * - Gán nhãn ảnh đang làm dở (labelDrafts, by): mở lại buồng gán nhãn của đúng ảnh; màn đó hỏi Tiếp tục hoặc Bắt đầu lại.
 * Không có mục nào thì trả mảng rỗng (Trang chủ ẩn cả khối).
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { STEP_LABEL, type StepName } from './captureSteps.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { woundShortName, woundLocationText } from './woundLocation.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { doctorWoundName } from './woundIdentity.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { assessmentPages, catalogAt, currentCatalog } from './criteriaCatalog.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { assessmentSourceProblem, markSourceProblem } from './captureSet.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { patientTitle } from './patientIdentity.ts';
import type { AppData } from './types.ts';

/** Câu hỏi trước khi rời một lần khám đang làm dở, dùng chung ở buồng chụp và phiếu. */
export const LEAVE_VISIT = { title: 'Thoát lần khám này?', message: 'Lần khám chưa hoàn tất. Ảnh và phần đã điền được giữ để làm tiếp.' };

export type InProgressKind = 'capture_draft' | 'evaluation_draft' | 'label_draft' | 'open_visit';

export interface InProgressItem {
  key: string;
  kind: InProgressKind;
  /** Tên việc, ví dụ "Phiếu chưa hoàn tất". */
  title: string;
  /** Bệnh nhân · vết · lần khám. */
  context: string;
  identity: string;
  detail: string;
  /** Bước đang dừng, ví dụ "Bước 2/6". */
  step: string | null;
  /** Thời điểm cập nhật gần nhất (ISO), để xếp mới trước. */
  at: string;
  /** Đường dẫn Expo Router và tham số, màn gọi tự điều hướng. */
  href: { pathname: string; params: Record<string, string> };
}

type Data = Pick<AppData, 'patients' | 'wounds' | 'images' | 'evaluationDrafts' | 'labelDrafts' | 'visits' | 'captureDrafts' | 'captureSets' | 'criteriaCatalogs'>;

export function doctorInProgress(data: Data, doctorId: string | undefined, today: string): InProgressItem[] {
  if (!doctorId) return [];
  const mine = new Map(data.patients.filter((p) => p.doctorId === doctorId && !p.archivedAt).map((p) => [p.id, p]));
  const woundOf = new Map(data.wounds.map((w) => [w.id, w]));
  const visitOf = new Map((data.visits ?? []).map((v) => [v.id, v]));
  const out: InProgressItem[] = [];

  for (const d of data.captureDrafts ?? []) {
    if (d.by !== doctorId || !d.patientId || !d.shots.length) continue;
    const p = mine.get(d.patientId);
    const w = d.woundId ? woundOf.get(d.woundId) : undefined;
    if (!p || (d.woundId ? !w || w.patientId !== p.id || w.status === 'closed' || d.params.woundId !== w.id : d.params.bn !== p.id)) continue;
    const v = d.visitId ? visitOf.get(d.visitId) : undefined;
    if (v && v.patientId !== p.id) continue;
    const identity = patientTitle(p);
    const { kv, vt, ben, vung, mt } = d.params;
    const locationCode = {region:kv, site:vt, side:ben, area:vung} as Parameters<typeof woundLocationText>[0];
    const detail = w ? doctorWoundName(w, data) : kv && vt && ben
      ? woundShortName({locationCode, location:woundLocationText(locationCode, mt)}) : mt || 'Vết thương mới';
    const form = d.annotation?.inForm === false ? undefined : d.annotation?.criteria;
    const pages = form ? assessmentPages(catalogAt(data, form.version) ?? currentCatalog(data)).length : 0;
    const stage = form && d.shots.length === 5 ? (form.step >= pages ? 'Đang kiểm chứng' : 'Phiếu bước ' + (form.step+1) + '/' + pages) : d.annotation?.inForm === false ? 'Đo và gán nhãn' : '';
    out.push({ key: 'chup-' + d.id, kind: 'capture_draft', title: 'Lần khám chưa hoàn tất', context: identity + ' · ' + detail,
      identity, detail, step: [d.shots.length + '/5 ảnh', stage].filter(Boolean).join(' · '), at: d.updatedAt, href: { pathname: '/guided-capture', params: d.params } });
  }

  for (const d of data.evaluationDrafts ?? []) {
    const p = mine.get(d.patientId);
    const w = woundOf.get(d.woundId);
    if (d.doctorId !== doctorId || !p || !w || w.patientId !== p.id || w.status === 'closed') continue;
    if (d.imageId && assessmentSourceProblem(data, { woundId: w.id, imageId: d.imageId, visitId: d.visitId })) continue;
    const v = d.visitId ? visitOf.get(d.visitId) : undefined;
    if (v && v.patientId !== p.id) continue;
    const steps = d.criteria ? assessmentPages(catalogAt(data, d.criteria.version) ?? currentCatalog(data)).length : 0;
    const step = d.criteria ? (d.criteria.step >= steps ? 'Xem lại' : `Bước ${d.criteria.step + 1}/${steps}`) : null;
    out.push({
      key: `nhap-${d.id}`, kind: 'evaluation_draft', title: 'Phiếu chưa hoàn tất',
      identity: patientTitle(p),
      detail: doctorWoundName(w, data),
      context: [patientTitle(p), doctorWoundName(w, data)].filter(Boolean).join(' · '),
      step, at: d.updatedAt,
      href: { pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: d.id } },
    });
  }

  for (const l of data.labelDrafts ?? []) {
    const im = data.images.find((i) => i.id === l.imageId);
    const p = im ? mine.get(im.patientId) : undefined;
    const w = im ? woundOf.get(im.woundId) : undefined;
    if (l.by !== doctorId || !im || !p || !w || w.patientId !== p.id || im.status === 'excluded' ||
      im.replacedBy || markSourceProblem(data, im.id)) continue;
    out.push({
      key: `nhan-${l.imageId}`, kind: 'label_draft', title: 'Gán nhãn chưa hoàn tất',
      identity: patientTitle(p),
      detail: doctorWoundName(w, data),
      context: [patientTitle(p), doctorWoundName(w, data), im.id].join(' · '),
      step: STEP_LABEL[l.step as StepName] ?? null, at: l.at,
      href: { pathname: '/guided-capture', params: { woundId: w.id, anh: im.id, tu: 'ho-so' } },
    });
  }

  return out.sort((a, b) => b.at.localeCompare(a.at));
}

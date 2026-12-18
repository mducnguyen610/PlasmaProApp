/**
 * 15/12/2026 (Trang chủ bác sĩ, mục "Đang thực hiện"): công việc bác sĩ đang làm dở, để chạm vào tiếp tục đúng bệnh nhân, đúng vết,
 * đúng lần khám và đúng bước. Hàm thuần, chạy được bằng node.
 *
 * Bốn loại, chỉ lấy dữ liệu thực tế đang có, chỉ của chính bác sĩ, chỉ hồ sơ mình phụ trách chưa lưu trữ:
 * - Bộ ảnh đang chụp dở có bệnh nhân xác định.
 * - Phiếu đánh giá đang lưu nháp (evaluationDrafts, doctorId): mở lại đúng nháp (tham số nhap), nháp giữ ảnh, lần khám và bước.
 * - Gán nhãn ảnh đang làm dở (labelDrafts, by): mở lại buồng gán nhãn của đúng ảnh; màn đó hỏi Tiếp tục hoặc Bắt đầu lại.
 * - Lần khám chưa kết thúc: lượt có mã do bác sĩ bắt đầu trong hôm nay (giờ Việt Nam, cùng quy ước openVisit). Ứng dụng chưa có thao tác
 *   "kết thúc lần khám", nên lượt hôm nay là lượt còn mở; sang ngày sau không còn tính.
 * Không có mục nào thì trả mảng rỗng (Trang chủ ẩn cả khối).
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { STEP_LABEL, type StepName } from './captureSteps.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { openVisit, visitTime } from './visits.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { woundShortName } from './woundLocation.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { assessmentPages, catalogAt, currentCatalog } from './criteriaCatalog.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { assessmentSourceProblem, markSourceProblem } from './captureSet.ts';
import type { AppData } from './types.ts';

export type InProgressKind = 'capture_draft' | 'evaluation_draft' | 'label_draft' | 'open_visit';

export interface InProgressItem {
  key: string;
  kind: InProgressKind;
  /** Tên việc, ví dụ "Phiếu đánh giá nháp". */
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
    const identity = [p.code, w?.code, v?.code].filter(Boolean).join(' · ');
    const detail = w ? woundShortName(w) : d.params.mt || 'Vết thương mới';
    out.push({ key: 'chup-' + d.id, kind: 'capture_draft', title: 'Bộ ảnh nháp', context: identity + ' · ' + detail,
      identity, detail, step: d.shots.length + ' ảnh', at: d.updatedAt, href: { pathname: '/guided-capture', params: d.params } });
  }

  for (const d of data.evaluationDrafts ?? []) {
    const p = mine.get(d.patientId);
    const w = woundOf.get(d.woundId);
    if (d.doctorId !== doctorId || !p || !w || w.patientId !== p.id || w.status === 'closed') continue;
    if (d.imageId && assessmentSourceProblem(data, { woundId: w.id, imageId: d.imageId, visitId: d.visitId })) continue;
    const v = d.visitId ? visitOf.get(d.visitId) : undefined;
    const steps = d.criteria ? assessmentPages(catalogAt(data, d.criteria.version) ?? currentCatalog(data)).length : 0;
    const step = d.criteria ? (d.criteria.step >= steps ? 'Xem lại' : `Bước ${d.criteria.step + 1}/${steps}`) : null;
    out.push({
      key: `nhap-${d.id}`, kind: 'evaluation_draft', title: 'Phiếu đánh giá nháp',
      identity: p.code + ' · ' + w.code,
      detail: [woundShortName(w), v?.code].filter(Boolean).join(' · '),
      context: [p.code, `${woundShortName(w)} ${w.code}`, v?.code].filter(Boolean).join(' · '),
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
      key: `nhan-${l.imageId}`, kind: 'label_draft', title: 'Gán nhãn ảnh chưa xong',
      identity: p.code + ' · ' + w.code,
      detail: woundShortName(w),
      context: [p.code, `${woundShortName(w)} ${w.code}`, im.id].join(' · '),
      step: STEP_LABEL[l.step as StepName] ?? null, at: l.at,
      href: { pathname: '/guided-capture', params: { woundId: w.id, anh: im.id, tu: 'ho-so' } },
    });
  }

  for (const p of mine.values()) {
    const v = openVisit((data.visits ?? []).filter((r) => r.startedBy === doctorId), p.id, today);
    if (!v) continue;
    out.push({
      key: `luot-${v.id}`, kind: 'open_visit', title: 'Lần khám đang mở',
      identity: p.code + ' · ' + v.code, detail: 'Bắt đầu ' + visitTime(v.startedAt),
      context: `${p.code} · ${v.code} · bắt đầu ${visitTime(v.startedAt)}`,
      step: null, at: v.startedAt,
      href: { pathname: '/visits/[visitKey]', params: { visitKey: v.id, patientId: p.id } },
    });
  }

  return out.sort((a, b) => b.at.localeCompare(a.at));
}

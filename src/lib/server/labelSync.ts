/**
 * Nhãn trên ảnh (WoundImage.label) với phiên bản nhãn nghiên cứu trên máy chủ (bảng image_label). Hàm thuần, chạy được bằng node.
 *
 * Bốn trạng thái tách nhau, không suy cái này ra cái kia:
 * - labeled: mức gán nhãn đang hiện trên màn (labelState).
 * - confirmed: máy chủ có bản xác nhận của bác sĩ cho đúng nội dung nhãn đang hiện.
 * - qualityPass: chất lượng Đạt trong phiên bản nhãn trên máy chủ.
 * - eligible: đủ mọi điều kiện vào bộ dữ liệu theo máy chủ, gồm cả đồng ý nghiên cứu.
 */
import {
  EXPORT_BLOCKER_LABEL,
  labelState,
  missingForConfirm,
  TRAITS,
  type ExportBlocker,
  type ImageLabel,
  type LabelState,
} from '../images/imageLabel.ts';
import type { WoundImage } from '../types';

/** label_unsynced: nhãn trên ảnh khác phiên bản ở máy chủ, hoặc nhãn cũ ghi "đã xác nhận" mà máy chủ không có bản xác nhận. */
export type ResearchBlocker = ExportBlocker | 'label_unsynced';
export const RESEARCH_BLOCKER_LABEL: Record<ResearchBlocker, string> = {
  ...EXPORT_BLOCKER_LABEL,
  label_unsynced: 'Cần xác nhận lại nhãn để đưa vào dữ liệu nghiên cứu',
};
/** Phần máy chủ trả theo từng ảnh trong GET /patients/mine. version 0: chưa có phiên bản nhãn nào. */
export interface ImageResearch {
  version: number;
  confirmed: boolean;
  quality: 'pass' | 'fail' | null;
  confirmedAt: string | null;
  confirmedBy: string | null;
  blockers: ResearchBlocker[];
}

/** Nội dung gửi kèm khi nhãn đổi, theo CreateAnnotation của máy chủ. */
export type Annotation = Pick<
  ImageLabel,
  'imageType' | 'outline' | 'outlineSource' | 'traits' | 'note' | 'confidence' | 'quality' | 'qualityReason'
> & { baseVersion: number; confirmed: boolean };

/** Bỏ trường trống. Hai nhãn cùng nội dung thì cho cùng kết quả. */
function content(label: ImageLabel | undefined) {
  const traits = Object.fromEntries(
    TRAITS.flatMap(({ key }) => {
      const { level, note } = label?.traits?.[key] ?? {};
      return level || note ? [[key, { ...(level ? { level } : {}), ...(note ? { note } : {}) }]] : [];
    }),
  );
  return Object.fromEntries(
    Object.entries({
      imageType: label?.imageType,
      outline: label?.outline,
      outlineSource: label?.outlineSource,
      traits,
      note: label?.note,
      confidence: label?.confidence,
      quality: label?.quality,
      qualityReason: label?.quality === 'fail' ? label.qualityReason : undefined,
    }).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ) as Omit<Annotation, 'baseVersion' | 'confirmed'>;
}

/** Giới hạn của máy chủ cho một nhãn, kiểm trước khi gửi để báo đúng chỗ cần sửa. */
export function annotationProblem(label: ImageLabel | undefined): string | null {
  if (
    label?.outline &&
    (label.outline.length > 1000 || label.outline.some((p) => p.length !== 2 || !p.every((v) => v >= 0 && v <= 1)))
  )
    return 'Vùng vết cần tối đa 1000 điểm nằm trong ảnh.';
  if ((label?.note?.length ?? 0) > 2000) return 'Ghi chú nhãn dài quá 2000 ký tự.';
  if (TRAITS.some(({ key }) => (label?.traits?.[key]?.note?.length ?? 0) > 500))
    return 'Ghi chú của một tính chất dài quá 500 ký tự.';
  if (label?.quality === 'fail' && (label.qualityReason?.length ?? 0) > 200)
    return 'Lý do ảnh không đạt dài quá 200 ký tự.';
  return null;
}

/**
 * Phiên bản nhãn cần gửi khi đổi từ before sang after; null khi nhãn không đổi.
 * confirmed chỉ đúng khi chính thao tác này là xác nhận (confirmedAt mới). Xác nhận còn lại từ trước không được gửi lại như xác nhận mới.
 */
export function annotationFor(
  before: ImageLabel | undefined,
  after: ImageLabel | undefined,
  baseVersion: number,
): Annotation | null {
  const confirmed = !!after?.confirmedAt && after.confirmedAt !== before?.confirmedAt;
  const next = content(after);
  if (
    !confirmed &&
    !!before?.confirmedAt === !!after?.confirmedAt &&
    JSON.stringify(content(before)) === JSON.stringify(next)
  )
    return null;
  const problem = annotationProblem(after);
  if (problem) throw new Error(problem);
  return { ...next, baseVersion, confirmed };
}

export interface LabelStatus {
  labeled: LabelState;
  confirmed: boolean;
  qualityPass: boolean;
  eligible: boolean;
  /** Phần còn thiếu trên nhãn để bấm xác nhận được. Rỗng là đủ. */
  missing: string[];
  blockers: { code: ResearchBlocker; label: string }[];
}
/** Trạng thái để giao diện hiện. null: ảnh không thuộc hồ sơ máy chủ, dùng exportBlockers như trước. */
export function labelStatus(
  im: Pick<WoundImage, 'label' | 'status' | 'frameFit' | 'setRole' | 'research'>,
): LabelStatus | null {
  const r = im.research;
  if (!r) return null;
  return {
    labeled: labelState(im),
    confirmed: r.confirmed && !r.blockers.includes('label_unsynced'),
    qualityPass: r.quality === 'pass',
    eligible: r.blockers.length === 0,
    missing: im.setRole === 'supporting' ? [] : missingForConfirm(im.label),
    blockers: r.blockers.map((code) => ({ code, label: RESEARCH_BLOCKER_LABEL[code] })),
  };
}

/**
 * Thẻ "Cho bệnh nhân xem". Một công tắc công bố phiếu (lời dặn) cùng ảnh chính diện của lần đó; tắt thì thu lại cả hai.
 * Hàm thuần, chạy được bằng node. Quyền (bác sĩ phụ trách) do store kiểm.
 */
import type { AppData } from '../types.ts';

export interface EvaluationShare {
  shared: boolean;
  instructions: string;
}

export function applyShareEvaluation(
  d: AppData,
  evaluationId: string,
  share: EvaluationShare,
  ctx: { by: string; now: string },
): AppData {
  const ev = d.evaluations.find((e) => e.id === evaluationId);
  if (!ev) throw new Error('Không tìm thấy phiếu đánh giá.');
  const imageId = ev.criteria?.imageId ?? ev.imageId;
  // Chỉ đổi quyền ảnh khi công tắc đổi: sửa lời dặn không bật lại ảnh bác sĩ đã ẩn ở màn ảnh.
  const toggled = share.shared !== ev.visibleToPatient;
  return {
    ...d,
    evaluations: d.evaluations.map((e) =>
      e.id !== ev.id
        ? e
        : {
            ...e,
            visibleToPatient: share.shared,
            instructions: share.instructions.trim(),
            ...(e.criteria ? { criteria: { ...e.criteria, visibleToPatient: share.shared } } : {}),
          },
    ),
    images: !toggled
      ? d.images
      : d.images.map((im) => {
          if (im.id !== imageId || im.woundId !== ev.woundId) return im;
          if (!share.shared) return { ...im, sharedWithPatientAt: undefined, sharedWithPatientBy: undefined };
          if (im.status === 'excluded') return im;
          return {
            ...im,
            sharedWithPatientAt: im.sharedWithPatientAt ?? ctx.now,
            sharedWithPatientBy: im.sharedWithPatientBy ?? ctx.by,
          };
        }),
  };
}

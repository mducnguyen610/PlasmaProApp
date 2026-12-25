/**
 * Hai bản ứng dụng dựng từ cùng một kho mã. EXPO_PUBLIC_APP_VARIANT được đọc lúc dựng (app.config.js và gói JS), không đổi khi chạy.
 * - day-du (mặc định): ba vai trò, phác đồ, thiết bị, dữ liệu mô phỏng.
 * - thu-thap: chỉ bác sĩ chụp ảnh, gán nhãn, ghi nhận đồng ý và xuất dữ liệu; mở ra không có hồ sơ mẫu.
 * Giao diện hỏi theo tên chức năng (features), không so tên bản. Chi tiết: docs/huong-dan/hai-ban-ung-dung.md.
 */
export type Variant = 'day-du' | 'thu-thap';
export const variantOf = (value: string | undefined): Variant => value === 'thu-thap' ? 'thu-thap' : 'day-du';
export const VARIANT = variantOf(process.env.EXPO_PUBLIC_APP_VARIANT);

export const featuresOf = (variant: Variant) => {
  const full = variant === 'day-du';
  return {
    /** Phác đồ, buổi điều trị. */
    plan: full,
    /** Máy Plasma: danh sách, giao máy, theo dõi phiên. */
    devices: full,
    /** Vai trò bệnh nhân, quản trị viên và màn chọn vai trò. */
    roles: full,
    /** Hồ sơ và tài khoản mô phỏng có sẵn. */
    demoData: full,
    /** Bác sĩ ghi nhận phiếu đồng ý đã ký, thay cho tài khoản bệnh nhân. */
    paperConsent: !full,
    /** Bác sĩ tự xuất dữ liệu nghiên cứu. */
    doctorExport: !full,
  };
};
export const features = featuresOf(VARIANT);
export const APP_NAME = features.roles ? 'Plasma Pro' : 'Plasma Pro Thu thập';
/** Tên trên đầu Trang chủ: tên đủ của bản thu thập xuống hai dòng ở màn 390 px. */
export const HOME_TITLE = features.roles ? APP_NAME : 'Thu thập ảnh';

/** Màn được mở ở bản thu thập, theo tên tuyến gốc của Expo Router. Màn mới không có trong danh sách thì chỉ thuộc bản đầy đủ. */
const COLLECT_ROUTES = new Set([
  'index', '+not-found', 'doctor', 'patients/[id]', 'patients/new', 'patient-info',
  'capture', 'guided-capture', 'new-capture', 'images/[id]', 'compare/[woundId]', 'measurements/[id]',
  'wounds/[id]', 'wound-new/[patientId]', 'wound-edit/[id]', 'wound-cause/[id]', 'clinical-form', 'wound-assessments/[woundId]',
  'wound-history/[woundId]/index', 'wound-history/[woundId]/ban-ghi/[recordId]', 'wound-history/[woundId]/anh/[imageId]', 'visits/[visitKey]',
  'evaluate/[woundId]', 'evaluations/[id]', 'new-evaluation/[woundId]',
  'notifications', 'help', 'terms', 'compliance', 'criteria-survey', 'experience-survey',
]);
export const routeAllowed = (name: string, variant: Variant = VARIANT) => variant === 'day-du' || COLLECT_ROUTES.has(name);

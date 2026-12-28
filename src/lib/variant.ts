/**
 * Hai bản ứng dụng dựng từ cùng một kho mã. EXPO_PUBLIC_APP_VARIANT được đọc lúc dựng (app.config.js và gói JS), không đổi khi chạy.
 * - day-du (mặc định): ba vai trò, phác đồ, thiết bị, dữ liệu mô phỏng.
 * - thu-thap: chỉ bác sĩ chụp ảnh, gán nhãn và xuất dữ liệu; mở ra không có hồ sơ mẫu.
 * Giao diện hỏi theo tên chức năng (features), không so tên bản. Chi tiết: docs/huong-dan/hai-ban-ung-dung.md.
 */
export type Variant = 'day-du' | 'thu-thap';
export const variantOf = (value: string | undefined): Variant => (value === 'thu-thap' ? 'thu-thap' : 'day-du');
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
    /** Ứng dụng ghi nhận đồng ý nghiên cứu và chỉ xuất ảnh đã có đồng ý. Ở bản thu thập, bác sĩ hỏi bệnh nhân trực tiếp ngoài ứng dụng. */
    consent: full,
    /** Bác sĩ tự xuất dữ liệu nghiên cứu. */
    doctorExport: !full,
  };
};
export const features = featuresOf(VARIANT);
export const APP_NAME = features.roles ? 'Plasma Pro' : 'Plasma Pro Thu thập';
/** Tên hiện ở đầu Trang chủ của mọi vai trò. */
export const HOME_TITLE = features.roles ? APP_NAME : 'Thu thập ảnh';

/** Màn được mở ở bản thu thập, theo tên tuyến gốc của Expo Router. Màn mới không có trong danh sách thì chỉ thuộc bản đầy đủ. */
const COLLECT_ROUTES = new Set([
  'index',
  '+not-found',
  'doctor',
  'patients/[id]',
  'patients/new',
  'patient-info',
  'capture',
  'guided-capture',
  'images/[id]',
  'compare/[woundId]',
  'wounds/[id]',
  'wound-new/[patientId]',
  'wound-edit/[id]',
  'wound-cause/[id]',
  'clinical-form',
  'wound-history/[woundId]/index',
  'visits/[visitKey]',
  'evaluate/[woundId]',
  'evaluations/[id]',
  'new-evaluation/[woundId]',
  'notifications',
  'help',
  'terms',
  'compliance',
  'criteria-survey',
  'experience-survey',
]);
export const routeAllowed = (name: string, variant: Variant = VARIANT) =>
  variant === 'day-du' || COLLECT_ROUTES.has(name);

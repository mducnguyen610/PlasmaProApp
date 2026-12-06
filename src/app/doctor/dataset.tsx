import { Redirect } from 'expo-router';

/**
 * 02/12/2026 (dashboard và điều hướng bác sĩ): màn Dữ liệu của bác sĩ đã gộp vào Hình ảnh (một danh sách ảnh duy nhất, cùng bộ lọc
 * nguyên nhân, kiểm chứng, trạng thái dữ liệu, số liệu và tiêu chí đủ điều kiện). Tuyến này giữ lại để liên kết cũ không hỏng:
 * mở /doctor/dataset sẽ chuyển sang /doctor/images. Màn Dữ liệu và chức năng xuất của quản trị (/admin/dataset) không đổi.
 */
export default function DoctorDataRedirect() {
  return <Redirect href="/doctor/images" />;
}

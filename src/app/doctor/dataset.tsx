import { Redirect } from 'expo-router';

import TechnicalDataset from '@/app/admin/dataset';
import { features } from '@/lib/variant';

/**
 * Bản thu thập: bác sĩ tự xuất dữ liệu bằng cùng màn Dữ liệu với quản trị viên.
 * Bản đầy đủ: màn Dữ liệu của bác sĩ đã gộp vào Hình ảnh từ 02/12/2026, tuyến này giữ lại để liên kết cũ không hỏng.
 */
export default function DoctorDataset() {
  return features.doctorExport ? <TechnicalDataset /> : <Redirect href="/doctor/images" />;
}

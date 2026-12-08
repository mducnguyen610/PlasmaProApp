/**
 * 08/12/2026: bảng tra cứu sự cố dùng chung (tham khảo cách trình bày của tài liệu Minuteful for Wound tr. 60: sự cố, ý nghĩa, cách xử lý).
 * Màn xảy ra lỗi dùng đúng thông điệp ở đây và nút hành động tương ứng (IssueNotice); màn Trợ giúp hiện cả bảng.
 */
export type IssueCode = 'camera_denied' | 'camera_unavailable' | 'ai_failed' | 'battery_low' | 'storage_low' | 'save_failed' | 'send_failed' | 'send_no_server';
export type IssueAction = 'open_settings' | 'retry_camera' | 'pick_library' | 'retake' | 'manual_measure' | 'retry_save' | 'resend' | 'contact_doctor' | 'continue';

export interface IssueEntry { code: IssueCode; problem: string; meaning: string; fix: string; actions: IssueAction[]; who: 'doctor' | 'patient' | 'both' }

export const ISSUES: readonly IssueEntry[] = [
  { code: 'camera_denied', who: 'both', problem: 'Ứng dụng chưa được phép dùng camera',
    meaning: 'Quyền camera đang tắt nên không mở được camera để chụp.',
    fix: 'Mở Cài đặt của điện thoại, bật quyền Camera cho Plasma Pro rồi quay lại. Có thể chọn ảnh có sẵn trong thư viện thay cho chụp trực tiếp.',
    actions: ['open_settings', 'pick_library'] },
  { code: 'camera_unavailable', who: 'both', problem: 'Camera không dùng được',
    meaning: 'Camera đang bị ứng dụng khác dùng, chưa trả hình, hoặc điện thoại không có camera phù hợp.',
    fix: 'Đóng ứng dụng khác đang dùng camera rồi mở lại camera. Nếu vẫn lỗi, chọn ảnh có sẵn hoặc khởi động lại điện thoại.',
    actions: ['retry_camera', 'pick_library'] },
  { code: 'ai_failed', who: 'doctor', problem: 'Không nhận diện hoặc không đo được trên ảnh',
    meaning: 'Mô-đun nhận diện hoặc phép đo không trả kết quả cho ảnh này. Ảnh vẫn dùng được, chỉ thiếu số tự động.',
    fix: 'Xem lại ảnh; chụp lại nếu ảnh chưa rõ. Nếu ảnh đạt, khoanh viền thủ công và nhập số đo tay.',
    actions: ['retake', 'manual_measure'] },
  { code: 'battery_low', who: 'both', problem: 'Pin yếu',
    meaning: 'Pin còn từ 20% trở xuống. Điện thoại có thể tắt giữa lúc chụp hoặc lưu ảnh.',
    fix: 'Cắm sạc trước khi chụp. Vẫn chụp được nếu cần, ảnh lưu ngay khi bấm lưu.',
    actions: ['continue'] },
  { code: 'storage_low', who: 'both', problem: 'Sắp hết dung lượng',
    meaning: 'Bộ nhớ trống dưới 200 MB. Ảnh mới có thể không lưu được.',
    fix: 'Xóa bớt ảnh, video hoặc ứng dụng không cần trên điện thoại rồi chụp. Đây là cảnh báo trước, ảnh chưa bị mất.',
    actions: ['continue'] },
  { code: 'save_failed', who: 'both', problem: 'Không lưu được ảnh',
    meaning: 'Ghi vào bộ nhớ máy thất bại (thường do hết dung lượng). Ảnh và phần đã nhập chưa được lưu nhưng vẫn còn trên màn hình.',
    fix: 'Giải phóng dung lượng rồi bấm Thử lại. Không thoát màn hình trước khi lưu xong.',
    actions: ['retry_save'] },
  { code: 'send_failed', who: 'patient', problem: 'Gửi ảnh thất bại',
    meaning: 'Mất mạng hoặc nơi nhận không phản hồi. Ảnh vẫn nằm trên điện thoại, chưa tới bác sĩ.',
    fix: 'Kiểm tra Wi-Fi hoặc dữ liệu di động rồi bấm Gửi lại. Nếu vẫn không gửi được, liên hệ bác sĩ hoặc cơ sở điều trị.',
    actions: ['resend', 'contact_doctor'] },
  { code: 'send_no_server', who: 'patient', problem: 'Ảnh mới lưu trên điện thoại',
    meaning: 'Bản ứng dụng này chưa kết nối máy chủ nhận ảnh, nên ảnh chưa được gửi đi. Bác sĩ chỉ thấy ảnh khi xem trên chính điện thoại này.',
    fix: 'Mang điện thoại khi tái khám, hoặc liên hệ bác sĩ nếu vết thương có thay đổi đáng lo.',
    actions: ['contact_doctor'] },
];
export const issue = (code: IssueCode): IssueEntry => ISSUES.find((x) => x.code === code)!;

export const ACTION_LABEL: Record<IssueAction, string> = {
  open_settings: 'Mở cài đặt', retry_camera: 'Mở lại camera', pick_library: 'Chọn ảnh có sẵn', retake: 'Chụp lại',
  manual_measure: 'Nhập số đo tay', retry_save: 'Thử lại', resend: 'Gửi lại', contact_doctor: 'Liên hệ bác sĩ', continue: 'Vẫn tiếp tục',
};

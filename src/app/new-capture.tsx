import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * 15/12/2026 (chọn vị trí trước khi chụp): bỏ màn chọn hai luồng. "Chụp ảnh mới" mở thẳng màn chọn bệnh nhân rồi vết thương
 * (/capture): chọn vết đang theo dõi (luồng B) hoặc "Thêm vết thương mới" (luồng A). Đường dẫn cũ giữ để liên kết đã lưu vẫn mở được.
 */
export default function NewCaptureRedirect() {
  const { bn } = useLocalSearchParams<{ bn?: string }>();
  return <Redirect href={bn ? { pathname: '/capture', params: { bn } } : '/capture'} />;
}

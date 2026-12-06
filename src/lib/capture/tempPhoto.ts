import { Platform } from 'react-native';

/**
 * 01/12/2026 (mục 4, A2): ảnh vừa chụp chưa thuộc hồ sơ là dữ liệu tạm. Ảnh chỉ nằm trong bộ nhớ của màn chụp (không ghi vào dữ liệu,
 * không đặt tên theo bệnh nhân); khi hủy, chụp lại hoặc lưu xong (đã chép sang thư mục ảnh của ứng dụng) thì xóa tệp tạm.
 * Chỉ xóa tệp trong thư mục bộ nhớ đệm của ứng dụng (camera, AR, bộ chọn ảnh chép vào đó); không bao giờ xóa ảnh gốc trong thư viện.
 */
export function isAppTempUri(uri: string | null | undefined): boolean {
  if (!uri) return false;
  if (uri.startsWith('blob:')) return true;
  return uri.startsWith('file://') && /\/(cache|Caches|tmp)\//i.test(uri);
}

export async function discardTempPhoto(uris: (string | null | undefined)[]): Promise<void> {
  for (const uri of uris) {
    if (!isAppTempUri(uri)) continue;
    try {
      if (Platform.OS === 'web') { if (uri!.startsWith('blob:')) URL.revokeObjectURL(uri!); continue; }
      const { File } = await import('expo-file-system');
      const f = new File(uri!);
      if (f.exists) f.delete();
    } catch {
      // Dọn dẹp tệp tạm không ảnh hưởng dữ liệu; lỗi xóa không chặn thao tác.
    }
  }
}

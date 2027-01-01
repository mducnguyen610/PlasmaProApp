import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

type Options = { mimeType: string; UTI?: string; dialogTitle?: string };

const native =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<{ share(url: string, mimeType: string, title: string | null): Promise<void> }>(
        'PlasmaShare',
      )
    : null;

/**
 * Mở bảng chia sẻ của máy. Trên Android, expo-sharing chờ bảng này báo lại. Có ứng dụng nhận tệp (ZArchiver) đóng luôn màn hình
 * của app nên tin báo không về, và mọi lần chia sẻ sau đều bị từ chối. Mô-đun riêng mở bảng tách khỏi app và không chờ.
 * Bản cài cũ chưa có mô-đun thì nói rõ cách xử lý.
 */
export async function shareFile(uri: string, options: Options): Promise<void> {
  if (native) return native.share(uri, options.mimeType, options.dialogTitle ?? null);
  const Sharing = await import('expo-sharing');
  try {
    await Sharing.shareAsync(uri, options);
  } catch (error) {
    if (/another share request/i.test(String(error)))
      throw new Error('Lần chia sẻ trước chưa đóng. Hãy tắt hẳn ứng dụng rồi mở lại.');
    throw error;
  }
}

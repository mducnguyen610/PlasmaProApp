import { Platform } from 'react-native';
import { scanFromURLAsync, type CameraView, type BarcodeScanningResult, type BarcodeType } from 'expo-camera';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { BarcodeError } from './barcode';
import { demoCrop } from './demoBarcode';

export async function captureDemoCode(camera: CameraView, event: BarcodeScanningResult, side: number) {
  const picture = await camera.takePictureAsync({ pictureRef: true, quality: 1, exif: false });
  try {
    const rect = demoCrop(event.bounds, side, picture.width, picture.height, Platform.OS === 'android');
    const context = ImageManipulator.manipulate(picture);
    try {
      context.crop(rect);
      if (Math.max(rect.width, rect.height) > 1280)
        context.resize(rect.width > rect.height ? { width: 1280 } : { height: 1280 });
      const image = await context.renderAsync();
      try {
        const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.92, base64: true });
        try {
          if (!result.base64) throw new BarcodeError('Không tạo được ảnh mã. Hãy quét lại.');
          // Bộ đọc ảnh tĩnh của Expo Camera trên iOS chỉ hỗ trợ QR.
          if (Platform.OS === 'android' || event.type === 'qr') {
            const codes = await scanFromURLAsync(result.uri, [event.type as BarcodeType]);
            if (codes.length !== 1 || (codes[0].raw ?? codes[0].data) !== (event.raw ?? event.data))
              throw new BarcodeError('Ảnh chưa khớp mã vừa quét. Giữ yên máy và quét lại.');
          }
          return result.base64;
        } finally {
          new File(result.uri).delete();
        }
      } finally {
        image.release();
      }
    } finally {
      context.release();
    }
  } finally {
    picture.release();
  }
}

// Tách khỏi thư mục ảnh vết thương. Chỉ lưu tên ngẫu nhiên trong chỉ mục.
function photoFile(id: string) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new BarcodeError('Ảnh mã không hợp lệ.');
  const dir = new Directory(Paths.document, 'demo-barcode');
  if (!dir.exists) dir.create({ idempotent: true });
  return new File(dir, id + '.jpg');
}

export async function writeDemoPhoto(id: string, bytes: string) {
  const file = photoFile(id);
  file.create();
  try {
    await file.write(bytes, { encoding: 'base64' });
    if (!file.size) throw new Error('Empty crop');
  } catch (error) {
    removeDemoPhoto(id);
    throw error;
  }
}

export function removeDemoPhoto(id: string) {
  try {
    const file = photoFile(id);
    file.delete();
  } catch {
    /* Không làm mất liên kết mới nếu dọn ảnh cũ thất bại. */
  }
}

export function readDemoPhoto(id: string) {
  return photoFile(id).base64();
}

// Chạy sau khi đọc thành công chỉ mục, trước khi cho phép quét.
// Thu hồi tệp còn sót nếu ứng dụng bị đóng giữa lúc ghi ảnh và ghi liên kết.
export function pruneDemoPhotos(links: { fileId?: string }[]) {
  try {
    const dir = new Directory(Paths.document, 'demo-barcode');
    if (!dir.exists) return;
    const keep = new Set(links.map((link) => link.fileId));
    for (const entry of dir.list()) {
      const id = entry.name.match(/^([a-f0-9-]{36})\.jpg$/)?.[1];
      if (id && entry instanceof File && !keep.has(id)) removeDemoPhoto(id);
    }
  } catch {
    /* Thử lại ở lần mở tiếp theo. */
  }
}

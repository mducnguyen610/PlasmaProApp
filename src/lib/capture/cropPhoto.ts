import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { PickedPhoto } from '../images/photos';
import type { ARCaptureData } from './ar';
import { centerCrop, cropIntrinsics } from './square';
import { discardTempPhoto } from './tempPhoto';

type Shot = PickedPhoto & { ar?: ARCaptureData };

export function discardShot(photo: Shot) {
  return discardTempPhoto([photo.uri, photo.ar?.depth?.uri, photo.ar?.depth?.confidenceUri]);
}

// Chỉ nhận ảnh tạm vừa chụp. Bản đồ chiều sâu giữ hệ tọa độ cảm biến.
// Cắt giữa ảnh về đúng tỷ lệ khung ngắm, không thu nhỏ. Ảnh đã đúng tỷ lệ thì giữ nguyên tệp gốc.
export async function cropPhoto(photo: Shot, ratio: number): Promise<Shot> {
  const { width, height, ar } = photo;
  let output: string | undefined;
  try {
    const crop = centerCrop(width, height, ratio);
    if (crop.width === width && crop.height === height) return photo;
    const context = ImageManipulator.manipulate(photo.uri);
    try {
      context.crop(crop);
      const rendered = await context.renderAsync();
      try {
        const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 1 });
        output = result.uri;
        if (result.width !== crop.width || result.height !== crop.height)
          throw new Error('Ảnh chưa đúng khung ngắm. Hãy chụp lại.');
        return {
          ...photo,
          uri: output,
          ext: 'jpg',
          width: result.width,
          height: result.height,
          ar: ar && { ...ar, intrinsics: cropIntrinsics(ar.intrinsics, width, height, ratio) },
        };
      } finally {
        rendered.release();
      }
    } finally {
      context.release();
    }
  } catch (error) {
    await discardShot(photo);
    if (output) await discardTempPhoto([output]);
    throw error;
  } finally {
    if (output && output !== photo.uri) await discardTempPhoto([photo.uri]);
  }
}

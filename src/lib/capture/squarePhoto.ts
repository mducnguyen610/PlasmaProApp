import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { PickedPhoto } from '../photos';
import type { ARCaptureData } from './ar';
import { squareCrop, squareIntrinsics } from './square';
import { discardTempPhoto } from './tempPhoto';

type Shot = PickedPhoto & { ar?: ARCaptureData };

export function discardShot(photo: Shot) {
  return discardTempPhoto([photo.uri, photo.ar?.depth?.uri, photo.ar?.depth?.confidenceUri]);
}

// Chỉ nhận ảnh tạm vừa chụp. Bản đồ chiều sâu giữ hệ tọa độ cảm biến.
// tagged: điểm ảnh chưa xoay, chỉ có thẻ hướng. Ảnh vuông vẫn phải ghi lại để mọi bộ đọc thấy cùng một chiều.
export async function squarePhoto(photo: Shot, tagged = false): Promise<Shot> {
  const { width, height, ar } = photo;
  let output: string | undefined;
  try {
    const crop = squareCrop(width, height);
    if (width === height && !tagged) return photo;
    const context = ImageManipulator.manipulate(photo.uri);
    try {
      context.crop(crop);
      const rendered = await context.renderAsync();
      try {
        const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 1 });
        output = result.uri;
        if (result.width !== crop.width || result.height !== crop.height) throw new Error('Ảnh chưa đúng khung vuông. Hãy chụp lại.');
        return { ...photo, uri: output, ext: 'jpg', width: result.width, height: result.height,
          ar: ar && { ...ar, intrinsics: squareIntrinsics(ar.intrinsics, width, height) } };
      } finally { rendered.release(); }
    } finally { context.release(); }
  } catch (error) {
    await discardShot(photo);
    if (output) await discardTempPhoto([output]);
    throw error;
  } finally {
    if (output && output !== photo.uri) await discardTempPhoto([photo.uri]);
  }
}

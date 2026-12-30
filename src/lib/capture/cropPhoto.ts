import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { PickedPhoto } from '../images/photos';
import { centerCrop } from './square';
import { discardTempPhoto } from './tempPhoto';

export function discardShot(photo: PickedPhoto) {
  return discardTempPhoto([photo.uri]);
}

// Chỉ nhận ảnh tạm vừa chụp.
// Cắt giữa ảnh về đúng tỷ lệ khung ngắm, không thu nhỏ. Ảnh đã đúng tỷ lệ thì giữ nguyên tệp gốc.
export async function cropPhoto(photo: PickedPhoto, ratio: number): Promise<PickedPhoto> {
  const { width, height } = photo;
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

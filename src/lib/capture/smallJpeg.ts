import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { discardTempPhoto } from './tempPhoto';

/** Chỉ sở hữu bản thu nhỏ. Ảnh nguồn có thể là ảnh hồ sơ hoặc ảnh đang chờ lưu. */
export async function smallJpeg(uri: string, width: number, compress: number) {
  const context = ImageManipulator.manipulate(uri);
  let temp: string | undefined;
  try {
    context.resize({ width });
    const rendered = await context.renderAsync();
    try {
      const small = await rendered.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
      temp = small.uri;
      return small.base64;
    } finally {
      rendered.release();
    }
  } finally {
    try {
      context.release();
    } finally {
      if (temp && temp !== uri) await discardTempPhoto([temp]);
    }
  }
}

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { detectStamp, type StampResult } from './stampDetect';
import { discardTempPhoto } from './tempPhoto';

export async function readStamp(uri: string, w: number, h: number): Promise<StampResult> {
  const context = ImageManipulator.manipulate(uri);
  try {
    if (Math.max(w, h) > 800) context.resize(w >= h ? { width: 800 } : { height: 800 });
    const image = await context.renderAsync();
    try {
      const tmp = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.95, base64: true });
      try {
        const bytes = Uint8Array.from(atob(tmp.base64!), c => c.charCodeAt(0));
        const decoded = decode(bytes, { useTArray: true, maxResolutionInMP: 1, maxMemoryUsageInMB: 48 });
        return detectStamp(decoded.data, decoded.width, decoded.height);
      } finally {
        if (tmp.uri !== uri) await discardTempPhoto([tmp.uri]);
      }
    } finally { image.release(); }
  } finally { context.release(); }
}

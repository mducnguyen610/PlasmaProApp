/**
 * Ảnh của hồ sơ máy chủ tải theo lúc cần: danh sách dùng ảnh thu nhỏ, màn xem ảnh tải ảnh gốc.
 * Ảnh thu nhỏ chỉ để nhìn. Mọi phép đo, phân tích màu, đánh dấu phải dùng originalUri.
 */
import { useEffect } from 'react';

import { NO_IMAGE } from '../capture/draftSync';
import { DEMO_ASSETS } from '../seed';
import type { WoundImage } from '../types';

type Ask = (id: string, thumb: boolean) => void;
let ask: Ask = () => {};
/** store.tsx nối nơi tải ảnh. Ảnh lưu trên máy không cần tải. */
export const connectPhotos = (next: Ask) => {
  ask = next;
};

/** Tệp gốc, hoặc null khi chưa tải xong. */
export const originalUri = (image?: Pick<WoundImage, 'uri'> | null) =>
  image?.uri && image.uri !== NO_IMAGE ? image.uri : null;

/** Nguồn ảnh để hiện, tự tải phần còn thiếu. thumb: ô nhỏ trong danh sách. Trong lúc chờ ảnh gốc thì hiện ảnh thu nhỏ. */
export function usePhotoSource(image: WoundImage | undefined, thumb = false): number | { uri: string } {
  const id = image?.id;
  // Chỉ ảnh từ máy chủ có thumbUri (NO_IMAGE khi chưa tải).
  const missing = !!image?.thumbUri && !originalUri(image) && (!thumb || image.thumbUri === NO_IMAGE);
  useEffect(() => {
    if (missing && id) ask(id, thumb);
  }, [missing, id, thumb]);
  const small = image?.thumbUri && image.thumbUri !== NO_IMAGE ? image.thumbUri : null;
  const uri = (thumb ? (small ?? image?.uri) : (originalUri(image) ?? small ?? image?.uri)) ?? null;
  // Ảnh mẫu không còn trong bản dựng thì hiện khung "đã ngừng sử dụng".
  return uri ? { uri } : (DEMO_ASSETS[image?.demoAsset ?? 1] ?? DEMO_ASSETS[1]);
}
export const sourceKey = (source: number | { uri: string }) =>
  typeof source === 'number' ? String(source) : source.uri;

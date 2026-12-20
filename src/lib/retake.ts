import { confirmDanger } from './dialog';
import type { WoundImage } from './types';

export function retakeLabel(image: WoundImage) {
  return image.captureSetId ? 'Chụp lại cả bộ' : 'Chụp lại ảnh';
}

export function confirmRetake(image: WoundImage, wound: string, visit: string, proceed: () => void) {
  const label = retakeLabel(image);
  const target = image.captureSetId ? 'toàn bộ ảnh của vết này' : 'ảnh đang dùng';
  confirmDanger(`${label} của ${wound} trong ${visit}?`,
    `Khi lưu, ảnh mới sẽ thay ${target} trong ${visit}. Ảnh và nhãn cũ vẫn được giữ trong lịch sử.`,
    proceed, label, 'Hủy');
}

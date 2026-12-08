// Giai đoạn 1: bản cài tạm bọc bộ dò màu hiện có. Khi biết dạng mô-đun AI có sẵn, thay ở đây.

import { detectInPhoto } from '@/lib/capture/analyzeImage';
import { detectWound, DETECTOR_ID } from '@/lib/capture/woundDetect';

import type { WoundRecognizer } from './recognizer';
import { fromColorDetection } from './result';

export type { RecognitionResult } from './result';
export type { WoundRecognizer } from './recognizer';

const colorRecognizer: WoundRecognizer = {
  id: DETECTOR_ID,
  version: '1',
  kind: 'on_device',
  recognize: async (uri, opts) => fromColorDetection(await detectInPhoto(uri), DETECTOR_ID, '1', opts?.pixelAreaCm2),
  trackFrame: (data, width, height, channels) => detectWound(data, width, height, channels),
};

export function getRecognizer(): WoundRecognizer {
  return colorRecognizer;
}

/**
 * 07/12/2026 (FR9, kiểm thử): giả lập "AI không trả đường viền" cho ảnh vừa chụp trên bản web, để kiểm ca ảnh đủ nét mà không có viền
 * (bộ dò màu thử nghiệm luôn khoanh được vết trên khung camera giả vì cổng chụp đòi có vết). Chỉ đọc khóa localStorage
 * `plasmapro.test.aiOffAfterCapture` = '1' do kịch bản kiểm thử đặt; trên điện thoại không có localStorage nên không ảnh hưởng.
 * Không đổi bộ dò trực tiếp ở cổng chụp.
 */
export function aiOffAfterCaptureForTest(): boolean {
  try {
    return typeof globalThis !== 'undefined' && (globalThis as { localStorage?: Storage }).localStorage?.getItem('plasmapro.test.aiOffAfterCapture') === '1';
  } catch { return false; }
}

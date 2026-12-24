import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';
import { recognizeV5, V5_ID, V5_VERSION } from './v5';

import { detectInPhoto } from '@/lib/capture/analyzeImage';
import { detectWound, DETECTOR_ID } from '@/lib/capture/woundDetect';

import type { WoundRecognizer } from './recognizer';
import { fromColorDetection } from './result';

export { forTarget, V5_ID } from './v5';
export type { RecognitionResult } from './result';
export type { WoundRecognizer } from './recognizer';

const colorRecognizer: WoundRecognizer = {
  id: DETECTOR_ID,
  version: '2',
  kind: 'on_device',
  recognize: async (uri, opts) => fromColorDetection(await detectInPhoto(uri, opts?.framing),
    DETECTOR_ID, opts?.framing?.color?.status === 'estimated' ? '2+' + opts.framing.color.version : '2', opts?.pixelAreaCm2),
  trackFrame: (data, width, height, channels, stamps) => detectWound(data, width, height, channels, stamps),
};

const native = Platform.OS === 'android'
  ? requireOptionalNativeModule<{ segment(uri: string): Promise<string> }>('PlasmaSeg')
  : null;

// Camera trực tiếp vẫn dùng bộ dò màu nhẹ. V5 chỉ xử lý ảnh tĩnh trên Android.
const v5Recognizer: WoundRecognizer | null = native && {
  ...colorRecognizer,
  id: V5_ID,
  version: V5_VERSION,
  recognize: (uri, opts) => recognizeV5(() => native.segment(uri), () => colorRecognizer.recognize(uri, opts)),
};

export function getRecognizer(): WoundRecognizer {
  return v5Recognizer ?? colorRecognizer;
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

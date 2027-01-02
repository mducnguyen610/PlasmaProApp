import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';
import { offStamps, recognizeV5, V5_ID, V5_VERSION } from './v5';

import { detectInPhoto, refineInPhoto } from '@/lib/capture/analyzeImage';
import { onStamp } from '@/lib/capture/aim';
import { TRACE, traceStamp } from '@/lib/capture/stampTrace';
import { detectWound, DETECTOR_ID } from '@/lib/capture/woundDetect';

import type { WoundRecognizer } from './recognizer';
import { fromColorDetection, type RecognitionResult } from './result';
import { chooseAtTap, nothingAtTap } from './tap';

export { forTarget, V5_ID } from './v5';
export { TAP_ID } from './tap';
export type { RecognitionResult } from './result';
export type { WoundRecognizer } from './recognizer';

const colorRecognizer: WoundRecognizer = {
  id: DETECTOR_ID,
  version: '2',
  kind: 'on_device',
  recognize: async (uri, opts) => {
    const framing = await opts?.framing;
    return fromColorDetection(
      await detectInPhoto(uri, framing),
      DETECTOR_ID,
      framing?.color?.status === 'estimated' ? '2+' + framing.color.version : '2',
      opts?.pixelAreaCm2,
    );
  },
  trackFrame: (data, width, height, channels, stamps, recent) =>
    detectWound(data, width, height, channels, stamps, recent),
};

// Expo Go và bản dựng cũ không có mô-đun này, khi đó dùng bộ dò màu.
const native =
  Platform.OS !== 'web' ? requireOptionalNativeModule<{ segment(uri: string): Promise<string> }>('PlasmaSeg') : null;

// Camera trực tiếp vẫn dùng bộ dò màu nhẹ. V5 chỉ xử lý ảnh tĩnh, trên Android và iPhone.
const v5Recognizer: WoundRecognizer | null = native && {
  ...colorRecognizer,
  id: V5_ID,
  version: V5_VERSION,
  recognize: async (uri, opts) => {
    const mask = Promise.resolve().then(() => native.segment(uri));
    // Lỗi được xử lý trong recognizeV5, sau khi đọc xong tem.
    mask.catch((e) => traceStamp('wound', undefined, { v5Error: String(e) }));
    const framing = await opts?.framing;
    const result = await recognizeV5(
      () => mask,
      () => colorRecognizer.recognize(uri, { ...opts, framing }),
      framing?.mode === 'sections',
    );
    return offStamps(result, framing?.stamps ?? []);
  },
};

export function getRecognizer(): WoundRecognizer {
  return v5Recognizer ?? colorRecognizer;
}

/** Tìm viền quanh điểm bác sĩ chạm trên ảnh đã chụp. null: không có bờ đủ rõ ở điểm đó. */
export async function recognizeAt(
  base: RecognitionResult | null,
  photo: { uri: string; width: number; height: number },
  target: [number, number],
  stamps: import('@/lib/measure/stampCalibration').Quad[] = [],
  cancelled = () => false,
) {
  if (onStamp(target, stamps)) return null;
  const poly = await refineInPhoto(photo, target, cancelled).catch(() => null);
  return chooseAtTap(base, poly, target);
}

/** Nhận diện ảnh. Có điểm chạm trên màn chụp thì chỉ nhận viền tại điểm đó. */
export async function recognizePhoto(
  photo: { uri: string; width: number; height: number; target?: [number, number] },
  framing?: import('@/lib/capture/types').Framing | Promise<import('@/lib/capture/types').Framing>,
) {
  const started = Date.now();
  const base = await getRecognizer().recognize(photo.uri, { framing });
  if (TRACE) {
    const { stamps } = (await framing) ?? {};
    // Mọi vùng tìm được, để đếm số ảnh nhận đúng và so viền với tem. Diện tích là tỉ lệ trên toàn ảnh.
    const regions = [base, ...(base.alternatives ?? [])].filter((r) => r.found);
    traceStamp('wound', undefined, {
      photo: photo.uri.split('/').pop(),
      width: photo.width,
      height: photo.height,
      ms: Date.now() - started,
      model: base.modelId,
      found: base.found,
      confidence: base.confidence,
      regions: regions.slice(0, 5).map((r) => ({
        area: r.areaFraction,
        hull: r.hull.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]),
      })),
      stamps,
    });
  }
  const found = photo.target
    ? ((await recognizeAt(base, photo, photo.target, (await framing)?.stamps)) ?? nothingAtTap(base))
    : base;
  return { base, found };
}

/**
 * FR9, kiểm thử: giả lập "AI không trả đường viền" cho ảnh vừa chụp trên bản web, để kiểm ca ảnh đủ nét mà không có viền
 * (bộ dò màu thử nghiệm luôn khoanh được vết trên khung camera giả vì cổng chụp đòi có vết). Chỉ đọc khóa localStorage
 * `plasmapro.test.aiOffAfterCapture` = '1' do kịch bản kiểm thử đặt; trên điện thoại không có localStorage nên không ảnh hưởng.
 * Không đổi bộ dò trực tiếp ở cổng chụp.
 */
export function aiOffAfterCaptureForTest(): boolean {
  try {
    return (
      typeof globalThis !== 'undefined' &&
      (globalThis as { localStorage?: Storage }).localStorage?.getItem('plasmapro.test.aiOffAfterCapture') === '1'
    );
  } catch {
    return false;
  }
}

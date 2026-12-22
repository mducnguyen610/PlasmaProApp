import type { RecognitionResult } from '../ai/result';
// @ts-ignore TS5097: chạy kiểm thử trực tiếp bằng Node
import { V5_ID } from '../ai/v5.ts';
import type { AreaEstimate } from './ar';
// @ts-ignore TS5097: chạy kiểm thử trực tiếp bằng Node
import { DEFAULT_ROI } from './quality.ts';
import type { CaptureMetadata, Roi } from './types';

export function roiFrom(d: RecognitionResult | null): Roi {
  if (!d?.found || !d.box) return DEFAULT_ROI;
  const b = d.box, pad = 0.15;
  const x = Math.max(0, b.x - b.width * pad), y = Math.max(0, b.y - b.height * pad);
  return { x, y, width: Math.min(1 - x, b.width * (1 + 2 * pad)), height: Math.min(1 - y, b.height * (1 + 2 * pad)) };
}

export function otherRois(d: RecognitionResult | null) {
  return d?.found ? d.alternatives?.map(roiFrom) ?? [] : [];
}

/** Mô hình có trên máy có thể khác bộ dò đã chạy thành công trên ảnh này. */
export function automaticMeasurement(found: RecognitionResult | null, estimate: AreaEstimate | null,
  hasAr: boolean, detected: boolean): CaptureMetadata['automaticMeasurement'] {
  if (!estimate) return { areaCm2: null, status: 'unavailable', method: null,
    reasonCodes: [...(hasAr ? [] : ['GEOMETRY_UNAVAILABLE']), ...(detected ? [] : ['WOUND_NOT_DETECTED'])] };
  const v5 = found?.modelId === V5_ID;
  return { ...estimate, status: 'estimated_unvalidated', method: v5 ? 'ar_pinhole_v5_mask' : 'ar_pinhole_color_mask',
    reasonCodes: ['MEASUREMENT_PROFILE_UNVALIDATED', v5 ? 'V5_SEGMENTATION' : 'COLOR_SEGMENTATION_HEURISTIC'] };
}

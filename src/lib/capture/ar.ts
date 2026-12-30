// Ứng dụng không còn chụp bằng camera AR. Tệp này chỉ để đọc ảnh và bản nháp chụp bằng AR ở các bản trước.
// Khoảng cách và chiều sâu là metadata lần chụp, chưa phải phép đo diện tích đã kiểm chứng.

export type ARHitSource = 'plane' | 'estimated_plane' | 'depth' | 'feature_point';

export interface ARIntrinsics {
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

export interface ARCaptureData {
  framework: 'arkit' | 'arcore';
  sessionId: string;
  frameTimestampNs: number;
  trackingState: 'normal';
  /** Ảnh camera gốc được xoay bấy nhiêu độ (chiều kim đồng hồ) trước khi lưu. */
  imageRotationDeg: number;
  /** Nội tham số theo ảnh cảm biến gốc (chưa xoay). */
  sensorIntrinsics: ARIntrinsics;
  /** Nội tham số theo ảnh đã lưu. */
  intrinsics: ARIntrinsics;
  cameraPose: { translation?: number[]; rotation?: number[]; matrix?: number[] };
  viewMatrix: number[];
  projectionMatrix: number[];
  planesTracked: number;
  depthEnabled: boolean;
  centerHit?: {
    centerDistanceM: number;
    centerSource: ARHitSource;
    planeNormal?: number[];
    planeType?: string;
    focus?: number[];
  };
  cameraForward?: number[];
  ambientIntensity?: number;
  depth?: {
    uri: string;
    width: number;
    height: number;
    format: 'uint16_mm_le' | 'float32_m_le';
    orientation: 'sensor';
    centerMm?: number;
    confidenceUri?: string;
  };
}

export function distanceSource(source: ARHitSource | undefined) {
  switch (source) {
    case 'plane':
      return 'ar_plane' as const;
    case 'estimated_plane':
      return 'ar_estimated_plane' as const;
    case 'depth':
      return 'ar_depth' as const;
    case 'feature_point':
      return 'ar_feature_point' as const;
    default:
      return 'none' as const;
  }
}

export const HIT_SOURCE_LABEL: Record<ARHitSource, string> = {
  plane: 'mặt phẳng AR',
  estimated_plane: 'mặt phẳng ước lượng',
  depth: 'bản đồ chiều sâu',
  feature_point: 'điểm đặc trưng',
};

/** Góc giữa hướng nhìn camera và pháp tuyến bề mặt; 1 là song song hoàn toàn. */
export function tiltCos(forward?: number[], normal?: number[]): number | null {
  if (!forward || !normal || forward.length < 3 || normal.length < 3) return null;
  const f = Math.hypot(forward[0], forward[1], forward[2]),
    n = Math.hypot(normal[0], normal[1], normal[2]);
  if (!f || !n) return null;
  return Math.abs((forward[0] * normal[0] + forward[1] * normal[1] + forward[2] * normal[2]) / (f * n));
}

// ---- Ước lượng diện tích từ AR ----

export interface AreaEstimate {
  areaCm2: number;
  depthM: number;
  cosTilt: number | null;
}

/**
 * Mô hình camera lỗ kim: mỗi điểm ảnh ở độ sâu Z phủ (Z/fx)·(Z/fy) m² trên mặt phẳng song song với ảnh;
 * chia thêm cos(góc nghiêng) khi biết pháp tuyến bề mặt. Chỉ là ước lượng chưa kiểm chứng; bác sĩ xác nhận số cuối.
 */
export function estimateAreaCm2(args: {
  areaFraction: number;
  imageWidth: number;
  imageHeight: number;
  intrinsics: ARIntrinsics;
  distanceM: number;
  point: { x: number; y: number };
  planeNormal?: number[];
  cameraForward?: number[];
}): AreaEstimate | null {
  const { areaFraction, imageWidth: W, imageHeight: H, intrinsics: k, distanceM } = args;
  if (!(areaFraction > 0) || !(W > 0) || !(H > 0) || !(distanceM > 0) || !(k.fx > 0) || !(k.fy > 0) || !(k.width > 0))
    return null;
  const sx = W / k.width,
    sy = H / k.height;
  const fx = k.fx * sx,
    fy = k.fy * sy,
    cx = k.cx * sx,
    cy = k.cy * sy;
  const rx = (args.point.x * W - cx) / fx,
    ry = (args.point.y * H - cy) / fy;
  const depthM = distanceM / Math.sqrt(1 + rx * rx + ry * ry);
  const cosTilt = tiltCos(args.cameraForward, args.planeNormal);
  if (cosTilt !== null && cosTilt < 0.5) return null;
  const areaM2 = (areaFraction * W * H * depthM * depthM) / (fx * fy) / (cosTilt ?? 1);
  return { areaCm2: Math.round(areaM2 * 1e4 * 10) / 10, depthM, cosTilt };
}

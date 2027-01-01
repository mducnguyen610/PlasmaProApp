/**
 * Cổng điều kiện chụp. Chụp trực tiếp chỉ đòi camera sẵn sàng. Độ sáng và gợi ý viền được đo, nhắc trên màn
 * và ghi vào hồ sơ ảnh, không khóa nút chụp: bác sĩ quyết định. Tự chụp vẫn chờ đủ sáng (xem lightOk).
 *
 * - Trạng thái chưa xác định (ok = null) của điều kiện bắt buộc là CHẶN, không coi là đạt.
 * - Giao diện khóa nút chụp theo captureGate; hàm chụp gọi lại captureGate ngay lúc bấm (guardedCapture), nên gọi thẳng
 *   hàm chụp khi điều kiện chưa đạt cũng không tạo ảnh.
 * - Ảnh từ thư viện có kiểm tra riêng (galleryGate) trên ảnh tĩnh và nhãn nguồn riêng 'gallery_static', không mang nhãn ảnh chụp trực tiếp.
 * - Ảnh qua cổng chỉ là ảnh đạt điều kiện chụp, KHÔNG được coi là đạt yêu cầu lâm sàng.
 */

import type { LiveCheck } from './readiness';
import type { CaptureQuality } from './types';

/** ar_live chỉ còn ở ảnh và bản nháp của các bản trước. */
export type CaptureProfile = 'standard_live' | 'ar_live' | 'gallery_static';
export const CAPTURE_PROFILE_LABEL: Record<CaptureProfile, string> = {
  standard_live: 'Camera thường, chụp trực tiếp',
  ar_live: 'Camera AR, chụp trực tiếp',
  gallery_static: 'Ảnh từ thư viện (kiểm tra ảnh tĩnh)',
};

export interface GateCheck {
  key: string;
  label: string;
  ok: boolean | null;
  detail: string;
  required: boolean;
  issue?: LiveCheck['issue'];
}
export interface GateResult {
  profile: CaptureProfile;
  allowed: boolean;
  checks: GateCheck[];
  reasons: string[];
}

/** Bộ điều kiện bắt buộc của từng chế độ (để hiển thị và tài liệu). */
export const REQUIRED_CHECKS: Record<CaptureProfile, string[]> = {
  standard_live: ['camera'],
  ar_live: ['camera', 'tracking', 'light', 'distance'],
  gallery_static: ['decoded', 'light', 'sharpness'],
};

export interface LiveGateInput {
  /** Camera đã có khung hình, màn đang mở và ứng dụng đang ở tiền cảnh. */
  cameraReady: boolean;
  checks: LiveCheck[];
}

/** Cổng cho chụp trực tiếp: chỉ chặn khi camera chưa sẵn sàng. Các kiểm tra trên khung xem đi kèm để nhắc và lưu lại. */
export function captureGate({ cameraReady, checks }: LiveGateInput): GateResult {
  const camera: GateCheck = {
    key: 'camera',
    label: 'Camera',
    required: true,
    ok: cameraReady ? true : null,
    detail: cameraReady ? 'Sẵn sàng' : 'Camera chưa sẵn sàng. Chờ camera có hình hoặc mở lại camera.',
  };
  return {
    profile: 'standard_live',
    allowed: cameraReady,
    checks: [camera, ...checks.map((c) => ({ ...c, required: false }))],
    reasons: cameraReady ? [] : [`${camera.label}: ${camera.detail}`],
  };
}

/** Đủ sáng để tự chụp. Chưa đo được thì chưa tự chụp. Chụp tay không cần điều kiện này. */
/**
 * Bóng che chỉ kết luận được khi đã đọc tem, nên không chặn viền xanh. Sony XQ-AS52: cả 5 ảnh bị nhắc bóng che đều đọc được tem.
 * Ảnh đã chụp vẫn được kiểm ánh sáng riêng.
 */
export const lightOk = (gate: GateResult) =>
  gate.checks.some((c) => c.key === 'light' && (c.ok === true || c.issue === 'uneven'));

/** Cổng cho ảnh từ thư viện: nhận diện chỉ để gợi ý, đủ sáng, không chói, đủ nét, và phân tích được ảnh. */
export function galleryGate(input: {
  decoded: boolean;
  woundFound: boolean | null;
  quality: CaptureQuality | null;
}): GateResult {
  const q = input.quality;
  const metrics = q?.metrics ?? null;
  const checks: GateCheck[] = [
    {
      key: 'decoded',
      label: 'Đọc ảnh',
      required: true,
      ok: input.decoded ? true : false,
      detail: input.decoded ? 'Đọc được ảnh' : 'Không đọc được ảnh.',
    },
    {
      key: 'wound',
      label: 'Vết thương',
      required: false,
      ok: input.woundFound,
      detail: input.woundFound
        ? 'Đã khoanh vùng'
        : input.woundFound === false
          ? 'Chưa nhận diện được vết thương. Hãy khoanh thủ công.'
          : 'Chưa xác định.',
    },
    {
      key: 'light',
      label: 'Độ sáng',
      required: true,
      ok: !metrics ? null : q!.lighting !== 'warn',
      detail: !metrics
        ? 'Chưa phân tích được độ sáng.'
        : q!.lighting === 'warn'
          ? 'Vùng vết thương thiếu sáng hoặc bị chói.'
          : 'Không thấy thiếu sáng hay chói',
    },
    {
      key: 'sharpness',
      label: 'Độ nét',
      required: true,
      ok: !metrics ? null : q!.sharpness !== 'warn',
      detail: !metrics
        ? 'Chưa phân tích được độ nét.'
        : q!.sharpness === 'warn'
          ? 'Vùng vết thương ít chi tiết hoặc chưa rõ nét.'
          : 'Không thấy mờ',
    },
  ];
  const blocking = checks.filter((c) => c.required && c.ok !== true);
  return {
    profile: 'gallery_static',
    allowed: blocking.length === 0,
    checks,
    reasons: blocking.map((c) => `${c.label}: ${c.detail}`),
  };
}

/** Bản ghi cổng lưu kèm ảnh (CaptureMetadata.gate). Chỉ tạo được từ kết quả đã đạt. */
export interface GateRecord {
  profile: CaptureProfile;
  passed: true;
  checkedAt: string;
  checks: { key: string; ok: boolean | null; required: boolean }[];
}
export function gateRecord(r: GateResult, at: string): GateRecord {
  if (!r.allowed) throw new Error('Điều kiện chụp chưa đạt.');
  return {
    profile: r.profile,
    passed: true,
    checkedAt: at,
    checks: r.checks.map((c) => ({ key: c.key, ok: c.ok, required: c.required })),
  };
}
/** Kiểm lại bản ghi cổng ở kho dữ liệu: mọi điều kiện bắt buộc của chế độ có mặt và đạt. */
export function gateRecordValid(g: GateRecord | undefined | null): boolean {
  if (!g || g.passed !== true || !(g.profile in REQUIRED_CHECKS)) return false;
  return (
    REQUIRED_CHECKS[g.profile].every((k) => g.checks.some((c) => c.key === k && c.required && c.ok === true)) &&
    g.checks.every((c) => !(c.required && c.ok !== true))
  );
}

/** Khóa nút chụp: một lần chụp tại một thời điểm (chặn bấm liên tiếp). */
export function createShutter() {
  let locked = false;
  return {
    get locked() {
      return locked;
    },
    tryAcquire() {
      if (locked) return false;
      locked = true;
      return true;
    },
    release() {
      locked = false;
    },
  };
}
export type Shutter = ReturnType<typeof createShutter>;

export type GuardedOutcome<T> =
  { ok: true; value: T; gate: GateResult } | { ok: false; reason: 'locked' | 'blocked'; gate: GateResult | null };

/**
 * Chụp có kiểm: kiểm lại cổng NGAY LÚC BẤM (đọc trạng thái mới nhất qua evaluate), giữ khóa chụp trong lúc chụp.
 * Cổng chưa đạt thì không gọi capture. Đây là đường chụp duy nhất của màn chụp.
 */
export async function guardedCapture<T>(
  shutter: Shutter,
  evaluate: () => GateResult,
  capture: (gate: GateResult) => Promise<T>,
): Promise<GuardedOutcome<T>> {
  if (!shutter.tryAcquire()) return { ok: false, reason: 'locked', gate: null };
  try {
    const gate = evaluate();
    if (!gate.allowed) return { ok: false, reason: 'blocked', gate };
    const value = await capture(gate);
    return { ok: true, value, gate };
  } finally {
    shutter.release();
  }
}

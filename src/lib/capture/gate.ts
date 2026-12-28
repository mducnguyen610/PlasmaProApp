/**
 * Cổng điều kiện chụp. Đã bỏ hẳn chức năng "Vẫn chụp (bỏ qua kiểm tra)":
 * không còn tham số, nút hay đường thực thi nào cho chụp khi điều kiện bắt buộc chưa đạt.
 *
 * - Hai bộ điều kiện riêng: camera thường (standard_live) và camera AR (ar_live). Camera thường không bị đòi điều kiện chỉ AR có.
 * - Trạng thái chưa xác định (ok = null) của điều kiện bắt buộc là CHẶN, không coi là đạt.
 * - Giao diện khóa nút chụp theo captureGate; hàm chụp gọi lại captureGate ngay lúc bấm (guardedCapture), nên gọi thẳng
 *   hàm chụp khi điều kiện chưa đạt cũng không tạo ảnh.
 * - Ảnh từ thư viện có kiểm tra riêng (galleryGate) trên ảnh tĩnh và nhãn nguồn riêng 'gallery_static', không mang nhãn ảnh chụp trực tiếp.
 * - Ảnh qua cổng chỉ là ảnh đạt điều kiện chụp, KHÔNG được coi là đạt yêu cầu lâm sàng.
 */

import type { CaptureReadiness, LiveCheck } from './ar';
import type { CaptureQuality } from './types';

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
}
export interface GateResult {
  profile: CaptureProfile;
  allowed: boolean;
  checks: GateCheck[];
  reasons: string[];
}

/** Bộ điều kiện bắt buộc của từng chế độ (để hiển thị và tài liệu). */
export const REQUIRED_CHECKS: Record<CaptureProfile, string[]> = {
  standard_live: ['camera', 'light'],
  ar_live: ['camera', 'tracking', 'light', 'distance'],
  gallery_static: ['decoded', 'light', 'sharpness'],
};

export interface LiveGateInput {
  ar: boolean;
  /** Camera đã có khung hình, màn đang mở và ứng dụng đang ở tiền cảnh. */
  cameraReady: boolean;
  readiness: CaptureReadiness;
}

/** Cổng cho chụp trực tiếp. Lấy kết quả assessCapture, thêm điều kiện camera sẵn sàng, áp bộ điều kiện của chế độ. */
export function captureGate({ ar, cameraReady, readiness }: LiveGateInput): GateResult {
  const profile: CaptureProfile = ar ? 'ar_live' : 'standard_live';
  const required = new Set(REQUIRED_CHECKS[profile]);
  const camera: GateCheck = {
    key: 'camera',
    label: 'Camera',
    required: true,
    ok: cameraReady ? true : null,
    detail: cameraReady ? 'Sẵn sàng' : 'Camera chưa sẵn sàng. Chờ camera có hình hoặc mở lại camera.',
  };
  const live: GateCheck[] = readiness.checks
    // Camera thường: bỏ điều kiện chỉ AR có (theo dõi AR, khoảng cách, góc) khỏi danh sách để không đòi điều kiện không đo được.
    .filter((c: LiveCheck) => ar || (c.key !== 'tracking' && c.key !== 'distance' && c.key !== 'angle'))
    .map((c) => ({ key: c.key, label: c.label, ok: c.ok, detail: c.detail, required: required.has(c.key) }));
  const checks = [camera, ...live];
  // Mọi điều kiện bắt buộc của chế độ phải có mặt; thiếu là chưa xác định (chặn).
  for (const key of required)
    if (!checks.some((c) => c.key === key))
      checks.push({ key, label: key, ok: null, detail: 'Chưa xác định được điều kiện này.', required: true });
  const blocking = checks.filter((c) => (c.required ? c.ok !== true : c.key === 'angle' && c.ok === false));
  return { profile, allowed: blocking.length === 0, checks, reasons: blocking.map((c) => `${c.label}: ${c.detail}`) };
}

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

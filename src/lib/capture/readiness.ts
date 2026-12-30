// Kiểm tra trên khung xem trước khi chụp. Kết quả chỉ để nhắc, không khóa nút chụp.

import { DARK_LUMA } from './quality.ts';

/** Khoảng cách gợi ý trong hướng dẫn. Ứng dụng không đo khoảng cách. */
export const CAPTURE_DISTANCE = '15–20 cm';

export type CheckKey = 'wound' | 'light';
export interface LiveCheck {
  key: CheckKey;
  label: string;
  ok: boolean | null;
  detail: string;
}

export interface WoundSignal {
  found: boolean;
  meanLuma: number | null;
  clippedFraction: number;
}
export const WOUND_MAX_AGE_MS = 1200;

export function lightCheck(wound: WoundSignal | null): { ok: boolean | null; detail: string } {
  if (!wound || wound.meanLuma === null) return { ok: null, detail: 'Đang đo độ sáng…' };
  if (wound.meanLuma < DARK_LUMA) return { ok: false, detail: 'Ảnh quá tối. Bật đèn hoặc thêm ánh sáng.' };
  if (wound.clippedFraction > 0.12) return { ok: false, detail: 'Ảnh bị chói. Tránh chiếu đèn trực tiếp.' };
  return { ok: true, detail: 'Đủ sáng' };
}

export function assessCapture(input: { wound: WoundSignal | null; woundAt: number | null; now: number }): LiveCheck[] {
  const fresh =
    input.wound && input.woundAt !== null && input.now - input.woundAt <= WOUND_MAX_AGE_MS ? input.wound : null;
  return [
    {
      key: 'wound',
      label: 'Gợi ý viền',
      ok: fresh?.found ? true : input.woundAt === null ? null : false,
      detail: fresh?.found ? 'Đã khoanh vùng' : 'Có thể khoanh vết thương sau khi chụp.',
    },
    { key: 'light', label: 'Độ sáng', ...lightCheck(fresh) },
  ];
}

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
  issue?: LightIssue;
}

/** too_dark, too_bright: chưa nên chụp (đỏ). dark, glare: chụp được, nên chỉnh (cam). */
export type LightIssue = 'too_dark' | 'too_bright' | 'dark' | 'glare';
/** Dưới mức này thì ảnh thường mất chi tiết. Ngưỡng thử nghiệm, chưa hiệu chuẩn trên điện thoại. */
export const TOO_DARK_LUMA = 35;
/** Bằng ngưỡng cháy sáng của khung xem (inspectPreview). */
export const TOO_BRIGHT_FRACTION = 0.24;

/** Câu nhắc ánh sáng. Đang bật flash thì không khuyên bật flash nữa. */
export function lightAdvice(issue: LightIssue, flash = false): string {
  switch (issue) {
    case 'too_dark':
      return flash ? 'Ảnh vẫn còn tối. Hãy ra vị trí sáng hơn' : 'Ảnh đang quá tối. Hãy bật flash';
    case 'dark':
      return flash ? 'Ảnh hơi tối. Hãy ra vị trí sáng hơn' : 'Ảnh hơi tối. Hãy thử bật flash';
    case 'too_bright':
      return flash ? 'Ảnh đang quá sáng. Hãy tắt flash' : 'Ảnh đang quá sáng. Hãy tránh đèn chiếu trực tiếp';
    case 'glare':
      return flash ? 'Ảnh bị lóa. Hãy thử tắt flash' : 'Ảnh bị lóa. Hãy nghiêng máy một chút';
  }
}

export interface WoundSignal {
  found: boolean;
  meanLuma: number | null;
  clippedFraction: number;
}
export const WOUND_MAX_AGE_MS = 1200;

export function lightCheck(wound: WoundSignal | null): Pick<LiveCheck, 'ok' | 'detail' | 'issue'> {
  if (!wound || wound.meanLuma === null) return { ok: null, detail: 'Đang đo độ sáng…' };
  const issue: LightIssue | null =
    wound.meanLuma < TOO_DARK_LUMA
      ? 'too_dark'
      : wound.meanLuma < DARK_LUMA
        ? 'dark'
        : wound.clippedFraction > TOO_BRIGHT_FRACTION
          ? 'too_bright'
          : wound.clippedFraction > 0.12
            ? 'glare'
            : null;
  return issue ? { ok: false, detail: lightAdvice(issue), issue } : { ok: true, detail: 'Đủ sáng' };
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

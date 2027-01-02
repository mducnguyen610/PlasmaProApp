import type { CameraGuidance } from '@/lib/capture/cameraGuidance';
import type { CaptureController } from '@/lib/capture/useCaptureCamera';
import { markerHints, type LostReason, type MarkerCode } from '../../lib/capture/liveGuidance.ts';
import { isWhole, ORBIT_TEXT } from '../../lib/capture/protocol.ts';
import { CAPTURE_DISTANCE, lightAdvice, type LightIssue } from '../../lib/capture/readiness.ts';

type Prompt = {
  action: string;
  detail: string;
  tone: 'neutral' | 'attention' | 'positive';
  /** Ảnh chụp lúc này có thể không dùng được: viền đỏ, nhãn “Chưa nên chụp”. Không khóa nút chụp. */
  stop?: true;
  /** Hướng dịch máy của chính câu nhắc này. Mũi tên và nhãn trợ năng lấy từ đây, không tự suy ra hướng khác. */
  move: Move;
};
type Move = CameraGuidance['move'];

function attention(action: string, detail = '', move: Move = null): Prompt {
  return { action, detail, tone: 'attention', move };
}

const stop = (action: string, detail = ''): Prompt => ({ ...attention(action, detail), stop: true });

/** Lấy mức nặng nhất giữa vùng vết và vùng giữa khung xem. */
function lightIssue(c: CaptureController): LightIssue | null {
  const wound = c.gate.checks.find((check) => check.key === 'light')?.issue;
  const frame = c.guidance.quality?.code;
  if (wound === 'too_dark' || frame === 'dark') return 'too_dark';
  if (wound === 'too_bright' || frame === 'overexposed') return 'too_bright';
  return wound ?? (frame === 'glare' ? 'glare' : null);
}

/** Tem vừa mất: nêu việc cần làm theo lần cuối còn thấy tem. */
const lostText: Record<LostReason, string> = {
  far: `Tem quá nhỏ. Hãy đưa máy lại gần, cách ${CAPTURE_DISTANCE}`,
  edge: 'Tem ra khỏi khung. Hãy đưa tem vào trong',
  unclear: 'Không đọc được tem. Hãy giữ yên máy',
};
/** Chụp từng phần: máy đi song song với da, không nghiêng. */
const moveText = {
  trái: 'Dịch máy sang trái',
  phải: 'Dịch máy sang phải',
  lên: 'Dịch máy lên trên',
  xuống: 'Dịch máy xuống dưới',
};
const frontText = {
  trái: 'Đưa máy sang trái',
  phải: 'Đưa máy sang phải',
  lên: 'Đưa máy lên trên',
  xuống: 'Đưa máy xuống dưới',
};
/** Hướng đo từ tem. front: ảnh chính diện, cần máy vuông góc với da. */
export const angleText = (toward: NonNullable<Move>, front: boolean) =>
  front ? `${frontText[toward]} để hướng thẳng vào tem` : ORBIT_TEXT[toward];
/** Hướng từ chính diện tới góc cần chụp, theo vị trí trong ANGLES. */
const OUTWARD = [null, 'trái', 'phải', 'lên', 'xuống'] as const;
/** Đã đi quá góc cần chụp: nói rõ, vì câu kế tiếp chỉ ngược hướng vừa đi. */
export const overshot = (toward: NonNullable<Move>, index: number) => {
  const out = OUTWARD[index];
  return out && opposite[out] === toward ? 'Hơi quá. ' : '';
};
export const READING_ANGLE = 'Đang đọc tem để đo góc. Hãy giữ tem trong khung';
export const CHECKING = 'Đang kiểm tra ảnh. Chờ một chút nhé';
export const SHOOTING = 'Đang chụp. Hãy giữ yên máy';
const TURN_BACK = 'Hãy nghiêng máy về phía tem';
const opposite = { trái: 'phải', phải: 'trái', lên: 'xuống', xuống: 'lên' } as const;

// Pick one instruction. Neither a match nor a steady frame authorizes capture.
export function cameraPrompt(c: CaptureController, flash = false): Prompt {
  const { guidance: g, reference } = c;
  const { stamps, overlap } = g;
  const step = g.move ? (g.mode === 'sections' ? moveText : ORBIT_TEXT)[g.move] : g.tip;
  // Đang đổi góc mà tem trôi ra mép: máy mới chỉ dịch, chưa nghiêng theo.
  const orbiting = isWhole(g.mode) && !!g.index;
  const neutral = (action: string, detail = '', move: Move = null): Prompt => ({
    action,
    detail,
    tone: 'neutral',
    move,
  });

  if (c.busy) return neutral(c.shooting ? SHOOTING : CHECKING);
  if (!c.allowed) return attention(c.statusText);
  if (c.error) return attention(c.error);
  if (reference.holding) return neutral('Đang xem ảnh trước', g.message);

  // Thiếu sáng nặng thì tem cũng khó đọc, nên nhắc ánh sáng trước tem. Chỉ nhắc, không khóa nút chụp.
  const light = lightIssue(c);
  if (light === 'too_dark' || light === 'too_bright') return stop(lightAdvice(light, flash));
  if (stamps.missing) {
    if (stamps.count === 0 && stamps.lost === 'edge' && orbiting) return stop('Tem ra khỏi khung. ' + TURN_BACK);
    if (stamps.count === 0) return stop(stamps.lost ? lostText[stamps.lost] : 'Chưa thấy tem. Hãy đưa tem vào khung');
    return stop(
      g.mode === 'planes'
        ? 'Mới thấy 1 tem. Hãy lấy tem của cả hai mặt'
        : g.mode === 'large'
          ? 'Mới thấy 1 tem. Hãy lấy cả tem ở phía đối diện'
          : 'Mới thấy 1 tem. Hãy đưa đủ 2 tem vào khung',
    );
  }
  if (g.correction) return attention(g.correction);
  // Bóng che mà tem vẫn đọc rõ thì không giành chỗ của câu chỉ hướng.
  if (light && (light !== 'uneven' || stamps.status === 'review')) return attention(lightAdvice(light, flash));
  if (stamps.status === 'review') {
    const markers = stamps.overlay?.markers;
    const code = (Object.keys(markerHints) as MarkerCode[]).find((k) => markers?.some((m) => m.issues.includes(k)));
    if (code === 'near_edge' && orbiting) return attention('Tem sát mép khung. ' + TURN_BACK);
    return attention(code ? markerHints[code] : 'Tem chưa rõ. Hãy giữ yên máy');
  }
  if (g.warning) return attention(g.warning);
  if (g.mode === 'sections' && reference.visible) {
    // Mất vùng chung thì căn ngược hướng quét. Khớp lại thì trở về hướng quét, tiến độ 5 phần không đổi.
    const reverse = g.move && opposite[g.move];
    const back = reverse ? moveText[reverse] : 'Dịch về phần trước';
    switch (overlap?.status) {
      case 'duplicate':
        return attention(step + ' thêm một chút', 'Có thể trùng ảnh trước', g.move);
      case 'insufficient':
        return attention(back + ' đến khi khớp dải mờ', 'Chưa đủ chi tiết để đối chiếu', reverse);
      case 'weak':
        return attention(back + ' đến khi khớp dải mờ', 'Khó nhận diện vùng chung', reverse);
      case 'ambiguous':
        return attention('Căn một chi tiết trùng với dải mờ', 'Nhiều vùng giống nhau');
      case 'matched':
        return {
          action: g.index === 4 ? 'Kiểm tra bờ cuối' : 'Kiểm tra phần mới',
          detail: 'Đã tìm thấy vùng chung',
          tone: 'positive',
          move: null,
        };
    }
    return neutral(g.tip, reference.status === 'fallback' ? g.message : 'Đối chiếu với ảnh trước', g.move);
  }
  if (stamps.status === 'unknown') return neutral('Kiểm tra tem trong khung', 'Chưa có dữ liệu tem');
  if (!stamps.overlay || !g.quality) return neutral(g.tip, 'Đang kiểm tra tem');
  if (stamps.overlay.markers.filter((m) => m.valid && !m.issues.length).length < stamps.required)
    return attention('Chưa thấy rõ tem. Hãy đưa đủ bốn góc tem vào khung');
  return neutral(g.tip, 'Giữ máy đứng yên', g.move);
}

export function stampText({ label, count, required }: CameraGuidance['stamps']) {
  if (count === null) return `Chưa có dữ liệu tem`;
  if (count === 0) return `0/${required} tem`;
  return `${label} · cần ≥${required}`;
}

/** Mũi tên trên sơ đồ quét: theo hướng quét, ngược lại khi đang căn lại, ẩn khi câu nhắc không chỉ hướng nào. */
export function scanArrow(prompt: Pick<Prompt, 'move' | 'tone'>, scan: Move): 'forward' | 'back' | null {
  if (prompt.move && scan) return prompt.move === scan ? 'forward' : 'back';
  return prompt.tone === 'attention' ? null : 'forward';
}

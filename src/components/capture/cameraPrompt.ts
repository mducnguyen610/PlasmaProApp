import type { CameraGuidance } from '@/lib/capture/cameraGuidance';
import type { CaptureController } from '@/lib/capture/useCaptureCamera';
import type { MarkerCode } from '@/lib/capture/liveGuidance';

const markerProblem: Record<MarkerCode, string> = {
  near_edge: 'Tem sát mép',
  skew: 'Tem bị méo',
  uneven: 'Màu tem không đều',
  unclear: 'Chưa rõ các ô màu',
};

const markerAdvice: Record<MarkerCode, string> = {
  near_edge: 'Đưa tem vào trong khung',
  skew: 'Điều chỉnh góc máy',
  uneven: 'Kiểm tra bóng và lóa',
  unclear: 'Giữ máy yên, kiểm tra lấy nét',
};

type Prompt = {
  action: string;
  detail: string;
  tone: 'neutral' | 'attention' | 'positive';
  /** Hướng dịch máy của chính câu nhắc này. Mũi tên và nhãn trợ năng lấy từ đây, không tự suy ra hướng khác. */
  move: Move;
};
type Move = CameraGuidance['move'];

function attention(action: string, detail = '', move: Move = null): Prompt {
  return { action, detail, tone: 'attention', move };
}

const moveText = {
  trái: 'Dịch máy sang trái',
  phải: 'Dịch máy sang phải',
  lên: 'Dịch máy lên trên',
  xuống: 'Dịch máy xuống dưới',
};
const opposite = { trái: 'phải', phải: 'trái', lên: 'xuống', xuống: 'lên' } as const;

// Pick one instruction. Neither a match nor a steady frame authorizes capture.
export function cameraPrompt(c: CaptureController): Prompt {
  const { guidance: g, reference } = c;
  const { stamps, pose, overlap } = g;
  const step = g.move ? moveText[g.move] : g.tip;
  const neutral = (action: string, detail = '', move: Move = null): Prompt => ({
    action,
    detail,
    tone: 'neutral',
    move,
  });

  if (c.busy) return neutral('Đang xử lý ảnh…');
  if (!c.allowed) return attention(c.statusText);
  if (c.error) return attention(c.error);
  if (reference.holding) return neutral('Đang xem ảnh trước', g.message);

  if (stamps.missing) {
    if (stamps.count === 0) return attention('Đưa tem vào khung', 'Chưa thấy tem');
    return attention(
      g.mode === 'planes'
        ? 'Lấy tem của cả hai mặt'
        : g.mode === 'large'
          ? 'Lấy cả tem ở phía đối diện'
          : 'Đưa thêm tem vào khung',
      'Chưa thấy tem thứ hai',
    );
  }
  if (g.correction) return attention(g.correction);
  if (stamps.status === 'review') {
    const markers = stamps.overlay?.markers;
    const code = (Object.keys(markerAdvice) as MarkerCode[]).find((k) => markers?.some((m) => m.issues.includes(k)));
    return code ? attention(markerAdvice[code], markerProblem[code]) : attention('Kiểm tra lại tem', 'Tem chưa rõ');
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
  if (pose?.status === 'tracked' && pose.source === 'ar' && g.direction) {
    switch (pose.direction) {
      case 'expected':
        return {
          action: 'Hướng ống kính vào tâm',
          detail: 'Đúng hướng dịch máy',
          tone: 'positive',
          move: null,
        };
      case 'opposite':
        return attention(step, 'Đang đi ngược hướng', g.move);
      case 'off_axis':
        return attention(step, 'Đang lệch hướng', g.move);
      case 'stationary':
        return neutral(step, 'Dịch cả máy, tránh chỉ xoay', g.move);
    }
  }
  if (stamps.status === 'unknown') return neutral('Kiểm tra tem trong khung', 'Chưa có dữ liệu tem');
  if (
    g.index &&
    (g.mode === 'standard' || g.mode === 'large') &&
    c.hasPose &&
    !(pose?.status === 'tracked' && pose.source === 'ar')
  )
    return attention('Kiểm tra góc trước khi chụp tay', 'Chưa xác định hướng máy');
  if (!stamps.overlay || !g.quality) return neutral(g.tip, 'Đang kiểm tra tem');
  if (stamps.overlay.markers.filter((m) => m.valid && !m.issues.length).length < stamps.required)
    return attention('Lấy rõ bốn góc mỗi tem', 'Chưa đủ tem rõ');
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

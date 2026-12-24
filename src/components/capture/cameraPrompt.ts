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
  showDirection: boolean;
};

function attention(action: string, detail = '', showDirection = false): Prompt {
  return { action, detail, tone: 'attention', showDirection };
}

const directionText = {
  left: 'Dịch máy sang trái',
  right: 'Dịch máy sang phải',
  up: 'Dịch máy lên trên',
  down: 'Dịch máy xuống dưới',
};

// Pick one instruction. Neither a match nor a steady frame authorizes capture.
export function cameraPrompt(c: CaptureController): Prompt {
  const { guidance: g, reference } = c;
  const { stamps, pose, overlap } = g;
  const step = g.direction ? directionText[g.direction] : g.tip;
  const neutral = (action: string, detail = '', showDirection = false): Prompt =>
    ({ action, detail, tone: 'neutral', showDirection });

  if (c.busy) return neutral('Đang xử lý ảnh…');
  if (!c.allowed) return attention(c.statusText);
  if (c.error) return attention(c.error);
  if (reference.holding) return neutral('Đang xem ảnh trước', g.message);
  if (g.correction) return attention(g.correction);

  if (stamps.missing) {
    return attention(stamps.count === 0 ? 'Đưa tem vào khung' : 'Lấy đủ cả hai tem',
      stamps.count === 0 ? 'Chưa thấy tem' : 'Chưa thấy tem thứ hai');
  }
  if (stamps.status === 'review') {
    if (stamps.required === 1 && (stamps.count ?? 0) > 1)
      return attention('Chỉ giữ 1 tem trong khung', stamps.label);
    const markers = stamps.overlay?.markers;
    const code = (Object.keys(markerAdvice) as MarkerCode[]).find(k => markers?.some(m => m.issues.includes(k)));
    return code ? attention(markerAdvice[code], markerProblem[code]) : attention('Kiểm tra lại tem', 'Tem chưa rõ');
  }
  if (g.warning) return attention(g.warning);
  if (g.mode === 'sections' && reference.visible) {
    switch (overlap?.status) {
      case 'duplicate': return attention(step, 'Có thể trùng ảnh trước', true);
      case 'insufficient': return attention('Lấy lại một phần ảnh trước', 'Chưa đủ chi tiết để đối chiếu');
      case 'weak': return attention('Lấy lại một phần ảnh trước', 'Khó nhận diện vùng chung');
      case 'ambiguous': return attention('Căn theo một chi tiết rõ', 'Nhiều vùng giống nhau');
      case 'matched': return {
        action: g.index === 4 ? 'Kiểm tra bờ cuối' : 'Kiểm tra phần mới',
        detail: 'Đã tìm thấy vùng chung', tone: 'positive', showDirection: false,
      };
    }
    return neutral(g.tip, reference.status === 'fallback' ? g.message : 'Đối chiếu với ảnh trước', true);
  }
  if (pose?.status === 'tracked' && pose.source === 'ar' && g.direction) {
    switch (pose.direction) {
      case 'expected': return {
        action: 'Hướng ống kính vào tâm', detail: 'Đúng hướng dịch máy', tone: 'positive', showDirection: false,
      };
      case 'opposite': return attention(step, 'Đang đi ngược hướng', true);
      case 'off_axis': return attention(step, 'Đang lệch hướng', true);
      case 'stationary': return neutral(step, 'Dịch cả máy, tránh chỉ xoay', true);
    }
  }
  if (stamps.status === 'unknown') return neutral(g.tip, 'Kiểm tra tem bằng mắt', true);
  return neutral(g.tip, g.stability === 'steady' ? '' : g.message, true);
}

export function stampText({ label, count, required }: CameraGuidance['stamps']) {
  if (count === null) return `Chưa có dữ liệu tem`;
  if (count === 0) return `0/${required} tem`;
  return `${label} · cần ${required === 1 ? '1' : '≥2'}`;
}

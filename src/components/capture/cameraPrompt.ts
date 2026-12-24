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

  if (stamps.missing) {
    return attention(stamps.count === 0 ? 'Đưa tem vào khung' : 'Đưa thêm tem vào khung',
      stamps.count === 0 ? 'Chưa thấy tem' : 'Chưa thấy tem thứ hai');
  }
  if (g.correction) return attention(g.correction);
  if (stamps.status === 'review') {
    const markers = stamps.overlay?.markers;
    const code = (Object.keys(markerAdvice) as MarkerCode[]).find(k => markers?.some(m => m.issues.includes(k)));
    return code ? attention(markerAdvice[code], markerProblem[code]) : attention('Kiểm tra lại tem', 'Tem chưa rõ');
  }
  if (g.warning) return attention(g.warning);
  if (g.mode === 'sections' && reference.visible) {
    const reverse = { left: 'right', right: 'left', up: 'down', down: 'up' } as const;
    const back = g.direction ? directionText[reverse[g.direction]] : 'Dịch về phần trước';
    switch (overlap?.status) {
      case 'duplicate': return attention(step + ' thêm một chút', 'Có thể trùng ảnh trước', true);
      case 'insufficient': return attention(back + ' đến khi khớp dải mờ', 'Chưa đủ chi tiết để đối chiếu');
      case 'weak': return attention(back + ' đến khi khớp dải mờ', 'Khó nhận diện vùng chung');
      case 'ambiguous': return attention('Căn một chi tiết trùng với dải mờ', 'Nhiều vùng giống nhau');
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
  if (stamps.status === 'unknown') return neutral('Kiểm tra tem trong khung', 'Chưa có dữ liệu tem');
  if (g.index && g.mode==='standard' && c.useAr && !(pose?.status==='tracked' && pose.source==='ar'))
    return attention('Kiểm tra góc trước khi chụp tay', 'Chưa xác định hướng máy');
  if (!stamps.overlay || !g.quality) return neutral(g.tip, 'Đang kiểm tra tem');
  if (stamps.overlay.markers.filter(m=>m.valid && !m.issues.length).length < stamps.required)
    return attention('Lấy rõ bốn góc mỗi tem', 'Chưa đủ tem rõ');
  return neutral(g.tip, 'Giữ máy đứng yên', true);
}

export function stampText({ label, count, required }: CameraGuidance['stamps']) {
  if (count === null) return `Chưa có dữ liệu tem`;
  if (count === 0) return `0/${required} tem`;
  return `${label} · cần ≥${required}`;
}

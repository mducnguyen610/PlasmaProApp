export interface SmallFrame {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  channels: number;
  focal?: number;
  patch?: undefined;
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/** Khung xem đang lật gương. Ảnh chụp thì không lật. */
export function frameMirrored() {
  const video = document.querySelector('video');
  const transform = video ? getComputedStyle(video).transform : '';
  return transform.startsWith('matrix(-1') || transform.startsWith('matrix3d(-1');
}

// Trình duyệt: đọc thẳng khung từ thẻ video của camera.
export async function grabFrame(_camera: unknown, forChart = false): Promise<SmallFrame | null> {
  const video = document.querySelector('video');
  if (!video || video.readyState < 2 || !video.videoWidth) return null;
  const canvas = document.createElement('canvas');
  canvas.width = forChart ? 512 : 120;
  canvas.height = Math.round((canvas.width * video.videoHeight) / video.videoWidth);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  // Camera trước/webcam được hiển thị lật gương; lật khung theo đúng hình người dùng thấy.
  if (frameMirrored()) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return {
    data: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
    width: canvas.width,
    height: canvas.height,
    channels: 4,
  };
}

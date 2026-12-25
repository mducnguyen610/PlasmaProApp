/**
 * 08/12/2026: trạng thái gửi ảnh bệnh nhân chụp tại nhà. Ảnh luôn được lưu trên máy trước rồi mới gửi.
 * "Đã gửi" chỉ hiện khi nơi nhận xác nhận thành công (SendResult.ok). Dự án chưa có máy chủ (backend chỉ ở mức đề xuất), nên
 * đường gửi mặc định trả 'not_configured': ảnh ở trạng thái "Đã lưu trên máy" và ghi rõ là chưa gửi đi.
 * Kiểm thử web: localStorage 'plasmapro.test.sendMode' = 'offline' | 'server' | 'ok' để giả mất mạng, máy chủ lỗi, gửi thành công.
 */
import type { WoundImage } from './types';

export type SendState = NonNullable<WoundImage['send']>['state'];
export const SEND_STATE_LABEL: Record<SendState, string> = { saved_local: 'Đã lưu trên máy', sending: 'Đang gửi', failed: 'Gửi thất bại', sent: 'Đã gửi' };
export const SEND_STATE_DETAIL: Record<SendState, string> = {
  saved_local: 'Ảnh chỉ lưu trên thiết bị này. Liên hệ trực tiếp nếu cần bác sĩ xem ảnh.',
  sending: 'Hãy giữ ứng dụng mở.',
  failed: 'Ảnh vẫn còn trên máy. Bên nhận chưa xác nhận. Hãy thử gửi lại.',
  sent: 'Bên nhận xác nhận ảnh đã đến nơi.',
};
export type SendResult = { ok: true; receivedAt: string } | { ok: false; reason: 'offline' | 'server' | 'not_configured' };

export interface PhotoTransport { send: (image: Pick<WoundImage, 'id' | 'uri' | 'patientId' | 'woundId'>) => Promise<SendResult> }

/** Đường gửi hiện hành: chưa có máy chủ. */
export const defaultTransport: PhotoTransport = {
  async send() {
    let mode: string | null = null;
    try { mode = (globalThis as { localStorage?: Storage }).localStorage?.getItem('plasmapro.test.sendMode') ?? null; } catch { mode = null; }
    await new Promise((r) => setTimeout(r, 400));
    if (mode === 'ok') return { ok: true, receivedAt: new Date().toISOString() };
    if (mode === 'offline') return { ok: false, reason: 'offline' };
    if (mode === 'server') return { ok: false, reason: 'server' };
    return { ok: false, reason: 'not_configured' };
  },
};

/** Trạng thái sau một lần gửi. */
export function afterSend(prev: WoundImage['send'], r: SendResult, at: string): NonNullable<WoundImage['send']> {
  const attempts = (prev?.attempts ?? 0) + 1;
  if (r.ok) return { state: 'sent', attempts, lastTryAt: at, sentAt: r.receivedAt };
  if (r.reason === 'not_configured') return { state: 'saved_local', attempts, lastTryAt: at, lastError: 'not_configured' };
  return { state: 'failed', attempts, lastTryAt: at, lastError: r.reason };
}

/** Ảnh cũ chưa có trường send: coi như đã lưu trên máy. */
export const sendStateOf = (im: Pick<WoundImage, 'send' | 'source'>): SendState | null => (im.source !== 'patient' ? null : im.send?.state ?? 'saved_local');

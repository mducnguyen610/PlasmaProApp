import type { CameraGuidance } from './cameraGuidance';
import { MAX_GAP, STAMP_TTL } from './liveGuidance.ts';
import { advanceHold, emptyHold, HOLD_MS, type HoldState } from './steady.ts';

// Preview conditions are stricter than the manual shutter. The capture gate
// is still evaluated at exposure, and the saved photo is checked separately.
export function aligned(g: CameraGuidance) {
  if (
    g.index == null ||
    g.index < 0 ||
    g.index > 4 ||
    g.correction ||
    g.warning ||
    g.stamps.status !== 'detected' ||
    !g.stamps.overlay ||
    (g.stamps.count ?? 0) < g.stamps.required ||
    g.quality?.code !== null ||
    g.stamps.overlay.markers.filter((m) => m.valid && !m.issues.length).length < g.stamps.required
  )
    return false;
  if (g.mode === 'sections') return !g.index || g.overlap?.status === 'matched';
  // Hai mặt không có hướng dịch cố định. Bác sĩ xác nhận từng ảnh trước khi tự chụp.
  // Image translation alone cannot confirm a new angle either: the operator confirms it and arms each shot separately.
  return true;
}

/**
 * missed: khung này chỉ trượt tem, góc đo bằng cảm biến vẫn đúng. Sony XQ-AS52: ba lần đang đếm thì một khung trượt tem,
 * phải đếm lại từ đầu và mất 18 giây cho một ảnh. Khung trượt không bao giờ tự bấm máy.
 */
export function autoStep(state: HoldState, g: CameraGuidance, enabled: boolean, now: number, missed = false) {
  const at = g.sampledAt,
    chart = g.stamps.detectedAt;
  if (
    missed &&
    state.since !== null &&
    state.lastSampleAt !== null &&
    !state.fired &&
    now - state.lastSampleAt < MAX_GAP
  ) {
    if (at == null || at === state.lastSampleAt || at === (state.missedAt ?? at))
      return {
        state: at == null || at === state.lastSampleAt ? state : { ...state, missedAt: at },
        progress: Math.min(0.99, (state.lastSampleAt - state.since) / HOLD_MS),
        fire: false,
      };
  }
  if (
    !enabled ||
    at == null ||
    chart == null ||
    now < chart ||
    now - chart >= STAMP_TTL ||
    now < at ||
    now - at > MAX_GAP ||
    !aligned(g) ||
    g.stability !== 'steady'
  ) {
    return { state: emptyHold(), progress: 0, fire: false };
  }
  // Advance only on a new observation. A UI timer must never trip the shutter.
  // Nối qua khung trượt: tính như lần đọc gần nhất là ở khung đó.
  const joined = state.missedAt === undefined ? state : { ...state, lastSampleAt: state.missedAt };
  return advanceHold(joined, { at, quiet: true, source: 'preview_frames', reason: '' }, at, true);
}

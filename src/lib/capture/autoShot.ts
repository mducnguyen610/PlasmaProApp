import type { CameraGuidance } from './cameraGuidance';
import { MAX_GAP, STAMP_TTL } from './liveGuidance.ts';
import { advanceHold, emptyHold, type HoldState } from './steady.ts';

// Preview conditions are stricter than the manual shutter. The capture gate
// is still evaluated at exposure, and the saved photo is checked separately.
export function aligned(g: CameraGuidance, useAr: boolean) {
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
  if (!g.index || g.mode === 'planes') return true;
  // Only AR establishes camera direction. Image translation alone cannot confirm a new angle.
  if (g.pose?.status === 'tracked' && g.pose.source === 'ar') return g.pose.direction === 'expected';
  // On an ordinary camera the operator selects the angle and arms each shot separately.
  return !useAr;
}

export function autoStep(state: HoldState, g: CameraGuidance, enabled: boolean, now: number, useAr: boolean) {
  const at = g.sampledAt,
    chart = g.stamps.detectedAt;
  if (
    !enabled ||
    at == null ||
    chart == null ||
    now < chart ||
    now - chart >= STAMP_TTL ||
    now < at ||
    now - at > MAX_GAP ||
    !aligned(g, useAr) ||
    g.stability !== 'steady'
  ) {
    return { state: emptyHold(), progress: 0, fire: false };
  }
  // Advance only on a new observation. A UI timer must never trip the shutter.
  return advanceHold(state, { at, quiet: true, source: 'preview_frames', reason: '' }, at, true);
}

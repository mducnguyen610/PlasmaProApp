import type { ARCaptureData, ARTrackingEvent } from './ar';

export type PoseAnchor = Pick<ARCaptureData, 'sessionId' | 'viewMatrix' | 'frameTimestampNs'>;

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const deg = (radians: number) => (radians * 180) / Math.PI;

// Both native adapters supply column-major world-to-display-camera matrices.
// For a rigid [R | t], the optical centre in world coordinates is -Rᵀ t.
function basis(m?: number[]) {
  if (
    m?.length !== 16 ||
    !m.every(Number.isFinite) ||
    Math.max(Math.abs(m[3]), Math.abs(m[7]), Math.abs(m[11]), Math.abs(m[15] - 1)) > 1e-4
  )
    return null;
  const axes = [0, 1, 2].map((i) => [m[i], m[i + 4], m[i + 8]]);
  const [x, y, z] = axes;
  const cross = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  if (
    Math.abs(dot(cross, z) - 1) > 0.002 ||
    axes.some((a, i) => axes.some((b, j) => Math.abs(dot(a, b) - (i === j ? 1 : 0)) > 0.002))
  )
    return null;
  const center = [0, 1, 2].map((i) => -x[i] * m[12] - y[i] * m[13] - z[i] * m[14]);
  return { axes, center };
}

export function relativePose(first: PoseAnchor | null | undefined, event: ARTrackingEvent | null, index: number) {
  if (
    !first?.sessionId ||
    event?.state !== 'normal' ||
    first.sessionId !== event.sessionId ||
    !Number.isFinite(first.frameTimestampNs) ||
    event.timestampNs == null ||
    !Number.isFinite(event.timestampNs) ||
    event.timestampNs <= first.frameTimestampNs ||
    !Number.isInteger(index) ||
    index < 1 ||
    index > 4
  )
    return null;
  const base = basis(first.viewMatrix),
    current = basis(event.viewMatrix);
  if (!base || !current) return null;
  const offset = current.center.map((v, i) => v - base.center[i]);
  const [rightM, upM, backM] = base.axes.map((axis) => dot(axis, offset));
  const [x, y, z] = base.axes.map((axis) => -dot(axis, current.axes[2]));
  const yawDeg = deg(Math.atan2(x, -z)),
    pitchDeg = deg(Math.atan2(y, Math.hypot(x, z)));
  const angleDeg = deg(Math.atan2(Math.hypot(x, y), -z));
  if (![rightM, upM, backM, angleDeg].every(Number.isFinite)) return null;
  // Resolve direction separately from rotation. Turning in place is not a lateral step.
  const along = [-rightM, rightM, upM, -upM][index - 1];
  const across = index < 3 ? upM : rightM;
  const direction =
    Math.hypot(along, across) < 0.015
      ? 'stationary'
      : Math.abs(across) > Math.abs(along)
        ? 'off_axis'
        : along > 0
          ? 'expected'
          : 'opposite';
  return {
    source: 'ar',
    status: 'tracked',
    rightM,
    upM,
    forwardM: -backM,
    yawDeg,
    pitchDeg,
    angleDeg,
    direction,
  } as const;
}

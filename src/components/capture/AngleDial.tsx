import { useEffect, useState } from 'react';
import Svg, { Circle, Line } from 'react-native-svg';
import { View } from 'react-native';
import { viewStatus, viewTarget, viewTolerance, type View as Angle, type ViewAngle } from '@/lib/capture/viewAngle';
import { captureUI, stage } from '@/theme';

const SIZE = captureUI.dial;
const MIDDLE = SIZE / 2;
/** Góc ở mép đĩa, độ. Lệch hơn thì chấm nằm sát mép. */
const REACH = 35;
const SCALE = (MIDDLE - 8) / REACH;
const REFRESH_MS = 100;

/** Chấm là góc máy hiện tại, vòng là góc cần chụp. Tự vẽ lại theo cảm biến để không vẽ lại cả màn camera. */
export function AngleDial({
  at,
  angle,
  index,
  done,
}: {
  at: { x: number; y: number };
  angle: ViewAngle;
  index: number;
  done: boolean;
}) {
  const [view, setView] = useState<Angle | null>(() => angle.read(Date.now()));
  useEffect(() => {
    let last = 0;
    return angle.subscribe(() => {
      const now = Date.now();
      if (now - last < REFRESH_MS) return;
      last = now;
      setView(angle.read(now));
    });
  }, [angle]);
  if (!view) return null;
  const target = viewTarget(index);
  const far = Math.max(1, Math.hypot(view.x, view.y) / REACH);
  const x = MIDDLE + (view.x / far) * SCALE,
    y = MIDDLE + (view.y / far) * SCALE;
  const tint = done || viewStatus(view, index).inside ? stage.green : stage.amber;
  const ring = { x: MIDDLE + target.x * SCALE, y: MIDDLE + target.y * SCALE, r: viewTolerance(index) * SCALE };
  return (
    <View
      testID="dia-goc"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: at.x, top: at.y }}
    >
      <Svg width={SIZE} height={SIZE}>
        <Circle cx={MIDDLE} cy={MIDDLE} r={MIDDLE - 1} fill={stage.messageBg} stroke={stage.border} />
        <Line x1={MIDDLE} y1={8} x2={MIDDLE} y2={SIZE - 8} stroke={stage.border} />
        <Line x1={8} y1={MIDDLE} x2={SIZE - 8} y2={MIDDLE} stroke={stage.border} />
        <Circle testID="vong-dich" cx={ring.x} cy={ring.y} r={ring.r} fill="none" stroke={tint} strokeWidth={3} />
        <Circle testID="cham-goc" cx={x} cy={y} r={6} fill={tint} stroke={stage.bg} strokeWidth={2} />
      </Svg>
    </View>
  );
}

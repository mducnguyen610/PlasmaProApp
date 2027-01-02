import { useEffect, useState } from 'react';
import Svg, { Circle, Line, Text } from 'react-native-svg';
import { View } from 'react-native';
import { viewTolerance, type View as Angle, type ViewAngle } from '@/lib/capture/viewAngle';
import { captureUI, stage } from '@/theme';

const SIZE = captureUI.dial;
const MIDDLE = SIZE / 2;
/** Góc ở mép đĩa, độ. Lệch hơn thì chấm nằm sát mép. */
const REACH = 35;
const SCALE = (MIDDLE - 8) / REACH;
const REFRESH_MS = 100;

/** Chấm là góc máy hiện tại, vòng là góc cần chụp. Chưa đọc được góc thì vòng màu xám và có dấu hỏi ở giữa. Số là còn lệch bao nhiêu độ. Tự vẽ lại theo cảm biến để không vẽ lại cả màn camera. */
export function AngleDial({
  at,
  angle,
  index,
  target,
  done,
  paused,
  faint,
}: {
  at: { x: number; y: number };
  angle: ViewAngle;
  index: number;
  /** Góc cần chụp, độ. */
  target: Angle;
  done: boolean;
  /** Đang chụp hoặc đọc ảnh: giữ đĩa tại chỗ, màu xám. */
  paused: boolean;
  /** Tem đang nằm dưới đĩa: làm mờ thay vì dời chỗ. */
  faint: boolean;
}) {
  const [view, setView] = useState<Angle | null>(() => angle.read(Date.now()));
  // Đọc theo nhịp, không chờ tín hiệu, để chấm tự tắt khi số đo hết hạn.
  useEffect(() => {
    const timer = setInterval(() => {
      const next = angle.read(Date.now());
      setView((last) => (last && next && last.x === next.x && last.y === next.y ? last : next));
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [angle]);
  const far = view ? Math.max(1, Math.hypot(view.x, view.y) / REACH) : 1;
  const tint = !view || paused ? stage.textSoft : done ? stage.green : stage.amber;
  // Còn lệch bao nhiêu độ nữa thì tới góc cần chụp.
  const off = view ? Math.round(Math.hypot(view.x - target.x, view.y - target.y)) : 0;
  const ring = { x: MIDDLE + target.x * SCALE, y: MIDDLE + target.y * SCALE, r: viewTolerance(index) * SCALE };
  return (
    <View
      testID="dia-goc"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: at.x, top: at.y, opacity: faint ? 0.45 : 1 }}
    >
      <Svg width={SIZE} height={SIZE}>
        <Circle cx={MIDDLE} cy={MIDDLE} r={MIDDLE - 1} fill={stage.messageBg} stroke={stage.border} />
        <Line x1={MIDDLE} y1={8} x2={MIDDLE} y2={SIZE - 8} stroke={stage.border} />
        <Line x1={8} y1={MIDDLE} x2={SIZE - 8} y2={MIDDLE} stroke={stage.border} />
        <Circle testID="vong-dich" cx={ring.x} cy={ring.y} r={ring.r} fill="none" stroke={tint} strokeWidth={3} />
        {!view && !paused && (
          <Text
            testID="chua-co-goc"
            x={MIDDLE}
            y={MIDDLE + 6}
            fontSize={17}
            fontWeight="700"
            textAnchor="middle"
            fill={stage.text}
          >
            ?
          </Text>
        )}
        {view && !done && !paused && (
          <Text
            testID="do-lech"
            x={target.y > 0 ? SIZE - 10 : MIDDLE}
            y={target.y > 0 ? MIDDLE - 8 : SIZE - 12}
            fontSize={17}
            fontWeight="700"
            textAnchor={target.y > 0 ? 'end' : 'middle'}
            fill={stage.text}
          >
            {off + '°'}
          </Text>
        )}
        {view && (
          <Circle
            testID="cham-goc"
            cx={MIDDLE + (view.x / far) * SCALE}
            cy={MIDDLE + (view.y / far) * SCALE}
            r={6}
            fill={tint}
            stroke={stage.bg}
            strokeWidth={2}
          />
        )}
      </Svg>
    </View>
  );
}

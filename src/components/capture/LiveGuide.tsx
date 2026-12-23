import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Polygon, Rect } from 'react-native-svg';
import type { CameraReference } from '@/lib/capture/useGhostFrame';
import type { CameraGuidance } from '@/lib/capture/cameraGuidance';
import type { StampPreview } from '@/lib/capture/liveGuidance';
import { stage } from '@/theme';

export function ReferenceBand({ uri, side, reference }: { uri: string; side: number; reference: CameraReference }) {
  const { edge, holding, path: lines, opacity, geometry } = reference;
  const left = side * geometry.left,
    top = side * geometry.top,
    width = side * geometry.width,
    height = side * geometry.height;
  // Trace the inside edge without scaling the previous photograph.
  const vertical = edge === 0 || edge === 2;
  const boundary = edge === 0 ? width - 1 : edge === 1 ? height - 1 : 1;
  return (
    <View
      pointerEvents="none"
      testID="vung-chong-lan"
      style={{ position: 'absolute', overflow: 'hidden', left, top, width, height }}
    >
      <View
        style={{
          position: 'absolute',
          width: side,
          height: side,
          left: -side * geometry.sourceX,
          top: -side * geometry.sourceY,
        }}
      >
        {!!lines ? (
          <Svg width={side} height={side} viewBox="0 0 160 160">
            <Path d={lines} stroke={stage.bg} strokeWidth={1.6} fill="none" />
            <Path d={lines} stroke={stage.guide} strokeWidth={0.85} fill="none" />
          </Svg>
        ) : (
          <Image source={{ uri }} contentFit="cover" style={{ width: side, height: side, opacity }} />
        )}
      </View>
      {!holding && (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Rect width={width} height={height} fill={stage.marker} opacity={0.1} />
          <Line x1={vertical ? boundary : 0} y1={vertical ? 0 : boundary}
            x2={vertical ? boundary : width} y2={vertical ? height : boundary}
            stroke={stage.underlay} strokeWidth={3} />
          <Line x1={vertical ? boundary : 0} y1={vertical ? 0 : boundary}
            x2={vertical ? boundary : width} y2={vertical ? height : boundary}
            stroke={stage.marker} strokeWidth={2} strokeDasharray={[7, 4]} />
        </Svg>
      )}
    </View>
  );
}

const arrows = { trái: 'arrow-back', phải: 'arrow-forward', lên: 'arrow-up', xuống: 'arrow-down' } as const;

export function LiveGuide({
  side,
  split,
  move,
  edge,
  progress,
  stability,
  preview,
}: {
  side: number;
  split: boolean;
  move: CameraGuidance['move'];
  edge: number;
  progress: number;
  stability: CameraGuidance['stability'];
  preview: StampPreview | null;
}) {
  const r = Math.max(14, Math.min(26, side * 0.075));
  const mid = side / 2;
  // The arrow suggests a direction, never a measured distance to a target.
  const offset = r + 24;
  const dx = move === 'trái' ? offset : move === 'phải' ? -offset : 0;
  const dy = move === 'lên' ? offset : move === 'xuống' ? -offset : 0;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessible
      accessibilityLabel={
        [move && 'Gợi ý dịch máy sang hướng ' + move, stability === 'steady' && 'Khung hình ổn định']
          .filter(Boolean)
          .join('. ') || 'Tâm ngắm'
      }
    >
      <Svg width={side} height={side}>
        {preview?.corners.map((q, i) => (
          <Polygon
            key={i}
            points={q.map(([x, y]) => [x * side, y * side].join(',')).join(' ')}
            fill="none"
            stroke={preview.markers[i].issues.length ? stage.amber : stage.marker}
            strokeWidth={2}
          />
        ))}
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={stage.bg} strokeWidth={3} opacity={0.55} />
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={stage.text} strokeWidth={1.2} />
        {progress > 0 && (
          <Circle
            cx={mid}
            cy={mid}
            r={r}
            fill="none"
            stroke={stage.marker}
            strokeWidth={3}
            strokeDasharray={[2 * Math.PI * r * progress, 2 * Math.PI * r]}
            transform={`rotate(-90 ${mid} ${mid})`}
          />
        )}
      </Svg>
      {move && (
        <View
          style={{
            position: 'absolute',
            left: mid - 15 + (split ? 0 : dx),
            top: split ? (edge === 1 ? side - 38 : 8) : mid - 15 + dy,
            borderRadius: 15,
            width: 30,
            height: 30,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: stage.underlay,
          }}
        >
          <Ionicons name={arrows[move]} size={22} color={stage.marker} />
        </View>
      )}
    </View>
  );
}

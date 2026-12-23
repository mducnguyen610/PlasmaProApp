import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { decode } from 'jpeg-js';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';

import { base64ToBytes } from '@/lib/capture/grabFrame';
import { BAND, movement, outlinePath, type StampPreview } from '@/lib/capture/liveGuidance';
import { smallJpeg } from '@/lib/capture/smallJpeg';
import { stage } from '@/theme';

export type Layer = 'Mờ' | 'Đậm' | 'Viền';

export function useReferenceLines(uri?: string) {
  const [result, setResult] = useState<{ uri: string; path: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!uri) return;
    // A square thumbnail lives only in the view. Reject late results after a retake.
    void smallJpeg(uri, 160, 0.9)
      .then((bytes) => {
        if (cancelled) return;
        const path = bytes
          ? outlinePath({
              ...decode(base64ToBytes(bytes), {
                useTArray: true,
                maxMemoryUsageInMB: 16,
                maxResolutionInMP: 1,
              }),
              channels: 4,
            })
          : '';
        setResult({ uri, path });
      })
      .catch(() => {
        if (!cancelled) setResult({ uri, path: '' });
      });
    return () => {
      cancelled = true;
    };
  }, [uri]);
  return result && result.uri === uri ? result.path : null;
}

export function ReferenceBand({
  uri,
  edge,
  side,
  holding,
  layer,
  lines,
}: {
  uri: string;
  edge: number;
  side: number;
  holding: boolean;
  layer: Layer;
  lines: string | null;
}) {
  const offset = side * (1 - BAND);
  const left = !holding && edge === 2 ? offset : 0;
  const top = !holding && edge === 3 ? offset : 0;
  const width = !holding && edge % 2 === 0 ? side * BAND : side;
  const height = !holding && edge % 2 === 1 ? side * BAND : side;
  const border = ['borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderTopWidth'][edge];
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
          left: !holding && edge === 0 ? -offset : 0,
          top: !holding && edge === 1 ? -offset : 0,
        }}
      >
        {layer === 'Viền' && !!lines && !holding ? (
          <Svg width={side} height={side} viewBox="0 0 160 160">
            <Path d={lines} stroke={stage.bg} strokeWidth={1.6} fill="none" />
            <Path d={lines} stroke={stage.guide} strokeWidth={0.85} fill="none" />
          </Svg>
        ) : (
          <Image
            source={{ uri }}
            contentFit="cover"
            style={{ width: side, height: side, opacity: holding ? 0.75 : layer === 'Đậm' ? 0.58 : 0.3 }}
          />
        )}
      </View>
      {!holding && <View style={[StyleSheet.absoluteFill, { borderColor: stage.marker, [border]: 2 }]} />}
    </View>
  );
}

const arrows = { trái: 'arrow-back', phải: 'arrow-forward', lên: 'arrow-up', xuống: 'arrow-down' } as const;

export function LiveGuide({
  side,
  split,
  index,
  edge,
  progress,
  preview,
}: {
  side: number;
  split: boolean;
  index: number;
  edge: number;
  progress: number;
  preview: StampPreview | null;
}) {
  const move = movement(split, index, edge);
  const r = Math.max(14, Math.min(26, side * 0.075));
  const mid = side / 2;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessible
      accessibilityLabel={
        [move && 'Gợi ý dịch máy sang hướng ' + move, progress === 1 && 'Khung hình ổn định']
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
            stroke={preview.hint ? stage.amber : stage.marker}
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
            left: mid - 15,
            top: edge === 1 && split ? side - 35 : 5,
            borderRadius: 15,
            width: 30,
            height: 30,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: stage.surface,
          }}
        >
          <Ionicons name={arrows[move]} size={22} color={stage.guide} />
        </View>
      )}
    </View>
  );
}

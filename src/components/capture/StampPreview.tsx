import { Image } from 'expo-image';
import { View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { MarkingFrame } from '@/components/capture/MarkingFrame';
import { useZoom } from '@/components/capture/useZoom';
import type { Point } from '@/lib/images/photoMarks';
import { stage, space } from '@/theme';

/** Ảnh cũ kèm khung tem app nhận được. Chỉ để xem, không kéo góc. */
export function StampPreview({
  uri,
  width,
  height,
  corners,
}: {
  uri: string;
  width: number;
  height: number;
  corners: Point[];
}) {
  const ratio = width && height ? width / height : 4 / 3;
  const zoom = useZoom();
  const points = corners.map(([x, y]) => `${x},${y}`).join(' ');
  return (
    <View testID="man-hieu-chuan" style={{ gap: space.s }}>
      <MarkingFrame checking compact ratio={ratio} zoom={zoom} zoomID="phong-to-tem" testID="vung-xem-tem">
        <View testID="khung-hieu-chuan" style={{ width: '100%', aspectRatio: ratio }}>
          <Image
            draggable={false}
            source={{ uri }}
            style={{ width: '100%', height: '100%' }}
            contentFit="fill"
            accessibilityLabel="Ảnh gốc"
          />
          {corners.length === 4 && (
            <Svg
              pointerEvents="none"
              width="100%"
              height="100%"
              style={{ position: 'absolute', left: 0, top: 0 }}
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
            >
              <Polygon
                testID="vung-tem"
                points={points}
                fill="none"
                stroke={stage.underlay}
                strokeWidth={0.012 / zoom.view.zoom}
              />
              <Polygon points={points} fill="none" stroke="#FFB020" strokeWidth={0.006 / zoom.view.zoom} />
            </Svg>
          )}
        </View>
      </MarkingFrame>
    </View>
  );
}

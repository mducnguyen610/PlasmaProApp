import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { MarkingFrame, ZoomButton } from '@/components/capture/MarkingFrame';
import { StepPrompt } from '@/components/capture/StepPrompt';
import type { StampResult } from '@/lib/capture/stampDetect';
import type { Point } from '@/lib/images/photoMarks';
import { stage, space } from '@/theme';

const messages = {
  scanning: 'Đang tìm tem trên ảnh…',
  found: 'Kiểm tra khung vàng trước khi xác nhận tem.',
  missing: 'Không tìm thấy tem. Nếu thấy rõ tem, hãy đánh dấu thủ công.',
  multiple: 'Có nhiều vùng giống tem. Hãy đánh dấu tem cần dùng.',
  error: 'Không đọc được ảnh để tìm tem. Hãy thử lại.',
  saved: 'Vị trí tem đã xác nhận.',
  skipped: 'Ảnh này không dùng tem.',
};

export function StampEditor({
  uri,
  width,
  height,
  corners,
  status,
  compact,
  action,
}: {
  action?: ReactNode;
  compact?: boolean;
  uri: string;
  width: number;
  height: number;
  corners: Point[];
  status: StampResult['status'] | 'scanning' | 'saved' | 'skipped';
}) {
  const ratio = width && height ? width / height : 4 / 3;
  const [zoom, setZoom] = useState<1 | 2 | 3>(1);
  const points = corners.map(([x, y]) => `${x},${y}`).join(' ');
  const prompt = messages[status];
  return (
    <View testID="man-hieu-chuan" style={{ gap: space.s }}>
      <MarkingFrame checking compact={compact} ratio={ratio} zoom={zoom} testID="vung-xem-tem">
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
              <Polygon testID="vung-tem" points={points} fill="none" stroke={stage.underlay} strokeWidth={0.012} />
              <Polygon points={points} fill="none" stroke="#FFB020" strokeWidth={0.006} />
            </Svg>
          )}
        </View>
      </MarkingFrame>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.m }}>
        <ZoomButton testID="phong-to-tem" zoom={zoom} onChange={setZoom} />
        {action ? <View style={{ flexShrink: 1 }}>{action}</View> : null}
      </View>
      {!compact && (
        <StepPrompt
          gesture={corners.length === 4 ? (zoom === 1 ? 'zoom' : 'pan') : undefined}
          testID="cau-nhac-hieu-chuan"
          text={prompt}
          tone={corners.length === 4 ? 'done' : status === 'scanning' || status === 'skipped' ? 'todo' : 'warn'}
        />
      )}
    </View>
  );
}

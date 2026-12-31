import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg from 'react-native-svg';

import { visiblePart, type ZoomView } from '@/lib/capture/zoomView';

/**
 * Lớp nét vẽ trên ảnh đang phóng. Chỉ dựng phần đang thấy trong khung.
 * Trên Android mỗi Svg là một ảnh bitmap đúng bằng cỡ của nó: dựng cả ảnh phóng 4× cần hơn 100 MB và làm ứng dụng tắt.
 * units: cỡ hệ tọa độ của nét vẽ, mặc định 0..1 theo ảnh.
 */
export function ZoomSvg({
  view,
  units: [w, h] = [1, 1],
  children,
}: {
  view: ZoomView;
  units?: [number, number];
  children: ReactNode;
}) {
  const { left, top, side } = visiblePart(view);
  return (
    <View
      pointerEvents="none"
      testID="lop-net-ve"
      style={{
        position: 'absolute',
        left: `${left * 100}%`,
        top: `${top * 100}%`,
        width: `${side * 100}%`,
        height: `${side * 100}%`,
      }}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`${left * w} ${top * h} ${side * w} ${side * h}`}
        preserveAspectRatio="none"
      >
        {children}
      </Svg>
    </View>
  );
}

import { useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { touchArea, useZoom, useZoomGestures, ZoomButton, type Zoom } from '@/components/capture/useZoom';
import { useEdgeHold } from '@/components/capture/useEdgeHold';
import type { Point } from '@/lib/images/photoMarks';
import { radius } from '@/theme';

// Chừa chỗ cho thanh tiêu đề, hai lựa chọn phạm vi, công cụ tem và nút xác nhận.
export const CHECK_RESERVED = 498;

// Giới hạn chiều cao bằng cách thu cả hai chiều theo cùng một hệ số.
export function usePhotoFrame(ratio: number, reservedHeight: number, room = Infinity) {
  const { height, fontScale } = useWindowDimensions();
  const limit = Math.max(160, Math.min(room, Math.max(180, height - reservedHeight - Math.max(0, fontScale - 1) * 72)));
  // Hai lớp: trên điện thoại, đặt aspectRatio cùng chỗ với maxWidth thì chiều cao tính theo bề rộng chưa giới hạn,
  // để lại khoảng trống dưới ảnh và đẩy các nút khỏi màn.
  return {
    outer: { width: '100%', maxWidth: limit * ratio, alignSelf: 'center' },
    inner: { width: '100%', aspectRatio: ratio },
  } as const;
}

/** Cùng một cửa sổ cho hiệu chuẩn và đánh dấu. Chỉ ảnh thật bên trong nhận điểm chạm. Không truyền `zoom` thì ảnh đứng yên. */
export function MarkingFrame({
  ratio,
  zoom,
  zoomTo,
  zoomID,
  compact,
  reserved,
  room,
  checking,
  locked,
  hold,
  children,
  testID,
}: {
  ratio: number;
  zoom?: Zoom;
  /** Chỗ nên nhìn khi bấm nút phóng lần đầu. */
  zoomTo?: Point;
  zoomID?: string;
  compact?: boolean;
  reserved?: number;
  /** Chiều cao thật còn lại cho ảnh, khi màn đo được phần nút bên dưới. */
  room?: number;
  checking?: boolean;
  /** Công cụ đang dùng một ngón để vẽ. Hai ngón vẫn phóng và kéo ảnh. */
  locked?: boolean;
  /** Tay chạm ảnh là khóa cuộn ngay, cả khi công cụ chỉ cần chạm từng điểm. */
  hold?: boolean;
  children: ReactNode;
  testID?: string;
}) {
  const [width, setWidth] = useState(0);
  const [row, setRow] = useState(0);
  const frame = usePhotoFrame(ratio, reserved ?? (checking ? CHECK_RESERVED : compact ? 360 : 290), room);
  const still = useZoom();
  const { view } = zoom ?? still;
  const { ref, ...gestures } = useZoomGestures(zoom ?? still, { locked, hold: hold || locked });
  const height = width / ratio;
  useEdgeHold(ref, !!zoom && (!!locked || view.zoom > 1), height);
  const w = width * view.zoom,
    h = height * view.zoom;
  // Ảnh hẹp còn lề rộng thì đặt nút phóng cạnh ảnh, để nút không che điểm kéo.
  const beside = width > 0 && (row - width) / 2 >= 64;
  const image = (
    <View
      ref={ref}
      testID="vung-anh-chung"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      {...(zoom ? gestures : null)}
      style={{
        ...frame.inner,
        overflow: 'hidden',
        borderRadius: radius.m,
        ...(zoom ? touchArea(view.zoom === 1 && !locked) : null),
      }}
    >
      {width > 0 ? (
        <View testID={testID} style={{ width, height, overflow: 'hidden' }}>
          <View
            style={{
              position: 'absolute',
              left: width / 2 - view.center[0] * w,
              top: height / 2 - view.center[1] * h,
              width: w,
              height: h,
            }}
          >
            {children}
          </View>
        </View>
      ) : null}
      {zoom && !beside ? <ZoomButton zoom={zoom} testID={zoomID} to={zoomTo} /> : null}
    </View>
  );
  return (
    <View style={{ width: '100%' }} onLayout={(e) => setRow(e.nativeEvent.layout.width)}>
      <View style={frame.outer}>{image}</View>
      {zoom && beside ? (
        <ZoomButton zoom={zoom} testID={zoomID} to={zoomTo} right={(row - width) / 2 - 64} bottom={0} />
      ) : null}
    </View>
  );
}

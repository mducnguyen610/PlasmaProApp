import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { radius, stage, T } from '@/theme';

// Chừa chỗ cho thanh tiêu đề, hai lựa chọn phạm vi, công cụ tem và nút xác nhận.
export const CHECK_RESERVED = 498;

// Giới hạn chiều cao bằng cách thu cả hai chiều theo cùng một hệ số.
export function usePhotoFrame(ratio: number, reservedHeight: number) {
  const { height, fontScale } = useWindowDimensions();
  const limit = Math.max(180, height - reservedHeight - Math.max(0, fontScale - 1) * 72);
  return { width: '100%', maxWidth: limit * ratio, aspectRatio: ratio, alignSelf: 'center' } as const;
}

/** Cùng một cửa sổ cho hiệu chuẩn và đánh dấu. Chỉ ảnh thật bên trong nhận điểm chạm. */
export function MarkingFrame({
  ratio,
  zoom = 1,
  compact,
  reserved,
  checking,
  locked,
  focus,
  children,
  testID,
}: {
  focus?: [number, number];
  ratio: number;
  zoom?: number;
  compact?: boolean;
  reserved?: number;
  checking?: boolean;
  locked?: boolean;
  children: ReactNode;
  testID?: string;
}) {
  const [width, setWidth] = useState(0);
  const frame = usePhotoFrame(ratio, reserved ?? (checking ? CHECK_RESERVED : compact ? 360 : 290));
  const horizontal = useRef<ScrollViewInstance>(null);
  const vertical = useRef<ScrollViewInstance>(null);
  const height = width / ratio;
  const w = width * zoom;
  const h = w / ratio;
  const fx = focus?.[0],
    fy = focus?.[1];
  useLayoutEffect(() => {
    if (fx === undefined || fy === undefined) return;
    horizontal.current?.scrollTo({ x: Math.max(0, fx * w - width / 2), animated: false });
    vertical.current?.scrollTo({ y: Math.max(0, fy * h - height / 2), animated: false });
  }, [fx, fy, width, height, w, h]);
  return (
    <View
      testID="vung-anh-chung"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ ...frame, overflow: 'hidden', borderRadius: radius.m }}
    >
      {width > 0 ? (
        <ScrollView
          ref={vertical}
          testID={testID}
          onContentSizeChange={
            compact || focus
              ? (_, contentH) =>
                  vertical.current?.scrollTo({
                    y: Math.max(0, contentH * (focus?.[1] ?? 0.5) - height / 2),
                    animated: false,
                  })
              : undefined
          }
          nestedScrollEnabled
          scrollEnabled={!locked && h > height + 0.5}
          style={{ width, height }}
          contentContainerStyle={{ minHeight: height, justifyContent: 'center' }}
        >
          <ScrollView
            ref={horizontal}
            horizontal
            onContentSizeChange={
              compact || focus
                ? (contentW) =>
                    horizontal.current?.scrollTo({
                      x: Math.max(0, contentW * (focus?.[0] ?? 0.5) - width / 2),
                      animated: false,
                    })
                : undefined
            }
            nestedScrollEnabled
            scrollEnabled={!locked && w > width + 0.5}
            showsHorizontalScrollIndicator={false}
            style={{ width, height: h, flexGrow: 0 }}
            contentContainerStyle={{ minWidth: width, justifyContent: 'center' }}
          >
            <View style={{ width: w, height: h }}>{children}</View>
          </ScrollView>
        </ScrollView>
      ) : null}
    </View>
  );
}

export function ZoomButton({
  zoom,
  onChange,
  testID,
}: {
  zoom: 1 | 2 | 3;
  onChange: (next: 1 | 2 | 3) => void;
  testID: string;
}) {
  const K = useInk();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={zoom === 3 ? 'Thu về 1×' : `Phóng ${zoom + 1}×`}
      accessibilityValue={{ text: `${zoom}×` }}
      onPress={() => {
        onChange(zoom === 3 ? 1 : zoom === 1 ? 2 : 3);
      }}
      style={({ pressed }) => ({
        width: 54,
        height: 48,
        borderRadius: radius.m,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: zoom > 1 ? K.primarySoft : stage.surfaceHi,
        opacity: pressed ? 0.65 : 1,
      })}
    >
      <View style={{ width: 34, height: 28, justifyContent: 'center', alignItems: 'center' }}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              width: 8,
              height: 8,
              borderColor: zoom > 1 ? K.primary : K.text,
              ...(i < 2 ? { top: 0, borderTopWidth: 2 } : { bottom: 0, borderBottomWidth: 2 }),
              ...(i % 2 ? { right: 0, borderRightWidth: 2 } : { left: 0, borderLeftWidth: 2 }),
            }}
          />
        ))}
        <Text style={{ color: zoom > 1 ? K.primary : K.text, fontSize: T.small, fontWeight: '700' }}>{zoom}×</Text>
      </View>
    </Pressable>
  );
}

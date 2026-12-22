import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { stopGestureHint } from './GestureGuide';
import { useInk } from '@/components/surface';
import { Text } from '@/components/Text';
import { stage } from '@/theme';

/** Cùng một cửa sổ cho hiệu chuẩn và đánh dấu. Chỉ ảnh thật bên trong nhận điểm chạm. */
export function MarkingFrame({ ratio, zoom = 1, compact, locked, children, testID }: {
  ratio: number; zoom?: number; compact?: boolean; locked?: boolean; children: ReactNode; testID?: string;
}) {
  const [width, setWidth] = useState(0);
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const maxWidth = compact ? Math.max(180, windowHeight - 360 - Math.max(0, fontScale - 1) * 72) : undefined;
  const horizontal = useRef<ScrollViewInstance>(null);
  const vertical = useRef<ScrollViewInstance>(null);
  const height = width;
  const w = Math.min(width, height * ratio) * zoom;
  const h = w / ratio;
  return <View onTouchStart={stopGestureHint} onPointerDown={stopGestureHint} testID="vung-anh-chung" onLayout={e => setWidth(e.nativeEvent.layout.width)}
    style={{ width: '100%', maxWidth, alignSelf: 'center', aspectRatio: 1, overflow: 'hidden', borderRadius: 12, backgroundColor: '#000000' }}>
    {width > 0 ? <ScrollView ref={vertical} testID={testID}
      onContentSizeChange={compact ? (_, contentH) => vertical.current?.scrollTo({ y: Math.max(0, (contentH - height) / 2), animated: false }) : undefined} nestedScrollEnabled scrollEnabled={!locked && h > height + 0.5}
      style={{ width, height }} contentContainerStyle={{ minHeight: height, justifyContent: 'center' }}>
      <ScrollView ref={horizontal} horizontal
        onContentSizeChange={compact ? (contentW) => horizontal.current?.scrollTo({ x: Math.max(0, (contentW - width) / 2), animated: false }) : undefined}
        nestedScrollEnabled scrollEnabled={!locked && w > width + 0.5} showsHorizontalScrollIndicator={false}
        style={{ width, height: h, flexGrow: 0 }} contentContainerStyle={{ minWidth: width, justifyContent: 'center' }}>
        <View style={{ width: w, height: h }}>{children}</View>
      </ScrollView>
    </ScrollView> : null}
  </View>;
}

export function ZoomButton({ zoom, onChange, testID }: {
  zoom: 1 | 2 | 3; onChange: (next: 1 | 2 | 3) => void; testID: string;
}) {
  const K = useInk();
  return (
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={zoom === 3 ? 'Thu về 1×' : `Phóng ${zoom + 1}×`} accessibilityValue={{ text: `${zoom}×` }}
        onPress={() => { stopGestureHint(); onChange(zoom === 3 ? 1 : zoom === 1 ? 2 : 3); }}
        style={({ pressed }) => ({ width: 54, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: zoom > 1 ? K.primarySoft : stage.surfaceHi, opacity: pressed ? 0.65 : 1 })}>
        <View style={{ width: 34, height: 28, justifyContent: 'center', alignItems: 'center' }}>
          {[0, 1, 2, 3].map(i => <View key={i} style={{ position: 'absolute', width: 8, height: 8, borderColor: zoom > 1 ? K.primary : K.text,
            ...(i < 2 ? { top: 0, borderTopWidth: 2 } : { bottom: 0, borderBottomWidth: 2 }),
            ...(i % 2 ? { right: 0, borderRightWidth: 2 } : { left: 0, borderLeftWidth: 2 }) }} />)}
          <Text style={{ color: zoom > 1 ? K.primary : K.text, fontSize: 15, fontWeight: '700' }}>{zoom}×</Text>
        </View>
      </Pressable>
  );
}

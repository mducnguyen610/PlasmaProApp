import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useInk } from '@/components/surface';
import { Text } from '@/components/Text';
import { stage } from '@/theme';

/** Cùng một cửa sổ cho hiệu chuẩn và đánh dấu. Chỉ ảnh thật bên trong nhận điểm chạm. */
export function MarkingFrame({ ratio, zoom = 1, children, testID }: {
  ratio: number; zoom?: number; children: ReactNode; testID?: string;
}) {
  const [width, setWidth] = useState(0);
  const height = width;
  const w = Math.min(width, height * ratio) * zoom;
  const h = w / ratio;
  return <View testID="vung-anh-chung" onLayout={e => setWidth(e.nativeEvent.layout.width)}
    style={{ width: '100%', aspectRatio: 1, overflow: 'hidden', borderRadius: 12, backgroundColor: '#000000' }}>
    {width > 0 ? <ScrollView testID={testID} nestedScrollEnabled scrollEnabled={h > height + 0.5}
      style={{ width, height }} contentContainerStyle={{ minHeight: height, justifyContent: 'center' }}>
      <ScrollView horizontal nestedScrollEnabled scrollEnabled={w > width + 0.5} showsHorizontalScrollIndicator={false}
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
        onPress={() => onChange(zoom === 3 ? 1 : zoom === 1 ? 2 : 3)}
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

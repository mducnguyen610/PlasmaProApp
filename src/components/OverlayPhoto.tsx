import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import type { Point } from '@/lib/imageLabel';
import { DEMO_ASSETS } from '@/lib/seed';
import { TISSUE_COLOR } from '@/lib/tissueRegions';
import type { WoundImage } from '@/lib/types';
import { C } from '@/theme';

const pts = (arr: readonly (readonly [number, number])[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

/**
 * 15/12/2026: ảnh vết thương giữ đúng tỉ lệ ảnh gốc trong khung rộng width, cao tối đa maxHeight (khung thừa nền tối),
 * kèm lớp đường viền toàn vết (nét đứt trắng) và vùng mô (tô bán trong suốt, viền cùng màu) vẽ theo tọa độ 0..1 của ảnh gốc.
 * Lớp phủ chỉ vẽ trên màn hình, không đổi ảnh gốc. Dùng ở tab Ảnh của hồ sơ vết và màn So sánh ảnh.
 */
export function OverlayPhoto({ im, width, maxHeight, overlay, testID }: { im: WoundImage; width: number; maxHeight: number; overlay: boolean; testID?: string }) {
  const [ratio, setRatio] = useState(im.capture?.width && im.capture?.height ? im.capture.width / im.capture.height : 4 / 3);
  const source = im.uri ? { uri: im.uri } : DEMO_ASSETS[im.demoAsset ?? 1];
  const h = Math.min(width / ratio, maxHeight);
  const w = h * ratio;
  const outline = im.label?.outline && im.label.outline.length >= 3 ? im.label.outline : null;
  const regions = im.tissue?.regions ?? [];
  return (
    <View style={{ width, height: h, alignItems: 'center', justifyContent: 'center', backgroundColor: C.text }}>
      <View testID={testID} style={{ width: w, height: h }}>
        <Image source={source} style={{ width: w, height: h }} contentFit="fill" accessibilityLabel={`Ảnh ${im.id}`}
          onLoad={(e) => { if (!im.capture?.width && e.source.width && e.source.height) setRatio(e.source.width / e.source.height); }} />
        {overlay && (outline || regions.length) ? <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} viewBox="0 0 1 1" preserveAspectRatio="none">
          {regions.map((r) => <Polygon key={r.id} points={pts(r.polygon)} fill={TISSUE_COLOR[r.tissue] + '59'} stroke={TISSUE_COLOR[r.tissue]} strokeWidth={0.004} />)}
          {outline ? <Polygon points={pts(outline as Point[])} fill="none" stroke="#FFFFFF" strokeWidth={0.005} strokeDasharray="0.014,0.01" /> : null}
        </Svg> : null}
      </View>
    </View>
  );
}

/** true khi ảnh có lớp nhãn để bật tắt (đường viền hoặc vùng mô). */
export const hasOverlay = (im: WoundImage) => !!(im.label?.outline && im.label.outline.length >= 3) || !!im.tissue?.regions.length;

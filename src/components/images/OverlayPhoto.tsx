import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';

import { PhotoError } from '@/components/images/PhotoViewer';
import { sourceKey, usePhotoSource } from '@/lib/images/photoFiles';
import { regionPath, TISSUE_COLOR } from '@/lib/measure/tissueRegions';
import type { WoundImage } from '@/lib/types';
import { stage } from '@/theme';

const pts = (arr: readonly (readonly [number, number])[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

/**
 * Ảnh vết thương giữ đúng tỉ lệ ảnh gốc trong khung rộng width, cao tối đa maxHeight (khung thừa nền tối),
 * kèm lớp đường viền toàn vết (nét đứt trắng) và vùng mô (tô bán trong suốt, viền cùng màu) vẽ theo tọa độ 0..1 của ảnh gốc.
 * Lớp phủ chỉ vẽ trên màn hình, không đổi ảnh gốc. Dùng ở màn một lần khám và màn So sánh ảnh.
 */
type OverlayProps = {
  im: WoundImage;
  width: number;
  maxHeight: number;
  overlay: boolean;
  testID?: string;
  rotate?: number;
};

export function OverlayPhoto(props: OverlayProps) {
  const source = usePhotoSource(props.im);
  return <OverlayFrame key={sourceKey(source)} source={source} {...props} />;
}

function OverlayFrame({
  im,
  source,
  width,
  maxHeight,
  overlay,
  testID,
  rotate = 0,
}: OverlayProps & { source: ReturnType<typeof usePhotoSource> }) {
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [ratio, setRatio] = useState(
    im.capture?.width && im.capture?.height ? im.capture.width / im.capture.height : 4 / 3,
  );
  // Xoay chỉ khi hiển thị (căn theo hướng đầu). Khung bao của ảnh đã xoay phải nằm trọn trong width × maxHeight:
  // với góc θ, ảnh rộng w, cao h = w / ratio chiếm khung bao (w|cos θ| + h|sin θ|) × (w|sin θ| + h|cos θ|). Ảnh và lớp nhãn xoay cùng một khối nên luôn khớp.
  const rad = ((((rotate % 360) + 360) % 360) * Math.PI) / 180;
  const cs = Math.abs(Math.cos(rad)),
    sn = Math.abs(Math.sin(rad));
  const k = Math.min(width / (cs + sn / ratio), maxHeight / (sn + cs / ratio));
  const w = k,
    h = k / ratio;
  const boxH = w * sn + h * cs;
  return (
    <View
      style={{
        width,
        height: boxH,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        backgroundColor: stage.bg,
      }}
    >
      <View testID={testID} style={{ width: w, height: h, transform: rad ? [{ rotate: `${rotate}deg` }] : undefined }}>
        <Image
          key={attempt}
          source={source}
          style={{ width: w, height: h }}
          contentFit="contain"
          accessibilityLabel={`Ảnh ${im.id}`}
          onError={() => setStatus('error')}
          onLoad={({ source: s }) => {
            if (s.width && s.height) setRatio(s.width / s.height);
            setStatus('ready');
          }}
        />
        {status === 'ready' && overlay && <PhotoLabelLayer im={im} />}
      </View>
      {status === 'error' && (
        <PhotoError
          compact={width < 170 || boxH < 140}
          retry={() => {
            setStatus('loading');
            retry((n) => n + 1);
          }}
        />
      )}
    </View>
  );
}

/** true khi ảnh có lớp nhãn để bật tắt (đường viền hoặc vùng mô). */
export const hasOverlay = (im: WoundImage) =>
  !!(im.label?.outline && im.label.outline.length >= 3) || !!im.tissue?.regions.length;

/** Ảnh và lớp nhãn dùng chung khung, kể cả khi phóng to. */
export function PhotoLabelLayer({ im }: { im: WoundImage }) {
  if (!hasOverlay(im)) return null;
  const outline = im.label?.outline && im.label.outline.length >= 3 ? im.label.outline : null;
  const regions = im.tissue?.regions ?? [];
  return (
    <Svg
      pointerEvents="none"
      width="100%"
      height="100%"
      style={{ position: 'absolute', left: 0, top: 0 }}
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
    >
      {regions.map((r) => (
        <Path
          key={r.id}
          d={regionPath(r)}
          fillRule="evenodd"
          fill={TISSUE_COLOR[r.tissue] + '59'}
          stroke={TISSUE_COLOR[r.tissue]}
          strokeWidth={0.004}
        />
      ))}
      {outline ? (
        <Polygon points={pts(outline)} fill="none" stroke="#FFFFFF" strokeWidth={0.005} strokeDasharray="0.014,0.01" />
      ) : null}
    </Svg>
  );
}

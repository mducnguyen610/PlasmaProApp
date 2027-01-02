/**
 * Hai ảnh cạnh nhau (lần đầu và gần nhất, hoặc lần trước và lần này), dòng thay đổi diện tích và nét diễn biến.
 * Dùng chung cho màn vết thương của bác sĩ và bệnh nhân, màn sau khi lưu phiếu và màn Phác đồ.
 */
import { AreaMethod } from '@/components/wound/AreaMethod';
import { AppIcon } from '@/components/base/AppIcon';
import { Image, type ImageProps } from 'expo-image';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { Text } from '@/components/base/Text';
import { usePhotoSource } from '@/lib/images/photoFiles';
import type { ChangeLine } from '@/lib/wound/woundPage';
import type { WoundImage } from '@/lib/types';
import type { Visit } from '@/lib/wound/visits';
import { bar, C, numeric, radius, size, space, stage, T } from '@/theme';

export type PairItem = { image: WoundImage; label: string; area?: string; onPress: () => void };

const MAX_HEIGHT = 420;
/** Khung giữ tỉ lệ từ 2:1 tới 3:4. Ảnh ngoài khoảng này vẫn nằm trọn trong khung. */
const clampRatio = (r: number) => Math.min(2, Math.max(3 / 4, r));

const PairPhoto = ({ image, onLoad }: { image: WoundImage; onLoad: ImageProps['onLoad'] }) => (
  <Image
    source={usePhotoSource(image, true)}
    style={{ width: '100%', height: '100%' }}
    contentFit="contain"
    onLoad={onLoad}
  />
);

/** Ảnh không bị cắt: khung lấy tỉ lệ của ảnh cao hơn, ảnh còn lại nằm trọn bên trong. */
export function PhotoPair({ items, testID = 'cap-anh' }: { items: PairItem[]; testID?: string }) {
  const [width, setWidth] = useState(0);
  const [loaded, setLoaded] = useState<Record<string, number>>({});
  const ratioOf = (im: WoundImage) =>
    im.capture?.width && im.capture.height ? im.capture.width / im.capture.height : (loaded[im.id] ?? 3 / 4);
  const ratio = Math.min(...items.map((i) => clampRatio(ratioOf(i.image))));
  const room = (width - space.xxs * (items.length - 1)) / items.length;
  // Chạm trần chiều cao thì thu cả chiều rộng, để không hở dải tối hai bên.
  const each = Math.min(room, MAX_HEIGHT * ratio);
  return (
    <View
      testID={testID}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', justifyContent: 'center', gap: space.xxs }}
    >
      {width > 0 &&
        items.map((item, i) => (
          <Pressable
            key={i}
            testID={`${testID}-${i + 1}`}
            accessibilityRole="imagebutton"
            onPress={item.onPress}
            accessibilityLabel={[item.label, item.area, 'Mở ảnh'].filter(Boolean).join(', ')}
            style={({ pressed }) => ({
              width: each,
              height: each / ratio,
              backgroundColor: stage.bg,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <PairPhoto
              image={item.image}
              onLoad={({ source: s }) => {
                if (s.width && s.height && !loaded[item.image.id])
                  setLoaded((old) => ({ ...old, [item.image.id]: s.width / s.height }));
              }}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: space.s,
                bottom: space.s,
                maxWidth: each - space.l,
                backgroundColor: stage.messageBg,
                borderRadius: radius.s,
                paddingHorizontal: space.s,
                paddingVertical: space.xs,
              }}
            >
              <Text style={[{ color: stage.text, fontSize: T.caption }, numeric]}>{item.label}</Text>
              {item.area ? (
                <Text style={[{ color: stage.text, fontSize: T.body, fontWeight: '700' }, numeric]}>{item.area}</Text>
              ) : null}
            </View>
          </Pressable>
        ))}
    </View>
  );
}

/** Nét diễn biến nhỏ: chỉ các lần có số đo, khoảng cách đều. Số chính xác xem ở biểu đồ đầy đủ. */
function Sparkline({ visits }: { visits: Visit[] }) {
  const rows = visits.filter((v) => v.areaCm2 != null).slice(-6);
  if (rows.length < 2) return null;
  const w = 88,
    h = 36,
    pad = 5;
  const top = Math.max(...rows.map((v) => v.areaCm2!)) || 1;
  const at = rows.map((v, i) => ({
    x: pad + (i * (w - pad * 2)) / (rows.length - 1),
    y: h - pad - (v.areaCm2! / top) * (h - pad * 2),
  }));
  return (
    <Svg width={w} height={h}>
      {at.slice(1).map((p, i) => (
        <Line key={i} x1={at[i].x} y1={at[i].y} x2={p.x} y2={p.y} stroke={bar.blue} strokeWidth={2.5} />
      ))}
      {at.map((p, i) => (
        <Circle key={i} cx={p.x} cy={p.y} r={i === at.length - 1 ? 4.5 : 3} fill={bar.blue} />
      ))}
    </Svg>
  );
}

/** Chữ lớn là phần trăm khi so được. Mũi tên và số dùng màu trung tính: diện tích giảm không tự có nghĩa là đang lành. */
export function ChangeSummary({
  line,
  notes,
  visits,
  expanded,
  onToggle,
  testID = 'dong-thay-doi',
}: {
  line: ChangeLine;
  notes?: (string | undefined | null | false)[];
  visits?: Visit[];
  expanded?: boolean;
  onToggle?: () => void;
  testID?: string;
}) {
  // Màn hẹp hoặc chữ lớn: bỏ nét nhỏ, giữ chữ; chạm vẫn mở biểu đồ đầy đủ.
  const { width, fontScale } = useWindowDimensions();
  const roomy = width >= 360 && fontScale <= 1.15;
  const extra = (notes ?? []).filter((x): x is string => !!x);
  const said = `${line.arrow === 'down' ? 'Diện tích giảm ' : line.arrow === 'up' ? 'Diện tích tăng ' : ''}${line.main}, ${line.sub}`;
  const chart = !!onToggle && !!visits?.some((v) => v.areaCm2 != null);
  const body = (
    <>
      <View
        style={{ flexDirection: 'row', flexWrap: chart ? 'nowrap' : 'wrap', alignItems: 'center', columnGap: space.m }}
      >
        {line.number || line.arrow ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xxs }}>
            {line.arrow ? (
              <AppIcon name={line.arrow === 'down' ? 'arrow-down' : 'arrow-up'} size={size.icon.m} color={C.text} />
            ) : null}
            {line.number ? (
              <Text style={[{ color: C.text, fontSize: T.stat, fontWeight: '700' }, numeric]}>{line.main}</Text>
            ) : null}
          </View>
        ) : null}
        <View
          style={{
            flexGrow: 1,
            flexShrink: 1,
            flexBasis: line.number && !chart ? 100 : 0,
            minWidth: 0,
            gap: space.xxs,
          }}
        >
          {!line.number ? <Text style={{ color: C.text, fontWeight: '700' }}>{line.main}</Text> : null}
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{line.sub}</Text>
        </View>
        {chart ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            {roomy ? <Sparkline visits={visits!} /> : null}
            <AppIcon name={expanded ? 'chevron-up' : 'chevron-down'} size={size.icon.s} color={C.textSoft} />
          </View>
        ) : null}
      </View>
      {extra.map((x) => (
        <AreaMethod key={x} method={x} tone={C.textSoft} />
      ))}
    </>
  );
  const row = { justifyContent: 'center' as const, gap: space.xxs, minHeight: size.touch };
  if (!chart)
    return (
      <View testID={testID} accessible accessibilityLabel={[said, ...extra].join(', ')} style={row}>
        {body}
      </View>
    );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ expanded: !!expanded }}
      onPress={onToggle}
      accessibilityLabel={[said, ...extra, expanded ? 'Thu gọn biểu đồ' : 'Mở biểu đồ diện tích'].join(', ')}
      style={({ pressed }) => ({ ...row, opacity: pressed ? 0.7 : 1 })}
    >
      {body}
    </Pressable>
  );
}

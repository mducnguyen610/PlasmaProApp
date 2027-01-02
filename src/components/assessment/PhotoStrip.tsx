/**
 * Ảnh nhỏ đứng yên dưới thanh bước của phiếu đánh giá: câu hỏi cuộn, ảnh ở lại để đối chiếu.
 * Chạm ảnh để mở lớn ngay tại chỗ, chạm ảnh lớn để xem toàn màn hình. Đổi góc, ẩn viền hay xem ảnh lần trước chỉ đổi cách xem,
 * không đổi ảnh đánh giá, số đo hay câu trả lời.
 */
import { AreaMethod } from '@/components/wound/AreaMethod';
import { AppIcon } from '@/components/base/AppIcon';
import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { Text } from '@/components/base/Text';
import { FullWoundPhoto } from '@/components/images/PhotoGallery';
import { SetThumbnail } from '@/components/images/SetThumbnail';
import { shotName } from '@/lib/capture/protocol';
import { sourceKey, usePhotoSource } from '@/lib/images/photoFiles';
import { cropToWound, type PhotoReach } from '@/lib/images/woundCrop';
import type { WoundImage } from '@/lib/types';
import { C, numeric, radius, radiusExtra, size, space, stage, T } from '@/theme';

/** Bàn phím đang mở: dải ảnh nhường chỗ cho ô nhập, đóng bàn phím thì hiện lại. */
function useTyping() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOn(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOn(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return on;
}

function WoundWindow({
  image,
  width,
  height,
  reach,
  outline,
}: {
  image: WoundImage;
  width: number;
  height: number;
  reach: PhotoReach;
  outline: boolean;
}) {
  const source = usePhotoSource(image);
  const key = sourceKey(source);
  const [loaded, setLoaded] = useState<{ key: string; ratio: number }>();
  const c = image.capture;
  const ratio = loaded?.key === key ? loaded.ratio : c?.width && c?.height ? c.width / c.height : 4 / 3;
  const points = image.label?.outline && image.label.outline.length >= 3 ? image.label.outline : null;
  const at = cropToWound(points, ratio, width, height, reach);
  const line = points?.map(([x, y]) => `${x * at.width},${y * at.height}`).join(' ');
  return (
    <View style={{ width, height, overflow: 'hidden', borderRadius: radius.m, backgroundColor: stage.bg }}>
      <View style={{ position: 'absolute', left: at.left, top: at.top, width: at.width, height: at.height }}>
        <Image
          source={source}
          style={{ width: at.width, height: at.height }}
          contentFit="fill"
          onLoad={({ source: s }) => s.width && s.height && setLoaded({ key, ratio: s.width / s.height })}
        />
        {outline && line ? (
          <Svg
            testID="vien-anh-dung-yen"
            pointerEvents="none"
            width={at.width}
            height={at.height}
            style={{ position: 'absolute', left: 0, top: 0 }}
          >
            <Polygon points={line} fill="none" stroke={stage.underlay} strokeWidth={4} />
            <Polygon points={line} fill="none" stroke={stage.guide} strokeWidth={2} strokeDasharray="6,4" />
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

function Pill({
  label,
  name,
  on,
  onPress,
  hold,
  testID,
}: {
  label: string;
  name?: string;
  on?: boolean;
  onPress?: () => void;
  /** Chỉ bật khi đang giữ tay. */
  hold?: (on: boolean) => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={name ?? label}
      accessibilityState={{ selected: !!on }}
      accessibilityActions={hold ? [{ name: 'activate' }] : undefined}
      onAccessibilityAction={hold ? () => hold(!on) : undefined}
      onPress={onPress}
      onPressIn={hold ? () => hold(true) : undefined}
      onPressOut={hold ? () => hold(false) : undefined}
      hitSlop={{ top: space.xs, bottom: space.xs }}
      style={{
        minHeight: 36,
        justifyContent: 'center',
        paddingHorizontal: space.m,
        borderRadius: radiusExtra.pill,
        backgroundColor: on ? C.primary : C.card,
      }}
    >
      <Text style={{ color: on ? C.onPrimary : C.primary, fontSize: T.caption, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function PhotoStrip({
  shots,
  last,
  lastDate,
  lastArea,
  reach,
  area,
  source,
  children,
  testID,
}: {
  shots: { image: WoundImage; seq: number; representative: boolean }[];
  last?: WoundImage;
  lastDate?: string | null;
  /** Diện tích của ảnh lần trước, thay số đo hiện tại trong lúc giữ để không đọc nhầm. */
  lastArea?: string;
  /** Vùng nhìn theo câu hỏi đang trả lời: sát bờ, vừa vết hoặc rộng ra da quanh vết. */
  reach: PhotoReach;
  area: string;
  /** Nguồn của diện tích, ví dụ "Ước tính theo tem". */
  source?: string | null;
  /** Thao tác và ghi chú của số đo ở bước diện tích. */
  children?: ReactNode;
  /** testID của khối số đo. */
  testID?: string;
}) {
  const { width: screen, height: tall, fontScale } = useWindowDimensions();
  const typing = useTyping();
  const start = Math.max(
    0,
    shots.findIndex((x) => x.representative),
  );
  const [picked, setPicked] = useState<number | null>(null);
  const [outline, setOutline] = useState(false);
  const [old, setOld] = useState(false);
  const [big, setBig] = useState(false);
  const [full, setFull] = useState(false);
  const [room, setRoom] = useState(0);
  const at = picked !== null && picked < shots.length ? picked : start;
  const shot = shots[at];
  if (typing || !shot) return null;
  const image = old && last ? last : shot.image;
  const areaShown = old && last ? (lastArea ?? 'Chưa có số đo') : area;
  const framing = shot.image.capture?.framing;
  const name = framing?.view === undefined ? '' : (shotName(framing.mode, framing.view) ?? '');
  const title =
    old && last ? `Ảnh lần trước${lastDate ? ` · ${lastDate}` : ''}` : `Ảnh ${shot.seq}${name ? ` · ${name}` : ''}`;
  const small = tall < 640 || screen < 360;
  const side = { width: small ? 88 : 128, height: small ? 96 : 138 };
  const large = { width: room, height: Math.min(300, tall * (small ? 0.28 : 0.34)) };
  const box = big ? large : side;
  const view = room > 0 && (
    <Pressable
      testID="anh-dung-yen"
      accessibilityRole="imagebutton"
      accessibilityLabel={big ? `${title}. Xem toàn màn hình` : `${title}. Mở lớn`}
      onPress={() => (big ? setFull(true) : setBig(true))}
      style={{ ...box }}
    >
      <WoundWindow key={image.id} image={image} {...box} reach={reach} outline={outline} />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          right: space.xs,
          bottom: space.xs,
          padding: space.xs,
          borderRadius: radiusExtra.pill,
          backgroundColor: stage.messageBg,
        }}
      >
        <AppIcon name="expand-outline" size={16} color={stage.text} />
      </View>
    </Pressable>
  );
  const tools = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginLeft: 'auto' }}>
      {(shot.image.label?.outline?.length ?? 0) >= 3 ? (
        <Pill
          testID="bat-vien"
          label="Viền"
          name={outline ? 'Ẩn đường viền' : 'Hiện đường viền'}
          on={outline}
          onPress={() => setOutline(!outline)}
        />
      ) : null}
      {last ? (
        <Pill testID="giu-anh-truoc" label="Lần trước" name="Giữ để xem ảnh lần trước" on={old} hold={setOld} />
      ) : null}
      {big ? (
        <Pressable
          testID="thu-nho-anh"
          accessibilityRole="button"
          accessibilityLabel="Thu nhỏ ảnh"
          onPress={() => setBig(false)}
          hitSlop={space.xs}
          style={{
            width: size.touch,
            minHeight: 36,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radiusExtra.pill,
            backgroundColor: C.card,
          }}
        >
          <AppIcon name="chevron-up" size={20} color={C.primary} />
        </Pressable>
      ) : null}
    </View>
  );
  // Máy thấp: hàng góc chụp chỉ hiện khi mở lớn, để dành chỗ cho câu hỏi.
  const angles = shots.length > 1 && (big || !small) && (
    <View style={{ flexDirection: 'row', gap: space.xs, maxWidth: 260 }} accessibilityRole="radiogroup">
      {shots.map((x, i) => (
        <Pressable
          key={x.image.id}
          testID={`goc-anh-${x.seq}`}
          accessibilityRole="radio"
          accessibilityState={{ checked: i === at }}
          aria-checked={i === at}
          accessibilityLabel={`Xem ảnh ${x.seq}${x.representative ? ', ảnh đo' : ''}`}
          onPress={() => setPicked(i)}
          hitSlop={{ top: space.s, bottom: space.s }}
          style={{ flex: 1 }}
        >
          <SetThumbnail image={x.image} representative={false} selected={i === at} />
        </Pressable>
      ))}
    </View>
  );
  const facts = (
    <View testID={testID} style={{ gap: space.xxs }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs }}>
        <Text
          testID={testID ? 'do-area' : undefined}
          accessibilityLabel={`Diện tích ${areaShown}`}
          style={[{ color: C.text, fontSize: fontScale > 1.2 ? T.label : T.titleM, fontWeight: '700' }, numeric]}
        >
          {areaShown}
        </Text>
        {tools}
      </View>
      {old || at !== start ? (
        <Text style={{ color: C.primary, fontSize: T.caption, fontWeight: '600' }}>{title}</Text>
      ) : source ? (
        <View testID={testID ? 'nguon-do' : undefined}>
          <AreaMethod method={source} compact={small} />
        </View>
      ) : null}
      {children}
    </View>
  );
  return (
    <View
      testID="dai-anh-dung-yen"
      style={{ paddingHorizontal: space.l, paddingVertical: space.s, backgroundColor: C.surfaceMuted }}
    >
      <View
        onLayout={(e) => setRoom(e.nativeEvent.layout.width)}
        style={{ flexDirection: big ? 'column' : 'row', gap: big ? space.s : space.m }}
      >
        {view}
        <View style={{ flex: big ? undefined : 1, minWidth: 0, gap: space.s, justifyContent: 'space-between' }}>
          {facts}
          {angles}
        </View>
      </View>
      {full ? (
        <Modal visible animationType="fade" onRequestClose={() => setFull(false)}>
          <FullWoundPhoto
            image={{ ...image, tissue: undefined }}
            title={title}
            overlay={outline}
            close={() => setFull(false)}
          />
        </Modal>
      ) : null}
    </View>
  );
}

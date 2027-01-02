/**
 * Ảnh đại diện nhỏ, đứng yên dưới thanh bước của phiếu đánh giá: câu hỏi cuộn, ảnh ở lại để đối chiếu.
 * Chạm ảnh để mở lớn ngay tại chỗ, chạm ảnh lớn để xem toàn màn hình. Bốn ảnh còn lại của bộ chỉ hiện ở Xem lại phiếu.
 * Ẩn viền hay xem ảnh lần trước chỉ đổi cách xem, không đổi ảnh đánh giá, số đo hay câu trả lời.
 */
import { AreaMethod } from '@/components/wound/AreaMethod';
import { AppIcon } from '@/components/base/AppIcon';
import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { Text } from '@/components/base/Text';
import { FullWoundPhoto } from '@/components/images/PhotoGallery';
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
        alignItems: 'center',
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
  image: current,
  last,
  lastDate,
  lastArea,
  reach,
  area,
  source,
  adjust,
  children,
  testID,
}: {
  /** Ảnh đại diện đang được đánh giá. */
  image: WoundImage;
  last?: WoundImage;
  lastDate?: string | null;
  /** Diện tích của ảnh lần trước, thay số đo hiện tại trong lúc giữ để không đọc nhầm. */
  lastArea?: string;
  /** Vùng nhìn theo câu hỏi đang trả lời: sát bờ, vừa vết hoặc rộng ra da quanh vết. */
  reach: PhotoReach;
  area: string;
  /** Nguồn của diện tích, ví dụ "Ước tính theo tem". */
  source?: string | null;
  /** Mở công cụ chỉnh đường viền, chỉ ở bước diện tích. */
  adjust?: () => void;
  /** Ghi chú của số đo ở bước diện tích. */
  children?: ReactNode;
  /** testID của khối số đo. */
  testID?: string;
}) {
  const { width: screen, height: tall, fontScale } = useWindowDimensions();
  const typing = useTyping();
  const [outline, setOutline] = useState(false);
  const [old, setOld] = useState(false);
  const [big, setBig] = useState(false);
  const [full, setFull] = useState(false);
  const [room, setRoom] = useState(0);
  if (typing) return null;
  const image = old && last ? last : current;
  const areaShown = old && last ? (lastArea ?? 'Chưa có số đo') : area;
  const title = old && last ? `Ảnh lần trước${lastDate ? ` · ${lastDate}` : ''}` : 'Ảnh đại diện';
  const small = tall < 640 || screen < 360;
  const edge = small ? 84 : 96;
  const side = { width: edge, height: edge };
  // Đủ chỗ thì nút xếp cột bên phải, số đo và cách đo đứng trọn dòng ở giữa.
  const column = !big && !small && fontScale <= 1.2 && !adjust;
  /** Bước diện tích có thêm nút Chỉnh và dòng duyệt viền: nút xuống dưới cách đo để số đo và cách đo liền nhau. */
  const below = !big && !!adjust;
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
    <View
      style={{
        flexDirection: column ? 'column' : 'row',
        flexWrap: column ? 'nowrap' : 'wrap',
        gap: space.xs,
        marginLeft: below ? 0 : 'auto',
      }}
    >
      {(current.label?.outline?.length ?? 0) >= 3 ? (
        <Pill
          testID="bat-vien"
          label="Viền"
          name={outline ? 'Ẩn đường viền' : 'Hiện đường viền'}
          on={outline}
          onPress={() => setOutline(!outline)}
        />
      ) : null}
      {adjust ? <Pill testID="chinh-vien" label="Chỉnh" name="Chỉnh đường viền" onPress={adjust} /> : null}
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
        {column || below ? null : tools}
      </View>
      {old ? (
        <Text style={{ minHeight: below ? 44 : undefined, color: C.primary, fontSize: T.caption, fontWeight: '600' }}>
          {title}
        </Text>
      ) : source ? (
        <View testID={testID ? 'nguon-do' : undefined}>
          <AreaMethod method={source} compact={small || column} />
        </View>
      ) : null}
      {children}
      {below ? tools : null}
    </View>
  );
  return (
    <View
      testID="dai-anh-dung-yen"
      style={{ paddingHorizontal: space.l, paddingVertical: space.s, backgroundColor: C.surfaceMuted }}
    >
      <View
        onLayout={(e) => setRoom(e.nativeEvent.layout.width)}
        style={{
          flexDirection: big ? 'column' : 'row',
          alignItems: big ? undefined : 'center',
          gap: big ? space.s : space.m,
        }}
      >
        {view}
        <View style={{ flex: big ? undefined : 1, minWidth: 0 }}>{facts}</View>
        {column ? tools : null}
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

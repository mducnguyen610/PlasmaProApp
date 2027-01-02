/** Dải ảnh và chế độ xem từng ảnh dùng chung trong buồng chụp và bước chọn ảnh đại diện. */
import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, useWindowDimensions, Pressable, View } from 'react-native';

import { arrows } from './LiveGuide';
import { touchArea, useZoom, useZoomGestures, ZoomButton } from './useZoom';
import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { isWhole, shotName, type Mode } from '@/lib/capture/protocol';
import { clampView, freeCorner, pointUnder } from '@/lib/capture/zoomView';
import type { Point } from '@/lib/images/photoMarks';
import { SET_MAX as MAX } from '@/lib/capture/captureSet';
import { numeric, primaryActionWeight, radius, radiusExtra, space, T } from '@/theme';

export interface ShotView {
  key: string;
  uri: string;
}

/** Hướng đưa máy của từng góc toàn vết, theo vị trí trong ANGLES. Chính diện không có hướng. */
const VIEW_ARROW = [null, 'trái', 'phải', 'lên', 'xuống'] as const;
/** Ô đủ cao để mũi tên đứng dưới số. */
const STACKED = 56;

/** Dấu cảnh báo ở góc ô, có nền riêng để nhìn rõ trên mọi ảnh. */
function WarningMark({ index }: { index: number }) {
  const K = useInk();
  return (
    <View
      pointerEvents="none"
      testID={'danh-dau-anh-' + (index + 1)}
      style={{ position: 'absolute', right: 0, top: 0, borderBottomLeftRadius: 6, backgroundColor: K.bg }}
    >
      <AppIcon name="alert-circle" size={16} color={K.amber} />
    </View>
  );
}

/** Dải 5 ô: dưới khung camera khi chụp, trên ảnh khi xem lại. warnings: cảnh báo của từng ảnh, theo đúng vị trí ô. activeKey: ảnh đang chụp lại (ô đó viền sáng thay cho ô trống kế tiếp). */
export function ShotStrip({
  shots,
  views,
  warnings,
  mode,
  instructionTitle,
  activeKey,
  checking,
  locked = false,
  selectedKey,
  onPress,
  cell = 48,
  arrow,
}: {
  /** Chiều cao ô trong màn chụp, tính ở stageLayout. */
  cell?: number;
  /** Hướng quét, hiện ở ô đang chụp khi chụp từng phần. */
  arrow?: keyof typeof arrows | null;
  /** Góc của từng vị trí, xem shotViews. */
  views: number[];
  shots: ShotView[];
  warnings?: string[];
  mode: Mode;
  instructionTitle?: string;
  activeKey: string | null;
  checking: boolean;
  locked?: boolean;
  selectedKey: string | null;
  onPress: (key: string) => void;
}) {
  const K = useInk();
  const sections = mode === 'sections';
  const { width, fontScale } = useWindowDimensions();
  // Tên góc đầy đủ luôn có ở tiêu đề và nhãn trợ năng. Dải ô chỉ hiện tên khi đủ chỗ, thiếu chỗ thì hiện số.
  const short = width / fontScale < 370,
    named = width / fontScale >= 430;
  const n = shots.length;
  const index = shots.findIndex((s) => s.key === selectedKey);
  const current = activeKey ? shots.findIndex((s) => s.key === activeKey) : index >= 0 ? index : Math.min(n, MAX - 1);
  const name = (i: number) => (sections ? `Phần ${i + 1}/${MAX}` : `Ảnh ${i + 1}/${MAX}, ${shotName(mode, views[i])}`);
  if (instructionTitle && !selectedKey)
    return (
      <View
        testID="dai-anh"
        accessibilityLabel={`${sections ? 'Tiến trình chụp dự kiến, chưa xác nhận độ phủ' : 'Tiến trình chụp'}. ${name(current)}`}
        style={{ flexDirection: 'row', gap: space.s }}
      >
        {Array.from({ length: MAX }, (_, i) => {
          const shot = shots[i],
            active = current === i;
          // Ô chưa chụp cho biết trước góc sẽ chụp, không phải nhớ số nào là góc nào.
          const toward = sections ? (active ? arrow : null) : isWhole(mode) ? VIEW_ARROW[views[i]] : null;
          return (
            <Pressable
              key={i}
              testID={shot ? `o-anh-${i + 1}` : `o-trong-${i + 1}`}
              disabled={!shot || checking || locked}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${name(i)}, ${shot ? 'đã chụp, chạm để xem' : active ? 'đang chụp' : 'chưa chụp'}`}
              accessibilityHint={shot && warnings?.[i] ? 'Cảnh báo: ' + warnings[i] : undefined}
              onPress={() => shot && onPress(shot.key)}
              style={{
                flex: 1,
                height: cell,
                overflow: 'hidden',
                borderRadius: radius.m,
                borderWidth: active ? 2 : 1,
                borderColor: active ? K.primary : K.border,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? K.primary : K.surfaceMuted,
              }}
            >
              {shot ? (
                <Image source={{ uri: shot.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              ) : (
                <View style={{ flexDirection: !sections && cell >= STACKED ? 'column' : 'row', alignItems: 'center' }}>
                  <Text style={{ fontSize: T.titleM, fontWeight: '700', color: active ? K.bg : K.textSoft }}>
                    {i + 1}
                  </Text>
                  {!!toward && (
                    <AppIcon
                      testID={'mui-ten-o-' + toward}
                      name={arrows[toward]}
                      size={20}
                      color={active ? K.bg : K.textSoft}
                    />
                  )}
                </View>
              )}
              {!!shot && !!warnings?.[i] && <WarningMark index={i} />}
            </Pressable>
          );
        })}
      </View>
    );
  return (
    <View testID="dai-anh" style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
      <Text
        testID="dem-anh"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${sections ? 'Phần' : 'Ảnh'} ${current + 1}/${MAX}. ${instructionTitle ?? ''}`}
        style={[{ color: K.text, fontWeight: '700', fontSize: T.small, width: '100%' }, numeric]}
      >
        {sections ? 'Phần' : 'Ảnh'} {current + 1}/{MAX}
        {!sections && ' · ' + shotName(mode, views[current])}
        {!short && ' · Đã chụp ' + n}
      </Text>
      <View style={{ flex: 1, flexDirection: 'row', gap: space.xs }}>
        {Array.from({ length: MAX }, (_, i) => {
          const s = shots[i];
          const active = activeKey ? s?.key === activeKey : index < 0 && i === n && n < MAX;
          const sel = !!s && s.key === selectedKey;
          const border = active || sel ? K.primary : K.border;
          const label = shotName(mode, views[i]);
          return (
            <View key={s?.key ?? `trong-${i}`} style={{ flex: 1, gap: space.xs }}>
              <Pressable
                testID={s ? `o-anh-${i + 1}` : `o-trong-${i + 1}`}
                disabled={!s || checking || locked}
                accessibilityState={{ selected: sel }}
                accessibilityRole={s ? 'button' : undefined}
                accessibilityLabel={
                  s
                    ? `Ảnh ${i + 1}, ${label}. Chạm để xem, chụp lại hoặc xóa`
                    : `Ô ${i + 1}, ${label}, chưa chụp${active ? ', ô đang chờ chụp' : ''}`
                }
                accessibilityHint={s && warnings?.[i] ? 'Cảnh báo: ' + warnings[i] : undefined}
                onPress={() => s && onPress(s.key)}
                style={{
                  width: '100%',
                  height: 48,
                  borderRadius: radius.s,
                  overflow: 'hidden',
                  borderWidth: active || sel ? 2 : 1,
                  borderStyle: s ? 'solid' : 'dashed',
                  borderColor: border,
                  backgroundColor: '#000000',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {s ? (
                  <Image
                    source={{ uri: s.uri }}
                    style={{ width: '100%', height: '100%' }}
                    contentFit="contain"
                    accessibilityLabel={`Ảnh ${i + 1}`}
                  />
                ) : active && checking ? (
                  <ActivityIndicator color={K.primary} />
                ) : (
                  <Text style={[{ color: active ? K.primary : K.textSoft, fontWeight: '700' }, numeric]}>{i + 1}</Text>
                )}
                {s && active && checking ? (
                  <View
                    style={{
                      position: 'absolute',
                      inset: 0,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: 'rgba(0,0,0,0.5)',
                    }}
                  >
                    <ActivityIndicator color={K.primary} />
                  </View>
                ) : null}
                {!!s && !!warnings?.[i] && <WarningMark index={i} />}
              </Pressable>
              {(!!s || named) && (
                <Text
                  style={{ textAlign: 'center', fontSize: T.caption, color: active || sel ? K.primary : K.textSoft }}
                >
                  {named && !sections ? shotName(mode, views[i]) : i + 1}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Nút biểu tượng nhỏ (vùng chạm 44) trên thẻ ảnh. */
function IconAction({
  icon,
  label,
  onPress,
  testID,
  tone,
}: {
  icon: AppIconName;
  label: string;
  onPress: () => void;
  testID?: string;
  tone?: string;
}) {
  const K = useInk();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xxs,
        borderRadius: radius.s,
        backgroundColor: pressed ? K.surfaceMuted : 'transparent',
      })}
    >
      <AppIcon name={icon} size={20} color={tone ?? K.textBody} />
      <Text style={{ color: tone ?? K.textSoft, fontSize: T.caption, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function RepresentativeStrip({
  shots,
  views,
  index,
  select,
  warnings,
  mode,
}: {
  views: number[];
  warnings?: string[];
  mode: Mode;
  shots: ShotView[];
  index: number;
  select: (key: string) => void;
}) {
  const K = useInk();
  // Có cảnh báo là màn xem lại: dải nằm dưới ảnh lớn, ô vuông ghi số. Góc chụp chỉ đọc qua nhãn trợ năng.
  return (
    <View
      testID="dai-dai-dien"
      style={{
        flexDirection: 'row',
        alignItems: warnings ? 'flex-start' : 'center',
        gap: warnings ? space.s : space.xs,
      }}
    >
      {shots.map((shot, i) => (
        <Pressable
          key={shot.key}
          testID={`chon-dai-dien-${i + 1}`}
          accessibilityRole="button"
          accessibilityLabel={
            mode === 'sections' ? `Xem phần ${i + 1}` : `Xem ảnh ${i + 1}, ${shotName(mode, views[i])}`
          }
          accessibilityHint={warnings?.[i]}
          accessibilityState={{ selected: index === i }}
          onPress={() => select(shot.key)}
          style={{
            flex: 1,
            maxWidth: 76,
            minHeight: 44,
            ...(warnings ? null : { overflow: 'hidden', borderRadius: radius.m, borderWidth: 2 }),
            borderColor: i === index ? K.primary : K.border,
          }}
        >
          <Image
            source={{ uri: shot.uri }}
            contentFit="cover"
            style={
              warnings
                ? {
                    width: '100%',
                    aspectRatio: 1,
                    borderRadius: radius.m,
                    borderWidth: 2,
                    borderColor: i === index ? K.primary : K.border,
                  }
                : { width: '100%', aspectRatio: 1.2, minHeight: 40 }
            }
          />
          {!!warnings && (
            <Text
              style={{
                textAlign: 'center',
                fontSize: T.caption,
                color: i === index ? K.primary : K.textBody,
                fontWeight: i === index ? '700' : '400',
              }}
            >
              {i + 1}
            </Text>
          )}
          {!!warnings?.[i] && (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                right: -space.xs,
                top: -space.xs,
                borderRadius: radiusExtra.pill,
                backgroundColor: K.card,
              }}
            >
              <AppIcon testID={'canh-bao-anh-' + (i + 1)} name="alert-circle" size={20} color={K.amber} />
            </View>
          )}
        </Pressable>
      ))}
      {!warnings && (
        <Text
          testID="so-anh-xem"
          accessibilityLiveRegion="polite"
          style={{ marginLeft: 'auto', color: K.text, fontSize: T.small }}
        >{`${index + 1} / ${shots.length}`}</Text>
      )}
    </View>
  );
}

/** Một ảnh mỗi lần. Gắn key theo ảnh để đặt lại mức zoom khi đổi ảnh. */
export function ShotPreview({
  photo,
  title,
  onSwipe,
  keepClear,
}: {
  photo: { uri: string; width?: number; height?: number };
  /** Các tem trên ảnh, tọa độ chuẩn hóa. Nút phóng chọn góc không che tem. */
  keepClear?: Point[][];
  title: string;
  onSwipe?: (step: number) => void;
}) {
  const { uri, width, height } = photo;
  const [box, setBox] = useState({ width: 0, height: 0 });
  const ratio = width && height ? width / height : 4 / 3;
  const fittedWidth = Math.min(box.width, box.height * ratio);
  return (
    <View
      style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
    >
      {fittedWidth > 0 && (
        <View style={{ width: fittedWidth, height: fittedWidth / ratio }}>
          <ZoomSurface fitted controls keepClear={keepClear} key={uri} onSwipe={onSwipe} testID="xem-anh-chup">
            <Image
              draggable={false}
              source={{ uri }}
              contentFit="contain"
              accessibilityLabel={title}
              style={{ flex: 1, width: '100%' }}
            />
          </ZoomSurface>
        </View>
      )}
    </View>
  );
}

/** Khung xem ảnh: chạm, vuốt ngang ở 1×, còn lại theo bộ thao tác chung của useZoomGestures. */
export function ZoomSurface({
  children,
  testID,
  onSwipe,
  onTap,
  controls,
  fitted,
  selectionRef,
  keepClear,
}: {
  keepClear?: Point[][];
  /** Chọn vùng tem: chạm đưa điểm đó vào giữa khung, phóng tới 12× vì tem nhỏ. */
  selectionRef?: { current: { scale: number; x: number; y: number } };
  children: React.ReactNode;
  testID: string;
  onSwipe?: (step: number) => void;
  controls?: boolean;
  fitted?: boolean;
  onTap?: () => void;
}) {
  const zoom = useZoom(selectionRef ? { max: 12, edge: true } : undefined);
  const { view, setView } = zoom;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const x = (0.5 - view.center[0]) * size.width * view.zoom,
    y = (0.5 - view.center[1]) * size.height * view.zoom;
  useEffect(() => {
    if (selectionRef) selectionRef.current = { scale: view.zoom, x, y };
  }, [selectionRef, view.zoom, x, y]);
  const { ref, ...gestures } = useZoomGestures(zoom, {
    solo: true,
    onSwipe,
    onTap: (at) =>
      selectionRef
        ? setView(clampView({ zoom: view.zoom, center: pointUnder(view, at) }, { max: 12, edge: true }))
        : onTap?.(),
  });
  return (
    <View style={{ flex: 1 }}>
      <View
        ref={ref}
        testID={testID}
        style={{
          ...touchArea(false),
          flex: 1,
          overflow: 'hidden',
          borderRadius: radius.m,
          backgroundColor: fitted ? 'transparent' : '#000000',
        }}
        accessibilityRole={onTap ? 'button' : undefined}
        accessibilityLabel={onTap ? 'Ẩn hoặc hiện điều khiển' : undefined}
        onAccessibilityTap={onTap}
        onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
        {...gestures}
      >
        <View
          pointerEvents={selectionRef ? 'none' : undefined}
          style={{
            flex: 1,
            width: '100%',
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ translateX: x }, { translateY: y }, { scale: view.zoom }],
          }}
        >
          {children}
        </View>
      </View>
      {controls && <ZoomButton zoom={zoom} testID={'phong-' + testID} {...freeCorner(size, keepClear)} />}
    </View>
  );
}

export function ReviewActions({
  onDelete,
  onRetake,
  onClose,
}: {
  onDelete?: () => void;
  onRetake: () => void;
  onClose: () => void;
}) {
  const K = useInk();
  return (
    <View testID="review-actions" style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
      {onDelete && (
        <IconAction testID="xoa-anh-dang-xem" label="Xóa" icon="trash-outline" tone={K.red} onPress={onDelete} />
      )}
      <IconAction testID="chup-lai-anh-dang-xem" label="Chụp lại" icon="camera-outline" onPress={onRetake} />
      <Pressable
        accessibilityRole="button"
        onPress={onClose}
        style={{
          flex: 1,
          minHeight: 48,
          borderRadius: radius.card,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: K.primary,
        }}
      >
        <Text style={{ color: K.bg, fontWeight: primaryActionWeight.doctor }}>Xong</Text>
      </Pressable>
    </View>
  );
}

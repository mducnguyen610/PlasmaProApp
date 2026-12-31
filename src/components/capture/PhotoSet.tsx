/** Dải ảnh và chế độ xem từng ảnh dùng chung trong buồng chụp và bước chọn ảnh đại diện. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  useWindowDimensions,
  type GestureResponderEvent,
  Pressable,
  View,
} from 'react-native';

import { arrows } from './LiveGuide';
import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { shotName, type Mode } from '@/lib/capture/protocol';
import { SET_MAX as MAX } from '@/lib/capture/captureSet';
import { numeric, primaryActionWeight, radius, space, T } from '@/theme';

export interface ShotView {
  key: string;
  uri: string;
}

/** Dấu cảnh báo ở góc ô, có nền riêng để nhìn rõ trên mọi ảnh. */
function WarningMark({ index }: { index: number }) {
  const K = useInk();
  return (
    <View
      pointerEvents="none"
      testID={'danh-dau-anh-' + (index + 1)}
      style={{ position: 'absolute', right: 0, top: 0, borderBottomLeftRadius: 6, backgroundColor: K.bg }}
    >
      <Ionicons name="alert-circle" size={16} color={K.amber} />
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
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ fontSize: T.titleM, fontWeight: '700', color: active ? K.bg : K.textSoft }}>
                    {i + 1}
                  </Text>
                  {active && !!arrow && (
                    <Ionicons testID={'mui-ten-o-' + arrow} name={arrows[arrow]} size={18} color={K.bg} />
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
  icon: keyof typeof Ionicons.glyphMap;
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
      <Ionicons name={icon} size={20} color={tone ?? K.textBody} />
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
  return (
    <View testID="dai-dai-dien" style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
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
            overflow: 'hidden',
            borderRadius: radius.m,
            borderWidth: 2,
            borderColor: i === index ? K.primary : K.border,
          }}
        >
          <Image
            source={{ uri: shot.uri }}
            contentFit="cover"
            style={{ width: '100%', aspectRatio: 1.2, minHeight: 40 }}
          />
          {!!warnings && (
            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ color: K.text }}>{i + 1}</Text>
              {!!warnings[i] && (
                <Ionicons testID={'canh-bao-anh-' + (i + 1)} name="alert-circle" size={18} color={K.amber} />
              )}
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
}: {
  photo: { uri: string; width?: number; height?: number };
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
          <ZoomSurface fitted key={uri} onSwipe={onSwipe} testID="xem-anh-chup">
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

export function ZoomSurface({
  children,
  testID,
  onSwipe,
  onTap,
  controls,
  fitted,
  selectionRef,
}: {
  selectionRef?: { current: { scale: number; x: number; y: number } };
  children: React.ReactNode;
  testID: string;
  onSwipe?: (step: number) => void;
  controls?: boolean;
  fitted?: boolean;
  onTap?: () => void;
}) {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  useEffect(() => {
    if (selectionRef) selectionRef.current = view;
  }, [selectionRef, view]);
  const bounds = useRef({ width: 0, height: 0 });
  const start = useRef({ ...view, px: 0, py: 0, distance: 0, pinch: false });
  const moved = useRef(false);
  const move = (event: GestureResponderEvent, begin = false) => {
    const [a, b] = event.nativeEvent.touches;
    if (!a) return;
    if (begin) moved.current = false;
    if (b || (!begin && Math.hypot(a.pageX - start.current.px, a.pageY - start.current.py) > 10)) moved.current = true;
    const distance = b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
    const base = start.current;
    if (begin || !!distance !== !!base.distance) {
      start.current = { ...view, px: a.pageX, py: a.pageY, distance, pinch: !!distance || (!begin && base.pinch) };
      return;
    }
    const scale = distance
      ? Math.max(1, Math.min(selectionRef ? 12 : 4, (base.scale * distance) / base.distance))
      : base.scale;
    const clamp = (offset: number, size: number) => {
      const max = (size * (scale - (selectionRef ? 0 : 1))) / 2;
      return Math.max(-max, Math.min(max, offset));
    };
    if (selectionRef || distance || scale > 1)
      setView({
        scale,
        x: clamp(base.x + (distance ? 0 : a.pageX - base.px), bounds.current.width),
        y: clamp(base.y + (distance ? 0 : a.pageY - base.py), bounds.current.height),
      });
  };
  const K = useInk();
  return (
    <View style={{ flex: 1 }}>
      <View
        testID={testID}
        style={{
          ...(Platform.OS === 'web' ? { touchAction: 'none' } : {}),
          flex: 1,
          overflow: 'hidden',
          borderRadius: radius.m,
          backgroundColor: fitted ? 'transparent' : '#000000',
        }}
        accessibilityRole={onTap ? 'button' : undefined}
        accessibilityLabel={onTap ? 'Ẩn hoặc hiện điều khiển' : undefined}
        onAccessibilityTap={onTap}
        onLayout={(e) => {
          bounds.current = e.nativeEvent.layout;
        }}
        onResponderTerminationRequest={selectionRef ? () => false : undefined}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => move(e, true)}
        onResponderMove={(e) => move(e)}
        onResponderRelease={(e) => {
          const base = start.current;
          const end = e.nativeEvent.changedTouches?.[0] ?? e.nativeEvent;
          const dx = end.pageX - base.px;
          const dy = end.pageY - base.py;
          if (!moved.current && !base.pinch && Math.hypot(dx, dy) <= 10) {
            if (selectionRef) {
              const { width, height } = bounds.current;
              const center = (offset: number, at: number, size: number) => {
                const limit = (size * base.scale) / 2;
                return Math.max(-limit, Math.min(limit, offset + size / 2 - at));
              };
              setView({
                scale: base.scale,
                x: center(base.x, end.locationX, width),
                y: center(base.y, end.locationY, height),
              });
            } else onTap?.();
          }
          if (!base.pinch && base.scale === 1 && Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.5))
            onSwipe?.(dx < 0 ? 1 : -1);
        }}
      >
        <View
          pointerEvents={selectionRef ? 'none' : undefined}
          style={{
            flex: 1,
            width: '100%',
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ translateX: view.x }, { translateY: view.y }, { scale: view.scale }],
          }}
        >
          {children}
        </View>
      </View>
      {controls && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.m }}>
          {([1, 2, 4] as const).map((scale) => (
            <Pressable
              key={scale}
              accessibilityRole="button"
              accessibilityLabel={`Phóng ${scale} lần`}
              accessibilityState={{ selected: view.scale === scale }}
              onPress={() => setView({ scale, x: 0, y: 0 })}
              style={{ minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text
                style={{
                  paddingHorizontal: space.m,
                  paddingVertical: space.xs,
                  borderRadius: radius.card,
                  overflow: 'hidden',
                  backgroundColor: view.scale === scale ? K.primary : 'transparent',
                  fontWeight: '700',
                  color: view.scale === scale ? K.bg : K.text,
                }}
              >
                {scale}×
              </Text>
            </Pressable>
          ))}
        </View>
      )}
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
      <IconAction testID="chup-lai-anh-dang-xem" label="Chụp lại" icon="camera-reverse-outline" onPress={onRetake} />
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

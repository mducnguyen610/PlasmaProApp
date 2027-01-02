import { useRef, useState } from 'react';
import { Platform, Pressable, View, type GestureResponderEvent, type HostInstance } from 'react-native';

import { useScrollLock } from '@/components/base/scrollLock';
import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import {
  clampView,
  FIT,
  nextZoom,
  placeUnder,
  pointUnder,
  zoomText,
  type ZoomLimit,
  type ZoomView,
} from '@/lib/capture/zoomView';
import type { Point } from '@/lib/images/photoMarks';
import { TAP_SLOP } from '@/lib/capture/strokeTouch';
import { radius, stage, T } from '@/theme';

/** Mức phóng do màn giữ, để nét vẽ và nút phóng dùng chung một giá trị. */
export interface Zoom extends ZoomLimit {
  view: ZoomView;
  setView: (view: ZoomView) => void;
}

export function useZoom(limit: ZoomLimit = {}, start: ZoomView = FIT): Zoom {
  const [view, setView] = useState(() => clampView(start, limit));
  return { ...limit, view, setView };
}

/**
 * Một bộ thao tác cho mọi khung ảnh:
 * - Hai ngón: phóng và kéo cùng lúc, điểm giữa hai ngón đứng yên dưới tay.
 * - Một ngón: thuộc công cụ đang chọn. `locked` là công cụ cần kéo ngón (vẽ, tô), khi đó một ngón không kéo ảnh.
 *   Không khóa thì một ngón kéo ảnh đang phóng, chạm vẫn tới lớp bên trong.
 * Lớp bên trong từ chối nhường (onResponderTerminationRequest) khi nét hoặc điểm kéo đã thành hình.
 */
export function useZoomGestures(
  { view, setView, max, edge }: Zoom,
  {
    locked,
    hold: holdScroll = locked,
    solo,
    onTap,
    onSwipe,
  }: {
    locked?: boolean;
    /** Tay chạm ảnh là khóa cuộn ngay. Mặc định theo `locked`. */
    hold?: boolean;
    /** Khung tự nhận cả một ngón ở 1× (xem ảnh): chạm và vuốt ngang. */
    solo?: boolean;
    onTap?: (at: Point) => void;
    onSwipe?: (step: number) => void;
  } = {},
) {
  const frame = useRef<HostInstance>(null);
  const down = useRef<{ x: number; y: number } | null>(null);
  const hold = useRef<{ fingers: number; at: Point; point: Point; distance: number; zoom: number } | null>(null);
  const pinched = useRef(false);
  const moved = useRef(false);
  const [held, setHeld] = useState(false);
  // Trên iPhone vùng cuộn gốc vẫn giành thao tác của phần tử con, nên khóa cuộn trong lúc tay còn trên ảnh.
  useScrollLock(held);
  const limit = { max, edge };
  const pannable = view.zoom > 1 || !!edge;

  const fingers = (e: GestureResponderEvent) => e.nativeEvent.touches?.length ?? 0;
  const read = (e: GestureResponderEvent) => {
    const { touches } = e.nativeEvent;
    const [a = e.nativeEvent, b] = touches ?? [];
    const box = frame.current?.getBoundingClientRect();
    if (!box?.width || !box.height) return null;
    const x = b ? (a.pageX + b.pageX) / 2 : a.pageX,
      y = b ? (a.pageY + b.pageY) / 2 : a.pageY;
    return {
      fingers: b ? 2 : 1,
      at: [(x - box.x) / box.width, (y - box.y) / box.height] as Point,
      distance: b ? Math.max(1, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)) : 0,
    };
  };
  const grab = (now: NonNullable<ReturnType<typeof read>>) => {
    hold.current = { ...now, point: pointUnder(view, now.at), zoom: view.zoom };
    if (now.fingers === 2) pinched.current = true;
  };
  const take = (e: GestureResponderEvent) => {
    const now = read(e);
    if (now) grab(now);
  };
  const note = (e: GestureResponderEvent) => {
    if (fingers(e) <= 1) {
      down.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      moved.current = false;
      pinched.current = false;
    }
    return fingers(e) >= 2;
  };
  const far = (e: GestureResponderEvent, reach = TAP_SLOP) =>
    !!down.current && Math.hypot(e.nativeEvent.pageX - down.current.x, e.nativeEvent.pageY - down.current.y) > reach;
  const end = () => {
    hold.current = null;
    setHeld(false);
  };

  return {
    ref: frame,
    onTouchStart: (e: GestureResponderEvent) => {
      if (fingers(e) >= 2 || pannable || holdScroll) setHeld(true);
    },
    onTouchEnd: (e: GestureResponderEvent) => {
      if (!fingers(e)) setHeld(false);
    },
    onTouchCancel: () => setHeld(false),
    onStartShouldSetResponderCapture: note,
    onMoveShouldSetResponderCapture: (e: GestureResponderEvent) => fingers(e) >= 2,
    onStartShouldSetResponder: () => !!solo || (pannable && !locked),
    onMoveShouldSetResponder: (e: GestureResponderEvent) => !locked && pannable && far(e),
    onResponderTerminationRequest: () => !(pannable || pinched.current),
    // Cả lúc nhận thao tác và lúc đặt thêm ngón: lấy mốc ngay, không đợi ngón nhích.
    onResponderGrant: take,
    onResponderStart: take,
    onResponderMove: (e: GestureResponderEvent) => {
      const now = read(e);
      if (!now) return;
      if (far(e)) moved.current = true;
      const base = hold.current;
      if (!base || base.fingers !== now.fingers) {
        // Thêm hoặc nhấc một ngón: lấy mốc mới để ảnh không nhảy.
        grab(now);
        return;
      }
      if (now.fingers === 1 && (locked || !pannable || !moved.current)) return;
      const zoom = now.fingers === 2 ? (base.zoom * now.distance) / base.distance : view.zoom;
      setView(placeUnder(base.point, now.at, zoom, limit));
    },
    onResponderRelease: (e: GestureResponderEvent) => {
      const from = down.current;
      const { pageX, pageY } = e.nativeEvent.changedTouches?.[0] ?? e.nativeEvent;
      end();
      if (pinched.current || !from) return;
      const dx = pageX - from.x,
        dy = pageY - from.y;
      if (!moved.current && Math.hypot(dx, dy) <= TAP_SLOP) {
        const box = frame.current?.getBoundingClientRect();
        if (box?.width && box.height) onTap?.([(pageX - box.x) / box.width, (pageY - box.y) / box.height]);
      } else if (view.zoom === 1 && Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.5)) onSwipe?.(dx < 0 ? 1 : -1);
    },
    onResponderTerminate: end,
  };
}

/** Lớp ngoài khung ảnh nhận thao tác. Trên web, trình duyệt chỉ được cuộn dọc khi ảnh còn ở 1×. */
export const touchArea = (free: boolean) =>
  Platform.OS === 'web' ? ({ touchAction: free ? 'pan-y' : 'none' } as object) : null;

/** Nút mức phóng duy nhất, ở góc dưới bên phải ảnh, hoặc ngay cạnh góc đó khi ảnh hẹp. `to`: chỗ nên nhìn khi phóng lần đầu từ 1×. */
export function ZoomButton({
  zoom,
  testID,
  to,
  right = 8,
  bottom = 8,
  left,
  top,
}: {
  zoom: Zoom;
  testID?: string;
  to?: Point;
  right?: number;
  bottom?: number;
  /** Có left hoặc top thì thay cho right, bottom. */
  left?: number;
  top?: number;
}) {
  const K = useInk();
  const { view, setView, max, edge } = zoom;
  const next = nextZoom(view.zoom);
  const on = view.zoom > 1;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={next === 1 ? 'Thu về 1×' : `Phóng ${next}×`}
      accessibilityValue={{ text: zoomText(view.zoom) }}
      onPress={() => {
        const center: Point = next === 1 ? [0.5, 0.5] : to && !on ? to : view.center;
        setView(clampView({ zoom: next, center }, { max, edge }));
      }}
      style={({ pressed }) => ({
        position: 'absolute',
        ...(left === undefined ? { right } : { left }),
        ...(top === undefined ? { bottom } : { top }),
        minWidth: 56,
        height: 48,
        paddingHorizontal: 6,
        borderRadius: radius.m,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? K.primarySoft : stage.surfaceHi,
        opacity: pressed ? 0.65 : 1,
      })}
    >
      <View style={{ minWidth: 44, height: 28, justifyContent: 'center', alignItems: 'center' }}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              width: 8,
              height: 8,
              borderColor: on ? K.primary : stage.text,
              ...(i < 2 ? { top: 0, borderTopWidth: 2 } : { bottom: 0, borderBottomWidth: 2 }),
              ...(i % 2 ? { right: 0, borderRightWidth: 2 } : { left: 0, borderLeftWidth: 2 }),
            }}
          />
        ))}
        <Text style={{ color: on ? K.primary : stage.text, fontSize: T.small, fontWeight: '700' }}>
          {zoomText(view.zoom)}
        </Text>
      </View>
    </Pressable>
  );
}

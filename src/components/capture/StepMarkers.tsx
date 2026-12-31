import { MarkingFrame } from '@/components/capture/MarkingFrame';
import { useZoom } from '@/components/capture/useZoom';
import { Image } from 'expo-image';
import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Polygon } from 'react-native-svg';

import { useSurface } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { clamp01, type Point, type Segment } from '@/lib/images/photoMarks';
import { C, stage, T, radius, space } from '@/theme';

/** Đánh dấu hiện trên ảnh (tọa độ 0..1 theo ảnh gốc). */
export interface PhotoMarks {
  target?: Point | null;
  targetLabel?: string;
  head?: number | null;
  outline?: Point[] | null;
  aiHull?: Point[] | null;
  length?: Segment | null;
  width?: Segment | null;
  /** Đường đang đặt (màn Chiều dài, Chiều rộng): vẽ đậm, có đầu mút. */
  active?: 'length' | 'width' | null;
  /** Mũi tên hướng đầu đi từ điểm chọn vết (luồng chụp). Ảnh cũ không có điểm chọn vết thì từ tâm ảnh. */
  headFromTarget?: boolean;
  /** Vùng mô đã khoanh (Kiểm chứng, Xem lại): tô màu theo loại mô, khác đường viền toàn vết. */
  regions?: { id: string; path: string; color: string }[] | null;
}

/**
 * Mũi tên hướng đầu theo góc deg (0 là phía trên ảnh gốc, chiều kim đồng hồ), có bù tỉ lệ khung.
 * Gốc mũi tên là điểm chọn vết khi có (mũi tên đi từ vết theo hướng đã chọn), không thì tâm ảnh.
 * Độ dài rút ngắn để đầu mũi tên không ra ngoài ảnh.
 */
export function headArrow(deg: number, ratio: number, origin: Point = [0.5, 0.5]) {
  const r = (deg * Math.PI) / 180;
  const ux = Math.sin(r) / ratio,
    uy = -Math.cos(r),
    m = 0.06;
  const reach = (o: number, u: number) => (u > 1e-6 ? (1 - m - o) / u : u < -1e-6 ? (o - m) / -u : Infinity);
  const len = Math.min(0.32, reach(origin[0], ux), reach(origin[1], uy));
  // Sát mép ảnh, dịch thân mũi tên vào trong thay vì cắt mất đầu mũi tên.
  const shift = Math.max(0, 0.12 - len);
  origin = [origin[0] - ux * shift, origin[1] - uy * shift];
  const tip: Point = [origin[0] + ux * (len + shift), origin[1] + uy * (len + shift)];
  const back = (off: number): Point => {
    const a = r + Math.PI + off;
    return [tip[0] + (Math.sin(a) * 0.06) / ratio, tip[1] - Math.cos(a) * 0.06];
  };
  return { origin, tip, left: back(0.45), right: back(-0.45) };
}

const pts = (arr: Point[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

/**
 * Màu nét vẽ trên ảnh. Buồng chụp nền tối dùng màu sáng hơn và nét lót tối bên dưới, để viền gợi ý (nét đứt cam),
 * viền đã chỉnh (nét liền xanh) và điểm đang chọn (vòng cam) phân biệt được trên cả ảnh sáng lẫn ảnh tối.
 */
export function useMarkInk() {
  const onStage = useSurface() === 'stage';
  return onStage
    ? {
        outline: stage.marker,
        suggestion: stage.guide,
        length: '#5DB4F5',
        width: stage.green,
        head: stage.guide,
        underlay: stage.underlay,
        bg: stage.bg,
        lined: true,
      }
    : {
        outline: C.primary,
        suggestion: C.amber,
        length: C.primary,
        width: C.green,
        head: C.amber,
        underlay: 'transparent',
        bg: C.photoPlaceholder,
        lined: false,
      };
}

/**
 * Khung ảnh dùng chung cho các màn đánh dấu. Giữ đúng tỉ lệ ảnh gốc nên tọa độ chạm đổi thẳng sang 0..1 của ảnh gốc;
 * mở lại hoặc xoay màn hình vẫn vẽ đúng chỗ. onTap nhận điểm chạm; children là các tay nắm (đầu mút đường đo).
 */
export function MarkedPhoto({
  uri,
  width,
  height,
  compact,
  reserved,
  marks,
  onTap,
  children,
  testID,
  label,
  prompt,
}: {
  uri: string;
  width: number;
  height: number;
  compact?: boolean;
  /** Chiều cao dành cho thanh đầu và chân màn, khi ảnh phải vừa phần còn lại. */
  reserved?: number;
  marks: PhotoMarks;
  prompt?: ReactNode;
  onTap?: (p: Point, size: { w: number; h: number }) => void;
  children?: (size: { w: number; h: number }) => ReactNode;
  testID?: string;
  label?: string;
}) {
  const ratio = width && height ? width / height : 4 / 3;
  const [size, setSize] = useState({ w: 0, h: 0 });
  const view = useZoom();
  const { zoom } = view.view;
  const down = useRef<Point | null>(null);
  const m = marks;
  const k = useMarkInk();
  const origin: Point = m.headFromTarget && m.target ? m.target : [0.5, 0.5];
  const lineOf = (s: Segment | null | undefined, color: string, on: boolean) =>
    s ? (
      <>
        {k.lined ? (
          <Line
            x1={s.a[0]}
            y1={s.a[1]}
            x2={s.b[0]}
            y2={s.b[1]}
            stroke={k.underlay}
            strokeWidth={(on ? 0.018 : 0.012) / zoom}
            strokeDasharray={on ? undefined : '0.02,0.012'}
          />
        ) : null}
        <Line
          x1={s.a[0]}
          y1={s.a[1]}
          x2={s.b[0]}
          y2={s.b[1]}
          stroke={color}
          strokeWidth={(on ? 0.01 : 0.006) / zoom}
          strokeDasharray={on ? undefined : '0.02,0.012'}
        />
      </>
    ) : null;
  return (
    <>
      <MarkingFrame
        ratio={ratio}
        zoom={view}
        zoomID={`phong-to-${testID ?? 'anh-danh-dau'}`}
        compact={compact || !!prompt}
        reserved={reserved}
      >
        <View
          testID={testID ?? 'anh-danh-dau'}
          accessibilityLabel={label}
          onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
          onStartShouldSetResponder={() => !!onTap}
          onResponderGrant={({ nativeEvent: e }) => {
            down.current = [e.pageX, e.pageY];
          }}
          onResponderMove={({ nativeEvent: e }) => {
            const start = down.current;
            if (start && (e.touches?.length > 1 || Math.hypot(e.pageX - start[0], e.pageY - start[1]) > 6))
              down.current = null;
          }}
          onResponderTerminate={() => {
            down.current = null;
          }}
          onResponderRelease={({ nativeEvent: e }) => {
            const start = down.current;
            down.current = null;
            if (!start || !onTap || !size.w || !size.h || Math.hypot(e.pageX - start[0], e.pageY - start[1]) > 6)
              return;
            onTap([clamp01(e.locationX / size.w), clamp01(e.locationY / size.h)], size);
          }}
          style={{
            width: '100%',
            aspectRatio: ratio,
            borderRadius: radius.m,
            overflow: 'hidden',
            backgroundColor: k.bg,
          }}
        >
          <Image
            source={{ uri }}
            style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
            contentFit="fill"
            accessibilityLabel="Ảnh vừa chụp"
          />
          <Svg
            pointerEvents="none"
            width="100%"
            height="100%"
            style={{ position: 'absolute', left: 0, top: 0 }}
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
          >
            {k.lined && m.aiHull && m.aiHull.length >= 3 ? (
              <Polygon points={pts(m.aiHull)} fill="none" stroke={k.underlay} strokeWidth={0.01} />
            ) : null}
            {m.aiHull && m.aiHull.length >= 3 ? (
              <Polygon
                points={pts(m.aiHull)}
                fill="none"
                stroke={k.suggestion}
                strokeWidth={0.007}
                strokeDasharray="0.015,0.01"
              />
            ) : null}
            {k.lined && m.outline && m.outline.length >= 3 ? (
              <Polygon
                points={pts(m.outline)}
                fill="none"
                stroke={k.underlay}
                strokeWidth={0.012 / zoom}
                strokeLinejoin="round"
              />
            ) : null}
            {m.outline && m.outline.length >= 3 ? (
              <Polygon
                points={pts(m.outline)}
                fill={m.regions?.length ? 'none' : k.outline + '33'}
                stroke={k.outline}
                strokeWidth={0.006 / zoom}
                strokeLinejoin="round"
              />
            ) : null}
            {m.regions?.map((r) => (
              <Path
                key={r.id}
                d={r.path}
                fillRule="evenodd"
                fill={r.color + '66'}
                stroke={k.lined ? '#FFFFFF' : r.color}
                strokeWidth={0.004}
                strokeLinejoin="round"
              />
            ))}
            {lineOf(m.length, k.length, m.active === 'length')}
            {lineOf(m.width, k.width, m.active === 'width')}
            {m.head !== null && m.head !== undefined
              ? (() => {
                  const a = headArrow(m.head, ratio, origin);
                  return (
                    <>
                      {k.lined ? (
                        <Line
                          x1={a.origin[0]}
                          y1={a.origin[1]}
                          x2={a.tip[0]}
                          y2={a.tip[1]}
                          stroke={k.underlay}
                          strokeWidth={0.02}
                        />
                      ) : null}
                      <Line
                        x1={a.origin[0]}
                        y1={a.origin[1]}
                        x2={a.tip[0]}
                        y2={a.tip[1]}
                        stroke={k.head}
                        strokeWidth={0.012}
                      />
                      <Polygon
                        points={`${a.tip[0]},${a.tip[1]} ${a.left[0]},${a.left[1]} ${a.right[0]},${a.right[1]}`}
                        fill={k.head}
                        stroke={k.lined ? k.underlay : 'none'}
                        strokeWidth={0.004}
                      />
                      {m.headFromTarget && m.target ? null : (
                        <Circle cx={a.origin[0]} cy={a.origin[1]} r={0.01} fill={k.head} />
                      )}
                    </>
                  );
                })()
              : null}
          </Svg>
          {m.target && size.w ? (
            <View
              pointerEvents="none"
              testID="dau-chon-vet"
              style={{
                position: 'absolute',
                left: m.target[0] * size.w - 11,
                top: m.target[1] * size.h - 11,
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 1,
                borderColor: stage.underlay,
              }}
            >
              <View
                style={{
                  flex: 1,
                  borderRadius: radius.m,
                  borderWidth: 2,
                  borderColor: stage.marker,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.onPrimary }} />
              </View>
            </View>
          ) : null}
          {m.target && m.targetLabel && size.w ? (
            <Tag x={m.target[0] * size.w + 10} y={m.target[1] * size.h - 30} text={m.targetLabel} color={C.red} />
          ) : null}
          {m.headFromTarget && m.head != null && onTap && size.w ? (
            <EndHandle
              label="Chỉnh hướng đầu"
              testID="keo-huong-dau"
              point={headArrow(m.head, ratio, origin).tip}
              size={size}
              color={k.head}
              onMove={(p) => onTap(p, size)}
              transparent
            />
          ) : null}
          {m.head !== null && m.head !== undefined && size.w
            ? (() => {
                const a = headArrow(m.head, ratio, origin);
                return (
                  <Tag
                    x={Math.max(0, Math.min(size.w - 60, a.tip[0] * size.w + 6))}
                    y={Math.max(0, a.tip[1] * size.h - 24)}
                    text="Đầu"
                    color={C.amber}
                  />
                );
              })()
            : null}
          {!m.active && m.length && size.w ? (
            <Tag x={m.length.b[0] * size.w + 6} y={m.length.b[1] * size.h - 22} text="Dài" color={C.primary} />
          ) : null}
          {!m.active && m.width && size.w ? (
            <Tag x={m.width.b[0] * size.w + 6} y={m.width.b[1] * size.h - 22} text="Rộng" color={C.green} />
          ) : null}
          {children && size.w ? children(size) : null}
        </View>
      </MarkingFrame>
      {prompt}
    </>
  );
}

function Tag({ x, y, text, color }: { x: number; y: number; text: string; color: string }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x,
        top: y,
        paddingHorizontal: space.s,
        paddingVertical: 1,
        borderRadius: radius.s,
        backgroundColor: color,
      }}
    >
      <Text style={{ color: C.onPrimary, fontSize: T.caption, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

/**
 * Tay nắm đầu mút: kéo để chỉnh (hệ responder của View, chạy cả cảm ứng và chuột trên web).
 * Active = đầu mút đang chỉnh hoặc vừa đặt: to hơn, viền nổi bật (cả hình và màu, không chỉ màu). onGrab gọi lúc bắt đầu kéo.
 */
export function EndHandle({
  label,
  point,
  size,
  color,
  onMove,
  testID,
  active,
  onGrab,
  transparent,
}: {
  transparent?: boolean;
  label: string;
  point: Point;
  size: { w: number; h: number };
  color: string;
  onMove: (p: Point) => void;
  testID?: string;
  active?: boolean;
  onGrab?: () => void;
}) {
  const start = useRef<{ pt: Point; x: number; y: number; moved?: boolean } | null>(null);
  const handle = 44;
  const dot = active ? 26 : 18;
  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={active ? `${label}, đang chỉnh` : label}
      accessibilityState={{ selected: !!active }}
      testID={testID}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      // Chưa kéo thì nhường cho hai ngón phóng ảnh. Đang kéo thì ngón chạm thêm không làm rời điểm.
      onResponderTerminationRequest={() => !start.current?.moved}
      onResponderGrant={(e) => {
        start.current = { pt: point, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      }}
      onResponderMove={(e) => {
        const st = start.current;
        if (!st) return;
        if (!st.moved) {
          if (Math.hypot(e.nativeEvent.pageX - st.x, e.nativeEvent.pageY - st.y) < 3) return;
          st.moved = true;
          onGrab?.();
        }
        onMove([
          clamp01(st.pt[0] + (e.nativeEvent.pageX - st.x) / size.w),
          clamp01(st.pt[1] + (e.nativeEvent.pageY - st.y) / size.h),
        ]);
      }}
      onResponderRelease={() => {
        if (start.current && !start.current.moved) onGrab?.();
        start.current = null;
      }}
      onResponderTerminate={() => {
        start.current = null;
      }}
      style={{
        position: 'absolute',
        left: point[0] * size.w - handle / 2,
        top: point[1] * size.h - handle / 2,
        width: handle,
        height: handle,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {!transparent && active ? (
        <View
          style={{
            position: 'absolute',
            width: 40,
            height: 40,
            borderRadius: 20,
            borderWidth: 3,
            borderColor: C.amber,
            backgroundColor: C.onPrimary + '33',
          }}
        />
      ) : null}
      {/* Vòng lót tối mảnh quanh điểm: nhìn rõ trên vùng da sáng. */}
      {!transparent ? (
        <View
          style={{
            width: dot + 4,
            height: dot + 4,
            borderRadius: (dot + 4) / 2,
            backgroundColor: 'rgba(0,0,0,0.45)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: dot,
              height: dot,
              borderRadius: dot / 2,
              backgroundColor: color,
              borderWidth: 3,
              borderColor: C.onPrimary,
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

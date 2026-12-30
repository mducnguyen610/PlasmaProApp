import { Image } from 'expo-image';
import { useId, useRef, useState } from 'react';
import { Platform, Pressable, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Defs, G, Mask, Path, Polygon, Polyline, Rect } from 'react-native-svg';

import { AppIcon } from '@/components/base/AppIcon';
import { MarkingFrame, ZoomButton } from '@/components/capture/MarkingFrame';
import { useScrollLock } from '@/components/base/scrollLock';
import { drawingTouch, isDrawn, TAP_SLOP } from '@/lib/capture/strokeTouch';
import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { clamp01, type Point } from '@/lib/images/imageLabel';
import {
  REGION_CHOICES,
  regionPath,
  TISSUE_COLOR,
  type RegionTissue,
  type TissueRegion,
} from '@/lib/measure/tissueRegions';
import { space, stage, T, radius } from '@/theme';

/** Bán kính cọ tẩy trên màn hình. Muốn tẩy nhỏ hơn thì phóng to ảnh. */
export const ERASER_RADIUS = 13;
const SHORT: Partial<Record<RegionTissue, string>> = {
  epithelial: 'Biểu mô',
  necrotic: 'Hoại tử',
  tissue_unknown: 'Không rõ',
};
const EDGE = '#F5EADB';

export type PaintTool = RegionTissue | 'erase' | null;
/** Dòng trên ảnh: thông báo, hoặc một thao tác nhanh. */
export type PaintNotice = { text: string; warn?: boolean; action?: { testID: string; onPress: () => void } };

/** Ảnh và hàng chọn cọ của màn Gán vùng mô: chấm mô để tô (chạm hoặc khoanh), Tẩy để xoa bỏ. */
export function TissuePainter({
  source,
  ratio,
  outline,
  regions,
  walls,
  tool,
  onTool,
  notice,
  shares,
  zoomTo,
  onTap,
  onStroke,
  onErase,
}: {
  source: { uri: string } | number;
  ratio: number;
  outline?: Point[] | null;
  regions: TissueRegion[];
  walls: Point[][];
  tool: PaintTool;
  onTool: (t: PaintTool) => void;
  notice: PaintNotice | null;
  /** Phần trăm diện tích vết của từng loại mô. */
  shares: Partial<Record<RegionTissue, number | null>> | null;
  /** Tâm phóng khi bấm nút phóng. */
  zoomTo?: Point;
  onTap: (p: Point, zoom: number) => void;
  onStroke: (line: Point[], size: { w: number; h: number }) => void;
  onErase: (line: Point[], rx: number, ry: number) => void;
}) {
  const C = useInk();
  const mask = 'tay' + useId().replace(/\W/g, '');
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [focus, setFocus] = useState<Point>([0.5, 0.5]);
  const [draft, setDraft] = useState<Point[]>([]);
  const stroke = useRef<Point[]>([]);
  const pinch = useRef<{ distance: number; zoom: number; x: number; y: number; focus: Point } | null>(null);
  const erasing = tool === 'erase';
  useScrollLock(true);
  const { w, h } = size;
  const short = useWindowDimensions().height < 700;
  const [row, setRow] = useState(0);
  /** Lề hai bên khi ảnh bị thu theo chiều cao, để thông báo, nút phóng và kính lúp nằm trên ảnh. */
  const side = row && w ? Math.max(0, (row - w / zoom) / 2) : 0;
  const at = (e: { locationX: number; locationY: number }): Point => [
    clamp01(e.locationX / w),
    clamp01(e.locationY / h),
  ];
  const finger = useRef<string | number | undefined>(undefined);
  const point = ({ nativeEvent }: GestureResponderEvent) => {
    const touch = drawingTouch(nativeEvent, finger.current);
    return touch && at(touch);
  };
  const within = (p: Point, z: number): Point => p.map((v) => Math.min(1 - 0.5 / z, Math.max(0.5 / z, v))) as Point;
  const reset = () => {
    stroke.current = [];
    setDraft([]);
  };
  const navigate = (e: GestureResponderEvent) => {
    const [a, b] = e.nativeEvent.touches;
    if (!a || !b) return false;
    // Đang tô hoặc xóa thì ngón thứ hai chạm nhầm không được đổi sang phóng ảnh.
    if (!pinch.current && isDrawn(stroke.current, size)) return false;
    reset();
    const d = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
    const x = (a.pageX + b.pageX) / 2,
      y = (a.pageY + b.pageY) / 2;
    if (!pinch.current) pinch.current = { distance: Math.max(1, d), zoom, x, y, focus };
    const init = pinch.current;
    const z = Math.min(4, Math.max(1, (init.zoom * d) / init.distance));
    setZoom(z);
    setFocus(within([init.focus[0] - (x - init.x) / w, init.focus[1] - (y - init.y) / h], z));
    return true;
  };

  /** Lớp đánh dấu, tọa độ theo điểm ảnh trên màn để cọ tẩy luôn tròn. */
  const layer = (id: string) => {
    const px = ([x, y]: Point): Point => [x * w, y * h];
    const line = (arr: Point[]) => arr.map((p) => px(p).join(',')).join(' ');
    const last = draft[draft.length - 1];
    const rubbed = erasing && draft.length ? (draft.length > 1 ? draft : [draft[0], draft[0]]) : null;
    return (
      <>
        {rubbed ? (
          <Defs>
            <Mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={w} height={h}>
              <Rect x={0} y={0} width={w} height={h} fill="#FFFFFF" />
              <Polyline
                points={line(rubbed)}
                fill="none"
                stroke="#000000"
                strokeWidth={ERASER_RADIUS * 2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Mask>
          </Defs>
        ) : null}
        {outline && outline.length >= 3 ? (
          <Polygon points={line(outline)} fill="none" stroke={stage.text} strokeWidth={1.5} strokeDasharray="6,4" />
        ) : null}
        <G mask={rubbed ? `url(#${id})` : undefined}>
          {regions.map((r) => (
            <Path
              key={r.id}
              d={regionPath({ polygon: r.polygon.map(px), holes: r.holes?.map((ring) => ring.map(px)) })}
              fillRule="evenodd"
              fill={TISSUE_COLOR[r.tissue] + '59'}
              stroke={EDGE}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          ))}
        </G>
        {walls.map((wall, i) => (
          <Polyline
            key={`vach-${i}`}
            points={line(wall)}
            fill="none"
            stroke={stage.text}
            strokeWidth={3}
            strokeLinecap="round"
          />
        ))}
        {!erasing && tool && draft.length > 1 ? (
          <Polyline points={line(draft)} fill="none" stroke={stage.marker} strokeWidth={2.5} />
        ) : null}
        {erasing && last ? (
          <Circle
            cx={last[0] * w}
            cy={last[1] * h}
            r={ERASER_RADIUS}
            fill="#FFFFFF33"
            stroke={stage.text}
            strokeWidth={2}
          />
        ) : null}
      </>
    );
  };

  const cursor = draft[draft.length - 1];
  const lens = Math.min(132, w * 0.42, h * 0.48);

  return (
    <View style={{ gap: space.m }}>
      <View
        onLayout={(e) => setRow(e.nativeEvent.layout.width)}
        style={{ marginHorizontal: -space.l, alignItems: 'center' }}
      >
        <MarkingFrame ratio={ratio} zoom={zoom} focus={focus} compact={short} locked>
          <View
            testID="khung-vung-mo"
            onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
            style={{
              width: '100%',
              aspectRatio: ratio,
              borderRadius: radius.m,
              overflow: 'hidden',
              backgroundColor: stage.bg,
            }}
          >
            <Image
              draggable={false}
              pointerEvents="none"
              source={source}
              contentFit="fill"
              accessibilityLabel="Ảnh vết thương"
              style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
            />
            {w > 0 ? (
              <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
                {layer(mask)}
              </Svg>
            ) : null}
            {w > 0 && h > 0 ? (
              <View
                testID="ve-vien-moi"
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  right: 0,
                  bottom: 0,
                  ...(Platform.OS === 'web' ? ({ touchAction: 'none' } as object) : {}),
                }}
                onStartShouldSetResponder={() => true}
                onResponderTerminationRequest={() => false}
                onResponderTerminate={reset}
                onResponderGrant={(e) => {
                  pinch.current = null;
                  if (navigate(e)) return;
                  finger.current = e.nativeEvent.identifier;
                  stroke.current = [at(e.nativeEvent)];
                  setDraft(stroke.current);
                }}
                onResponderMove={(e) => {
                  if (navigate(e) || pinch.current || !stroke.current.length) return;
                  const p = point(e);
                  if (!p) return;
                  const line = stroke.current,
                    last = line[line.length - 1];
                  if (Math.hypot((p[0] - last[0]) * w, (p[1] - last[1]) * h) >= 2) {
                    line.push(p);
                    setDraft(line.slice());
                  }
                }}
                onResponderRelease={(e) => {
                  if (pinch.current) {
                    pinch.current = null;
                    reset();
                    return;
                  }
                  if (!stroke.current.length) return;
                  const end = point(e);
                  const line = end ? [...stroke.current, end] : stroke.current,
                    first = line[0];
                  reset();
                  const tap = line.every((p) => Math.hypot((p[0] - first[0]) * w, (p[1] - first[1]) * h) <= TAP_SLOP);
                  if (erasing) {
                    if (tap) onTap(first, zoom);
                    onErase(tap ? [first] : line, ERASER_RADIUS / w, ERASER_RADIUS / h);
                  } else if (tap) onTap(first, zoom);
                  else onStroke(line, size);
                }}
              />
            ) : null}
          </View>
        </MarkingFrame>
        {cursor && tool && lens > 0 ? (
          <View
            testID="kinh-lup"
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 8,
              ...(cursor[0] < focus[0] ? { right: side + 8 } : { left: side + 8 }),
              width: lens,
              height: lens,
              borderRadius: lens / 2,
              overflow: 'hidden',
              borderWidth: 2,
              borderColor: stage.text,
              backgroundColor: stage.bg,
            }}
          >
            <View
              style={{
                position: 'absolute',
                width: w * 2,
                height: h * 2,
                left: lens / 2 - 2 - cursor[0] * w * 2,
                top: lens / 2 - 2 - cursor[1] * h * 2,
              }}
            >
              <Image source={source} contentFit="fill" style={{ width: w * 2, height: h * 2 }} />
              <Svg
                width={w * 2}
                height={h * 2}
                viewBox={`0 0 ${w} ${h}`}
                style={{ position: 'absolute', left: 0, top: 0 }}
              >
                {layer(mask + 'lup')}
              </Svg>
            </View>
            {!erasing ? (
              <Svg width={lens - 4} height={lens - 4} style={{ position: 'absolute', left: 0, top: 0 }}>
                <Circle cx={lens / 2 - 2} cy={lens / 2 - 2} r={6} stroke={stage.text} strokeWidth={2} fill="none" />
              </Svg>
            ) : null}
          </View>
        ) : null}
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: side + 8,
            right: side + 8,
            bottom: 8,
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: space.s,
          }}
        >
          <View pointerEvents="box-none" style={{ flex: 1, alignItems: 'flex-start' }}>
            {notice && !draft.length ? (
              <Pressable
                testID={notice.action?.testID ?? 'cau-nhac-vung-mo'}
                disabled={!notice.action}
                pointerEvents={notice.action ? 'auto' : 'none'}
                accessibilityRole={notice.action ? 'button' : notice.warn ? 'alert' : undefined}
                accessibilityLiveRegion="polite"
                onPress={notice.action?.onPress}
                style={{
                  minHeight: 48,
                  maxWidth: '100%',
                  justifyContent: 'center',
                  paddingHorizontal: space.m,
                  paddingVertical: space.s,
                  borderRadius: radius.m,
                  backgroundColor: stage.bg + 'E0',
                }}
              >
                <Text
                  style={{
                    color: notice.warn ? stage.amber : notice.action ? stage.accent : stage.text,
                    fontWeight: '700',
                    fontSize: T.small,
                  }}
                >
                  {notice.text}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <ZoomButton
            testID="phong-to"
            zoom={zoom <= 1 ? 1 : zoom < 3 ? 2 : 3}
            onChange={(z) => {
              setZoom(z);
              setFocus(within(zoomTo && z > 1 && zoom <= 1 ? zoomTo : focus, z));
            }}
          />
        </View>
      </View>
      <View
        testID="phan-bo-mo"
        accessibilityRole="radiogroup"
        accessibilityLabel="Cọ"
        style={{ flexDirection: 'row', alignItems: 'flex-start' }}
      >
        {REGION_CHOICES.map((t) => {
          const on = tool === t.code,
            share = shares?.[t.code] ?? 0;
          return (
            <Brush
              key={t.code}
              testID={`loai-mo-${t.code}`}
              label={t.label}
              text={SHORT[t.code] ?? t.label}
              on={on}
              color={TISSUE_COLOR[t.code]}
              onPress={() => onTool(t.code)}
              share={share > 0 ? (share < 1 ? '<1%' : `${Math.round(share)}%`) : ''}
            />
          );
        })}
        <View style={{ width: 1, height: 44, marginTop: space.xs, backgroundColor: C.border }} />
        <Brush testID="tay" label="Tẩy" text="Tẩy" on={erasing} onPress={() => onTool('erase')} share="">
          <AppIcon name="capture-erase" size={24} color={C.text} />
        </Brush>
      </View>
    </View>
  );
}

function Brush({
  testID,
  label,
  text,
  share,
  on,
  color,
  onPress,
  children,
}: {
  testID: string;
  label: string;
  text: string;
  share: string;
  on: boolean;
  color?: string;
  onPress: () => void;
  children?: React.ReactNode;
}) {
  const C = useInk();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={share ? `${label}, ${share}` : label}
      onPress={onPress}
      style={{ flex: 1, minWidth: 0, minHeight: 80, alignItems: 'center' }}
    >
      <View
        style={{
          width: 52,
          maxWidth: '100%',
          height: 52,
          borderRadius: 26,
          borderWidth: 3,
          borderColor: on ? stage.accent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: color ?? stage.surfaceHi,
            borderWidth: 1,
            borderColor: color === TISSUE_COLOR.necrotic ? stage.textSoft : stage.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {children}
        </View>
      </View>
      <Text
        numberOfLines={2}
        style={{
          color: on ? C.text : C.textSoft,
          fontWeight: on ? '700' : '500',
          fontSize: T.caption,
          textAlign: 'center',
        }}
      >
        {text}
      </Text>
      {share ? (
        <Text style={{ color: C.text, fontSize: T.caption, fontWeight: '600', textAlign: 'center' }}>{share}</Text>
      ) : null}
    </Pressable>
  );
}

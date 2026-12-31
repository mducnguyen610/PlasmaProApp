import { MarkingFrame } from '@/components/capture/MarkingFrame';
import { useZoom } from '@/components/capture/useZoom';
import { zoomText } from '@/lib/capture/zoomView';
import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Line, Polygon } from 'react-native-svg';

import { EndHandle } from '@/components/capture/StepMarkers';
import { StepPrompt, type PromptTone } from '@/components/capture/StepPrompt';
import { useInk, useSurface } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { clamp01, type Point } from '@/lib/images/photoMarks';
import { quadProblem } from '@/lib/measure/stampCalibration';
import { C, numeric, stage, T, radius, space } from '@/theme';

const CORNER_COLOR = '#FFB020';
const pts = (arr: Point[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

export function ManualStampEditor({
  uri,
  width,
  height,
  corners,
  onCorners,
  focus,
}: {
  focus?: Point;
  uri: string;
  width: number;
  height: number;
  corners: Point[];
  onCorners: (c: Point[]) => void;
}) {
  const K = useInk();
  const onStage = useSurface() === 'stage';
  const ratio = width && height ? width / height : 4 / 3;
  const [box, setBox] = useState(0);
  const zoom = useZoom({}, focus ? { zoom: 4, center: focus } : undefined);
  const [past, setPast] = useState<Point[][]>([]);
  const [future, setFuture] = useState<Point[][]>([]);
  const [active, setActive] = useState<number | null>(null);
  const w = box,
    h = w / ratio;

  const pressStart = useRef<Point | null>(null);
  const commit = (next: Point[]) => {
    setPast((p) => [...p.slice(-40), corners]);
    setFuture([]);
    onCorners(next);
  };
  const tap = (p: Point) => {
    if (corners.length < 4) {
      setActive(corners.length);
      commit([...corners, p]);
      return;
    }
    // Đủ bốn góc: chạm dời góc gần nhất (như đường đo); kéo tay nắm để chỉnh mịn.
    let best = 0;
    corners.forEach((c, i) => {
      if (Math.hypot(c[0] - p[0], c[1] - p[1]) < Math.hypot(corners[best][0] - p[0], corners[best][1] - p[1])) best = i;
    });
    setActive(best);
    commit(corners.map((c, i) => (i === best ? p : c)));
  };
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setPast(past.slice(0, -1));
    setFuture([corners, ...future]);
    onCorners(prev);
    setActive(null);
  };
  const redo = () => {
    const nxt = future[0];
    if (!nxt) return;
    setFuture(future.slice(1));
    setPast([...past, corners]);
    onCorners(nxt);
    setActive(null);
  };
  const reset = () => {
    if (!corners.length) return;
    commit([]);
    setActive(null);
  };

  const problem = corners.length === 4 ? quadProblem(corners, width || 1, height || 1) : null;
  const prompt: { text: string; tone: PromptTone } =
    corners.length === 0
      ? { text: 'Chạm lần lượt vào bốn góc ngoài của viền trắng.', tone: 'todo' }
      : corners.length < 4
        ? { text: `Chạm góc thứ ${corners.length + 1} của tem.`, tone: 'todo' }
        : problem
          ? { text: problem, tone: 'warn' }
          : { text: 'Kéo từng góc cho khớp với mép tem.', tone: 'done' };

  const frame = (
    <MarkingFrame ratio={ratio} zoom={zoom} zoomID="phong-to-tem" testID="vung-xem-tem">
      <View onLayout={(e) => setBox(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
        {box > 0 ? (
          <View
            testID="khung-hieu-chuan"
            accessibilityLabel={`Ảnh hiệu chuẩn, phóng ${zoomText(zoom.view.zoom)}. ${prompt.text}`}
            onStartShouldSetResponder={() => true}
            onResponderGrant={({ nativeEvent: e }) => {
              pressStart.current = [e.pageX, e.pageY];
            }}
            onResponderMove={({ nativeEvent: e }) => {
              const start = pressStart.current;
              if (start && (e.touches.length > 1 || Math.hypot(e.pageX - start[0], e.pageY - start[1]) > 8))
                pressStart.current = null;
            }}
            onResponderTerminate={() => {
              pressStart.current = null;
            }}
            onResponderRelease={({ nativeEvent: e }) => {
              const start = pressStart.current;
              pressStart.current = null;
              if (start && w && Math.hypot(e.pageX - start[0], e.pageY - start[1]) <= 8)
                tap([clamp01(e.locationX / w), clamp01(e.locationY / h)]);
            }}
            style={{
              width: w,
              height: h,
              backgroundColor: onStage ? stage.bg : C.photoPlaceholder,
              borderRadius: radius.m,
              overflow: 'hidden',
            }}
          >
            <Image
              draggable={false}
              pointerEvents="none"
              source={{ uri }}
              style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}
              contentFit="fill"
              accessibilityLabel="Ảnh gốc"
            />
            <Svg
              pointerEvents="none"
              width={w}
              height={h}
              style={{ position: 'absolute', left: 0, top: 0 }}
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
            >
              {corners.length === 4 ? (
                <Polygon
                  testID="vung-tem"
                  points={pts(corners)}
                  fill={(problem ? '#FF5A4F' : CORNER_COLOR) + '40'}
                  stroke={stage.underlay}
                  strokeWidth={0.012 / zoom.view.zoom}
                  strokeLinejoin="round"
                />
              ) : null}
              {corners.length === 4 ? (
                <Polygon
                  points={pts(corners)}
                  fill="none"
                  stroke={problem ? '#FF5A4F' : CORNER_COLOR}
                  strokeWidth={0.006 / zoom.view.zoom}
                  strokeLinejoin="round"
                />
              ) : null}
              {corners.length > 1 && corners.length < 4
                ? corners
                    .slice(1)
                    .map((c, i) => (
                      <Line
                        key={i}
                        x1={corners[i][0]}
                        y1={corners[i][1]}
                        x2={c[0]}
                        y2={c[1]}
                        stroke={CORNER_COLOR}
                        strokeWidth={0.006 / zoom.view.zoom}
                        strokeDasharray="0.015,0.01"
                      />
                    ))
                : null}
            </Svg>
            {corners.map((c, i) => (
              <EndHandle
                key={i}
                testID={`goc-tem-${i + 1}`}
                label={`Góc tem ${i + 1}`}
                point={c}
                size={{ w, h }}
                color={CORNER_COLOR}
                active={active === i}
                onGrab={() => {
                  setActive(i);
                  setPast((p) => [...p.slice(-40), corners]);
                  setFuture([]);
                }}
                onMove={(np) => onCorners(corners.map((q, j) => (j === i ? np : q)))}
              />
            ))}
            {corners.map((c, i) => (
              <View
                key={`so-${i}`}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: Math.min(c[0] * w + 14, w - 24),
                  top: Math.max(c[1] * h - 30, 2),
                  minWidth: 20,
                  height: 20,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: CORNER_COLOR,
                }}
              >
                <Text style={{ color: '#121417', fontSize: T.caption, fontWeight: '700' }}>{String(i + 1)}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </MarkingFrame>
  );

  return (
    <View testID="man-hieu-chuan" style={{ gap: space.s }}>
      {frame}
      <View
        testID="thanh-tem"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.s,
          paddingVertical: space.s,
        }}
      >
        <View
          testID="dem-goc-tem"
          accessible
          accessibilityLabel={`Đã chọn ${corners.length} trên 4 góc tem`}
          style={{
            minWidth: 52,
            height: 48,
            paddingHorizontal: space.s,
            borderRadius: radius.m,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: onStage ? stage.surfaceHi : K.surfaceMuted,
          }}
        >
          <Text
            style={[{ color: corners.length === 4 && !problem ? K.green : K.text, fontWeight: '700' }, numeric]}
          >{`${corners.length}/4`}</Text>
        </View>
        <IconAct
          testID="hoan-tac-tem"
          icon="capture-undo"
          label="Hoàn tác"
          disabled={past.length === 0}
          onPress={undo}
        />
        <IconAct
          testID="lam-lai-tem"
          icon="capture-redo"
          label="Làm lại"
          disabled={future.length === 0}
          onPress={redo}
        />
        <IconAct
          testID="dat-lai-tem"
          icon="refresh-outline"
          label="Đặt lại"
          disabled={corners.length === 0}
          onPress={reset}
        />
      </View>
      <StepPrompt
        gesture={problem ? undefined : corners.length === 4 ? 'corner' : 'stamp'}
        testID="cau-nhac-hieu-chuan"
        text={prompt.text}
        tone={prompt.tone}
      />
    </View>
  );
}

function IconAct({
  label,
  icon,
  onPress,
  disabled,
  testID,
}: {
  label: string;
  icon: AppIconName;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  const K = useInk();
  const onStage = useSurface() === 'stage';
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={2}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.m,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: onStage
          ? pressed
            ? stage.border
            : stage.surfaceHi
          : pressed
            ? K.primarySoft
            : K.surfaceMuted,
        opacity: disabled ? 0.45 : 1,
      })}
    >
      <AppIcon name={icon} size={22} color={onStage ? stage.text : K.primary} />
    </Pressable>
  );
}

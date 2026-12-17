import { MarkingFrame, ZoomButton } from '@/components/capture/MarkingFrame';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Line, Polygon } from 'react-native-svg';

import { EndHandle } from '@/components/capture/StepMarkers';
import { StepPrompt, type PromptTone } from '@/components/capture/StepPrompt';
import { useInk, useSurface } from '@/components/surface';
import { Text } from '@/components/Text';
import { clamp01, type Point } from '@/lib/photoMarks';
import { quadProblem } from '@/lib/stampCalibration';
import { C, numeric, stage, T } from '@/theme';

const CORNER_COLOR = '#FFB020';
const pts = (arr: Point[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

/**
 * 15/12/2026 (PR 98, mục 6.2): màn Hiệu chuẩn. Bác sĩ chạm bốn góc tem tham chiếu trên ảnh gốc (giữ đúng tỉ lệ, phóng 1×..3× và kéo ngang),
 * kéo từng góc để chỉnh, Hoàn tác, Làm lại, Đặt lại. Đường nối các góc và vùng tem bán trong suốt vẽ theo thứ tự đang chạm, nên tứ giác
 * tự cắt nhau hiện đúng như vậy kèm lời nhắc.
 * Tọa độ góc chuẩn hóa 0..1 theo ảnh gốc. Thành phần chỉ hiển thị và nhận thao tác; kiểm hợp lệ khi lưu ở stampCalibration.ts.
 */
export function StampEditor({ uri, width, height, corners, onCorners }: {
  uri: string; width: number; height: number; corners: Point[]; onCorners: (c: Point[]) => void;
}) {
  const K = useInk();
  const onStage = useSurface() === 'stage';
  const ratio = width && height ? width / height : 4 / 3;
  const [box, setBox] = useState(0);
  const [zoom, setZoom] = useState<1 | 2 | 3>(1);
  const [past, setPast] = useState<Point[][]>([]);
  const [future, setFuture] = useState<Point[][]>([]);
  const [active, setActive] = useState<number | null>(null);
  const w = box, h = w / ratio;

  const pressStart = useRef<Point | null>(null);
  const commit = (next: Point[]) => { setPast((p) => [...p.slice(-40), corners]); setFuture([]); onCorners(next); };
  const tap = (p: Point) => {
    if (corners.length < 4) { setActive(corners.length); commit([...corners, p]); return; }
    // Đủ bốn góc: chạm dời góc gần nhất (như đường đo); kéo tay nắm để chỉnh mịn.
    let best = 0;
    corners.forEach((c, i) => { if (Math.hypot(c[0] - p[0], c[1] - p[1]) < Math.hypot(corners[best][0] - p[0], corners[best][1] - p[1])) best = i; });
    setActive(best); commit(corners.map((c, i) => (i === best ? p : c)));
  };
  const undo = () => { const prev = past[past.length - 1]; if (!prev) return; setPast(past.slice(0, -1)); setFuture([corners, ...future]); onCorners(prev); setActive(null); };
  const redo = () => { const nxt = future[0]; if (!nxt) return; setFuture(future.slice(1)); setPast([...past, corners]); onCorners(nxt); setActive(null); };
  const reset = () => { if (!corners.length) return; commit([]); setActive(null); };

  const problem = corners.length === 4 ? quadProblem(corners, width || 1, height || 1) : null;
  const prompt: { text: string; tone: PromptTone } = corners.length === 0 ? { text: 'Đánh dấu bốn góc của tem tham chiếu', tone: 'todo' }
    : corners.length < 4 ? { text: `Chạm góc thứ ${corners.length + 1} của tem`, tone: 'todo' }
    : problem ? { text: problem, tone: 'warn' }
    : { text: 'Đã đặt bốn góc. Kéo góc để chỉnh sát mép tem', tone: 'done' };

  const frame = <MarkingFrame ratio={ratio} zoom={zoom} testID="vung-xem-tem">
    <View onLayout={(e) => setBox(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
      {box > 0 ? <View testID="khung-hieu-chuan" accessibilityLabel={`Ảnh hiệu chuẩn, phóng ${zoom} lần. ${prompt.text}`}
        onStartShouldSetResponder={() => true}
        onResponderGrant={({ nativeEvent: e }) => { pressStart.current = [e.pageX, e.pageY]; }}
        onResponderMove={({ nativeEvent: e }) => {
          const start = pressStart.current;
          if (start && (e.touches.length > 1 || Math.hypot(e.pageX - start[0], e.pageY - start[1]) > 8)) pressStart.current = null;
        }}
        onResponderTerminate={() => { pressStart.current = null; }}
        onResponderRelease={({ nativeEvent: e }) => {
          const start = pressStart.current;
          pressStart.current = null;
          if (start && w && Math.hypot(e.pageX - start[0], e.pageY - start[1]) <= 8) tap([clamp01(e.locationX / w), clamp01(e.locationY / h)]);
        }}
        style={{ width: w, height: h, backgroundColor: onStage ? stage.bg : C.photoPlaceholder, borderRadius: 12, overflow: 'hidden' }}>
        <Image draggable={false} pointerEvents="none" source={{ uri }} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} contentFit="fill" accessibilityLabel="Ảnh gốc" />
        <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} viewBox="0 0 1 1" preserveAspectRatio="none">
          {corners.length === 4 ? <Polygon testID="vung-tem" points={pts(corners)} fill={(problem ? '#FF5A4F' : CORNER_COLOR) + '40'} stroke={stage.underlay} strokeWidth={0.012} strokeLinejoin="round" /> : null}
          {corners.length === 4 ? <Polygon points={pts(corners)} fill="none" stroke={problem ? '#FF5A4F' : CORNER_COLOR} strokeWidth={0.006} strokeLinejoin="round" /> : null}
          {corners.length > 1 && corners.length < 4 ? corners.slice(1).map((c, i) => <Line key={i} x1={corners[i][0]} y1={corners[i][1]} x2={c[0]} y2={c[1]} stroke={CORNER_COLOR} strokeWidth={0.006} strokeDasharray="0.015,0.01" />) : null}
        </Svg>
        {corners.map((c, i) => <EndHandle key={i} testID={`goc-tem-${i + 1}`} label={`Góc tem ${i + 1}`} point={c} size={{ w, h }} color={CORNER_COLOR} active={active === i}
          onGrab={() => { setActive(i); setPast((p) => [...p.slice(-40), corners]); setFuture([]); }}
          onMove={(np) => onCorners(corners.map((q, j) => (j === i ? np : q)))} />)}
        {corners.map((c, i) => <View key={`so-${i}`} pointerEvents="none" style={{ position: 'absolute', left: Math.min(c[0] * w + 14, w - 24), top: Math.max(c[1] * h - 30, 2), minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: CORNER_COLOR }}>
          <Text style={{ color: '#121417', fontSize: T.caption, fontWeight: '700' }}>{String(i + 1)}</Text>
        </View>)}
      </View> : null}
    </View>
  </MarkingFrame>;

  return <View testID="man-hieu-chuan" style={{ gap: 10 }}>
    {frame}
    <View testID="thanh-tem" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10 }}>
      <View testID="dem-goc-tem" accessible accessibilityLabel={`Đã chọn ${corners.length} trên 4 góc tem`}
        style={{ minWidth: 52, height: 48, paddingHorizontal: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: onStage ? stage.surfaceHi : K.surfaceMuted }}>
        <Text style={[{ color: corners.length === 4 && !problem ? K.green : K.text, fontWeight: '700' }, numeric]}>{`${corners.length}/4`}</Text>
      </View>
      <ZoomButton testID="phong-to-tem" zoom={zoom} onChange={setZoom} />
      <IconAct testID="hoan-tac-tem" icon="arrow-undo-outline" label="Hoàn tác" disabled={past.length === 0} onPress={undo} />
      <IconAct testID="lam-lai-tem" icon="arrow-redo-outline" label="Làm lại" disabled={future.length === 0} onPress={redo} />
      <IconAct testID="dat-lai-tem" icon="refresh-outline" label="Đặt lại" disabled={corners.length === 0} onPress={reset} />
    </View>
    <StepPrompt testID="cau-nhac-hieu-chuan" text={prompt.text} tone={prompt.tone} />
  </View>;
}

function IconAct({ label, icon, onPress, disabled, testID }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; disabled?: boolean; testID?: string }) {
  const K = useInk();
  const onStage = useSurface() === 'stage';
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} hitSlop={2}
    style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: onStage ? (pressed ? stage.border : stage.surfaceHi) : pressed ? K.primarySoft : K.surfaceMuted, opacity: disabled ? 0.45 : 1 })}>
    <Ionicons name={icon} size={22} color={onStage ? stage.text : K.primary} />
  </Pressable>;
}

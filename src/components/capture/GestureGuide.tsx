import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Polyline, Rect, Text as Label } from 'react-native-svg';

import { Text } from '@/components/base/Text';
import type { Topic } from '@/lib/roles/doctorHelp';
import { inkFor, radius, T, space } from '@/theme';

export const captions = {
  fit: 'Kiểm tra bờ vết thương và vị trí tem trước khi tiếp tục.',
  pick: 'Chọn loại mô rồi di ngón tay theo bờ vùng mô. Mỗi vùng chỉ gán một loại mô.',
  review: 'Kiểm tra đúng bệnh nhân, vị trí vết thương, ảnh và nhãn trước khi lưu. Chọn “Sửa” nếu cần.',
  outline:
    'Kiểm tra đường viền gợi ý nếu có. Khi cần, kéo điểm trên viền đến sát bờ hoặc khoanh thủ công bằng một nét liên tục.',
  stamp: 'Chạm lần lượt bốn góc theo một chiều quanh tem.',
  corner: 'Kéo từng điểm về đúng góc tem.',
  target: 'Chạm bên trong vết thương, cách xa bờ.',
  head: 'Chạm về phía đầu bệnh nhân. Kéo đầu mũi tên để chỉnh hướng.',
  drag: 'Kéo điểm trên đường viền đến sát bờ vết thương.',
  tissue: 'Khoanh kín từng vùng mô. Kiểm tra phần chưa phân loại.',
  points: 'Chạm theo bờ. Đặt ít nhất ba điểm rồi chọn “Khép viền”.',
  vertex: 'Chạm điểm cần sửa. “Thêm điểm” chèn một điểm ở cạnh kế tiếp. “Xóa điểm” bỏ điểm đã chọn.',
  free: 'Vẽ một nét liên tục trở về gần điểm đầu.',
  add: 'Chọn “Mở rộng đường viền”. Chạm sát phía ngoài viền.',
  remove: 'Chọn “Loại vùng”. Chạm sát phía trong viền.',
  zoom: 'Chạm nút mức phóng để chuyển từ 1× sang 2×, 4× rồi về 1×.',
  pan: 'Khi ảnh đã phóng to, kéo phần ảnh trống để di chuyển. Khi đang vẽ hoặc tô, kéo bằng hai ngón.',
  pinch: 'Trên mọi ảnh có nút 1×, tách hai ngón để phóng to. Chụm lại để thu nhỏ.',
  swipe: 'Ở mức 1×, vuốt ngang để chuyển ảnh trong bộ.',
  set: 'Chạm ảnh thu nhỏ để xem. Khi đo toàn vết, chọn ảnh chính diện rõ bờ và tem.',
  capture:
    'Chụp từ trái, từ phải rồi chính diện. Ảnh chính diện dùng để đo. Khi chụp từng phần, giữ vùng chung và lấy rõ ít nhất 2 tem mỗi ảnh.',
  scan: 'Đưa toàn bộ mã vạch vào khung rồi giữ máy ổn định.',
  verify: 'Đối chiếu diện tích. Chọn “Đo lại” khi cần chỉnh tem hoặc đường viền.',
  menu: 'Chạm nút ba chấm để xem thêm thao tác.',
  position: 'Tìm vị trí theo từ khóa và bên cơ thể hoặc chọn theo vùng.',
  trend: 'Đọc ngày và diện tích từng lần đo. Kiểm tra cùng vết thương và phương pháp đo.',
} as const;
export type Gesture = keyof typeof captions;
const clips: Partial<Record<Topic, Gesture[]>> = {
  fit: ['fit', 'zoom'],
  capture: ['capture'],
  set: ['set'],
  calib: ['stamp', 'corner', 'zoom'],
  head: ['head'],
  outline: ['free', 'pinch', 'zoom'],
  tissue: ['free', 'pinch', 'menu'],
  region: ['tissue', 'menu'],
  edit: ['drag', 'tissue'],
  verify: ['verify'],
  tools: ['zoom', 'pan', 'drag'],
  album: ['pinch', 'pan', 'swipe'],
  photo: ['pinch', 'pan'],
  location: ['position'],
  position: ['position'],
  barcode: ['scan'],
  records: ['scan', 'menu'],
  devices: ['menu'],
  history: ['trend'],
};

export const hasGestureGuide = (topic: Topic) => !!clips[topic];

export function useMotion() {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || !window.matchMedia) return;
      const query = window.matchMedia('(prefers-reduced-motion: reduce)');
      const update = () => setAllowed(!query.matches);
      update();
      query.addEventListener('change', update);
      return () => query.removeEventListener('change', update);
    }
    let pending = true;
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      pending = false;
      setAllowed(!reduced);
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (pending) setAllowed(!reduced);
      })
      .catch(() => {});
    return () => {
      pending = false;
      sub.remove();
    };
  }, []);
  return allowed;
}

type Pair = [number, number];
const corners: Pair[] = [
  [44, 15],
  [94, 15],
  [94, 65],
  [44, 65],
];
const points: Pair[] = [
  [30, 40],
  [48, 18],
  [90, 17],
  [110, 38],
  [90, 59],
  [52, 60],
];
const loop: Pair[] = Array.from({ length: 49 }, (_, i) => [
  70 - 40 * Math.cos((i * Math.PI) / 24),
  39 - 23 * Math.sin((i * Math.PI) / 24),
]);

// A separate schematic only. No patient image, measurements or editor callbacks.
function Diagram({ kind, t, dark }: { kind: Gesture; t: number; dark: boolean }) {
  const K = inkFor(dark ? 'stage' : 'light');
  const line = K.primary;
  const p = Math.min(1, t * 1.25);
  const path = kind === 'stamp' ? corners : kind === 'free' ? loop : points;
  const i = Math.min(path.length - 1, Math.floor(p * path.length));
  const trace = path.slice(0, i + 1);
  const pulse = (p * (kind === 'stamp' ? 4 : kind === 'points' ? 6 : 1)) % 1;
  let x = 70,
    y = 39;
  const oval = <Ellipse cx={70} cy={39} rx={40} ry={23} fill={line} fillOpacity={0.12} stroke={line} strokeWidth={2} />;
  const node = (a: number, b: number, key = 0) => (
    <Circle key={key} cx={a} cy={b} r={4} fill={K.card} stroke={line} strokeWidth={2.5} />
  );
  let shape: ReactNode = oval;
  switch (kind) {
    case 'fit':
      shape = (
        <>
          {oval}
          <Rect x={15} y={8} width={16} height={16} stroke={line} strokeWidth={2} fill={K.card} />
        </>
      );
      x = p < 0.5 ? 70 : 23;
      y = p < 0.5 ? 39 : 16;
      break;
    case 'stamp':
    case 'corner':
      [x, y] = kind === 'stamp' ? path[i] : [78 + 16 * p, 29 - 14 * p];
      shape = (
        <>
          <Rect x={44} y={15} width={50} height={50} fill={K.card} stroke={line} strokeWidth={2} />
          {corners.map(([a, b], j) =>
            kind === 'corner' ? node(j === 1 ? x : a, j === 1 ? y : b, j) : j <= i && node(a, b, j),
          )}
        </>
      );
      break;
    case 'points':
    case 'free':
      [x, y] = path[i];
      shape = (
        <>
          <Ellipse cx={70} cy={39} rx={40} ry={23} fill={line} fillOpacity={0.15} />
          {i > 0 && (
            <Polyline
              points={trace
                .concat(p === 1 ? [path[0]] : [])
                .map((a) => a.join(','))
                .join(' ')}
              stroke={line}
              strokeWidth={3}
              fill="none"
            />
          )}
          {kind === 'points' && trace.map(([a, b], j) => node(a, b, j))}
        </>
      );
      break;
    case 'head': {
      const angle = 0.3 + p * 1.27;
      x = 63 + 44 * Math.cos(angle);
      y = 58 - 44 * Math.sin(angle);
      shape = (
        <>
          {node(63, 58)}
          <Path
            d="M63 58h44m-10 -8l10 8 -10 8"
            transform={`rotate(${(-angle * 180) / Math.PI} 63 58)`}
            stroke={line}
            strokeWidth={3}
            fill="none"
          />
        </>
      );
      break;
    }
    case 'tissue':
    case 'drag':
      x = (kind === 'drag' ? 80 : 64) + 29 * p;
      shape = (
        <>
          {oval}
          <Path d={`M46 35L66 20L${x} 39L68 57Z`} stroke={line} fill={line} fillOpacity={0.18} strokeWidth={2} />
          {node(46, 35, 1)}
          {node(66, 20, 2)}
          {node(68, 57, 3)}
          {node(x, y, 4)}
        </>
      );
      break;
    case 'vertex':
      x = 48;
      y = 18;
      shape = (
        <>
          <Polyline points="30,40 48,18 90,17 110,38 90,59 52,60 30,40" stroke={line} strokeWidth={2} fill="none" />
          {points.map(([a, b], j) => node(a, b, j))}
          {p > 0.5 && node(69, 17.5, 7)}
        </>
      );
      break;
    case 'add':
    case 'remove':
      x = kind === 'add' ? 117 : 103;
      shape = (
        <>
          {oval}
          {p > 0.55 && <Circle cx={x} cy={39} r={9} fill={line} opacity={0.35} />}
        </>
      );
      break;
    case 'zoom':
      x = 95;
      y = 51;
      shape = (
        <>
          <Rect x={38} y={14} width={64} height={48} rx={10} fill={K.card} stroke={line} strokeWidth={2} />
          <Label x={70} y={47} textAnchor="middle" fontSize={26} fill={line}>
            {[1, 2, 4, 1][Math.floor(3 * p)]}×
          </Label>
        </>
      );
      break;
    case 'pinch':
    case 'pan':
    case 'swipe': {
      const d = Math.sin(Math.PI * p);
      x = kind === 'pinch' ? 80 + d * 25 : 104 - 66 * p;
      shape =
        kind === 'pinch' ? (
          <>
            <Ellipse cx={70} cy={39} rx={27 + d * 24} ry={15 + d * 14} fill={line} opacity={0.2} />
            {node(140 - x, 39)}
          </>
        ) : (
          <G transform={`translate(${x - 80} 0)`}>{oval}</G>
        );
      break;
    }
    case 'capture':
      shape = (
        <>
          <Path d="M16 68H125M70 32V64" stroke={line} strokeDasharray="4 3" strokeWidth={2} />
          <Rect x={38} y={16} width={64} height={10} rx={4} fill={line} transform={`rotate(${20 * (1 - p)} 70 21)`} />
        </>
      );
      break;
    case 'scan':
      shape = (
        <>
          <Rect x={20} y={12} width={100} height={55} rx={6} stroke={line} fill="none" strokeWidth={2} />
          {Array.from({ length: 18 }, (_, j) => (
            <Rect key={j} x={31 + j * 4.3} y={19} height={40} width={(j % 3) + 1} fill={line} />
          ))}
          <Path d={`M20 ${14 + p * 50}h100`} stroke={K.text} strokeWidth={3} />
        </>
      );
      break;
    case 'position':
      x = p < 0.5 ? 40 : 100;
      shape = [0, 1].map((j) => (
        <Rect
          key={j}
          x={15 + j * 60}
          y={22}
          width={50}
          height={34}
          rx={6}
          stroke={line}
          strokeWidth={2}
          fill={j === Number(p >= 0.5) ? line : K.card}
        />
      ));
      break;
    case 'trend':
      x = 25 + 80 * p;
      y = 26 + (p < 0.5 ? p * 48 : 24 - (p - 0.5) * 28);
      shape = (
        <>
          <Path d="M15 8V68H130M25 26L65 50L105 36" stroke={line} strokeWidth={2} fill="none" />
          {node(25, 26, 1)}
          {node(65, 50, 2)}
          {node(105, 36, 3)}
          {node(x, y, 4)}
        </>
      );
      break;
    case 'set':
    case 'pick':
    case 'review':
    case 'verify':
    case 'menu':
      shape = [0, 1, 2].map((j) =>
        kind === 'menu' ? (
          <Circle key={j} cx={54 + j * 16} cy={39} r={4} fill={line} />
        ) : (
          <Rect
            key={j}
            x={kind === 'set' ? 17 + j * 37 : 22}
            y={kind === 'set' ? 22 : 12 + j * 20}
            width={kind === 'set' ? 32 : 96}
            height={kind === 'set' ? 32 : 14}
            rx={4}
            stroke={line}
            strokeWidth={2}
            fill={j === 1 && p > 0.5 ? line : K.card}
          />
        ),
      );
  }
  return (
    <Svg width="100%" height={100} viewBox="0 0 144 96">
      {shape}
      {!['capture', 'scan', 'trend'].includes(kind) && (
        <G transform={`translate(${x} ${y})`}>
          <Circle r={5 + 9 * pulse} stroke={line} strokeWidth={2} fill="none" opacity={1 - pulse} />
          <Path
            d="M-3 15V0a3 3 0 0 1 6 0v9q4-3 6 1q4-2 6 2q6-1 5 6l-3 10H3L-8 17q-1-5 5-2Z"
            fill={K.card}
            stroke={K.text}
            strokeWidth={2.4}
          />
        </G>
      )}
    </Svg>
  );
}

export function Player({ kind, dark }: { kind: Gesture; dark: boolean }) {
  const motion = useMotion();
  const [ended, setEnded] = useState(false);
  const [t, setT] = useState(0);
  useEffect(() => {
    if (ended) return;
    const stop = () => setEnded(true);
    let frame = 0;
    if (motion) {
      let start = -1,
        last = -100;
      const duration = 5400;
      const tick = (now: number) => {
        if (start < 0) {
          start = now;
        }
        const elapsed = now - start;
        if (elapsed >= duration * 2) {
          stop();
          return;
        }
        if (now - last >= 40) {
          setT((elapsed % duration) / duration);
          last = now;
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(frame);
  }, [kind, motion, ended]);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={'minh-hoa-' + kind}
    >
      <Diagram kind={kind} t={motion && !ended ? t : 1} dark={dark} />
    </View>
  );
}

export function GestureGuide({ topic, dark }: { topic: Topic; dark?: boolean }) {
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  const motion = useMotion();
  const items = clips[topic];
  if (!items) return null;
  const kind = items[index] ?? items[0];
  const K = inkFor(dark ? 'stage' : 'light');
  const action = (label: string, go: () => void) => (
    <Pressable
      accessibilityRole="button"
      onPress={go}
      style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: space.s }}
    >
      <Text style={{ fontSize: T.body, color: K.primary, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View
      testID="huong-dan-dong-tac"
      style={{ backgroundColor: K.primarySoft, borderRadius: radius.m, padding: space.m }}
    >
      <Text style={{ fontSize: T.body, color: K.textSoft }}>
        Minh họa{items.length > 1 ? ` · ${index + 1}/${items.length}` : ''}
      </Text>
      <Player key={kind + run} kind={kind} dark={!!dark} />
      <Text accessibilityLiveRegion="polite" style={{ fontSize: T.titleM, lineHeight: 26, color: K.text }}>
        {captions[kind]}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        {index > 0 && action('Trước', () => setIndex(index - 1))}
        {motion && action('Xem lại', () => setRun(run + 1))}
        {index + 1 < items.length && action('Tiếp', () => setIndex(index + 1))}
      </View>
    </View>
  );
}

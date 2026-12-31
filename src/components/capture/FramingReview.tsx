import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import Svg, { G, Circle, Polygon, Text as NumberLabel } from 'react-native-svg';
import { BottomActionBar, Button, Muted, SectionTitle } from '@/components/base/ui';
import { LockableScrollView } from '@/components/base/scrollLock';
import { ZoomSurface } from './PhotoSet';
import { stampCrop, type StampReading } from '@/lib/capture/colorGrid';
import { Text } from '@/components/base/Text';
import { AppIcon } from '@/components/base/AppIcon';
import { readColorStamps } from '@/lib/capture/readStamp';
import { fitSamples } from '@/lib/capture/stampColor';

import { CAPTURE_DISTANCE } from '@/lib/capture/readiness';
import type { CaptureShot } from '@/lib/types';
import { distinct, quickFrame, requiredStamps, type Mode } from '@/lib/capture/protocol';
import type { Framing } from '@/lib/capture/types';
import type { Point } from '@/lib/images/photoMarks';
import { type Quad } from '@/lib/measure/stampCalibration';
import { stage, radius, space, T } from '@/theme';

import { Placement } from './ShotGuide';

type Kind = 'standard' | 'large' | 'planes';
const KINDS: { kind: Kind; label: string; when: string }[] = [
  { kind: 'standard', label: 'Vừa khung', when: 'Một mặt phẳng, thấy trọn trong một ảnh. Dán 1 tem.' },
  { kind: 'large', label: 'Vết lớn', when: 'Một mặt phẳng, vết dài hoặc rộng. Dán từ 2 tem.' },
  { kind: 'planes', label: 'Hai mặt', when: 'Vết vòng qua cạnh bàn chân, gót hoặc quanh chi. Mỗi mặt dán 1 tem.' },
];

function ModeCard({
  label,
  text,
  onPress,
  children,
}: {
  label: string;
  text: string;
  onPress: () => void;
  children?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={text}
      onPress={onPress}
      style={{
        gap: space.s,
        padding: space.s,
        borderRadius: radius.card,
        borderWidth: 1,
        backgroundColor: stage.surface,
        borderColor: stage.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <Text style={{ flex: 1, color: stage.text, fontWeight: '700' }}>{label}</Text>
        <AppIcon name="chevron-forward" color={stage.accent} size={24} />
      </View>
      <Muted>{text}</Muted>
      {children}
    </Pressable>
  );
}

/** Chọn loại vết trước khi chụp. Số tem và số ảnh suy ra từ loại vết, bác sĩ không phải tự chọn. */
export function PreparePhoto({
  large,
  setLarge,
  start,
}: {
  large: boolean;
  setLarge: (value: boolean) => void;
  start: (mode: Mode) => void;
}) {
  const small = useWindowDimensions().height < 680;
  return (
    <ScrollView key={String(large)} contentContainerStyle={{ gap: small ? space.s : space.m, paddingBottom: space.m }}>
      {large ? (
        <>
          <SectionTitle>{`Giữ máy cách ${CAPTURE_DISTANCE}, có thấy trọn vết không?`}</SectionTitle>
          <ModeCard
            label="Thấy trọn vết"
            text="Chụp 5 góc. Dán 2 tem ở hai phía đối diện của vết."
            onPress={() => start('large')}
          >
            <Placement kind="large" index={0} small={small} />
          </ModeCard>
          <ModeCard
            label="Không thấy trọn"
            text="Chụp 5 phần nối tiếp. Mỗi phần có ít nhất 2 tem và có vùng chung với phần trước."
            onPress={() => start('sections')}
          >
            <Placement kind="sections" index={1} small={small} />
          </ModeCard>
        </>
      ) : (
        <>
          <SectionTitle>Vết thương thuộc loại nào?</SectionTitle>
          {KINDS.map(({ kind, label, when }) => (
            <ModeCard
              key={kind}
              label={label}
              text={when}
              onPress={() => (kind === 'large' ? setLarge(true) : start(kind))}
            >
              <Placement kind={kind} index={0} small={small} />
            </ModeCard>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const center = (q: Quad): Point => [0, 1].map((i) => q.reduce((a, p) => a + p[i], 0) / 4) as Point;

export function StampRetry({
  shot,
  mode,
  initial,
  accept,
  retake,
  position,
  view,
}: {
  shot: CaptureShot;
  mode: Mode;
  initial: StampReading[];
  position: number;
  /** Góc chụp (toàn vết) hoặc vị trí trong bộ (hai mặt), ghi vào Framing.view. */
  view: number;
  accept: (framing: Framing) => void;
  retake: () => void;
}) {
  const { uri, width, height } = shot;
  const required = requiredStamps(mode, view);
  const [known, keep] = useState(() => (required > 1 && initial.length === 1 ? initial : []));
  const [searching, findManually] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(true);
  const lock = useRef(false);
  const selection = useRef({ scale: 1, x: 0, y: 0 });
  const win = useWindowDimensions();
  const side = Math.min(win.width - 64, Math.max(158, win.height - 420), 360);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const retry = async () => {
    if (lock.current) return;
    const region = stampCrop(width, height, side, selection.current);
    if (!region) {
      setError('Đưa trọn tem vào khung.');
      return;
    }
    lock.current = true;
    setReading(true);
    setError('');
    try {
      const found = await readColorStamps(uri, width, height, region);
      if (!active.current) return;
      const fresh = found.readings.filter((r) => known.every((k) => distinct(k.corners, r.corners)));
      if (!fresh.length) {
        setError(
          found.readings.length
            ? 'Đã nhận diện tem này. Chọn tem còn lại.'
            : 'Chưa tìm thấy tem. Chỉnh khung hoặc chụp lại.',
        );
        return;
      }
      const readings = [...known, ...fresh];
      if (required > 1 && readings.length === 1) {
        keep(readings);
        return;
      }
      const frame = quickFrame(
        shot.capture,
        mode,
        readings.map((r) => r.corners),
        view,
      );
      if (!frame) {
        setError('Kiểm tra đủ bốn góc của từng tem hoặc chụp lại.');
        return;
      }
      accept({ ...frame, readings, color: fitSamples(readings) });
    } catch {
      if (active.current) setError('Không đọc được ảnh. Thử lại hoặc chụp lại.');
    } finally {
      lock.current = false;
      if (active.current) setReading(false);
    }
  };
  return (
    <LockableScrollView contentContainerStyle={{ gap: space.s, paddingBottom: space.m }}>
      <SectionTitle>{`Đã chụp · Còn thiếu ${required - known.length} tem`}</SectionTitle>
      <Muted>{`Ảnh ${position + 1}/5 · Đã nhận ${known.length}/${required} tem`}</Muted>
      {!searching ? (
        <>
          <Muted>
            Nếu tem nằm ngoài ảnh hoặc ảnh bị rung, hãy chụp lại. Nếu đã thấy đủ tem, chọn tìm tem trong ảnh.
          </Muted>
          <StampView uri={uri} ratio={width / height} quads={known.map((r) => r.corners)} compact />
          <Button label="Chụp lại" onPress={retake} />
          <Button label="Tìm tem trong ảnh" variant="secondary" onPress={() => findManually(true)} />
        </>
      ) : (
        <>
          <Muted>
            {known.length ? 'Đưa tem còn lại vào khung.' : 'Đưa trọn một tem vào khung.'} Phóng ảnh rồi chạm vào tâm tem
            hoặc kéo ảnh.
          </Muted>
          <View style={{ width: side, height: side, alignSelf: 'center' }} pointerEvents={reading ? 'none' : 'auto'}>
            <ZoomSurface key={side} selectionRef={selection} testID="chon-vung-tem" controls>
              <Image
                draggable={false}
                pointerEvents="none"
                source={{ uri }}
                contentFit="contain"
                style={{ width: side, height: side }}
              />
              {known.map((r, i) => {
                const scale = side / Math.max(width, height);
                const points = r.corners
                  .map(([x, y]) =>
                    [side / 2 + (x - 0.5) * width * scale, side / 2 + (y - 0.5) * height * scale].join(','),
                  )
                  .join(' ');
                return (
                  <Svg key={i} pointerEvents="none" width={side} height={side} style={{ position: 'absolute' }}>
                    <Polygon points={points} stroke={stage.accent} strokeWidth={2} fill="none" />
                  </Svg>
                );
              })}
            </ZoomSurface>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: side / 4,
                top: side / 4,
                width: side / 2,
                height: side / 2,
                borderWidth: 2,
                borderColor: stage.guide,
              }}
            />
          </View>
          {!!error && (
            <Text accessibilityRole="alert" style={{ color: stage.amber }}>
              {error}
            </Text>
          )}
          <Button label={reading ? 'Đang tìm tem…' : 'Nhận diện lại'} disabled={reading} onPress={retry} />
          <Button variant="secondary" label="Chụp lại" disabled={reading} onPress={retake} />
        </>
      )}
    </LockableScrollView>
  );
}

export function FramingReview({
  uri,
  width,
  height,
  existing,
  accept,
  retake,
}: {
  uri: string;
  width: number;
  height: number;
  existing: Framing;
  accept: (framing: Framing) => void;
  retake?: () => void;
}) {
  return (
    <>
      <ScrollView contentContainerStyle={{ gap: space.s }}>
        <SectionTitle>Ảnh đại diện</SectionTitle>
        <StampView uri={uri} ratio={width / height} quads={existing.stamps} compact />
        <Muted>Ứng dụng đã xác định vị trí tem. Nếu khung lệch, hãy chụp lại.</Muted>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {existing.stamps.map((q, i) => (
            <View key={i} style={{ flex: 1 }}>
              <StampView uri={uri} ratio={width / height} quads={existing.stamps} focus={q} />
            </View>
          ))}
        </View>
      </ScrollView>
      <BottomActionBar>
        {retake && <Button variant="secondary" label="Chụp lại" onPress={retake} />}
        <Button label="Tiếp tục" onPress={() => accept(existing)} />
      </BottomActionBar>
    </>
  );
}

/** Dùng chung phép biến đổi cho ảnh và lớp khung, kể cả tem gần mép ảnh. */
function StampView({
  uri,
  ratio,
  quads,
  focus,
  compact,
}: {
  compact?: boolean;
  uri: string;
  ratio: number;
  quads: Quad[];
  focus?: Quad;
}) {
  const { height: screenHeight } = useWindowDimensions();
  const [w, resize] = useState(0);
  const h = w / ratio;
  const [cx, cy] = focus ? center(focus) : [0.5, 0.5];
  const z = focus
    ? Math.max(1, Math.min(15, 0.33 / Math.max(...focus.flatMap(([x, y]) => [Math.abs(cx - x), Math.abs(cy - y)]))))
    : 1;
  const left = w * (0.5 - z * cx),
    top = h * (0.5 - z * cy);
  const maxWidth = focus
    ? 180
    : compact
      ? Math.min(206, Math.max(116, screenHeight - 545))
      : Math.min(360, Math.max(180, screenHeight - 355));
  // Giới hạn bề rộng ở lớp ngoài, giữ tỷ lệ ở lớp trong (xem usePhotoFrame).
  return (
    <View style={{ width: '100%', maxWidth, alignSelf: 'center' }}>
      <View
        onLayout={(e) => resize(e.nativeEvent.layout.width)}
        style={{
          width: '100%',
          aspectRatio: ratio,
          borderRadius: radius.m,
          overflow: 'hidden',
          backgroundColor: stage.surfaceHi,
        }}
      >
        {w > 0 && (
          <>
            <Image
              source={{ uri }}
              contentFit="fill"
              style={{ position: 'absolute', width: w * z, height: h * z, left, top }}
            />
            <Svg
              testID="khung-tem"
              pointerEvents="none"
              width={w}
              height={h}
              style={{ position: 'absolute', left: 0, top: 0 }}
            >
              {quads.map((q, i) => {
                const pts = q.map(([x, y]) => [left + x * w * z, top + y * h * z]);
                const line = pts.map((p) => p.join(',')).join(' ');
                const x = Math.min(w - 13, Math.max(13, Math.max(...pts.map((p) => p[0])))),
                  y = Math.max(13, Math.min(...pts.map((p) => p[1])));
                return (
                  <G key={i}>
                    <Polygon points={line} stroke={stage.bg} strokeWidth={5} fill="none" />
                    <Polygon points={line} stroke={stage.guide} strokeWidth={3} fill="none" />
                    {focus ? (
                      pts.map(([px, py], j) => (
                        <Circle key={j} cx={px} cy={py} r={5} fill={stage.text} stroke={stage.bg} />
                      ))
                    ) : (
                      <>
                        <Circle cx={x} cy={y} r={12} fill={stage.guide} stroke={stage.bg} />
                        <NumberLabel
                          x={x}
                          y={y + 5}
                          fontSize={T.small}
                          fontWeight="bold"
                          textAnchor="middle"
                          fill={stage.bg}
                        >
                          {i + 1}
                        </NumberLabel>
                      </>
                    )}
                  </G>
                );
              })}
            </Svg>
          </>
        )}
      </View>
    </View>
  );
}

// The numbers use the same coordinates as the measured outline.
export function StampLabels({
  quads,
  size,
  main = 0,
}: {
  main?: number;
  quads: Point[][];
  size: { w: number; h: number };
}) {
  return (
    <Svg testID="vi-tri-cac-tem" width={size.w} height={size.h} pointerEvents="none" style={{ position: 'absolute' }}>
      {quads.map((q, i) => {
        if (q.length !== 4) return null;
        const xs = q.map((p) => p[0] * size.w),
          ys = q.map((p) => p[1] * size.h);
        const color = i === main ? stage.guide : stage.marker;
        const x = Math.min(size.w - 13, Math.max(13, (Math.min(...xs) + Math.max(...xs)) / 2));
        const top = Math.min(...ys),
          bottom = Math.max(...ys);
        const y = top >= 27 ? top - 14 : Math.min(size.h - 13, bottom + 14);
        const line = q.map((_, j) => xs[j] + ',' + ys[j]).join(' ');
        return (
          <G key={i}>
            <Polygon points={line} stroke={stage.underlay} strokeWidth={4} fill="none" />
            <Polygon points={line} stroke={color} strokeWidth={2} fill="none" />
            <Circle cx={x} cy={y} r={12} fill={color} stroke={stage.bg} />
            <NumberLabel x={x} y={y + 5} textAnchor="middle" fontWeight="bold" fill={stage.bg} fontSize={T.small}>
              {i + 1}
            </NumberLabel>
          </G>
        );
      })}
    </Svg>
  );
}

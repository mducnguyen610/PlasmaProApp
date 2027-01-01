import { adjustContour } from '@/lib/capture/seedContour';
import { MarkingFrame } from '@/components/capture/MarkingFrame';
import { useZoom } from '@/components/capture/useZoom';
import { ZoomSvg } from '@/components/capture/ZoomSvg';
import { Image } from 'expo-image';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, View, type GestureResponderEvent, type ScrollViewInstance } from 'react-native';
import Svg, { Polygon, Polyline, Circle } from 'react-native-svg';

import { StepPrompt } from '@/components/capture/StepPrompt';
import { useMarkInk } from '@/components/capture/StepMarkers';
import { HoldScroll, LockableScrollView } from '@/components/base/scrollLock';
import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { clamp01, traceOutline, type Point } from '@/lib/images/imageLabel';
import { continues, drawingTouch, isDrawn, TAP_SLOP } from '@/lib/capture/strokeTouch';
import { usePhotoSource } from '@/lib/images/photoFiles';
import type { WoundImage } from '@/lib/types';
import { C as LIGHT, T, radius, space } from '@/theme';

/**
 * Giai đoạn B (CN2 XN-08): khung chỉnh viền vết trên ảnh. Viền là đa giác tọa độ chuẩn hóa 0..1 trên ảnh đã lưu.
 * Bác sĩ kéo từng điểm (hệ responder của View, chạy được cả cảm ứng và chuột trên web); chạm một điểm để chọn rồi xóa, hoặc thêm điểm giữa.
 * Khung giữ đúng tỉ lệ ảnh (lấy từ capture hoặc khi ảnh tải xong) để tọa độ khớp điểm ảnh. Không sửa ảnh gốc, không sửa viền AI.
 */
export function OutlineEditor({
  target,
  image,
  value,
  aiHull,
  onChange,
  readOnly,
  bare,
  before,
  onEditStart,
  below,
  extra,
  mode,
  onMode,
  onReplace,
  region,
  fill,
  undo,
}: {
  target?: Point | null;
  region?: {
    label: string;
    color: string;
    background: ReactNode;
    badges: (w: number, h: number) => ReactNode;
    message: string;
    /** Chạm một điểm khi đang vẽ: tô vùng quanh điểm đó thay cho nét vẽ. */
    onTap?: (p: Point, zoom: number) => void;
    /** Nét hở khi đang thêm vùng: vạch chặn để vùng tô dừng lại. */
    onWall?: (line: Point[]) => void;
    /** Câu nhắc thay cho câu mặc định khi đang thêm vùng. */
    hint?: string;
    /** Tâm phóng khi bấm nút phóng: chỗ vừa chạm hoặc giữa vết. */
    zoomTo?: Point;
    /** Đang thêm vùng mới: vẽ và chạm liên tiếp, thoát bằng nút ở chân màn. */
    adding?: boolean;
  };
  mode?: 'points' | 'free';
  onMode?: (mode?: 'points' | 'free') => void;
  onReplace?: (points: Point[]) => void;
  image: WoundImage | { photoSource: number | { uri: string }; capture: { width: number; height: number } };
  value: Point[];
  aiHull?: Point[];
  onChange?: (pts: Point[]) => void;
  readOnly?: boolean;
  /** Chỉ hiện ảnh và viền, không có dòng chú giải. */
  bare?: boolean;
  /** Gọi trước mỗi thao tác (kéo điểm, thêm, xóa điểm) để màn gọi giữ hình trước đó cho nút Hoàn tác. */
  onEditStart?: () => void;
  /** FR17: hình trước khi sửa (xem lại lịch sử): vẽ viền xám nét đứt, hình sau là viền xanh. */
  before?: Point[] | null;
  /** Phần đặt ngay dưới ảnh (câu nhắc của buồng chụp nền tối), trước các nút thao tác. */
  below?: ReactNode;
  /** Phần đặt sau các nút thao tác. */
  extra?: ReactNode;
  /** Chiếm hết phần giữa màn: ảnh thu cho vừa các nút bên dưới, thiếu chỗ thì cả ảnh và nút cùng cuộn. */
  fill?: boolean;
  /** Hoàn tác, đặt cùng hàng với các nút của khung vẽ. */
  undo?: { disabled: boolean; onPress: () => void };
}) {
  const C = useInk();
  const k = useMarkInk();
  const [ratio, setRatio] = useState(
    image.capture?.width && image.capture?.height ? image.capture.width / image.capture.height : 4 / 3,
  );
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [selection, setSelected] = useState<number | null>(null);
  const [minWarn, setMinWarn] = useState(false);
  const stored = usePhotoSource('photoSource' in image ? undefined : image);
  const source = 'photoSource' in image ? image.photoSource : stored;
  const pts = (arr: Point[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');
  const handle = 48;
  const [dragging, setDragging] = useState<Point | null>(null);
  const selected = selection !== null && selection < value.length ? selection : null;
  const [detail, setDetail] = useState(false);
  const view = useZoom();
  const { zoom, center } = view.view;
  const [draft, setDraft] = useState<Point[]>([]);
  const stroke = useRef<Point[]>([]);
  const start = useRef<Point | null>(null);
  const finger = useRef<string | number | undefined>(undefined);
  const [grabbing, setGrabbing] = useState(false);
  const [correction, setCorrection] = useState<'add' | 'remove' | null>(null);
  const [warning, setWarning] = useState('');
  // Đổi thao tác hoặc có cảnh báo thì đưa câu nhắc về lại chỗ nhìn thấy trên máy nhỏ.
  const panel = useRef<ScrollViewInstance>(null);
  // Màn không cuộn: đo phần nút dưới ảnh rồi thu ảnh cho vừa, để không nút nào bị che. Trong một thao tác giữ số đo lớn nhất, để ảnh không đổi cỡ khi câu nhắc dài ra.
  const [screen, setScreen] = useState(0);
  const phase = `${mode ?? correction ?? ''}${detail}`;
  const [controlsSize, setControlsSize] = useState({ phase: '', height: 0 });
  useLayoutEffect(() => {
    panel.current?.scrollTo({ y: 0, animated: false });
  }, [mode, correction]);
  // Câu nhắc nằm ngay dưới ảnh. Màn quá thấp thì cuộn vừa đủ để thấy cảnh báo.
  const promptEnd = size.h / zoom + space.s + 64;
  useEffect(() => {
    if (warning) panel.current?.scrollTo({ y: Math.max(0, promptEnd - screen), animated: false });
  }, [warning]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = (e: { locationX: number; locationY: number }): Point => [
    clamp01(e.locationX / size.w),
    clamp01(e.locationY / size.h),
  ];
  const point = ({ nativeEvent }: GestureResponderEvent) => at(nativeEvent);
  const reset = () => {
    stroke.current = [];
    setDraft([]);
    setWarning('');
    setSelected(null);
    setMinWarn(false);
  };
  const accept = (points: Point[]) => {
    if (points.length < 3) {
      setWarning('Cần ít nhất 3 điểm để khép viền.');
      return;
    }
    onReplace?.(points);
    setDetail(false);
    reset();
  };
  const cursor = mode === 'free' && !warning ? draft.at(-1) : dragging;
  const lens = Math.min(132, size.w * 0.42, size.h * 0.48);
  const boundary = region ? 'bờ mô' : 'mép vết thương';
  const gesture = correction ?? mode ?? (value.length ? (region ? 'tissue' : 'drag') : undefined);
  const hint =
    mode === 'points'
      ? draft.length >= 3
        ? 'Chạm thêm điểm hoặc chọn “Khép viền”.'
        : `Chạm lần lượt theo ${boundary}`
      : mode === 'free'
        ? (region?.hint ??
          (region?.onTap
            ? 'Chạm vào mô để tô, hoặc di tay khoanh theo bờ.'
            : `Di tay theo ${boundary} rồi khép nét. Dùng hai ngón để phóng và di chuyển.`))
        : !region && !value.length
          ? 'Chọn Vẽ tự do để khoanh bờ.'
          : detail
            ? `Kéo các điểm sát ${boundary}`
            : 'Kiểm tra đường viền hoặc vẽ lại.';

  const controls = (
    <>
      {below && onMode ? below : null}
      {onMode ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <View style={{ flex: 1 }}>
            <StepPrompt
              gesture={warning || region?.message ? undefined : gesture}
              testID={region ? 'cau-nhac-vung-mo' : undefined}
              text={
                warning ||
                region?.message ||
                (correction === 'add'
                  ? 'Chạm ngay ngoài viền để thêm phần còn thiếu.'
                  : correction === 'remove'
                    ? 'Chạm ngay trong viền để loại phần thừa.'
                    : hint)
              }
              tone={warning || region?.message ? 'warn' : 'todo'}
            />
          </View>
        </View>
      ) : (
        below
      )}
      {/* Chưa có viền thì không có gì để quay về: nút "Hủy" ở chân màn đã đủ. */}
      {mode && !region?.adding && !(fill && !region && mode === 'free' && !value.length) ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          <SmallAction
            label={!region && value.length ? 'Giữ viền cũ' : 'Hủy vẽ'}
            onPress={() => {
              reset();
              onMode?.();
            }}
          />
          {mode === 'points' ? (
            <>
              <SmallAction label="Bỏ điểm cuối" disabled={!draft.length} onPress={() => setDraft(draft.slice(0, -1))} />
              <SmallAction label="Khép viền" disabled={draft.length < 3} onPress={() => accept(draft)} />
            </>
          ) : null}
        </View>
      ) : null}
      {!readOnly && (!onMode || detail) && !mode && !correction && value.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {!region && onMode && value.length >= 3 ? (
            <>
              <SmallAction
                label="Mở rộng đường viền"
                onPress={() => {
                  reset();
                  setCorrection('add');
                }}
              />
              <SmallAction
                label="Loại vùng"
                onPress={() => {
                  reset();
                  setCorrection('remove');
                }}
              />
            </>
          ) : null}
          <SmallAction
            testID={region ? 'xoa-diem-vung' : undefined}
            label="Xóa điểm"
            disabled={selected === null}
            onPress={() => {
              if (selected === null) return;
              if (value.length <= 3) {
                setMinWarn(true);
                return;
              }
              onEditStart?.();
              onChange?.(value.filter((_, k) => k !== selected));
              setSelected(null);
            }}
          />
          <SmallAction
            testID={region ? 'them-diem-vung' : undefined}
            label="Thêm điểm"
            onPress={() => {
              // Thêm điểm giữa cạnh sau điểm đang chọn (hoặc cạnh dài nhất) để khoanh sát bờ vết hơn.
              if (value.length < 2) return;
              let at = selected ?? -1;
              if (at < 0) {
                let best = 0;
                value.forEach((p, k) => {
                  const q = value[(k + 1) % value.length];
                  const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
                  if (d > best) {
                    best = d;
                    at = k;
                  }
                });
              }
              onEditStart?.();
              setMinWarn(false);
              const a = value[at],
                b = value[(at + 1) % value.length];
              const mid: Point = [clamp01((a[0] + b[0]) / 2), clamp01((a[1] + b[1]) / 2)];
              onChange?.([...value.slice(0, at + 1), mid, ...value.slice(at + 1)]);
              setSelected(at + 1);
            }}
          />
        </View>
      )}
      {correction ? (
        <SmallAction
          label="Hủy chỉnh vùng"
          onPress={() => {
            setCorrection(null);
            reset();
          }}
        />
      ) : null}
      {onMode && !mode && !correction ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {!!value.length && (
            <SmallAction label={detail ? 'Ẩn điểm' : 'Sửa một đoạn'} onPress={() => setDetail(!detail)} />
          )}
          <SmallAction
            label={value.length ? 'Vẽ lại' : 'Vẽ tự do'}
            onPress={() => {
              reset();
              onMode('free');
            }}
          />
          {undo ? <SmallAction label="Hoàn tác" disabled={undo.disabled} onPress={undo.onPress} /> : null}
        </View>
      ) : null}
      {!readOnly && minWarn ? (
        <Text
          testID="it-nhat-3-diem"
          accessibilityRole="alert"
          style={{ color: C.amber, fontWeight: '700', fontSize: T.small }}
        >
          Vẽ một đường viền khép kín quanh vùng cần đo.
        </Text>
      ) : null}
      {!onMode && !bare ? (
        <Text style={{ color: C.textSoft, fontSize: T.caption }}>
          {before !== undefined
            ? `Viền xám nét đứt: hình trước khi sửa${before && before.length >= 3 ? '' : ', trước đó chưa có viền'}. Viền xanh: hình sau khi sửa`
            : readOnly
              ? 'Viền xanh: vùng vết bác sĩ đã xác nhận'
              : 'Kéo các điểm tròn vào đúng bờ vết. Viền xanh là vùng vết sẽ lưu'}
          {aiHull && aiHull.length >= 3 ? '. Viền cam nét đứt là viền AI gốc, chỉ để đối chiếu.' : '.'}
        </Text>
      ) : null}
      {extra}
    </>
  );

  const content = (
    <View style={{ gap: space.s }}>
      <HoldScroll active={grabbing} />
      <View style={{ alignItems: 'center' }}>
        <MarkingFrame
          ratio={ratio}
          zoom={readOnly ? undefined : view}
          zoomTo={region?.zoomTo}
          zoomID={region ? 'phong-to' : 'phong-to-vien'}
          compact={!!onMode}
          room={fill && screen && controlsSize.height ? screen - controlsSize.height - space.s : undefined}
          locked={mode === 'free' || grabbing}
          hold={!!mode || !!correction}
        >
          <View
            testID={region ? 'khung-vung-mo' : 'khung-vien'}
            onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
            style={{
              width: '100%',
              aspectRatio: ratio,
              borderRadius: radius.m,
              overflow: 'hidden',
              backgroundColor: k.bg,
            }}
          >
            <Image
              draggable={false}
              pointerEvents="none"
              source={source}
              style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
              contentFit="fill"
              onLoad={(e) => {
                if (!image.capture?.width && e.source.width && e.source.height)
                  setRatio(e.source.width / e.source.height);
              }}
            />
            <ZoomSvg view={view.view}>
              {region?.background}
              {mode ? (
                <>
                  {draft.length > 1 ? (
                    <Polyline points={pts(draft)} fill="none" stroke={k.outline} strokeWidth={0.006 / zoom} />
                  ) : null}
                  {mode === 'points' &&
                    draft.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={0.012 / zoom} fill={k.outline} />)}
                </>
              ) : (
                <>
                  {k.lined && aiHull && aiHull.length >= 3 ? (
                    <Polygon points={pts(aiHull)} fill="none" stroke={k.underlay} strokeWidth={0.009} />
                  ) : null}
                  {aiHull && aiHull.length >= 3 && (
                    <Polygon
                      points={pts(aiHull)}
                      fill="none"
                      stroke={k.suggestion}
                      strokeWidth={0.004}
                      strokeDasharray="0.015,0.01"
                    />
                  )}
                  {before && before.length >= 3 && (
                    <Polygon
                      points={pts(before)}
                      fill="none"
                      stroke={C.textSoft}
                      strokeWidth={0.005}
                      strokeDasharray="0.012,0.008"
                    />
                  )}
                  {k.lined && value.length >= 3 ? (
                    <Polygon
                      points={pts(value)}
                      fill="none"
                      stroke={k.underlay}
                      strokeWidth={0.012 / zoom}
                      strokeLinejoin="round"
                    />
                  ) : null}
                  {value.length >= 3 && (
                    <Polygon
                      points={pts(value)}
                      fill={region ? region.color + '55' : k.outline + '33'}
                      stroke={k.outline}
                      strokeWidth={0.006 / zoom}
                      strokeLinejoin="round"
                    />
                  )}
                </>
              )}
            </ZoomSvg>
            {!mode && size.w > 0 ? region?.badges(size.w, size.h) : null}
            {(mode || correction) && size.w > 0 && size.h > 0 ? (
              <View
                testID="ve-vien-moi"
                style={{
                  position: 'absolute',
                  inset: 0,
                  ...(Platform.OS === 'web' && mode === 'free' ? { touchAction: 'none' } : {}),
                }}
                onStartShouldSetResponder={() => true}
                // Nét đã thành hình thì không nhường. Lòng bàn tay chạm thêm không xóa nét, không phóng ảnh.
                onResponderTerminationRequest={() => mode !== 'free' || !isDrawn(stroke.current, size)}
                onResponderTerminate={() => {
                  start.current = null;
                  if (mode !== 'free') return;
                  // Hệ thống ngắt giữa chừng thì giữ phần đã vẽ để vẽ tiếp.
                  if (region || !isDrawn(stroke.current, size)) reset();
                  else setWarning('Nét vẽ bị ngắt. Hãy vẽ tiếp từ điểm cuối.');
                }}
                onResponderGrant={(e) => {
                  start.current = point(e);
                  finger.current = e.nativeEvent.identifier;
                  setWarning('');
                  if (mode === 'free') {
                    const resumed = !region && !!warning && continues(stroke.current, start.current, size);
                    stroke.current = resumed ? [...stroke.current, start.current] : [start.current];
                    setDraft(stroke.current);
                  }
                }}
                onResponderMove={(e) => {
                  if (!start.current) return;
                  const touch = drawingTouch(e.nativeEvent, finger.current);
                  if (!touch) return;
                  const p = at(touch);
                  if (mode === 'points' || correction) {
                    if (Math.hypot((p[0] - start.current[0]) * size.w, (p[1] - start.current[1]) * size.h) > 6)
                      start.current = null;
                    return;
                  }
                  const line = stroke.current,
                    last = line[line.length - 1];
                  if (Math.hypot((p[0] - last[0]) * size.w, (p[1] - last[1]) * size.h) >= 2) {
                    line.push(p);
                    setDraft(line.slice());
                  }
                }}
                onResponderRelease={(e) => {
                  if (!start.current) return;
                  start.current = null;
                  if (correction) {
                    const next = adjustContour(value, point(e), correction, ratio, target);
                    if (!next) {
                      setWarning('Chạm sát mép hơn hoặc kéo điểm để chỉnh.');
                      return;
                    }
                    onEditStart?.();
                    onChange?.(next);
                    setCorrection(null);
                    reset();
                    return;
                  }
                  if (mode === 'free') {
                    const lifted = drawingTouch(e.nativeEvent, finger.current);
                    const last = lifted ? at(lifted) : stroke.current[stroke.current.length - 1],
                      first = stroke.current[0];
                    if (
                      region?.onTap &&
                      [...stroke.current, last].every(
                        (p) => Math.hypot((p[0] - first[0]) * size.w, (p[1] - first[1]) * size.h) <= TAP_SLOP,
                      )
                    ) {
                      reset();
                      region.onTap(first, zoom);
                      return;
                    }
                    const gap = Math.hypot((last[0] - first[0]) * size.w, (last[1] - first[1]) * size.h);
                    if (gap > 36) {
                      const line = [...stroke.current, last];
                      const length = line.reduce(
                        (n, p, i) =>
                          i ? n + Math.hypot((p[0] - line[i - 1][0]) * size.w, (p[1] - line[i - 1][1]) * size.h) : 0,
                        0,
                      );
                      // Nét gần như đi một chiều là vạch chặn. Nét vòng lại mà chưa khép là vẽ hỏng.
                      if (region?.onWall && gap > length * 0.5) {
                        reset();
                        region.onWall(line);
                        return;
                      }
                      stroke.current = [...stroke.current, last];
                      setWarning(
                        region
                          ? 'Nét vẽ chưa khép. Hãy vẽ lại và kết thúc gần điểm đầu.'
                          : 'Nét vẽ chưa khép. Hãy vẽ tiếp từ điểm cuối.',
                      );
                      return;
                    }
                    accept(traceOutline([...stroke.current, last], ratio));
                  } else {
                    const p = point(e);
                    if (
                      draft.length >= 3 &&
                      Math.hypot((p[0] - draft[0][0]) * size.w, (p[1] - draft[0][1]) * size.h) < 8
                    )
                      accept(draft);
                    else setDraft([...draft, p]);
                  }
                }}
              />
            ) : null}
            {!readOnly &&
              (!onMode || detail) &&
              !mode &&
              !correction &&
              size.w > 0 &&
              value.map((p, i) => (
                <DragHandle
                  label={region ? `${region.label}, điểm ${i + 1}` : undefined}
                  key={i}
                  index={i}
                  point={p}
                  size={size}
                  handle={handle}
                  selected={selected === i}
                  onSelect={() => {
                    setGrabbing(true);
                    setSelected(i);
                    setMinWarn(false);
                  }}
                  onDragStart={onEditStart}
                  onDragEnd={() => {
                    setGrabbing(false);
                    setDragging(null);
                  }}
                  onMove={(np) => {
                    setDragging(np);
                    onChange?.(value.map((q, j) => (j === i ? np : q)));
                  }}
                />
              ))}
          </View>
        </MarkingFrame>
        {cursor && size.w > 0 && (
          <View
            testID="kinh-lup"
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 6,
              ...(cursor[0] < center[0] ? { right: 6 } : { left: 6 }),
              width: lens,
              height: lens,
              borderRadius: lens / 2,
              overflow: 'hidden',
              borderWidth: 2,
              borderColor: C.text,
              backgroundColor: k.bg,
            }}
          >
            <Image
              source={source}
              contentFit="fill"
              style={{
                position: 'absolute',
                width: size.w * 2,
                height: size.h * 2,
                left: lens / 2 - 2 - cursor[0] * size.w * 2,
                top: lens / 2 - 2 - cursor[1] * size.h * 2,
              }}
            />
            <Svg width={lens - 4} height={lens - 4} style={{ position: 'absolute', left: 0, top: 0 }}>
              <Polyline
                points={(dragging ? [...value, ...value.slice(0, 1)] : draft.slice(-48))
                  .map(
                    ([x, y]) =>
                      `${lens / 2 - 2 + (x - cursor[0]) * size.w * 2},${lens / 2 - 2 + (y - cursor[1]) * size.h * 2}`,
                  )
                  .join(' ')}
                stroke={k.outline}
                strokeWidth={3}
                fill="none"
              />
              <Circle cx={lens / 2 - 2} cy={lens / 2 - 2} r={6} stroke={C.text} strokeWidth={2} fill="none" />
            </Svg>
          </View>
        )}
      </View>
      {fill ? (
        <View
          onLayout={({ nativeEvent: { layout } }) =>
            setControlsSize((old) => ({
              phase,
              height: old.phase === phase ? Math.max(old.height, layout.height) : layout.height,
            }))
          }
          style={{ gap: space.s }}
        >
          {controls}
        </View>
      ) : (
        controls
      )}
    </View>
  );
  if (!fill) return content;
  return (
    <LockableScrollView
      ref={panel}
      onLayout={(e) => setScreen(e.nativeEvent.layout.height)}
      alwaysBounceVertical={false}
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
    >
      {content}
    </LockableScrollView>
  );
}

/** Điểm kéo của đường viền. Điểm đang chọn to hơn và có vòng viền nổi bật (hình và màu); label đặt tên điểm cho trình đọc màn hình. */
export function DragHandle({
  index,
  point,
  size,
  handle,
  selected,
  onSelect,
  onMove,
  onDragStart,
  onDragEnd,
  label,
  color = LIGHT.primary,
}: {
  index: number;
  point: Point;
  size: { w: number; h: number };
  handle: number;
  selected: boolean;
  onSelect: () => void;
  onDragEnd?: () => void;
  onDragStart?: () => void;
  onMove: (p: Point) => void;
  label?: string;
  color?: string;
}) {
  // Dùng trực tiếp hệ responder của View: ghi vị trí lúc chạm, cộng độ dời theo kích thước khung.
  const start = useRef<{ pt: Point; x: number; y: number; moved?: boolean } | null>(null);
  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={`${label ?? `Điểm viền ${index + 1}`}${selected ? ', đang chọn' : ''}`}
      accessibilityState={{ selected }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      // Chưa kéo thì nhường cho hai ngón phóng ảnh.
      onResponderTerminationRequest={() => !start.current?.moved}
      onResponderGrant={(e) => {
        start.current = { pt: point, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        onSelect();
      }}
      onResponderMove={(e) => {
        const st = start.current;
        if (!st) return;
        if (!st.moved) {
          if (Math.hypot(e.nativeEvent.pageX - st.x, e.nativeEvent.pageY - st.y) < 3) return;
          st.moved = true;
          onDragStart?.();
        }
        onMove([
          clamp01(st.pt[0] + (e.nativeEvent.pageX - st.x) / size.w),
          clamp01(st.pt[1] + (e.nativeEvent.pageY - st.y) / size.h),
        ]);
      }}
      onResponderRelease={() => {
        start.current = null;
        onDragEnd?.();
      }}
      onResponderTerminate={() => {
        start.current = null;
        onDragEnd?.();
      }}
      style={{
        position: 'absolute',
        left: point[0] * size.w - handle / 2,
        top: point[1] * size.h - handle / 2,
        width: handle,
        height: handle,
        alignItems: 'center',
        justifyContent: 'center',
        ...(Platform.OS === 'web' ? { touchAction: 'none' } : {}),
      }}
    >
      {selected ? (
        <View
          style={{
            position: 'absolute',
            width: 34,
            height: 34,
            borderRadius: 17,
            borderWidth: 3,
            borderColor: LIGHT.amber,
            backgroundColor: LIGHT.onPrimary + '33',
          }}
        />
      ) : null}
      <View
        style={{
          width: selected ? 22 : 16,
          height: selected ? 22 : 16,
          borderRadius: radius.m,
          backgroundColor: selected ? LIGHT.amber : color,
          borderWidth: 2,
          borderColor: LIGHT.onPrimary,
        }}
      />
    </View>
  );
}

function SmallAction({
  testID,
  label,
  onPress,
  disabled,
}: {
  testID?: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const C = useInk();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        flexGrow: 1,
        alignItems: 'center',
        minHeight: 48,
        paddingHorizontal: space.s,
        justifyContent: 'center',
        borderRadius: radius.m,
        borderWidth: 1,
        borderColor: C.cardBorder,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text style={{ color: C.primary, fontWeight: '600', fontSize: T.small }}>{label}</Text>
    </Pressable>
  );
}

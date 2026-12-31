import { tissueComposition } from '@/lib/assessment/criteriaAssessment';
import { MarkingFrame } from '@/components/capture/MarkingFrame';
import { TissuePainter, type PaintNotice, type PaintTool } from '@/components/capture/TissuePainter';
import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { LockableScrollView } from '@/components/base/scrollLock';
import { Image } from 'expo-image';
import { useMemo, useEffect, useImperativeHandle, useRef, useState, type ReactElement, type Ref } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';

import { OutlineEditor } from '@/components/images/OutlineEditor';
import { useInk, useSurface } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { pointInPolygon } from '@/lib/capture/captureSteps';
import { traceOutline, type Point } from '@/lib/images/imageLabel';
import { cutRegion, eraseRegions, placeRegion, restOf } from '@/lib/measure/tissueGeometry';
import {
  centroid,
  inRegion,
  labelPoint,
  newRegionId,
  polygonProblem,
  REGION_CHOICES,
  regionArea,
  regionPath,
  TISSUE_COLOR,
  TISSUE_LABEL,
  type RegionTissue,
  type TissueRegion,
} from '@/lib/measure/tissueRegions';
import { cropPixels } from '@/lib/capture/analyzeImage';
import { fillCrop, fillDetail, fillTissue, type Crop, type Pixels } from '@/lib/capture/tissueFill';
import { C as LIGHT, stage, T, radius, space } from '@/theme';

const pts = (arr: Point[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

const edge = '#F5EADB';
const ink = (t: RegionTissue) => (t === 'granulation' || t === 'necrotic' ? stage.text : LIGHT.text);
/** paint: tô và tẩy trên ảnh. edit: đang sửa một vùng mở từ menu. */
export type TissuePhase = 'paint' | 'edit';
export interface TissueEditorControl {
  finish: () => void;
  remove: () => void;
  changeType: () => void;
  edit: (id: string) => void;
  discard: () => void;
  undo: () => void;
  redo: () => void;
  back: () => boolean;
  draft: () => TissueRegion | null;
}

/** Nhãn vùng mô của một ảnh. Tô và tẩy lưu vào nháp ngay; sửa một vùng đã có vẫn cần xác nhận. */
export function TissueRegionEditor({
  source,
  width,
  height,
  outline,
  value: saved,
  onChange,
  readOnly,
  fill,
  onPhase,
  control,
  initial,
}: {
  source: { uri: string } | number;
  width: number;
  height: number;
  outline?: Point[] | null;
  value: TissueRegion[];
  onChange?: (next: TissueRegion[]) => void;
  readOnly?: boolean;
  /** Chiếm hết phần giữa màn và tự lo vùng cuộn: màn chứa không cuộn. */
  fill?: boolean;
  /** Báo trạng thái để màn đặt tiêu đề và nút ở chân màn. */
  onPhase?: (
    phase: TissuePhase,
    tissue: RegionTissue | null,
    index: number,
    history: { undo: boolean; redo: boolean },
  ) => void;
  control?: Ref<TissueEditorControl>;
  initial?: TissueRegion | null;
}) {
  const composition = useMemo(
    () => (!readOnly && outline ? tissueComposition(outline, saved) : null),
    [readOnly, outline, saved],
  );
  const rest = useMemo(
    () => (!readOnly && outline && saved.length ? restOf(outline, saved) : []),
    [readOnly, outline, saved],
  );
  const ratio = width && height ? width / height : 4 / 3;
  const C = useInk();
  const onStage = useSurface() === 'stage';
  const [box, setBox] = useState(0);
  const [screen, setScreen] = useState(0);
  const [mode, setMode] = useState<'points' | 'free' | undefined>(
    initial && !initial.polygon.length ? 'free' : undefined,
  );
  const { height: screenHeight } = useWindowDimensions();
  const compact = screenHeight < 700;
  const [working, setWorking] = useState<TissueRegion | null>(initial?.polygon.length ? initial : null);
  const [changing, setChanging] = useState(false);
  const [tool, setTool] = useState<PaintTool>(null);
  const [history, setHistory] = useState<TissueRegion[]>([]);
  const [undoRegions, setUndoRegions] = useState<TissueRegion[][]>([]);
  const [redoRegions, setRedoRegions] = useState<TissueRegion[][]>([]);
  /** Vùng vừa chạm bằng Tẩy, để đề nghị xóa cả vùng. */
  const [offer, setOffer] = useState<string | null>(null);
  const commitRegions = (regions: TissueRegion[]) => {
    setUndoRegions((stack) => [...stack.slice(-19), saved]);
    setRedoRegions([]);
    setOffer(null);
    onChange?.(regions);
  };
  const [future, setFuture] = useState<TissueRegion[]>([]);
  const [note, setNote] = useState('');
  /** Vạch chặn chỉ dùng trong lúc tô, không lưu cùng nhãn. */
  const [walls, setWalls] = useState<Point[][]>([]);
  /** Lần chạm vừa rồi và danh sách vùng trước đó, để tô lại khi bác sĩ thêm vạch chặn. */
  const [lastTap, setLastTap] = useState<{
    tap: Point;
    zoom: number;
    before: TissueRegion[];
    tissue: RegionTissue;
  } | null>(null);
  const sel = working;
  const selected = sel?.id;
  const index = saved.findIndex((r) => r.id === selected);
  const phase: TissuePhase = sel ? 'edit' : 'paint';
  const value = !sel ? saved : index < 0 ? [...saved, sel] : saved.map((r) => (r.id === selected ? sel : r));
  const number = index < 0 ? saved.length + 1 : index + 1;
  const name = (r: TissueRegion) => `Vùng ${value.indexOf(r) + 1} · ${TISSUE_LABEL[r.tissue]}`;
  const brush = tool && tool !== 'erase' ? tool : null;
  const canUndo = !sel && undoRegions.length > 0,
    canRedo = !sel && redoRegions.length > 0;
  useEffect(() => {
    onPhase?.(phase, sel?.tissue ?? brush, number, { undo: canUndo, redo: canRedo });
  }, [phase, sel?.tissue, brush, number, canUndo, canRedo]); // eslint-disable-line react-hooks/exhaustive-deps

  const clearPaint = () => {
    setWalls([]);
    setLastTap(null);
    setNote('');
    setOffer(null);
  };
  const edit = (r: TissueRegion | null) => {
    clearPaint();
    setWorking(r);
    setChanging(false);
    setHistory([]);
    setFuture([]);
    setMode(undefined);
  };
  const totalOf = (rs: TissueRegion[], t: RegionTissue) =>
    rs.reduce((n, r) => (r.tissue === t ? n + regionArea(r) : n), 0);
  /** Ghi vùng vừa tạo vào nháp: cắt loại mô khác rồi nối cùng loại. from: danh sách vùng làm gốc. */
  const append = (tissue: RegionTissue, polygon: Point[], how: 'draw' | 'tap', over?: string[], from = saved) => {
    const next = placeRegion(from, { id: newRegionId(from), tissue, polygon, source: how }, ratio, over);
    if (!next) {
      setNote('Vùng quá nhỏ. Phần này tính vào mô xung quanh.');
      return false;
    }
    const before = totalOf(from, tissue),
      count = (rs: TissueRegion[]) => rs.filter((r) => r.tissue === tissue).length;
    if (
      from === saved &&
      count(next) === count(saved) &&
      totalOf(next, tissue) - before < regionArea({ polygon }) * 0.02
    ) {
      setNote('Phần này đã được tô.');
      return false;
    }
    const lost = from.filter((r) => r.tissue !== tissue && !next.some((q) => q.id === r.id));
    commitRegions(next);
    setNote(
      lost.length ? `Đã phủ hết vùng ${lost.map((r) => TISSUE_LABEL[r.tissue]).join(', ')}. Hoàn tác để giữ lại.` : '',
    );
    return true;
  };
  const pixels = useRef<{ key: string; data: Promise<Pixels> } | null>(null);
  const filling = useRef(false);
  const fillAt = async (tap: Point, zoom: number, lines = walls, from?: TissueRegion[]) => {
    if (!brush || filling.current) return;
    if (!outline || outline.length < 3 || typeof source === 'number') {
      setNote('Chưa có viền vết để tô bằng chạm. Khoanh để tô.');
      return;
    }
    if (!pointInPolygon(tap, outline)) {
      setNote('Chạm bên trong viền vết thương.');
      return;
    }
    filling.current = true;
    try {
      const crop = fillCrop(outline),
        { side } = fillDetail(zoom),
        key = source.uri + side + JSON.stringify(crop);
      if (pixels.current?.key !== key)
        pixels.current = { key, data: cropPixels({ uri: source.uri, width, height }, crop, side) };
      const data = await pixels.current.data;
      applyFill.current(tap, zoom, crop, data, lines, from);
    } catch {
      pixels.current = null;
      setNote('Chưa đọc được ảnh. Khoanh để tô.');
    } finally {
      filling.current = false;
    }
  };
  const push = () => {
    if (sel) setHistory((hs) => [...hs.slice(-39), sel]);
    setFuture([]);
    setNote('');
  };
  // Đọc ảnh lần đầu mất một lúc. Lấy danh sách vùng mới nhất khi đọc xong để không mất nét vẽ vừa thêm.
  const applyFill = useRef<
    (tap: Point, zoom: number, crop: Crop, data: Pixels, lines: Point[][], from?: TissueRegion[]) => void
  >(() => undefined);
  useEffect(() => {
    applyFill.current = (tap, zoom, crop, data, lines, from = saved) => {
      if (!brush || sel || !outline) return;
      const others = from.filter((r) => r.tissue !== brush);
      // Chạm vào trong vùng của loại mô khác: tách phần cùng màu quanh điểm chạm khỏi vùng đó.
      const under = others.find((r) => inRegion(tap, r));
      const polygon = fillTissue(
        data,
        crop,
        tap,
        outline,
        others.filter((r) => r !== under).map((r) => [r.polygon, ...(r.holes ?? [])]),
        lines,
        fillDetail(zoom).limit,
      );
      if (!polygon) {
        setNote(
          zoom < 2
            ? 'Chưa tách được vùng ở điểm này. Phóng to hoặc khoanh.'
            : 'Chưa tách được vùng ở điểm này. Khoanh để tô.',
        );
        return;
      }
      if (under && regionArea({ polygon }) > 0.6 * regionArea(under)) {
        setNote(`Màu ở đây giống ${TISSUE_LABEL[under.tissue]}. Khoanh phần cần tách.`);
        return;
      }
      if (
        from !== saved &&
        Math.abs(
          totalOf(
            placeRegion(from, { id: newRegionId(from), tissue: brush, polygon }, ratio, under ? [under.id] : []) ?? [],
            brush,
          ) - totalOf(saved, brush),
        ) <
          regionArea({ polygon }) * 0.03
      ) {
        setNote('Vạch chưa chặn kín. Vạch dài hơn, qua hết chỗ hai mô giáp nhau.');
        return;
      }
      if (append(brush, polygon, 'tap', under ? [under.id] : [], from))
        setLastTap({ tap, zoom, before: from, tissue: brush });
    };
  });
  const addWall = (line: Point[]) => {
    const lines = [...walls, line];
    setWalls(lines);
    setNote('');
    // Vừa chạm mà tô lan thì tô lại từ đúng điểm đó, dừng ở vạch.
    if (lastTap && lastTap.tissue === brush) void fillAt(lastTap.tap, lastTap.zoom, lines, lastTap.before);
  };
  const fillRest = () => {
    if (!brush) return;
    let next = saved;
    for (const r of rest)
      next = placeRegion(next, { id: newRegionId(next), tissue: brush, source: 'rest', ...r }, ratio, []) ?? next;
    commitRegions(next);
    setNote('');
    setLastTap(null);
  };
  const pickTool = (t: PaintTool) => {
    // Đổi màu mô thì giữ vạch chặn để tô phía bên kia. Chuyển sang Tẩy thì bỏ vạch.
    if (t !== tool) {
      setNote('');
      setOffer(null);
      setLastTap(null);
      if (t === 'erase') setWalls([]);
    }
    setTool(t);
  };
  const tapAt = (p: Point, zoom: number) => {
    setNote('');
    setOffer(null);
    if (!tool) {
      setNote('Chọn loại mô trước.');
      return;
    }
    if (brush) void fillAt(p, zoom);
  };
  const stroke = (line: Point[], size: { w: number; h: number }) => {
    if (!brush) {
      setNote('Chọn loại mô trước.');
      return;
    }
    const first = line[0],
      last = line[line.length - 1];
    const span = (a: Point, b: Point) => Math.hypot((b[0] - a[0]) * size.w, (b[1] - a[1]) * size.h);
    if (span(first, last) > 36) {
      const length = line.reduce((n, p, i) => (i ? n + span(line[i - 1], p) : 0), 0);
      // Nét gần như đi một chiều là vạch chặn. Nét vòng lại mà chưa khép là vẽ hỏng.
      if (outline && span(first, last) > length * 0.5) {
        addWall(line);
        return;
      }
      setNote('Nét vẽ chưa khép. Hãy vẽ lại và kết thúc gần điểm đầu.');
      return;
    }
    const polygon = traceOutline(line, ratio);
    if (polygon.length < 3) {
      setNote('Vùng quá nhỏ. Phần này tính vào mô xung quanh.');
      return;
    }
    setNote('');
    setLastTap(null);
    append(brush, polygon, 'draw');
  };
  const erase = (line: Point[], rx: number, ry: number) => {
    const next = eraseRegions(saved, line, rx, ry);
    const changed = next.length !== saved.length || next.some((r, i) => r !== saved[i]);
    const hit = line.length === 1 ? saved.find((r) => inRegion(line[0], r))?.id : undefined;
    setNote('');
    setWalls([]);
    setLastTap(null);
    if (changed) commitRegions(next);
    setOffer(hit && next.some((r) => r.id === hit) ? hit : null);
  };
  const finish = () => {
    if (!sel || mode) return;
    if (changing) {
      setChanging(false);
      return;
    }
    const pr = polygonProblem(sel.polygon);
    if (pr) {
      setNote(pr);
      return;
    }
    const old = saved[index],
      same =
        old &&
        old.tissue === sel.tissue &&
        JSON.stringify([old.polygon, old.holes]) === JSON.stringify([sel.polygon, sel.holes]);
    if (same || index < 0) {
      commitRegions(value);
      edit(null);
      return;
    }
    const cut = cutRegion(saved, sel);
    if (!cut.next.length) {
      setNote('Vùng quá nhỏ sau khi trừ các vùng khác.');
      return;
    }
    commitRegions(cut.saved.flatMap((r) => (r.id === sel.id ? cut.next : [r])));
    edit(null);
  };
  const remove = () => {
    if (index >= 0) commitRegions(saved.filter((r) => r.id !== selected));
    edit(null);
  };
  const travelRegions = (undo: boolean) => {
    const stack = undo ? undoRegions : redoRegions;
    if (!stack.length) return;
    (undo ? setUndoRegions : setRedoRegions)(stack.slice(0, -1));
    (undo ? setRedoRegions : setUndoRegions)((s) => [...s, saved]);
    clearPaint();
    onChange?.(stack[stack.length - 1]);
  };
  useImperativeHandle(control, () => ({
    finish,
    remove,
    changeType: () => setChanging(true),
    draft: () => working,
    edit: (id) => edit(saved.find((r) => r.id === id) ?? null),
    discard: () => edit(null),
    undo: () => travelRegions(true),
    redo: () => travelRegions(false),
    back: () => {
      if (!sel) return false;
      if (mode) {
        setMode(undefined);
        return true;
      }
      if (changing) {
        setChanging(false);
        return true;
      }
      const old = saved[index];
      if (old && JSON.stringify(old) === JSON.stringify(sel)) {
        edit(null);
        return true;
      }
      return false;
    },
  }));
  const travel = (undo: boolean) => {
    const stack = undo ? history : future;
    if (!sel || !stack.length) return;
    (undo ? setHistory : setFuture)(stack.slice(0, -1));
    (undo ? setFuture : setHistory)((s) => [...s, sel]);
    setWorking(stack[stack.length - 1]);
    setNote('');
  };
  const badges = (w: number, h: number) =>
    value.map((r, i) => {
      const [cx, cy] = labelPoint(r);
      const on = r.id === selected;
      return (
        <View
          key={r.id}
          pointerEvents="none"
          testID={on ? 'ten-vung-dang-chon' : `nhan-vung-${r.id}`}
          style={{
            position: 'absolute',
            left: cx * w - 12,
            top: cy * h - 12,
            minWidth: 24,
            height: 24,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: TISSUE_COLOR[r.tissue],
            borderWidth: 1.5,
            borderColor: edge,
          }}
        >
          <Text style={{ color: ink(r.tissue), fontSize: T.caption, fontWeight: '700' }}>{i + 1}</Text>
        </View>
      );
    });

  const scroll = (content: ReactElement) =>
    fill ? (
      <LockableScrollView
        onLayout={(e) => setScreen(e.nativeEvent.layout.height)}
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        // Ảnh tràn sát hai mép màn nên vùng cuộn cũng phải rộng tới đó, nếu không sẽ cắt ảnh.
        style={{ flex: 1, marginHorizontal: -space.l }}
        contentContainerStyle={{ paddingHorizontal: space.l }}
      >
        {content}
      </LockableScrollView>
    ) : (
      content
    );

  // Khoanh mô dùng cùng công cụ với đường viền toàn vết. Các vùng khác chỉ để đối chiếu.
  if (!readOnly && sel && !changing) {
    const replace = (polygon: Point[]) => {
      push();
      setWorking({ ...sel, polygon, holes: undefined, source: 'draw', edited: undefined });
      setMode(undefined);
    };
    return scroll(
      <View style={{ gap: space.s }}>
        <OutlineEditor
          key={sel.id}
          image={{ photoSource: source, capture: { width, height } }}
          value={sel.polygon}
          mode={mode}
          onMode={(next) => {
            setMode(next);
            setNote('');
          }}
          onEditStart={push}
          onChange={(polygon) => {
            setNote('');
            setWorking({ ...sel, polygon, edited: true });
          }}
          onReplace={replace}
          below={
            compact ? null : (
              <Text style={{ textAlign: 'center', color: C.text, fontWeight: '700', fontSize: T.titleM }}>
                {TISSUE_LABEL[sel.tissue]}
              </Text>
            )
          }
          region={{
            label: name(sel),
            color: TISSUE_COLOR[sel.tissue],
            message: note,
            background: (
              <>
                {outline && outline.length >= 3 ? (
                  <Polygon
                    points={pts(outline)}
                    fill="none"
                    stroke={stage.text}
                    strokeWidth={0.004}
                    strokeDasharray="0.014,0.01"
                  />
                ) : null}
                {saved
                  .filter((r) => r.id !== sel.id)
                  .map((r) => (
                    <Path
                      key={r.id}
                      d={regionPath(r)}
                      fillRule="evenodd"
                      fill={TISSUE_COLOR[r.tissue] + '4D'}
                      stroke={TISSUE_COLOR[r.tissue]}
                      strokeWidth={0.004}
                    />
                  ))}
              </>
            ),
            badges,
          }}
        />
        {!mode && sel.tissue !== 'tissue_unknown' ? (
          <Pressable
            testID="mo-lan"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: !!sel.blend }}
            onPress={() => {
              push();
              setWorking({ ...sel, blend: sel.blend ? undefined : true });
            }}
            style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.s }}
          >
            <AppIcon
              name={sel.blend ? 'checkbox' : 'square-outline'}
              size={24}
              color={sel.blend ? C.primary : C.textSoft}
            />
            <Text style={{ flex: 1, color: C.text, fontSize: T.small }}>Mô lẫn nhau, không có bờ rõ</Text>
          </Pressable>
        ) : null}
        {!mode ? (
          <View testID="cong-cu-vung-mo" style={{ flexDirection: 'row', justifyContent: 'center', gap: space.l }}>
            <IconAct
              testID="hoan-tac-vung"
              icon="capture-undo"
              label="Hoàn tác"
              disabled={!history.length}
              onPress={() => travel(true)}
            />
            <IconAct
              testID="lam-lai-vung"
              icon="capture-redo"
              label="Làm lại"
              disabled={!future.length}
              onPress={() => travel(false)}
            />
          </View>
        ) : null}
      </View>,
    );
  }

  const w = box,
    h = w / ratio;
  const frame = (
    <MarkingFrame ratio={ratio}>
      <View onLayout={(e) => setBox(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
        {box > 0 ? (
          <View
            testID="khung-vung-mo"
            accessibilityLabel="Ảnh gán vùng mô"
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
              source={source}
              style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}
              contentFit="fill"
              accessibilityLabel="Ảnh vết thương"
            />
            <Svg
              pointerEvents="none"
              width={w}
              height={h}
              style={{ position: 'absolute', left: 0, top: 0 }}
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
            >
              {outline && outline.length >= 3 ? (
                <Polygon
                  points={pts(outline)}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth={0.004}
                  strokeDasharray="0.014,0.01"
                />
              ) : null}
              {onStage
                ? value.map((r) => (
                    <Path
                      key={`lot-${r.id}`}
                      d={regionPath(r)}
                      fill="none"
                      stroke={edge}
                      strokeWidth={r.id === selected ? 0.014 : 0.009}
                      strokeLinejoin="round"
                    />
                  ))
                : null}
              {value.map((r) => {
                const on = r.id === selected;
                return (
                  <Path
                    key={r.id}
                    d={regionPath(r)}
                    fillRule="evenodd"
                    fill={TISSUE_COLOR[r.tissue] + (on ? '80' : '4D')}
                    stroke={on ? edge : TISSUE_COLOR[r.tissue]}
                    strokeWidth={on ? 0.008 : 0.004}
                    strokeLinejoin="round"
                  />
                );
              })}
            </Svg>
            {badges(w, h)}
          </View>
        ) : null}
      </View>
    </MarkingFrame>
  );

  if (readOnly)
    return (
      <View style={{ gap: space.s }}>
        {frame}
        <Legend regions={value} outline={!!outline && outline.length >= 3} />
      </View>
    );

  if (changing && sel)
    return scroll(
      <View style={{ gap: space.m }}>
        <Text testID="chon-mot-loai-mo" style={{ color: C.text, fontWeight: '700' }}>
          Đổi loại mô
        </Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Loại mô"
          style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.m }}
        >
          {REGION_CHOICES.map((t) => {
            const on = sel.tissue === t.code;
            return (
              <Pressable
                key={t.code}
                testID={`doi-mo-${t.code}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t.label}
                onPress={() => {
                  if (!on) {
                    push();
                    setWorking({ ...sel, tissue: t.code });
                  }
                  setChanging(false);
                }}
                style={{
                  width: '48.5%',
                  minHeight: 48,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.s,
                  paddingHorizontal: space.s,
                  borderRadius: radius.card,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? C.primary : C.border,
                }}
              >
                <View
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 9,
                    backgroundColor: TISSUE_COLOR[t.code],
                    borderWidth: 1,
                    borderColor: edge,
                  }}
                />
                <Text style={{ flex: 1, color: C.text, fontWeight: on ? '700' : '500', fontSize: T.small }}>
                  {t.label}
                </Text>
                {on ? <AppIcon name="checkmark" size={20} color={C.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>,
    );

  const remaining = composition ? Math.round(100 - composition.coverage) : 0;
  const offered = saved.find((r) => r.id === offer);
  const notice: PaintNotice | null = note
    ? { text: note, warn: true }
    : offered
      ? {
          text: `Xóa cả vùng ${TISSUE_LABEL[offered.tissue]}`,
          action: { testID: 'xoa-ca-vung', onPress: () => commitRegions(saved.filter((r) => r.id !== offered.id)) },
        }
      : brush && rest.length && remaining >= 1
        ? { text: `Tô nốt ${remaining}%`, action: { testID: 'to-phan-con-lai', onPress: fillRest } }
        : {
            text:
              tool === 'erase'
                ? 'Xoa để tẩy'
                : !tool
                  ? 'Chọn loại mô'
                  : lastTap
                    ? 'Tô lan thì vạch một nét ngang.'
                    : 'Chạm hoặc khoanh để tô',
          };
  return scroll(
    <TissuePainter
      screen={fill ? screen : undefined}
      source={source}
      ratio={ratio}
      outline={outline}
      regions={saved}
      walls={walls}
      tool={tool}
      onTool={pickTool}
      notice={notice}
      shares={composition?.pct ?? null}
      zoomTo={lastTap?.tap ?? (outline?.length ? centroid(outline) : undefined)}
      onTap={tapAt}
      onStroke={stroke}
      onErase={erase}
    />,
  );
}

/**
 * Chú giải ngắn: mỗi loại mô có trên ảnh một chấm màu và tên; đường viền toàn vết (nét đứt) phân biệt bằng hình.
 * Chưa có vùng nào thì chỉ hiện chú giải đường viền (nếu có).
 */
function Legend({ regions, outline }: { regions: TissueRegion[]; outline: boolean }) {
  const C = useInk();
  const onStage = useSurface() === 'stage';
  const kinds = REGION_CHOICES.filter((t) => regions.some((r) => r.tissue === t.code));
  if (!kinds.length && !outline) return null;
  return (
    <View
      testID="chu-giai-vung-mo"
      style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.l, rowGap: space.s }}
    >
      {kinds.map((t) => (
        <View
          key={t.code}
          testID={`chu-giai-${t.code}`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}
        >
          <View
            style={{
              width: 14,
              height: 14,
              borderRadius: 7,
              backgroundColor: TISSUE_COLOR[t.code],
              borderWidth: onStage ? 1 : 0,
              borderColor: stage.textSoft,
            }}
          />
          <Text style={{ color: C.textBody, fontSize: T.small }}>{t.label}</Text>
        </View>
      ))}
      {outline ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <View style={{ width: 20, height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: C.textSoft }} />
          <Text style={{ color: C.textSoft, fontSize: T.small }}>Viền toàn vết</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Nút biểu tượng vuông 48 (Phóng, Hoàn tác, Làm lại); tên đầy đủ ở nhãn trợ năng. */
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
  const C = useInk();
  const onStage = useSurface() === 'stage';
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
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
            ? C.primarySoft
            : C.surfaceMuted,
        opacity: disabled ? 0.45 : 1,
      })}
    >
      <AppIcon name={icon} size={24} color={onStage ? stage.text : C.primary} />
    </Pressable>
  );
}

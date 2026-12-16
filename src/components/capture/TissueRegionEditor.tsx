import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useImperativeHandle, useState, type Ref } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { DragHint } from '@/components/capture/StepPrompt';
import { DragHandle } from '@/components/OutlineEditor';
import { useInk, useSurface } from '@/components/surface';
import { Text } from '@/components/Text';
import { pointInPolygon } from '@/lib/captureSteps';
import { clamp01, type Point } from '@/lib/imageLabel';
import { centroid, newRegionId, polygonProblem, REGION_TISSUES, starterPolygon, TISSUE_COLOR, TISSUE_LABEL, type RegionTissue, type TissueRegion } from '@/lib/tissueRegions';
import { C as LIGHT, stage, T } from '@/theme';

const OFFSETS: Point[] = [[0, 0], [0.2, 0], [0, 0.2], [0.2, 0.2], [-0.2, 0], [0, -0.2]];
const pts = (arr: Point[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

const edge = '#F5EADB';
const ink = (t: RegionTissue) => t === 'granulation' || t === 'necrotic' ? stage.text : LIGHT.text;
export type TissuePhase = 'pick' | 'edit' | 'done';
export interface TissueEditorControl {
  finish: () => void; add: () => void; remove: () => void; changeType: () => void;
  back: () => boolean; draft: () => TissueRegion | null;
}
export const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Chỉ chuyển vùng đang vẽ vào danh sách khi người dùng xác nhận. */
export function TissueRegionEditor({ source, width, height, outline, value: saved, onChange, near, readOnly, onPhase, control, initial }: {
  source: { uri: string } | number; width: number; height: number; outline?: Point[] | null;
  value: TissueRegion[]; onChange?: (next: TissueRegion[]) => void;
  /** Điểm gợi ý đặt vùng mới (điểm chọn vết). */
  near?: Point | null;
  readOnly?: boolean;
  /** Báo trạng thái và loại mô đang chọn cho vùng mới, để màn đặt nút chính ở chân màn. */
  onPhase?: (phase: TissuePhase, tissue: RegionTissue | null, index: number) => void;
  control?: Ref<TissueEditorControl>;
  initial?: TissueRegion | null;
}) {
  const ratio = width && height ? width / height : 4 / 3;
  const C = useInk();
  const onStage = useSurface() === 'stage';
  const [box, setBox] = useState(0);
  const [zoom, setZoom] = useState<1 | 2 | 3>(1);
  const { height: screenHeight } = useWindowDimensions();
  const compact = screenHeight < 700;
  const [working, setWorking] = useState<TissueRegion | null>(initial ?? null);
  const [picking, setPicking] = useState(false);
  const [changing, setChanging] = useState(false);
  const [tissue, setTissue] = useState<RegionTissue | null>(null);
  const [history, setHistory] = useState<TissueRegion[]>([]);
  const [future, setFuture] = useState<TissueRegion[]>([]);
  const [pointSel, setPointSel] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [dragged, setDragged] = useState(false);
  const sel = working;
  const selected = sel?.id;
  const editing = !!sel;
  const phase: TissuePhase = sel ? 'edit' : picking || !saved.length ? 'pick' : 'done';
  const index = saved.findIndex((r) => r.id === selected);
  const value = !sel ? saved : index < 0 ? [...saved, sel] : saved.map((r) => r.id === selected ? sel : r);
  const number = index < 0 ? saved.length + 1 : index + 1;
  const name = (r: TissueRegion) => `Vùng ${value.indexOf(r) + 1} · ${TISSUE_LABEL[r.tissue]}`;
  const w = box * zoom, h = w / ratio;
  const active = sel?.tissue ?? tissue;
  useEffect(() => { onPhase?.(phase, active, number); }, [phase, active, number]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = (r: TissueRegion | null) => {
    setWorking(r); setChanging(false); setPicking(false); setTissue(null); setNote('');
    setHistory([]); setFuture([]); setPointSel(null); setDragged(false); setZoom(1);
  };
  const push = () => {
    if (sel) setHistory((hs) => [...hs.slice(-39), sel]);
    setFuture([]); setNote('');
  };
  const pickTissue = (t: RegionTissue) => {
    if (!sel) return setTissue(t);
    if (sel.tissue !== t) { push(); setWorking({ ...sel, tissue: t }); }
    setChanging(false);
  };
  const add = () => {
    if (!tissue || sel) return;
    const off = OFFSETS[saved.length % OFFSETS.length];
    const base = near ?? [0.5, 0.5];
    edit({ id: newRegionId(saved), tissue, polygon: starterPolygon(base[0] + off[0], base[1] + off[1], compact ? 0.12 : 0.08) });
  };
  const finish = () => {
    if (!sel) return;
    if (changing) { setChanging(false); return; }
    const pr = polygonProblem(sel.polygon);
    if (pr) { setNote(pr); return; }
    onChange?.(value); edit(null);
  };
  const remove = () => {
    if (index >= 0) onChange?.(saved.filter((r) => r.id !== selected));
    edit(null);
  };
  useImperativeHandle(control, () => ({
    finish, add, remove, changeType: () => setChanging(true), draft: () => working,
    back: () => {
      if (changing) { setChanging(false); return true; }
      if (picking) { edit(null); return true; }
      return false;
    },
  }));
  const travel = (undo: boolean) => {
    const stack = undo ? history : future;
    if (!sel || !stack.length) return;
    (undo ? setHistory : setFuture)(stack.slice(0, -1));
    (undo ? setFuture : setHistory)((s) => [...s, sel]);
    setWorking(stack[stack.length - 1]); setPointSel(null); setNote('');
  };
  const addPoint = () => {
    if (!sel) return;
    const v = sel.polygon;
    let at = pointSel ?? -1;
    if (at < 0) {
      let best = -1;
      v.forEach((p, k) => {
        const q = v[(k + 1) % v.length];
        const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d > best) { best = d; at = k; }
      });
    }
    push();
    const a = v[at], b = v[(at + 1) % v.length];
    const polygon = v.slice();
    polygon.splice(at + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    setWorking({ ...sel, polygon }); setPointSel(at + 1);
  };
  const removePoint = () => {
    if (!sel || pointSel === null || sel.polygon.length <= 3) return;
    push();
    setWorking({ ...sel, polygon: sel.polygon.filter((_, k) => k !== pointSel) });
    setPointSel(null);
  };
  const tapAt = (p: Point) => {
    if (phase !== 'done') return setPointSel(null);
    const hit = [...saved].reverse().find((r) => pointInPolygon(p, r.polygon));
    if (hit) edit(hit);
  };

  const frame = <View onLayout={(e) => setBox(e.nativeEvent.layout.width)} style={{ width: '100%', alignSelf: 'center', maxWidth: readOnly ? undefined : Math.max(164, screenHeight * (compact ? 0.318 : 0.43)) * ratio }}>
    <ScrollView horizontal nestedScrollEnabled scrollEnabled={zoom > 1} showsHorizontalScrollIndicator={zoom > 1} style={{ borderRadius: 12 }}>
      {box > 0 ? <View testID="khung-vung-mo" accessibilityLabel={`Ảnh gán vùng mô, phóng ${zoom} lần`}
        onStartShouldSetResponder={() => !readOnly}
        onResponderRelease={(e) => { if (!w) return; tapAt([clamp01(e.nativeEvent.locationX / w), clamp01(e.nativeEvent.locationY / h)]); }}
        style={{ width: w, height: h, backgroundColor: onStage ? stage.bg : C.photoPlaceholder, borderRadius: 12, overflow: 'hidden' }}>
        <Image source={source} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} contentFit="fill" accessibilityLabel="Ảnh vết thương" />
        <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} viewBox="0 0 1 1" preserveAspectRatio="none">
          {outline && outline.length >= 3 ? <Polygon points={pts(outline)} fill="none" stroke="#FFFFFF" strokeWidth={0.004} strokeDasharray="0.014,0.01" /> : null}
          {onStage ? value.map((r) => <Polygon key={`lot-${r.id}`} points={pts(r.polygon)} fill="none" stroke={edge} strokeWidth={r.id === selected && phase !== 'pick' ? 0.014 : 0.009} strokeLinejoin="round" />) : null}
          {value.map((r) => {
            const on = r.id === selected && phase !== 'pick';
            return <Polygon key={r.id} points={pts(r.polygon)} fill={TISSUE_COLOR[r.tissue] + (on ? '80' : '4D')} stroke={on ? edge : TISSUE_COLOR[r.tissue]} strokeWidth={on ? 0.008 : 0.004} strokeLinejoin="round" />;
          })}
        </Svg>
        {value.map((r, i) => {
          const [cx, cy] = centroid(r.polygon);
          const on = r.id === selected && phase !== 'pick';
          return <View key={r.id} pointerEvents="none" testID={on ? 'ten-vung-dang-chon' : `nhan-vung-${r.id}`}
            style={{ position: 'absolute', left: cx * w - 12, top: cy * h - 12, minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: TISSUE_COLOR[r.tissue], borderWidth: 1.5, borderColor: edge }}>
            <Text style={{ color: ink(r.tissue), fontSize: T.caption, fontWeight: '700' }}>{i + 1}</Text>
          </View>;
        })}
        {!readOnly && editing && sel && w > 0 ? sel.polygon.map((p, i) => (
          <DragHandle key={`${sel.id}-${i}`} index={i} point={p} size={{ w, h }} handle={36} selected={pointSel === i} label={`${name(sel)}, điểm ${i + 1}`}
            onSelect={() => { push(); setPointSel(i); setNote(''); }}
            onMove={(np) => { setDragged(true); setWorking((r) => r && ({ ...r, polygon: r.polygon.map((q, j) => (j === i ? np : q)) })); }} />
        )) : null}
        {!readOnly && editing && sel && !dragged && w > 0 ? <DragHint x={sel.polygon[pointSel ?? 0][0] * w} y={sel.polygon[pointSel ?? 0][1] * h} /> : null}
      </View> : null}
    </ScrollView>
  </View>;

  if (readOnly) return <View style={{ gap: 8 }}>
    {frame}
    <Legend regions={value} outline={!!outline && outline.length >= 3} />
  </View>;

  return <View style={{ gap: compact ? 8 : 16 }}>
    {frame}
    {sel && !changing ? <>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{TISSUE_LABEL[sel.tissue]}</Text>
        <Text testID="cau-nhac-vung-mo" style={{ color: C.textSoft }}>{note || 'Kéo các điểm sát bờ mô'}</Text>
      </View>
      <View testID="cong-cu-vung-mo" style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
        <IconAct testID="phong-to" icon={zoom === 3 ? 'contract-outline' : 'search-outline'} label={zoom === 3 ? 'Thu về 1×' : `Phóng ${zoom + 1}×`} onPress={() => setZoom(zoom === 3 ? 1 : ((zoom + 1) as 2 | 3))} />
        <IconAct testID="hoan-tac-vung" icon="arrow-undo-outline" label="Hoàn tác" disabled={!history.length} onPress={() => travel(true)} />
        <IconAct testID="lam-lai-vung" icon="arrow-redo-outline" label="Làm lại" disabled={!future.length} onPress={() => travel(false)} />
      </View>
      <View testID="thao-tac-vung" style={{ flexDirection: 'row', gap: 12 }}>
        <Act testID="xoa-diem-vung" icon="remove" label="Xóa điểm" disabled={pointSel === null || sel.polygon.length <= 3} onPress={removePoint} />
        <Act testID="them-diem-vung" icon="add" label="Thêm điểm" onPress={addPoint} />
      </View>
    </> : null}
    {!sel && saved.length && !(compact && picking) ? <View testID="danh-sach-vung">
      {saved.map((r, i) => <Pressable key={r.id} testID={`vung-${r.id}`} accessibilityRole="button" accessibilityLabel={`Sửa ${name(r)}`} onPress={() => edit(r)}
        style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: C.border }}>
        <View style={{ minWidth: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: TISSUE_COLOR[r.tissue], borderWidth: 1, borderColor: edge }}>
          <Text style={{ color: ink(r.tissue), fontWeight: '700', fontSize: T.small }}>{i + 1}</Text>
        </View>
        <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{TISSUE_LABEL[r.tissue]}</Text>
        <Text testID={`da-khoanh-${r.id}`} style={{ color: C.green, fontSize: T.small }}>Đã khoanh</Text>
        <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
      </Pressable>)}
    </View> : null}
    {phase === 'done' ? <Act testID="them-vung-khac" icon="add" label="Thêm vùng" onPress={() => setPicking(true)} wide /> : null}
    {phase === 'pick' || changing ? <View style={{ gap: 12 }}>
      <Text testID="chon-mot-loai-mo" style={{ color: C.text, fontWeight: '700' }}>{changing ? 'Đổi loại mô' : 'Chọn một loại mô'}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Loại mô" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
        {REGION_TISSUES.map((t) => {
          const on = active === t.code;
          return <Pressable key={t.code} testID={`loai-mo-${t.code}`} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t.label} onPress={() => pickTissue(t.code)}
            style={{ width: '48.5%', minHeight: compact ? 48 : 62, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, borderRadius: 14, borderWidth: on ? 2 : 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : C.card }}>
            <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: TISSUE_COLOR[t.code], borderWidth: 1, borderColor: edge }} />
            <Text style={{ flex: 1, color: C.text, fontWeight: on ? '700' : '500', fontSize: T.small }}>{t.label}</Text>
            {on ? <Ionicons name="checkmark" size={20} color={C.primary} /> : null}
          </Pressable>;
        })}
      </View>
    </View> : null}
  </View>;
}

/**
 * Chú giải ngắn (15/12/2026): mỗi loại mô có trên ảnh một chấm màu và tên; đường viền toàn vết (nét đứt) phân biệt bằng hình.
 * Chưa có vùng nào thì chỉ hiện chú giải đường viền (nếu có).
 */
function Legend({ regions, outline }: { regions: TissueRegion[]; outline: boolean }) {
  const C = useInk();
  const onStage = useSurface() === 'stage';
  const kinds = REGION_TISSUES.filter((t) => regions.some((r) => r.tissue === t.code));
  if (!kinds.length && !outline) return null;
  return <View testID="chu-giai-vung-mo" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, rowGap: 6 }}>
    {kinds.map((t) => <View key={t.code} testID={`chu-giai-${t.code}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: TISSUE_COLOR[t.code], borderWidth: onStage ? 1 : 0, borderColor: stage.textSoft }} />
      <Text style={{ color: C.textBody, fontSize: T.small }}>{t.label}</Text>
    </View>)}
    {outline ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 20, height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: C.textSoft }} />
      <Text style={{ color: C.textSoft, fontSize: T.small }}>Viền toàn vết</Text>
    </View> : null}
  </View>;
}

/** Nút biểu tượng vuông 48 (Phóng, Hoàn tác, Làm lại); tên đầy đủ ở nhãn trợ năng. */
function IconAct({ label, icon, onPress, disabled, testID }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; disabled?: boolean; testID?: string }) {
  const C = useInk();
  const onStage = useSurface() === 'stage';
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: onStage ? (pressed ? stage.border : stage.surfaceHi) : pressed ? C.primarySoft : C.surfaceMuted, opacity: disabled ? 0.45 : 1 })}>
      <Ionicons name={icon} size={22} color={onStage ? stage.text : C.primary} />
    </Pressable>
  );
}

function Act({ label, icon, onPress, disabled, primary, testID, wide }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; disabled?: boolean; primary?: boolean; testID?: string; wide?: boolean }) {
  const C = useInk();
  const onStage = useSurface() === 'stage';
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={{ flex: wide ? undefined : 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderRadius: wide ? 14 : 10, borderWidth: 1, borderColor: primary ? LIGHT.primary : C.cardBorder, backgroundColor: primary ? LIGHT.primary : onStage ? 'transparent' : C.card, opacity: disabled ? 0.5 : 1 }}>
      <Ionicons name={icon} size={18} color={primary ? C.onPrimary : onStage ? stage.textBody : C.primary} />
      <Text style={{ color: primary ? C.onPrimary : onStage ? stage.text : C.primary, fontWeight: '600', flexShrink: 1, fontSize: wide ? T.body : T.small }}>{label}</Text>
    </Pressable>
  );
}

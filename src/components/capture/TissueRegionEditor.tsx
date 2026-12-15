import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useImperativeHandle, useState, type Ref } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { DragHint, StepPrompt } from '@/components/capture/StepPrompt';
import { DragHandle } from '@/components/OutlineEditor';
import { useInk, useSurface } from '@/components/surface';
import { Text } from '@/components/Text';
import { pointInPolygon } from '@/lib/captureSteps';
import { clamp01, type Point } from '@/lib/imageLabel';
import { centroid, newRegionId, polygonProblem, REGION_TISSUES, starterPolygon, TISSUE_COLOR, TISSUE_LABEL, type RegionTissue, type TissueRegion } from '@/lib/tissueRegions';
import { C as LIGHT, radius, stage, T } from '@/theme';

const OFFSETS: Point[] = [[0, 0], [0.2, 0], [0, 0.2], [0.2, 0.2], [-0.2, 0], [0, -0.2]];
const pts = (arr: Point[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

/** Ba trạng thái của màn Gán vùng mô (mẫu đã duyệt 14/12/2026). */
export type TissuePhase = 'pick' | 'edit' | 'done';
/** Thao tác màn gọi điều khiển từ nút chính ở chân màn. */
export interface TissueEditorControl { finish: () => void; add: () => void }

/** "Mô hạt" → "mô hạt" cho nút "Thêm vùng mô hạt". */
export const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * 09/12/2026: bước "Gán vùng mô". 14/12/2026: tách ba trạng thái theo mẫu "Chọn loại mô → Kéo các điểm → Đã ghi nhận vùng".
 * - pick (tạo vùng mới): câu nhắc "Chọn loại mô cho vùng mới"; chọn trong danh mục mô hiện có; nút chính ở chân màn "Thêm vùng mô hạt"
 *   (màn gọi add qua control); "Tiếp, chưa gán vùng mô" hoặc "Tiếp tục" là nút phụ trong màn (onContinue).
 *   Không có vùng nào đang sửa nên chọn loại mô KHÔNG đổi loại của vùng đã khoanh.
 * - edit (chỉnh vùng): câu nhắc "Kéo các điểm sát bờ mô", ghi rõ "Vùng 1 · Mô hạt". Phóng to, kéo, thêm/xóa điểm, đổi loại mô,
 *   xóa vùng, hoàn tác. Nút chính ở chân màn là "Xong vùng này" (màn gọi finish qua control).
 * - done (khoanh xong): "Đã ghi nhận vùng 1", thu các điểm kéo; "Thêm vùng khác" (nút phụ) thoát chế độ sửa rồi mới cho chọn loại mô;
 *   "Tiếp tục" là nút chính ở chân màn. Hướng dẫn sửa lại: "Chạm vào vùng để sửa" (trên ảnh hoặc trong danh sách).
 * 14/12/2026 (nền tối buồng chụp): câu nhắc đặt ngay dưới ảnh; tên vùng chỉ hiện trên ảnh, không lặp một dòng cùng tên bên dưới.
 * Dấu ✓ chỉ là "đã khoanh xong vùng"; lưu nhãn ảnh và xác nhận cho tập huấn luyện là hai việc khác, xác nhận ở Xem lại.
 * Đa giác vẽ theo tọa độ 0..1 của ảnh gốc nên khớp ảnh ở mọi mức phóng, cỡ màn và khi mở lại. Đường viền toàn vết (nét đứt trắng) chỉ để đối chiếu.
 */
export function TissueRegionEditor({ source, width, height, outline, value, onChange, near, readOnly, onPhase, control, onContinue }: {
  source: { uri: string } | number; width: number; height: number; outline?: Point[] | null;
  value: TissueRegion[]; onChange?: (next: TissueRegion[]) => void;
  /** Điểm gợi ý đặt vùng mới (điểm chọn vết). */
  near?: Point | null;
  readOnly?: boolean;
  /** Báo trạng thái và loại mô đang chọn cho vùng mới, để màn đặt nút chính ở chân màn. */
  onPhase?: (phase: TissuePhase, tissue: RegionTissue) => void;
  control?: Ref<TissueEditorControl>;
  /** Sang bước sau mà không thêm vùng (nút phụ ở trạng thái tạo vùng mới). */
  onContinue?: () => void;
}) {
  const ratio = width && height ? width / height : 4 / 3;
  const C = useInk();
  const onStage = useSurface() === 'stage';
  const [box, setBox] = useState(0);
  const [zoom, setZoom] = useState<1 | 2 | 3>(1);
  // 15/12/2026: mở lại ảnh đã có vùng mô thì ở trạng thái xem và chỉnh ('done', không vùng nào đang chọn), không tự sang tạo vùng mới.
  const [phaseRaw, setPhase] = useState<TissuePhase>(() => (value.length ? 'done' : 'pick'));
  const [selected, setSelected] = useState<string | null>(null);
  const [tissue, setTissue] = useState<RegionTissue>('granulation');
  const [history, setHistory] = useState<TissueRegion[][]>([]);
  const [future, setFuture] = useState<TissueRegion[][]>([]);
  const [pointSel, setPointSel] = useState<number | null>(null);
  // Vùng đã khoanh xong: vùng mở từ nhãn đã lưu tính là đã khoanh xong.
  const [finished, setFinished] = useState<Set<string>>(() => new Set(value.map((r) => r.id)));
  const [dragged, setDragged] = useState(false);
  const [note, setNote] = useState<{ text: string; tone: 'warn' | 'error' } | null>(null);
  const w = box * zoom, h = w / ratio;
  const sel = value.find((r) => r.id === selected) ?? null;
  // Vùng đang sửa bị bỏ (Hoàn tác, Xóa vùng): về xem và chỉnh nếu còn vùng, hết vùng thì tạo vùng mới.
  const phase: TissuePhase = phaseRaw === 'edit' && !sel ? (value.length ? 'done' : 'pick') : phaseRaw === 'done' && !value.length ? 'pick' : phaseRaw;
  const editing = phase === 'edit' && !!sel;
  const num = (r: TissueRegion) => value.indexOf(r) + 1;
  const name = (r: TissueRegion) => `Vùng ${num(r)} · ${TISSUE_LABEL[r.tissue]}`;

  useEffect(() => { onPhase?.(phase, tissue); }, [phase, tissue]); // eslint-disable-line react-hooks/exhaustive-deps

  const push = () => { setHistory((hs) => [...hs.slice(-40), value]); setFuture([]); };
  const change = (next: TissueRegion[]) => onChange?.(next);
  const update = (id: string, f: (r: TissueRegion) => TissueRegion) => change(value.map((r) => (r.id === id ? f(r) : r)));
  const edit = (id: string) => { setSelected(id); setPhase('edit'); setPointSel(null); setNote(null); };

  // Trạng thái tạo vùng: chọn loại mô cho vùng MỚI. Trạng thái sửa: đổi loại mô của vùng đang sửa.
  const pickTissue = (t: RegionTissue) => {
    setNote(null);
    if (editing && sel) { if (sel.tissue !== t) { push(); update(sel.id, (r) => ({ ...r, tissue: t })); } return; }
    setTissue(t);
  };
  const addRegion = () => {
    push();
    const id = newRegionId(value);
    // Vùng mới đặt lệch nhau để không đè lên vùng vừa thêm; bác sĩ kéo điểm vào đúng bờ vùng mô.
    const off = OFFSETS[value.length % OFFSETS.length];
    const base = near ?? [0.4, 0.4];
    change([...value, { id, tissue, polygon: starterPolygon(base[0] + off[0], base[1] + off[1]) }]);
    setFinished((f) => { const n = new Set(f); n.delete(id); return n; });
    edit(id);
  };
  const finish = () => {
    if (!sel) return;
    const pr = polygonProblem(sel.polygon);
    if (pr) { setNote({ text: pr, tone: 'error' }); return; }
    setFinished((f) => new Set(f).add(sel.id));
    setPhase('done'); setPointSel(null); setNote(null);
  };
  useImperativeHandle(control, () => ({ finish, add: addRegion }));
  const addAnother = () => { setSelected(null); setPhase('pick'); setPointSel(null); setNote(null); };
  const removeRegion = () => {
    if (!sel) return;
    push();
    change(value.filter((r) => r.id !== sel.id));
    setSelected(null); setPhase(value.length > 1 ? 'done' : 'pick'); setPointSel(null); setNote(null);
  };
  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory(history.slice(0, -1));
    setFuture((f) => [...f, value]);
    change(prev);
    setNote(null);
  };
  const redo = () => {
    const nxt = future[future.length - 1];
    if (!nxt) return;
    setFuture(future.slice(0, -1));
    setHistory((hs) => [...hs, value]);
    change(nxt);
    setNote(null);
  };
  const addPoint = () => {
    if (!sel) return;
    const v = sel.polygon;
    let at = pointSel ?? -1;
    if (at < 0) { let best = 0; v.forEach((p, k) => { const q = v[(k + 1) % v.length]; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > best) { best = d; at = k; } }); }
    push();
    const a = v[at], b = v[(at + 1) % v.length];
    update(sel.id, (r) => ({ ...r, polygon: [...v.slice(0, at + 1), [clamp01((a[0] + b[0]) / 2), clamp01((a[1] + b[1]) / 2)] as Point, ...v.slice(at + 1)] }));
    setPointSel(at + 1); setNote(null);
  };
  const removePoint = () => {
    if (!sel || pointSel === null) return;
    if (sel.polygon.length <= 3) { setNote({ text: 'Đường bao cần ít nhất 3 điểm', tone: 'warn' }); return; }
    push();
    update(sel.id, (r) => ({ ...r, polygon: r.polygon.filter((_, k) => k !== pointSel) }));
    setPointSel(null); setNote(null);
  };
  const tapAt = (p: Point) => {
    // Chạm vào một vùng (vùng vẽ sau nằm trên) thì mở vùng đó để sửa. Đang sửa mà chạm ra ngoài: giữ vùng đang sửa (tránh mất chế độ sửa do chạm nhầm).
    const hit = [...value].reverse().find((r) => pointInPolygon(p, r.polygon));
    if (hit && hit.id !== selected) edit(hit.id);
    else if (hit && phase === 'done') edit(hit.id);
    else setPointSel(null);
  };

  const prompt = phase === 'edit' ? { text: 'Kéo các điểm sát bờ mô', tone: 'todo' as const }
    : phase === 'done' && sel ? { text: `Đã ghi nhận vùng ${num(sel)}`, tone: 'done' as const }
    : phase === 'done' ? { text: 'Chạm vào vùng để chỉnh sửa', tone: 'todo' as const }
    : { text: 'Chọn loại mô và khoanh vùng', tone: 'todo' as const };
  const showChips = phase === 'pick' || editing;

  const frame = <View onLayout={(e) => setBox(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
    <ScrollView horizontal nestedScrollEnabled scrollEnabled={zoom > 1} showsHorizontalScrollIndicator={zoom > 1} style={{ borderRadius: 12 }}>
      {box > 0 ? <View testID="khung-vung-mo" accessibilityLabel={`Ảnh gán vùng mô, phóng ${zoom} lần`}
        onStartShouldSetResponder={() => !readOnly}
        onResponderRelease={(e) => { if (!w) return; tapAt([clamp01(e.nativeEvent.locationX / w), clamp01(e.nativeEvent.locationY / h)]); }}
        style={{ width: w, height: h, backgroundColor: onStage ? stage.bg : C.photoPlaceholder, borderRadius: 12, overflow: 'hidden' }}>
        <Image source={source} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} contentFit="fill" accessibilityLabel="Ảnh vết thương" />
        <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} viewBox="0 0 1 1" preserveAspectRatio="none">
          {outline && outline.length >= 3 ? <Polygon points={pts(outline)} fill="none" stroke="#FFFFFF" strokeWidth={0.004} strokeDasharray="0.014,0.01" /> : null}
          {onStage ? value.map((r) => <Polygon key={`lot-${r.id}`} points={pts(r.polygon)} fill="none" stroke={stage.underlay} strokeWidth={r.id === selected && phase !== 'pick' ? 0.014 : 0.009} strokeLinejoin="round" />) : null}
          {value.map((r) => {
            const on = r.id === selected && phase !== 'pick';
            return <Polygon key={r.id} points={pts(r.polygon)} fill={TISSUE_COLOR[r.tissue] + (on ? '80' : '4D')} stroke={on ? '#FFFFFF' : TISSUE_COLOR[r.tissue]} strokeWidth={on ? 0.008 : 0.004} strokeLinejoin="round" />;
          })}
        </Svg>
        {value.map((r, i) => {
          const [cx, cy] = centroid(r.polygon);
          const on = r.id === selected && phase !== 'pick';
          // Tên vùng đang thao tác đặt phía trên đỉnh cao nhất của đa giác để không che điểm kéo.
          const topY = Math.min(...r.polygon.map((q) => q[1])) * h;
          const tagW = 132;
          const tagTop = on ? (topY - 42 >= 2 ? topY - 42 : Math.max(...r.polygon.map((q) => q[1])) * h + 20) : cy * h - 11;
          const tagLeft = on ? Math.min(Math.max(cx * w - tagW / 2, 2), w - tagW - 2) : cx * w - 11;
          return <View key={r.id} pointerEvents="none" testID={on ? 'ten-vung-dang-chon' : `nhan-vung-${r.id}`}
            style={{ position: 'absolute', left: tagLeft, top: tagTop, minWidth: on ? tagW : 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? LIGHT.text : TISSUE_COLOR[r.tissue], borderWidth: 1, borderColor: '#FFFFFF' }}>
            <Text style={{ color: '#FFFFFF', fontSize: T.caption, fontWeight: '700' }} numberOfLines={1}>{on ? name(r) : String(i + 1)}</Text>
          </View>;
        })}
        {!readOnly && editing && sel && w > 0 ? sel.polygon.map((p, i) => (
          <DragHandle key={`${sel.id}-${i}`} index={i} point={p} size={{ w, h }} handle={36} selected={pointSel === i} label={`${name(sel)}, điểm ${i + 1}`}
            onSelect={() => { push(); setPointSel(i); setNote(null); }}
            onMove={(np) => { setDragged(true); update(sel.id, (r) => ({ ...r, polygon: r.polygon.map((q, j) => (j === i ? np : q)) })); }} />
        )) : null}
        {!readOnly && editing && sel && !dragged && w > 0 ? <DragHint x={sel.polygon[pointSel ?? 0][0] * w} y={sel.polygon[pointSel ?? 0][1] * h} /> : null}
      </View> : null}
    </ScrollView>
  </View>;

  if (readOnly) return <View style={{ gap: 8 }}>
    {frame}
    <Legend regions={value} outline={!!outline && outline.length >= 3} />
  </View>;

  return (
    <View style={{ gap: 10 }}>
      {/* 14/12/2026: ảnh ở trên, câu nhắc ngay dưới ảnh; ảnh giữ vị trí ổn định ở cả ba trạng thái (điều khiển nằm dưới câu nhắc).
          Tên vùng đang thao tác chỉ hiện trên ảnh (ten-vung-dang-chon), không lặp dòng "Đang khoanh: ..." bên dưới. */}
      {frame}
      <Legend regions={value} outline={!!outline && outline.length >= 3} />
      <StepPrompt testID="cau-nhac-vung-mo" text={prompt.text} tone={prompt.tone} />

      {/* 15/12/2026: Phóng, Hoàn tác, Làm lại là nút biểu tượng ngay dưới câu nhắc (mẫu màn Gán vùng mô). */}
      <View testID="cong-cu-vung-mo" style={{ flexDirection: 'row', justifyContent: 'center', gap: 12 }}>
        <IconAct testID="phong-to" icon={zoom === 3 ? 'contract-outline' : 'search-outline'} label={zoom === 3 ? 'Thu về 1×' : `Phóng ${zoom + 1}×`} onPress={() => setZoom(zoom === 3 ? 1 : ((zoom + 1) as 2 | 3))} />
        <IconAct testID="hoan-tac-vung" icon="arrow-undo-outline" label="Hoàn tác" disabled={history.length === 0} onPress={undo} />
        <IconAct testID="lam-lai-vung" icon="arrow-redo-outline" label="Làm lại" disabled={future.length === 0} onPress={redo} />
      </View>

      {phase === 'done' ? <View testID="da-ghi-nhan-vung" style={{ gap: 8 }}>
        <Act testID="them-vung-khac" icon="add" label="Thêm vùng" onPress={addAnother} wide />
      </View> : null}

      {showChips ? <View style={{ gap: 6 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>{editing && sel ? `Đổi loại mô của vùng ${num(sel)}` : 'Loại mô cho vùng mới'}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={editing ? 'Đổi loại mô' : 'Loại mô cho vùng mới'} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {REGION_TISSUES.map((t) => {
            const on = (editing && sel ? sel.tissue : tissue) === t.code;
            return <Pressable key={t.code} testID={`loai-mo-${t.code}`} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t.label} onPress={() => pickTissue(t.code)}
              style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 22, borderWidth: on ? 2 : 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : C.card }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: TISSUE_COLOR[t.code], borderWidth: onStage ? 1 : 0, borderColor: stage.textSoft }} />
              <Text style={{ color: C.text, fontWeight: on ? '700' : '500', fontSize: T.small }}>{t.label}</Text>
              {on ? <Ionicons name="checkmark" size={16} color={C.primary} /> : null}
            </Pressable>;
          })}
        </View>
      </View> : null}

      {editing ? <View testID="thao-tac-vung" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Act testID="them-diem-vung" icon="git-commit-outline" label="Thêm điểm" onPress={addPoint} />
        <Act testID="xoa-diem-vung" icon="remove-circle-outline" label="Xóa điểm đang chọn" disabled={pointSel === null} onPress={removePoint} />
        <Act testID="xoa-vung" icon="trash-outline" label="Xóa vùng" onPress={removeRegion} />
      </View> : null}
      {phase === 'pick' && onContinue ? <Act testID="tiep-vung-mo" icon="play-skip-forward-outline" label={value.length ? 'Tiếp tục, không thêm vùng' : 'Tiếp, chưa gán vùng mô'} onPress={onContinue} /> : null}
      {note ? <Text testID={note.tone === 'warn' ? 'it-nhat-3-diem' : 'loi-vung'} accessibilityRole="alert" style={{ color: note.tone === 'warn' ? C.amber : C.red, fontWeight: '700', fontSize: T.small }}>{note.text}</Text> : null}

      {value.length ? <View testID="danh-sach-vung" style={{ gap: 4 }}>
        {value.map((r) => {
          const on = r.id === selected && phase !== 'pick';
          const done = finished.has(r.id) && !(on && phase === 'edit');
          return <Pressable key={r.id} testID={`vung-${r.id}`} accessibilityRole="button" accessibilityState={{ selected: on }}
            accessibilityLabel={`${name(r)}. ${done ? 'Đã khoanh xong' : 'Đang khoanh'}. Chạm để sửa`} onPress={() => edit(r.id)}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: radius.s, borderWidth: on ? 2 : 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : C.card }}>
            <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: TISSUE_COLOR[r.tissue], borderWidth: onStage ? 1 : 0, borderColor: stage.textSoft }} />
            <Text style={{ flex: 1, color: C.text, fontWeight: on ? '700' : '500' }}>{name(r)}</Text>
            {done
              ? <View testID={`da-khoanh-${r.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Ionicons name="checkmark-circle" size={16} color={C.green} /><Text style={{ color: C.green, fontSize: T.small, fontWeight: '600' }}>Đã khoanh</Text></View>
              : <Text style={{ color: C.amber, fontSize: T.small, fontWeight: '600' }}>Đang khoanh</Text>}
          </Pressable>;
        })}
      </View> : null}
    </View>
  );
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
      style={{ minHeight: wide ? 52 : 44, flexDirection: 'row', alignItems: 'center', justifyContent: wide ? 'center' : undefined, gap: 6, paddingHorizontal: 12, borderRadius: wide ? 14 : 10, borderWidth: 1, borderColor: primary ? LIGHT.primary : C.cardBorder, backgroundColor: primary ? LIGHT.primary : onStage ? 'transparent' : C.card, opacity: disabled ? 0.5 : 1 }}>
      <Ionicons name={icon} size={18} color={primary ? C.onPrimary : onStage ? stage.textBody : C.primary} />
      <Text style={{ color: primary ? C.onPrimary : onStage ? stage.text : C.primary, fontWeight: '600', fontSize: wide ? T.body : T.small }}>{label}</Text>
    </Pressable>
  );
}

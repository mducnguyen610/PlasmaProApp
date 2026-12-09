import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { DragHandle } from '@/components/OutlineEditor';
import { Text } from '@/components/Text';
import { pointInPolygon } from '@/lib/captureSteps';
import { clamp01, type Point } from '@/lib/imageLabel';
import { centroid, newRegionId, REGION_TISSUES, starterPolygon, TISSUE_COLOR, TISSUE_LABEL, type RegionTissue, type TissueRegion } from '@/lib/tissueRegions';
import { C, radius, T } from '@/theme';

const OFFSETS: Point[] = [[0, 0], [0.2, 0], [0, 0.2], [0.2, 0.2], [-0.2, 0], [0, -0.2]];
const pts = (arr: Point[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

/**
 * 09/12/2026: bước "Gán vùng mô". Bác sĩ chọn loại mô, khoanh một vùng, thêm nhiều vùng (nhiều vùng rời cùng loại được),
 * chạm một vùng để chọn rồi đổi loại, sửa đa giác (kéo, thêm, xóa điểm như OutlineEditor) hoặc xóa vùng; Hoàn tác từng thao tác.
 * Vùng đang chọn tô đậm, có tên loại mô. Phóng to bằng cách vẽ khung lớn hơn trong cuộn ngang: đa giác vẽ theo tọa độ 0..1
 * của ảnh gốc nên luôn khớp ảnh ở mọi mức phóng, cỡ màn và khi mở lại. Đường viền toàn vết (nét đứt trắng) chỉ để đối chiếu.
 */
export function TissueRegionEditor({ source, width, height, outline, value, onChange, near, readOnly }: {
  source: { uri: string } | number; width: number; height: number; outline?: Point[] | null;
  value: TissueRegion[]; onChange?: (next: TissueRegion[]) => void;
  /** Điểm gợi ý đặt vùng mới (điểm chọn vết). */
  near?: Point | null;
  readOnly?: boolean;
}) {
  const ratio = width && height ? width / height : 4 / 3;
  const [box, setBox] = useState(0);
  const [zoom, setZoom] = useState<1 | 2 | 3>(1);
  const [selected, setSelected] = useState<string | null>(value[value.length - 1]?.id ?? null);
  const [tissue, setTissue] = useState<RegionTissue>('granulation');
  const [history, setHistory] = useState<TissueRegion[][]>([]);
  const [pointSel, setPointSel] = useState<number | null>(null);
  const w = box * zoom, h = w / ratio;
  const sel = value.find((r) => r.id === selected) ?? null;

  const push = () => setHistory((hs) => [...hs.slice(-40), value]);
  const change = (next: TissueRegion[]) => onChange?.(next);
  const update = (id: string, f: (r: TissueRegion) => TissueRegion) => change(value.map((r) => (r.id === id ? f(r) : r)));

  const pickTissue = (t: RegionTissue) => {
    setTissue(t);
    if (sel && sel.tissue !== t) { push(); update(sel.id, (r) => ({ ...r, tissue: t })); }
  };
  const addRegion = () => {
    push();
    const id = newRegionId(value);
    // Vùng mới đặt lệch nhau để không đè lên vùng vừa thêm; bác sĩ kéo điểm vào đúng bờ vùng mô.
    const off = OFFSETS[value.length % OFFSETS.length];
    const base = near ?? [0.4, 0.4];
    const c: Point = [base[0] + off[0], base[1] + off[1]];
    change([...value, { id, tissue, polygon: starterPolygon(c[0], c[1]) }]);
    setSelected(id); setPointSel(null);
  };
  const removeRegion = () => {
    if (!sel) return;
    push();
    change(value.filter((r) => r.id !== sel.id));
    setSelected(null); setPointSel(null);
  };
  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory(history.slice(0, -1));
    change(prev);
    if (selected && !prev.some((r) => r.id === selected)) setSelected(prev[prev.length - 1]?.id ?? null);
  };
  const addPoint = () => {
    if (!sel) return;
    const v = sel.polygon;
    let at = pointSel ?? -1;
    if (at < 0) { let best = 0; v.forEach((p, k) => { const q = v[(k + 1) % v.length]; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > best) { best = d; at = k; } }); }
    push();
    const a = v[at], b = v[(at + 1) % v.length];
    update(sel.id, (r) => ({ ...r, polygon: [...v.slice(0, at + 1), [clamp01((a[0] + b[0]) / 2), clamp01((a[1] + b[1]) / 2)] as Point, ...v.slice(at + 1)] }));
    setPointSel(at + 1);
  };
  const removePoint = () => {
    if (!sel || pointSel === null || sel.polygon.length <= 3) return;
    push();
    update(sel.id, (r) => ({ ...r, polygon: r.polygon.filter((_, k) => k !== pointSel) }));
    setPointSel(null);
  };
  const tapAt = (p: Point) => {
    // Chạm vào vùng (vùng vẽ sau nằm trên) thì chọn vùng đó; chạm ra ngoài mọi vùng thì bỏ chọn.
    const hit = [...value].reverse().find((r) => pointInPolygon(p, r.polygon));
    setSelected(hit?.id ?? null); setPointSel(null);
    if (hit) setTissue(hit.tissue);
  };

  const label = (r: TissueRegion) => `Vùng ${value.indexOf(r) + 1} · ${TISSUE_LABEL[r.tissue]}`;

  return (
    <View style={{ gap: 10 }}>
      {!readOnly ? <View style={{ gap: 6 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>{sel ? `Loại mô của vùng ${value.indexOf(sel) + 1}` : 'Loại mô cho vùng mới'}</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {REGION_TISSUES.map((t) => {
            const on = (sel ? sel.tissue : tissue) === t.code;
            return <Pressable key={t.code} testID={`loai-mo-${t.code}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => pickTissue(t.code)}
              style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 22, borderWidth: on ? 2 : 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : C.card }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: TISSUE_COLOR[t.code] }} />
              <Text style={{ color: C.text, fontWeight: on ? '700' : '500', fontSize: T.small }}>{t.label}</Text>
            </Pressable>;
          })}
        </View>
      </View> : null}

      <View onLayout={(e) => setBox(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
        <ScrollView horizontal nestedScrollEnabled scrollEnabled={zoom > 1} showsHorizontalScrollIndicator={zoom > 1} style={{ borderRadius: 12 }}>
          {box > 0 ? <View testID="khung-vung-mo" accessibilityLabel={`Ảnh gán vùng mô, phóng ${zoom} lần`}
            onStartShouldSetResponder={() => !readOnly}
            onResponderRelease={(e) => { if (!w) return; tapAt([clamp01(e.nativeEvent.locationX / w), clamp01(e.nativeEvent.locationY / h)]); }}
            style={{ width: w, height: h, backgroundColor: C.photoPlaceholder, borderRadius: 12, overflow: 'hidden' }}>
            <Image source={source} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} contentFit="fill" accessibilityLabel="Ảnh vết thương" />
            <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} viewBox="0 0 1 1" preserveAspectRatio="none">
              {outline && outline.length >= 3 ? <Polygon points={pts(outline)} fill="none" stroke="#FFFFFF" strokeWidth={0.004} strokeDasharray="0.014,0.01" /> : null}
              {value.map((r) => {
                const on = r.id === selected;
                return <Polygon key={r.id} points={pts(r.polygon)} fill={TISSUE_COLOR[r.tissue] + (on ? '80' : '4D')} stroke={on ? '#FFFFFF' : TISSUE_COLOR[r.tissue]} strokeWidth={on ? 0.008 : 0.004} strokeLinejoin="round" />;
              })}
            </Svg>
            {value.map((r, i) => {
              const [cx, cy] = centroid(r.polygon);
              const on = r.id === selected;
              // Tên vùng đang chọn đặt phía trên đỉnh cao nhất của đa giác để không che điểm kéo.
              const topY = Math.min(...r.polygon.map((q) => q[1])) * h;
              const tagTop = on ? (topY - 40 >= 2 ? topY - 40 : Math.max(...r.polygon.map((q) => q[1])) * h + 18) : cy * h - 11;
              const tagLeft = on ? Math.min(Math.max(cx * w - 52, 2), w - 106) : cx * w - 11;
              return <View key={r.id} pointerEvents="none" testID={on ? 'ten-vung-dang-chon' : `nhan-vung-${r.id}`}
                style={{ position: 'absolute', left: tagLeft, top: tagTop, minWidth: on ? 104 : 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.text : TISSUE_COLOR[r.tissue], borderWidth: 1, borderColor: '#FFFFFF' }}>
                <Text style={{ color: '#FFFFFF', fontSize: T.caption, fontWeight: '700' }} numberOfLines={1}>{on ? TISSUE_LABEL[r.tissue] : String(i + 1)}</Text>
              </View>;
            })}
            {!readOnly && sel && w > 0 ? sel.polygon.map((p, i) => (
              <DragHandle key={`${sel.id}-${i}`} index={i} point={p} size={{ w, h }} handle={36} selected={pointSel === i}
                onSelect={() => { push(); setPointSel(i); }}
                onMove={(np) => update(sel.id, (r) => ({ ...r, polygon: r.polygon.map((q, j) => (j === i ? np : q)) }))} />
            )) : null}
          </View> : null}
        </ScrollView>
      </View>

      {!readOnly ? <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Act testID="them-vung" icon="add-circle-outline" label={`Thêm vùng ${TISSUE_LABEL[tissue]}`} onPress={() => { if (sel) { setSelected(null); } addRegion(); }} primary />
          <Act testID="phong-to" icon="search-outline" label={zoom === 3 ? 'Thu về 1×' : `Phóng ${zoom + 1}×`} onPress={() => setZoom(zoom === 3 ? 1 : ((zoom + 1) as 2 | 3))} />
          <Act testID="hoan-tac-vung" icon="arrow-undo-outline" label="Hoàn tác" disabled={history.length === 0} onPress={undo} />
        </View>
        {sel ? <View testID="thao-tac-vung" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Act testID="them-diem-vung" icon="git-commit-outline" label="Thêm điểm" onPress={addPoint} />
          <Act testID="xoa-diem-vung" icon="remove-circle-outline" label="Xóa điểm đang chọn" disabled={pointSel === null || sel.polygon.length <= 3} onPress={removePoint} />
          <Act testID="xoa-vung" icon="trash-outline" label="Xóa vùng" onPress={removeRegion} />
        </View> : null}
      </> : null}

      {value.length ? <View testID="danh-sach-vung" style={{ gap: 4 }}>
        {value.map((r) => {
          const on = r.id === selected;
          return <Pressable key={r.id} testID={`vung-${r.id}`} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { setSelected(on ? null : r.id); setPointSel(null); setTissue(r.tissue); }}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: radius.s, borderWidth: on ? 2 : 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : C.card }}>
            <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: TISSUE_COLOR[r.tissue] }} />
            <Text style={{ flex: 1, color: C.text, fontWeight: on ? '700' : '500' }}>{label(r)}</Text>
            <Text style={{ color: C.textSoft, fontSize: T.small }}>{`${r.polygon.length} điểm`}</Text>
          </Pressable>;
        })}
      </View> : null}
      <Text style={{ color: C.textSoft, fontSize: T.caption }}>
        {readOnly ? 'Vùng tô màu là vùng mô bác sĩ đã gán; nét đứt trắng là đường viền toàn vết.' : 'Chạm một vùng để chọn, kéo các điểm tròn vào đúng bờ vùng mô. Nét đứt trắng là đường viền toàn vết, chỉ để đối chiếu.'}
      </Text>
    </View>
  );
}

function Act({ label, icon, onPress, disabled, primary, testID }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; disabled?: boolean; primary?: boolean; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: primary ? C.primary : C.cardBorder, backgroundColor: primary ? C.primary : C.card, opacity: disabled ? 0.5 : 1 }}>
      <Ionicons name={icon} size={18} color={primary ? C.onPrimary : C.primary} />
      <Text style={{ color: primary ? C.onPrimary : C.primary, fontWeight: '600', fontSize: T.small }}>{label}</Text>
    </Pressable>
  );
}

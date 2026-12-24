import { tissueComposition } from '@/lib/criteriaAssessment';
import { MarkingFrame } from '@/components/capture/MarkingFrame';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { Image } from 'expo-image';
import { useMemo, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { OutlineEditor } from '@/components/OutlineEditor';
import { useInk, useSurface } from '@/components/surface';
import { Text } from '@/components/Text';
import { pointInPolygon } from '@/lib/captureSteps';
import { clamp01, type Point } from '@/lib/imageLabel';
import { centroid, newRegionId, polygonArea, polygonProblem, REGION_TISSUES, TISSUE_COLOR, TISSUE_LABEL, type RegionTissue, type TissueRegion } from '@/lib/tissueRegions';
import { cropPixels } from '@/lib/capture/analyzeImage';
import { FILL_SIDE, fillCrop, fillTissue, joinRegion, type Crop, type Pixels } from '@/lib/capture/tissueFill';
import { C as LIGHT, primaryActionWeight, stage, T } from '@/theme';


const pts = (arr: Point[]) => arr.map(([x, y]) => `${x},${y}`).join(' ');

const edge = '#F5EADB';
const ink = (t: RegionTissue) => t === 'granulation' || t === 'necrotic' ? stage.text : LIGHT.text;
/** add: đang chạm hoặc vẽ thêm vùng cho loại mô đã chọn. */
export type TissuePhase = 'pick' | 'add' | 'edit' | 'done';
export interface TissueEditorControl {
  finish: () => void; add: () => void; remove: () => void; changeType: () => void;
  back: () => boolean; draft: () => TissueRegion | null;
}
export const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Vùng mới trên buồng chụp vào nháp khi khép nét vẽ. Chỉnh vùng cũ vẫn cần xác nhận. */
export function TissueRegionEditor({ source, width, height, outline, value: saved, onChange, readOnly, onPhase, control, initial, compactTitle }: {
  compactTitle?: boolean;
  source: { uri: string } | number; width: number; height: number; outline?: Point[] | null;
  value: TissueRegion[]; onChange?: (next: TissueRegion[]) => void;
  /** Điểm gợi ý đặt vùng mới (điểm chọn vết). */
  near?: Point | null;
  readOnly?: boolean;
  /** Báo trạng thái và loại mô đang chọn cho vùng mới, để màn đặt nút chính ở chân màn. */
  onPhase?: (phase: TissuePhase, tissue: RegionTissue | null, index: number, drawing: boolean) => void;
  control?: Ref<TissueEditorControl>;
  initial?: TissueRegion | null;
}) {
  const composition = useMemo(() => !readOnly && outline ? tissueComposition(outline, saved) : null, [readOnly, outline, saved]);
  const ratio = width && height ? width / height : 4 / 3;
  const C = useInk();
  const onStage = useSurface() === 'stage';
  const [box, setBox] = useState(0);
  const [mode, setMode] = useState<'points' | 'free' | undefined>(initial && !initial.polygon.length ? 'free' : undefined);
  const { height: screenHeight } = useWindowDimensions();
  const compact = screenHeight < 700;
  const [working, setWorking] = useState<TissueRegion | null>(initial ?? null);
  const [picking, setPicking] = useState(false);
  const [changing, setChanging] = useState(false);
  const [tissue, setTissue] = useState<RegionTissue | null>(null);
  const [history, setHistory] = useState<TissueRegion[]>([]);
  const [undoRegions,setUndoRegions]=useState<TissueRegion[][]>([]);
  const [redoRegions,setRedoRegions]=useState<TissueRegion[][]>([]);
  const commitRegions=(regions:TissueRegion[])=>{
    if(onStage) { setUndoRegions(stack=>[...stack.slice(-19),saved]); setRedoRegions([]); }
    onChange?.(regions);
  };
  const [future, setFuture] = useState<TissueRegion[]>([]);
  const [note, setNote] = useState('');
  const sel = working;
  const selected = sel?.id;
  const index = saved.findIndex((r) => r.id === selected);
  const adding = !!sel && onStage && !!mode && index < 0;
  const phase: TissuePhase = adding ? 'add' : sel ? 'edit' : picking || !saved.length ? 'pick' : 'done';
  const value = !sel ? saved : index < 0 ? [...saved, sel] : saved.map((r) => r.id === selected ? sel : r);
  const number = index < 0 ? saved.length + 1 : index + 1;
  const name = (r: TissueRegion) => `Vùng ${value.indexOf(r) + 1} · ${TISSUE_LABEL[r.tissue]}`;
  const w = box, h = w / ratio;
  const active = sel?.tissue ?? tissue;
  useEffect(() => { onPhase?.(phase, active, number, !!mode); }, [phase, active, number, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = (r: TissueRegion | null) => {
    setWorking(r); setChanging(false); setPicking(false); setTissue(null); setNote('');
    setHistory([]); setFuture([]); setMode(undefined);
  };
  /** Ghi vùng vừa tạo vào nháp, nối với vùng cùng loại mô nếu chạm nhau, rồi cho làm tiếp ngay. */
  const append = (polygon: Point[], source: 'draw' | 'tap') => {
    if (!sel) return;
    const next = joinRegion(saved, { id: sel.id, tissue: sel.tissue, polygon, source }, ratio);
    // Nối vùng làm đường bờ lệch rất ít, nên so diện tích thêm được thay vì so từng điểm.
    const area = (rs: TissueRegion[]) => rs.reduce((n, r) => n + polygonArea(r.polygon), 0);
    if (next.length === saved.length && area(next) - area(saved) < polygonArea(polygon) * 0.02) { setNote('Phần này đã được tô. Chạm chỗ khác hoặc di tay để vẽ.'); return; }
    commitRegions(next); setNote('');
    setWorking({ id: newRegionId(next), tissue: sel.tissue, polygon: [] });
  };
  const pixels = useRef<{ key: string; data: Promise<Pixels> } | null>(null);
  const filling = useRef(false);
  const fillAt = async (tap: Point) => {
    if (!sel || filling.current) return;
    if (!outline || outline.length < 3 || typeof source === 'number') { setNote('Chưa có viền vết để tô bằng chạm. Di tay để vẽ.'); return; }
    if (!pointInPolygon(tap, outline)) { setNote('Chạm bên trong viền vết thương.'); return; }
    filling.current = true;
    try {
      const crop = fillCrop(outline), key = source.uri + JSON.stringify(crop);
      if (pixels.current?.key !== key) pixels.current = { key, data: cropPixels({ uri: source.uri, width, height }, crop, FILL_SIDE) };
      const data = await pixels.current.data;
      applyFill.current(tap, crop, data);
    } catch {
      pixels.current = null;
      setNote('Chưa đọc được ảnh. Di tay để vẽ.');
    } finally { filling.current = false; }
  };
  const push = () => {
    if (sel) setHistory((hs) => [...hs.slice(-39), sel]);
    setFuture([]); setNote('');
  };
  // Đọc ảnh lần đầu mất một lúc. Lấy danh sách vùng mới nhất khi đọc xong để không mất nét vẽ vừa thêm.
  const applyFill = useRef<(tap: Point, crop: Crop, data: Pixels) => void>(() => undefined);
  useEffect(() => {
    applyFill.current = (tap, crop, data) => {
      if (!sel || !mode || !outline) return;
      const others = saved.filter((r) => r.id !== sel.id && r.tissue !== sel.tissue);
      const taken = others.find((r) => pointInPolygon(tap, r.polygon));
      if (taken) { setNote(`Điểm này thuộc ${name(taken)}.`); return; }
      const polygon = fillTissue(data, crop, tap, outline, others.map((r) => r.polygon));
      if (!polygon) setNote('Chưa tách được vùng ở điểm này. Di tay để vẽ.');
      else if (adding) append(polygon, 'tap');
      else { push(); setWorking({ ...sel, polygon, source: 'tap', edited: undefined }); setMode(undefined); }
    };
  });
  const pickTissue = (t: RegionTissue) => {
    if (sel && onStage && mode && !sel.polygon.length) { setWorking({...sel,tissue:t});return; }
    if (!sel && onStage) {
      edit({id:newRegionId(saved),tissue:t,polygon:[]});
      setMode('free');
      return;
    }
    if (!sel) return setTissue(t);
    if (sel.tissue !== t) { push(); setWorking({ ...sel, tissue: t }); }
    setChanging(false);
  };
  const add = () => {
    if (!tissue || sel) return;
    edit({ id: newRegionId(saved), tissue, polygon: [] });
    setMode('free');
  };
  const finish = () => {
    if (!sel || mode) return;
    if (changing) { setChanging(false); return; }
    const pr = polygonProblem(sel.polygon);
    if (pr) { setNote(pr); return; }
    commitRegions(value); edit(null);
  };
  const remove = () => {
    if (index >= 0) commitRegions(saved.filter((r) => r.id !== selected));
    edit(null);
  };
  useImperativeHandle(control, () => ({
    finish, add, remove, changeType: () => setChanging(true), draft: () => working,
    back: () => {
      if (mode) { if(adding) edit(null); else setMode(undefined); return true; }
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
    setWorking(stack[stack.length - 1]); setNote('');
  };
  const tapAt = (p: Point) => {
    if (phase !== 'done') return;
    const hit = [...saved].reverse().find((r) => pointInPolygon(p, r.polygon));
    if (hit) edit(hit);
  };

  const badges = (w: number, h: number) => value.map((r, i) => {
    const [cx, cy] = centroid(r.polygon);
    const on = r.id === selected && phase !== 'pick';
    return <View key={r.id} pointerEvents="none" testID={on ? 'ten-vung-dang-chon' : `nhan-vung-${r.id}`}
      style={{ position: 'absolute', left: cx * w - 12, top: cy * h - 12, minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: TISSUE_COLOR[r.tissue], borderWidth: 1.5, borderColor: edge }}>
      <Text style={{ color: ink(r.tissue), fontSize: T.caption, fontWeight: '700' }}>{i + 1}</Text>
    </View>;
  });

  const undoRow = onStage && (undoRegions.length>0 || redoRegions.length>0) ? <View style={{flexDirection:'row',gap:8}}>
          <IconAct testID="hoan-tac-cac-vung" label="Hoàn tác" icon="capture-undo" disabled={!undoRegions.length} onPress={()=>{
            setRedoRegions([...redoRegions,saved]);onChange?.(undoRegions[undoRegions.length-1]);setUndoRegions(undoRegions.slice(0,-1));
          }}/>
          <IconAct testID="lam-lai-cac-vung" label="Làm lại" icon="capture-redo" disabled={!redoRegions.length} onPress={()=>{
            setUndoRegions([...undoRegions,saved]);onChange?.(redoRegions[redoRegions.length-1]);setRedoRegions(redoRegions.slice(0,-1));
          }}/>
    </View> : null;

  // Khoanh mô dùng cùng công cụ với đường viền toàn vết. Các vùng khác chỉ để đối chiếu.
  if (!readOnly && sel && !changing) {
    const replace = (polygon: Point[]) => {
      if (onStage && index<0) {
        const issue=polygonProblem(polygon);
        if(issue) { setNote(issue); setMode('free'); return; }
        append(polygon, 'draw');
        return;
      }
      push(); setWorking({ ...sel, polygon, source: 'draw', edited: undefined }); setMode(undefined);
    };
    return <View style={{ gap: 8 }}>
      <OutlineEditor key={adding ? 'them' : sel.id} image={{ photoSource: source, capture: { width, height } }} value={sel.polygon}
        mode={mode} onMode={(next) => { setMode(next); setNote(''); }}
        onEditStart={push} onChange={(polygon) => { setNote(''); setWorking({ ...sel, polygon, edited: true }); }} onReplace={replace}
        below={compactTitle ? null : <Text style={{ textAlign: 'center', color: C.text, fontWeight: '700', fontSize: T.titleM }}>{TISSUE_LABEL[sel.tissue]}</Text>}
        region={{
          label: name(sel), color: TISSUE_COLOR[sel.tissue], message: note, adding, onTap: onStage ? (p) => void fillAt(p) : undefined,
          background: <>
            {outline && outline.length >= 3 ? <Polygon points={pts(outline)} fill="none" stroke={stage.text} strokeWidth={0.004} strokeDasharray="0.014,0.01" /> : null}
            {saved.filter((r) => r.id !== sel.id).map((r) => <Polygon key={r.id} points={pts(r.polygon)}
              fill={TISSUE_COLOR[r.tissue] + '4D'} stroke={TISSUE_COLOR[r.tissue]} strokeWidth={0.004} />)}
          </>,
          badges,
        }} />
      {adding && <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
        <Text testID="so-vung-da-co" accessibilityLiveRegion="polite" style={{flex:1,color:C.textSoft,fontSize:T.small}}>{saved.length ? `Đã có ${saved.length} vùng` : 'Chưa có vùng nào'}</Text>
        {undoRow}
      </View>}
      {adding && <View accessibilityRole="radiogroup" accessibilityLabel="Loại mô" style={{flexDirection:'row',flexWrap:'wrap',gap:4}}>
        {REGION_TISSUES.map(t=><Pressable key={t.code} testID={`doi-mo-${t.code}`} accessibilityRole="radio" accessibilityState={{checked:t.code===sel.tissue}}
          onPress={()=>pickTissue(t.code)} style={{minHeight:44,width:'48%',alignItems:'center',flexDirection:'row',gap:6,paddingHorizontal:6,borderWidth:1,borderColor:t.code===sel.tissue?C.primary:C.border,borderRadius:10}}>
          <View style={{width:14,height:14,borderRadius:7,backgroundColor:TISSUE_COLOR[t.code]}}/>
          <Text style={{color:C.text,fontSize:T.small,flex:1}}>{t.label}</Text>
        </Pressable>)}
      </View>}
      {!mode ? <View testID="cong-cu-vung-mo"  style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
        <IconAct testID="hoan-tac-vung" icon="capture-undo" label="Hoàn tác" disabled={!history.length} onPress={() => travel(true)} />
        <IconAct testID="lam-lai-vung" icon="capture-redo" label="Làm lại" disabled={!future.length} onPress={() => travel(false)} />
      </View> : null}
    </View>;
  }

  const frame = <MarkingFrame ratio={ratio} compact={onStage && compact && !readOnly}>
    <View onLayout={(e) => setBox(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
      {box > 0 ? <View testID="khung-vung-mo" accessibilityLabel={`Ảnh gán vùng mô, phóng 1 lần`}
        onStartShouldSetResponder={() => !readOnly}
        onResponderRelease={(e) => { if (!w) return; tapAt([clamp01(e.nativeEvent.locationX / w), clamp01(e.nativeEvent.locationY / h)]); }}
        style={{ width: w, height: h, backgroundColor: onStage ? stage.bg : C.photoPlaceholder, borderRadius: 12, overflow: 'hidden' }}>
        <Image draggable={false} pointerEvents="none" source={source} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} contentFit="fill" accessibilityLabel="Ảnh vết thương" />
        <Svg pointerEvents="none" width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} viewBox="0 0 1 1" preserveAspectRatio="none">
          {outline && outline.length >= 3 ? <Polygon points={pts(outline)} fill="none" stroke="#FFFFFF" strokeWidth={0.004} strokeDasharray="0.014,0.01" /> : null}
          {onStage ? value.map((r) => <Polygon key={`lot-${r.id}`} points={pts(r.polygon)} fill="none" stroke={edge} strokeWidth={r.id === selected && phase !== 'pick' ? 0.014 : 0.009} strokeLinejoin="round" />) : null}
          {value.map((r) => {
            const on = r.id === selected && phase !== 'pick';
            return <Polygon key={r.id} points={pts(r.polygon)} fill={TISSUE_COLOR[r.tissue] + (on ? '80' : '4D')} stroke={on ? edge : TISSUE_COLOR[r.tissue]} strokeWidth={on ? 0.008 : 0.004} strokeLinejoin="round" />;
          })}
        </Svg>
        {badges(w, h)}
      </View> : null}
    </View>
  </MarkingFrame>;

  if (readOnly) return <View style={{ gap: 8 }}>
    {frame}
    <Legend regions={value} outline={!!outline && outline.length >= 3} />
  </View>;

  return <View style={{ gap: compact ? 8 : 16 }}>
    {frame}
    {composition && <View testID="phan-bo-mo" accessibilityLiveRegion="polite">
      {composition.overlap===0 && <View testID="thanh-ty-le-mo" style={{height:10,flexDirection:'row',overflow:'hidden',borderRadius:5,backgroundColor:C.border,marginVertical:6}}>
        {REGION_TISSUES.map(t=><View key={t.code} style={{width:`${composition.pct[t.code]??0}%`,backgroundColor:TISSUE_COLOR[t.code]}}/>)}
      </View>}
      <Text style={{color:C.text,fontWeight:'700',fontSize:T.small}}>Chưa phân loại · {String(Math.round((100-composition.coverage)*10)/10).replace('.',',')}%</Text>
      {!!saved.length && <Text style={{color:C.textSoft,fontSize:T.small}}>Tạm tính · {REGION_TISSUES.filter(t=>composition.pct[t.code]!=null).map(t=>t.label+' '+String(composition.pct[t.code]).replace('.',',')+'%').join(' · ')}</Text>}
      {composition.overlap>0 && <Text style={{color:C.amber}}>Các vùng mô chồng nhau. Kiểm tra lại tỷ lệ.</Text>}
    </View>}
    {phase === 'done' && !onStage ? <Act testID="them-vung-khac" icon="add" label="Thêm vùng mô" onPress={() => setPicking(true)} wide /> : null}
    {phase === 'pick' || changing || (phase === 'done' && onStage) ? <View style={{ gap: 12 }}>
        <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
          <Text testID="chon-mot-loai-mo" style={{ flex:1, color: C.text, fontWeight: '700' }}>{changing ? 'Đổi loại mô' : saved.length ? `${saved.length} vùng · Chọn mô để thêm vùng` : 'Chọn mô, rồi chạm hoặc vẽ trên ảnh'}</Text>
        {!sel && undoRow}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Loại mô" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
        {REGION_TISSUES.map((t) => {
          const on = active === t.code;
          return <Pressable key={t.code} testID={`loai-mo-${t.code}`} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t.label} onPress={() => pickTissue(t.code)}
            style={{ width: '48.5%', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, borderRadius: 14, borderWidth: on ? 2 : 1, borderColor: on ? C.primary : C.border, backgroundColor: on ? C.primarySoft : C.card }}>
            <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: TISSUE_COLOR[t.code], borderWidth: 1, borderColor: edge }} />
            <Text style={{ flex: 1, color: C.text, fontWeight: on ? '700' : '500', fontSize: T.small }}>{t.label}</Text>
            {on ? <Ionicons name="checkmark" size={20} color={C.primary} /> : null}
          </Pressable>;
        })}
      </View>
    </View> : null}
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
function IconAct({ label, icon, onPress, disabled, testID }: { label: string; icon: AppIconName; onPress: () => void; disabled?: boolean; testID?: string }) {
  const C = useInk();
  const onStage = useSurface() === 'stage';
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: onStage ? (pressed ? stage.border : stage.surfaceHi) : pressed ? C.primarySoft : C.surfaceMuted, opacity: disabled ? 0.45 : 1 })}>
      <AppIcon name={icon} size={22} color={onStage ? stage.text : C.primary} />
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
      <Text style={{ color: primary ? C.onPrimary : onStage ? stage.text : C.primary, fontWeight: primary ? primaryActionWeight.doctor : '600', flexShrink: 1, fontSize: wide ? T.body : T.small }}>{label}</Text>
    </Pressable>
  );
}

/**
 * 14/12/2026: thành phần của phiếu đánh giá 6 bước (danh mục tiêu chí dùng chung).
 * - StepBar: thanh tiến trình 6 đoạn, chạm một đoạn để chuyển nhóm; đoạn có dấu khác nhau (không chỉ màu): xong, đang làm, còn thiếu.
 * - AssessPhoto: ảnh đánh giá kèm đường bao và vùng mô (tọa độ 0..1 theo ảnh gốc), thu gọn và phóng to được.
 * - CriterionField: một tiêu chí theo kiểu dữ liệu. Ít lựa chọn hiện trực tiếp; nhiều lựa chọn mở bảng chọn dưới đáy màn.
 * - PercentInput: ô số và thanh trượt 0..100% cho ước lượng tay.
 * Lựa chọn đang chọn có dấu tích và chữ đậm, không chỉ dựa vào màu. Nút cao tối thiểu 48.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';

import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { STATUS_LABEL, toggleOption, type CriterionValue, type DraftEntry, type Effective } from '@/lib/criteriaAssessment';
import { activeOptions, CRITERIA_GROUPS, type CatalogCriterion } from '@/lib/criteriaCatalog';
import { DEMO_ASSETS } from '@/lib/seed';
import { TISSUE_COLOR } from '@/lib/tissueRegions';
import type { WoundImage } from '@/lib/types';
import { C, numeric, radius, T } from '@/theme';

type Pt = readonly (readonly [number, number])[];
const pts = (arr: Pt) => arr.map(([x, y]) => `${x},${y}`).join(' ');

// ---- Thanh tiến trình ----
export type StepMark = 'done' | 'missing' | 'todo';
export function StepBar({ current, marks, onJump }: { current: number; marks: StepMark[]; onJump: (i: number) => void }) {
  return <View testID="thanh-tien-trinh" style={{ flexDirection: 'row', gap: 4 }}>
    {CRITERIA_GROUPS.map((g, i) => {
      const on = i === current;
      const m = marks[i];
      const label = `Bước ${i + 1}: ${g.title}${on ? ', đang mở' : ''}${m === 'done' ? ', đã có kết quả' : m === 'missing' ? ', còn mục bắt buộc' : ''}`;
      return <Pressable key={g.code} testID={`doan-${i + 1}`} accessibilityRole="button" accessibilityLabel={label} onPress={() => onJump(i)}
        style={{ flex: 1, minHeight: 32, justifyContent: 'center' }}>
        <View style={{ height: on ? 8 : 6, borderRadius: 4, backgroundColor: on ? C.primary : m === 'done' ? C.accent : C.border, borderWidth: m === 'missing' && !on ? 1.5 : 0, borderColor: C.amber }} />
        {m === 'done' && !on ? <Ionicons name="checkmark" size={12} color={C.accent} style={{ alignSelf: 'center', marginTop: 1 }} /> : m === 'missing' && !on ? <Text style={{ alignSelf: 'center', color: C.amber, fontSize: T.min, fontWeight: '700', lineHeight: 13 }}>!</Text> : <View style={{ height: 13 }} />}
      </Pressable>;
    })}
  </View>;
}

// ---- Ảnh đánh giá ----
export function AssessPhoto({ image, showOutline = true, showRegions, testID = 'anh-danh-gia', caption, right }: {
  image: WoundImage; showOutline?: boolean; showRegions?: boolean; testID?: string; caption?: string; right?: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [zoom, setZoom] = useState(false);
  const insets = useSafeAreaInsets();
  const ratio = image.capture?.width && image.capture?.height ? image.capture.width / image.capture.height : 4 / 3;
  const source = image.uri ? { uri: image.uri } : DEMO_ASSETS[image.demoAsset ?? 1];
  const outline = showOutline && image.label?.outline && image.label.outline.length >= 3 ? image.label.outline : null;
  const regions = showRegions ? image.tissue?.regions ?? [] : [];
  const layer = (sw: number) => outline || regions.length ? <Svg pointerEvents="none" width="100%" height="100%" style={{ position: 'absolute', left: 0, top: 0 }} viewBox="0 0 1 1" preserveAspectRatio="none">
    {regions.map((r) => <Polygon key={r.id} points={pts(r.polygon)} fill={TISSUE_COLOR[r.tissue] + '66'} stroke={TISSUE_COLOR[r.tissue]} strokeWidth={0.004 * sw} />)}
    {outline ? <Polygon points={pts(outline)} fill="none" stroke="#FFFFFF" strokeWidth={0.006 * sw} strokeDasharray="0.016,0.01" /> : null}
  </Svg> : null;
  return <View testID={testID} style={{ gap: 6 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={[{ flex: 1, color: C.textBody, fontSize: T.small }, numeric]} numberOfLines={2}>{caption ?? image.id}</Text>
      {right}
      <Pressable testID={`${testID}-thu-gon`} accessibilityRole="button" accessibilityLabel={collapsed ? 'Mở rộng ảnh' : 'Thu gọn ảnh'} onPress={() => setCollapsed(!collapsed)}
        style={{ minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 6 }}>
        <Ionicons name={collapsed ? 'chevron-down' : 'chevron-up'} size={18} color={C.primary} />
        <Text style={{ color: C.primary, fontWeight: '600', fontSize: T.small }}>{collapsed ? 'Mở rộng' : 'Thu gọn'}</Text>
      </Pressable>
    </View>
    <Pressable onPress={() => setZoom(true)} accessibilityRole="imagebutton" accessibilityLabel={`Phóng to ảnh ${image.id}`}
      style={{ width: collapsed ? 96 : '100%', aspectRatio: ratio, borderRadius: 12, overflow: 'hidden', backgroundColor: C.photoPlaceholder }}>
      <Image source={source} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} contentFit="fill" />
      {layer(collapsed ? 2 : 1)}
      {!collapsed ? <View style={{ position: 'absolute', right: 8, bottom: 8, backgroundColor: C.scrim, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6, flexDirection: 'row', gap: 4, alignItems: 'center' }}>
        <Ionicons name="expand" size={14} color={C.onPrimary} />
        <Text style={{ color: C.onPrimary, fontSize: T.caption }}>Phóng to</Text>
      </View> : null}
    </Pressable>
    <Modal visible={zoom} animationType="fade" onRequestClose={() => setZoom(false)}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <ScrollView maximumZoomScale={5} minimumZoomScale={1} centerContent contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <View style={{ width: '100%', aspectRatio: ratio }}>
            <Image source={source} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} contentFit="fill" />
            {layer(1)}
          </View>
        </ScrollView>
        <Pressable onPress={() => setZoom(false)} style={{ position: 'absolute', top: insets.top + 12, right: 16, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 24, padding: 10 }} accessibilityRole="button" accessibilityLabel="Đóng ảnh phóng to">
          <Ionicons name="close" size={24} color={C.onPrimary} />
        </Pressable>
      </View>
    </Modal>
  </View>;
}

// ---- Lựa chọn ----
function Pill({ label, on, onPress, role = 'radio', testID }: { label: string; on: boolean; onPress: () => void; role?: 'radio' | 'checkbox'; testID?: string }) {
  return <Pressable testID={testID} onPress={onPress} accessibilityRole={role} accessibilityLabel={`${label}${on ? ', đang chọn' : ''}`} accessibilityState={{ checked: on }} aria-checked={on}
    style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: radius.s, borderWidth: on ? 2 : 1, borderColor: on ? C.primary : C.cardBorder, backgroundColor: on ? C.primarySoft : C.card, opacity: pressed ? 0.8 : 1 })}>
    <Ionicons name={on ? (role === 'checkbox' ? 'checkbox' : 'radio-button-on') : (role === 'checkbox' ? 'square-outline' : 'radio-button-off')} size={20} color={on ? C.primary : C.textSoft} />
    <Text style={{ flexShrink: 1, color: C.text, fontWeight: on ? '700' : '500' }}>{label}</Text>
  </Pressable>;
}
/** Hai lựa chọn trên một hàng (Có/Không, trạng thái phụ); còn lại xếp dọc. */
export function Options({ items, value, onPick, multi, testID }: { items: { code: string; label: string }[]; value: CriterionValue; onPick: (code: string) => void; multi?: boolean; testID?: string }) {
  const sel = (code: string) => (Array.isArray(value) ? value.includes(code) : value === code);
  const row = items.length <= 3 && items.every((o) => o.label.length <= 14);
  return <View accessibilityRole={multi ? undefined : 'radiogroup'} style={row ? { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } : { gap: 8 }}>
    {items.map((o) => <View key={o.code} style={row ? { flexGrow: 1, flexBasis: 90 } : undefined}>
      <Pill label={o.label} on={sel(o.code)} onPress={() => onPick(o.code)} role={multi ? 'checkbox' : 'radio'} testID={testID ? `${testID}-${o.code}` : undefined} />
    </View>)}
  </View>;
}

// ---- Phần trăm: ô số và thanh trượt ----
export function PercentInput({ value, onChange, label, testID = 'uoc-luong' }: { value: number | null; onChange: (v: number | null) => void; label: string; testID?: string }) {
  const [w, setW] = useState(0);
  const [text, setText] = useState(value === null ? '' : String(value));
  const [last, setLast] = useState(value);
  if (value !== last) { setLast(value); setText(value === null ? '' : String(value)); }
  const setFromX = (x: number) => { if (!w) return; const v = Math.round(Math.max(0, Math.min(1, x / w)) * 100); onChange(v); };
  const v = value ?? 0;
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <TextInput testID={`${testID}-o-so`} accessibilityLabel={`${label}, phần trăm`} keyboardType="number-pad" value={text} placeholder="0–100" placeholderTextColor={C.textFaint}
        onChangeText={(t) => { const c = t.replace(/[^0-9]/g, '').slice(0, 3); setText(c); if (c === '') onChange(null); else onChange(Math.min(100, Number(c))); }}
        style={[{ width: 96, minHeight: 48, borderWidth: 1, borderColor: C.cardBorder, borderRadius: radius.s, paddingHorizontal: 12, fontSize: T.body, color: C.text }, numeric]} />
      <Text style={{ color: C.textBody, fontWeight: '600' }}>%</Text>
    </View>
    <View testID={`${testID}-thanh-truot`} accessibilityRole="adjustable" accessibilityLabel={`${label}: ${value === null ? 'chưa nhập' : `${value}%`}`}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(Math.max(0, Math.min(100, v + (e.nativeEvent.actionName === 'increment' ? 5 : -5))))}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => setFromX(e.nativeEvent.locationX)} onResponderMove={(e) => setFromX(e.nativeEvent.locationX)}
      style={{ height: 44, justifyContent: 'center' }}>
      <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: C.border }}>
        <View style={{ width: `${v}%`, height: 6, borderRadius: 3, backgroundColor: value === null ? C.border : C.primary }} />
      </View>
      {value !== null && w ? <View pointerEvents="none" style={{ position: 'absolute', left: (v / 100) * w - 12, width: 24, height: 24, borderRadius: 12, backgroundColor: C.card, borderWidth: 3, borderColor: C.primary }} /> : null}
    </View>
  </View>;
}

// ---- Một tiêu chí ----
const SHEET_MIN = 5;
/** Giá trị đang chọn (để hiện ở ô bảng chọn). */
export function valueLabel(c: CatalogCriterion, v: CriterionValue): string | null {
  if (v === null || v === undefined) return null;
  if (Array.isArray(v)) return v.length ? v.map((x) => c.options?.find((o) => o.code === x)?.label ?? x).join(', ') : null;
  if (typeof v === 'string') return c.options?.find((o) => o.code === v)?.label ?? v;
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  return String(v);
}

export function CriterionField({ c, ef, onChange, error, previous, locked, lockedNote }: {
  c: CatalogCriterion; ef: Effective; onChange: (e: DraftEntry | null) => void; error?: string;
  /** Kết quả lần trước (chỉ để xem, không tự điền). */
  previous?: string | null;
  /** Lần đầu: tiêu chí so sánh chỉ có "Chưa đủ dữ liệu". */
  locked?: boolean; lockedNote?: string;
}) {
  const [open, setOpen] = useState(false);
  const status = ef.status;
  const value = status === 'assessed' || status === 'no_sign' ? ef.value : null;
  const pick = (v: CriterionValue) => {
    if (c.kind === 'yes_no') onChange({ status: v === false ? 'no_sign' : 'assessed', value: v, source: 'manual' });
    else if (c.kind === 'single') onChange({ status: c.options?.find((o) => o.code === v)?.noSign ? 'no_sign' : 'assessed', value: v, source: 'manual' });
    else if (c.kind === 'multi') {
      const arr = Array.isArray(v) ? v : [];
      onChange(arr.length ? { status: arr.length === 1 && c.options?.find((o) => o.code === arr[0])?.noSign ? 'no_sign' : 'assessed', value: arr, source: 'manual' } : null);
    } else onChange(v === null ? null : { status: 'assessed', value: v, source: 'manual' });
  };
  const opts = activeOptions(c).concat((c.options ?? []).filter((o) => o.inactive && (Array.isArray(value) ? value.includes(o.code) : value === o.code)));
  const extra: { code: ResultStatusExtra; label: string }[] = [...(c.allowNA ? [{ code: 'not_applicable' as const, label: STATUS_LABEL.not_applicable }] : []), { code: 'unable', label: STATUS_LABEL.unable }];
  const extraOn = status === 'not_applicable' || status === 'unable' ? status : null;
  const body = () => {
    if (locked) return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, borderRadius: radius.s, backgroundColor: C.surfaceMuted }}>
      <Ionicons name="lock-closed-outline" size={16} color={C.textSoft} />
      <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{valueLabel(c, ef.value) ?? ''}</Text>
    </View>;
    switch (c.kind) {
      case 'yes_no': return <Options testID={`tc-${c.id}`} items={[{ code: 'yes', label: 'Có' }, { code: 'no', label: 'Không' }]} value={value === true ? 'yes' : value === false ? 'no' : null} onPick={(k) => pick(k === 'yes')} />;
      case 'single': case 'multi': {
        const multi = c.kind === 'multi';
        const choose = (k: string) => pick(multi ? toggleOption(c, value, k) : k);
        if (opts.length < SHEET_MIN) return <Options testID={`tc-${c.id}`} items={opts} value={value} multi={multi} onPick={choose} />;
        const shown = valueLabel(c, value);
        return <>
          <Pressable testID={`tc-${c.id}-mo-bang`} accessibilityRole="button" accessibilityLabel={`${c.name}: ${shown ?? 'chưa chọn'}. Chạm để chọn`} onPress={() => setOpen(true)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, borderRadius: radius.s, borderWidth: 1, borderColor: error ? C.red : C.cardBorder, backgroundColor: C.card, opacity: pressed ? 0.8 : 1 })}>
            <Text style={{ flex: 1, color: shown ? C.text : C.textSoft, fontWeight: shown ? '600' : '400' }} numberOfLines={3}>{shown ?? (multi ? 'Chọn một hoặc nhiều' : 'Chọn một')}</Text>
            <Ionicons name="chevron-down" size={18} color={C.textSoft} />
          </Pressable>
          <Sheet visible={open} title={c.name} testID={`bang-chon-${c.id}`} onClose={() => setOpen(false)} footer={multi ? <Button label="Xong" icon="checkmark" onPress={() => setOpen(false)} /> : undefined}>
            {c.description ? <Text style={{ color: C.textBody }}>{c.description}</Text> : null}
            <Options testID={`tc-${c.id}`} items={opts} value={value} multi={multi} onPick={(k) => { choose(k); if (!multi) setOpen(false); }} />
          </Sheet>
        </>;
      }
      case 'scale': {
        const nums = Array.from({ length: (c.max ?? 10) - (c.min ?? 0) + 1 }, (_, i) => (c.min ?? 0) + i);
        return <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {nums.map((n) => { const on = value === n; return <Pressable key={n} testID={`tc-${c.id}-${n}`} onPress={() => pick(n)} accessibilityRole="radio" accessibilityLabel={`${n}${on ? ', đang chọn' : ''}`} accessibilityState={{ checked: on }}
            style={{ width: 48, height: 48, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 2 : 1, borderColor: on ? C.primary : C.cardBorder, backgroundColor: on ? C.primary : C.card }}>
            <Text style={[{ color: on ? C.onPrimary : C.text, fontWeight: '700' }, numeric]}>{n}</Text>
          </Pressable>; })}
        </View>;
      }
      case 'percent': return <PercentInput label={c.name} testID={`tc-${c.id}`} value={typeof value === 'number' ? value : null} onChange={(v) => pick(v)} />;
      case 'number': return <NumberInput c={c} value={typeof value === 'number' ? value : null} onChange={(v) => pick(v)} error={!!error} />;
      default: return null;
    }
  };
  return <View testID={`tieu-chi-${c.id}`} style={{ gap: 8, paddingVertical: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
      <Text accessibilityRole="header" style={{ flex: 1, color: error ? C.red : C.text, fontWeight: '700', fontSize: T.label }}>{c.name}{c.required ? '' : <Text style={{ color: C.textSoft, fontWeight: '400', fontSize: T.small }}> (không bắt buộc)</Text>}</Text>
    </View>
    {c.description && !(c.kind === 'single' || c.kind === 'multi') ? <Text style={{ color: C.textBody, fontSize: T.small }}>{c.description}</Text> : null}
    {lockedNote ? <Text style={{ color: C.textBody, fontSize: T.small }}>{lockedNote}</Text> : null}
    {extraOn ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, borderRadius: radius.s, backgroundColor: C.surfaceMuted }}>
      <Ionicons name="remove-circle-outline" size={18} color={C.textSoft} />
      <Text testID={`tc-${c.id}-trang-thai`} style={{ flex: 1, color: C.text, fontWeight: '600' }}>{STATUS_LABEL[extraOn]}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Bỏ "${STATUS_LABEL[extraOn]}" của ${c.name}`} onPress={() => onChange(null)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}>
        <Text style={{ color: C.primary, fontWeight: '600' }}>Nhập giá trị</Text>
      </Pressable>
    </View> : body()}
    {!locked && !extraOn ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {extra.map((x) => <Pressable key={x.code} testID={`tc-${c.id}-${x.code}`} accessibilityRole="button" accessibilityLabel={`${c.name}: ${x.label}`} onPress={() => onChange({ status: x.code, value: null })}
        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
        <Text style={{ color: C.primary, fontWeight: '600', fontSize: T.small }}>{x.label}</Text>
      </Pressable>)}
    </View> : null}
    {previous ? <Text testID={`tc-${c.id}-lan-truoc`} style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`Lần trước: ${previous}`}</Text> : null}
    {error ? <Text accessibilityLiveRegion="polite" style={{ color: C.red, fontWeight: '600', fontSize: T.small }}>{error}</Text> : null}
  </View>;
}
type ResultStatusExtra = 'not_applicable' | 'unable';

function NumberInput({ c, value, onChange, error }: { c: CatalogCriterion; value: number | null; onChange: (v: number | null) => void; error: boolean }) {
  const [text, setText] = useState(value === null ? '' : String(value).replace('.', ','));
  const [last, setLast] = useState(value);
  if (value !== last) { setLast(value); setText(value === null ? '' : String(value).replace('.', ',')); }
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    <TextInput testID={`tc-${c.id}-o-so`} accessibilityLabel={`${c.name}${c.unit ? `, ${c.unit}` : ''}`} keyboardType="decimal-pad" value={text} placeholder="Nhập số" placeholderTextColor={C.textFaint}
      onChangeText={(t) => { const s = t.replace(/[^0-9.,]/g, ''); setText(s); const n = Number(s.replace(',', '.')); onChange(s === '' || !Number.isFinite(n) ? null : n); }}
      style={[{ width: 130, minHeight: 48, borderWidth: error ? 2 : 1, borderColor: error ? C.red : C.cardBorder, borderRadius: radius.s, paddingHorizontal: 12, fontSize: T.body, color: C.text }, numeric]} />
    {c.unit ? <Text style={{ color: C.textBody, fontWeight: '600' }}>{c.unit}</Text> : null}
  </View>;
}

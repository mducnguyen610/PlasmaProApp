import { ColorReview } from '@/components/capture/ColorReview';
import { imageCode } from '@/lib/format';
import { ExpandBadge, PhotoCanvas, PhotoLightbox } from '@/components/images/PhotoViewer';
/**
 * Thành phần của phiếu đánh giá 6 bước (danh mục tiêu chí dùng chung).
 * Ảnh thấp hơn (160..200), lưới 2×2 cho bốn lựa chọn ngắn, lựa chọn dài xếp dọc,
 * thang 0..10 chia hai hàng đều khi hẹp, ô chọn dạng danh sách thả (bảng chọn dưới đáy), mô tả tiêu chí vào nút (i).
 * - StepBar: 6 đoạn. Chưa làm: xám; đang làm: xanh dương; đã có kết quả: xanh lá kèm dấu tích; còn thiếu: cam (chỉ khi màn yêu cầu hiện).
 * - AssessPhoto: ảnh kèm đường bao, vùng mô (tọa độ 0..1 theo ảnh gốc); khung ảnh đúng tỷ lệ ảnh nên lớp phủ trùng ảnh; thu gọn, phóng to.
 * Lựa chọn đang chọn có viền đậm và chữ đậm, không chỉ dựa vào màu. Vùng chạm tối thiểu 48.
 */
import { AppIcon } from '@/components/base/AppIcon';
import { useState, type ReactNode } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';

import { Sheet } from '@/components/base/Sheet';
import { Text } from '@/components/base/Text';
import { boxText, Button } from '@/components/base/ui';
import {
  STATUS_LABEL,
  toggleOption,
  type CriterionValue,
  type DraftEntry,
  type Effective,
  cmToMm,
  inMm,
  mmToCm,
} from '@/lib/assessment/criteriaAssessment';
import { activeOptions, CRITERIA_GROUPS, type CatalogCriterion } from '@/lib/assessment/criteriaCatalog';
import { choiceColumns } from '@/lib/typography';
import { originalUri, sourceKey, usePhotoSource } from '@/lib/images/photoFiles';
import { regionPath, TISSUE_COLOR } from '@/lib/measure/tissueRegions';
import type { WoundImage } from '@/lib/types';
import { C, numeric, radius, size, space, T } from '@/theme';

type Pt = readonly (readonly [number, number])[];
const pts = (arr: Pt) => arr.map(([x, y]) => `${x},${y}`).join(' ');

// ---- Thanh tiến trình ----
export type StepMark = 'done' | 'missing' | 'todo';
/** slim: thanh mảnh dưới tiêu đề, các đoạn đã qua và đang mở cùng màu, chỉ đoạn còn thiếu có dấu. */
export function StepBar({
  current,
  marks,
  onJump,
  items = CRITERIA_GROUPS,
  slim,
}: {
  current: number;
  marks: StepMark[];
  onJump: (i: number) => void;
  items?: readonly { code?: string; title: string }[];
  slim?: boolean;
}) {
  return (
    <View testID="thanh-tien-trinh" style={{ flexDirection: 'row', gap: space.xs }}>
      {items.map((g, i) => {
        const on = i === current;
        const m = marks[i];
        const label = `Bước ${i + 1}: ${g.title}${on ? ', đang mở' : ''}${m === 'done' ? ', đã hoàn thành' : m === 'missing' ? ', còn mục bắt buộc' : ''}`;
        const color =
          on || (slim && i < current && m !== 'missing')
            ? C.primary
            : m === 'missing'
              ? C.red
              : m === 'done'
                ? C.green
                : C.border;
        return (
          <Pressable
            key={g.code ?? g.title}
            testID={`doan-${i + 1}`}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => onJump(i)}
            style={{
              flex: 1,
              minHeight: size.touch,
              marginVertical: slim ? -space.m : 0,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <View
              style={{ alignSelf: 'stretch', height: on && !slim ? 6 : 5, borderRadius: 3, backgroundColor: color }}
            />
            {/* Dấu bằng hình (không chỉ màu): tích = xong, chấm than = còn thiếu. */}
            {!on && !slim && m === 'done' ? (
              <View
                style={{
                  position: 'absolute',
                  width: 16,
                  height: 16,
                  borderRadius: 8,
                  backgroundColor: C.green,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon name="checkmark" size={12} color={C.onPrimary} />
              </View>
            ) : null}
            {!on && m === 'missing' ? (
              <View
                style={{
                  position: 'absolute',
                  width: 16,
                  height: 16,
                  borderRadius: 8,
                  backgroundColor: C.red,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: C.onPrimary, fontSize: T.caption, fontWeight: '700', lineHeight: 16 }}>!</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

// ---- Ảnh đánh giá ----
/** Chiều cao ảnh theo màn: khoảng 160..200. */
export function usePhotoHeight() {
  const { height } = useWindowDimensions();
  return Math.round(Math.max(160, Math.min(200, height * 0.22)));
}
export function AssessPhoto({
  image,
  showOutline = true,
  showRegions,
  testID = 'anh-danh-gia',
  caption,
  right,
  summary,
  initiallyCollapsed = false,
  maxHeight,
}: {
  image: WoundImage;
  showOutline?: boolean;
  showRegions?: boolean;
  testID?: string;
  caption?: string;
  right?: ReactNode;
  summary?: ReactNode;
  initiallyCollapsed?: boolean;
  maxHeight?: number;
}) {
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const [zoom, setZoom] = useState(false);
  const [boxW, setBoxW] = useState(0);
  const auto = usePhotoHeight();
  const [loaded, setLoaded] = useState<{ id: string; ratio: number }>();
  const source = usePhotoSource(image);
  const id = sourceKey(source);
  const original = originalUri(image);
  const ratio =
    loaded?.id === id
      ? loaded.ratio
      : image.capture?.width && image.capture?.height
        ? image.capture.width / image.capture.height
        : 4 / 3;
  const outline = showOutline && image.label?.outline && image.label.outline.length >= 3 ? image.label.outline : null;
  const regions = showRegions ? (image.tissue?.regions ?? []) : [];
  const layer = (sw: number) =>
    outline || regions.length ? (
      <Svg
        pointerEvents="none"
        width="100%"
        height="100%"
        style={{ position: 'absolute', left: 0, top: 0 }}
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
      >
        {regions.map((r) => (
          <Path
            key={r.id}
            d={regionPath(r)}
            fillRule="evenodd"
            fill={TISSUE_COLOR[r.tissue] + '66'}
            stroke={TISSUE_COLOR[r.tissue]}
            strokeWidth={0.004 * sw}
          />
        ))}
        {outline ? (
          <Polygon
            points={pts(outline)}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={0.006 * sw}
            strokeDasharray="0.016,0.01"
          />
        ) : null}
      </Svg>
    ) : null;
  // Khung ảnh giữ đúng tỷ lệ ảnh gốc (không kéo giãn, không cắt): cao tối đa maxHeight, rộng theo tỷ lệ, căn giữa.
  const h = collapsed
    ? Math.min(56, 96 / ratio)
    : Math.min(maxHeight ?? auto, boxW ? boxW / ratio : (maxHeight ?? auto));
  const toggle = (
    <Pressable
      testID={`${testID}-thu-gon`}
      accessibilityRole="button"
      accessibilityLabel={collapsed ? 'Mở rộng ảnh' : 'Thu gọn ảnh'}
      onPress={() => setCollapsed(!collapsed)}
      style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <AppIcon name={collapsed ? 'chevron-down' : 'chevron-up'} size={20} color={C.primary} />
    </Pressable>
  );
  const photo = (
    <Pressable
      onPress={() => setZoom(true)}
      accessibilityRole="imagebutton"
      accessibilityLabel={`Phóng to ảnh ${caption ?? image.id}`}
      style={{
        width: h * ratio,
        height: h,
        borderRadius: collapsed ? 8 : 12,
        overflow: 'hidden',
        backgroundColor: C.photoPlaceholder,
        alignSelf: collapsed ? 'flex-start' : 'center',
      }}
    >
      <PhotoCanvas
        key={id}
        source={source}
        title={image.id}
        ratio={ratio}
        onRatio={(value) => setLoaded({ id, ratio: value })}
        layer={layer(collapsed ? 2 : 1)}
      />
      {!collapsed && <ExpandBadge compact />}
    </Pressable>
  );
  return (
    <View testID={testID} style={{ gap: space.s }}>
      {collapsed ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          {summary ? (
            <View style={{ alignItems: 'center' }}>
              {photo}
              {right}
            </View>
          ) : (
            photo
          )}
          <View style={{ flex: 1, alignItems: 'flex-start', gap: space.xxs }}>
            {summary ?? <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{caption ?? image.id}</Text>}
            {!summary ? right : null}
          </View>
          {toggle}
        </View>
      ) : (
        <>
          {summary}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <Text style={[{ flex: 1, color: C.textBody, fontSize: T.small }, numeric]}>{caption ?? image.id}</Text>
            {right}
            {toggle}
          </View>
          <View onLayout={(e) => setBoxW(e.nativeEvent.layout.width)} style={{ width: '100%', alignItems: 'center' }}>
            {photo}
          </View>
          {original && <ColorReview key={id} uri={original} color={image.capture?.framing?.color} />}
        </>
      )}
      {zoom && (
        <PhotoLightbox
          source={source}
          title={`${imageCode(image.id)}${caption ? ` · ${caption}` : ''}`}
          layer={layer(1)}
          ratio={ratio}
          onClose={() => setZoom(false)}
          closeLabel="Đóng ảnh phóng to"
        />
      )}
    </View>
  );
}

// ---- Lựa chọn ----
function Pill({
  label,
  on,
  onPress,
  role = 'radio',
  testID,
  center,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  role?: 'radio' | 'checkbox';
  testID?: string;
  center?: boolean;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={`${label}${on ? ', đang chọn' : ''}`}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      style={({ pressed }) => ({
        minHeight: 48,
        flexGrow: 1,
        paddingVertical: space.s,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: center ? 'center' : 'flex-start',
        gap: space.s,
        paddingHorizontal: center ? 4 : 10,
        borderRadius: radius.s,
        borderWidth: on ? 2 : 1,
        borderColor: on ? C.primary : C.cardBorder,
        backgroundColor: on && center ? C.primary : on ? C.primarySoft : C.card,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {center ? null : (
        <AppIcon
          name={
            on
              ? role === 'checkbox'
                ? 'checkbox'
                : 'radio-button-on'
              : role === 'checkbox'
                ? 'square-outline'
                : 'radio-button-off'
          }
          size={20}
          color={on ? C.primary : C.textSoft}
        />
      )}
      <Text
        style={{
          flexShrink: 1,
          color: on && center ? C.onPrimary : C.text,
          fontWeight: on ? '700' : '500',
          textAlign: center ? 'center' : 'left',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
/** Chọn số cột theo vùng hiển thị thực tế và cỡ chữ trên máy. */
export function Options({
  items,
  value,
  onPick,
  multi,
  testID,
  columns,
}: {
  items: { code: string; label: string }[];
  value: CriterionValue;
  onPick: (code: string) => void;
  multi?: boolean;
  testID?: string;
  columns?: 1 | 2 | 3 | 4;
}) {
  const sel = (code: string) => (Array.isArray(value) ? value.includes(code) : value === code);
  const { width, fontScale } = useWindowDimensions();
  const [available, setAvailable] = useState(0);
  const cols = choiceColumns(
    items.map((o) => o.label),
    available || width - 64,
    fontScale,
    columns,
  );
  return (
    <View
      accessibilityRole={multi ? undefined : 'radiogroup'}
      onLayout={(e) => setAvailable(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}
    >
      {items.map((o) => (
        <View key={o.code} style={{ flexGrow: 1, flexBasis: cols === 1 ? '100%' : cols === 2 ? '47%' : 0 }}>
          <Pill
            label={o.label}
            on={sel(o.code)}
            onPress={() => onPick(o.code)}
            role={multi ? 'checkbox' : 'radio'}
            testID={testID ? `${testID}-${o.code}` : undefined}
            center={cols > 1}
          />
        </View>
      ))}
    </View>
  );
}

/** Ô chọn dạng danh sách thả: hiện giá trị đang chọn, chạm mở bảng chọn dưới đáy màn. */
export function SelectField({
  label,
  items,
  value,
  onPick,
  testID,
  placeholder = 'Chọn',
  error,
}: {
  label: string;
  items: { code: string; label: string }[];
  value: string | null;
  onPick: (code: string) => void;
  testID: string;
  placeholder?: string;
  error?: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (items.length > 0 && items.length <= 4)
    return (
      <View
        accessibilityLabel={label}
        style={error ? { borderWidth: 2, borderColor: C.red, borderRadius: radius.s } : undefined}
      >
        <Options testID={testID} columns={2} items={items} value={value} onPick={onPick} />
      </View>
    );
  const shown = items.find((o) => o.code === value)?.label ?? null;
  return (
    <>
      <Pressable
        testID={`${testID}-mo-bang`}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown ?? 'chưa chọn'}. Chạm để chọn`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s,
          minHeight: 48,
          paddingHorizontal: space.m,
          borderRadius: radius.s,
          borderWidth: error ? 2 : 1,
          borderColor: error ? C.red : C.cardBorder,
          backgroundColor: C.card,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text style={{ flex: 1, color: shown ? C.text : C.textSoft, fontWeight: shown ? '600' : '400' }}>
          {shown ?? placeholder}
        </Text>
        <AppIcon name="chevron-down" size={20} color={C.textSoft} />
      </Pressable>
      <Sheet visible={open} title={label} testID={`bang-chon-${testID}`} onClose={() => setOpen(false)}>
        <Options
          testID={testID}
          columns={1}
          items={items}
          value={value}
          onPick={(k) => {
            onPick(k);
            setOpen(false);
          }}
        />
      </Sheet>
    </>
  );
}

// ---- Phần trăm: ô số và thanh trượt ----
export function PercentInput({
  value,
  onChange,
  label,
  testID = 'uoc-luong',
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label: string;
  testID?: string;
}) {
  const [w, setW] = useState(0);
  const [text, setText] = useState(value === null ? '' : String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(value === null ? '' : String(value));
  }
  const setFromX = (x: number) => {
    if (!w) return;
    const v = Math.round(Math.max(0, Math.min(1, x / w)) * 100);
    onChange(v);
  };
  const v = value ?? 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <TextInput
          testID={`${testID}-o-so`}
          accessibilityLabel={`${label}, phần trăm`}
          keyboardType="number-pad"
          value={text}
          placeholder="0–100"
          placeholderTextColor={C.textFaint}
          onChangeText={(t) => {
            const c = t.replace(/[^0-9]/g, '').slice(0, 3);
            setText(c);
            if (c === '') onChange(null);
            else onChange(Math.min(100, Number(c)));
          }}
          style={[
            {
              width: 76,
              minHeight: 48,
              borderWidth: 1,
              borderColor: C.cardBorder,
              borderRadius: radius.s,
              paddingHorizontal: space.s,
              fontSize: T.body,
              color: C.text,
            },
            numeric,
          ]}
        />
        <Text style={{ color: C.textBody, fontWeight: '600' }}>%</Text>
      </View>
      <View
        testID={`${testID}-thanh-truot`}
        accessibilityRole="adjustable"
        accessibilityLabel={`${label}: ${value === null ? 'chưa nhập' : `${value}%`}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={v}
        aria-valuetext={value === null ? 'Chưa nhập' : `${value}%`}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          onChange(Math.max(0, Math.min(100, v + (e.nativeEvent.actionName === 'increment' ? 5 : -5))))
        }
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => setFromX(e.nativeEvent.locationX)}
        onResponderMove={(e) => setFromX(e.nativeEvent.locationX)}
        style={{ flex: 1, height: 48, justifyContent: 'center' }}
      >
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: C.border }}>
          <View
            style={{
              width: `${v}%`,
              height: 6,
              borderRadius: 3,
              backgroundColor: value === null ? C.border : C.primary,
            }}
          />
        </View>
        {value !== null && w ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: (v / 100) * w - 12,
              width: 24,
              height: 24,
              borderRadius: 12,
              backgroundColor: C.card,
              borderWidth: 3,
              borderColor: C.primary,
            }}
          />
        ) : null}
      </View>
    </View>
  );
}

// ---- Thang điểm 0..10 ----
function ScalePicker({ c, value, onPick }: { c: CatalogCriterion; value: number | null; onPick: (n: number) => void }) {
  const [w, setW] = useState(0);
  const nums = Array.from({ length: (c.max ?? 10) - (c.min ?? 0) + 1 }, (_, i) => (c.min ?? 0) + i);
  // Chia đều theo chiều rộng, căn giữa hàng cuối và giữ vùng chạm tối thiểu 44 dp.
  const capacity = Math.max(1, Math.floor(((w || 280) + 6) / 50));
  const perRow = Math.ceil(nums.length / Math.ceil(nums.length / capacity));
  const rows = Array.from({ length: Math.ceil(nums.length / perRow) }, (_, i) =>
    nums.slice(i * perRow, (i + 1) * perRow),
  );
  const cell = w ? Math.floor((w - 6 * (perRow - 1)) / perRow) : 48;
  return (
    <View accessibilityRole="radiogroup" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: space.s }}>
      {rows.map((r, ri) => (
        <View key={ri} style={{ flexDirection: 'row', justifyContent: 'center', gap: space.s }}>
          {r.map((n) => {
            const on = value === n;
            return (
              <Pressable
                key={n}
                testID={`tc-${c.id}-${n}`}
                onPress={() => onPick(n)}
                accessibilityRole="radio"
                accessibilityLabel={`${n}${on ? ', đang chọn' : ''}`}
                accessibilityState={{ checked: on }}
                style={{
                  width: cell,
                  height: 48,
                  borderRadius: radius.s,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? C.primary : C.cardBorder,
                  backgroundColor: on ? C.primary : C.card,
                }}
              >
                <Text style={[{ color: on ? C.onPrimary : C.text, fontWeight: '700', fontSize: T.body }, numeric]}>
                  {n}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ---- Một tiêu chí ----
const SHEET_MIN = 5;
/** Giá trị đang chọn (để hiện ở ô bảng chọn). */
export function valueLabel(c: CatalogCriterion, v: CriterionValue): string | null {
  if (v === null || v === undefined) return null;
  if (Array.isArray(v))
    return v.length ? v.map((x) => c.options?.find((o) => o.code === x)?.label ?? x).join(', ') : null;
  if (typeof v === 'string') return c.options?.find((o) => o.code === v)?.label ?? v;
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  return String(v);
}

/** Nút (i): mở mô tả, hướng dẫn của tiêu chí trong bảng dưới đáy (không chiếm chỗ trên màn nhập). */
export function InfoButton({
  title,
  text,
  testID,
  children,
}: {
  title: string;
  text?: string;
  testID?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`Hướng dẫn: ${title}`}
        onPress={() => setOpen(true)}
        hitSlop={6}
        style={{ minWidth: 44, minHeight: 36, alignItems: 'center', justifyContent: 'center' }}
      >
        <AppIcon name="information-circle-outline" size={20} color={C.textSoft} />
      </Pressable>
      <Sheet centered visible={open} title={title} onClose={() => setOpen(false)}>
        {text ? <Text style={{ ...boxText.body, color: C.textBody }}>{text}</Text> : null}
        {children}
      </Sheet>
    </>
  );
}

export function CriterionField({
  c,
  ef,
  onChange,
  error,
  previous,
  locked,
  lockedNote,
  extraNote,
}: {
  c: CatalogCriterion;
  ef: Effective;
  onChange: (e: DraftEntry | null) => void;
  error?: string;
  previous?: ReactNode;
  /** Lần đầu: tiêu chí so sánh chỉ có "Chưa đủ dữ liệu". */
  locked?: boolean;
  lockedNote?: string;
  /** Dòng tham khảo ngắn dưới tên (ví dụ dấu hiệu đã ghi ở bước trước). */
  extraNote?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const normalized = (v: string) =>
    v
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .trim();
  const status = ef.status;
  const value = status === 'assessed' || status === 'no_sign' ? ef.value : null;
  const pick = (v: CriterionValue) => {
    if (c.kind === 'yes_no') onChange({ status: v === false ? 'no_sign' : 'assessed', value: v, source: 'manual' });
    else if (c.kind === 'single')
      onChange({
        status: c.options?.find((o) => o.code === v)?.noSign ? 'no_sign' : 'assessed',
        value: v,
        source: 'manual',
      });
    else if (c.kind === 'multi') {
      const arr = Array.isArray(v) ? v : [];
      onChange(
        arr.length
          ? {
              status: arr.length === 1 && c.options?.find((o) => o.code === arr[0])?.noSign ? 'no_sign' : 'assessed',
              value: arr,
              source: 'manual',
            }
          : null,
      );
    } else onChange(v === null ? null : { status: 'assessed', value: v, source: 'manual' });
  };
  const opts = activeOptions(c).concat(
    (c.options ?? []).filter((o) => o.inactive && (Array.isArray(value) ? value.includes(o.code) : value === o.code)),
  );
  const extra: { code: ResultStatusExtra; label: string }[] = [
    ...(c.allowNA ? [{ code: 'not_applicable' as const, label: STATUS_LABEL.not_applicable }] : []),
    { code: 'unable', label: STATUS_LABEL.unable },
  ];
  const extraOn = status === 'not_applicable' || status === 'unable' ? status : null;
  const openSheet = () => {
    setFilter('');
    setOpen(true);
  };
  const searchable = (options: typeof opts, multi: boolean, choose: (k: string) => void) => {
    const matches = options.filter((o) => normalized(o.label).includes(normalized(filter)));
    return (
      <>
        <TextInput
          accessibilityLabel="Tìm lựa chọn"
          value={filter}
          placeholder="Tìm lựa chọn"
          placeholderTextColor={C.textSoft}
          onChangeText={setFilter}
          style={{
            borderWidth: 1,
            borderColor: C.border,
            minHeight: 48,
            paddingHorizontal: space.m,
            borderRadius: radius.s,
            color: C.text,
            fontSize: T.body,
          }}
        />
        {!matches.length && <Text style={{ color: C.textSoft }}>Không tìm thấy lựa chọn.</Text>}
        <Options
          testID={`tc-${c.id}`}
          columns={1}
          items={matches}
          value={value}
          multi={multi}
          onPick={(k) => {
            choose(k);
            if (!multi) {
              setFilter('');
              setOpen(false);
            }
          }}
        />
      </>
    );
  };
  const yesNoRow = c.kind === 'yes_no' && !locked;
  const body = () => {
    if (locked)
      return (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.s,
            minHeight: 48,
            paddingHorizontal: space.m,
            borderRadius: radius.s,
            backgroundColor: C.surfaceMuted,
          }}
        >
          <AppIcon name="lock-closed-outline" size={16} color={C.textSoft} />
          <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{valueLabel(c, ef.value) ?? ''}</Text>
        </View>
      );
    switch (c.kind) {
      case 'yes_no':
        return (
          <View style={{ gap: space.xs }}>
            <Options
              testID={`tc-${c.id}`}
              items={[
                { code: 'yes', label: 'Có' },
                { code: 'no', label: 'Không' },
              ]}
              value={status === 'unable' ? null : value === true ? 'yes' : value === false ? 'no' : null}
              onPick={(k) => pick(k === 'yes')}
            />
            <Pressable
              testID={`tc-${c.id}-unable`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: status === 'unable' }}
              accessibilityLabel={`${c.name}, ${STATUS_LABEL.unable}`}
              onPress={() => onChange(status === 'unable' ? null : { status: 'unable', value: null })}
              style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.s }}
            >
              <AppIcon
                name={status === 'unable' ? 'checkbox' : 'square-outline'}
                size={20}
                color={status === 'unable' ? C.primary : C.textSoft}
              />
              <Text style={{ flex: 1, color: status === 'unable' ? C.primary : C.textBody, fontSize: T.small }}>
                {STATUS_LABEL.unable}
              </Text>
            </Pressable>
          </View>
        );
      case 'single':
      case 'multi': {
        const multi = c.kind === 'multi';
        const choose = (k: string) => pick(multi ? toggleOption(c, value, k) : k);
        if (c.id === 'exu-amount' && opts.length === 4)
          return <Options columns={4} testID={`tc-${c.id}`} items={opts} value={value} onPick={choose} />;
        // Giữ một chạm cho lựa chọn loại trừ. Các dấu hiệu khác có thể chọn nhiều.
        const skin = c.id === 'peri-skin';
        const none =
          multi && (skin || c.id === 'sym-infection')
            ? opts.find((o) => o.code === (skin ? 'intact' : 'none_observed') && o.noSign)
            : undefined;
        if (none) {
          const selected = Array.isArray(value) ? value : [];
          const signs = opts.filter((o) => o !== none);
          return (
            <>
              <Options
                columns={2}
                testID={`tc-${c.id}`}
                items={[none, { code: 'mo-bang', label: skin ? 'Tình trạng khác' : 'Chọn dấu hiệu' }]}
                value={selected.includes(none.code) ? none.code : selected.length ? 'mo-bang' : null}
                onPick={(k) => (k === none.code ? choose(k) : openSheet())}
              />
              {selected.length && !selected.includes(none.code) ? (
                <Text style={{ color: C.text }}>{valueLabel(c, value)}</Text>
              ) : null}
              <Sheet
                visible={open}
                title={c.name}
                testID={`bang-chon-${c.id}`}
                onClose={() => setOpen(false)}
                footer={<Button label="Xong" onPress={() => setOpen(false)} />}
              >
                {c.description ? <Text style={{ color: C.textBody }}>{c.description}</Text> : null}
                {searchable(signs, true, choose)}
              </Sheet>
            </>
          );
        }
        if (opts.length < SHEET_MIN)
          return <Options testID={`tc-${c.id}`} items={opts} value={value} multi={multi} onPick={choose} />;
        const shown = valueLabel(c, value);
        return (
          <>
            <Pressable
              testID={`tc-${c.id}-mo-bang`}
              accessibilityRole="button"
              accessibilityLabel={`${c.name}: ${shown ?? 'chưa chọn'}. Chạm để chọn`}
              onPress={openSheet}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.s,
                minHeight: 48,
                paddingHorizontal: space.m,
                borderRadius: radius.s,
                borderWidth: error ? 2 : 1,
                borderColor: error ? C.red : C.cardBorder,
                backgroundColor: C.card,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Text style={{ flex: 1, color: shown ? C.text : C.textSoft, fontWeight: shown ? '600' : '400' }}>
                {shown ?? (multi ? 'Chọn một hoặc nhiều' : 'Chọn một')}
              </Text>
              <AppIcon name="chevron-down" size={20} color={C.textSoft} />
            </Pressable>
            <Sheet
              visible={open}
              title={c.name}
              testID={`bang-chon-${c.id}`}
              onClose={() => setOpen(false)}
              footer={multi ? <Button label="Xong" icon="checkmark" onPress={() => setOpen(false)} /> : undefined}
            >
              {c.description ? <Text style={{ color: C.textBody }}>{c.description}</Text> : null}
              {searchable(opts, multi, choose)}
            </Sheet>
          </>
        );
      }
      case 'scale':
        return <ScalePicker c={c} value={typeof value === 'number' ? value : null} onPick={(n) => pick(n)} />;
      case 'percent':
        return (
          <PercentInput
            label={c.name}
            testID={`tc-${c.id}`}
            value={typeof value === 'number' ? value : null}
            onChange={(v) => pick(v)}
          />
        );
      case 'number':
        return (
          <NumberInput
            c={c}
            value={typeof value === 'number' ? value : null}
            onChange={(v) => pick(v)}
            error={!!error}
          />
        );
      default:
        return null;
    }
  };
  const showLinks = !locked && !extraOn && !yesNoRow;
  const { width, fontScale } = useWindowDimensions();
  const inlineAction =
    showLinks &&
    extra.length === 1 &&
    width / fontScale >= 375 &&
    (c.kind === 'single' || c.kind === 'multi') &&
    c.required;
  const actions = extra.map((x) => (
    <Pressable
      key={x.code}
      testID={`tc-${c.id}-${x.code}`}
      accessibilityRole="button"
      accessibilityLabel={`${c.name}: ${x.label}`}
      onPress={() => onChange({ status: x.code, value: null })}
      style={{
        minHeight: size.touch,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        paddingHorizontal: space.xs,
      }}
    >
      <AppIcon name="square-outline" color={C.textSoft} size={20} />
      <Text style={{ color: C.textSoft, fontWeight: '500', fontSize: T.small }}>{x.label}</Text>
    </Pressable>
  ));
  return (
    <View testID={`tieu-chi-${c.id}`} style={{ gap: space.xs, paddingVertical: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 28 }}>
        <Text
          accessibilityRole="header"
          style={{ flex: 1, color: error ? C.red : C.text, fontWeight: '700', fontSize: T.label }}
        >
          {c.id === 'peri-skin' && /^Tình trạng da quanh vết( thương)?$/.test(c.name) ? 'Da quanh vết thương' : c.name}
          {c.required ? (
            ''
          ) : (
            <Text style={{ color: C.textSoft, fontWeight: '400', fontSize: T.small }}> · Tùy chọn</Text>
          )}
        </Text>
        {inlineAction && actions}
        {/* Mô tả tiêu chí (hướng dẫn đo, phạm vi) vào nút (i); chọn trong bảng chọn thì mô tả đã ở đầu bảng. */}
        {c.description && c.kind !== 'yes_no' && !(c.kind === 'single' || c.kind === 'multi') ? (
          <InfoButton testID={`tc-${c.id}-huong-dan`} title={c.name} text={c.description} />
        ) : null}
      </View>
      {typeof previous === 'string' ? (
        <Text style={{ color: C.textBody, fontSize: T.small }}>Lần trước · {previous}</Text>
      ) : (
        previous
      )}
      {lockedNote ? <Text style={{ color: C.textBody, fontSize: T.small }}>{lockedNote}</Text> : null}
      {extraNote ? (
        <Text testID={`tc-${c.id}-tham-khao`} style={{ color: C.textBody, fontSize: T.small }}>
          {extraNote}
        </Text>
      ) : null}
      {extraOn && !yesNoRow ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.s,
            minHeight: 48,
            paddingHorizontal: space.m,
            borderRadius: radius.s,
            backgroundColor: C.surfaceMuted,
          }}
        >
          <AppIcon name="remove-circle-outline" size={20} color={C.textSoft} />
          <Text testID={`tc-${c.id}-trang-thai`} style={{ flex: 1, color: C.text, fontWeight: '600' }}>
            {STATUS_LABEL[extraOn]}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Bỏ "${STATUS_LABEL[extraOn]}" của ${c.name}`}
            onPress={() => onChange(null)}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.s }}
          >
            <Text style={{ color: C.primary, fontWeight: '600' }}>Nhập giá trị</Text>
          </Pressable>
        </View>
      ) : (
        body()
      )}
      {showLinks && !inlineAction && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>{actions}</View>
      )}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ color: C.red, fontWeight: '600', fontSize: T.small }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
type ResultStatusExtra = 'not_applicable' | 'unable';

export function NumberInput({
  c,
  value,
  onChange,
  error,
}: {
  c: CatalogCriterion;
  value: number | null;
  onChange: (v: number | null) => void;
  error: boolean;
}) {
  const mm = inMm(c.id) && c.unit === 'cm';
  const unit = mm ? 'mm' : c.unit;
  const textOf = (v: number | null) => (v === null ? '' : String(mm ? cmToMm(v) : v).replace('.', ','));
  const [text, setText] = useState(textOf(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(textOf(value));
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <TextInput
        testID={`tc-${c.id}-o-so`}
        accessibilityLabel={`${c.name}${unit ? `, ${unit}` : ''}`}
        keyboardType="decimal-pad"
        value={text}
        placeholder="Nhập số"
        placeholderTextColor={C.textFaint}
        onChangeText={(t) => {
          const s = t.replace(/[^0-9.,]/g, '');
          setText(s);
          const n = Number(s.replace(',', '.'));
          onChange(s === '' || !Number.isFinite(n) ? null : mm ? mmToCm(n) : n);
        }}
        style={[
          {
            width: 130,
            minHeight: 48,
            borderWidth: error ? 2 : 1,
            borderColor: error ? C.red : C.cardBorder,
            borderRadius: radius.s,
            paddingHorizontal: space.m,
            fontSize: T.body,
            color: C.text,
          },
          numeric,
        ]}
      />
      {unit ? <Text style={{ color: C.textBody, fontWeight: '600' }}>{unit}</Text> : null}
    </View>
  );
}

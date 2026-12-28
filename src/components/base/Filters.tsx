import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Sheet } from '@/components/base/Sheet';
import { Text } from '@/components/base/Text';
import { Button, Card, Muted } from '@/components/base/ui';
import { C, numeric, space, T, radius } from '@/theme';

/**
 * Bộ lọc thu gọn dùng chung.
 * - FilterBar: một hàng gồm ô tìm và nút "Lọc (n)"; dưới là ActiveFilters (chỉ chip của tiêu chí đang áp dụng, một hàng cuộn ngang, chạm × để bỏ).
 * - FilterSheet: bảng trượt từ đáy. Mỗi tiêu chí một hàng (tên bên trái, giá trị đang chọn bên phải); chạm hàng mới mở danh sách lựa chọn
 *   (radio cho chọn một, ô kiểm cho chọn nhiều). Sửa trên bản nháp: chỉ Áp dụng mới đổi bộ lọc; đóng bảng là hủy thay đổi chưa áp dụng.
 *   Đặt lại đưa bản nháp về mặc định; nút Áp dụng cố định ở chân bảng.
 * - DataOverview: khối số liệu nhỏ một hàng; chạm mở bảng chi tiết do màn gọi truyền vào.
 * Cấu hình tiêu chí và cách lọc do từng màn giữ (FilterDef); thành phần này không biết nghiệp vụ.
 */
export type FilterOption = {
  value: string;
  label: string;
  /** Tên ngắn cho hàng tóm tắt và chip; danh sách lựa chọn luôn hiện label đầy đủ. */ short?: string;
};
export type FilterDef = {
  /** Danh sách phụ thuộc lựa chọn chưa áp dụng trong cùng bảng lọc. */
  optionsFor?: (draft: FilterValues) => FilterOption[];
  resetOnChange?: string[];
  key: string;
  label: string;
  options: FilterOption[];
  /** Giá trị mặc định (không lọc) của tiêu chí chọn một; mặc định 'all'. */
  defaultValue?: string;
  /** Tiêu chí chọn nhiều: giá trị là mảng, mảng rỗng là không lọc. */
  multi?: boolean;
  /** Khi chưa có lựa chọn nào (ví dụ chưa xác định bệnh nhân): câu ngắn thay giá trị, hàng không bấm được. */
  emptyHint?: string;
};
export type FilterValue = string | string[];
export type FilterValues = Record<string, FilterValue>;

const defaultOf = (d: FilterDef): FilterValue => (d.multi ? [] : (d.defaultValue ?? 'all'));
export const filterDefaults = (defs: FilterDef[]): FilterValues =>
  Object.fromEntries(defs.map((d) => [d.key, defaultOf(d)]));
export const isFilterActive = (d: FilterDef, v: FilterValue | undefined) =>
  d.multi ? Array.isArray(v) && v.length > 0 : v !== undefined && v !== defaultOf(d);
const optionText = (d: FilterDef, v: string, full = false) => {
  const o = d.options.find((x) => x.value === v);
  return o ? (full ? o.label : (o.short ?? o.label)) : v;
};
export function filterValueText(d: FilterDef, v: FilterValue | undefined, full = false): string {
  if (d.multi) {
    const arr = Array.isArray(v) ? v : [];
    if (!arr.length) return 'Tất cả';
    return arr.length === 1 ? optionText(d, arr[0], full) : `${arr.length} mục`;
  }
  return optionText(d, typeof v === 'string' ? v : (defaultOf(d) as string), full);
}
export const activeFilterCount = (defs: FilterDef[], values: FilterValues) =>
  defs.filter((d) => isFilterActive(d, values[d.key])).length;

export function NoFilterResults({ text, onClear }: { text: string; onClear: () => void }) {
  return (
    <Card flat style={{ gap: space.m }}>
      <Muted style={{ textAlign: 'center' }}>{text}</Muted>
      <Button label="Xóa tất cả bộ lọc" variant="secondary" icon="refresh-outline" onPress={onClear} />
    </Card>
  );
}

export function FilterButton({
  count,
  onPress,
  testID = 'nut-loc',
}: {
  count: number;
  onPress: () => void;
  testID?: string;
}) {
  const on = count > 0;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={on ? `Lọc, ${count} tiêu chí đang áp dụng` : 'Lọc'}
      style={({ pressed }) => ({
        minHeight: 48,
        minWidth: 48,
        paddingHorizontal: space.m,
        borderRadius: radius.m,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.s,
        backgroundColor: on ? C.primary : pressed ? C.primarySoft : C.card,
        borderWidth: 1,
        borderColor: on ? C.primary : C.border,
      })}
    >
      <Ionicons name="funnel-outline" size={18} color={on ? C.onPrimary : C.primary} />
      <Text style={[{ color: on ? C.onPrimary : C.primary, fontWeight: '700' }, numeric]}>
        {on ? `Lọc (${count})` : 'Lọc'}
      </Text>
    </Pressable>
  );
}

export function ActiveFilters({
  defs,
  values,
  onClear,
  testID = 'loc-dang-dung',
  extra = [],
}: {
  defs: FilterDef[];
  values: FilterValues;
  onClear: (key: string) => void;
  testID?: string;
  extra?: ExtraChip[];
}) {
  const active = defs.filter((d) => isFilterActive(d, values[d.key]));
  if (!active.length && !extra.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      testID={testID}
      contentContainerStyle={{ gap: space.s, paddingVertical: space.xxs }}
      keyboardShouldPersistTaps="handled"
    >
      {active.map((d) => {
        const v = filterValueText(d, values[d.key]);
        return (
          <Pressable
            key={d.key}
            testID={`loc-chip-${d.key}`}
            onPress={() => onClear(d.key)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Bỏ lọc ${d.label}: ${filterValueText(d, values[d.key], true)}`}
            style={({ pressed }) => ({
              minHeight: 36,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.xs,
              paddingLeft: space.m,
              paddingRight: space.s,
              borderRadius: 18,
              backgroundColor: pressed ? C.primarySoft : C.card,
              borderWidth: 1,
              borderColor: C.primary,
            })}
          >
            <Text style={{ color: C.primary, fontWeight: '600', fontSize: T.small, maxWidth: 200 }}>{v}</Text>
            <Ionicons name="close" size={16} color={C.primary} />
          </Pressable>
        );
      })}
      {extra.map((c) => (
        <Pressable
          key={c.key}
          testID={`loc-chip-${c.key}`}
          onPress={c.onClear}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={c.a11y}
          style={({ pressed }) => ({
            minHeight: 36,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.xs,
            paddingLeft: space.m,
            paddingRight: space.s,
            borderRadius: 18,
            backgroundColor: pressed ? C.primarySoft : C.card,
            borderWidth: 1,
            borderColor: C.primary,
          })}
        >
          <Ionicons name="swap-vertical" size={14} color={C.primary} />
          <Text style={{ color: C.primary, fontWeight: '600', fontSize: T.small, maxWidth: 200 }}>{c.label}</Text>
          <Ionicons name="close" size={16} color={C.primary} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Ô tìm, nút Lọc và hàng chip đang áp dụng. search là ô tìm của màn (giữ nhãn đọc màn hình và placeholder riêng). */
/** Chip phụ do màn truyền vào (ví dụ thứ tự sắp xếp đang dùng), cùng hàng với chip bộ lọc; chạm để bỏ. */
export type ExtraChip = { key: string; label: string; a11y: string; onClear: () => void };

/**
 * Extra là nút đặt cạnh nút Lọc (ví dụ nút Sắp xếp), chips là chip phụ hiện cùng hàng chip bộ lọc,
 * để tìm, lọc, sắp xếp nằm chung một khu vực.
 */
export function FilterBar({
  search,
  defs,
  values,
  onOpen,
  onClear,
  extra,
  chips = [],
}: {
  search: ReactNode;
  defs: FilterDef[];
  values: FilterValues;
  onOpen: () => void;
  onClear: (key: string) => void;
  extra?: ReactNode;
  chips?: ExtraChip[];
}) {
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <View style={{ flex: 1 }}>{search}</View>
        <FilterButton count={activeFilterCount(defs, values)} onPress={onOpen} />
        {extra}
      </View>
      <ActiveFilters defs={defs} values={values} onClear={onClear} extra={chips} />
    </View>
  );
}

/** Một hàng tiêu chí: tên trái, giá trị phải, mũi tên. */
export function FilterField({
  def,
  value,
  onPress,
}: {
  def: FilterDef;
  value: FilterValue | undefined;
  onPress: () => void;
}) {
  const empty = !def.options.length;
  const active = isFilterActive(def, value);
  const text = empty ? (def.emptyHint ?? 'Không có lựa chọn') : filterValueText(def, value);
  return (
    <Pressable
      testID={`loc-${def.key}`}
      disabled={empty}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: empty }}
      accessibilityLabel={`${def.label}: ${empty ? text : filterValueText(def, value, true)}`}
      style={({ pressed }) => ({
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        paddingVertical: space.s,
        borderBottomWidth: 1,
        borderBottomColor: C.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: C.text, fontWeight: '600' }}>{def.label}</Text>
      <Text
        style={{
          flex: 1,
          textAlign: 'right',
          color: empty ? C.textFaint : active ? C.primary : C.textSoft,
          fontWeight: active ? '700' : '400',
        }}
      >
        {text}
      </Text>
      {!empty && <Ionicons name="chevron-forward" size={18} color={C.textFaint} />}
    </Pressable>
  );
}

/** Danh sách lựa chọn của một tiêu chí: radio (chọn một) hoặc ô kiểm (chọn nhiều). Mỗi hàng cao tối thiểu 48. */
export function FilterOptionList({
  def,
  value,
  onChange,
}: {
  def: FilterDef;
  value: FilterValue | undefined;
  onChange: (v: FilterValue) => void;
}) {
  const arr = Array.isArray(value) ? value : [];
  return (
    <View accessibilityRole={def.multi ? undefined : 'radiogroup'} testID={`ds-loc-${def.key}`}>
      {def.options.map((o) => {
        const on = def.multi ? arr.includes(o.value) : value === o.value;
        const icon = def.multi ? (on ? 'checkbox' : 'square-outline') : on ? 'radio-button-on' : 'radio-button-off';
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(def.multi ? (on ? arr.filter((x) => x !== o.value) : [...arr, o.value]) : o.value)}
            accessibilityRole={def.multi ? 'checkbox' : 'radio'}
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on }}
            aria-checked={on}
            style={({ pressed }) => ({
              minHeight: 48,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.m,
              paddingVertical: space.s,
              borderBottomWidth: 1,
              borderBottomColor: C.border,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name={icon} size={22} color={on ? C.primary : C.textFaint} />
            <Text style={{ flex: 1, color: C.text, fontWeight: on ? '700' : '400' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Bảng bộ lọc. Chỉ dựng khi mở, nên bản nháp lấy lại từ bộ lọc đang áp dụng mỗi lần mở. */
export function FilterSheet(props: {
  visible: boolean;
  defs: FilterDef[];
  values: FilterValues;
  onApply: (v: FilterValues) => void;
  onClose: () => void;
  testID?: string;
}) {
  return props.visible ? <FilterSheetBody {...props} /> : null;
}

function FilterSheetBody({
  defs: baseDefs,
  values,
  onApply,
  onClose,
  testID = 'bang-loc',
}: {
  defs: FilterDef[];
  values: FilterValues;
  onApply: (v: FilterValues) => void;
  onClose: () => void;
  testID?: string;
}) {
  const [draft, setDraft] = useState<FilterValues>(values);
  const [editing, setEditing] = useState<string | null>(null);
  const defs = baseDefs.map((d) => (d.optionsFor ? { ...d, options: d.optionsFor(draft) } : d));
  const def = defs.find((d) => d.key === editing);
  const set = (k: string, v: FilterValue) =>
    setDraft((x) => {
      if (x[k] === v) return x;
      const next = { ...x, [k]: v };
      for (const d of defs) if (def?.resetOnChange?.includes(d.key)) next[d.key] = defaultOf(d);
      return next;
    });
  const changed = activeFilterCount(defs, draft) > 0;
  return (
    <Sheet
      visible
      title={def ? def.label : 'Bộ lọc'}
      onClose={onClose}
      testID={testID}
      headerRight={
        !def ? (
          <Pressable
            testID="loc-dat-lai"
            disabled={!changed}
            onPress={() => setDraft(filterDefaults(defs))}
            accessibilityRole="button"
            accessibilityLabel="Đặt lại bộ lọc"
            accessibilityState={{ disabled: !changed }}
            style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: space.s }}
          >
            <Text style={{ color: changed ? C.primary : C.textFaint, fontWeight: '600' }}>Đặt lại</Text>
          </Pressable>
        ) : null
      }
      footer={
        def ? (
          <Button
            label={def.multi ? 'Xong' : 'Quay lại bộ lọc'}
            variant="secondary"
            icon="chevron-back"
            onPress={() => setEditing(null)}
          />
        ) : (
          <Button
            label="Áp dụng"
            icon="checkmark"
            onPress={() => {
              onApply(draft);
              onClose();
            }}
          />
        )
      }
    >
      {def ? (
        <FilterOptionList
          def={def}
          value={draft[def.key]}
          onChange={(v) => {
            set(def.key, v);
            if (!def.multi) setEditing(null);
          }}
        />
      ) : (
        <View>
          {defs.map((d) => (
            <FilterField key={d.key} def={d} value={draft[d.key]} onPress={() => setEditing(d.key)} />
          ))}
        </View>
      )}
    </Sheet>
  );
}

/** Tổng quan dữ liệu thu gọn: tiêu đề, vài số chính một hàng; chạm mở bảng chi tiết (children nhận hàm đóng). */
export function DataOverview({
  title,
  items,
  scope,
  children,
  testID = 'tong-quan-du-lieu',
}: {
  title: string;
  items: { label: string; value: number; testID?: string }[];
  scope: string;
  children: (close: () => void) => ReactNode;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        testID={testID}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${items.map((i) => `${i.label} ${i.value}`).join(', ')}. Mở chi tiết`}
        style={({ pressed }) => ({
          backgroundColor: pressed ? C.primarySoft : C.card,
          borderRadius: radius.m,
          borderWidth: 1,
          borderColor: C.border,
          paddingHorizontal: space.m,
          paddingVertical: space.s,
          gap: space.s,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 28 }}>
          <Text style={{ flex: 1, color: C.navy, fontWeight: '700' }}>{title}</Text>
          <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
        </View>
        <View style={{ flexDirection: 'row' }}>
          {items.map((i) => (
            <View key={i.label} testID={i.testID} style={{ flex: 1, alignItems: 'center' }}>
              <Text style={[{ color: C.text, fontSize: T.titleL, lineHeight: 26, fontWeight: '700' }, numeric]}>
                {String(i.value)}
              </Text>
              <Text style={{ color: C.textSoft, fontSize: T.small, textAlign: 'center' }}>{i.label}</Text>
            </View>
          ))}
        </View>
      </Pressable>
      <Sheet visible={open} title={title} onClose={() => setOpen(false)} testID={`${testID}-chi-tiet`}>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{scope}</Text>
        {children(() => setOpen(false))}
      </Sheet>
    </>
  );
}

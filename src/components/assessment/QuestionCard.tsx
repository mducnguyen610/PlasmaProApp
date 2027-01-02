/**
 * Mỗi câu hỏi của phiếu thu gọn được. Đứng riêng thì là một thẻ; nằm trong QuestionSheet thì chỉ cách nhau bằng đường kẻ mảnh.
 * - ChoiceGrid: lựa chọn là viên bo tròn rộng theo chữ, xếp nối tiếp và tự xuống dòng. Lựa chọn loại trừ ("Không có") đứng riêng hàng đầu
 *   khi danh sách dài. Thang số giữ lưới sáu cột bằng nhau.
 * - Trả lời xong chỉ thêm dấu tích tròn xanh lá cạnh tên câu hỏi, thẻ không đổi màu. Còn thiếu thì viền đỏ và chữ "Chưa chọn".
 * Ô nhìn thấy cao 40, vùng chạm cao 48. Ô đang chọn đổi nền đặc, chữ trắng và đậm hơn, không chỉ dựa vào sắc màu.
 */
import { AppIcon } from '@/components/base/AppIcon';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { InfoButton, NumberInput } from '@/components/assessment/CriteriaParts';
import { WoundSketch } from '@/components/assessment/WoundSketch';
import { Text } from '@/components/base/Text';
import { Card, Notice } from '@/components/base/ui';
import {
  entryFor,
  resultText,
  STATUS_LABEL,
  toggleOption,
  type CriterionValue,
  type DraftEntry,
  type Effective,
} from '@/lib/assessment/criteriaAssessment';
import { activeOptions, type CatalogCriterion } from '@/lib/assessment/criteriaCatalog';
import { gridRows } from '@/lib/typography';
import { C, numeric, radius, radiusExtra, size, space, T } from '@/theme';

/** Câu còn thiếu: viền đỏ quanh thẻ câu hỏi. */
export const cardError = { borderWidth: 2, borderColor: C.red } as const;
const CARD_EDGE = space.l + space.m;
const GAP = 6;

export interface Choice {
  code: string;
  label: string;
  dot?: string;
  note?: string;
  /** Nhóm của lựa chọn khi danh sách được chia nhóm. */
  section?: string;
  disabled?: boolean;
}
/** "Không rõ", "Chưa đủ dữ liệu": viên viền mảnh đứng cuối các lựa chọn, tách khỏi câu trả lời thật. */
interface Escape {
  testID: string;
  name: string;
  label: string;
  on: boolean;
  onPress: () => void;
}

export function ChoiceGrid({
  items,
  value,
  onPick,
  multi,
  wide,
  columns,
  testID,
  label,
  disabled,
  escapes,
}: {
  items: Choice[];
  value: CriterionValue;
  onPick: (code: string) => void;
  multi?: boolean;
  /** Mã lựa chọn chiếm cả hàng đầu. */
  wide?: string;
  columns?: number;
  testID?: string;
  label?: string;
  disabled?: boolean;
  escapes?: ReactNode;
}) {
  const { width, fontScale } = useWindowDimensions();
  // Sáu ô ngắn một hàng: khe hẹp hơn để ô vẫn đủ 44 dp ở máy 320.
  const gap = columns === 6 ? space.xs : GAP;
  const [measured, setMeasured] = useState(0);
  const available = measured || Math.min(width, size.maxContent) - 2 * CARD_EDGE;
  const first = items.find((o) => o.code === wide);
  const rest = items.filter((o) => o !== first);
  const { columns: cols, rows } = gridRows(
    rest.map((o) => o.label + (o.note ? ' ' + o.note : '') + (o.dot ? '   ' : '')),
    available,
    fontScale,
    columns,
  );
  const flow = !columns;
  const sections = [...new Set(rest.map((o) => o.section))];
  const cell = (available - gap * (cols - 1)) / cols;
  const on = (code: string) => (Array.isArray(value) ? value.includes(code) : value === code);
  const box = (o: Choice, span: number) => {
    const picked = on(o.code);
    return (
      <Pressable
        key={o.code}
        testID={testID ? `${testID}-${o.code}` : undefined}
        disabled={disabled || o.disabled}
        onPress={() => onPick(o.code)}
        accessibilityRole={multi ? 'checkbox' : 'radio'}
        accessibilityLabel={`${o.label}${o.note ? ' ' + o.note : ''}${picked ? ', đang chọn' : ''}`}
        accessibilityState={{ checked: picked, disabled: disabled || o.disabled }}
        aria-checked={picked}
        style={({ pressed }) => ({
          width: flow ? undefined : cell * span + gap * (span - 1),
          maxWidth: '100%',
          minWidth: flow ? size.touch : undefined,
          minHeight: 48,
          paddingVertical: space.xs,
          opacity: o.disabled && !picked ? 0.5 : pressed ? 0.8 : 1,
        })}
      >
        <View
          style={{
            flexGrow: 1,
            minHeight: 40,
            paddingHorizontal: flow ? space.m : 0,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: space.xs,
            borderRadius: flow ? radiusExtra.pill : radius.m,
            backgroundColor: picked ? C.primary : C.surfaceMuted,
          }}
        >
          {o.dot ? (
            <View
              style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor: o.dot,
                borderWidth: picked ? 1 : 0,
                borderColor: C.onPrimary,
              }}
            />
          ) : null}
          <Text
            style={[
              {
                flexShrink: 1,
                textAlign: 'center',
                fontSize: T.small,
                color: picked ? C.onPrimary : C.text,
                fontWeight: picked ? '700' : '600',
              },
              numeric,
            ]}
          >
            {o.label}
            {o.note ? ` ${o.note}` : ''}
          </Text>
        </View>
      </Pressable>
    );
  };
  return (
    <View
      accessibilityRole={multi ? undefined : 'radiogroup'}
      accessibilityLabel={label}
      onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}
    >
      {first ? (
        <View style={flow ? { flexDirection: 'row', flexWrap: 'wrap', columnGap: gap } : null}>
          {box(first, cols)}
          {flow && sections.length > 1 ? escapes : null}
        </View>
      ) : null}
      {flow
        ? sections.map((name, i) => (
            <View key={name ?? ''} accessibilityLabel={name}>
              {name ? (
                <Text style={{ color: C.textBody, fontSize: T.caption, fontWeight: '600', marginTop: space.xs }}>
                  {name}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gap }}>
                {rest.filter((o) => o.section === name).map((o) => box(o, 1))}
                {i === sections.length - 1 && !(first && sections.length > 1) ? escapes : null}
              </View>
            </View>
          ))
        : null}
      {(flow ? [] : rows).map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap }}>
          {row.map(({ index, span }) => box(rest[index], span))}
        </View>
      ))}
    </View>
  );
}

const InSheet = createContext(false);

/** Các câu của một bước nằm chung một thẻ trắng. Câu hỏi bên trong bỏ khung riêng, chỉ kẻ một đường mảnh ở trên. */
export function QuestionSheet({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <Card testID={testID} style={{ gap: 0, paddingVertical: space.xs, paddingHorizontal: space.m }}>
      {/* Kéo lên một điểm và cắt đi để câu đầu không có đường kẻ sát mép thẻ. */}
      <View style={{ overflow: 'hidden', marginHorizontal: -space.s, paddingHorizontal: space.s }}>
        <View style={{ marginTop: -1 }}>
          <InSheet value>{children}</InSheet>
        </View>
      </View>
    </Card>
  );
}

export function QuestionCard({
  title,
  answered,
  optional,
  action,
  note,
  mismatch,
  previous,
  error,
  summary,
  children,
  testID,
}: {
  title: string;
  answered?: boolean;
  optional?: boolean;
  action?: ReactNode;
  note?: string | null;
  /** Câu này không khớp câu khác: nhắc xem lại, không chặn lưu. */
  mismatch?: string | null;
  previous?: string | null;
  error?: string | null;
  /** Câu trả lời đang chọn, hiện khi thẻ đã thu. */ summary?: string | null;
  children?: ReactNode;
  testID?: string;
}) {
  // Mỗi câu một thẻ, mở sẵn, chỉ thu khi bác sĩ tự chạm. Câu còn thiếu luôn mở.
  const [shut, setShut] = useState(false);
  const open = !shut || !!error;
  const plain = useContext(InSheet);
  const { fontScale } = useWindowDimensions();
  const Box = plain ? View : Card;
  return (
    <Box
      testID={testID}
      style={[
        { gap: space.xs, paddingVertical: space.s, paddingHorizontal: plain ? 0 : space.m },
        plain ? { borderTopWidth: 1, borderTopColor: C.divider } : null,
        // Khung đỏ của câu thiếu lấn ra lề thẻ để chữ không bị đẩy lệch.
        error
          ? [
              cardError,
              plain ? { borderRadius: radius.m, marginHorizontal: -space.s, paddingHorizontal: space.s } : null,
            ]
          : null,
      ]}
    >
      {/* Tên câu tự xuống dòng trong phần của nó, nên nút (i) đứng yên khi câu được trả lời. */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: fontScale > 1.2 ? 'wrap' : 'nowrap',
          alignItems: 'center',
          columnGap: space.s,
          minHeight: 36,
        }}
      >
        <Pressable
          testID={testID ? `thu-${testID}` : undefined}
          onPress={() => setShut(open)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          aria-expanded={open}
          accessibilityLabel={`${title}${answered ? ', đã trả lời' : ''}`}
          style={{
            flexGrow: 1,
            flexShrink: 1,
            minHeight: size.touch,
            marginVertical: -space.xs,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.xs,
          }}
        >
          <Text
            accessibilityRole="header"
            style={{ flexShrink: 1, color: C.text, fontWeight: '700', fontSize: T.label }}
          >
            {title}
            {optional ? (
              <Text style={{ color: C.textSoft, fontWeight: '400', fontSize: T.small }}> · Tùy chọn</Text>
            ) : null}
          </Text>
          {/* Dấu đã trả lời thay chỗ mũi tên, không thêm bề rộng. Câu đã thu vẫn hiện mũi tên để mở lại. */}
          {answered ? <AppIcon name="checkmark-circle" size={20} color={C.green} /> : null}
          {!answered || !open ? (
            <AppIcon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={C.textSoft} />
          ) : null}
        </Pressable>
        {open ? action : null}
      </View>
      {!open && summary ? <Text style={[{ color: C.text, fontSize: T.small }, numeric]}>{summary}</Text> : null}
      {error || previous ? (
        <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>
          {error ? (
            <Text accessibilityLiveRegion="polite" style={{ color: C.red, fontWeight: '700' }}>
              {error}
            </Text>
          ) : null}
          {error && previous ? ' · ' : ''}
          {previous}
        </Text>
      ) : null}
      {open && note ? <Text style={{ color: C.textBody, fontSize: T.small }}>{note}</Text> : null}
      {mismatch ? (
        <View testID={testID ? `nhac-${testID}` : undefined}>
          <Notice>{mismatch}</Notice>
        </View>
      ) : null}
      {open ? children : null}
    </Box>
  );
}

/**
 * Chữ ngắn của "Không thể đánh giá".
 * Giá trị lưu và phiếu đã lưu vẫn ghi đủ "Không thể đánh giá".
 */
export const UNSURE_SHORT = 'Không rõ';

/** Lựa chọn "Không rõ", bật tắt được. Viền mảnh để khác câu trả lời; không dùng dấu tích để khỏi lẫn với dấu đã trả lời. */
export function EscapeChoice({ label, on, onPress, name, testID }: Escape) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={`${name}: ${label}`}
      style={({ pressed }) => ({
        minHeight: 48,
        paddingVertical: space.xs,
        justifyContent: 'center',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View
        style={{
          minHeight: 40,
          justifyContent: 'center',
          paddingHorizontal: space.m,
          borderRadius: radiusExtra.pill,
          borderWidth: 1,
          borderColor: on ? C.primary : C.cardBorder,
          backgroundColor: on ? C.primary : C.card,
        }}
      >
        <Text style={{ fontSize: T.small, color: on ? C.onPrimary : C.textBody, fontWeight: on ? '700' : '600' }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** Thang 0 đến 10 trong hai hàng sáu cột, số cuối kéo hết hàng. */
export function ScaleGrid({
  min = 0,
  max = 10,
  value,
  onPick,
  testID,
  label,
}: {
  min?: number;
  max?: number;
  value: number | null;
  onPick: (n: number) => void;
  testID?: string;
  label?: string;
}) {
  const nums = Array.from({ length: max - min + 1 }, (_, i) => String(min + i));
  return (
    <ChoiceGrid
      label={label}
      testID={testID}
      columns={nums.length > 6 ? 6 : nums.length}
      items={nums.map((n) => ({ code: n, label: n }))}
      value={value === null ? null : String(value)}
      onPick={(n) => onPick(Number(n))}
    />
  );
}

/** Nút (i) cạnh tên câu: cách khám và nghĩa của từng lựa chọn, kèm hình mặt cắt với câu về bờ và hốc. */
function Definitions({ c }: { c: CatalogCriterion }) {
  const rows = activeOptions(c).filter((o) => o.hint);
  const sketch = c.id === 'size-undermining';
  if (!c.description && !rows.length) return null;
  return (
    <InfoButton testID={`tc-${c.id}-giai-thich`} title={c.name} text={c.description}>
      {sketch ? <WoundSketch kind="undermined" /> : null}
      {rows.map((o) => (
        <View key={o.code} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          {c.id === 'size-edge' ? <WoundSketch kind={o.code} /> : null}
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontWeight: '700' }}>{o.label}</Text>
            <Text style={{ color: C.textBody, fontSize: T.small }}>{o.hint}</Text>
          </View>
        </View>
      ))}
    </InfoButton>
  );
}

/** Một tiêu chí của danh mục dưới dạng thẻ câu hỏi. decorate: chấm màu và tỷ lệ của loại mô. */
export function CriterionCard({
  c,
  title,
  ef,
  onChange,
  previous,
  error,
  note,
  mismatch,
  decorate,
  hasPrevious = true,
  pus = null,
  children,
}: {
  c: CatalogCriterion;
  /** Câu hỏi viết cho người điền, khi tên mục trong phiếu lưu là danh từ. */ title?: string;
  ef: Effective;
  onChange: (e: DraftEntry | null) => void;
  previous?: string | null;
  error?: string | null;
  note?: string | null;
  mismatch?: string | null;
  decorate?: (code: string) => Pick<Choice, 'dot' | 'note'>;
  /** Lần khám đầu: ẩn các lựa chọn so với lần trước. */
  hasPrevious?: boolean;
  /** Câu tính chất dịch tiết đã cho biết có mủ hay không. null: chưa biết, bác sĩ tự chọn "Chảy mủ". */
  pus?: boolean | null;
  children?: ReactNode;
}) {
  const value = ef.status === 'assessed' || ef.status === 'no_sign' ? ef.value : null;
  const locked = ef.auto === 'linked';
  const picked = (code: string) => (Array.isArray(value) ? value.includes(code) : value === code);
  const all = activeOptions(c).concat((c.options ?? []).filter((o) => o.inactive && picked(o.code)));
  // "Chưa đủ dữ liệu" của câu so sánh đứng cuối các lựa chọn, thay cho "Không thể đánh giá".
  const unsure = c.firstVisit ? all.find((o) => o.code === c.firstVisit) : undefined;
  const options = all.filter(
    (o) =>
      o !== unsure &&
      (picked(o.code) || ((hasPrevious || !o.needsPrevious) && !(pus === false && o.code === 'purulent'))),
  );
  const multi = c.kind === 'multi';
  const pick = (v: CriterionValue) => onChange(v === null || (Array.isArray(v) && !v.length) ? null : entryFor(c, v));
  const none = multi && options.length > 4 ? options.find((o) => o.noSign)?.code : undefined;
  const toggle = (status: 'unable' | 'not_applicable') =>
    onChange(ef.status === status ? null : { status, value: null });
  const links = locked ? null : unsure ? (
    <EscapeChoice
      testID={`tc-${c.id}-${unsure.code}`}
      name={c.name}
      label={unsure.label}
      on={value === unsure.code}
      onPress={() => pick(value === unsure.code ? null : unsure.code)}
    />
  ) : (
    <>
      {c.allowNA && !c.applyIf && !c.applyAny ? (
        <EscapeChoice
          testID={`tc-${c.id}-not_applicable`}
          name={c.name}
          label={STATUS_LABEL.not_applicable}
          on={ef.status === 'not_applicable'}
          onPress={() => toggle('not_applicable')}
        />
      ) : null}
      <EscapeChoice
        testID={`tc-${c.id}-unable`}
        name={c.name}
        label={UNSURE_SHORT}
        on={ef.status === 'unable'}
        onPress={() => toggle('unable')}
      />
    </>
  );
  const answer = () => {
    switch (c.kind) {
      case 'yes_no':
        return (
          <ChoiceGrid
            label={c.name}
            testID={`tc-${c.id}`}
            items={[
              { code: 'no', label: 'Không' },
              { code: 'yes', label: 'Có' },
            ]}
            value={value === true ? 'yes' : value === false ? 'no' : null}
            onPick={(k) => pick(k === 'yes')}
            escapes={links}
          />
        );
      case 'single':
      case 'multi':
        return (
          <ChoiceGrid
            label={c.name}
            testID={`tc-${c.id}`}
            multi={multi}
            wide={none}
            disabled={locked}
            escapes={links}
            items={options.map((o) => ({
              ...o,
              ...(pus && (o.code === 'purulent' || o.noSign) ? { disabled: true } : {}),
              ...decorate?.(o.code),
            }))}
            value={value}
            onPick={(k) => pick(multi ? toggleOption(c, value, k) : k)}
          />
        );
      case 'scale':
        return (
          <ScaleGrid
            label={c.name}
            testID={`tc-${c.id}`}
            min={c.min}
            max={c.max}
            value={typeof value === 'number' ? value : null}
            onPick={pick}
          />
        );
      case 'number':
      case 'percent':
        return (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m }}>
            <NumberInput c={c} value={typeof value === 'number' ? value : null} onChange={pick} error={!!error} />
            {links}
          </View>
        );
      default:
        return null;
    }
  };
  const empty = ef.status === 'empty' || (Array.isArray(value) && !value.length);
  const summary =
    ef.status === 'unable' || ef.status === 'not_applicable'
      ? STATUS_LABEL[ef.status]
      : value === null
        ? null
        : resultText({ status: ef.status, value: ef.value, unit: ef.unit }, c);
  return (
    <QuestionCard
      summary={summary}
      testID={`tieu-chi-${c.id}`}
      title={title ?? c.name}
      answered={!empty && !error}
      optional={!c.required}
      action={
        <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 'auto', gap: space.xs }}>
          <Definitions c={c} />
          {c.kind === 'scale' ? links : null}
        </View>
      }
      error={error ? (empty ? (c.kind === 'number' ? 'Chưa nhập' : 'Chưa chọn') : error) : null}
      note={note}
      mismatch={mismatch}
      previous={previous ? `Lần trước: ${previous}` : null}
    >
      {answer()}
      {children}
    </QuestionCard>
  );
}

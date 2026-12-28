/**
 * Hồ sơ diễn tiến: các phần dùng chung của hồ sơ.
 * - IssueNotice: thông điệp lỗi theo bảng tra cứu chung (errorCatalog.ts) kèm nút hành động ngay tại màn xảy ra lỗi.
 * - UndoNotice: thông báo ngay sau thao tác có nút Hoàn tác.
 * - ReasonSheet: bảng nhập lý do (bắt buộc), gợi ý lý do, ghi chú; dùng cho kết thúc theo dõi, mở lại, khôi phục.
 * - ArchiveSheet: hộp thoại lưu trữ hồ sơ: lý do, ngày hiệu lực, ô xác nhận nêu hệ quả, máy đang giữ, phác đồ đang mở.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Sheet } from '@/components/base/Sheet';
import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { boxText, Bullets, Button, Field, Muted, Notice } from '@/components/base/ui';
import { notify } from '@/lib/dialog';
import { ACTION_LABEL, issue, type IssueAction, type IssueCode } from '@/lib/errorCatalog';
import { fmtDate, maskDateInput } from '@/lib/format';
import { revisitDateBlocker } from '@/lib/wound/woundStatus';
import { C, T, radius, space } from '@/theme';

export function IssueNotice({
  code,
  onAction,
  actions,
  testID,
  tone = 'amber',
}: {
  code: IssueCode;
  onAction?: Partial<Record<IssueAction, () => void>>;
  actions?: IssueAction[];
  testID?: string;
  tone?: 'amber' | 'red' | 'gray' | 'blue';
}) {
  const e = issue(code);
  const run = (a: IssueAction) => {
    if (a === 'open_settings' && !onAction?.open_settings) {
      void Linking.openSettings().catch(() => {});
      return;
    }
    onAction?.[a]?.();
  };
  const shown = (actions ?? e.actions).filter((a) => a === 'open_settings' || onAction?.[a]);
  const K = useInk();
  return (
    <View testID={testID ?? `su-co-${code}`} accessibilityRole="alert" style={{ gap: space.s }}>
      <Notice tone={tone} icon="alert-circle-outline">
        <Text style={{ color: K.text, fontWeight: '700' }}>{e.problem}</Text>
        {'\n'}
        <Text style={{ color: K.textBody }}>{e.meaning}</Text>
        {'\n'}
        <Text style={{ color: K.textBody }}>{`Cách xử lý: ${e.fix}`}</Text>
      </Notice>
      {shown.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {shown.map((a) => (
            <Button
              key={a}
              label={ACTION_LABEL[a]}
              variant="secondary"
              onPress={() => run(a)}
              style={{ flexGrow: 1 }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function UndoNotice({
  text,
  onUndo,
  onClose,
  busy,
  testID = 'thong-bao-hoan-tac',
}: {
  text: string;
  onUndo: () => void;
  onClose: () => void;
  busy?: boolean;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        padding: space.m,
        borderRadius: radius.m,
        backgroundColor: C.greenSoft,
      }}
    >
      <Ionicons name="checkmark-circle" size={20} color={C.green} />
      <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{text}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hoàn tác"
        disabled={busy}
        onPress={onUndo}
        style={{
          minHeight: 44,
          minWidth: 44,
          paddingHorizontal: space.s,
          justifyContent: 'center',
          opacity: busy ? 0.5 : 1,
        }}
      >
        <Text style={{ color: C.primary, fontWeight: '700', textDecorationLine: 'underline' }}>Hoàn tác</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đóng thông báo"
        onPress={onClose}
        style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="close" size={20} color={C.textSoft} />
      </Pressable>
    </View>
  );
}

function Suggestions({ items, onPick }: { items: readonly string[]; onPick: (s: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {items.map((s) => (
        <Pressable
          key={s}
          accessibilityRole="button"
          accessibilityLabel={`Chọn lý do: ${s}`}
          onPress={() => onPick(s)}
          style={({ pressed }) => ({
            minHeight: 44,
            justifyContent: 'center',
            paddingHorizontal: space.m,
            borderRadius: 22,
            borderWidth: 1,
            borderColor: C.border,
            backgroundColor: pressed ? C.primarySoft : C.card,
          })}
        >
          <Text style={{ color: C.textBody }}>{s}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function CheckBox({
  on,
  label,
  onToggle,
  testID,
}: {
  on: boolean;
  label: string;
  onToggle: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={label}
      onPress={onToggle}
      style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-start', minHeight: 44, paddingVertical: space.s }}
    >
      <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? C.primary : C.textSoft} />
      <Text style={{ flex: 1, color: C.text }}>{label}</Text>
    </Pressable>
  );
}

/** Bảng nhập lý do. target là câu nêu đúng đối tượng (ví dụ "BN-001 · VT01 · Gót chân phải") để bác sĩ kiểm tra trước khi xác nhận. */
export function ReasonSheet({
  visible,
  title,
  target,
  consequence,
  suggestions,
  withNote,
  confirmLabel,
  onClose,
  onConfirm,
  testID,
}: {
  visible: boolean;
  title: string;
  target: string;
  consequence: string;
  suggestions?: readonly string[];
  withNote?: boolean;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (reason: string, note: string) => Promise<void>;
  testID?: string;
}) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = reason.trim().length >= 3;
  const submit = async () => {
    if (busy) return;
    if (!ok) {
      setError('Nhập lý do (ít nhất 3 ký tự).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onConfirm(reason.trim(), note.trim());
      setReason('');
      setNote('');
      onClose();
    } catch (e) {
      notify('Chưa lưu được', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      centered
      visible={visible}
      title={title}
      onClose={onClose}
      testID={testID}
      footer={
        <View style={{ gap: space.s }}>
          {error ? (
            <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>
              {error}
            </Text>
          ) : null}
          <Button label={confirmLabel} loading={busy} onPress={() => void submit()} />
        </View>
      }
    >
      <View
        testID="doi-tuong"
        style={{ padding: space.m, borderRadius: radius.m, backgroundColor: C.surfaceMuted, gap: space.xxs }}
      >
        <Text style={{ color: C.textSoft, fontSize: T.small }}>Kiểm tra đúng đối tượng</Text>
        <Text style={{ ...boxText.body, color: C.text, fontWeight: '600' }}>{target}</Text>
      </View>
      <Muted>{consequence}</Muted>
      <Field
        label="Lý do (bắt buộc)"
        value={reason}
        onChangeText={(v) => {
          setReason(v);
          setError('');
        }}
        placeholder={suggestions?.length ? 'Nhập hoặc chọn gợi ý bên dưới' : 'Nhập lý do'}
      />
      {suggestions?.length ? (
        <>
          <Text style={{ color: C.textSoft, fontSize: T.small }}>Gợi ý, danh mục lý do đang chờ duyệt</Text>
          <Suggestions
            items={suggestions}
            onPick={(s) => {
              setReason(s);
              setError('');
            }}
          />
        </>
      ) : null}
      {withNote ? (
        <Field
          label="Ghi chú"
          optional
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="Thông tin thêm nếu cần"
        />
      ) : null}
    </Sheet>
  );
}

const toIso = (dmy: string): string | null => {
  const m = dmy.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const dt = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== iso ? null : iso;
};

/** Đặt "Cần tái khám", kèm ngày hẹn nếu có. Lưu lần khám mới thì dấu tự hết. */
export function RevisitSheet({
  visible,
  target,
  today,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  target: string;
  today: string;
  onClose: () => void;
  onConfirm: (date?: string) => Promise<void>;
}) {
  const [date, setDate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    const iso = date.trim() ? toIso(date) : undefined;
    if (iso === null) {
      setError('Ngày hẹn theo dạng dd/mm/yyyy.');
      return;
    }
    const why = revisitDateBlocker(iso, today);
    if (why) {
      setError(why);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onConfirm(iso);
      setDate('');
      onClose();
    } catch (e) {
      notify('Chưa lưu được', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      centered
      visible={visible}
      title={'Đặt "Cần tái khám"?'}
      onClose={onClose}
      testID="hop-can-tai-kham"
      footer={
        <View style={{ gap: space.s }}>
          {error ? (
            <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>
              {error}
            </Text>
          ) : null}
          <Button label="Đặt dấu" loading={busy} onPress={() => void submit()} />
        </View>
      }
    >
      <Text style={{ ...boxText.body, color: C.text, fontWeight: '600' }}>{target}</Text>
      <Muted>Dấu tự hết khi lưu lần khám mới của vết này.</Muted>
      <Field
        label="Ngày hẹn"
        optional
        value={date}
        onChangeText={(v) => {
          setDate(maskDateInput(v));
          setError('');
        }}
        placeholder="dd/mm/yyyy"
        keyboardType="number-pad"
        maxLength={10}
      />
    </Sheet>
  );
}

export function ArchiveSheet({
  visible,
  record,
  today,
  blocker,
  openPlans,
  woundLines,
  suggestions,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  record: string;
  today: string;
  blocker: string | null;
  openPlans: string[];
  woundLines: string[];
  suggestions: readonly string[];
  onClose: () => void;
  onConfirm: (input: { reason: string; effectiveDate: string; confirmed: boolean }) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(fmtDate(today));
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    const iso = toIso(date);
    if (reason.trim().length < 3) {
      setError('Nhập lý do lưu trữ.');
      return;
    }
    if (!iso) {
      setError('Ngày hiệu lực theo dạng dd/mm/yyyy.');
      return;
    }
    if (!confirmed) {
      setError('Hãy đánh dấu ô đồng ý lưu trữ.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onConfirm({ reason: reason.trim(), effectiveDate: iso, confirmed });
      setReason('');
      setConfirmed(false);
      onClose();
    } catch (e) {
      notify('Chưa lưu trữ được', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };
  const consequences = [
    'Hồ sơ rời danh sách đang theo dõi và chỉ xem được. Không thêm được ảnh, phiếu đánh giá, vết thương, phác đồ hay giao máy.',
    'Dữ liệu lâm sàng giữ nguyên. Không vết nào bị đánh dấu đã liền.',
    'Có thể khôi phục hồ sơ sau. Sau khi khôi phục, cần giao lại máy và lập lại phác đồ nếu điều trị tiếp.',
  ];
  return (
    <Sheet
      centered
      visible={visible}
      title={`Lưu trữ hồ sơ này? · ${record}`}
      onClose={onClose}
      testID="hop-luu-tru"
      footer={
        <View style={{ gap: space.s }}>
          {error ? (
            <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>
              {error}
            </Text>
          ) : null}
          <Button
            label="Lưu trữ hồ sơ"
            variant="danger"
            loading={busy}
            disabled={!!blocker}
            reason={blocker ?? undefined}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      {blocker ? (
        <Notice tone="red" icon="plasma-device">
          {blocker}
        </Notice>
      ) : null}
      {openPlans.length ? (
        <Notice icon="medkit-outline">{`Đang mở: ${openPlans.join(', ')}. Phác đồ sẽ bị khóa chỉnh sửa cùng hồ sơ và bệnh nhân không điều trị được vì đã trả máy. Muốn dừng hẳn, hãy kết thúc phác đồ trước ở thẻ Phác đồ.`}</Notice>
      ) : null}
      {woundLines.length ? (
        <View testID="vet-khi-luu-tru" style={{ gap: space.xs }}>
          <Text style={{ color: C.textSoft, fontSize: T.small }}>Trạng thái vết thương được giữ nguyên</Text>
          <Bullets items={woundLines} />
        </View>
      ) : null}
      <Field
        label="Lý do (bắt buộc)"
        value={reason}
        onChangeText={(v) => {
          setReason(v);
          setError('');
        }}
        placeholder="Nhập hoặc chọn gợi ý bên dưới"
      />
      <Text style={{ color: C.textSoft, fontSize: T.small }}>Gợi ý, danh mục lý do đang chờ duyệt</Text>
      <Suggestions
        items={suggestions}
        onPick={(s) => {
          setReason(s);
          setError('');
        }}
      />
      <Field
        label="Ngày hiệu lực"
        value={date}
        onChangeText={(v) => {
          setDate(v);
          setError('');
        }}
        placeholder="dd/mm/yyyy"
        keyboardType="numbers-and-punctuation"
      />
      <View style={{ gap: space.xs }}>
        <Text style={{ color: C.textSoft, fontSize: T.small }}>Khi lưu trữ</Text>
        <Bullets items={consequences} />
      </View>
      <CheckBox
        testID="xac-nhan-luu-tru"
        on={confirmed}
        onToggle={() => setConfirmed(!confirmed)}
        label={`Đã đọc các thay đổi trên và đồng ý lưu trữ hồ sơ này`}
      />
    </Sheet>
  );
}

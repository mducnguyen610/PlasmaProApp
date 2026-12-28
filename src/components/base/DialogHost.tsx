import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useSyncExternalStore } from 'react';
import { Keyboard, View, useWindowDimensions } from 'react-native';

import { Sheet } from '@/components/base/Sheet';
import { Text } from '@/components/base/Text';
import { boxText, Button } from '@/components/base/ui';
import { currentDialog, settleDialog, subscribeDialog } from '@/lib/dialog';
import { C, space } from '@/theme';

const icons = {
  success: ['checkmark-circle', C.green],
  info: ['information-circle', C.primary],
  confirm: ['help-circle', C.primary],
  danger: ['warning', C.red],
  error: ['alert-circle', C.red],
} as const;

/** Hai nút của hộp hỏi: đứng cạnh nhau khi đủ chỗ, xếp dọc khi máy hẹp hoặc nhãn dài để chữ trong nút không xuống dòng. */
export function DialogActions({
  ok,
  cancel,
  danger,
  onOk,
  onCancel,
}: {
  ok: string;
  cancel?: string;
  danger?: boolean;
  onOk: () => void;
  onCancel: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stack = width / fontScale < 350 || ok.length > 12 || (cancel?.length ?? 0) > 10;
  const cell = stack ? undefined : { flex: 1 };
  return (
    <View style={{ flexDirection: stack ? 'column' : 'row', gap: space.s }}>
      {cancel && (
        <View style={cell}>
          <Button variant="secondary" label={cancel} onPress={onCancel} />
        </View>
      )}
      <View style={cell}>
        <Button label={ok} variant={danger ? 'dangerSolid' : 'primary'} onPress={onOk} />
      </View>
    </View>
  );
}

export function DialogHost() {
  const item = useSyncExternalStore(subscribeDialog, currentDialog, () => undefined);
  useEffect(() => {
    if (item) Keyboard.dismiss();
  }, [item]);
  if (!item) return null;
  const [icon, color] = icons[item.kind];
  const close = () => settleDialog(item, false);
  return (
    <Sheet
      centered
      visible
      title={item.title}
      onClose={close}
      testID={'dialog-' + item.kind}
      leading={<Ionicons name={icon} size={24} color={color} />}
      footer={
        <DialogActions
          ok={item.okLabel}
          cancel={item.cancelLabel}
          danger={item.kind === 'danger'}
          onOk={() => settleDialog(item, true)}
          onCancel={close}
        />
      }
    >
      {/* Mỗi ý một đoạn (ngăn bằng \n). Chỉ nội dung lỗi cho phép sao chép. */}
      {!!item.msg && (
        <View style={{ gap: space.s }}>
          {item.msg
            .split('\n')
            .filter(Boolean)
            .map((line, i) => (
              <Text key={i} selectable={item.kind === 'error'} style={{ ...boxText.body, color: C.textBody }}>
                {line}
              </Text>
            ))}
        </View>
      )}
    </Sheet>
  );
}

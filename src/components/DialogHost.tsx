import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useSyncExternalStore } from 'react';
import { Keyboard, View, useWindowDimensions } from 'react-native';

import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { currentDialog, settleDialog, subscribeDialog } from '@/lib/dialog';
import { C } from '@/theme';

const icons = {
  success: ['checkmark-circle', C.green],
  info: ['information-circle', C.primary],
  confirm: ['help-circle', C.primary],
  danger: ['warning', C.red],
  error: ['alert-circle', C.red],
} as const;

export function DialogHost() {
  const item = useSyncExternalStore(subscribeDialog, currentDialog, () => undefined);
  const { width, fontScale } = useWindowDimensions();
  useEffect(() => { if (item) Keyboard.dismiss(); }, [item]);
  if (!item) return null;
  const [icon, color] = icons[item.kind];
  const close = () => settleDialog(item, false);
  const stack = width / fontScale < 350 || item.okLabel.length > 12 || (item.cancelLabel?.length ?? 0) > 10;
  return <Sheet centered visible title={item.title} onClose={close} testID={'dialog-' + item.kind}
    leading={<Ionicons name={icon} size={26} color={color} />}>
    {!!item.msg && <Text style={{ color: C.textBody }} selectable>{item.msg}</Text>}
    <View style={{ flexDirection: stack ? 'column' : 'row', gap: 10 }}>
      {item.cancelLabel && <View style={stack ? undefined : { flex: 1 }}>
        <Button variant="secondary" label={item.cancelLabel} onPress={close} />
      </View>}
      <View style={stack ? undefined : { flex: 1 }}>
        <Button label={item.okLabel} variant={item.kind === 'danger' ? 'dangerSolid' : 'primary'}
          onPress={() => settleDialog(item, true)} />
      </View>
    </View>
  </Sheet>;
}

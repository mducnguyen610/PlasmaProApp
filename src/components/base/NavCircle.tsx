import { AppIcon } from '@/components/base/AppIcon';
import { Pressable, View } from 'react-native';

import { C, navigation, stage } from '@/theme';

type Props = {
  action: 'back' | 'close';
  onPress: () => void;
  label?: string;
  dark?: boolean;
  photo?: boolean;
  disabled?: boolean;
  testID?: string;
};

const { touch, circle } = navigation;
const center = { alignItems: 'center', justifyContent: 'center' } as const;

export function NavCircle({ action, onPress, label, dark, photo, disabled, testID }: Props) {
  const back = action === 'back';
  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      disabled={disabled}
      accessibilityLabel={label ?? (back ? 'Quay lại' : 'Đóng')}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      style={{ ...center, width: touch, height: touch }}
    >
      {({ pressed }) => (
        <View
          style={{
            ...center,
            width: circle,
            height: circle,
            borderRadius: circle / 2,
            backgroundColor: photo ? C.navy : dark ? C.onNavyTint : C.neutralSoft,
            opacity: pressed || disabled ? 0.55 : 1,
          }}
        >
          <AppIcon
            name={back ? 'chevron-back' : 'close'}
            size={back ? 24 : 24}
            color={dark || photo ? stage.text : C.text}
          />
        </View>
      )}
    </Pressable>
  );
}

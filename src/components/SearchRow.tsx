import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';

import { SearchField } from '@/components/ui';
import { C, radius, space } from '@/theme';

type Props = ComponentProps<typeof SearchField> & {
  /** Có quét mã thì truyền cả nhãn và hàm mở máy quét. Danh sách không quét được thì bỏ cả hai. */
  scanLabel?: string;
  scanTestID?: string;
  onScan?: () => void;
  filterLabel: string;
  filtered: boolean;
  onFilter: () => void;
};

const button = {
  width: 48, height: 48, alignItems: 'center', justifyContent: 'center',
  borderRadius: radius.m, borderWidth: 1, borderColor: C.border,
} as const;

export function SearchRow({ scanLabel, scanTestID, onScan, filterLabel, filtered, onFilter, ...input }: Props) {
  return (
    <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <SearchField placeholder="Tìm theo mã" {...input} />
      </View>
      {onScan && <Pressable testID={scanTestID} accessibilityRole="button" accessibilityLabel={scanLabel}
        style={({ pressed }) => [button, pressed && { backgroundColor: C.primarySoft }]} onPress={onScan}>
        <Ionicons name="barcode-outline" size={26} color={C.primary} />
      </Pressable>}
      <Pressable testID="nut-loc" accessibilityRole="button" accessibilityLabel={filterLabel}
        style={({ pressed }) => [button, (filtered || pressed) && { backgroundColor: C.primarySoft }]} onPress={onFilter}>
        <Ionicons name="options-outline" size={24} color={C.primary} />
      </Pressable>
    </View>
  );
}

import { canScanPatient } from '@/lib/patient/barcodeVault';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';

import { useStore } from '@/lib/store';
import { Text } from './Text';
import { Button, SearchField } from '@/components/base/ui';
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
  width: 48,
  height: 48,
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: radius.m,
  borderWidth: 1,
  borderColor: C.border,
} as const;

export function SearchRow({ scanLabel, scanTestID, onScan, filterLabel, filtered, onFilter, ...input }: Props) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, alignItems: 'center' }}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 136 }}>
        <SearchField {...input} />
      </View>
      {onScan && (
        <Pressable
          testID={scanTestID}
          accessibilityRole="button"
          accessibilityLabel={scanLabel}
          style={({ pressed }) => [button, pressed && { backgroundColor: C.primarySoft }]}
          onPress={onScan}
        >
          <Ionicons name="barcode-outline" size={26} color={C.primary} />
        </Pressable>
      )}
      <Pressable
        testID="nut-loc"
        accessibilityRole="button"
        accessibilityLabel={filterLabel}
        style={({ pressed }) => [button, (filtered || pressed) && { backgroundColor: C.primarySoft }]}
        onPress={onFilter}
      >
        <Ionicons name="options-outline" size={24} color={C.primary} />
      </Pressable>
    </View>
  );
}

// Lọc theo đúng hồ sơ đã quét, không suy từ phần mã trùng nhau.
export function PatientScanRow({
  scanLabel,
  onScan,
  onAdd,
  filterLabel,
  filtered,
  onFilter,
  selected,
  onClear,
}: Required<Pick<Props, 'scanLabel' | 'onScan' | 'filterLabel' | 'filtered' | 'onFilter'>> & {
  selected?: string;
  onClear?: () => void;
  onAdd?: () => void;
}) {
  const { server } = useStore();
  const scan = canScanPatient && !server;
  if (!scan && !onAdd && !selected) {
    return (
      <Button testID="nut-loc" variant="secondary" label={filterLabel} icon="options-outline" onPress={onFilter} />
    );
  }
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          {onAdd ? (
            <Button label="Thêm hồ sơ" icon="add" onPress={onAdd} />
          ) : scan ? (
            <Button label="Quét mã bệnh nhân" accessibilityLabel={scanLabel} icon="barcode-outline" onPress={onScan} />
          ) : (
            <Text style={{ color: C.text, fontWeight: '600' }}>Đang lọc theo bệnh nhân</Text>
          )}
        </View>
        <Pressable
          testID="nut-loc"
          accessibilityRole="button"
          accessibilityLabel={filterLabel}
          accessibilityState={{ selected: filtered }}
          onPress={onFilter}
          style={({ pressed }) => [button, (filtered || pressed) && { backgroundColor: C.primarySoft }]}
        >
          <Ionicons name="options-outline" size={24} color={C.primary} />
        </Pressable>
      </View>
      {selected && (
        <Pressable
          testID="bo-loc-benh-nhan"
          accessibilityRole="button"
          accessibilityLabel={'Bỏ chọn bệnh nhân ' + selected}
          onPress={onClear}
          style={{ gap: space.xs, padding: space.m, borderRadius: radius.m, backgroundColor: C.primarySoft }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <Ionicons name="person-outline" size={20} color={C.primary} />
            <Text style={{ color: C.navy, flex: 1, fontWeight: '700' }}>{selected}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <Ionicons name="close-circle-outline" size={20} color={C.primary} />
            <Text style={{ color: C.primary, flex: 1 }}>Bỏ chọn bệnh nhân</Text>
          </View>
        </Pressable>
      )}
    </View>
  );
}

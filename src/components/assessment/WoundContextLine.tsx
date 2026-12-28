import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/base/Text';
import { useInk } from '@/components/base/surface';
import { radius, space, T } from '@/theme';

export function WoundContextLine({ patient, wound, location }: { patient: string; wound?: string; location: string }) {
  const K = useInk();
  return (
    <View
      style={{
        marginHorizontal: space.l,
        paddingHorizontal: space.s,
        paddingVertical: space.xs,
        borderRadius: radius.s,
        backgroundColor: K.surfaceMuted,
      }}
    >
      <Text
        style={{ fontSize: T.small, color: K.textBody }}
        accessibilityLabel={`Bệnh nhân ${patient}, vết thương ${wound ? wound + ', ' : ''}${location}`}
      >
        <Text style={{ color: K.text, fontWeight: '700' }}>
          {patient}
          {wound ? ' · ' + wound : ''}
        </Text>
        {location ? '  ·  ' + location : ''}
      </Text>
    </View>
  );
}

// Đo nhãn bên trong, chỉ đặt chiều cao tối thiểu cho khung ngoài để co lại được khi đổi ảnh.
export function usePairHeading(stacked: boolean) {
  const [heights, setHeights] = useState([0, 0]);
  return {
    minHeight: stacked ? undefined : Math.max(...heights),
    measure: (index: number, height: number) =>
      setHeights((old) => (old[index] === height ? old : old.map((h, i) => (i === index ? height : h)))),
  };
}

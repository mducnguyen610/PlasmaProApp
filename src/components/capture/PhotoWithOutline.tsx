import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useSurface } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { WoundOutline } from '@/components/wound/WoundOverlay';
import { bar, C, radius, T, space } from '@/theme';

/**
 * Ảnh vừa chụp kèm viền khoanh của mô-đun nhận diện (Bước 4 và 5 của quy trình chụp).
 * Viền là lớp phủ riêng, bác sĩ ẩn được để nhìn rõ mô bên dưới; ảnh gốc không đổi.
 */
export function PhotoWithOutline({
  uri,
  width,
  height,
  hull,
  testID,
}: {
  uri: string;
  width: number;
  height: number;
  hull?: [number, number][] | null;
  testID?: string;
}) {
  const [show, setShow] = useState(true);
  const hasOutline = !!hull && hull.length >= 3;
  const onStage = useSurface() === 'stage';
  // contentFit contain: hiện trọn ảnh gốc theo tỷ lệ gốc, không cắt, không đổi màu hay hướng.
  return (
    <View
      testID={testID}
      style={{
        width: '100%',
        aspectRatio: width / height,
        alignSelf: 'center',
        backgroundColor: onStage ? '#000000' : C.text,
        borderRadius: radius.card,
        overflow: 'hidden',
      }}
    >
      <Image
        source={{ uri }}
        style={{ width: '100%', height: '100%' }}
        contentFit="contain"
        accessibilityLabel="Ảnh vết thương vừa chụp"
      />
      {hasOutline && show ? <WoundOutline hull={hull!} color={bar.green} /> : null}
      {hasOutline ? (
        <Pressable
          onPress={() => setShow(!show)}
          accessibilityRole="switch"
          accessibilityState={{ checked: show }}
          aria-checked={show}
          accessibilityLabel="Hiện viền khoanh"
          style={{
            position: 'absolute',
            right: 8,
            top: 8,
            minHeight: 44,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.s,
            paddingHorizontal: space.m,
            borderRadius: 22,
            backgroundColor: C.scrim,
          }}
        >
          <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={18} color={C.onPrimary} />
          <Text style={{ color: C.onPrimary, fontWeight: '600', fontSize: T.small }}>
            {show ? 'Ẩn viền' : 'Hiện viền'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

import { AppIcon } from '@/components/base/AppIcon';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { usePhotoSource } from '@/lib/images/photoFiles';
import type { WoundImage } from '@/lib/types';
import { C, radius } from '@/theme';

/** Sao chỉ ảnh đại diện, viền xanh chỉ ảnh đang xem. Nút bao ngoài đọc vai trò và số thứ tự cho trình đọc màn hình. */
export function SetThumbnail({
  image,
  representative,
  selected = false,
}: {
  image: WoundImage;
  representative: boolean;
  selected?: boolean;
}) {
  return (
    <View
      style={{
        width: '100%',
        aspectRatio: 1,
        borderRadius: radius.m,
        overflow: 'hidden',
        borderWidth: selected ? 3 : 1,
        borderColor: selected ? C.primary : C.border,
        backgroundColor: C.photoPlaceholder,
      }}
    >
      <Image source={usePhotoSource(image, true)} style={{ width: '100%', height: '100%' }} contentFit="cover" />
      {representative ? (
        <View
          testID="dau-anh-dai-dien"
          style={{
            position: 'absolute',
            top: 3,
            right: 3,
            width: 22,
            height: 22,
            borderRadius: 11,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: C.primary,
            borderWidth: 2,
            borderColor: C.onPrimary,
          }}
        >
          <AppIcon name="star" size={16} color={C.onPrimary} />
        </View>
      ) : null}
    </View>
  );
}

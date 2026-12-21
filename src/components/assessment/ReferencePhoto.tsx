import { PhotoPreview } from '@/components/PhotoViewer';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/Text';
import { DEMO_ASSETS } from '@/lib/seed';
import type { WoundImage } from '@/lib/types';
import { C, T } from '@/theme';

/**
 * 02/12/2026 (revPWAT): ảnh tham chiếu trên mỗi màn tiêu chí, chạm để phóng to (chụm hai ngón).
 * Chỉ hiện đúng ảnh màn cha truyền vào; không có ảnh thì ghi nguồn đánh giá trực tiếp, không tự gắn ảnh khác.
 */
export function ReferencePhoto({ image, uri, caption, noImageText = 'Không gắn ảnh tham chiếu · đánh giá theo quan sát trực tiếp', action }: {
  image?: WoundImage; uri?: string; caption?: string; noImageText?: string;
  /** Lối đổi ảnh (màn Đánh giá mới), đặt cạnh chú thích. */
  action?: ReactNode;
}) {
  if (!image && !uri) {
    return <View testID="khong-anh-tham-chieu" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: C.surfaceMuted, borderWidth: 1, borderColor: C.border }}>
      <Ionicons name="eye-outline" size={18} color={C.textSoft} />
      <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>{noImageText}</Text>
      {action}
    </View>;
  }
  const source = uri ? { uri } : image!.uri ? { uri: image!.uri } : DEMO_ASSETS[image!.demoAsset ?? 1];
  return <View style={{ gap: 4 }} testID="anh-tham-chieu-tieu-chi">
    <PhotoPreview source={source} title="Ảnh tham chiếu" label="Phóng to ảnh tham chiếu" />
    {caption || action ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ flex: 1, color: C.textSoft, fontSize: T.caption }}>{caption}</Text>
      {action}
    </View> : null}
  </View>;
}

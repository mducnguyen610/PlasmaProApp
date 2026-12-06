import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { WoundPhoto } from '@/components/ui';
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
  const [zoom, setZoom] = useState(false);
  const insets = useSafeAreaInsets();
  if (!image && !uri) {
    return <View testID="khong-anh-tham-chieu" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: C.surfaceMuted, borderWidth: 1, borderColor: C.border }}>
      <Ionicons name="eye-outline" size={18} color={C.textSoft} />
      <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>{noImageText}</Text>
      {action}
    </View>;
  }
  const source = uri ? { uri } : image!.uri ? { uri: image!.uri } : DEMO_ASSETS[image!.demoAsset ?? 1];
  return <View style={{ gap: 4 }} testID="anh-tham-chieu-tieu-chi">
    <Pressable onPress={() => setZoom(true)} accessibilityRole="imagebutton" accessibilityLabel="Phóng to ảnh tham chiếu">
      {image ? <WoundPhoto image={image} style={{ width: '100%', aspectRatio: 2, borderRadius: 12 }} />
        : <View style={{ width: '100%', aspectRatio: 2, borderRadius: 12, overflow: 'hidden', backgroundColor: C.photoPlaceholder }}>
          <Image source={source} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        </View>}
      <View style={{ position: 'absolute', right: 8, bottom: 8, backgroundColor: C.scrim, borderRadius: 10, padding: 6, flexDirection: 'row', gap: 4, alignItems: 'center' }}>
        <Ionicons name="expand" size={14} color={C.onPrimary} />
        <Text style={{ color: C.onPrimary, fontSize: T.caption }}>Phóng to</Text>
      </View>
    </Pressable>
    {caption || action ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ flex: 1, color: C.textSoft, fontSize: T.caption }}>{caption}</Text>
      {action}
    </View> : null}
    <Modal visible={zoom} animationType="fade" onRequestClose={() => setZoom(false)}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <ScrollView maximumZoomScale={5} minimumZoomScale={1} centerContent contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <Image source={source} style={{ width: '100%', aspectRatio: 4 / 3 }} contentFit="contain" />
        </ScrollView>
        <Pressable onPress={() => setZoom(false)} style={{ position: 'absolute', top: insets.top + 12, right: 16, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20, padding: 8 }} accessibilityRole="button" accessibilityLabel="Đóng">
          <Ionicons name="close" size={24} color={C.onPrimary} />
        </Pressable>
        <Text style={{ position: 'absolute', bottom: insets.bottom + 16, alignSelf: 'center', color: C.onDarkSoft, fontSize: T.caption }}>Chụm hai ngón để phóng to</Text>
      </View>
    </Modal>
  </View>;
}

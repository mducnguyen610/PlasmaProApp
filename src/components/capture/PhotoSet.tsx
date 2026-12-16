/**
 * 16/12/2026 (buổi làm việc với bệnh viện 15/12/2026, mục IV, V): dải ảnh của bộ ảnh trong buồng chụp và lưới "Xem lại bộ ảnh".
 * - Dải 5 ô: bộ đếm "3/5 ảnh", gợi ý "Chụp tối thiểu 3 ảnh", ô trống có số thứ tự, ô đang chờ chụp (hoặc đang chụp lại) viền sáng;
 *   chạm ảnh đã chụp để xem, chụp lại hoặc xóa.
 * - Lưới xem lại: 3 đến 5 ảnh, chạm ảnh để chọn ảnh đại diện (đúng một ảnh, viền nổi, dấu ✓, nhãn "Ảnh đại diện"); mỗi ảnh có
 *   Phóng to, Chụp lại, Xóa. Ảnh hiện trọn (contain), không cắt.
 * Chỉ hiển thị; quy tắc bộ ảnh ở lib/captureSet.ts.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';

import { useInk } from '@/components/surface';
import { Text } from '@/components/Text';
import { C, numeric, T } from '@/theme';

export interface ShotView { key: string; uri: string }
const MAX = 5, MIN = 3;

/** Dải 5 ô dưới camera. activeKey: ảnh đang chụp lại (ô đó viền sáng thay cho ô trống kế tiếp). */
export function ShotStrip({ shots, activeKey, checking, locked = false, selectedKey, onPress }: {
  shots: ShotView[]; activeKey: string | null; checking: boolean; locked?: boolean; selectedKey: string | null; onPress: (key: string) => void;
}) {
  const K = useInk();
  const n = shots.length;
  const hint = activeKey ? 'Chụp lại ô đã đánh dấu' : n < MIN ? `Chụp tối thiểu ${MIN} ảnh` : n < MAX ? 'Chụp thêm hoặc nhấn Tiếp' : `Đã đủ ${MAX} ảnh`;
  return <View testID="dai-anh" style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text testID="dem-anh" accessibilityLiveRegion="polite" style={[{ color: K.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{`${n}/${MAX} ảnh`}</Text>
      <Text testID="goi-y-bo-anh" style={{ flex: 1, color: n < MIN ? K.amber : K.textSoft, fontSize: T.small, fontWeight: '600' }}>{hint}</Text>
    </View>
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: MAX }, (_, i) => {
        const s = shots[i];
        const active = activeKey ? s?.key === activeKey : i === n && n < MAX;
        const sel = !!s && s.key === selectedKey;
        const border = active || sel ? K.primary : K.border;
        return <Pressable key={s?.key ?? `trong-${i}`} testID={s ? `o-anh-${i + 1}` : `o-trong-${i + 1}`} disabled={!s || checking || locked}
          accessibilityRole={s ? 'button' : undefined} accessibilityLabel={s ? `Ảnh ${i + 1}. Chạm để xem, chụp lại hoặc xóa` : `Ô ${i + 1}, chưa chụp${active ? ', ô đang chờ chụp' : ''}`}
          onPress={() => s && onPress(s.key)}
          style={{ flex: 1, aspectRatio: 4 / 3, borderRadius: 10, overflow: 'hidden', borderWidth: active || sel ? 2 : 1, borderStyle: s ? 'solid' : 'dashed', borderColor: border, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' }}>
          {s ? <Image source={{ uri: s.uri }} style={{ width: '100%', height: '100%' }} contentFit="contain" accessibilityLabel={`Ảnh ${i + 1}`} />
            : active && checking ? <ActivityIndicator color={K.primary} />
            : <Text style={[{ color: active ? K.primary : K.textSoft, fontWeight: '700' }, numeric]}>{i + 1}</Text>}
          {s && active && checking ? <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' }}><ActivityIndicator color={K.primary} /></View> : null}
        </Pressable>;
      })}
    </View>
  </View>;
}

/** Nút biểu tượng nhỏ (vùng chạm 44) trên thẻ ảnh. */
function IconAction({ icon, label, onPress, testID, tone }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; testID?: string; tone?: string }) {
  const K = useInk();
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
    style={({ pressed }) => ({ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 8, backgroundColor: pressed ? K.surfaceMuted : 'transparent' })}>
    <Ionicons name={icon} size={20} color={tone ?? K.textBody} />
    <Text style={{ color: tone ?? K.textSoft, fontSize: T.caption, fontWeight: '600' }}>{label}</Text>
  </Pressable>;
}

/** Lưới "Xem lại bộ ảnh": chọn đúng một ảnh đại diện; mỗi ảnh có Phóng to, Chụp lại, Xóa. */
export function SetGrid({ shots, representativeKey, onChoose, onZoom, onRetake, onRemove }: {
  shots: ShotView[]; representativeKey: string | null; onChoose: (key: string) => void; onZoom: (key: string) => void; onRetake: (key: string) => void; onRemove: (key: string) => void;
}) {
  const K = useInk();
  return <View testID="luoi-bo-anh" accessibilityRole="radiogroup" accessibilityLabel="Chọn ảnh đại diện" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
    {shots.map((s, i) => {
      const on = s.key === representativeKey;
      return <View key={s.key} testID={`the-anh-${i + 1}`} style={{ width: '48.5%', borderRadius: 14, borderWidth: on ? 3 : 1, borderColor: on ? K.primary : K.border, backgroundColor: K.card, overflow: 'hidden' }}>
        <Pressable testID={`chon-dai-dien-${i + 1}`} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} aria-checked={on}
          accessibilityLabel={on ? `Ảnh ${i + 1}, ảnh đại diện` : `Ảnh ${i + 1}. Chạm để chọn làm ảnh đại diện`} onPress={() => onChoose(s.key)}
          style={{ aspectRatio: 1, backgroundColor: '#000000' }}>
          <Image source={{ uri: s.uri }} style={{ width: '100%', height: '100%' }} contentFit="contain" />
          <View style={{ position: 'absolute', top: 6, left: 6, minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)' }}>
            <Text style={[{ color: '#FFFFFF', fontWeight: '700', fontSize: T.small }, numeric]}>{i + 1}</Text>
          </View>
          {on ? <View testID="nhan-anh-dai-dien" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 4, backgroundColor: C.primary }}>
            <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: T.small }}>Ảnh đại diện</Text>
          </View> : <View style={{ position: 'absolute', top: 6, right: 6 }}>
            <Ionicons name="radio-button-off" size={24} color="#FFFFFF" />
          </View>}
        </Pressable>
        <View style={{ flexDirection: 'row' }}>
          <IconAction testID={`phong-to-${i + 1}`} icon="expand-outline" label="Phóng to" onPress={() => onZoom(s.key)} />
          <IconAction testID={`chup-lai-${i + 1}`} icon="camera-reverse-outline" label="Chụp lại" onPress={() => onRetake(s.key)} />
          <IconAction testID={`xoa-anh-${i + 1}`} icon="trash-outline" label="Xóa" tone={K.red} onPress={() => onRemove(s.key)} />
        </View>
      </View>;
    })}
  </View>;
}

/** Xem phóng to một ảnh (ảnh gốc, trọn khung). */
export function PhotoZoom({ uri, title, onClose }: { uri: string | null; title: string; onClose: () => void }) {
  return <Modal visible={!!uri} transparent animationType="fade" onRequestClose={onClose}>
    <View testID="xem-phong-to" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, color: '#FFFFFF', fontWeight: '700' }}>{title}</Text>
        <Pressable testID="dong-phong-to" accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} hitSlop={8} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={28} color="#FFFFFF" />
        </Pressable>
      </View>
      {uri ? <Image source={{ uri }} style={{ flex: 1 }} contentFit="contain" accessibilityLabel={title} /> : null}
    </View>
  </Modal>;
}

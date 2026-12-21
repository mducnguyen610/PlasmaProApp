import { NavCircle } from '@/components/NavCircle';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useContext, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontScaleContext, Text } from '@/components/Text';
import { C, elevation, radius, ROLE_SCALE, size, T } from '@/theme';

/**
 * Bảng trượt từ đáy cho thao tác phụ ngắn (Stage 6, quản trị). Một lớp duy nhất: không mở hộp thoại khác bên trong.
 * Dữ liệu nhập do màn cha giữ, nên đóng bảng (chạm nền, nút Đóng, Back Android) không làm mất phần đang nhập.
 * Dùng centered cho thông báo hoàn tất. Các bảng thao tác giữ vị trí dưới cùng.
 */
/**
 * 02/12/2026 (bộ lọc thu gọn): thêm headerRight (ví dụ nút Đặt lại) và footer cố định dưới vùng cuộn (ví dụ nút Áp dụng),
 * để nút chính không bị cuộn mất và không che nội dung. Không truyền thì bảng như cũ.
 */
export function Sheet({ leading, centered = false, visible, title, onClose, children, testID, headerRight, footer }: { leading?: ReactNode; centered?: boolean; visible: boolean; title: string; onClose: () => void; children: ReactNode; testID?: string; headerRight?: ReactNode; footer?: ReactNode }) {
  const doctor = useContext(FontScaleContext) === ROLE_SCALE.doctor;
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType={centered ? 'fade' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: centered ? 'center' : 'flex-end', paddingHorizontal: centered ? 20 : 0 }}>
        <Pressable accessibilityLabel="Đóng bảng" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.scrimSheet }} />
        <View testID={testID} accessibilityViewIsModal style={{ ...elevation[3], backgroundColor: C.card, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, width: '100%', maxWidth: centered ? 400 : size.maxContent + 40, ...(centered ? { borderRadius: radius.sheet } : {}), alignSelf: 'center', maxHeight: '85%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: doctor ? 8 : 20, paddingRight: 8, paddingTop: 8 }}>
            {leading ?? (doctor && !headerRight && <View style={{ width: 48 }} />)}
            <Text accessibilityRole="header" style={{ flex: 1, textAlign: doctor && !headerRight && !leading ? 'center' : 'left', fontSize: doctor ? T.titleM : T.cardTitle, fontWeight: '700', color: C.text }}>{title}</Text>
            {headerRight}
            {doctor ? <NavCircle action="close" onPress={onClose} /> :
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng" style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="close" size={24} color={C.textSoft} />
              </Pressable>}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: footer ? 12 : centered ? 20 : insets.bottom + 20, gap: 14 }}>
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 16, borderTopWidth: 1, borderTopColor: C.border }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

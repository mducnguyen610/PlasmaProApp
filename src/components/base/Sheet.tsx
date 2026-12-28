import { NavCircle } from '@/components/base/NavCircle';
import { useContext, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BoxTextContext, CompactTextContext, FontScaleContext, Text } from '@/components/base/Text';
import { SurfaceContext } from '@/components/base/surface';
import { APP_SCALE, C, elevation, radius, size, T, typeScale, space } from '@/theme';

/**
 * Bảng trượt từ đáy cho thao tác phụ ngắn (Stage 6, quản trị). Một lớp duy nhất: không mở hộp thoại khác bên trong.
 * Dữ liệu nhập do màn cha giữ, nên đóng bảng (chạm nền, nút Đóng, Back Android) không làm mất phần đang nhập.
 * Mọi hộp thông báo (kết quả, cảnh báo, giải thích, hỏi xác nhận) dùng centered để luôn ở giữa màn hình.
 * Bảng chọn, bộ lọc, biểu mẫu và menu giữ vị trí dưới cùng.
 */
/**
 * Bộ lọc thu gọn: thêm headerRight (ví dụ nút Đặt lại) và footer cố định dưới vùng cuộn (ví dụ nút Áp dụng),
 * để nút chính không bị cuộn mất và không che nội dung. Không truyền thì bảng như cũ.
 */
export function Sheet({
  leading,
  centered = false,
  visible,
  title,
  onClose,
  children,
  testID,
  headerRight,
  footer,
}: {
  leading?: ReactNode;
  centered?: boolean;
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  testID?: string;
  headerRight?: ReactNode;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  // Hộp thông báo giữ một cỡ chữ ở mọi màn, kể cả buồng chụp (hệ số chữ 1).
  const scale = useContext(FontScaleContext);
  // Hộp ngắn không cần vạch ngăn chân; chỉ kẻ khi nội dung dài hơn khung và còn phải cuộn.
  const [frame, setFrame] = useState(0);
  const [content, setContent] = useState(0);
  const divider = !centered || content > frame + 1;
  // Bảng luôn nền trắng, kể cả khi mở từ buồng chụp nền tối, nên nút và chữ bên trong dùng màu của nền sáng.
  return (
    <SurfaceContext value="light">
      <FontScaleContext value={centered ? APP_SCALE : scale}>
        <BoxTextContext value={centered}>
          <CompactTextContext value={false}>
            <Modal visible={visible} transparent animationType={centered ? 'fade' : 'slide'} onRequestClose={onClose}>
              <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={{
                  flex: 1,
                  justifyContent: centered ? 'center' : 'flex-end',
                  paddingHorizontal: centered ? 20 : 0,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đóng bảng"
                  onPress={onClose}
                  style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.scrimSheet }}
                />
                <View
                  testID={testID}
                  accessibilityViewIsModal
                  style={{
                    ...elevation[3],
                    backgroundColor: C.card,
                    borderTopLeftRadius: radius.sheet,
                    borderTopRightRadius: radius.sheet,
                    width: '100%',
                    maxWidth: centered ? 400 : size.maxContent + 40,
                    ...(centered ? { borderRadius: radius.sheet } : {}),
                    alignSelf: 'center',
                    maxHeight: '85%',
                  }}
                >
                  {centered ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: space.s,
                        paddingLeft: space.l,
                        paddingRight: space.s,
                        paddingTop: space.s,
                      }}
                    >
                      {/* Biểu tượng, dòng đầu của tiêu đề và nút đóng thẳng hàng, kể cả khi tiêu đề xuống dòng. */}
                      {leading && <View style={{ height: 48, justifyContent: 'center' }}>{leading}</View>}
                      <Text
                        accessibilityRole="header"
                        style={{
                          flex: 1,
                          paddingVertical: space.s,
                          color: C.text,
                          fontSize: typeScale.boxTitle.size,
                          lineHeight: typeScale.boxTitle.line,
                          fontWeight: typeScale.boxTitle.weight,
                        }}
                      >
                        {title}
                      </Text>
                      {headerRight}
                      <NavCircle action="close" onPress={onClose} />
                    </View>
                  ) : (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: space.s,
                        paddingLeft: space.s,
                        paddingRight: space.s,
                        paddingTop: space.s,
                      }}
                    >
                      {leading ?? (!headerRight && <View style={{ width: 48 }} />)}
                      <Text
                        accessibilityRole="header"
                        style={{
                          flex: 1,
                          textAlign: !headerRight && !leading ? 'center' : 'left',
                          fontSize: T.titleM,
                          fontWeight: '700',
                          color: C.text,
                        }}
                      >
                        {title}
                      </Text>
                      {headerRight}
                      <NavCircle action="close" onPress={onClose} />
                    </View>
                  )}
                  <ScrollView
                    keyboardShouldPersistTaps="handled"
                    onLayout={(e) => setFrame(e.nativeEvent.layout.height)}
                    onContentSizeChange={(_, h) => setContent(h)}
                    contentContainerStyle={{
                      paddingHorizontal: space.l,
                      paddingTop: space.xs,
                      paddingBottom: footer ? 12 : centered ? 20 : insets.bottom + 20,
                      gap: space.m,
                    }}
                  >
                    {children}
                  </ScrollView>
                  {footer ? (
                    <View
                      style={{
                        paddingHorizontal: space.l,
                        paddingTop: centered && !divider ? 4 : 12,
                        paddingBottom: centered ? 20 : insets.bottom + 16,
                        borderTopWidth: divider ? 1 : 0,
                        borderTopColor: C.border,
                      }}
                    >
                      {footer}
                    </View>
                  ) : null}
                </View>
              </KeyboardAvoidingView>
            </Modal>
          </CompactTextContext>
        </BoxTextContext>
      </FontScaleContext>
    </SurfaceContext>
  );
}

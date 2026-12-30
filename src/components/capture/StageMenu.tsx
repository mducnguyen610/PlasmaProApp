/**
 * Hai bảng thao tác của buồng chụp, cùng nền tối với màn và không che ảnh bằng lớp mờ.
 * - TopMenu: menu ba chấm, thả ngay dưới nút ở góc trên. Mỗi nhóm việc cách nhau một khe.
 * - BottomTools: bảng "Cần sửa gì?" sát đáy, mỗi việc một ô có hình.
 */
import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { useContext, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MenuRows, type MenuItem } from '@/components/base/MoreMenu';
import { useInk, useSurface } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { TopNoticeHeight } from '@/components/base/ui';
import { C, elevation, navigation, radius, size, space, T } from '@/theme';

function Outside({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      testID="ngoai-bang"
      accessibilityRole="button"
      accessibilityLabel="Đóng"
      onPress={onPress}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
    />
  );
}

export function TopMenu({
  visible,
  onClose,
  groups,
  head,
  children,
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  /** Các nhóm việc theo thứ tự trên màn. Nhóm rỗng không hiện. */
  groups: MenuItem[][];
  /** Trạng thái lưu, đứng đầu menu. */
  head?: ReactNode;
  /** Nội dung chỉ xem hoặc hướng dẫn, đứng trước nhóm cuối. */
  children?: ReactNode;
  testID?: string;
}) {
  const K = useInk();
  const onStage = useSurface() === 'stage';
  const insets = useSafeAreaInsets();
  const notice = useContext(TopNoticeHeight);
  const { width, height, fontScale } = useWindowDimensions();
  // Mép trên trùng đáy thanh tiêu đề, ngay dưới nút ba chấm.
  const top = insets.top + notice + navigation.height - space.xs;
  const shown = groups.filter((g) => g.length);
  const last = shown.length > 1 ? shown[shown.length - 1] : null;
  const block = (key: string, content: ReactNode, first: boolean) => (
    <View
      key={key}
      style={{
        paddingHorizontal: space.l,
        borderTopWidth: first ? 0 : space.s,
        borderTopColor: onStage ? K.bg : C.divider,
      }}
    >
      {content}
    </View>
  );
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Outside onPress={onClose} />
      <View
        testID={testID}
        accessibilityViewIsModal
        accessibilityLabel="Tùy chọn"
        style={{
          ...elevation[2],
          position: 'absolute',
          top,
          right: space.s + insets.right,
          width: Math.min(width - space.xxl, 296 * Math.min(fontScale, 1.3)),
          maxHeight: height - top - insets.bottom - space.l,
          borderRadius: radius.card,
          borderWidth: onStage ? 1 : 0,
          borderColor: K.border,
          backgroundColor: onStage ? K.surfaceMuted : K.card,
          overflow: 'hidden',
        }}
      >
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
          <View style={{ paddingHorizontal: space.l }}>{head}</View>
          {(last ? shown.slice(0, -1) : shown).map((items, i) =>
            block(String(i), <MenuRows brief items={items} close={onClose} />, i === 0),
          )}
          {children ? block('them', children, false) : null}
          {last ? block('cuoi', <MenuRows brief items={last} close={onClose} />, false) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

export type ToolTile = {
  /** Chữ ngắn trên ô. */
  short: string;
  /** Tên đầy đủ cho trình đọc màn hình. */
  label: string;
  icon: AppIconName;
  onPress: () => void;
  main?: boolean;
  disabled?: boolean;
};

export function BottomTools({
  visible,
  title,
  onClose,
  tiles,
  children,
  testID,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  tiles: ToolTile[];
  /** Việc ít dùng, một hàng dưới các ô. */
  children?: ReactNode;
  testID?: string;
}) {
  const K = useInk();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [room, setRoom] = useState(0);
  // Chữ lớn hoặc máy hẹp: hai ô một hàng để tên việc không bị cắt giữa từ.
  const columns = width / fontScale < 300 ? 2 : tiles.length;
  const tile = room ? (room - space.s * (columns - 1)) / columns : undefined;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Outside onPress={onClose} />
      <View
        testID={testID}
        accessibilityViewIsModal
        style={{
          ...elevation[3],
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          alignSelf: 'center',
          marginHorizontal: 'auto',
          maxWidth: size.maxContent,
          borderTopLeftRadius: radius.sheet,
          borderTopRightRadius: radius.sheet,
          borderTopWidth: 1,
          borderColor: K.border,
          backgroundColor: K.card,
          paddingHorizontal: space.m,
          paddingBottom: insets.bottom + space.s,
        }}
      >
        <View
          style={{ flexDirection: 'row', alignItems: 'center', minHeight: navigation.touch, paddingLeft: space.xs }}
        >
          <Text accessibilityRole="header" style={{ flex: 1, color: K.text, fontSize: T.titleM, fontWeight: '700' }}>
            {title}
          </Text>
          <Pressable
            testID="dong-bang-sua"
            accessibilityRole="button"
            accessibilityLabel={`Đóng ${title.toLowerCase()}`}
            onPress={onClose}
            style={{
              width: navigation.touch,
              height: navigation.touch,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon name="close" size={24} color={K.text} />
          </Pressable>
        </View>
        <View
          onLayout={(e) => setRoom(e.nativeEvent.layout.width)}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}
        >
          {tiles.map((it) => {
            const fg = it.main ? C.onPrimary : K.text;
            return (
              <Pressable
                key={it.label}
                disabled={it.disabled}
                accessibilityRole="button"
                accessibilityLabel={it.label}
                accessibilityState={{ disabled: !!it.disabled }}
                onPress={() => {
                  onClose();
                  it.onPress();
                }}
                style={({ pressed }) => ({
                  width: tile,
                  flexGrow: tile ? 0 : 1,
                  minHeight: 84,
                  alignItems: 'center',
                  // Hình bám mép trên để bốn hình thẳng hàng khi có ô xuống hai dòng chữ.
                  justifyContent: 'flex-start',
                  gap: space.s,
                  paddingTop: space.m,
                  paddingBottom: space.xs,
                  paddingHorizontal: space.xxs,
                  borderRadius: radius.card,
                  backgroundColor: it.main ? C.primary : K.surfaceMuted,
                  opacity: it.disabled ? 0.45 : pressed ? 0.7 : 1,
                })}
              >
                <AppIcon name={it.icon} size={24} color={it.main ? C.onPrimary : K.primary} />
                <Text style={{ color: fg, fontSize: T.caption, fontWeight: '600', textAlign: 'center' }}>
                  {it.short}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {children}
      </View>
    </Modal>
  );
}

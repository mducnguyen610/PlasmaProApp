import { Redirect, Tabs } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Platform, Pressable, ScrollView, type ScrollViewInstance, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { FontScaleContext, Text } from '@/components/base/Text';
import { TabBarHeight, TAB_BAR_HEIGHT, useLayoutTier } from '@/components/base/ui';
import { useStore } from '@/lib/store';
import type { Role } from '@/lib/types';
import { AppMark } from '@/components/base/AppMark';
import { APP_NAME } from '@/lib/variant';
import { C, FONT_SCALE, radius, radiusExtra, size, space, T } from '@/theme';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
/** hidden: màn không có trong thanh tab; khi đang mở màn đó thì ẩn cả thanh, trừ khi có parent: thanh vẫn hiện và mục parent được đánh dấu. short: nhãn ngắn trên thanh đáy, tên đọc màn hình vẫn là title. */
type TabDef = {
  name: string;
  title: string;
  short?: string;
  icon: AppIconName;
  iconOn: AppIconName;
  badge?: number;
  hidden?: boolean;
  parent?: string;
};

/**
 * Thanh tab ở đáy (điện thoại, máy tính bảng), dùng chung ba vai trò từ 22/12/2026: nền trắng phẳng, viền mảnh trên,
 * mục đang chọn có viên nền nhạt sau biểu tượng. Vai trò chỉ khác danh sách tab. Từ 1024 px chuyển thành thanh bên trái (SideBar).
 */
function BottomBar({
  onHeight,
  state,
  emitter,
  navigateToTab,
  tabs,
}: BottomTabBarProps & { onHeight: (height: number) => void; tabs: TabDef[] }) {
  const insets = useSafeAreaInsets();
  const { width: winW, fontScale } = useWindowDimensions();
  const labelSize = winW < 600 ? T.caption : T.body;
  const tier = useLayoutTier();
  const strip = useRef<ScrollViewInstance>(null);
  const [stripWidth, setStripWidth] = useState(0);
  const all = state.routes
    .map((r, i) => ({ route: r, index: i, def: tabs.find((t) => t.name === r.name)! }))
    .filter((x) => x.def);
  const items = all.filter((x) => !x.def.hidden);
  // Máy 320: tab nhãn ngắn (Máy, Lỗi) nhường chỗ để "Trang chủ", "Tài khoản" còn một dòng. Thanh cao 56 nên vùng chạm vẫn đủ.
  const minTabWidth = winW < 360 ? 44 : 48;
  // Bề rộng tab chia theo độ dài nhãn. Chỉ xuống hai dòng khi tổng các nhãn thật sự không vừa một hàng; giữ nguyên cỡ chữ.
  const labelWidth = (x: (typeof items)[number]) =>
    Math.max(
      minTabWidth,
      (x.def.short ?? x.def.title).length * labelSize * 0.57 * Math.min(fontScale, 1.3) + space.xxs,
    );
  const twoLines = items.reduce<number>((sum, x) => sum + labelWidth(x), 2 * space.m) > winW;
  const parent = all.find((x) => x.index === state.index)?.def.parent;
  const selected = items.findIndex((x) => x.index === state.index || x.def.name === parent);
  const current = items[selected]?.index;
  // Trên web, chia chiều rộng khả dụng trước khi đo chữ để nhãn dài không đẩy tab cuối ra ngoài.
  // Chỉ cuộn khi không đủ chỗ cho vùng chạm tối thiểu của tất cả các tab.
  useEffect(() => {
    if (stripWidth && selected >= 0) {
      strip.current?.scrollTo({ x: Math.max(0, minTabWidth * (selected + 0.5) - stripWidth / 2), animated: false });
    }
  }, [minTabWidth, selected, stripWidth]);
  if (selected < 0) return null;
  if (tier === 'desktop')
    return <SideBar items={items} current={current} state={state} emitter={emitter} navigateToTab={navigateToTab} />;
  const render = (x: (typeof items)[number]) => {
    const on = current === x.index;
    const label = x.def.short ?? x.def.title;
    return (
      <Pressable
        key={x.route.key}
        accessibilityRole="tab"
        accessibilityLabel={x.def.badge ? `${x.def.title}, ${x.def.badge} mục mới` : x.def.title}
        accessibilityState={{ selected: on }}
        // react-native-web không chuyển accessibilityState.selected thành aria-selected; ghi thẳng để trình đọc màn hình báo mục đang mở.
        aria-selected={on}
        onPress={() => {
          const ev = emitter.emit({ type: 'tabPress', target: x.route.key, canPreventDefault: true });
          if (state.index !== x.index && !ev.defaultPrevented) navigateToTab(x.route.key);
        }}
        style={{
          minWidth: Platform.OS === 'web' ? minTabWidth : undefined,
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: twoLines ? 0 : labelWidth(x),
          alignItems: 'center',
          justifyContent: 'flex-start',
          gap: space.xs,
          paddingTop: space.xs + space.xxs,
          paddingBottom: space.xxs,
        }}
      >
        {/* Khung biểu tượng cao cố định để nhãn các tab thẳng hàng, dù biểu tượng là phông hay hình vẽ. */}
        <View style={{ height: 24, alignItems: 'center', justifyContent: 'center' }}>
          {on && (
            <View
              style={{
                position: 'absolute',
                left: -14,
                top: -2,
                width: 52,
                height: 28,
                borderRadius: radiusExtra.pill,
                backgroundColor: C.primarySoft,
              }}
            />
          )}
          <View>
            <AppIcon name={on ? x.def.iconOn : x.def.icon} size={24} color={on ? C.primary : C.textFaint} />
          </View>
          {x.def.badge ? (
            <View
              style={{
                position: 'absolute',
                top: -4,
                right: -12,
                minWidth: 20,
                minHeight: 20,
                borderRadius: radiusExtra.pill,
                backgroundColor: C.red,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: space.xs,
              }}
            >
              <Text
                maxFontSizeMultiplier={1.3}
                style={{ color: C.onPrimary, fontSize: T.caption, lineHeight: 16, fontWeight: '700' }}
              >
                {x.def.badge}
              </Text>
            </View>
          ) : null}
        </View>
        <FontScaleContext.Provider value={FONT_SCALE}>
          <Text
            maxFontSizeMultiplier={1.3}
            style={{
              maxWidth: '100%',
              fontSize: labelSize,
              lineHeight: 20,
              textAlign: 'center',
              color: on ? C.primary : C.textSoft,
              fontWeight: '500',
            }}
          >
            {twoLines ? label.replace(' ', '\n') : label}
          </Text>
        </FontScaleContext.Provider>
      </Pressable>
    );
  };
  return (
    <View
      testID="dieu-huong"
      onLayout={(e) => onHeight(Math.max(TAB_BAR_HEIGHT, Math.ceil(e.nativeEvent.layout.height - insets.bottom)))}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}
      pointerEvents="box-none"
    >
      <View style={{ width: '100%', maxWidth: 1080 }}>
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: C.card,
            paddingBottom: insets.bottom,
            paddingHorizontal: space.m,
            minHeight: TAB_BAR_HEIGHT + insets.bottom,
            borderTopWidth: 1,
            borderTopColor: C.border,
          }}
        >
          {Platform.OS === 'web' ? (
            <ScrollView
              ref={strip}
              horizontal
              onLayout={(e) => setStripWidth(e.nativeEvent.layout.width)}
              contentContainerStyle={{ width: '100%', minWidth: minTabWidth * items.length }}
            >
              {items.map(render)}
            </ScrollView>
          ) : (
            items.map(render)
          )}
        </View>
      </View>
    </View>
  );
}

type Item = { route: BottomTabBarProps['state']['routes'][number]; index: number; def: TabDef };

/**
 * Thanh bên trái ở màn rộng (từ 1024 px, Stage 9A): nền navy liền với thanh nhận diện của màn chính, thương hiệu ở trên,
 * các mục điều hướng xếp dọc. Cùng tab, cùng sự kiện tabPress như thanh đáy.
 */
function SideBar({
  items,
  current,
  state,
  emitter,
  navigateToTab,
}: Pick<BottomTabBarProps, 'state' | 'emitter' | 'navigateToTab'> & { items: Item[]; current: number }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: size.sidebar,
        backgroundColor: C.navy,
        paddingTop: insets.top + 20,
        paddingHorizontal: space.m,
        gap: space.xs,
        borderRightWidth: 1,
        borderRightColor: C.onNavyHairline,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s,
          paddingHorizontal: space.s,
          marginBottom: space.l,
        }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <AppMark compact />
        <Text style={{ color: C.onPrimary, fontWeight: '700', fontSize: T.body }}>{APP_NAME}</Text>
      </View>
      {items
        .filter((x) => !x.def.hidden)
        .map((x) => {
          const on = current === x.index;
          return (
            <Pressable
              key={x.route.key}
              accessibilityRole="tab"
              accessibilityLabel={x.def.badge ? `${x.def.title}, ${x.def.badge} mục mới` : x.def.title}
              accessibilityState={{ selected: on }}
              aria-selected={on}
              onPress={() => {
                const ev = emitter.emit({ type: 'tabPress', target: x.route.key, canPreventDefault: true });
                if (state.index !== x.index && !ev.defaultPrevented) navigateToTab(x.route.key);
              }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.m,
                minHeight: 44,
                paddingHorizontal: space.m,
                borderRadius: radius.m,
                backgroundColor: on ? C.onNavyTint : pressed ? C.onNavyHairline : 'transparent',
              })}
            >
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 10,
                  bottom: 10,
                  width: 3,
                  borderRadius: 2,
                  backgroundColor: on ? C.brandMint : 'transparent',
                }}
              />
              <AppIcon name={on ? x.def.iconOn : x.def.icon} size={20} color={on ? C.onPrimary : C.onPrimarySoft} />
              <Text
                style={{
                  flex: 1,
                  color: on ? C.onPrimary : C.onPrimarySoft,
                  fontWeight: on ? '700' : '500',
                  fontSize: T.small,
                }}
              >
                {x.def.title}
              </Text>
              {x.def.badge ? (
                <View
                  style={{
                    minWidth: 20,
                    height: 20,
                    borderRadius: 10,
                    backgroundColor: C.red,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: space.xs,
                  }}
                >
                  <Text style={{ color: C.onPrimary, fontSize: T.min, fontWeight: '700' }}>{x.def.badge}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
    </View>
  );
}

/** Thanh tab theo vai trò; chặn truy cập nếu tài khoản không đúng vai trò (đặc tả mục 9). */
export function RoleTabs({ role, tabs }: { role: Role; tabs: TabDef[] }) {
  const { me } = useStore();
  const [height, setHeight] = useState(TAB_BAR_HEIGHT);
  if (!me || me.role !== role) return <Redirect href="/" />;
  return (
    <TabBarHeight.Provider value={height}>
      {/* Có màn mở từ menu của một tab thì nút lùi trở về đúng nơi vừa mở, thay vì luôn về tab đầu. */}
      <Tabs
        backBehavior={tabs.some((t) => t.parent) ? 'history' : undefined}
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <BottomBar {...props} onHeight={setHeight} tabs={tabs} />}
      >
        {tabs.map((t) => (
          <Tabs.Screen key={t.name} name={t.name} options={{ title: t.title }} />
        ))}
      </Tabs>
    </TabBarHeight.Provider>
  );
}

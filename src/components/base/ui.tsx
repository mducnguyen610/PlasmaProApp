import { patientTitle } from '@/lib/patient/patientIdentity';
import { NavCircle } from '@/components/base/NavCircle';
import { HelpButton } from '@/components/roles/HelpGuide';
// Bộ thành phần giao diện Stage 9A, hướng "Clinical Precision" (PLASMA_PRO_STAGE_9A_DESIGN_SYSTEM.md):
// tiêu đề trái ở màn chính, căn giữa ở màn chi tiết, khối phẳng viền mảnh, nút đặc không gradient.
import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { Image } from 'expo-image';
import { router, useFocusEffect, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScrollLockProvider, useScrollLockHost } from '@/components/base/scrollLock';
import { useInk, useSurface } from '@/components/base/surface';
import { BoxTextContext, MONO, PrimaryActionWeightContext, Text, TextInput } from '@/components/base/Text';
import { hasHelp, type HelpTopic } from '@/lib/roles/help';
import { usePhotoSource } from '@/lib/images/photoFiles';
import { useStore } from '@/lib/store';
import type { Patient, Role, WoundImage } from '@/lib/types';
import {
  navigation,
  bar,
  C,
  GROUP_GAP,
  groupCard,
  cardShape,
  stage,
  type Ink,
  raised,
  footerEdge,
  layout,
  numeric,
  radius,
  interaction,
  radiusExtra,
  semantic,
  type Semantic,
  size,
  T,
  type Tone,
  typeScale,
  space,
} from '@/theme';

export type IconName = AppIconName;

/** Tông của thanh tiêu đề đang bọc phần tử: 'dark' trong buồng chụp, 'light' ở nơi khác. */
export const HeaderToneContext = createContext<'light' | 'dark'>('light');
export const useHeaderTone = () => useContext(HeaderToneContext);

/** Phần còn lại cho nội dung thấp hơn mức này (bàn phím mở trên máy thấp, chữ lớn) thì tiêu đề chỉ giữ hàng đầu để ô đang nhập không bị che. */
const MIN_BODY_HEIGHT = 120;
const HeaderCramped = createContext(false);

/** Không tính vùng an toàn vào chiều cao hàng điều hướng. */
export function Header({
  help,
  title,
  subtitle,
  back,
  right,
  children,
  titleTestID,
  subtitleTestID,
  rightInline,
  rightWidth,
  onBack,
  backTestID,
  backLabel = 'Quay lại',
  disabled,
  identity,
  context,
  titleLabel,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  children?: ReactNode;
  help?: HelpTopic;
  titleTestID?: string;
  subtitleTestID?: string;
  /** Có nút lùi mà bên phải nhiều hơn một nút: bề rộng thật của cụm nút, để tiêu đề không bị đè. */
  rightWidth?: number;
  rightInline?: boolean;
  onBack?: () => void;
  backTestID?: string;
  backLabel?: string;
  disabled?: boolean;
  identity?: { patient: Patient | undefined; wound?: string; location?: string };
  /** Dòng ngữ cảnh ngay dưới tiêu đề, cùng khối với nút lùi (màn chụp cần nhường chiều cao cho camera). */
  context?: ReactNode;
  /** Lời đọc của tiêu đề khi cần nói rõ hơn chữ trên màn. */
  titleLabel?: string;
}) {
  const insets = useSafeAreaInsets();
  const cramped = useContext(HeaderCramped);
  const { me } = useStore();
  const dark = useSurface() === 'stage';
  const ink = dark ? stage.text : C.text;
  // Ba vai trò dùng chung thanh tiêu đề. Nút trợ giúp chỉ hiện khi vai trò có bài cho mục đó.
  const inApp = !!me && !dark;
  const record = me?.role === 'doctor' ? patientTitle(identity?.patient) : (identity?.patient?.code ?? '');
  const showHelp = !!help && hasHelp(me?.role, help);
  const { width, fontScale } = useWindowDimensions();
  const inline = !!right && !!rightInline;
  const wrapActions = Platform.OS === 'web' && !back && inline;
  const side = navigation.touch * (showHelp && inline ? 2 : 1);
  // Giữ tâm màn hình nếu đủ chỗ. Thu khoảng trống bên trái trước khi phải ngắt tên dài.
  const inset = back && width < 360 ? 0 : space.xs;
  const titleWidth = Math.max(0, width - (rightWidth ?? side) - navigation.touch - 2 * inset);
  const goBack = () => (onBack ? onBack() : router.canGoBack() ? router.back() : router.replace('/'));
  const heading = (
    <Text
      testID={titleTestID}
      accessibilityRole="header"
      accessibilityLabel={me ? `${titleLabel ?? title}. Vai trò: ${ROLE_BADGE[me.role].label}` : (titleLabel ?? title)}
      style={{
        flexGrow: 1,
        flexBasis: wrapActions ? navigation.touch * 2 : undefined,
        marginLeft: wrapActions ? space.l - inset : undefined,
        flexShrink: back ? 0 : 1,
        maxWidth: back ? titleWidth : undefined,
        minWidth: 0,
        textAlign: back ? 'center' : 'left',
        color: ink,
        fontSize: inApp ? T.screenTitle : back ? T.titleM : width / fontScale < 360 ? T.titleL : T.screenTitle,
        fontWeight: '700',
      }}
    >
      {title}
    </Text>
  );
  return (
    <HeaderToneContext.Provider value={dark ? 'dark' : 'light'}>
      <View style={{ backgroundColor: dark ? stage.bg : C.card, paddingTop: insets.top }}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <View
          testID="thanh-tieu-de"
          style={{
            minHeight: navigation.height,
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: wrapActions ? 'wrap' : 'nowrap',
            paddingHorizontal: inset,
            paddingLeft: back || wrapActions ? inset : space.l,
          }}
        >
          {back && (
            <View style={{ width: rightWidth ? navigation.touch : side, minWidth: navigation.touch, flexShrink: 1 }}>
              <NavCircle
                action="back"
                dark={dark}
                testID={backTestID}
                disabled={disabled}
                label={backLabel}
                onPress={goBack}
              />
            </View>
          )}
          {context ? (
            <View style={{ flexGrow: 1, maxWidth: titleWidth, minWidth: 0, paddingVertical: space.xs }}>
              {heading}
              {context}
            </View>
          ) : (
            heading
          )}
          <View
            style={{
              width: back ? (rightWidth ?? side) : undefined,
              marginLeft: wrapActions ? 'auto' : undefined,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'flex-end',
            }}
          >
            {showHelp && <HelpButton topic={help} dark={dark} color={dark ? ink : C.primary} />}
            {inline && right}
          </View>
        </View>
        {/* Bệnh nhân chỉ xem hồ sơ của mình: dòng nhận diện là vị trí vết, không có mã hồ sơ và mã vết. */}
        {!cramped && identity && me?.role !== 'patient' && (
          <IdentityLine
            testID={subtitleTestID}
            text={me?.role === 'doctor' ? record : [record, identity.wound].filter(Boolean).join(' · ')}
          />
        )}
        {!cramped && (subtitle || identity?.location) ? (
          <Text
            testID={identity && me?.role !== 'patient' ? undefined : subtitleTestID}
            style={{
              paddingHorizontal: space.l,
              paddingBottom: space.s,
              textAlign: back ? 'center' : 'left',
              fontSize: T.small,
              fontWeight: inApp && !back ? '600' : '400',
              color: inApp && !back ? C.text : dark ? stage.textSoft : C.textSoft,
            }}
          >
            {subtitle || identity?.location}
          </Text>
        ) : null}
        {right && !inline ? (
          <View style={{ flexDirection: 'row', paddingHorizontal: space.l, paddingBottom: space.s }}>{right}</View>
        ) : null}
        {children}
      </View>
    </HeaderToneContext.Provider>
  );
}

/** Dòng nhận diện ngay dưới tiêu đề của mọi màn chi tiết: người bệnh đậm, vị trí vết ở dòng nhạt kế tiếp. Không khung, không nền màu. */
export function IdentityLine({
  text,
  detail,
  testID,
  label,
}: {
  text: string;
  detail?: string;
  testID?: string;
  /** Lời đọc thay cho cả hai dòng. */ label?: string;
}) {
  const K = useInk();
  return (
    <View
      testID={testID}
      accessible={label ? true : undefined}
      accessibilityLabel={label}
      style={{ paddingHorizontal: space.l, paddingBottom: space.xxs }}
    >
      <Text
        accessibilityLabel={`Bệnh nhân ${text}`}
        style={[{ textAlign: 'center', color: K.text, fontSize: T.small, fontWeight: '600' }, numeric]}
      >
        {text}
      </Text>
      {detail ? <Text style={{ textAlign: 'center', color: K.textSoft, fontSize: T.small }}>{detail}</Text> : null}
    </View>
  );
}

const ROLE_BADGE: Record<Role, { label: string; icon: IconName }> = {
  patient: { label: 'Bệnh nhân', icon: 'person-outline' },
  doctor: { label: 'Bác sĩ', icon: 'medkit-outline' },
  admin: { label: 'Quản trị viên', icon: 'shield-checkmark-outline' },
};

export function HeaderButton({ icon, label, onPress }: { icon: IconName; label?: string; onPress: () => void }) {
  const dark = useHeaderTone() === 'dark';
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        s.headerBtn,
        dark && s.headerBtnDark,
        pressed && { opacity: interaction.pressedOpacity },
      ]}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <AppIcon name={icon} size={20} color={dark ? C.onPrimary : C.primary} />
      {label ? <Text style={[s.headerBtnText, dark && { color: C.onPrimary }]}>{label}</Text> : null}
    </Pressable>
  );
}

/** Chiều cao thanh tab (không kể vùng an toàn). Dùng chung với RoleTabs. */
export const TAB_BAR_HEIGHT = 56;
export const TabBarHeight = createContext(TAB_BAR_HEIGHT);

/** Vai trò có thanh tab nổi ở đáy (RoleTabs); màn hình trong các nhóm này cần chừa chỗ cho thanh tab. */
const TAB_GROUPS = ['patient', 'doctor', 'admin'];
/** Màn mở từ menu, có nút quay lại và không có thanh tab (hidden trong RoleTabs). */
const NO_TAB_BAR = ['doctor/account', 'doctor/dataset', 'patient/account', 'admin/account'];

/**
 * Màn có thanh tiêu đề và vùng cuộn. `footer` (tùy chọn, giao diện theo tác vụ GĐ-0): vùng nút cố định ở đáy, ngoài vùng cuộn.
 * Màn không truyền `footer` hiển thị như trước. Màn có thanh tab thì footer nằm ngay trên thanh; màn có ô nhập cần thêm xử lý bàn phím trước khi dùng.
 */
/** Bề rộng cửa sổ theo bậc bố cục Stage 9A: phone dưới 768, tablet 768 đến 1023, desktop từ 1024 (có thanh bên). */
export function useLayoutTier() {
  const w = useWindowDimensions().width;
  return w >= layout.breakpoint.desktop ? 'desktop' : w >= layout.breakpoint.tablet ? 'tablet' : 'phone';
}

/**
 * renderList (album ảnh): màn có danh sách dài dùng FlatList làm vùng cuộn thay cho ScrollView, để chỉ dựng các ô đang thấy.
 * Screen truyền đúng kiểu dáng vùng nội dung (lề, khoảng chừa thanh tab, bề rộng tối đa) để màn danh sách trông như màn thường.
 */
// Cùng một khóa cho các bước thay nhau tại chân màn, kể cả khi nút được gắn lại.
const ActionLock = createContext<(() => boolean) | null>(null);

function useActionLock() {
  const until = useRef(0);
  return useCallback(() => {
    const now = performance.now();
    if (now < until.current) return false;
    until.current = now + interaction.actionDelayMs;
    return true;
  }, []);
}

export function ActionPressable({ onPress, ...props }: ComponentProps<typeof Pressable>) {
  const shared = useContext(ActionLock);
  const local = useActionLock();
  const start = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  function track({ nativeEvent: e }: GestureResponderEvent) {
    const origin = start.current;
    if (origin && Math.hypot(e.pageX - origin.x, e.pageY - origin.y) > interaction.dragTolerance) moved.current = true;
  }
  return (
    <Pressable
      {...props}
      onPressIn={({ nativeEvent: e }) => {
        start.current = { x: e.pageX, y: e.pageY };
        moved.current = false;
      }}
      onPressMove={track}
      onPress={(event) => {
        track(event);
        start.current = null;
        if (moved.current || !(shared ?? local)()) return;
        onPress?.(event);
      }}
    />
  );
}

export function BottomActionBar({ children }: { children: ReactNode }) {
  const { width, fontScale } = useWindowDimensions();
  const actions = Children.toArray(children);
  // Nút phụ chiếm 2/5, nút chính 3/5. Nhãn nào không đủ chỗ trên một dòng thì xếp dọc cả hàng, không để nhãn rớt chữ.
  const room = Math.min(width, size.maxContent) - 2 * space.l - space.m;
  const need = (action: ReactNode) => {
    const p = isValidElement<{ label?: string; icon?: string }>(action) ? action.props : {};
    return typeof p.label === 'string'
      ? p.label.length * T.body * 0.6 * fontScale + 2 * space.m + (p.icon ? 28 : 0)
      : 0;
  };
  const stack =
    width / fontScale < 310 ||
    (actions.length > 1 &&
      actions.some((a, i) => need(a) > (room * (i === 0 ? 2 : 3)) / (2 + 3 * (actions.length - 1))));
  return (
    <View style={{ flexDirection: stack ? 'column' : 'row', gap: space.m }}>
      {actions.map((action, i) => (
        <View key={i} style={stack ? undefined : { flex: i === 0 ? 2 : 3, minWidth: 0 }}>
          {action}
        </View>
      ))}
    </View>
  );
}

/** true ở mọi màn sau đăng nhập, trừ buồng chụp nền tối: bật kiểu trình bày chung của ba vai trò. */
const AppPage = createContext(false);

/** Chiều cao các thông báo nằm trên màn. KeyboardAvoidingView tính theo khung cha nên cần cộng thêm, nếu không bàn phím che nút cuối màn. */
export const TopNoticeHeight = createContext(0);

/**
 * `topAction`: nút bắt đầu việc, cố định ngay dưới tiêu đề. Dùng ở màn vào và màn tra cứu, nơi nút không phụ thuộc phần đọc bên dưới.
 * `footer`: nút kết thúc bước (tiếp tục, lưu, xác nhận), dùng khi phải đọc hoặc điền xong mới bấm.
 */
export function Screen({
  children,
  header,
  padded = true,
  scrollRef,
  footer,
  topAction,
  renderList,
  rememberScroll,
  scrollTools,
}: {
  scrollTools?: { onScroll: (y: number) => void; overlay: ReactNode };
  rememberScroll?: string;
  children?: ReactNode;
  header?: ReactNode;
  padded?: boolean;
  scrollRef?: React.Ref<ScrollViewInstance>;
  footer?: ReactNode;
  topAction?: ReactNode;
  renderList?: (contentContainerStyle: StyleProp<ViewStyle>) => ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const actionLock = useActionLock();
  const savedScroll = useRef(new Map<string, number>());
  const localScroll = useRef<ScrollViewInstance>(null);
  const scrollLock = useScrollLockHost();
  useImperativeHandle(scrollRef, () => localScroll.current!);
  const activeKey = useRef<string | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      if (!rememberScroll) return;
      // Bỏ qua sự kiện từ màn bị ẩn hoặc tab vừa rời.
      const frame = requestAnimationFrame(() => {
        localScroll.current?.scrollTo({ y: savedScroll.current.get(rememberScroll) ?? 0, animated: false });
        activeKey.current = rememberScroll;
      });
      return () => {
        cancelAnimationFrame(frame);
        activeKey.current = undefined;
      };
    }, [rememberScroll]),
  );
  const segments = useSegments() as string[];
  const tier = useLayoutTier();
  const inTabGroup = TAB_GROUPS.includes(segments[0] ?? '');
  // Stage 9A: từ 1024 px, nhóm có thanh tab dùng thanh bên trái (RoleTabs); không còn thanh tab ở đáy.
  const sidebar = inTabGroup && tier === 'desktop';
  const tabBarHeight = useContext(TabBarHeight);
  const hasTabBar = inTabGroup && !sidebar && !NO_TAB_BAR.includes(segments.slice(0, 2).join('/'));
  const gutter = layout.gutter[tier];
  const { height: screenHeight } = useWindowDimensions();
  // Có thanh tab: mục cuối dừng ngay trên thanh, chừa thêm 8. Màn không có thanh tab chỉ chừa vùng an toàn và 16.
  // Có footer: vùng an toàn đáy do footer chừa, nội dung chỉ cần khoảng thở 16 trên footer.
  const bottom = footer
    ? 16
    : sidebar
      ? insets.bottom + 32
      : hasTabBar
        ? tabBarHeight + insets.bottom + space.s
        : insets.bottom + 16;
  // Giai đoạn 2: màn có footer và ô nhập (B07) cần đẩy footer lên trên bàn phím; ứng dụng edge-to-edge nên cửa sổ không tự co.
  // Chỉ bọc khi có footer để các màn khác giữ nguyên hành vi.
  const noticeHeight = useContext(TopNoticeHeight);
  const Wrap = footer ? KeyboardAvoidingView : View;
  const wrapProps = footer
    ? {
        behavior: Platform.OS === 'ios' ? ('padding' as const) : ('height' as const),
        keyboardVerticalOffset: noticeHeight,
      }
    : {};
  // Bề rộng nội dung: điện thoại và máy tính bảng giữ một cột đọc được (size.maxContent); máy tính rộng hơn (layout.maxContentWide).
  const maxContent = tier === 'desktop' ? layout.maxContentWide : size.maxContent;
  const onStage = useSurface() === 'stage';
  const inApp = !!useStore().me && !onStage;
  // Chỉ ghi chiều cao tiêu đề khi còn đủ dòng, để tiêu đề không co rồi lại giãn liên tục.
  const [frameHeight, setFrameHeight] = useState(0);
  const [fixedHeight, setFixedHeight] = useState({ header: 0, footer: 0 });
  const cramped =
    !!footer &&
    !onStage &&
    frameHeight > 0 &&
    fixedHeight.header > 0 &&
    frameHeight - fixedHeight.header - fixedHeight.footer < MIN_BODY_HEIGHT;
  const measure = (part: 'header' | 'footer') =>
    footer
      ? ({ nativeEvent }: LayoutChangeEvent) => {
          const { height } = nativeEvent.layout;
          if (part === 'header' && cramped) return;
          setFixedHeight((old) => (old[part] === height ? old : { ...old, [part]: height }));
        }
      : undefined;
  const body = renderList ? (
    renderList([
      padded && { paddingHorizontal: gutter, paddingTop: tier === 'phone' ? 16 : 24 },
      { paddingBottom: bottom, width: '100%', maxWidth: maxContent + gutter * 2, alignSelf: 'center' },
    ])
  ) : (
    <ScrollView
      ref={localScroll}
      scrollEnabled={!scrollLock.locked}
      scrollEventThrottle={32}
      onScroll={
        rememberScroll || scrollTools
          ? (e) => {
              const y = Math.max(0, e.nativeEvent.contentOffset.y);
              if (rememberScroll && activeKey.current === rememberScroll) savedScroll.current.set(rememberScroll, y);
              scrollTools?.onScroll(y);
            }
          : undefined
      }
      contentContainerStyle={[
        padded && {
          paddingHorizontal: gutter,
          paddingTop: tier === 'phone' ? space.m : space.xl,
          gap: inApp ? GROUP_GAP : tier === 'phone' ? space.m : space.l,
        },
        { paddingBottom: bottom, width: '100%', maxWidth: maxContent + gutter * 2, alignSelf: 'center' },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <ScrollLockProvider change={scrollLock.change}>{children}</ScrollLockProvider>
    </ScrollView>
  );
  return (
    <AppPage.Provider value={inApp}>
      <Wrap
        {...wrapProps}
        style={[
          { flex: 1, backgroundColor: onStage ? stage.bg : C.bg, width: '100%' },
          sidebar ? { paddingLeft: size.sidebar } : { maxWidth: 1180, alignSelf: 'center' },
        ]}
      >
        {/* Khung trong co lại theo bàn phím ở cả Android (height) lẫn iOS (padding), nên đo ở đây thay vì ở Wrap. */}
        <View
          style={{ flex: 1 }}
          onLayout={
            footer ? ({ nativeEvent }: LayoutChangeEvent) => setFrameHeight(nativeEvent.layout.height) : undefined
          }
        >
          {header ? (
            <View
              testID="khung-tieu-de"
              onLayout={measure('header')}
              style={{ zIndex: 2, backgroundColor: onStage ? stage.bg : C.card }}
            >
              <HeaderCramped.Provider value={cramped}>{header}</HeaderCramped.Provider>
            </View>
          ) : null}
          {topAction ? (
            <View
              testID="screen-top-action"
              style={{
                zIndex: 2,
                backgroundColor: C.bg,
                paddingTop: space.xs,
                paddingBottom: space.s,
                paddingHorizontal: gutter,
              }}
            >
              <View style={{ width: '100%', maxWidth: maxContent, alignSelf: 'center' }}>
                <ActionLock.Provider value={actionLock}>{topAction}</ActionLock.Provider>
              </View>
            </View>
          ) : null}
          {/* Nội dung không rộng quá maxContent (cộng lề hai bên) để dòng chữ và nút không giãn hết khổ máy tính bảng (A08). */}
          {scrollTools ? (
            <View style={{ flex: 1 }}>
              {body}
              {scrollTools.overlay}
            </View>
          ) : (
            body
          )}
          {footer ? (
            <View
              testID="screen-footer"
              onLayout={measure('footer')}
              style={[
                s.footer,
                onStage && s.footerStage,
                {
                  paddingBottom: hasTabBar
                    ? tabBarHeight + insets.bottom + space.m
                    : footerEdge.bottom(insets.bottom, screenHeight),
                  paddingHorizontal: gutter,
                },
              ]}
            >
              <View style={{ width: '100%', maxWidth: maxContent, alignSelf: 'center' }}>
                <ActionLock.Provider value={actionLock}>{footer}</ActionLock.Provider>
              </View>
            </View>
          ) : null}
        </View>
      </Wrap>
    </AppPage.Provider>
  );
}

/**
 * Thẻ. Mọi thẻ bao ngoài có bóng nhẹ và viền rất mảnh, thẻ lồng phẳng; `hero` giữ để mã cũ biên dịch, không còn khác biệt.
 */
export function Card({
  flat,
  ...props
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  hero?: boolean;
  /** Mức 3: nội dung nằm thẳng trên nền, không khung, không bóng (DESIGN_SYSTEM.md 3.4). */ flat?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  // Thẻ bao ngoài có bóng nhẹ và viền rất mảnh; thẻ nằm trong thẻ khác phẳng, chỉ viền mảnh, không đổ bóng.
  const nested = useContext(CardDepthContext);
  const onStage = useSurface() === 'stage';
  if (flat && !nested && !onStage) return <FlatBlock {...props} />;
  return (
    <CardDepthContext.Provider value>
      <CardInner {...props} nested={nested} />
    </CardDepthContext.Provider>
  );
}

/** Khối phẳng: cùng lề với tiêu đề nhóm. Có viền riêng (câu thiếu, câu lỗi) thì giữ đệm để viền không dính chữ. */
function FlatBlock({
  children,
  style,
  onPress,
  accessibilityLabel,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const own = StyleSheet.flatten(style) as ViewStyle | undefined;
  const framed = !!own?.borderWidth;
  const box: StyleProp<ViewStyle> = framed
    ? [s.card, { borderRadius: radius.card }, own]
    : [
        { gap: space.s },
        own,
        { padding: 0, paddingHorizontal: 0, paddingVertical: 0, paddingTop: 0, paddingBottom: 0 },
      ];
  // Khối nằm trong khối phẳng vẫn là phần con: chỉ viền mảnh, không đổ bóng.
  return (
    <CardDepthContext.Provider value>
      {onPress ? (
        <Pressable
          testID={testID}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [box, pressed && { opacity: 0.7 }]}
        >
          {children}
        </Pressable>
      ) : (
        <View testID={testID} style={box}>
          {children}
        </View>
      )}
    </CardDepthContext.Provider>
  );
}

/** true khi phần tử nằm trong một Card: thẻ lồng không đổ bóng. */
const CardDepthContext = createContext(false);

function CardInner({
  children,
  style,
  onPress,
  accessibilityLabel,
  testID,
  nested,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  hero?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  nested: boolean;
}) {
  // Buồng chụp nền tối: khối tối phẳng, viền mảnh, không bóng.
  const onStage = useSurface() === 'stage';
  const inApp = useContext(AppPage);
  const shape = [cardShape(), onStage ? s.cardStage : nested ? s.cardFlat : inApp ? groupCard : s.cardRaised];
  // Thẻ mở đầu bằng SectionHeader thì thanh tiêu đề trải hết chiều rộng, bo theo hai góc trên;
  // phần còn lại nằm trong thân thẻ nền trắng, giữ khoảng đệm và khoảng cách như thẻ thường.
  const items = Children.toArray(children);
  const first = items[0];
  if (isValidElement(first) && first.type === SectionHeader) {
    const { outer, inner } = splitCardStyle(style);
    const body = items.slice(1);
    const content = (
      <InCardContext.Provider value={body.length ? 'body' : 'only'}>
        {first}
        {body.length ? <View style={[s.cardBody, inner]}>{body}</View> : null}
      </InCardContext.Provider>
    );
    // Trên iOS, lớp cắt góc cũng cắt bóng nếu đặt cả hai trên cùng một View.
    const framed = [s.cardFramed, shape, s.cardSection, outer];
    if (inApp && !nested) {
      const clipped = <View style={[s.cardFramed, cardShape()]}>{content}</View>;
      const raisedFrame = [groupCard, { backgroundColor: C.card }, outer];
      return onPress ? (
        <Pressable
          testID={testID}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [raisedFrame, pressed && { opacity: 0.85 }]}
        >
          {clipped}
        </Pressable>
      ) : (
        <View testID={testID} style={raisedFrame}>
          {clipped}
        </View>
      );
    }
    if (onPress) {
      return (
        <Pressable
          testID={testID}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [framed, pressed && { opacity: 0.85 }]}
        >
          {content}
        </Pressable>
      );
    }
    return (
      <View testID={testID} style={framed}>
        {content}
      </View>
    );
  }
  if (onPress) {
    return (
      <Pressable
        testID={testID}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [s.card, shape, style, pressed && { opacity: 0.85 }]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View testID={testID} style={[s.card, shape, style]}>
      {children}
    </View>
  );
}

/** Thuộc tính bố cục bên trong thẻ (đệm, khoảng cách, hướng xếp) chuyển vào thân thẻ; phần còn lại giữ ở khung ngoài. */
const BODY_KEYS = /^(padding|gap|rowGap|columnGap|flexDirection|flexWrap|alignItems|justifyContent)/;
function splitCardStyle(style?: StyleProp<ViewStyle>) {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (BODY_KEYS.test(k) ? inner : outer)[k] = v;
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}

const InCardContext = createContext<false | 'body' | 'only'>(false);

/**
 * Thanh tiêu đề của một khối thông tin cấp màn: nền #EAF3FB, chữ navy đậm vừa 18
 * (bác sĩ 20 theo hệ số cỡ chữ), biểu tượng màu primary. Đặt làm phần tử đầu tiên của `Card` thì trải hết chiều rộng
 * và bo theo hai góc trên. Bên phải có thể có ngày cập nhật (`meta`), hành động phụ (`action`), nội dung tùy ý (`right`)
 * và mũi tên mở rộng khi truyền `onToggle`. Không dùng cho tiêu đề nhỏ trong thẻ hoặc từng hàng dữ liệu.
 */
export function SectionHeader({
  children,
  icon,
  meta,
  caption,
  action,
  actionLabel,
  onAction,
  right,
  expanded,
  onToggle,
  testID,
  accessibilityLabel,
}: {
  children: ReactNode;
  icon?: AppIconName;
  meta?: string;
  caption?: string;
  action?: string;
  actionLabel?: string;
  onAction?: () => void;
  right?: ReactNode;
  expanded?: boolean;
  onToggle?: () => void;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const inCard = useContext(InCardContext);
  const title = (
    <View style={{ flex: 1, gap: space.xxs }}>
      <Text style={s.sectionHeaderTitle} accessibilityRole="header">
        {children}
      </Text>
      {caption ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{caption}</Text> : null}
    </View>
  );
  const tail = (
    <>
      {meta ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{meta}</Text> : null}
      {right}
      {action && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={actionLabel ?? action}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44, paddingLeft: space.xs }}
        >
          <Text style={{ color: C.primary, fontSize: T.small, fontWeight: '600' }}>{action}</Text>
          <AppIcon name="chevron-forward" size={16} color={C.primary} />
        </Pressable>
      ) : null}
      {onToggle ? <AppIcon name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={C.primary} /> : null}
    </>
  );
  const box = [s.sectionHeader, !inCard && s.sectionHeaderAlone, inCard === 'only' && { borderBottomWidth: 0 }];
  const inner = (
    <>
      {icon ? <AppIcon name={icon} size={20} color={C.primary} /> : null}
      {title}
      {tail}
    </>
  );
  if (onToggle) {
    return (
      <Pressable
        testID={testID}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: !!expanded }}
        aria-expanded={!!expanded}
        accessibilityLabel={
          accessibilityLabel ?? (caption ? `${typeof children === 'string' ? children : ''}, ${caption}` : undefined)
        }
        style={({ pressed }) => [box, pressed && { opacity: 0.8 }]}
      >
        {inner}
      </Pressable>
    );
  }
  return (
    <View testID={testID} style={box}>
      {inner}
    </View>
  );
}

/** TitleView của mẫu: tiêu đề xám, bên phải chữ xanh kèm mũi tên. */
/**
 * Tiêu đề nhóm nội dung. Stage 9A: 18 pt đậm màu navy, liên kết hành động nhỏ có mũi tên;
 * `caption` (tùy chọn) là một dòng giải thích ngay dưới tiêu đề, thay cho đoạn chữ xám rời nằm giữa tiêu đề và nội dung.
 */
/** Một mục của màn: tiêu đề và nội dung đi liền nhau, tách khỏi mục khác bằng khoảng cách chung của Screen. */
export function Section({
  title,
  right,
  caption,
  children,
  testID,
}: {
  title: string;
  right?: ReactNode;
  caption?: string;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View testID={testID} style={{ gap: space.s }}>
      <SectionTitle right={right} caption={caption}>
        {title}
      </SectionTitle>
      {children}
    </View>
  );
}

export function SectionTitle({
  children,
  right,
  action,
  actionLabel,
  onAction,
  caption,
}: {
  icon?: AppIconName;
  children: ReactNode;
  right?: ReactNode;
  action?: string;
  actionLabel?: string;
  onAction?: () => void;
  caption?: string;
}) {
  const K = useInk();
  const inApp = useContext(AppPage);
  const row = (
    <View style={[s.sectionRow, caption ? { marginTop: 0 } : null]}>
      <Text style={[s.sectionTitle, { color: K.text }, inApp && { fontWeight: '700' }]} accessibilityRole="header">
        {children}
      </Text>
      <View style={{ flex: 1 }} />
      {right}
      {action && (
        <Pressable
          onPress={onAction}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={actionLabel ?? action}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.xs,
            minHeight: 44,
            paddingHorizontal: space.xs,
          }}
        >
          <Text style={{ color: C.primary, fontSize: T.small, fontWeight: '600' }}>{action}</Text>
          <AppIcon name="chevron-forward" size={16} color={C.primary} />
        </Pressable>
      )}
    </View>
  );
  if (!caption) return row;
  return (
    <View style={{ marginTop: space.s, marginBottom: -6 }}>
      {row}
      <Text style={{ color: K.textSoft, fontSize: T.caption, lineHeight: 21 }}>{caption}</Text>
    </View>
  );
}

const tonesOf = (K: Ink): Record<Tone, [string, string]> => ({
  blue: [K.primarySoft, K.primary],
  green: [K.greenSoft, K.green],
  amber: [K.amberSoft, K.amber],
  red: [K.redSoft, K.red],
  teal: [K.tealSoft, K.teal],
  gray: [K.neutralSoft, K.textSoft],
});
const TONES = tonesOf(C);
export const TONE_BAR: Record<Tone, string> = bar;

export function Chip({ label, tone = 'blue', icon }: { label: string; tone?: Tone; icon?: AppIconName }) {
  const [bg, fg] = tonesOf(useInk())[tone];
  return (
    <View style={[s.chip, { backgroundColor: bg }]}>
      {icon && <AppIcon name={icon} size={icon === 'plasma-device' ? 16 : 12} color={fg} />}
      <Text style={[s.chipText, { color: fg }]}>{label}</Text>
    </View>
  );
}

/** Chip trạng thái theo bảng trong src/theme.status.ts: tông lấy từ vai trò ngữ nghĩa, luôn kèm biểu tượng và chữ. */
export function StatusChip({ status, label }: { status: { role: Semantic; icon: string }; label: string }) {
  return (
    <Chip label={label} tone={semantic[status.role].tone} icon={(status.icon || undefined) as IconName | undefined} />
  );
}

export function SimBadge() {
  return <Chip label="Dữ liệu mô phỏng" tone="gray" icon="flask-outline" />;
}

export function IconBadge({ icon, tone = 'blue', size = 40 }: { icon: AppIconName; tone?: Tone; size?: number }) {
  const [bg, fg] = TONES[tone];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppIcon name={icon} size={Math.round(size * 0.48)} color={fg} />
    </View>
  );
}

export function Button({
  label,
  testID,
  accessibilityLabel,
  onPress,
  icon,
  variant: variantProp = 'primary',
  disabled,
  loading,
  style,
  reason,
  armAfterMs,
}: {
  /** dangerSolid: hành động dừng hoặc nguy hiểm cần thấy ngay (Dừng chiếu ở T02), nền đỏ đặc, cao size.buttonDanger. */
  label: string;
  testID?: string;
  accessibilityLabel?: string;
  onPress: () => void;
  icon?: AppIconName;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'dangerSolid' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Lý do nút đang khóa, hiện ngay dưới nút (V20). Chỉ hiện khi disabled. */
  reason?: string;
  /**
   * Stage 8: bỏ qua lần chạm trong khoảng này (ms) kể từ khi nút hiện ra hoặc vừa hết khóa. Dùng cho nút thay chỗ nút khác
   * ở chân màn, để chạm hai lần vào nút cũ không bấm luôn nút mới. Cần `key` riêng để nút mới được gắn lại.
   * Không dùng cho nút Dừng điều trị (không được làm chậm lệnh dừng).
   */
  armAfterMs?: number;
}) {
  // Nút phụ dùng nền trắng viền xanh (outline). Áp cho cả bệnh nhân và quản trị (đồng bộ với bác sĩ).
  const primaryWeight = useContext(PrimaryActionWeightContext);
  const inFooter = !!useContext(ActionLock);
  // Trong hộp thông báo, nút nguy hiểm đứng cạnh nút Hủy nên cao bằng nhau.
  const inBox = useContext(BoxTextContext);
  const Target = inFooter && variantProp !== 'dangerSolid' && variantProp !== 'danger' ? ActionPressable : Pressable;
  const neutral = inFooter && (variantProp === 'secondary' || variantProp === 'ghost');
  const variant = variantProp === 'secondary' ? 'outline' : variantProp;
  const active = !disabled && !loading;
  const armedAt = useRef(0);
  useEffect(() => {
    if (active) armedAt.current = Date.now();
  }, [active]);
  const press = armAfterMs
    ? () => {
        if (Date.now() - armedAt.current >= armAfterMs) onPress();
      }
    : onPress;
  const off = !!disabled && !loading;
  // Buồng chụp nền tối: nút chính giữ nền C.primary; nút phụ nền trong suốt viền mảnh chữ trắng (ít nổi hơn nút chính).
  const onStage = useSurface() === 'stage';
  const K = useInk();
  const fg =
    neutral && !off
      ? K.text
      : off
        ? onStage
          ? stage.textSoft
          : interaction.disabled.fg
        : {
            primary: C.onPrimary,
            secondary: K.primary,
            outline: onStage ? stage.text : C.primary,
            danger: K.red,
            dangerSolid: C.onPrimary,
            ghost: K.primary,
          }[variant];
  const inner = (
    <>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <AppIcon name={icon} size={20} color={fg} /> : null}
      <Text style={[s.btnText, { color: fg }, variant === 'primary' && { fontWeight: primaryWeight }]}>{label}</Text>
    </>
  );
  const btn = (
    <Target
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={off ? reason : undefined}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      onPress={press}
      disabled={disabled || loading}
      style={({ pressed }) => [{ opacity: pressed && !off ? interaction.pressedOpacity : 1 }, !reason && style]}
    >
      {/* Nút khóa: nền neutral, chữ textSoft (6,58:1), không bóng; bản cũ giảm độ mờ còn 2,2:1. */}
      {off ? (
        <View
          style={[
            s.btn,
            inFooter && { paddingHorizontal: space.s },
            {
              backgroundColor:
                variant === 'ghost' ? 'transparent' : onStage ? stage.surfaceHi : interaction.disabled.bg,
            },
            variant === 'ghost' && { borderWidth: 1, borderColor: onStage ? stage.border : C.border },
            variant === 'dangerSolid' && !inBox && { minHeight: size.buttonDanger },
          ]}
        >
          {inner}
        </View>
      ) : (
        // Nút chính là nền đặc màu action (navy); trong buồng chụp nền tối là primary, không gradient và không bóng màu; nút phụ nền trắng viền xám xanh.
        <View
          style={[
            s.btn,
            inFooter && { paddingHorizontal: space.s },
            onStage && variant === 'ghost' && { paddingHorizontal: space.s },
            {
              backgroundColor:
                variant === 'primary'
                  ? onStage
                    ? C.primary
                    : C.action
                  : variant === 'outline'
                    ? onStage
                      ? 'transparent'
                      : C.card
                    : variant === 'danger'
                      ? K.redSoft
                      : variant === 'dangerSolid'
                        ? semantic.danger.solid!
                        : 'transparent',
            },
            neutral && { backgroundColor: onStage ? stage.surfaceHi : C.neutralSoft },
            !neutral &&
              variant === 'outline' && {
                borderWidth: onStage ? 1 : 1.5,
                borderColor: onStage ? stage.border : C.primary,
              },
            !neutral && variant === 'ghost' && { borderWidth: 1, borderColor: onStage ? stage.border : C.primary },
            variant === 'danger' && { borderWidth: 1, borderColor: C.redBorder },
            variant === 'dangerSolid' && !inBox && { minHeight: size.buttonDanger },
          ]}
        >
          {inner}
        </View>
      )}
    </Target>
  );
  if (!reason) return btn;
  return (
    <View style={[{ gap: space.s }, style]}>
      {btn}
      {off ? <Text style={s.hint}>{reason}</Text> : null}
    </View>
  );
}

/**
 * Trên web, trình duyệt vẽ vòng focus mặc định (outline: auto) đè lên viền ô nhập; outline-width không tắt được kiểu auto.
 * Kiểu RN chưa khai báo 'none' nên ép kiểu; chỉ áp trên web, trạng thái focus vẫn hiện bằng viền 2 px primary (A07).
 */
const NO_OUTLINE = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as unknown as TextStyle;

/**
 * Ô tìm kiếm có biểu tượng kính lúp. Cùng viền và trạng thái focus với Field (interaction.inputBorder), không có nhãn hiển thị
 * nên bắt buộc truyền accessibilityLabel qua label (A07, audit lần 2).
 */
export function SearchField({
  label,
  inputRef,
  ...props
}: TextInputProps & { label: string; inputRef?: React.Ref<import('react-native').TextInputInstance> }) {
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        s.input,
        { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: 0 },
        focused && { borderColor: interaction.inputBorder.focus, borderWidth: 2, paddingHorizontal: space.m },
      ]}
    >
      <AppIcon name="search" size={size.icon.s} color={C.textSoft} />
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        placeholderTextColor={C.textFaint}
        autoCorrect={false}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={{ flex: 1, minWidth: 0, minHeight: size.input - 2, fontSize: T.body, color: C.text, ...NO_OUTLINE }}
      />
    </View>
  );
}

/** optional: ghi "(không bắt buộc)" sau nhãn (V13). Viền theo interaction.inputBorder: nghỉ, đang nhập, lỗi. */
export function Field({
  label,
  hint,
  error,
  optional,
  hideLabel,
  ...props
}: TextInputProps & { label: string; hint?: string; error?: string | null; optional?: boolean; hideLabel?: boolean }) {
  const [focused, setFocused] = useState(false);
  const K = useInk();
  const onStage = useSurface() === 'stage';
  // Bản web không tự giãn ô nhiều dòng như Android và iOS nên chữ dài bị cắt.
  const [grown, setGrown] = useState(0);
  return (
    <View style={{ gap: space.s }}>
      {hideLabel ? null : (
        <Text style={[s.label, { color: K.textBody }]}>
          {label}
          {optional ? <Text style={{ color: K.textSoft, fontWeight: '400' }}> (không bắt buộc)</Text> : null}
        </Text>
      )}
      <TextInput
        accessibilityLabel={optional ? `${label}, không bắt buộc` : label}
        placeholderTextColor={K.textFaint}
        {...props}
        onContentSizeChange={
          Platform.OS === 'web' && props.multiline
            ? (e) => setGrown(e.nativeEvent.contentSize.height + 2)
            : props.onContentSizeChange
        }
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          s.input,
          onStage && s.inputStage,
          props.multiline && { minHeight: Math.max(80, grown), textAlignVertical: 'top' },
          focused && {
            borderColor: interaction.inputBorder.focus,
            borderWidth: 2,
            paddingHorizontal: space.m,
            paddingVertical: space.m,
          },
          error ? { borderColor: interaction.inputBorder.error } : null,
          props.style,
        ]}
      />
      {error ? (
        <Text style={[s.error, { color: K.red }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={[s.hint, { color: K.textFaint }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Choices<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; a11y?: string }[];
  onChange: (v: T) => void;
}) {
  const K = useInk();
  const onStage = useSurface() === 'stage';
  const primaryWeight = useContext(PrimaryActionWeightContext);
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityLabel={o.a11y ?? o.label}
            accessibilityState={{ checked: on, selected: on }}
            aria-checked={on}
            style={[
              s.choice,
              onStage && { backgroundColor: stage.surface, borderColor: stage.border },
              on && { backgroundColor: C.primary, borderColor: onStage ? stage.accent : C.primary },
            ]}
          >
            <Text
              style={{
                color: on ? C.onPrimary : K.textBody,
                fontWeight: on ? primaryWeight : '500',
                fontSize: T.small,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const inApp = useContext(AppPage);
  const K = useInk();
  const { width } = useWindowDimensions();
  const dark = useSurface() === 'stage';
  if (inApp || dark)
    return (
      <View
        testID="tab-noi-dung"
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          borderRadius: radius.m,
          borderWidth: 1,
          borderColor: K.border,
          backgroundColor: K.card,
        }}
      >
        {options.map((o) => {
          const selected = value === o.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="tab"
              accessibilityLabel={o.label}
              accessibilityState={{ selected }}
              aria-selected={selected}
              onPress={() => onChange(o.value)}
              style={({ pressed }) => ({
                flex: 1,
                minWidth: 0,
                minHeight: 48,
                padding: space.xs,
                justifyContent: 'center',
                alignItems: 'center',
                borderRadius: radius.m,
                backgroundColor: selected ? K.primarySoft : pressed ? K.neutralSoft : K.card,
              })}
            >
              <Text
                style={{
                  fontSize: options.length > 2 || width < 360 ? T.small : T.body,
                  textAlign: 'center',
                  color: selected ? K.primary : K.textSoft,
                  fontWeight: selected ? '700' : '500',
                }}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  return (
    <View style={s.seg} accessibilityRole="tablist">
      {options.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          accessibilityRole="tab"
          accessibilityLabel={o.label}
          accessibilityState={{ selected: value === o.value }}
          style={[s.segItem, { minWidth: options.length === 3 ? '30%' : '46%' }, value === o.value && s.segItemOn]}
        >
          <Text style={[s.segText, value === o.value && { color: C.text, fontWeight: '700' }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Dòng nhãn và giá trị. Giá trị dài (trên 24 ký tự, hoặc nhãn cộng giá trị trên 38) tự xếp nhãn ở trên, giá trị ở dưới cỡ thân bài,
 * để màn 390 px không bị dồn hai cột chữ nhỏ (đề xuất 6).
 */
export function InfoRow({
  label,
  value,
  mono,
  stack,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
  stack?: boolean;
}) {
  const K = useInk();
  const isText = typeof value === 'string' || typeof value === 'number';
  const stacked = stack ?? (isText && (String(value).length > 24 || label.length + String(value).length > 38));
  if (stacked) {
    return (
      <View style={{ gap: space.xxs, paddingVertical: space.xs }}>
        <Text style={[s.infoLabel, { color: K.textSoft }]}>{label}</Text>
        {isText ? (
          <Text
            style={[
              { color: K.text, fontSize: T.body, fontWeight: '500' },
              mono && { fontFamily: MONO, fontSize: T.caption },
            ]}
            selectable
          >
            {value}
          </Text>
        ) : (
          value
        )}
      </View>
    );
  }
  return (
    <View style={s.infoRow}>
      <Text style={[s.infoLabel, { color: K.textSoft }]}>{label}</Text>
      {isText ? (
        <Text
          style={[s.infoValue, { color: K.text }, numeric, mono && { fontFamily: MONO, fontSize: T.caption }]}
          selectable
        >
          {value}
        </Text>
      ) : (
        value
      )}
    </View>
  );
}

export function Stat({
  value,
  label,
  tone = 'blue',
  unit,
}: {
  value: string | number;
  label: string;
  tone?: Tone;
  unit?: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}${unit ? ' ' + unit : ''}`}
      style={{ flex: 1, flexDirection: 'row', gap: space.s }}
    >
      <View style={{ width: 3, borderRadius: 2, backgroundColor: TONE_BAR[tone] }} />
      <View style={{ paddingVertical: space.xxs, flex: 1, minWidth: 0 }}>
        <Text style={{ color: C.textSoft, fontWeight: '500', fontSize: T.small }}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.xs }}>
          <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleL }, numeric]}>{value}</Text>
          {unit ? <Text style={{ color: C.textSoft, fontSize: T.caption, marginBottom: space.xs }}>{unit}</Text> : null}
        </View>
      </View>
    </View>
  );
}

export function Empty({ icon = 'file-tray-outline', text }: { icon?: AppIconName; text: string }) {
  const { height } = useWindowDimensions();
  const inApp = useContext(AppPage);
  if (inApp && height < 480)
    return <Text style={{ color: C.textSoft, textAlign: 'center', fontSize: T.small }}>{text}</Text>;
  return (
    <View style={{ alignItems: 'center', paddingVertical: space.xl, paddingHorizontal: space.l, gap: space.m }}>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: radius.card,
          backgroundColor: C.neutralSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppIcon name={icon} size={24} color={C.textSoft} />
      </View>
      <Text style={{ color: C.textSoft, textAlign: 'center', fontSize: T.small, lineHeight: 22, maxWidth: 320 }}>
        {text}
      </Text>
    </View>
  );
}

/** fit: mặc định 'cover' như mọi màn; B08 dùng 'contain' để thấy đủ khung ảnh gốc, không cắt mép (P1-04b). full: ảnh lớn, tải ảnh gốc; mặc định dùng ảnh thu nhỏ khi có. */
export function WoundPhoto({
  image,
  style,
  fit = 'cover',
  full = false,
  onLoad,
  onError,
}: {
  image: WoundImage;
  style?: StyleProp<ViewStyle>;
  fit?: 'cover' | 'contain';
  full?: boolean;
  onLoad?: () => void;
  onError?: () => void;
}) {
  const source = usePhotoSource(image, !full);
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: C.photoPlaceholder }, style]}>
      <Image
        source={source}
        style={StyleSheet.absoluteFill}
        contentFit={fit}
        transition={150}
        onLoad={onLoad}
        onError={onError}
      />
    </View>
  );
}

/** Khung lưu ý có biểu tượng (cảnh báo đồng bộ, dữ liệu chưa đủ). Không dùng màu làm tín hiệu duy nhất (WCAG 1.4.1). */
export function Notice({
  children,
  tone = 'amber',
  icon = 'alert-circle-outline',
}: {
  children: ReactNode;
  tone?: Tone;
  icon?: AppIconName;
}) {
  const K = useInk();
  const box = useContext(BoxTextContext);
  const [bg, fg] = tonesOf(K)[tone];
  return (
    <View
      accessible
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        gap: space.s,
        alignItems: 'flex-start',
        paddingVertical: space.m,
        paddingRight: space.m,
        paddingLeft: space.m,
        borderRadius: radius.s,
        borderLeftWidth: 3,
        borderLeftColor: tone === 'gray' ? K.cardBorder : TONE_BAR[tone],
        backgroundColor: bg,
      }}
    >
      <View style={{ marginTop: 1 }}>
        <AppIcon name={icon} size={20} color={fg} />
      </View>
      <Text style={[{ flex: 1, color: K.text, fontSize: T.small, lineHeight: 22 }, box && boxText.body]}>
        {children}
      </Text>
    </View>
  );
}

/**
 * Dòng bật/tắt: cả dòng bấm được, cao tối thiểu 48 (theo mẫu ô tích của Trang chủ bệnh nhân),
 * nhãn bên trái, mô tả tùy chọn, công tắc bên phải. Công tắc trần chỉ khoảng 40 × 24.
 */
export function SwitchRow({
  label,
  detail,
  value,
  onChange,
  disabled,
  muted,
}: {
  label: string;
  detail?: ReactNode;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  muted?: boolean;
}) {
  const K = useInk();
  return (
    <Pressable
      onPress={() => !disabled && onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      style={({ pressed }) => ({
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        paddingVertical: space.s,
        paddingHorizontal: muted ? 12 : 8,
        marginHorizontal: muted ? 0 : -8,
        borderRadius: radius.m,
        backgroundColor: pressed ? K.neutralSoft : muted ? K.surfaceMuted : 'transparent',
      })}
    >
      <View style={{ flex: 1, gap: space.xxs }}>
        <Text style={{ color: K.text, fontWeight: detail ? '600' : '400' }}>{label}</Text>
        {detail ? <Text style={{ color: K.textSoft, fontSize: T.small, lineHeight: 22 }}>{detail}</Text> : null}
      </View>
      {/* P2-08 (A29): công tắc trần 40 × 20 chỉ để nhìn; vùng chạm và trình đọc màn hình dùng cả dòng (cao tối thiểu 48), không có đích phụ. */}
      <View
        pointerEvents="none"
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Switch value={value} disabled={disabled} focusable={false} />
      </View>
    </Pressable>
  );
}

/**
 * Mục thu gọn: một dòng tiêu đề (biểu tượng, tên, tóm tắt ngắn bên phải), chạm để mở nội dung.
 * Dùng cho thông tin xem khi cần (liều, giải thích, công tắc quản trị), giữ màn hình ít chữ.
 */
/**
 * Khối thu gọn. Mặc định tự giữ trạng thái mở (initiallyOpen). Truyền `open` cùng `onToggle` để màn cha điều khiển,
 * ví dụ mở nhóm chứa trường lỗi khi lưu (B07); không truyền `open` thì hành vi như cũ.
 */
/** Mục mở rộng là một hàng của danh sách phẳng thì cần khoảng thở trên dưới đường kẻ. */
const FlatListContext = createContext(false);

export function Disclosure({
  title,
  expandedTitle,
  compact,
  testID,
  summary,
  icon,
  children,
  initiallyOpen = false,
  summaryTone,
  right,
  below,
  open: openProp,
  onToggle,
}: {
  title: string;
  expandedTitle?: string;
  compact?: boolean;
  testID?: string;
  summary?: string;
  icon?: AppIconName;
  children: ReactNode;
  initiallyOpen?: boolean;
  summaryTone?: string;
  right?: ReactNode;
  below?: ReactNode;
  open?: boolean;
  onToggle?: (next: boolean) => void;
}) {
  const [openState, setOpenState] = useState(initiallyOpen);
  const open = openProp ?? openState;
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setOpenState(next);
    onToggle?.(next);
  };
  const K = useInk();
  const inList = useContext(FlatListContext);
  const label = open && expandedTitle ? expandedTitle : title;
  return (
    <View
      style={{
        gap: compact ? space.s : 10,
        paddingVertical: inList && summary ? space.s : 0,
        paddingBottom: inList && open ? space.m : undefined,
      }}
    >
      <Pressable
        testID={testID}
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        accessibilityLabel={summary ? `${label}, ${summary}` : label}
        style={{
          minHeight: compact ? size.touch : 48,
          flexDirection: 'row',
          alignItems: 'center',
          gap: compact ? space.s : 10,
        }}
      >
        {icon ? <AppIcon name={icon} size={20} color={K.primary} /> : null}
        <View style={{ flex: 1, gap: space.xxs }}>
          <Text
            style={
              compact
                ? { color: K.primary, fontSize: T.small, fontWeight: '600' }
                : { color: K.text, fontWeight: '700' }
            }
          >
            {label}
          </Text>
          {summary ? <Text style={{ color: summaryTone ?? K.textSoft, fontSize: T.small }}>{summary}</Text> : null}
          {/* below: chip trạng thái nằm dưới tiêu đề khi đặt bên phải sẽ ép tiêu đề xuống dòng (A09). */}
          {below ? <View style={{ flexDirection: 'row', marginTop: space.xxs }}>{below}</View> : null}
        </View>
        {right}
        <AppIcon
          name={open ? 'chevron-up' : 'chevron-down'}
          size={size.icon.m}
          color={compact ? K.primary : K.textSoft}
        />
      </Pressable>
      {open ? <FlatListContext.Provider value={false}>{children}</FlatListContext.Provider> : null}
    </View>
  );
}

/** Đường kẻ mảnh tách các phần trong cùng một thẻ, thay cho việc tách thành nhiều thẻ. */
/** Khung viền của nút chữ. Đặt trong `Pressable` cao ít nhất 44; khung nhìn thấy cao 36 để hàng không dày lên. */
export function TextPill({
  label,
  tone,
  icon,
  small,
}: {
  label: string;
  tone?: string;
  /** Mũi tên mở, thu đứng sau chữ; biểu tượng khác đứng trước. */
  icon?: AppIconName;
  small?: boolean;
}) {
  const K = useInk();
  const color = tone ?? K.primary;
  const sign = icon ? <AppIcon name={icon} size={16} color={color} /> : null;
  const after = !!icon?.startsWith('chevron');
  return (
    <View
      style={{
        minHeight: 36,
        maxWidth: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xs,
        paddingHorizontal: space.m,
        paddingVertical: space.xs,
        borderWidth: 1,
        borderColor: color,
        borderRadius: radius.m,
        backgroundColor: K.card,
      }}
    >
      {after ? null : sign}
      <Text style={{ flexShrink: 1, color, fontWeight: '600', ...(small ? { fontSize: T.small } : null) }}>
        {label}
      </Text>
      {after ? sign : null}
    </View>
  );
}

/**
 * Nút chữ gọn trong nội dung (Sửa, So sánh, Xem thêm...): có viền để nhận ra là nút, vùng chạm cao tối thiểu 44 pt
 * (Apple HIG). `plain`: liên kết tới một văn bản, chữ gạch chân, không viền.
 */
export function TextLink({
  label,
  onPress,
  tone: toneProp,
  end,
  plain,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  tone?: string;
  plain?: boolean;
  /** Nằm ở mép phải của hàng: chữ sát mép phải của vùng chạm. */
  end?: boolean;
  accessibilityLabel?: string;
}) {
  const K = useInk();
  const tone = toneProp ?? K.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => ({
        minHeight: 44,
        minWidth: 44,
        justifyContent: 'center',
        maxWidth: '100%',
        // Nhãn dài xuống dòng thì hai nút xếp chồng vẫn cách nhau.
        paddingVertical: space.xs,
        alignItems: end ? 'flex-end' : 'flex-start',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {plain ? (
        <Text style={{ color: tone, fontWeight: '600', textDecorationLine: 'underline' }}>{label}</Text>
      ) : (
        <TextPill label={label} tone={tone} />
      )}
    </Pressable>
  );
}

/**
 * Thanh các bước của một luồng (T01, B06): bước đã qua có dấu tích, bước hiện tại tô màu chính. step đếm từ 1.
 * onStep: cho phép chạm để chuyển bước (B06), mỗi bước thành một tab có vùng chạm 44.
 */
/**
 * Thanh bước. `marks` (không bắt buộc, giai đoạn 2 giao diện theo tác vụ): trạng thái thật của từng bước do màn tính
 * ('ok' đã đủ mục bắt buộc, 'missing' còn thiếu, null chưa xem). Có `marks` thì dấu ✓ chỉ hiện khi bước đủ, không theo vị trí.
 */
export function StepRow({
  steps,
  step,
  onStep,
  marks,
  compact,
}: {
  compact?: boolean;
  steps: string[];
  step: number;
  onStep?: (step: number) => void;
  marks?: ('ok' | 'missing' | null)[];
}) {
  return (
    <View
      accessibilityRole={onStep ? 'tablist' : 'progressbar'}
      accessibilityLabel={`Bước ${step} trên ${steps.length}: ${steps[step - 1]}`}
      style={{ flexDirection: 'row', gap: space.s }}
    >
      {steps.map((label, i) => {
        const n = i + 1;
        const mark = marks?.[i];
        const done = marks ? mark === 'ok' : n < step;
        const missing = mark === 'missing';
        const current = n === step;
        const text = done || missing ? label : `${n}. ${label}`;
        const inner = (
          <>
            <View
              style={{
                height: 3,
                borderRadius: 2,
                backgroundColor: missing
                  ? bar.amber
                  : done || current || (!marks && n < step)
                    ? C.primary
                    : C.cardBorder,
              }}
            />
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: compact ? 'center' : 'flex-start',
                gap: space.xs,
                minHeight: size.icon.l + space.xs,
              }}
            >
              {done || missing ? (
                <AppIcon
                  name={done ? 'checkmark' : 'alert'}
                  size={size.icon.s}
                  color={missing ? C.amber : current ? C.text : C.textSoft}
                />
              ) : null}
              {compact && (done || missing) ? null : (
                <Text
                  style={{
                    flexShrink: 1,
                    fontSize: compact ? T.label : T.caption,
                    color: missing ? C.amber : current ? C.text : C.textSoft,
                    fontWeight: current || missing ? '700' : '400',
                  }}
                >
                  {compact ? n : text}
                </Text>
              )}
            </View>
          </>
        );
        return onStep ? (
          <Pressable
            key={label}
            onPress={() => onStep(n)}
            accessibilityRole="tab"
            accessibilityLabel={`${n}. ${label}${done ? ', đã đủ' : missing ? ', còn mục bắt buộc' : ''}`}
            accessibilityState={{ selected: current }}
            style={{ flex: 1, gap: space.xs, minHeight: size.touch, justifyContent: 'center' }}
          >
            {inner}
          </Pressable>
        ) : (
          <View key={label} style={{ flex: 1, gap: space.xs }}>
            {inner}
          </View>
        );
      })}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: C.divider, marginVertical: space.xs }} />;
}

/** Một thẻ chứa cả danh sách: các mục cùng loại xếp thành dòng, tách bằng đường kẻ (kiểu inset grouped). */
// Tách thao tác phụ khỏi vùng bấm mở hồ sơ, kể cả với trình đọc màn hình.
export function LookupRow({
  children,
  onPress,
  accessibilityLabel,
  testID,
  footer,
}: {
  children: ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  testID: string;
  footer?: ReactNode;
}) {
  const divider = { borderBottomWidth: 1, borderBottomColor: C.divider };
  const row = (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        {
          backgroundColor: pressed ? C.primarySoft : C.card,
          paddingTop: space.m,
          paddingBottom: footer ? space.xs : space.m,
          minHeight: size.touch,
          gap: space.xxs,
        },
        !footer && divider,
      ]}
    >
      {children}
    </Pressable>
  );
  return footer ? (
    <View style={divider}>
      {row}
      {footer}
    </View>
  ) : (
    row
  );
}

export function ListCard({ children }: { children: ReactNode }) {
  // Nhóm hàng chạm được nằm trong một thẻ bóng (DESIGN_SYSTEM.md 3.4). Đã ở trong thẻ hoặc khối khác thì chỉ còn đường mảnh.
  const nested = useContext(CardDepthContext);
  const onStage = useSurface() === 'stage';
  const items = Children.toArray(children).filter(Boolean);
  if (!items.length) return null;
  const rows = items.map((c, i) => (
    <View key={i}>
      {i > 0 && <View style={{ height: 1, backgroundColor: C.divider }} />}
      {c}
    </View>
  ));
  return (
    <FlatListContext.Provider value>
      {nested || onStage ? <View>{rows}</View> : <Card style={{ gap: 0, paddingVertical: space.xxs }}>{rows}</Card>}
    </FlatListContext.Provider>
  );
}

/**
 * Thẻ mức 1: đối tượng chính của màn (ảnh vết, hồ sơ vết). Mỗi màn tối đa một, không thu gọn được.
 * Phân biệt với thẻ chi tiết bằng kích thước: ảnh tràn hết chiều ngang, bo lớn hơn, đệm rộng hơn.
 */
export function MainCard({
  photo,
  children,
  onPress,
  accessibilityLabel,
  testID,
}: {
  photo?: ReactNode;
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const nested = useContext(CardDepthContext);
  const body = (
    <View style={{ borderRadius: radiusExtra.main, overflow: 'hidden', backgroundColor: C.card }}>
      {photo}
      <View style={{ padding: space.l, gap: space.m }}>{children}</View>
    </View>
  );
  const frame = [
    nested ? { borderWidth: 1, borderColor: C.border } : raised,
    { borderRadius: radiusExtra.main, backgroundColor: C.card },
  ];
  return (
    <CardDepthContext.Provider value>
      {onPress ? (
        <Pressable
          testID={testID}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [frame, pressed && { opacity: 0.85 }]}
        >
          {body}
        </Pressable>
      ) : (
        <View testID={testID} style={frame}>
          {body}
        </View>
      )}
    </CardDepthContext.Provider>
  );
}

/**
 * Thẻ chi tiết thu gọn được (mức 2). Cả hàng tiêu đề bấm được. Đã thu vẫn còn dòng tóm tắt.
 * alwaysVisible là phần không bao giờ ẩn: cảnh báo, lỗi, câu còn thiếu.
 */
export function FoldCard({
  title,
  summary,
  note,
  alwaysVisible,
  initiallyOpen = true,
  open: openProp,
  onToggle,
  testID,
  action,
  children,
}: {
  title: string;
  summary?: string;
  note?: string;
  /** Thao tác của thẻ (Sửa), nằm ngoài vùng chạm thu, mở nên thấy được cả khi thẻ đã thu. */
  action?: ReactNode;
  alwaysVisible?: ReactNode;
  initiallyOpen?: boolean;
  open?: boolean;
  onToggle?: (next: boolean) => void;
  testID?: string;
  children: ReactNode;
}) {
  const [own, setOwn] = useState(initiallyOpen);
  const open = openProp ?? own;
  const toggle = () => {
    if (openProp === undefined) setOwn(!open);
    onToggle?.(!open);
  };
  return (
    <Card testID={testID} style={{ gap: space.s, paddingVertical: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <Pressable
          testID={testID ? `thu-${testID}` : undefined}
          onPress={toggle}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          aria-expanded={open}
          accessibilityLabel={[title, note, !open && summary].filter(Boolean).join(', ')}
          style={{ flex: 1, minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: space.s }}
        >
          <View style={{ flex: 1, gap: space.xxs }}>
            <Text style={{ color: C.text, fontWeight: '700' }}>{title}</Text>
            {!open && summary ? (
              <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{summary}</Text>
            ) : null}
          </View>
          {note ? <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{note}</Text> : null}
          {!action && <AppIcon name={open ? 'chevron-up' : 'chevron-down'} size={size.icon.m} color={C.textSoft} />}
        </Pressable>
        {action}
        {!!action && (
          <Pressable
            onPress={toggle}
            accessible={false}
            aria-hidden
            tabIndex={-1}
            style={{ minHeight: size.touch, minWidth: size.touch, justifyContent: 'center', alignItems: 'flex-end' }}
          >
            <AppIcon name={open ? 'chevron-up' : 'chevron-down'} size={size.icon.m} color={C.textSoft} />
          </Pressable>
        )}
      </View>
      {alwaysVisible}
      {open ? <View style={{ gap: space.s, paddingBottom: space.s }}>{children}</View> : null}
    </Card>
  );
}

/** Các thẻ chi tiết cùng nhóm nằm sát nhau, cách 12. */
export function CardStack({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={{ gap: space.m }}>
      {children}
    </View>
  );
}

/**
 * Một dòng lối vào: biểu tượng, tên, phụ đề, nội dung phụ bên phải hoặc bên dưới; có mũi tên khi chạm được.
 * Chuyển từ B04 (patients/[id].tsx) sang đây để B05 dùng chung (giao diện theo tác vụ, giai đoạn 1); hiển thị giữ nguyên.
 */
export function LinkRow({
  icon,
  media,
  tone,
  title,
  sub,
  right,
  below,
  onPress,
  accessibilityLabel,
  testID,
}: {
  icon: AppIconName;
  /** Ảnh vết thay cho biểu tượng. */ media?: ReactNode;
  tone: Tone;
  title: string;
  sub?: string;
  right?: ReactNode;
  below?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const inApp = useContext(AppPage);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: 52,
        paddingVertical: inApp ? space.s : 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {media ?? <IconBadge icon={icon} tone={tone} size={36} />}
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: inApp ? '600' : '700', color: C.text }}>{title}</Text>
        {sub ? <Text style={{ color: C.textSoft, fontSize: T.small }}>{sub}</Text> : null}
        {below ? <View style={{ flexDirection: 'row', marginTop: space.xs }}>{below}</View> : null}
      </View>
      {right}
      {onPress ? <AppIcon name="chevron-forward" size={20} color={C.textFaint} /> : null}
    </Pressable>
  );
}

/**
 * Ô số lớn làm điểm neo (đếm việc, tổng quan). Bấm được nếu có onPress.
 * Stage 9A: nền trắng viền mảnh, vạch màu theo tông ở cạnh trái, số đậm theo tông; bỏ nền màu kẹo để màu chỉ còn mang nghĩa trạng thái.
 */
export function NumberTile({
  value,
  label,
  tone = 'blue',
  icon,
  onPress,
}: {
  value: string | number;
  label: string;
  tone?: Tone;
  icon?: IconName;
  onPress?: () => void;
}) {
  const [, fg] = TONES[tone];
  const isCode = typeof value === 'string' && /^[A-Za-z]{1,4}-\d+$/.test(value);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${value} ${label}`}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: '30%',
        minHeight: 88,
        paddingVertical: space.m,
        paddingRight: space.m,
        paddingLeft: space.m,
        gap: space.xs,
        borderRadius: radius.m,
        backgroundColor: pressed ? C.surfaceMuted : C.card,
        borderWidth: 1,
        borderColor: C.border,
        overflow: 'hidden',
      })}
    >
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: TONE_BAR[tone] }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s }}>
        {/* Giá trị là mã thiết bị (dạng TB-001) thì dùng cỡ nhỏ hơn và không bẻ dòng: mã bị bẻ giữa chừng khó đọc (A09). */}
        <Text
          numberOfLines={isCode ? 1 : undefined}
          style={[
            {
              fontSize: isCode ? T.cardTitle + 2 : typeScale.stat.size,
              lineHeight: typeScale.stat.line,
              fontWeight: '700',
              color: tone === 'gray' ? C.text : fg,
              flexShrink: 1,
            },
            numeric,
          ]}
        >
          {value}
        </Text>
        {icon ? <AppIcon name={icon} size={20} color={tone === 'gray' ? C.textSoft : fg} /> : null}
      </View>
      <Text style={{ fontSize: T.small, color: C.textBody, fontWeight: '500', lineHeight: 19 }}>{label}</Text>
    </Pressable>
  );
}

export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  const K = useInk();
  const box = useContext(BoxTextContext);
  return (
    <Text
      style={[
        { color: K.textSoft, fontSize: T.small, lineHeight: 22 },
        box && { ...boxText.body, color: K.textBody },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** Kiểu chữ của hộp thông báo giữa màn hình (DESIGN_SYSTEM.md, mục Dialog). */
export const boxText = {
  title: {
    fontSize: typeScale.boxTitle.size,
    lineHeight: typeScale.boxTitle.line,
    fontWeight: typeScale.boxTitle.weight,
  },
  body: { fontSize: typeScale.boxBody.size, lineHeight: typeScale.boxBody.line, fontWeight: typeScale.boxBody.weight },
} as const;

/** Danh sách gạch đầu dòng thụt lề treo: dòng xuống hàng thẳng với chữ, không lùi về dấu chấm. */
export function Bullets({ items }: { items: readonly string[] }) {
  return (
    <View style={{ gap: space.xs }}>
      {items.map((line) => (
        <View key={line} style={{ flexDirection: 'row', gap: space.s }}>
          <Muted>•</Muted>
          <Muted style={{ flex: 1 }}>{line}</Muted>
        </View>
      ))}
    </View>
  );
}

export function H({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return <Text style={{ color: C.text, fontSize: size, fontWeight: '700' }}>{children}</Text>;
}

export const s = StyleSheet.create({
  // Màn chi tiết: thanh trắng phẳng, viền mảnh dưới, không bo góc (Stage 9A).
  navAction: { width: navigation.touch, height: navigation.touch, alignItems: 'center', justifyContent: 'center' },

  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: C.primarySoft,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    minHeight: 44,
    borderRadius: radius.m,
  },
  headerBtnDark: { backgroundColor: C.onNavyTint },
  headerBtnText: { color: C.primary, fontWeight: '600', fontSize: T.small },
  card: { backgroundColor: C.card, paddingHorizontal: space.l, paddingVertical: space.m, gap: space.s },
  cardFlat: { borderWidth: 1, borderColor: C.border },
  cardRaised: raised,
  cardStage: { backgroundColor: stage.surface, borderWidth: 1, borderColor: stage.hairline },
  cardFramed: { backgroundColor: C.card, overflow: 'hidden' },
  cardSection: { borderColor: C.sectionBorder },
  cardBody: { padding: space.l, gap: space.s },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    minHeight: 48,
    paddingHorizontal: space.l,
    paddingVertical: space.s,
    backgroundColor: C.sectionHeaderBg,
    borderBottomWidth: 1,
    borderBottomColor: C.sectionBorder,
  },
  sectionHeaderAlone: { borderRadius: radius.card, borderWidth: 1, borderColor: C.sectionBorder },
  sectionHeaderTitle: {
    color: C.navy,
    fontSize: typeScale.sectionTitle.size,
    lineHeight: typeScale.sectionTitle.line,
    fontWeight: '600',
    flexShrink: 1,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: space.s, marginTop: space.s },
  sectionTitle: {
    color: C.text,
    fontSize: typeScale.sectionTitle.size,
    lineHeight: typeScale.sectionTitle.line,
    fontWeight: '700',
    flexShrink: 1,
  },
  chip: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.s,
    paddingVertical: space.xs,
    borderRadius: radius.s,
    alignSelf: 'flex-start',
  },
  chipText: { flexShrink: 1, fontSize: T.caption, fontWeight: '600' },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    minHeight: size.button,
    paddingVertical: space.s,
    paddingHorizontal: space.l,
    borderRadius: radiusExtra.button,
  },
  btnShadow: {},
  btnText: { flexShrink: 1, textAlign: 'center', lineHeight: 22, fontSize: T.body, fontWeight: '600' },
  label: { color: C.textBody, fontSize: T.label, fontWeight: '600' },
  // outlineStyle none: tắt vòng focus mặc định của trình duyệt; trạng thái focus do viền 2 px màu primary đảm nhận (A07).
  input: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: interaction.inputBorder.rest,
    borderRadius: radiusExtra.input,
    minHeight: size.input,
    paddingHorizontal: space.m,
    paddingVertical: space.m,
    fontSize: T.body,
    color: C.text,
    ...NO_OUTLINE,
  },
  inputStage: { backgroundColor: stage.surface, borderColor: stage.border, color: stage.text },
  hint: { color: C.textFaint, fontSize: T.caption, lineHeight: 21 },
  error: { color: C.red, fontSize: T.small, fontWeight: '600' },
  choice: {
    maxWidth: '100%',
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    minHeight: size.touch,
    minWidth: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.s + 2,
    borderWidth: 1,
    borderColor: C.cardBorder,
    backgroundColor: C.card,
  },
  footer: { backgroundColor: C.bg, paddingTop: space.m },
  footerStage: { backgroundColor: stage.bg },
  seg: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    backgroundColor: C.neutralSoft,
    borderRadius: radius.m,
    padding: space.xs,
    gap: space.xxs,
  },
  segItem: {
    flexGrow: 1,
    flexBasis: 0,
    paddingHorizontal: space.s,
    paddingVertical: space.s,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.s + 2,
  },
  segItemOn: { backgroundColor: C.card, boxShadow: '0px 1px 3px rgba(23, 50, 77, 0.16)' },
  segText: { color: C.textSoft, fontSize: T.small, fontWeight: '500', textAlign: 'center' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.m, paddingVertical: space.xs },
  infoLabel: { color: C.textSoft, fontSize: T.small },
  infoValue: { color: C.text, fontSize: T.label, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
});

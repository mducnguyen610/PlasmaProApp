import { useFonts } from 'expo-font';
import { Redirect, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { StoreProvider, useStore } from '@/lib/store';
import { DialogHost } from '@/components/base/DialogHost';
import { StampTraceButton } from '@/components/base/StampTraceButton';
import { TRACE } from '@/lib/capture/stampTrace';
import { PersistBanner } from '@/components/base/PersistBanner';
import { ServerBanner, ServerNotReady, ServerRecordGate } from '@/components/server/ServerMode';
import { TopNoticeHeight } from '@/components/base/ui';
import { FontScaleContext, PrimaryActionWeightContext } from '@/components/base/Text';
import { serverRouteReady } from '@/lib/server/serverWorkspace';
import { routeAllowed } from '@/lib/variant';
import { C, FONT_SCALE, primaryActionWeight, ROLE_SCALE } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

if (Platform.OS !== 'web') {
  // Hiện nhắc lịch cả khi app đang mở.
  import('expo-notifications').then((N) =>
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    }),
  );
}

function Root() {
  const { ready, me, server } = useStore();
  // Josefin Sans đã chỉnh cho tiếng Việt và chữ số (scripts/cong-cu/tao-font.py).
  const [fontsLoaded, fontError] = useFonts({
    'PlasmaProSans-Regular': require('../../assets/fonts/PlasmaProSans-Regular.ttf'),
    'PlasmaProSans-Medium': require('../../assets/fonts/PlasmaProSans-Medium.ttf'),
    'PlasmaProSans-Bold': require('../../assets/fonts/PlasmaProSans-Bold.ttf'),
  });
  const [noticeHeight, setNoticeHeight] = useState(0);
  const done = ready && (fontsLoaded || !!fontError);
  useEffect(() => {
    if (done) SplashScreen.hideAsync().catch(() => {});
  }, [done]);
  if (!done) return null;
  return (
    <FontScaleContext.Provider value={me ? ROLE_SCALE[me.role] : FONT_SCALE}>
      <StatusBar style="dark" />
      {/* Stage 9C (gói D): thông báo sự cố lưu trữ ở đầu màn, chỉ hiện khi có sự cố. Cây cố định để không dựng lại điều hướng. */}
      <PrimaryActionWeightContext.Provider value={primaryActionWeight[me?.role ?? 'default']}>
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          <View onLayout={(e) => setNoticeHeight(e.nativeEvent.layout.height)}>
            <PersistBanner />
            <ServerBanner />
          </View>
          {/* Màn ngoài phạm vi của bản đang dựng thì về trang chủ, kể cả khi mở bằng đường dẫn. */}
          <TopNoticeHeight.Provider value={noticeHeight}>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: C.bg },
                // Từ iOS 26, mặc định vuốt sang phải ở giữa màn cũng quay lại, trùng với nét vẽ, kéo ảnh và vuốt đổi ảnh. Chỉ giữ vuốt từ mép trái.
                fullScreenGestureEnabled: false,
              }}
              screenLayout={({ route, children }) =>
                !routeAllowed(route.name) ? (
                  <Redirect href="/" />
                ) : server && !serverRouteReady(route.name, server.user.role) ? (
                  <ServerNotReady />
                ) : server ? (
                  <ServerRecordGate name={route.name} params={route.params}>
                    {children}
                  </ServerRecordGate>
                ) : (
                  children
                )
              }
            />
          </TopNoticeHeight.Provider>
          <DialogHost />
          {TRACE ? <StampTraceButton /> : null}
        </View>
      </PrimaryActionWeightContext.Provider>
    </FontScaleContext.Provider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Root />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

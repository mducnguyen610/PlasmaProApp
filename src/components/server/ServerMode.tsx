import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Empty, Header, Notice, Screen } from '@/components/ui';
import { vnTimestamp } from '@/lib/captureRecord';
import { fmtDateTime } from '@/lib/format';
import { useStore } from '@/lib/store';
import { space } from '@/theme';

/** Báo khi hồ sơ đang xem không phải bản mới nhất trên máy chủ. Bình thường không chiếm chỗ. */
export function ServerBanner() {
  const { server, refreshServer } = useStore();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  if (!server?.error) return null;
  const retry = async () => { setBusy(true); await refreshServer(); setBusy(false); };
  return (
    <View testID="bao-mat-may-chu" style={{ paddingTop: insets.top + space.s, paddingHorizontal: space.l, paddingBottom: space.s, gap: space.s }}>
      <Notice tone="amber" icon="cloud-offline-outline">{`${server.error} Đang xem bản tải lúc ${fmtDateTime(vnTimestamp(server.syncedAt))}.`}</Notice>
      <Button label="Tải lại" variant="secondary" icon="refresh-outline" loading={busy} onPress={() => void retry()} />
    </View>
  );
}

/** Màn chưa đọc, ghi dữ liệu máy chủ. */
export function ServerNotReady() {
  return (
    <Screen header={<Header back title="Chưa nối máy chủ" />}>
      <Empty icon="cloud-offline-outline" text="Phần này chưa dùng được với hồ sơ trên máy chủ." />
      <Button label="Quay lại" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </Screen>
  );
}

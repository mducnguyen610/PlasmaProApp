import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Empty, Header, Muted, Notice, Screen } from '@/components/base/ui';
import { vnTimestamp } from '@/lib/capture/captureRecord';
import { fmtDateTime } from '@/lib/format';
import { originalUri } from '@/lib/images/photoFiles';
import { routeRecord } from '@/lib/server/serverWorkspace';
import { useStore } from '@/lib/store';
import { C, space } from '@/theme';

/** Báo khi hồ sơ đang xem không phải bản mới nhất trên máy chủ. Bình thường không chiếm chỗ. */
export function ServerBanner() {
  const { server, refreshServer, dismissServerNotice } = useStore();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  if (!server?.error && !server?.notice) return null;
  const retry = async () => { setBusy(true); await refreshServer(); setBusy(false); };
  return (
    <View testID="bao-mat-may-chu" style={{ paddingTop: insets.top + space.s, paddingHorizontal: space.l, paddingBottom: space.s, gap: space.s }}>
      {server.notice ? <>
        <Notice tone="amber" icon="information-circle-outline">{server.notice}</Notice>
        <Button label="Đã hiểu" variant="secondary" onPress={dismissServerNotice} />
      </> : null}
      {server.error ? <>
        <Notice tone="amber" icon="cloud-offline-outline">{`${server.error} Đang xem bản tải lúc ${fmtDateTime(vnTimestamp(server.syncedAt))}.`}</Notice>
        <Button label="Tải lại" variant="secondary" icon="refresh-outline" loading={busy} onPress={() => void retry()} />
      </> : null}
    </View>
  );
}

/**
 * Danh sách chỉ có bản gọn. Màn của một hồ sơ chờ tải đủ hồ sơ đó rồi mới dựng, nên không màn nào tính hay sửa trên dữ liệu thiếu.
 * Màn chụp và đánh dấu mở một ảnh đã lưu (anh) cần tệp gốc, không dùng ảnh thu nhỏ.
 */
export function ServerRecordGate({ name, params, children }: { name: string; params?: object; children: ReactNode }) {
  const { server, data, holdRecord, openRecord } = useStore();
  const record = server?.user.role === 'doctor' ? routeRecord(server, params) : undefined;
  const id = record?.id;
  const { anh } = (params ?? {}) as { anh?: string };
  const photo = record && name === 'guided-capture' && data.images.find((i) => i.id === anh && i.patientId === id);
  const waiting = !!record?.summary || (!!photo && !originalUri(photo));
  const photoId = photo ? photo.id : undefined;
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  // Đã dựng thì giữ nguyên màn: phần đang nhập không mất khi hồ sơ tải lại.
  const [shown, setShown] = useState(!waiting);
  if (!waiting && !shown) setShown(true);
  useEffect(() => (id ? holdRecord(id) : undefined), [id, holdRecord]);
  useEffect(() => {
    if (!id || !waiting) return;
    let left = false;
    openRecord(id, photoId).catch((e: unknown) => { if (!left) setError(e instanceof Error ? e.message : String(e)); });
    return () => { left = true; };
  }, [id, photoId, waiting, attempt, openRecord]);
  if (shown || !waiting) return children;
  return (
    <Screen header={<Header back title={record!.code} />}>
      {error ? <View testID="loi-mo-ho-so" style={{ gap: space.m }}>
        <Empty icon="cloud-offline-outline" text={`Chưa mở được hồ sơ. ${error}`} />
        <Button label="Thử lại" icon="refresh-outline" onPress={() => { setError(''); retry((n) => n + 1); }} />
      </View> : <View testID="dang-mo-ho-so" style={{ paddingVertical: space.xl, alignItems: 'center', gap: space.m }}>
        <ActivityIndicator color={C.primary} />
        <Muted>Đang tải hồ sơ…</Muted>
      </View>}
    </Screen>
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

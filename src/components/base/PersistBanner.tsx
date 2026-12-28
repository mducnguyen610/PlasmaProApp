// Stage 9C (gói D): báo sự cố lưu trữ ở đầu mọi màn. Chỉ hiện khi có sự cố; bình thường không chiếm chỗ.
// Đặt ở đầu màn, không phủ lên chân màn, nên nút Dừng điều trị ở T02 vẫn thấy và bấm được.
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@/theme';

import { Button, Notice } from '@/components/base/ui';
import { useStore } from '@/lib/store';

export function PersistBanner() {
  const { persistIssue, retryPersist, dismissPersistIssue } = useStore();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [failedAgain, setFailedAgain] = useState(false);
  if (!persistIssue) return null;
  const retry = async () => {
    setBusy(true);
    try {
      await retryPersist();
      setFailedAgain(false);
    } catch {
      setFailedAgain(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View
      testID="persist-banner"
      style={{ paddingTop: insets.top + 8, paddingHorizontal: space.l, paddingBottom: space.s, gap: space.s }}
    >
      {persistIssue.kind === 'write_failed' && (
        <>
          <Notice tone="red" icon="cloud-offline-outline">
            {failedAgain
              ? 'Vẫn chưa lưu được. Thay đổi gần nhất có thể mất khi đóng ứng dụng. Hãy kiểm tra dung lượng trống của điện thoại rồi thử lại.'
              : 'Chưa lưu được thay đổi gần nhất. Thay đổi này có thể mất khi đóng ứng dụng.'}
          </Notice>
          <Button label="Thử lưu lại" variant="secondary" icon="refresh-outline" onPress={retry} loading={busy} />
        </>
      )}
      {persistIssue.kind === 'unreadable' && (
        <>
          <Notice tone="amber" icon="alert-circle-outline">
            {persistIssue.backupKey
              ? 'Không đọc được dữ liệu cũ trên điện thoại nên ứng dụng đang dùng dữ liệu mẫu. Bản cũ vẫn được giữ lại.'
              : 'Không đọc được dữ liệu cũ trên điện thoại nên ứng dụng đang dùng dữ liệu mẫu. Chưa giữ lại được bản cũ.'}
          </Notice>
          <Button label="Đã hiểu" variant="ghost" onPress={dismissPersistIssue} />
        </>
      )}
      {persistIssue.kind === 'read_failed' && (
        <Notice tone="red" icon="cloud-offline-outline">
          Không đọc được bộ nhớ điện thoại. Ứng dụng tạm ngừng lưu để tránh mất dữ liệu cũ. Hãy đóng rồi mở lại ứng
          dụng.
        </Notice>
      )}
    </View>
  );
}

import { Asset } from 'expo-asset';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, View } from 'react-native';

import { Text } from './Text';
import type { Topic } from '@/lib/doctorHelp';
import { inkFor, radius, T } from '@/theme';

// Bản xem nhanh được kết xuất từ chính PDF. Metro cần đường dẫn tĩnh để đóng gói ngoại tuyến.
const pages = [
  require('../../assets/guide/trang-01.jpg'),
  require('../../assets/guide/trang-02.jpg'),
  require('../../assets/guide/trang-03.jpg'),
  require('../../assets/guide/trang-04.jpg'),
  require('../../assets/guide/trang-05.jpg'),
  require('../../assets/guide/trang-06.jpg'),
  require('../../assets/guide/trang-07.jpg'),
  require('../../assets/guide/trang-08.jpg'),
  require('../../assets/guide/trang-09.jpg'),
  require('../../assets/guide/trang-10.jpg'),
  require('../../assets/guide/trang-11.jpg'),
  require('../../assets/guide/trang-12.jpg'),
  require('../../assets/guide/trang-13.jpg'),
  require('../../assets/guide/trang-14.jpg'),
];
const firstPage: Partial<Record<Topic, number>> = {
  select: 3, visit: 3, capture: 3, set: 4, photo: 4, fit: 5, calib: 6, target: 7, head: 7, outline: 8,
  tissue: 10, region: 11, verify: 12, edit: 13, review: 13,
};

export function CaptureDocument({ topic, dark }: { topic?: Topic; dark?: boolean }) {
  const K = inkFor(dark ? 'stage' : 'light');
  const [page, setPage] = useState(topic ? firstPage[topic] ?? 1 : 1);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [failedPage, setFailedPage] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function openPdf() {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const asset = Asset.fromModule(require('../../assets/guide/buong-chup.pdf'));
      if (Platform.OS === 'web') {
        await Linking.openURL(asset.uri);
      } else {
        const { localUri } = await asset.downloadAsync();
        if (!localUri || !await Sharing.isAvailableAsync()) throw new Error('PDF');
        await Sharing.shareAsync(localUri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Tài liệu buồng chụp' });
      }
    } catch {
      setError('Không mở được tệp PDF. Bạn vẫn có thể đọc từng trang tại đây.');
    } finally {
      setBusy(false);
    }
  }
  const control = (label: string, action: () => void, disabled = false) =>
    <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }} onPress={action}
      style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10, borderRadius: radius.m,
        backgroundColor: K.primarySoft, opacity: disabled ? 0.5 : 1, flexGrow: 1 }}>
      <Text style={{ fontSize: T.body, fontWeight: '600', color: K.primary }}>{label}</Text>
    </Pressable>;
  const controls = { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } as const;
  return <View style={{ gap: 12 }} testID="tai-lieu-buong-chup">
    <Text accessibilityLiveRegion="polite" style={{ fontSize: T.body, color: K.text, fontWeight: '700' }}>Trang {page} / {pages.length}</Text>
    <View style={controls}>
      {control('Trang trước', () => setPage(page - 1), page === 1)}
      {control('Trang sau', () => setPage(page + 1), page === pages.length)}
    </View>
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && <ScrollView horizontal key={page + '-' + zoom} nestedScrollEnabled>
        <Image testID="trang-tai-lieu" onError={() => setFailedPage(page)} onLoad={() => setFailedPage(undefined)} source={pages[page - 1]} contentFit="contain"
          accessibilityLabel={'Hướng dẫn buồng chụp, trang ' + page}
          style={{ width: width * zoom, height: width * zoom * 608 / 900 }} />
      </ScrollView>}
    </View>
    <View style={controls}>
      {control(zoom === 1 ? 'Phóng to 2×' : zoom === 2 ? 'Phóng to 3×' : 'Thu về 1×', () => setZoom(zoom === 3 ? 1 : zoom + 1))}
      {control(Platform.OS === 'web' ? 'Mở PDF' : 'Mở hoặc lưu PDF', openPdf, busy)}
    </View>
    {failedPage === page && <Text accessibilityRole="alert" style={{ color: K.red }}>Không hiển thị được trang này. Hãy mở tệp PDF gốc.</Text>}
    {!!error && <Text accessibilityRole="alert" style={{ color: K.red }}>{error}</Text>}
    <Text style={{ fontSize: T.body, color: K.textBody }}>Ảnh vết thương thật dùng để minh họa. Mở tệp PDF gốc để dùng mục lục tương tác. Trên điện thoại, chọn ứng dụng đọc PDF hoặc lưu tệp.</Text>
  </View>;
}

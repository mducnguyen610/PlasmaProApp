import { Asset } from 'expo-asset';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, View } from 'react-native';

import { GuideSteps, reading } from './GuideSteps';
import { Text } from '../base/Text';
import { lessons, type Topic } from '@/lib/roles/doctorHelp';
import { inkFor, radius, T, space } from '@/theme';

// Bản xem nhanh được kết xuất từ chính PDF. Metro cần đường dẫn tĩnh để đóng gói ngoại tuyến.
const pages = [
  require('../../../assets/guide/trang-01.jpg'),
  require('../../../assets/guide/trang-02.jpg'),
  require('../../../assets/guide/trang-03.jpg'),
  require('../../../assets/guide/trang-04.jpg'),
  require('../../../assets/guide/trang-05.jpg'),
  require('../../../assets/guide/trang-06.jpg'),
  require('../../../assets/guide/trang-07.jpg'),
  require('../../../assets/guide/trang-08.jpg'),
  require('../../../assets/guide/trang-09.jpg'),
  require('../../../assets/guide/trang-10.jpg'),
  require('../../../assets/guide/trang-11.jpg'),
  require('../../../assets/guide/trang-12.jpg'),
  require('../../../assets/guide/trang-13.jpg'),
  require('../../../assets/guide/trang-14.jpg'),
];
// Tóm tắt bằng chữ theo thứ tự trang để đọc được ở cỡ chữ của điện thoại.
const summaries: readonly (readonly [string, readonly string[]])[] = [
  [
    'Chụp 5 ảnh và đánh giá vết thương',
    [
      'Mỗi bộ gồm 5 ảnh của một vết thương, xếp theo thời điểm chụp.',
      'Nếu chụp từng phần, chỉ ghi diện tích toàn vết khi có số đo độc lập.',
    ],
  ],
  [
    'Mục lục',
    [
      'Trang 3–7 hướng dẫn dán tem, chụp, chọn ảnh và hiệu chuẩn.',
      'Trang 8–12 dành cho ảnh toàn vết. Với bộ từng phần, chuyển từ trang 7 đến trang 13.',
      'Trang 13–14 hướng dẫn điền phiếu và lưu.',
    ],
  ],
  ['Chọn cách chụp và dán tem', lessons.capture.quick],
  ['Chụp 5 ảnh', lessons.capture.steps],
  [lessons.fit.title, lessons.fit.quick],
  [lessons.set.title, [...lessons.set.quick, ...lessons.calib.quick]],
  ['Diện tích toàn vết', [lessons.calib.result, 'Khi chọn “Chưa có số đo”, phiếu để trống diện tích toàn vết.']],
  [lessons.outline.title, lessons.outline.quick],
  ['Vẽ đường viền', lessons.outline.steps.slice(1)],
  ['Xác nhận diện tích', lessons.verify.quick],
  ['Đo lại', lessons.verify.steps],
  [lessons.tissue.title, lessons.tissue.quick],
  [lessons.review.title, lessons.review.quick],
  ['Lưu ảnh và phiếu', lessons.review.steps],
];
const firstPage: Partial<Record<Topic, number>> = {
  select: 3,
  visit: 3,
  capture: 3,
  fit: 5,
  set: 6,
  photo: 6,
  calib: 6,
  outline: 8,
  verify: 10,
  tissue: 12,
  region: 12,
  edit: 13,
  review: 13,
  assess: 13,
};

export function CaptureDocument({ topic, dark }: { topic?: Topic; dark?: boolean }) {
  const K = inkFor(dark ? 'stage' : 'light');
  const [page, setPage] = useState(topic ? (firstPage[topic] ?? 1) : 1);
  const [heading, lines] = summaries[page - 1];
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
      const asset = Asset.fromModule(require('../../../assets/guide/buong-chup.pdf'));
      if (Platform.OS === 'web') {
        await Linking.openURL(asset.uri);
      } else {
        const { localUri } = await asset.downloadAsync();
        if (!localUri || !(await Sharing.isAvailableAsync())) throw new Error('PDF');
        await Sharing.shareAsync(localUri, {
          mimeType: 'application/pdf',
          UTI: 'com.adobe.pdf',
          dialogTitle: 'Tài liệu buồng chụp',
        });
      }
    } catch {
      setError('Không mở được tệp PDF. Bạn vẫn có thể đọc từng trang tại đây.');
    } finally {
      setBusy(false);
    }
  }
  const control = (label: string, action: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={action}
      style={{
        minHeight: 48,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: space.s,
        borderRadius: radius.m,
        backgroundColor: K.primarySoft,
        opacity: disabled ? 0.5 : 1,
        flexGrow: 1,
      }}
    >
      <Text style={{ fontSize: T.titleM, fontWeight: '600', color: K.primary }}>{label}</Text>
    </Pressable>
  );
  const controls = { flexDirection: 'row', flexWrap: 'wrap', gap: space.s } as const;
  return (
    <View style={{ gap: space.m }} testID="tai-lieu-buong-chup">
      <Text accessibilityLiveRegion="polite" style={{ fontSize: T.titleM, color: K.text, fontWeight: '700' }}>
        Trang {page} / {pages.length}
      </Text>
      {page === 5 || page === 6 ? (
        <Text style={{ ...reading, color: K.text }}>
          Kiểm tra ảnh và xác nhận tem hiện nằm trên cùng một màn hình. Khi khung vàng khớp tem, chọn “Dùng ảnh này”.
          Chọn “Chỉnh tem” nếu cần sửa.
        </Text>
      ) : null}
      <View style={controls}>
        {control('Trang trước', () => setPage(page - 1), page === 1)}
        {control('Trang sau', () => setPage(page + 1), page === pages.length)}
      </View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <ScrollView horizontal key={page + '-' + zoom} nestedScrollEnabled>
            <Image
              testID="trang-tai-lieu"
              onError={() => setFailedPage(page)}
              onLoad={() => setFailedPage(undefined)}
              source={pages[page - 1]}
              contentFit="contain"
              accessibilityLabel={'Hướng dẫn buồng chụp, trang ' + page}
              style={{ width: width * zoom, height: (width * zoom * 608) / 900 }}
            />
          </ScrollView>
        )}
      </View>
      <View style={controls}>
        {control(zoom === 1 ? 'Phóng to 2×' : zoom === 2 ? 'Phóng to 3×' : 'Thu về 1×', () =>
          setZoom(zoom === 3 ? 1 : zoom + 1),
        )}
        {control(Platform.OS === 'web' ? 'Mở PDF' : 'Mở hoặc lưu PDF', openPdf, busy)}
      </View>
      <Text accessibilityRole="header" style={{ fontSize: T.titleL, color: K.text, fontWeight: '700' }}>
        {heading}
      </Text>
      <GuideSteps lines={lines} dark={dark} />
      {failedPage === page && (
        <Text accessibilityRole="alert" style={{ ...reading, color: K.red }}>
          Không hiển thị được trang này. Hãy mở tệp PDF gốc.
        </Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={{ ...reading, color: K.red }}>
          {error}
        </Text>
      )}
      <Text style={{ ...reading, color: K.text }}>
        Ảnh vết thương thật chỉ dùng để minh họa. Mở bản PDF gốc để chuyển đến từng bước bằng mục lục.
      </Text>
    </View>
  );
}

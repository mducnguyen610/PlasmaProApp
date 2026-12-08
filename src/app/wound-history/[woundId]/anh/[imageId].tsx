import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';

import { NoAccess, useCanView } from '@/components/Guard';
import { photoDay } from '@/components/history';
import { Button, Chip, Header } from '@/components/ui';
import { DATA_STATUS_LABEL, dataStatus } from '@/lib/captureRecord';
import { neighbourImages } from '@/lib/measurementSource';
import { formatAreaDisplay } from '@/lib/naming';
import { patientTitle } from '@/lib/patientIdentity';
import { DEMO_ASSETS } from '@/lib/seed';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, T } from '@/theme';

// Giai đoạn 4 giao diện theo tác vụ: xem một ảnh của vết thương ở màn riêng (không dùng modal), ảnh gốc hiển thị đủ khung (contain),
// không cắt, không xử lý lại. Phóng to và kéo bằng hai ngón như ở B11 (ScrollView maximumZoomScale, iOS); trên Android và web
// ScrollView không hỗ trợ chụm, giống B11 hiện nay. "Ảnh trước"/"Ảnh sau" đi trong cùng vết (neighbourImages) bằng setParams
// nên Back luôn về màn đã mở trình xem (Lịch sử, chi tiết bản ghi hoặc So sánh), không đi lùi qua từng ảnh.
// 02/12/2026 (album ảnh ba tầng): đây là tầng 2 "Xem ảnh" dùng chung cho album bác sĩ, thẻ Ảnh của vết thương và lịch sử.
// Ảnh lớn, contain (không kéo giãn); dưới ảnh chỉ có mã ảnh, ngày, "BN · VT" và trạng thái đo. Bác sĩ chạm ảnh lần nữa hoặc bấm
// "Xem chi tiết" để mở Chi tiết ảnh (tầng 3); đây là hai lần chạm qua hai màn, không phải chạm đúp. Ứng dụng không có chạm đúp phóng to
// nên không có xung đột; phóng to vẫn là chụm hai ngón của ScrollView (iOS). Bệnh nhân không có màn chi tiết nên ảnh không chạm được.
export default function PhotoViewer() {
  const { woundId, imageId } = useLocalSearchParams<{ woundId: string; imageId: string }>();
  const { me, data } = useStore();
  const { wound, patient, imagesOf } = useLookups();
  const insets = useSafeAreaInsets();
  const navAt = useRef(false);
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canView = useCanView(p);
  const images = w ? imagesOf(w.id) : [];
  // Chỉ nhận ảnh thuộc đúng vết trong đường dẫn.
  const im = images.find((i) => i.id === imageId);
  if (!w || !p || (canView && !im)) return <NoAccess notFound />;
  if (!canView || !im) return <NoAccess />;

  const { prev, next } = neighbourImages(images, im);
  // Stage 9A (bố cục riêng B08d): vị trí ảnh trong album của vết (theo cùng thứ tự với nút Ảnh trước / Ảnh sau).
  const order = [...images].sort((a, b) => a.captureDate.localeCompare(b.captureDate) || a.id.localeCompare(b.id));
  const pos = order.findIndex((x) => x.id === im.id) + 1;
  const source = im.uri ? { uri: im.uri } : DEMO_ASSETS[im.demoAsset ?? 1];
  const isDoctor = me?.role === 'doctor';
  // Chạm hai lần liền (hoặc chạm đúp) chỉ mở Chi tiết một lần, để một lần Quay lại là về màn Xem ảnh.
  const openDetail = () => { if (navAt.current) return; navAt.current = true; setTimeout(() => { navAt.current = false; }, 1000); router.push({ pathname: '/images/[id]', params: { id: im.id } }); };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header back title={isDoctor ? 'Xem ảnh' : `Ảnh ${im.id}`} subtitle={isDoctor ? undefined : `${w.code} · ${photoDay(im)}`} />
      <View style={{ flex: 1, backgroundColor: '#000' }} testID="trinh-xem-anh">
        <ScrollView maximumZoomScale={5} minimumZoomScale={1} centerContent contentContainerStyle={{ flexGrow: 1 }}>
          {isDoctor
            ? <Pressable testID="anh-xem-truoc" onPress={openDetail} accessibilityRole="button" accessibilityLabel={`Ảnh ${im.id}, ${photoDay(im)}. Chạm để xem chi tiết`} style={{ flex: 1 }}>
              <Image source={source} style={{ flex: 1, width: '100%', minHeight: 240 }} contentFit="contain" />
            </Pressable>
            : <Image source={source} style={{ flex: 1, width: '100%', minHeight: 240 }} contentFit="contain" accessibilityLabel={`Ảnh ${im.id}, ${photoDay(im)}`} />}
        </ScrollView>
        <Text style={{ position: 'absolute', bottom: 8, alignSelf: 'center', color: C.onDarkSoft, fontSize: T.caption }}>{isDoctor ? 'Chạm ảnh để xem chi tiết' : 'Chụm hai ngón để phóng to'}</Text>
      </View>
      <View style={{ gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.card }}>
        <View testID="thong-tin-xem-truoc" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`${im.id} · ${photoDay(im)}`}</Text>
            <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{isDoctor ? `${patientTitle(p) !== p.code ? `${patientTitle(p)} · ` : ''}${p.code} · ${w.code}` : `Ảnh ${pos} trên ${order.length}`}</Text>
          </View>
          <Chip label={im.areaCm2 === null ? 'Chưa đo' : `Bác sĩ đo ${formatAreaDisplay(im.areaCm2)}`} tone={im.areaCm2 === null ? 'amber' : 'green'} />
          {im.status === 'excluded' && <Chip label="Không sử dụng" tone="gray" />}
        </View>
        {/* 07/12/2026 (FR15, FR18): điều kiện xuất theo quy tắc chung; ảnh chờ xác nhận nhãn mở thẳng phần gán nhãn. */}
        {isDoctor && (() => {
          const st = dataStatus(data, im);
          return <View testID="dieu-kien-xuat-xem" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Chip label={DATA_STATUS_LABEL[st]} tone={st === 'eligible' ? 'green' : st === 'excluded' ? 'gray' : 'amber'} />
            {st === 'awaiting_label' && <View style={{ flex: 1, minWidth: 140 }}><Button label="Gán nhãn" icon="pricetags-outline" variant="secondary"
              onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id, nhan: '1' } })} /></View>}
          </View>;
        })()}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button label="Ảnh trước" icon="chevron-back" variant="secondary" disabled={!prev} onPress={() => prev && router.setParams({ imageId: prev.id })} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Ảnh sau" icon="chevron-forward" variant="secondary" disabled={!next} onPress={() => next && router.setParams({ imageId: next.id })} />
          </View>
        </View>
        {isDoctor && <Button label="Xem chi tiết" icon="document-text-outline" onPress={openDetail} />}
      </View>
    </View>
  );
}

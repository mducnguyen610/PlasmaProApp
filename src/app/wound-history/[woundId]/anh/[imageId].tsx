import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SetThumbnail } from '@/components/SetThumbnail';
import { ZoomSurface } from '@/components/capture/PhotoSet';
import { confirmedArea, missingMeasure } from '@/lib/assessmentMeasurement';
import { OverlayPhoto, hasOverlay } from '@/components/OverlayPhoto';
import { setImages } from '@/lib/captureSet';
import type { WoundImage } from '@/lib/types';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';

import { NoAccess, useCanView } from '@/components/Guard';
import { photoDay } from '@/components/history';
import { Button, Chip, Header, Screen } from '@/components/ui';
import { DATA_STATUS_LABEL, dataStatus } from '@/lib/captureRecord';
import { neighbourImages } from '@/lib/measurementSource';
import { formatAreaDisplay } from '@/lib/naming';
import { patientTitle } from '@/lib/patientIdentity';
import { DEMO_ASSETS } from '@/lib/seed';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, radius, space, T } from '@/theme';

// Giai đoạn 4 giao diện theo tác vụ: xem một ảnh của vết thương ở màn riêng (không dùng modal), ảnh gốc hiển thị đủ khung (contain),
// không cắt, không xử lý lại. Phóng to và kéo bằng hai ngón như ở B11 (ScrollView maximumZoomScale, iOS); trên Android và web
// ScrollView không hỗ trợ chụm, giống B11 hiện nay. "Ảnh trước"/"Ảnh sau" đi trong cùng vết (neighbourImages) bằng setParams
// nên Back luôn về màn đã mở trình xem (Lịch sử, chi tiết bản ghi hoặc So sánh), không đi lùi qua từng ảnh.
// 02/12/2026 (album ảnh ba tầng): đây là tầng 2 "Xem ảnh" dùng chung cho album bác sĩ, thẻ Ảnh của vết thương và lịch sử.
// Ảnh lớn, contain (không kéo giãn); dưới ảnh chỉ có mã ảnh, ngày, "BN · VT" và trạng thái đo. Bác sĩ chạm ảnh lần nữa hoặc bấm
// "Xem chi tiết" để mở Chi tiết ảnh (tầng 3); đây là hai lần chạm qua hai màn, không phải chạm đúp. Ứng dụng không có chạm đúp phóng to
// nên không có xung đột; phóng to vẫn là chụm hai ngón của ScrollView (iOS). Bệnh nhân không có màn chi tiết nên ảnh không chạm được.
export default function PhotoViewer() {
  const { woundId, imageId, album, full, overlay } = useLocalSearchParams<{ full?: string; overlay?: string; album?: string; woundId: string; imageId: string }>();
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

  const area = confirmedArea(im).value;
  if (full === '1' && isDoctor && im.patientId === p.id) {
    const visit = data.visits?.find(v => v.patientId === p.id && v.id === im.visitId);
    const replaced = data.captureSets?.some(s => s.id === im.captureSetId && s.patientId === p.id && s.status === 'replaced');
    return <FullPhoto visit={visit?.code} replaced={replaced} key={im.id} image={im} title={p.code + ' · ' + w.code} overlay={overlay === '1'} />;
  }

  if (album === '1' && isDoctor && im.patientId === p.id && im.captureSetId) {
    const set = data.captureSets?.find(x => x.id === im.captureSetId && x.patientId === p.id &&
      x.woundId === w.id && x.visitId === im.visitId && x.imageIds.includes(im.id));
    if (set) {
      const members = setImages({ images }, set).map(x => x.image).filter(x => x.patientId === p.id &&
        x.captureSetId === set.id && x.visitId === set.visitId);
      const visit = data.visits?.find(v => v.patientId === p.id && v.id === set.visitId);
      return <AlbumViewer key={im.id} title={p.code + ' · ' + w.code} visit={visit?.code} members={members} image={im}
        representative={set.representativeImageId} replaced={set.status === 'replaced'} detail={openDetail} />;
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header help={isDoctor ? "album" : undefined} back title={isDoctor ? 'Xem ảnh' : `Ảnh ${im.id}`} subtitle={isDoctor ? undefined : `${w.code} · ${photoDay(im)}`} />
      <View style={{ flex: 1, backgroundColor: '#000' }} testID="trinh-xem-anh">
        <ScrollView maximumZoomScale={5} minimumZoomScale={1} centerContent contentContainerStyle={{ flexGrow: 1 }}>
          {isDoctor
            ? <Pressable testID="anh-xem-truoc" onPress={openDetail} accessibilityRole="button" accessibilityLabel={`Ảnh ${im.id}, ${photoDay(im)}. Chạm để xem chi tiết`} style={{ flex: 1 }}>
              <Image source={source} style={{ flex: 1, width: '100%', minHeight: 240 }} contentFit="contain" />
            </Pressable>
            : <Image source={source} style={{ flex: 1, width: '100%', minHeight: 240 }} contentFit="contain" accessibilityLabel={`Ảnh ${im.id}, ${photoDay(im)}`} />}
        </ScrollView>
        {isDoctor && im.patientId === p.id && <ExpandPhoto image={im} overlay={false} />}
        <Text style={{ position: 'absolute', bottom: 8, alignSelf: 'center', color: C.onDarkSoft, fontSize: T.caption }}>{isDoctor ? 'Chạm ảnh để xem chi tiết' : 'Chụm hai ngón để phóng to'}</Text>
      </View>
      <View style={{ gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.card }}>
        <View testID="thong-tin-xem-truoc" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`${im.id} · ${photoDay(im)}`}</Text>
            <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{isDoctor ? `${patientTitle(p) !== p.code ? `${patientTitle(p)} · ` : ''}${p.code} · ${w.code}` : `Ảnh ${pos} trên ${order.length}`}</Text>
          </View>
          <Chip label={im.setRole === 'supporting' || area === null ? missingMeasure(im) : 'Bác sĩ đo ' + formatAreaDisplay(area)} tone={im.setRole === 'supporting' ? 'gray' : area === null ? 'amber' : 'green'} />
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

function AlbumViewer({ title, visit, members, image, representative, replaced, detail }: {
  title: string; visit?: string; members: WoundImage[]; image: WoundImage; representative: string; replaced: boolean; detail: () => void;
}) {
  const [width, setWidth] = useState(0);
  const [overlay, setOverlay] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const primary = image.id === representative;
  const area = confirmedArea(image).value;
  const index = members.findIndex(x => x.id === image.id);
  const select = (next?: WoundImage) => {
    if (next && next.id !== image.id) router.setParams({ imageId: next.id });
  };
  return <Screen header={<Header help="album" back title={title} subtitle={[photoDay(image), visit].filter(Boolean).join(' · ')} />}>
    {replaced && <Chip label="Bộ ảnh đã được thay thế" tone="gray" />}
    {image.status === 'excluded' && <Chip label="Không sử dụng" tone="gray" />}
    <View testID="trinh-xem-anh" style={{ aspectRatio: 1, width: '100%', overflow: 'hidden', borderRadius: radius.card, justifyContent: 'center', backgroundColor: C.text }}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      onTouchStart={e => { const t = e.nativeEvent; start.current = t.touches.length === 1 ? { x: t.pageX, y: t.pageY } : null; }}
      onTouchEnd={e => {
        const a = start.current;
        start.current = null;
        if (!a) return;
        const dx = e.nativeEvent.pageX - a.x;
        if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(e.nativeEvent.pageY - a.y) * 2) select(members[index + (dx < 0 ? 1 : -1)]);
      }}>
      {width > 0 && <OverlayPhoto im={image} width={width} maxHeight={width} overlay={overlay} />}
      <ExpandPhoto image={image} overlay={overlay} />
    </View>
    <View style={{ flexDirection: 'row', gap: space.s }}>
      {members.map((x, i) => <Pressable key={x.id} testID={'album-mini-' + x.id} accessibilityRole="button"
        accessibilityState={{ selected: index === i }} accessibilityLabel={`Ảnh ${i + 1}${x.id === representative ? ', đại diện' : ', bổ sung'}`}
        onPress={() => select(x)} style={{ flex: 1, maxWidth: '24%' }}>
        <SetThumbnail image={x} representative={x.id === representative} selected={index === i} />
      </Pressable>)}
    </View>
    <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
      {primary && <Ionicons name="star" size={20} color={C.primary} />}
      <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{primary ? 'Ảnh đại diện' : 'Ảnh bổ sung'}</Text>
      <Text style={{ color: C.textSoft }}>{index + 1}/{members.length}</Text>
    </View>
    {primary && <Text style={{ color: C.text }}>Diện tích · {area === null ? missingMeasure(image) : formatAreaDisplay(area)}</Text>}
    {primary && hasOverlay(image) && <Button label={overlay ? 'Xem ảnh gốc' : 'Xem đánh dấu'} onPress={() => setOverlay(!overlay)} />}
    {primary && <Button variant="secondary" label="Xem chi tiết" onPress={detail} />}
  </Screen>;
}

function ExpandPhoto({ image, overlay }: { image: WoundImage; overlay: boolean }) {
  return <Pressable testID="album-phong-to" accessibilityRole="button" accessibilityLabel="Xem toàn màn hình"
    onPress={() => router.push({ pathname: '/wound-history/[woundId]/anh/[imageId]', params: { woundId: image.woundId, imageId: image.id, full: '1', overlay: overlay ? '1' : '0' } })}
    style={{ position: 'absolute', bottom: space.s, right: space.s, width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
    <Ionicons name="expand-outline" size={22} color={C.text} />
  </Pressable>;
}

function FullPhoto({ image, title, overlay, visit, replaced }: { visit?: string; replaced?: boolean; image: WoundImage; title: string; overlay: boolean }) {
  const insets = useSafeAreaInsets();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const role = image.setRole === 'supporting' ? 'Ảnh bổ sung' : image.setRole === 'representative' ? 'Ảnh đại diện' : '';
  return <View style={{ flex: 1, backgroundColor: C.card, paddingBottom: insets.bottom }}>
    <Header help="album" back title={title} subtitle={[photoDay(image), visit, role, replaced && 'Bộ ảnh đã được thay thế', image.status === 'excluded' && 'Không sử dụng'].filter(Boolean).join(' · ')} />
    <ZoomSurface controls testID="anh-toan-man-hinh">
      <View style={{ width: '100%', height: '100%', justifyContent: 'center', backgroundColor: C.text }}
        onLayout={e => setBox(e.nativeEvent.layout)}>
        {box.width > 0 && <OverlayPhoto im={image} width={box.width} maxHeight={box.height} overlay={overlay} />}
      </View>
    </ZoomSurface>
  </View>;
}

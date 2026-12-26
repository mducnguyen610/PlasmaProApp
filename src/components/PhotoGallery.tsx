import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Modal, PanResponder, Platform, Pressable, useWindowDimensions, View } from 'react-native';

import { OverlayPhoto, hasOverlay } from '@/components/OverlayPhoto';
import { ExpandBadge, FullscreenPhoto } from '@/components/PhotoViewer';
import { SetThumbnail } from '@/components/SetThumbnail';
import { Text } from '@/components/Text';
import { photoDay } from '@/components/history';
import type { WoundImage } from '@/lib/types';
import { C, numeric, radius, stage, T } from '@/theme';
import { angleName } from '@/lib/photoShape';

type Props = {
  images: WoundImage[]; selected: WoundImage; select: (id: string) => void;
  coverId?: string; representative?: string; withLabels?: boolean; initialOverlay?: boolean;
  context: 'album' | 'visit' | 'wound'; title: string; replaced?: boolean;
  /** Bệnh nhân: không ghi vai trò ảnh trong bộ, vốn chỉ có nghĩa với bác sĩ. */
  plain?: boolean;
};

export function FullWoundPhoto({ image, title, overlay, close, swipe, rotate }: {
  image: WoundImage; title: string; overlay: boolean; close: () => void; swipe?: (step: number) => void; rotate?: number;
}) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  return <FullscreenPhoto title={title} imageKey={image.id} onClose={close} onSwipe={swipe} testID="anh-toan-man-hinh">
    <View style={{ flex: 1, width: '100%', justifyContent: 'center', backgroundColor: stage.bg }}
      onLayout={e => setBox(e.nativeEvent.layout)}>
      {box.width > 0 && <OverlayPhoto key={image.id} im={image} width={box.width} maxHeight={box.height} overlay={overlay} rotate={rotate} />}
    </View>
  </FullscreenPhoto>;
}

export function PhotoGallery({ images, selected, select, representative, coverId, context, withLabels, initialOverlay, title, replaced, plain }: Props) {
  const [open, setOpen] = useState(false);
  const [overlay, setOverlay] = useState(!!initialOverlay);
  const [width, setWidth] = useState(0);
  const [railWidth, setRailWidth] = useState(0);
  const { height } = useWindowDimensions();
  const step = Math.min(62, Math.max(50, Math.floor(railWidth / Math.max(1, images.length))));
  const rail = useRef<FlatList<WoundImage>>(null);
  const dragged = useRef(false);
  const index = images.findIndex(i => i.id === selected.id);
  const multiple = images.length > 1;
  const labelled = !!withLabels && hasOverlay(selected) && (!representative || selected.id === representative);
  const role = plain ? '' : context === 'wound' && coverId
    ? [selected.id === coverId && 'Ảnh bìa',selected.id === representative && 'Nguồn đánh giá'].filter(Boolean).join(' · ') || 'Bổ sung'
    : representative ? selected.id === representative ? 'Đại diện' : 'Bổ sung'
    : selected.setRole === 'representative' ? 'Đại diện' : selected.setRole === 'supporting' ? 'Bổ sung' : '';
  const count = `${index + 1}/${images.length}`;
  const change = (direction: number) => {
    const next = images[index + direction];
    if (next) select(next.id);
  };
  useEffect(() => {
    if (railWidth && index >= 0) rail.current?.scrollToOffset({
      offset: Math.max(0, Math.min((index + 0.5) * step - railWidth / 2, images.length * step - railWidth)), animated: false,
    });
  }, [index, railWidth, images.length, step]);

  // Chỉ bắt thao tác vuốt ngang để vẫn cuộn được trang theo chiều dọc.
  const pan = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => multiple && g.numberActiveTouches === 1 && Math.abs(g.dx) > Math.max(12, Math.abs(g.dy) * 1.5),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > Math.max(40, Math.abs(g.dy) * 1.5)) change(g.dx < 0 ? 1 : -1);
    },
  });
  const miniId = (x: WoundImage, i: number) => context === 'wound' ? `bo-anh-${x.setSeq ?? i + 1}` :
    context === 'visit' ? 'anh-lan-kham-' + x.id : 'album-mini-' + x.id;
  const arrow = (dir: number) => {
    const disabled = !images[index + dir];
    return <Pressable key={dir} disabled={disabled} accessibilityState={{ disabled }} accessibilityRole="button"
      accessibilityLabel={dir < 0 ? 'Ảnh trước' : 'Ảnh sau'} onPress={() => change(dir)}
      style={{ width: 44, height: 50, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={dir < 0 ? 'chevron-back' : 'chevron-forward'} size={23} color={disabled ? C.border : C.primary} />
    </Pressable>;
  };
  return <View style={{ gap: 8 }}>
    <View testID={context === 'wound' ? 'vuot-anh' : 'trinh-xem-anh'} {...pan.panHandlers}
      onResponderGrant={event => {
        dragged.current = true;
        return pan.panHandlers.onResponderGrant?.(event);
      }}
      onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ overflow: 'hidden', borderRadius: radius.card, backgroundColor: stage.bg,
        ...(Platform.OS === 'web' ? { touchAction: 'pan-y' } : {}) }}>
      <Pressable testID={context === 'visit' ? 'anh-dang-xem' : 'anh-xem-truoc'} accessibilityRole="imagebutton"
        accessibilityLabel={`Phóng to ảnh ${selected.id}, ${photoDay(selected)}`}
        onPressIn={() => { dragged.current = false; }} onPress={() => { if (!dragged.current) setOpen(true); }}>
        {width > 0 && <OverlayPhoto key={selected.id} im={selected} width={width} maxHeight={Math.max(176, height * (multiple ? 0.38 : 0.46))}
          testID={'anh-lon-' + selected.id} overlay={labelled && overlay} />}
        <ExpandBadge testID={context === 'album' ? 'album-phong-to' : 'phong-to-anh'} />
      </Pressable>
    </View>
    {multiple && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {arrow(-1)}
      <FlatList ref={rail} horizontal data={images} testID="dai-anh" showsHorizontalScrollIndicator={false}
        onLayout={e => setRailWidth(e.nativeEvent.layout.width)} keyExtractor={x => x.id} extraData={selected.id}
        getItemLayout={(_, i) => ({ length: step, offset: i * step, index: i })}
        style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
        renderItem={({ item: x, index: i }) => <Pressable testID={miniId(x, i)} accessibilityRole="button"
          accessibilityState={{ selected: x.id === selected.id }} accessibilityLabel={`Ảnh ${i + 1}${x.id === representative ? ', nguồn đánh giá' : ''}${x.id === coverId ? ', ảnh bìa' : ''}, ${photoDay(x)}`}
          style={{ width: step, paddingHorizontal: 3, justifyContent: 'center' }} onPress={() => select(x.id)}>
          <SetThumbnail image={x} representative={representative ? x.id === representative : x.setRole === 'representative'} selected={selected.id === x.id} />
          {x.id === coverId && <View pointerEvents="none" style={{position:'absolute',bottom:4,left:6,backgroundColor:C.navy,borderRadius:radius.s,padding:2}}>
            <Ionicons name="image-outline" color={C.onPrimary} size={16}/>
          </View>}
        </Pressable>} />
      {arrow(1)}
    </View>}
    {(multiple || labelled || role) && <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
      <Text testID="so-thu-tu-anh" style={[{ color: C.textBody, fontWeight: '600', fontSize: T.small, flexGrow: 1 }, numeric]}>
        {[`Ảnh ${count}`, plain ? '' : angleName(selected), role].filter(Boolean).join(' · ')}
      </Text>
      {labelled && <Pressable testID="bat-tat-lop-nhan" accessibilityRole="switch" accessibilityState={{ checked: overlay }}
        accessibilityLabel="Hiện đường viền và vùng mô" onPress={() => setOverlay(v => !v)}
        style={{ flexDirection: 'row', minHeight: 44, alignItems: 'center', gap: 6 }}>
        <Ionicons name="layers-outline" size={20} color={C.primary} />
        <Text style={{ color: C.primary, fontSize: T.small, fontWeight: '600' }}>{overlay ? 'Xem ảnh gốc' : 'Xem đánh dấu'}</Text>
      </Pressable>}
    </View>}
    {open && <Modal visible animationType="fade" supportedOrientations={['portrait', 'landscape']} onRequestClose={() => setOpen(false)}>
      <FullWoundPhoto image={selected} close={() => setOpen(false)} swipe={change} overlay={labelled && overlay}
        title={[title, photoDay(selected), multiple && count, role, replaced && 'Bộ đã thay thế', selected.status === 'excluded' && 'Không sử dụng'].filter(Boolean).join(' · ')} />
    </Modal>}
  </View>;
}

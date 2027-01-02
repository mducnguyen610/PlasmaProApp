/** Ảnh lớn của màn Xem lại phiếu: trải hết bề ngang thẻ, vuốt để xem ảnh kế, chạm để mở trọn ảnh toàn màn hình. */
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, type ScrollViewInstance, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components/base/Text';
import { ExpandBadge, FullscreenPhoto } from '@/components/images/PhotoViewer';
import type { Point } from '@/lib/images/photoMarks';
import { fillWidth } from '@/lib/images/woundCrop';
import { C, numeric, radiusExtra, space, stage, T } from '@/theme';

export interface PagerPhoto {
  key: string;
  uri: string;
  width?: number;
  height?: number;
  /** Đường viền đã có, chỉ ảnh đo mới có. */
  outline?: readonly Point[] | null;
  stamps?: readonly (readonly Point[])[];
}

export function SetPager({
  photos,
  index,
  select,
}: {
  photos: PagerPhoto[];
  index: number;
  select: (key: string) => void;
}) {
  const { height: tall } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [full, setFull] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  /** Trang đang thấy, để không cuộn lại khi chính tay vuốt vừa đổi ảnh. */
  const seen = useRef(-1);
  const height = Math.round(Math.min((width * 3) / 4, tall * 0.33));
  useEffect(() => {
    if (!width || seen.current === index) return;
    scroll.current?.scrollTo({ x: index * width, animated: false });
    seen.current = index;
  }, [index, width]);
  // Chỉ đổi ảnh khi trang đã gần đứng yên, tránh nhảy qua lại giữa hai ảnh khi tay còn kéo.
  const settle = (x: number) => {
    const page = Math.round(x / width);
    if (Math.abs(x / width - page) > 0.02 || page === seen.current || !photos[page]) return;
    seen.current = page;
    select(photos[page].key);
  };
  const shown = photos[index];
  const name = (i: number) => `Ảnh ${i + 1}/${photos.length}`;
  return (
    <View
      testID="xem-anh-bo"
      // Vạch tối mảnh để mép ảnh không lẫn vào nền thẻ khi da hoặc gạc sáng màu.
      style={{ borderBottomWidth: 1, borderColor: C.text }}
      onLayout={(e) => {
        const next = e.nativeEvent.layout.width;
        if (next === width) return;
        seen.current = -1;
        setWidth(next);
      }}
    >
      {width > 0 && (
        <ScrollView
          ref={scroll}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          style={{ height, backgroundColor: C.photoPlaceholder }}
          onScroll={(e) => settle(e.nativeEvent.contentOffset.x)}
          onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.x)}
        >
          {photos.map((photo, i) => {
            const ratio = photo.width && photo.height ? photo.width / photo.height : 3 / 4;
            return (
              <Pressable
                key={photo.key}
                testID={`anh-bo-${i + 1}`}
                accessibilityRole="imagebutton"
                accessibilityLabel={`${name(i)}. Xem toàn màn hình`}
                accessibilityElementsHidden={i !== index}
                importantForAccessibility={i === index ? 'yes' : 'no-hide-descendants'}
                onPress={() => setFull(true)}
                style={{ width, height, overflow: 'hidden' }}
              >
                <Image
                  source={{ uri: photo.uri }}
                  contentFit="fill"
                  style={{ position: 'absolute', ...fillWidth(photo.outline, photo.stamps, ratio, width, height) }}
                />
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: space.s,
          top: space.s,
          paddingHorizontal: space.m,
          paddingVertical: space.xs,
          borderRadius: radiusExtra.pill,
          backgroundColor: stage.messageBg,
        }}
      >
        <Text
          testID="so-anh-bo"
          accessibilityLiveRegion="polite"
          accessibilityLabel={name(index)}
          style={[{ color: stage.text, fontSize: T.caption, fontWeight: '700' }, numeric]}
        >
          {index + 1}/{photos.length}
        </Text>
      </View>
      <ExpandBadge />
      {full && shown ? (
        <Modal
          visible
          animationType="fade"
          onRequestClose={() => setFull(false)}
          supportedOrientations={['portrait', 'landscape']}
        >
          <FullscreenPhoto
            title={name(index)}
            imageKey={shown.key}
            onClose={() => setFull(false)}
            onSwipe={(step) => {
              const other = photos[index + step];
              if (other) select(other.key);
            }}
          >
            <Image
              draggable={false}
              source={{ uri: shown.uri }}
              contentFit="contain"
              accessibilityLabel={name(index)}
              style={{ width: '100%', height: '100%' }}
            />
          </FullscreenPhoto>
        </Modal>
      ) : null}
    </View>
  );
}

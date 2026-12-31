import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, type ImageProps } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ZoomSurface } from '@/components/capture/PhotoSet';
import { NavCircle } from '@/components/base/NavCircle';
import { SurfaceContext } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { DEMO_ASSETS } from '@/lib/seed';
import { usePhotoSource } from '@/lib/images/photoFiles';
import type { WoundImage } from '@/lib/types';
import { stage, T, radius, space } from '@/theme';

export const photoSource = (image: WoundImage) => (image.uri ? { uri: image.uri } : DEMO_ASSETS[image.demoAsset ?? 1]);

type Photo = {
  source: ImageProps['source'];
  title: string;
  ratio?: number;
  layer?: ReactNode | ((ratio: number) => ReactNode);
};

export function PhotoError({ compact, retry }: { compact: boolean; retry: () => void }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.canvas]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Thử lại"
        onPress={(e) => {
          e.stopPropagation();
          retry();
        }}
        style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' }}
      >
        {!compact && <Text style={styles.label}>Không thể mở ảnh</Text>}
        <Ionicons name="refresh-outline" color={stage.text} size={22} />
        {!compact && <Text style={styles.label}>Thử lại</Text>}
      </Pressable>
    </View>
  );
}

export function PhotoCanvas({
  source,
  title,
  ratio: fallback,
  layer,
  onRatio,
}: Photo & { onRatio?: (ratio: number) => void }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [attempt, retry] = useState(0);
  const [actual, setActual] = useState<number>();
  const ratio = actual ?? fallback;
  const width = ratio ? Math.min(size.width, size.height * ratio) : 0;
  return (
    <View testID="khung-anh-goc" style={styles.canvas} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <View style={ratio && width ? { width, height: width / ratio } : StyleSheet.absoluteFill}>
        <Image
          key={attempt}
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          accessibilityLabel={title}
          onError={() => setStatus('error')}
          onLoad={({ source: s }) => {
            if (s.width && s.height) {
              setActual(s.width / s.height);
              onRatio?.(s.width / s.height);
            }
            setStatus('ready');
          }}
        />
        {status === 'ready' && ratio && width > 0 && (typeof layer === 'function' ? layer(ratio) : layer)}
      </View>
      {status === 'loading' && <ActivityIndicator color={stage.text} />}
      {status === 'error' && (
        <PhotoError
          compact={size.width < 170 || size.height < 140}
          retry={() => {
            setStatus('loading');
            retry((n) => n + 1);
          }}
        />
      )}
    </View>
  );
}

type ViewerProps = {
  title: string;
  onClose: () => void;
  closeLabel?: string;
  children: ReactNode;
  onSwipe?: (step: number) => void;
  imageKey?: string;
  testID?: string;
};

export function FullscreenPhoto({ title, onClose, closeLabel, children, onSwipe, imageKey, testID }: ViewerProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(true);
  return (
    <SurfaceContext.Provider value="stage">
      <View
        testID="xem-anh-lon"
        style={{
          flex: 1,
          backgroundColor: stage.bg,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
      >
        {visible && (
          <View testID="thanh-xem-anh" style={styles.bar}>
            <Text style={[styles.label, { flex: 1 }]}>{title}</Text>
            <NavCircle action="close" dark label={closeLabel ?? 'Đóng ảnh'} onPress={onClose} />
          </View>
        )}
        <ZoomSurface
          key={width + ':' + height + ':' + imageKey}
          controls={visible}
          testID={testID ?? 'anh-phong-to'}
          onSwipe={onSwipe}
          onTap={() => setVisible((v) => !v)}
        >
          {children}
        </ZoomSurface>
      </View>
    </SurfaceContext.Provider>
  );
}

export function PhotoLightbox({ onClose, closeLabel, ...photo }: Photo & { onClose: () => void; closeLabel?: string }) {
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <FullscreenPhoto title={photo.title} onClose={onClose} closeLabel={closeLabel}>
        <PhotoCanvas {...photo} />
      </FullscreenPhoto>
    </Modal>
  );
}

export function ExpandBadge({ compact, testID }: { compact?: boolean; testID?: string }) {
  return (
    <View testID={testID} pointerEvents="none" style={[styles.badge, compact && styles.small]}>
      <Ionicons name="expand-outline" size={compact ? 16 : 21} color={stage.text} />
    </View>
  );
}

/** Ảnh đã lưu trong hồ sơ, tải ảnh gốc khi cần. */
export const WoundPhotoPreview = ({ image, ...props }: Omit<PreviewProps, 'source'> & { image: WoundImage }) => (
  <PhotoPreview source={usePhotoSource(image)} {...props} />
);

type PreviewProps = Photo & { label: string; testID?: string; compact?: boolean | 'grid'; onOpen?: () => void };

export function PhotoPreview(props: PreviewProps) {
  const { source } = props;
  const id = typeof source === 'object' && source && 'uri' in source ? source.uri : String(source);
  return <Preview key={id} {...props} />;
}

function Preview({ label, testID, compact, ...photo }: PreviewProps) {
  const [open, setOpen] = useState(false);
  const [aspect, setAspect] = useState(photo.ratio ?? 4 / 3);
  const { height } = useWindowDimensions();
  const [room, setRoom] = useState(0);
  // Tính sẵn hai cạnh: trên điện thoại, aspectRatio đi cùng maxHeight làm ảnh hẹp lại và lệch trái, hở nền tối bên phải.
  const ratio = Math.min(2, Math.max(0.75, aspect));
  const fitted = Math.min(room, Math.max(192, height * 0.48) * ratio);
  const button = (
    <Pressable
      testID={testID}
      accessibilityRole="imagebutton"
      accessibilityLabel={label}
      onPress={() => setOpen(true)}
      style={({ pressed }) => [
        styles.frame,
        compact === 'grid' ? styles.grid : compact ? styles.compact : { width: fitted, alignSelf: 'center' },
        pressed && { opacity: 0.8 },
      ]}
    >
      <View style={compact ? { flex: 1 } : { width: fitted, height: fitted / ratio }}>
        <PhotoCanvas {...photo} onRatio={setAspect} />
      </View>
      <ExpandBadge compact={!!compact} />
    </Pressable>
  );
  return (
    <>
      {compact ? button : <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>{!!room && button}</View>}
      {open && <PhotoLightbox {...photo} onClose={() => setOpen(false)} />}
    </>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: stage.surface },
  grid: { width: '100%', aspectRatio: 1, borderRadius: radius.m },
  compact: { width: 72, height: 72, alignSelf: 'center', marginVertical: space.s, borderRadius: radius.m },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(12,20,28,0.7)',
    borderRadius: radius.card,
    padding: space.s,
  },
  small: { top: 3, right: 3, borderRadius: radius.s, padding: space.xs },
  canvas: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: stage.bg },
  bar: {
    flexDirection: 'row',
    gap: space.s,
    paddingHorizontal: space.m,
    minHeight: 46,
    alignItems: 'center',
    backgroundColor: stage.surface,
  },
  label: { color: stage.text, fontWeight: '600', fontSize: T.small, paddingVertical: space.s },
});

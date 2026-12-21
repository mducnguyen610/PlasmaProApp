import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, type ImageProps } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ZoomSurface } from '@/components/capture/PhotoSet';
import { NavCircle } from '@/components/NavCircle';
import { SurfaceContext } from '@/components/surface';
import { Text } from '@/components/Text';
import { DEMO_ASSETS } from '@/lib/seed';
import type { WoundImage } from '@/lib/types';
import { stage, T } from '@/theme';

export const photoSource = (image: WoundImage) => image.uri ? { uri: image.uri } : DEMO_ASSETS[image.demoAsset ?? 1];

type Photo = { source: ImageProps['source']; title: string; ratio?: number; layer?: ReactNode };

function Canvas({ source, title, ratio, layer, onRatio }: Photo & { onRatio?: (ratio: number) => void }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const width = ratio ? Math.min(size.width, size.height * ratio) : 0;
  return <View testID="khung-anh-goc" style={styles.canvas} onLayout={e => setSize(e.nativeEvent.layout)}>
    <View style={ratio && width ? { width, height: width / ratio } : StyleSheet.absoluteFill}>
      <Image source={source} style={StyleSheet.absoluteFill} contentFit={ratio ? 'fill' : 'contain'}
        accessibilityLabel={title} onError={() => setStatus('error')} onLoad={({ source: s }) => {
          if (s.width && s.height) onRatio?.(s.width / s.height);
          setStatus('ready');
        }} />
      {status === 'ready' && layer}
    </View>
    {status === 'loading' && <ActivityIndicator color={stage.text} />}
    {status === 'error' && <Text style={styles.label}>Không thể mở ảnh</Text>}
  </View>;
}

export function PhotoLightbox({ onClose, closeLabel, ...photo }: Photo & { onClose: () => void; closeLabel?: string }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  return <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
    <SurfaceContext.Provider value="stage">
      <View testID="xem-anh-lon" style={{ flex: 1, backgroundColor: stage.bg, paddingTop: insets.top,
        paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }}>
        <View style={styles.bar}>
          <Text style={[styles.label, { flex: 1 }]}>{photo.title}</Text>
          <NavCircle action="close" dark label={closeLabel ?? 'Đóng ảnh'} onPress={onClose} />
        </View>
        <ZoomSurface key={width + ':' + height} controls testID="anh-phong-to">
          <Canvas {...photo} />
        </ZoomSurface>
      </View>
    </SurfaceContext.Provider>
  </Modal>;
}

type PreviewProps = Photo & { label: string; testID?: string; titleID?: string; compact?: boolean | 'grid'; onOpen?: () => void };

export function PhotoPreview(props: PreviewProps) {
  const { source } = props;
  const id = typeof source === 'object' && source && 'uri' in source ? source.uri : String(source);
  return <Preview key={id} {...props} />;
}

function Preview({ label, testID, titleID, compact, onOpen, ...photo }: PreviewProps) {
  const [open, setOpen] = useState(false);
  const [aspect, setAspect] = useState(photo.ratio ?? 4 / 3);
  const { height } = useWindowDimensions();
  return <>
    <Pressable testID={testID} accessibilityRole={onOpen ? 'button' : 'imagebutton'} accessibilityLabel={label}
      onPress={onOpen ?? (() => setOpen(true))} style={({ pressed }) => [styles.frame, compact === 'grid' ? styles.grid : compact && styles.compact, pressed && { opacity: 0.8 }]}>
      <View style={compact ? { flex: 1 } : { width: '100%', aspectRatio: Math.min(2, Math.max(0.75, aspect)), maxHeight: Math.max(192, height * 0.48) }}>
        <Canvas {...photo} onRatio={setAspect} />
      </View>
      {compact ? <View style={styles.badge}><Ionicons name="expand-outline" size={16} color={stage.text} /></View> :
        <View style={styles.bar}>
          <Text testID={titleID} style={[styles.label, { flex: 1 }]}>{photo.title}</Text>
          <Ionicons name={onOpen ? 'chevron-forward' : 'expand-outline'} size={20} color={stage.text} />
        </View>}
    </Pressable>
    {open && <PhotoLightbox {...photo} onClose={() => setOpen(false)} />}
  </>;
}

const styles = StyleSheet.create({
  frame: { borderRadius: 16, overflow: 'hidden', backgroundColor: stage.surface },
  grid: { width: '100%', aspectRatio: 1, borderRadius: 12 },
  compact: { width: 72, height: 72, alignSelf: 'center', marginVertical: 6, borderRadius: 10 },
  badge: { position: 'absolute', bottom: 2, right: 2, backgroundColor: stage.surface, borderRadius: 6, padding: 3 },
  canvas: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: stage.bg },
  bar: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, minHeight: 46, alignItems: 'center', backgroundColor: stage.surface },
  label: { color: stage.text, fontWeight: '600', fontSize: T.small, paddingVertical: 8 },
});

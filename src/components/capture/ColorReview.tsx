import { useId, useState } from 'react';
import { Modal, Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, FeColorMatrix, Filter, Image as Photo } from 'react-native-svg';
import { SurfaceContext } from '@/components/base/surface';
import { Button, Muted, SectionTitle, TextLink } from '@/components/base/ui';
import type { StampColor } from '@/lib/capture/stampColor';
import { space, stage } from '@/theme';
import { ZoomSurface } from './PhotoSet';

const advice = {
  quality: 'Kiểm tra đủ 9 ô màu và tránh lóa.',
  inconsistent: 'Màu giữa các tem lệch nhau. Kiểm tra ánh sáng và tem.',
  missing: 'Đưa trọn tem vào khung.',
  error: 'Không đọc được màu tem.',
};

export function ColorReview({ uri, color }: { uri: string; color?: StampColor }) {
  const [open, setOpen] = useState(false);
  const [original, setOriginal] = useState(false);
  const id = 'mau' + useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!color) return null;
  if (color.status === 'unavailable') return <Muted>Đang dùng màu gốc. {advice[color.reason]}</Muted>;
  const values = [...color.matrix.flatMap(([r, g, b, bias]) => [r, g, b, 0, bias]), 0, 0, 0, 1, 0];
  const close = () => {
    setOpen(false);
    setOriginal(false);
  };
  // Trình duyệt mặc định dùng linearRGB cho bộ lọc. Ma trận này khớp trực tiếp trên sRGB.
  const web = Platform.OS === 'web' ? { colorInterpolationFilters: 'sRGB' } : {};
  return (
    <>
      <TextLink label="Xem màu hiệu chỉnh theo tem" onPress={() => setOpen(true)} />
      {open && (
        <Modal visible onRequestClose={close}>
          <SurfaceContext.Provider value="stage">
            <SafeAreaView style={{ flex: 1, backgroundColor: stage.bg }}>
              <View style={{ flex: 1, gap: space.s, padding: space.m }}>
                <SectionTitle>{original ? 'Ảnh gốc' : 'Màu hiệu chỉnh theo tem'}</SectionTitle>
                <Muted>Màu hiệu chỉnh là ước tính, chưa được kiểm chứng.</Muted>
                <ZoomSurface testID="xem-mau-tem" controls>
                  <Svg width="100%" height="100%">
                    <Defs>
                      <Filter id={id} {...web}>
                        <FeColorMatrix type="matrix" values={values.join(' ')} />
                      </Filter>
                    </Defs>
                    <Photo
                      href={{ uri }}
                      width="100%"
                      height="100%"
                      preserveAspectRatio="xMidYMid meet"
                      filter={original ? undefined : 'url(#' + id + ')'}
                    />
                  </Svg>
                </ZoomSurface>
                <Button
                  variant="secondary"
                  label={original ? 'Xem màu hiệu chỉnh' : 'Xem ảnh gốc'}
                  onPress={() => setOriginal(!original)}
                />
                <Button label="Đóng" onPress={close} />
              </View>
            </SafeAreaView>
          </SurfaceContext.Provider>
        </Modal>
      )}
    </>
  );
}

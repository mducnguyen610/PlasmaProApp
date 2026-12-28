import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Modal, Pressable, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useInk } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { Button, Field, Muted, SectionTitle } from '@/components/base/ui';
import { radius, space, stage } from '@/theme';
import type { CaptureSetDraft, CaptureShot } from '@/lib/types';
import { ColorReview } from './ColorReview';
import { shotName, type Mode } from '@/lib/capture/protocol';
import { ShotPreview } from './PhotoSet';

type Part = Pick<CaptureShot, 'uri' | 'width' | 'height'> & Partial<Pick<CaptureShot, 'capture'>>;

/** Xem ảnh nguyên gốc. Không ghép, cắt hoặc suy ra độ phủ từ vị trí tem. */
export function PartPair({
  first,
  second,
  index,
  mode = 'sections',
}: {
  mode?: Mode;
  first: Part;
  second: Part;
  index: number;
}) {
  const K = useInk();
  const [zoom, setZoom] = useState<number | null>(null);
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      {[first, second].map((shot, i) => (
        <Pressable
          key={i}
          accessibilityRole="imagebutton"
          accessibilityLabel={`Phóng to ${shotName(mode, index + i).toLowerCase()}`}
          onPress={() => setZoom(i)}
          style={{ flex: 1, gap: space.xs }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: K.text, fontWeight: '700' }}>{shotName(mode, index + i)}</Text>
            <Ionicons name="expand-outline" size={20} color={K.primary} />
          </View>
          <Image
            source={{ uri: shot.uri }}
            contentFit="contain"
            style={{ width: '100%', aspectRatio: 1, borderRadius: radius.m }}
          />
        </Pressable>
      ))}
      {zoom !== null && (
        <Modal visible onRequestClose={() => setZoom(null)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: stage.bg }}>
            <View style={{ flex: 1, padding: space.m }}>
              <SectionTitle>{shotName(mode, index + zoom)}</SectionTitle>
              <ShotPreview
                key={zoom}
                photo={zoom === 0 ? first : second}
                title={shotName(mode, index + zoom)}
                onSwipe={(step) => setZoom(Math.max(0, Math.min(1, zoom + step)))}
              />
              <ColorReview
                key={'color' + zoom}
                uri={zoom === 0 ? first.uri : second.uri}
                color={(zoom === 0 ? first : second).capture?.framing?.color}
              />
              <Button variant="secondary" label="Đóng" icon="close" onPress={() => setZoom(null)} />
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
}

/** Đánh dấu cảnh báo đã xem khi ảnh cùng dòng cảnh báo của nó hiện trên màn kiểm chứng. */
export function WarningShown({ onShown }: { onShown: () => void }) {
  useEffect(onShown, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export type Coverage = NonNullable<CaptureSetDraft['coverage']>;

export function CoverageReview({
  mode,
  shots,
  value,
  change,
  retake,
  warnings,
  initial,
  choiceRef,
  measureCoverage,
  shown,
}: {
  /** Gọi khi một phần đang mở trên màn. */
  shown: (index: number) => void;
  choiceRef: React.RefObject<React.ComponentRef<typeof View> | null>;
  measureCoverage: (height: number) => void;
  mode: Mode;
  initial: number;
  shots: CaptureShot[];
  warnings: string[];
  value?: Coverage;
  change: (value?: Coverage) => void;
  retake: (key: string) => void;
}) {
  const K = useInk();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.15;
  const [active, setActive] = useState<number | null>(initial >= 0 ? initial : null);
  const pair = active === null ? null : Math.max(0, active - 1);
  const captureIds = shots.map((s) => s.capture.captureId);
  return (
    <View style={{ gap: space.s }}>
      {active !== null && !!warnings[active] && <WarningShown key={shots[active].key} onShown={() => shown(active)} />}
      <Muted>
        {mode === 'planes' ? 'Chạm từng ảnh để xem cùng ảnh liền kề.' : 'Chạm từng phần để xem cùng ảnh liền kề.'}
      </Muted>
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        {shots.map((shot, i) => (
          <Pressable
            key={shot.key}
            accessibilityRole="button"
            accessibilityLabel={`Xem ${shotName(mode, i).toLowerCase()}`}
            accessibilityHint={warnings[i]}
            accessibilityState={{ selected: active === i }}
            onPress={() => setActive(i)}
            style={{
              flex: 1,
              minHeight: 48,
              overflow: 'hidden',
              borderRadius: radius.s,
              borderColor: active === i ? K.primary : K.border,
              borderWidth: 2,
            }}
          >
            <Image source={{ uri: shot.uri }} contentFit="contain" style={{ width: '100%', aspectRatio: 1 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: K.text, fontWeight: '600' }}>{i + 1}</Text>
              {!!warnings[i] && (
                <Ionicons testID={'canh-bao-anh-' + (i + 1)} name="alert-circle" size={18} color={K.amber} />
              )}
            </View>
          </Pressable>
        ))}
      </View>
      {active !== null && !!warnings[active] && (
        <Text style={{ color: K.amber }} accessibilityLiveRegion="polite">
          {shotName(mode, active)} · {warnings[active]}
        </Text>
      )}
      {pair !== null && (
        <>
          <PartPair mode={mode} index={pair} first={shots[pair]} second={shots[pair + 1]} />
          <View style={{ flexDirection: 'row', gap: space.s }}>
            {[pair, pair + 1].map((i) => (
              <Button
                key={i}
                style={{ flex: 1 }}
                variant="secondary"
                label={mode === 'planes' ? `Chụp lại ảnh ${i + 1}` : `Chụp lại phần ${i + 1}`}
                onPress={() => retake(shots[i].key)}
              />
            ))}
          </View>
          <Button variant="ghost" label="Thu gọn" onPress={() => setActive(null)} />
        </>
      )}
      <View
        testID="tong-quan-do-phu"
        onLayout={(e) => measureCoverage(e.nativeEvent.layout.height)}
        style={{ gap: space.s, borderTopWidth: 1, borderColor: K.border, paddingTop: space.m }}
      >
        <SectionTitle>{mode === 'planes' ? '2. Độ phủ của hai mặt' : '2. Độ phủ của 5 phần'}</SectionTitle>
        <Muted>
          {mode === 'planes'
            ? 'Kiểm tra bờ vết trên cả hai mặt và phần giáp nhau. Nếu còn thiếu, chụp lại ảnh đó hoặc ghi lý do.'
            : 'Kiểm tra hai đầu vết thương và vùng chung giữa các phần. Nếu còn thiếu, chụp lại phần đó hoặc ghi lý do.'}
        </Muted>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Độ phủ bộ ảnh"
          style={{ flexDirection: stacked ? 'column' : 'row', gap: space.s }}
        >
          {(['full', 'partial'] as const).map((status) => {
            const on = value?.status === status;
            const label = status === 'full' ? 'Đã phủ đủ' : 'Chưa phủ hết';
            return (
              <Pressable
                key={status}
                ref={status === (value?.status ?? 'full') ? choiceRef : undefined}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ checked: on }}
                onPress={() => {
                  if (!on) change({ captureIds, status, reason: '' });
                }}
                style={{
                  flex: stacked ? undefined : 1,
                  minHeight: 48,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: space.xs,
                  padding: space.s,
                  borderRadius: radius.s,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? K.primary : K.border,
                  backgroundColor: on ? K.primarySoft : K.card,
                }}
              >
                <Ionicons
                  name={on ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={on ? K.primary : K.textSoft}
                />
                <Text style={{ color: on ? K.primary : K.text, flexShrink: 1 }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        {value?.status === 'partial' && (
          <>
            <Field
              label="Lý do chưa phủ đủ"
              placeholder="Ví dụ không thể xoay chân"
              value={value.reason}
              onChangeText={(reason) => change({ ...value, reason })}
            />
            <Muted>Bộ 5 ảnh sẽ được ghi rõ là chưa phủ đủ vết thương.</Muted>
          </>
        )}
      </View>
    </View>
  );
}

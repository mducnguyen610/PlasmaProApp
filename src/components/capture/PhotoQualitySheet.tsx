import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { Sheet } from '@/components/base/Sheet';
import { Button, Choices, Muted, TextLink } from '@/components/base/ui';
import { QUALITY_REASONS } from '@/lib/images/imageLabel';
import { features } from '@/lib/variant';
import { radius, space } from '@/theme';

export type PhotoAnswer = { quality: 'pass' } | { quality: 'fail'; reason: string };

/**
 * Hỏi bác sĩ về ảnh đo ngay sau khi duyệt viền, trước khi gán vùng mô và điền phiếu. Nháp chưa có câu trả lời thì hỏi lúc lưu.
 * Không chọn sẵn và không suy ra từ kiểm tra tự động: chỉ ảnh bác sĩ trả lời Đạt mới lập được phác đồ.
 * Chưa đạt thì chọn một lý do (cùng danh sách với thẻ Nhãn ảnh) hoặc chụp lại.
 */
export function PhotoQualitySheet({
  uri,
  close,
  answer,
  retake,
}: {
  uri: string;
  close: () => void;
  answer: (value: PhotoAnswer) => void;
  retake: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const [reason, setReason] = useState('');
  return (
    <Sheet
      centered
      visible
      title={failed ? 'Ảnh chưa đạt vì sao?' : 'Ảnh đo có đạt chất lượng không?'}
      testID="hoi-anh-dat"
      onClose={close}
      footer={
        failed ? (
          <View style={{ gap: space.s }}>
            <Button
              label="Vẫn dùng ảnh này"
              disabled={!reason}
              reason="Chọn một lý do."
              onPress={() => answer({ quality: 'fail', reason })}
            />
            <Button label="Chụp lại ảnh đo" icon="camera-reverse-outline" variant="secondary" onPress={retake} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <View style={{ flex: 1 }}>
              <Button label="Chưa đạt" variant="secondary" onPress={() => setFailed(true)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Đạt" onPress={() => answer({ quality: 'pass' })} />
            </View>
          </View>
        )
      }
    >
      {failed ? (
        <>
          <Choices<string>
            value={reason}
            onChange={setReason}
            options={QUALITY_REASONS.map((r) => ({ value: r, label: r }))}
          />
          <TextLink label="Quay lại" onPress={() => setFailed(false)} />
        </>
      ) : (
        <>
          <Image
            source={{ uri }}
            style={{ width: '100%', height: 200, borderRadius: radius.m }}
            contentFit="contain"
            accessibilityLabel="Ảnh dùng để đo"
          />
          {features.plan && <Muted>Cần ảnh đạt để lập phác đồ trong ngày.</Muted>}
        </>
      )}
    </Sheet>
  );
}

import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/base/Text';
import { BottomActionBar, Button, Card, Header, Muted, Screen, WoundPhoto } from '@/components/base/ui';
import type { Patient, WoundImage } from '@/lib/types';
import type { WoundIdentity } from '@/lib/wound/woundIdentity';
import { C, space, T } from '@/theme';

/** Ảnh đã lưu của vết, hoặc đường dẫn ảnh trong bộ nháp. */
type GatePhoto = WoundImage | string;

function Photo({
  source,
  fit,
  size,
  onLoad,
  onError,
}: {
  source: GatePhoto;
  fit: 'contain' | 'cover';
  size: number;
  onLoad?: () => void;
  onError?: () => void;
}) {
  const style = {
    width: size,
    maxWidth: '100%',
    height: size,
    borderRadius: space.m,
    alignSelf: 'center',
    backgroundColor: C.surfaceMuted,
  } as const;
  return typeof source === 'string' ? (
    <Image source={{ uri: source }} contentFit={fit} style={style} onLoad={onLoad} onError={onError} />
  ) : (
    <WoundPhoto image={source} fit={fit} style={style} onLoad={onLoad} onError={onError} />
  );
}

/**
 * Chặn trước buồng chụp, khi camera và bộ đếm chưa khởi động:
 * - location: vết chưa có vị trí. Bộ ảnh nháp (nếu có) vẫn còn và mở lại được sau khi bổ sung vị trí.
 * - twins: vết khác của cùng hồ sơ trùng cả tên lẫn ngày bắt đầu. Có ảnh thì đối chiếu rồi đi tiếp, chưa có ảnh thì phải bổ sung mô tả.
 */
export function WoundGate({
  kind,
  patient,
  identity,
  photo,
  others,
  drafted = 0,
  onBack,
  onEdit,
  onConfirm,
}: {
  kind: 'location' | 'twins';
  patient?: Patient;
  identity: WoundIdentity;
  photo?: GatePhoto;
  others: { key: string; photo?: GatePhoto }[];
  drafted?: number;
  onBack: () => void;
  onEdit: () => void;
  onConfirm: () => void;
}) {
  const missing = kind === 'location';
  const compare = !missing && !!photo;
  const name = missing ? undefined : identity.name;
  // Chỉ xác nhận được khi ảnh đối chiếu của đúng vết đang chọn đã hiện. Đổi ảnh hoặc thử lại thì khóa lại.
  const [attempt, setAttempt] = useState(0);
  const key = `${typeof photo === 'string' ? photo : photo?.id} ${attempt}`;
  const [loaded, setLoaded] = useState<{ key: string; ok: boolean }>();
  const state = loaded?.key === key ? (loaded.ok ? 'ok' : 'error') : 'loading';
  return (
    <Screen
      header={
        <Header
          back
          title={missing ? 'Bổ sung vị trí' : 'Xác nhận vết'}
          onBack={onBack}
          identity={{ patient, location: name }}
        />
      }
      footer={
        compare ? (
          <BottomActionBar>
            <Button label="Bổ sung mô tả" variant="secondary" onPress={onEdit} />
            <Button label="Đúng vết này" icon="camera" onPress={onConfirm} disabled={state !== 'ok'} />
          </BottomActionBar>
        ) : (
          <Button label={missing ? 'Bổ sung vị trí' : 'Bổ sung mô tả'} icon="create-outline" onPress={onEdit} />
        )
      }
    >
      <Card testID={missing ? 'chan-thieu-vi-tri' : 'chan-trung-vet'} style={{ gap: space.m }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>
          {missing ? 'Vết thương chưa có vị trí' : 'Có vết khác cùng vị trí và ngày bắt đầu'}
        </Text>
        <Text style={{ color: C.textBody }}>
          {missing
            ? 'Bổ sung vị trí trước khi chụp để ảnh được gắn đúng vết.'
            : compare
              ? 'Đối chiếu ảnh gần nhất của vết đang chọn trước khi chụp.'
              : 'Vết đang chọn chưa có ảnh để đối chiếu. Bổ sung mô tả để phân biệt, ví dụ cách mắt cá 3 cm.'}
        </Text>
        {drafted > 0 && <Muted>{`Đã có ${drafted}/5 ảnh, ảnh vẫn được giữ.`}</Muted>}
      </Card>
      {compare && (
        <Card testID="anh-doi-chieu" style={{ gap: space.s }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>Vết đang chọn</Text>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={'Ảnh gần nhất của vết đang chọn, ' + identity.name}
          >
            <Photo
              key={key}
              source={photo}
              fit="contain"
              size={280}
              onLoad={() => setLoaded({ key, ok: true })}
              onError={() => setLoaded({ key, ok: false })}
            />
          </View>
          {state === 'error' && (
            <View testID="anh-doi-chieu-loi" accessibilityRole="alert" style={{ gap: space.s }}>
              <Text style={{ color: C.textBody }}>
                Chưa mở được ảnh đối chiếu. Thử tải lại hoặc bổ sung mô tả để phân biệt.
              </Text>
              <Button
                label="Thử tải lại ảnh"
                variant="secondary"
                icon="refresh-outline"
                onPress={() => setAttempt(attempt + 1)}
              />
            </View>
          )}
          {!!identity.mark && <Muted>{identity.mark}</Muted>}
        </Card>
      )}
      {!missing && others.some((x) => x.photo) && (
        <Card style={{ gap: space.s }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>Vết khác cùng vị trí</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {others.map(
              (x, i) =>
                x.photo && (
                  <View
                    key={x.key}
                    accessible
                    accessibilityRole="image"
                    accessibilityLabel={'Ảnh gần nhất của vết khác ' + (i + 1)}
                  >
                    <Photo source={x.photo} fit="cover" size={96} />
                  </View>
                ),
            )}
          </View>
        </Card>
      )}
      {!!patient && (
        <Button
          label="Xem hồ sơ"
          variant="ghost"
          icon="person-outline"
          onPress={() => router.push({ pathname: '/patients/[id]', params: { id: patient.id } })}
        />
      )}
    </Screen>
  );
}

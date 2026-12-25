import { Image } from 'expo-image';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Text } from '@/components/Text';
import { BottomActionBar, Button, Card, Header, Muted, Screen, WoundPhoto } from '@/components/ui';
import type { Patient, WoundImage } from '@/lib/types';
import type { WoundIdentity } from '@/lib/woundIdentity';
import { C, space, T } from '@/theme';

/** Ảnh đã lưu của vết, hoặc đường dẫn ảnh trong bộ nháp. */
type GatePhoto = WoundImage | string;

function Photo({ source, fit, size }: { source: GatePhoto; fit: 'contain' | 'cover'; size: number }) {
  const style = { width: size, maxWidth: '100%', height: size, borderRadius: space.m, alignSelf: 'center', backgroundColor: C.surfaceMuted } as const;
  return typeof source === 'string' ? <Image source={{ uri: source }} contentFit={fit} style={style} /> : <WoundPhoto image={source} fit={fit} style={style} />;
}

/**
 * Chặn trước buồng chụp, khi camera và bộ đếm chưa khởi động:
 * - location: vết chưa có vị trí. Bộ ảnh nháp (nếu có) vẫn còn và mở lại được sau khi bổ sung vị trí.
 * - twins: vết khác của cùng hồ sơ trùng cả tên lẫn ngày bắt đầu. Có ảnh thì đối chiếu rồi đi tiếp, chưa có ảnh thì phải bổ sung mô tả.
 */
export function WoundGate({ kind, patient, identity, photo, others, drafted = 0, onBack, onEdit, onConfirm }: {
  kind: 'location' | 'twins'; patient?: Patient; identity: WoundIdentity; photo?: GatePhoto; others: { key: string; photo?: GatePhoto }[]; drafted?: number;
  onBack: () => void; onEdit: () => void; onConfirm: () => void;
}) {
  const missing = kind === 'location';
  const compare = !missing && !!photo;
  const name = missing ? undefined : identity.name;
  return <Screen header={<Header back title={missing ? 'Bổ sung vị trí' : 'Xác nhận đúng vết'} onBack={onBack} identity={{ patient, location: name }} />}
    footer={compare ? <BottomActionBar>
      <Button label="Bổ sung mô tả" variant="secondary" onPress={onEdit} />
      <Button label="Đúng vết này" icon="camera" onPress={onConfirm} />
    </BottomActionBar> : <Button label={missing ? 'Bổ sung vị trí' : 'Bổ sung mô tả'} icon="create-outline" onPress={onEdit} />}>
    <Card testID={missing ? 'chan-thieu-vi-tri' : 'chan-trung-vet'} style={{ gap: space.m }}>
      <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>
        {missing ? 'Vết thương chưa có vị trí' : 'Có vết khác cùng vị trí và ngày bắt đầu'}</Text>
      <Text style={{ color: C.textBody }}>{missing ? 'Bổ sung vị trí trước khi chụp để ảnh được gắn đúng vết.'
        : compare ? 'Đối chiếu ảnh gần nhất của vết đang chọn trước khi chụp.'
        : 'Vết đang chọn chưa có ảnh để đối chiếu. Bổ sung mô tả để phân biệt, ví dụ cách mắt cá 3 cm.'}</Text>
      {drafted > 0 && <Muted>{`Bộ ảnh nháp ${drafted}/5 ảnh vẫn được giữ.`}</Muted>}
    </Card>
    {compare && <Card testID="anh-doi-chieu" style={{ gap: space.s }}>
      <Text style={{ color: C.text, fontWeight: '700' }}>Vết đang chọn</Text>
      <View accessible accessibilityRole="image" accessibilityLabel={'Ảnh gần nhất của vết đang chọn, ' + identity.name}><Photo source={photo} fit="contain" size={280} /></View>
      {!!identity.mark && <Muted>{identity.mark}</Muted>}
    </Card>}
    {!missing && others.some(x => x.photo) && <Card style={{ gap: space.s }}>
      <Text style={{ color: C.text, fontWeight: '700' }}>Vết khác cùng vị trí</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {others.map((x, i) => x.photo && <View key={x.key} accessible accessibilityRole="image" accessibilityLabel={'Ảnh gần nhất của vết khác ' + (i + 1)}><Photo source={x.photo} fit="cover" size={96} /></View>)}
      </View>
    </Card>}
    {!!patient && <Button label="Xem hồ sơ" variant="ghost" icon="person-outline" onPress={() => router.push({ pathname: '/patients/[id]', params: { id: patient.id } })} />}
  </Screen>;
}

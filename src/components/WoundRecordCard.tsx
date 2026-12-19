import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { fmtDate, WOUND_STATUS } from '@/lib/format';
import { DEMO_ASSETS } from '@/lib/seed';
import { useLookups, useStore } from '@/lib/store';
import type { Wound, WoundImage } from '@/lib/types';
import { visitMoment } from '@/lib/activityGroups';
import { woundVisits } from '@/lib/visits';
import { coverImage } from '@/lib/woundImages';
import { woundDisplayName } from '@/lib/woundLocation';
import { woundCareStatus } from '@/lib/woundStatus';
import { C, numeric, radius, doctorGroup, raised, space, T } from '@/theme';

function Thumbnail({ image }: { image?: WoundImage }) {
  const [failed, setFailed] = useState(false);
  const source = image?.uri ? { uri: image.uri } : image?.demoAsset ? DEMO_ASSETS[image.demoAsset] : null;
  return (
    <View testID="anh-dai-dien-vet" style={{ width: 76, height: 76, borderRadius: radius.m, overflow: 'hidden',
      backgroundColor: C.photoPlaceholder, alignItems: 'center', justifyContent: 'center' }}>
      {source && !failed
        ? <Image source={source} onError={() => setFailed(true)} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityIgnoresInvertColors />
        : <Ionicons testID="anh-thieu" name="image-outline" size={28} color={C.textSoft} />}
    </View>
  );
}

export function WoundRecordCard({ wound, today }: { wound: Wound; today: string }) {
  const { data, me } = useStore();
  const { imagesOf } = useLookups();
  const images = imagesOf(wound.id);
  const cover = coverImage(images, wound.id, data.visits);
  const latest = woundVisits(wound.id, images, data.evaluations, data.visits).at(-1);
  const doctor = me?.role === 'doctor';
  const date = doctor && latest ? visitMoment(latest, today) : latest ? `Khám ${fmtDate(latest.date)}` : 'Chưa có lần khám';
  const name = woundDisplayName(wound, data.wounds);
  const status = wound.status === 'closed' || wound.status === 'awaiting_closure'
    ? WOUND_STATUS[wound.status].label : woundCareStatus(wound, data.plans) === 'revisit' ? 'Cần tái khám' : null;
  return (
    <View testID={`the-vet-${wound.code}`} style={{ backgroundColor: C.card, ...(me?.role === 'doctor' ? doctorGroup : { borderRadius: radius.card, ...raised }) }}>
      <Pressable testID="dong-vet" accessibilityRole="button" accessibilityLabel={[wound.code, name, date, status].filter(Boolean).join(', ')}
        onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: wound.id } })}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: radius.card,
          backgroundColor: pressed ? C.primarySoft : C.card })}>
        <Thumbnail key={cover?.uri || cover?.id} image={cover} />
        <View style={{ flex: 1, gap: space.s }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.s }}>
            <Text style={{ color: C.primary, fontWeight: '700', fontSize: T.small }}>{wound.code}</Text>
            {doctor && latest && <Text testID="lan-kham-gan-nhat" style={[{ marginLeft: 'auto', color: C.textSoft, fontSize: T.caption }, numeric]}>{date}</Text>}
          </View>
          <Text style={{ color: C.text, fontWeight: me?.role === 'doctor' ? '500' : '700', fontSize: me?.role === 'doctor' ? T.body : T.titleM }}>{name}</Text>
          {(!doctor || !latest) && <Text testID="lan-kham-gan-nhat" style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{date}</Text>}
          {status && <Text style={{ color: C.textBody, fontWeight: '600', fontSize: T.small }}>{status}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.textSoft} />
      </Pressable>
    </View>
  );
}

import { Button } from '@/components/ui';
import { withAreaStatus } from '@/lib/areaLabel';
import { formatAreaDisplay } from '@/lib/naming';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { fmtDate, WOUND_STATUS } from '@/lib/format';
import { usePhotoSource } from '@/lib/photoFiles';
import { useLookups, useStore } from '@/lib/store';
import type { Wound, WoundImage } from '@/lib/types';
import { visitMoment } from '@/lib/activityGroups';
import { woundVisits } from '@/lib/visits';
import { coverImage } from '@/lib/woundImages';
import { woundDisplayName } from '@/lib/woundLocation';
import { doctorWoundName, hasWoundLocation } from '@/lib/woundIdentity';
import { woundCareStatus } from '@/lib/woundStatus';
import { C, numeric, radius, groupCard, space, T } from '@/theme';

function Thumbnail({ image }: { image?: WoundImage }) {
  const [failed, setFailed] = useState(false);
  const photo = usePhotoSource(image, true);
  const source = image?.uri || image?.demoAsset ? photo : null;
  return (
    <View testID="anh-dai-dien-vet" style={{ width: 76, height: 76, borderRadius: radius.m, overflow: 'hidden',
      backgroundColor: C.photoPlaceholder, alignItems: 'center', justifyContent: 'center' }}>
      {source && !failed
        ? <Image source={source} onError={() => setFailed(true)} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityIgnoresInvertColors />
        : <Ionicons testID="anh-thieu" name="image-outline" size={28} color={C.textSoft} />}
    </View>
  );
}

export function WoundRecordCard({ wound, today, canCapture, primary }: { wound: Wound; today: string; canCapture?: boolean; primary?: boolean }) {
  const { data, me, server } = useStore();
  const { imagesOf } = useLookups();
  const images = imagesOf(wound.id);
  const cover = coverImage(images, wound.id, data.visits);
  const draft = canCapture && data.captureDrafts?.filter(d => d.by === me?.id && d.woundId === wound.id && d.shots.length)
    .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];
  const ownFile = me?.role === 'patient';
  // Bệnh nhân chỉ thấy ngày của ảnh và nhận xét bác sĩ đã chia sẻ.
  const evaluations = ownFile ? data.evaluations.filter((e) => e.visibleToPatient) : data.evaluations;
  const latest = woundVisits(wound.id, images, evaluations, ownFile ? [] : data.visits).at(-1);
  const date = latest ? visitMoment(latest, today) : ownFile ? 'Chưa có ảnh hoặc nhận xét' : server ? `Theo dõi từ ${fmtDate(wound.startDate)}` : 'Chưa có ghi nhận';
  const doctor = me?.role === 'doctor';
  const name = doctor ? doctorWoundName(wound, data) : woundDisplayName(wound, data.wounds);
  const status = ownFile ? wound.status === 'active' ? null : WOUND_STATUS[wound.status].label : wound.status === 'closed' || wound.status === 'awaiting_closure'
    ? WOUND_STATUS[wound.status].label : woundCareStatus(wound, data.plans) === 'revisit' ? 'Cần tái khám' : null;
  return (
    <View testID={`the-vet-${wound.code}`} style={{ backgroundColor: C.card, ...groupCard }}>
      <Pressable testID="dong-vet" accessibilityRole="button" accessibilityLabel={[!doctor && wound.code, name, date, status].filter(Boolean).join(', ')}
        onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: wound.id } })}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: radius.card,
          backgroundColor: pressed ? C.primarySoft : C.card })}>
        <Thumbnail key={`${cover?.id}${cover?.uri}${cover?.thumbUri}`} image={cover} />
        <View style={{ flex: 1, gap: space.s }}>
          {!doctor && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.s }}>
            <Text style={{ color: C.primary, fontWeight: '700', fontSize: T.small }}>{wound.code}</Text>
            {latest && <Text testID="lan-kham-gan-nhat" style={[{ marginLeft: 'auto', color: C.textSoft, fontSize: T.caption }, numeric]}>{date}</Text>}
          </View>}
          <Text style={{ color: C.text, fontWeight: doctor ? '700' : '500', fontSize: T.body }}>{name}</Text>
          {doctor && latest && <Text style={{color:C.textBody,fontSize:T.small}}>
            {latest.areaCm2 != null ? withAreaStatus(formatAreaDisplay(latest.areaCm2), latest.areaMethod) : 'Chưa có số đo'}
            {draft ? ' · Bộ ảnh nháp' : latest.evaluationIds.length ? ' · Có phiếu' : ' · Chưa có phiếu'}
          </Text>}
          {(doctor || !latest) && <Text testID="lan-kham-gan-nhat" style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{date}</Text>}
          {status && <Text style={{ color: C.textBody, fontWeight: '600', fontSize: T.small }}>{status}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.textSoft} />
      </Pressable>
      {canCapture && <View style={{paddingHorizontal:space.m, paddingBottom:space.m}}>
        {doctor && !hasWoundLocation(wound)
          ? <Button icon="create-outline" variant={primary ? 'primary' : 'secondary'} label="Bổ sung vị trí"
            onPress={() => router.push({ pathname: '/wound-edit/[id]', params: { id: wound.id } })} />
          : <Button icon="camera-outline" variant={primary ? 'primary' : 'secondary'} label={draft ? 'Tiếp tục bộ ảnh' : 'Chụp vết thương này'}
            onPress={() => router.push({ pathname: '/guided-capture', params: draft ? draft.params : { woundId: wound.id } })} />}
      </View>}
    </View>
  );
}

import { MainCard, TextLink } from '@/components/base/ui';
import { withAreaStatus } from '@/lib/wound/areaLabel';
import { formatAreaDisplay } from '@/lib/naming';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/base/Text';
import { fmtDate, WOUND_STATUS } from '@/lib/format';
import { usePhotoSource } from '@/lib/images/photoFiles';
import { useLookups, useStore } from '@/lib/store';
import type { Wound, WoundImage } from '@/lib/types';
import { dayPast } from '@/lib/patient/patientDate';
import { visitMoment } from '@/lib/roles/activityGroups';
import { woundVisits } from '@/lib/wound/visits';
import { coverImage } from '@/lib/images/woundImages';
import { woundDisplayName } from '@/lib/wound/woundLocation';
import { doctorWoundName, hasWoundLocation } from '@/lib/wound/woundIdentity';
import { lastExams, woundCareStatus } from '@/lib/wound/woundStatus';
import { C, numeric, radius, groupCard, space, T } from '@/theme';

function Thumbnail({ image, wide }: { image?: WoundImage; wide?: boolean }) {
  const [failed, setFailed] = useState(false);
  const photo = usePhotoSource(image, !wide);
  const source = image?.uri || image?.demoAsset ? photo : null;
  return (
    <View
      testID="anh-dai-dien-vet"
      style={{
        ...(wide ? { width: '100%', height: 180 } : { width: 76, height: 76, borderRadius: radius.m }),
        overflow: 'hidden',
        backgroundColor: C.photoPlaceholder,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {source && !failed ? (
        <Image
          source={source}
          onError={() => setFailed(true)}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Ionicons testID="anh-thieu" name="image-outline" size={28} color={C.textSoft} />
      )}
    </View>
  );
}

export function WoundRecordCard({
  wound,
  today,
  canCapture,
  flat,
  main,
}: {
  wound: Wound;
  today: string;
  canCapture?: boolean;
  /** Trong mục đã kết thúc theo dõi: nằm trên nền. */ flat?: boolean;
  /** Vết duy nhất đang theo dõi là khối chính của hồ sơ: ảnh hết chiều ngang (DESIGN_SYSTEM.md 1.10). */ main?: boolean;
}) {
  const { data, me, server } = useStore();
  const { imagesOf } = useLookups();
  const images = imagesOf(wound.id);
  const cover = coverImage(images, wound.id, data.visits);
  const draft =
    canCapture &&
    data.captureDrafts
      ?.filter((d) => d.by === me?.id && d.woundId === wound.id && d.shots.length)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const ownFile = me?.role === 'patient';
  // Bệnh nhân chỉ thấy ngày của ảnh và nhận xét bác sĩ đã chia sẻ.
  const evaluations = ownFile ? data.evaluations.filter((e) => e.visibleToPatient) : data.evaluations;
  const latest = woundVisits(wound.id, images, evaluations, ownFile ? [] : data.visits).at(-1);
  const date = latest
    ? ownFile
      ? `Khám gần nhất ${dayPast(latest.date, today)}`
      : visitMoment(latest, today)
    : ownFile
      ? 'Chưa có ảnh hoặc nhận xét'
      : server
        ? `Theo dõi từ ${fmtDate(wound.startDate)}`
        : 'Chưa có lần khám';
  const doctor = me?.role === 'doctor';
  const name = doctor ? doctorWoundName(wound, data) : woundDisplayName(wound, data.wounds);
  const status = ownFile
    ? wound.status === 'active'
      ? null
      : WOUND_STATUS[wound.status].label
    : wound.status === 'closed' || wound.status === 'awaiting_closure'
      ? WOUND_STATUS[wound.status].label
      : woundCareStatus(wound, data.plans, lastExams(data)) === 'revisit'
        ? 'Cần tái khám'
        : null;
  const hero = !!main && !!(cover?.uri || cover?.demoAsset);
  const open = () => router.push({ pathname: '/wounds/[id]', params: { id: wound.id } });
  const text = (
    <View style={{ flex: hero ? 1 : undefined, flexShrink: 1, flexGrow: 1, gap: space.s }}>
      <Text style={{ color: C.text, fontWeight: '700', fontSize: hero ? T.titleM : T.body }}>{name}</Text>
      {doctor && latest && (
        <Text style={{ color: C.textBody, fontSize: hero ? T.body : T.small }}>
          {latest.areaCm2 != null
            ? withAreaStatus(formatAreaDisplay(latest.areaCm2), latest.areaMethod)
            : 'Chưa có số đo'}
          {latest.evaluationIds.length ? '' : ' · Thiếu phiếu'}
        </Text>
      )}
      <Text testID="lan-kham-gan-nhat" style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>
        {date}
      </Text>
      {draft && (
        <Text
          testID="chua-hoan-tat"
          style={{ color: C.amber, fontWeight: '600', fontSize: T.small }}
        >{`Chưa hoàn tất, đã có ${draft.shots.length}/5 ảnh`}</Text>
      )}
      {status && <Text style={{ color: C.textBody, fontWeight: '600', fontSize: T.small }}>{status}</Text>}
    </View>
  );
  const locate = canCapture && !hasWoundLocation(wound) && (
    <View style={{ paddingHorizontal: space.m, paddingBottom: space.s, alignItems: 'flex-start' }}>
      <TextLink
        label="Bổ sung vị trí"
        onPress={() => router.push({ pathname: '/wound-edit/[id]', params: { id: wound.id } })}
      />
    </View>
  );
  if (hero)
    return (
      <View testID={`the-vet-${wound.code}`}>
        <MainCard>
          <Pressable
            testID="dong-vet"
            accessibilityRole="button"
            accessibilityLabel={[name, date, status].filter(Boolean).join(', ')}
            onPress={open}
            style={({ pressed }) => ({ margin: -space.l, opacity: pressed ? 0.85 : 1 })}
          >
            <Thumbnail key={`${cover?.id}${cover?.uri}${cover?.thumbUri}`} image={cover} wide />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.l }}>
              {text}
              <Ionicons name="chevron-forward" size={20} color={C.textSoft} />
            </View>
          </Pressable>
          {locate}
        </MainCard>
      </View>
    );
  return (
    <View
      testID={`the-vet-${wound.code}`}
      style={flat ? { borderBottomWidth: 1, borderBottomColor: C.divider } : { backgroundColor: C.card, ...groupCard }}
    >
      <Pressable
        testID="dong-vet"
        accessibilityRole="button"
        accessibilityLabel={[name, date, status].filter(Boolean).join(', ')}
        onPress={open}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.m,
          paddingVertical: space.m,
          paddingHorizontal: flat ? 0 : space.m,
          borderRadius: radius.card,
          backgroundColor: pressed ? C.primarySoft : C.card,
        })}
      >
        <Thumbnail key={`${cover?.id}${cover?.uri}${cover?.thumbUri}`} image={cover} />
        {text}
        <Ionicons name="chevron-forward" size={20} color={C.textSoft} />
      </Pressable>
      {locate}
    </View>
  );
}

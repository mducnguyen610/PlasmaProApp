import { isStampMethod, withAreaStatus } from '@/lib/areaLabel';
import { imageCode } from '@/lib/format';
import { methodOfArea } from '@/lib/visits';
import { doctorWoundName } from '@/lib/woundIdentity';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { View } from 'react-native';

import { FullWoundPhoto, PhotoGallery } from '@/components/PhotoGallery';
import { Text } from '@/components/Text';
import { NoAccess, useCanView } from '@/components/Guard';
import { photoDay } from '@/components/history';
import { Button, Card, Chip, Header, Screen } from '@/components/ui';
import { confirmedArea, missingMeasure } from '@/lib/assessmentMeasurement';
import { DATA_STATUS_LABEL, dataStatus } from '@/lib/captureRecord';
import { setImages } from '@/lib/captureSet';
import { formatAreaDisplay } from '@/lib/naming';
import { patientTitle } from '@/lib/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, T } from '@/theme';

export default function PhotoViewer() {
  const { woundId, imageId, album, full, overlay } = useLocalSearchParams<{ full?: string; overlay?: string; album?: string; woundId: string; imageId: string }>();
  const { me, data } = useStore();
  const { wound, patient, imagesOf } = useLookups();
  const navAt = useRef(false);
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canView = useCanView(p);
  const images = w ? imagesOf(w.id).filter(x => x.patientId === w.patientId) : [];
  // Chỉ nhận ảnh thuộc đúng vết trong đường dẫn.
  const im = images.find((i) => i.id === imageId);
  if (!w || !p || (canView && !im)) return <NoAccess notFound />;
  if (!canView || !im) return <NoAccess />;

  // Bệnh nhân xem ảnh ngay trong hồ sơ vết thương, thẻ Ảnh.
  if (me?.role === 'patient') return <Redirect href={{ pathname: '/wounds/[id]', params: { id: w.id, the: 'anh', anh: im.id } }} />;
  const doctor = me?.role === 'doctor';
  const title = doctor ? patientTitle(p) + ' · ' + doctorWoundName(w, data) : w.code;
  const visit = data.visits?.find(v => v.patientId === p.id && v.id === im.visitId);
  const set = doctor && im.captureSetId ? data.captureSets?.find(x => x.id === im.captureSetId && x.patientId === p.id &&
    x.woundId === w.id && x.visitId === im.visitId && x.imageIds.includes(im.id)) : undefined;
  const replaced = set?.status === 'replaced';
  if (album === '1' && doctor && im.captureSetId && !set) return <NoAccess notFound />;
  // Album mở theo bộ, lịch sử có thể duyệt các lần chụp của cùng vết.
  const inSet = album === '1' && !!set;
  const members = inSet ? setImages({ images }, set).map(x => x.image).filter(x => x.captureSetId === set.id && x.visitId === set.visitId)
    : images.sort((a, b) => a.captureDate.localeCompare(b.captureDate) || a.id.localeCompare(b.id));
  if (!members.some(x => x.id === im.id)) return <NoAccess notFound />;
  if (full === '1' && doctor) {
    const role = im.setRole === 'supporting' ? 'Ảnh bổ sung' : im.setRole === 'representative' ? 'Ảnh đại diện' : '';
    return <FullWoundPhoto image={im} overlay={overlay === '1'} swipe={step => {
      const next = members[members.findIndex(i => i.id === im.id) + step];
      if (next) router.setParams({ imageId: next.id });
    }} close={() => router.canGoBack() ? router.back() : router.setParams({ full: '0' })}
      title={[title, photoDay(im), visit?.code, role, replaced && 'Bộ đã thay thế', im.status === 'excluded' && 'Không sử dụng'].filter(Boolean).join(' · ')} />;
  }

  const supporting = inSet ? im.id !== set.representativeImageId : im.setRole === 'supporting';
  const area = confirmedArea(im).value;
  const status = doctor && !inSet ? dataStatus(data, im) : undefined;
  const detail = () => {
    if (navAt.current) return;
    navAt.current = true;
    setTimeout(() => { navAt.current = false; }, 1000);
    router.push({ pathname: '/images/[id]', params: { id: im.id } });
  };
  return <Screen header={<Header help={doctor ? 'album' : undefined} back title="Xem ảnh" />}
    footer={!doctor ? undefined : inSet && supporting
      ? <Button variant="secondary" label="Về ảnh đại diện" icon="star-outline" disabled={!members.some(i => i.id === set.representativeImageId)}
          onPress={() => router.setParams({ imageId: set.representativeImageId })} />
      : <Button label="Xem chi tiết" icon="document-text-outline" onPress={detail} />}>
    <PhotoGallery images={members} selected={im} context="album" title={title} replaced={replaced}
      select={id => { if (id !== im.id) router.setParams({ imageId: id }); }}
      representative={inSet ? set.representativeImageId : undefined} withLabels={doctor} />
    <Card testID="thong-tin-xem-truoc" style={{ gap: 8 }}>
      <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{[title, visit?.code].filter(Boolean).join(' · ')}</Text>
      <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{photoDay(im)} · {imageCode(im.id)}</Text>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <Chip label={supporting || area === null ? missingMeasure(im) : doctor && isStampMethod(methodOfArea(im)) ? withAreaStatus(formatAreaDisplay(area), methodOfArea(im)) : 'Bác sĩ đo ' + formatAreaDisplay(area)}
          tone={supporting ? 'gray' : area === null || (doctor && isStampMethod(methodOfArea(im))) ? 'amber' : 'green'} />
        {replaced && <Chip label="Bộ ảnh đã được thay thế" tone="gray" />}
        {im.status === 'excluded' && <Chip label="Không sử dụng" tone="gray" />}
      </View>
      {status && <View testID="dieu-kien-xuat-xem" style={{ gap: 8, alignItems: 'flex-start' }}>
        <Chip label={DATA_STATUS_LABEL[status]} tone={status === 'eligible' ? 'green' : status === 'excluded' ? 'gray' : 'amber'} />
        {status === 'awaiting_label' && <Button label="Gán nhãn" icon="pricetags-outline" variant="secondary"
          onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id, nhan: '1' } })} />}
      </View>}
    </Card>
  </Screen>;
}

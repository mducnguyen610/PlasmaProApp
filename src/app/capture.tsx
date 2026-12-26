import { canScanPatient } from '@/lib/barcodeVault';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, Muted, Screen, SectionTitle, TextLink, WoundPhoto } from '@/components/ui';
import { coverImage } from '@/lib/woundImages';
import { fmtDate } from '@/lib/format';
import { patientTitle, patientTraits } from '@/lib/patientIdentity';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { hasWoundLocation, startText, woundIdentity } from '@/lib/woundIdentity';
import { woundShortName } from '@/lib/woundLocation';
import { C, doctorOption, T, radius } from '@/theme';

/**
 * "Chụp ảnh mới" (15/12/2026, chọn vị trí trước khi chụp): một màn chung cho mọi đường vào chụp ảnh của bác sĩ.
 * 1. Bệnh nhân: chỉ hồ sơ bác sĩ đang phụ trách, chưa lưu trữ; ?bn= (từ Hồ sơ bệnh nhân hoặc "Chụp vết thương khác") chọn sẵn, không tìm lại.
 *    Quét barcode để mở hoặc tạo hồ sơ trước khi chọn vết thương.
 * 2. Vết thương: chọn vết đang theo dõi (luồng B: mở camera, không chọn lại vị trí) hoặc "Thêm vết thương mới" (luồng A: chọn vị trí rồi mở camera).
 * Không chọn sẵn vết khi có từ 2 vết, để tránh chụp nhầm.
 */
export default function PickCaptureTarget() {
  const { bn } = useLocalSearchParams<{ bn?: string }>();
  const { data, me } = useStore();
  const { imagesOf } = useLookups();
  const [wid, setWid] = useState('');
  if (me?.role !== 'doctor') return <NoAccess />;
  const chosen = data.patients.find(p => p.id === bn && p.doctorId === me.id && !p.archivedAt);
  if (!chosen) return <Redirect href={canScanPatient ? '/patients/new?from=capture' : '/doctor/patients'} />;
  const wounds = data.wounds.filter(w => w.patientId === chosen.id && w.status !== 'closed');
  const woundId = wounds.some(w => w.id === wid) ? wid : wounds.length === 1 ? wounds[0].id : '';
  const chosenWound = wounds.find(w => w.id === woundId);
  const needsLocation = !!chosenWound && !hasWoundLocation(chosenWound);
  const clash = wounds.some(w => woundIdentity(w, data).mark);
  const missingLocation = wounds.some(w => !hasWoundLocation(w));
  const openCamera = () => router.push({ pathname: '/guided-capture', params: { woundId } });
  // Sửa vị trí xong thì quay lại đúng màn này, vết vẫn đang được chọn.
  const addLocation = () => router.push({ pathname: '/wound-edit/[id]', params: { id: woundId } });
  const addNew = () => router.push({ pathname: '/wound-new/[patientId]', params: { patientId: chosen.id, chup: '1' } });
  return (
    <Screen header={<Header help="select" back title="Chụp ảnh mới" />}
      footer={wounds.length ? needsLocation ? <Button label="Bổ sung vị trí" icon="create-outline" onPress={addLocation} />
        : <Button label="Chụp vết thương này" icon="camera" disabled={!woundId} reason="Chọn vết thương, hoặc thêm vết thương mới."
          onPress={openCamera} /> : undefined}>
      <SectionTitle>1. Bệnh nhân</SectionTitle>
      <Card testID="bn-da-chon" style={{ borderColor: C.primary, borderWidth: 1.5, paddingVertical: 10 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 }}>
          <Ionicons name="checkmark-circle" size={22} color={C.primary} />
          <Text style={{ flexGrow: 1, flexShrink: 1, fontWeight: '700', color: C.text }}>{patientTitle(chosen)}</Text>
          {canScanPatient
            ? <TextLink label="Quét mã khác" accessibilityLabel="Quét mã bệnh nhân khác" onPress={() => router.push('/patients/new?from=capture')} />
            : <TextLink label="Đổi bệnh nhân" onPress={() => router.navigate('/doctor/patients')} />}
        </View>
        <Muted>{[patientTraits(chosen, todayIso()), `${wounds.length} vết thương đang theo dõi`].filter(Boolean).join(' · ')}</Muted>
      </Card>
      <SectionTitle>2. Vết thương</SectionTitle>
      {(clash || missingLocation) && <Card>
        {clash && <Muted>Nhiều vết cùng vị trí. Kiểm tra ngày bắt đầu và ảnh trước khi chọn.</Muted>}
        {missingLocation && <Muted>Có vết chưa ghi vị trí. Bổ sung vị trí trước khi chụp vết đó.</Muted>}
        <TextLink label="Xem lại hồ sơ" onPress={() => router.push({ pathname: '/patients/[id]', params: { id: chosen.id } })} />
      </Card>}
      {wounds.length === 0 ? <Muted>Hồ sơ chưa có vết thương đang theo dõi.</Muted> : (
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {wounds.map((w) => {
            const on = w.id === woundId;
            const last = coverImage(imagesOf(w.id), w.id, data.visits);
            const name = woundShortName(w);
            const start = woundIdentity(w, data).mark ? startText(w) : '';
            const latest = last ? 'Khám gần nhất ' + fmtDate(last.captureDate) : 'Chưa có ảnh';
            return <Pressable key={w.id} testID={`vet-${w.code}`} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={start ? [name, start, latest].join(', ') : name}
              onPress={() => setWid(w.id)}
              style={({ pressed }) => ({ borderRadius: radius.card, padding: 12, backgroundColor: on ? C.primarySoft : C.card, ...(on ? { borderWidth: 2, borderColor: C.primary } : doctorOption), opacity: pressed ? 0.85 : 1 })}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                {last ? <WoundPhoto image={last} style={{ width: 64, height: 64, borderRadius: radius.m }} />
                  : <View style={{ width: 64, height: 64, borderRadius: radius.m, backgroundColor: C.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="image-outline" size={24} color={C.textSoft} /></View>}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: C.text, fontWeight: '700', fontSize: T.cardTitle }}>{name}</Text>
                  {start ? <Muted>{start}</Muted> : null}
                  <Muted>{latest}</Muted>
                </View>
                {on ? <Ionicons name="checkmark-circle" size={22} color={C.primary} /> : null}
              </View>
            </Pressable>;
          })}
        </View>
      )}
      <Pressable testID="them-vet-moi" accessibilityRole="button" accessibilityLabel="Thêm vết thương mới" onPress={addNew}
        style={({ pressed }) => ({ minHeight: 56, borderRadius: radius.card, borderWidth: 1.5, borderColor: C.primary, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: pressed ? C.primarySoft : C.card })}>
        <Ionicons name="add" size={22} color={C.primary} />
        <Text style={{ color: C.primary, fontWeight: '700', fontSize: T.cardTitle }}>Thêm vết thương mới</Text>
      </Pressable>
    </Screen>
  );
}

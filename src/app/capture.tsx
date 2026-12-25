import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, Muted, Screen, Notice, SectionTitle, TextLink, WoundPhoto } from '@/components/ui';
import { coverImage } from '@/lib/woundImages';
import { fmtDate } from '@/lib/format';
import { patientTitle } from '@/lib/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import { sameNameWounds, woundShortName } from '@/lib/woundLocation';
import { C, doctorOption, T } from '@/theme';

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
  if (!chosen) return <Redirect href="/patients/new?from=capture" />;
  const wounds = data.wounds.filter(w => w.patientId === chosen.id && w.status !== 'closed');
  const woundId = wounds.some(w => w.id === wid) ? wid : wounds.length === 1 ? wounds[0].id : '';
  // 25/12/2026: vết trùng tên thì thêm ngày bắt đầu theo dõi và lối mở hồ sơ để đối chiếu.
  const sameName = sameNameWounds(wounds);
  const facts = wounds.map((w) => {
    const last = coverImage(imagesOf(w.id), w.id, data.visits);
    const seen = last ? `Ghi nhận gần nhất ${fmtDate(last.captureDate)}` : 'Chưa có ảnh';
    const started = sameName.has(w.id) && w.startDate ? `Bắt đầu theo dõi ${fmtDate(w.startDate)}` : '';
    return { w, last, name: woundShortName(w), lines: started ? [started, seen] : [seen] };
  });
  const openCamera = () => router.push({ pathname: '/guided-capture', params: { woundId } });
  const addNew = () => router.push({ pathname: '/wound-new/[patientId]', params: { patientId: chosen.id, chup: '1' } });
  return (
    <Screen header={<Header help="select" back title="Chụp ảnh mới" />}
      footer={wounds.length ? <Button label="Chụp vết thương này" icon="camera" disabled={!woundId} reason="Chọn vết thương, hoặc thêm vết thương mới."
        onPress={openCamera} /> : undefined}>
      <SectionTitle>1. Bệnh nhân</SectionTitle>
      <Card testID="bn-da-chon" style={{ borderColor: C.primary, borderWidth: 1.5, paddingVertical: 10 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 }}>
          <Ionicons name="checkmark-circle" size={22} color={C.primary} />
          <Text style={{ flexGrow: 1, flexShrink: 1, fontWeight: '700', color: C.text }}>{patientTitle(chosen) !== chosen.code ? `${patientTitle(chosen)} · ${chosen.code}` : chosen.code}</Text>
          <TextLink label="Quét mã khác" accessibilityLabel="Quét mã bệnh nhân khác" onPress={() => router.push('/patients/new?from=capture')} />
        </View>
        <Muted>{`${wounds.length} vết thương đang theo dõi`}</Muted>
      </Card>
      <SectionTitle>2. Vết thương</SectionTitle>
      {sameName.size ? <Notice icon="copy-outline">Có vết thương trùng tên. Đối chiếu ngày và ảnh trước khi chụp.</Notice> : null}
      {wounds.length === 0 ? <Muted>Hồ sơ chưa có vết thương đang theo dõi.</Muted> : (
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {facts.map(({ w, last, name, lines }) => {
            const on = w.id === woundId;
            // Trùng cả ngày lẫn trạng thái ảnh, không có ảnh để nhìn: nói rõ là chưa đủ thông tin.
            const unclear = !last && sameName.has(w.id) && facts.some((x) => x.w.id !== w.id && !x.last && x.name === name && x.lines.join() === lines.join());
            const shown = unclear ? [...lines, 'Chưa đủ thông tin để phân biệt'] : lines;
            return <Fragment key={w.id}><Pressable testID={`vet-${w.code}`} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={sameName.has(w.id) ? [name, ...shown].join(', ') : name}
              onPress={() => setWid(w.id)}
              style={({ pressed }) => ({ borderRadius: 16, padding: 12, backgroundColor: on ? C.primarySoft : C.card, ...(on ? { borderWidth: 2, borderColor: C.primary } : doctorOption), opacity: pressed ? 0.85 : 1 })}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                {last ? <WoundPhoto image={last} style={{ width: 64, height: 64, borderRadius: 12 }} />
                  : <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: C.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="image-outline" size={24} color={C.textSoft} /></View>}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: C.text, fontWeight: '700', fontSize: T.cardTitle }}>{name}</Text>
                  {shown.map((line) => <Muted key={line}>{line}</Muted>)}
                </View>
                {on ? <Ionicons name="checkmark-circle" size={22} color={C.primary} /> : null}
              </View>
            </Pressable>
            {on && sameName.has(w.id) ? <TextLink label="Mở hồ sơ vết để đối chiếu" onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: w.id } })} /> : null}
            </Fragment>;
          })}
        </View>
      )}
      <Pressable testID="them-vet-moi" accessibilityRole="button" accessibilityLabel="Thêm vết thương mới" onPress={addNew}
        style={({ pressed }) => ({ minHeight: 56, borderRadius: 16, borderWidth: 1.5, borderColor: C.primary, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: pressed ? C.primarySoft : C.card })}>
        <Ionicons name="add" size={22} color={C.primary} />
        <Text style={{ color: C.primary, fontWeight: '700', fontSize: T.cardTitle }}>Thêm vết thương mới</Text>
      </Pressable>
    </Screen>
  );
}

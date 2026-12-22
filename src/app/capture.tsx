import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, ListCard, Muted, Screen, SearchField, SectionTitle, TextLink, WoundPhoto } from '@/components/ui';
import { coverImage } from '@/lib/woundImages';
import { fmtDate } from '@/lib/format';
import { matchesCode, patientTitle } from '@/lib/patientIdentity';
import { visitWoundImage } from '@/lib/captureRecord';
import { confirmRetake, retakeLabel } from '@/lib/retake';
import { useLookups, useStore } from '@/lib/store';
import { woundDisplayName } from '@/lib/woundLocation';
import { C, doctorOption, T } from '@/theme';

/**
 * "Chụp ảnh mới" (15/12/2026, chọn vị trí trước khi chụp): một màn chung cho mọi đường vào chụp ảnh của bác sĩ.
 * 1. Bệnh nhân: chỉ hồ sơ bác sĩ đang phụ trách, chưa lưu trữ; ?bn= (từ Hồ sơ bệnh nhân hoặc "Chụp vết thương khác") chọn sẵn, không tìm lại.
 *    Quét barcode để mở hoặc tạo hồ sơ trước khi chọn vết thương.
 * 2. Vết thương: chọn vết đang theo dõi (luồng B: mở camera, không chọn lại vị trí) hoặc "Thêm vết thương mới" (luồng A: chọn vị trí rồi mở camera).
 * ?visitId=: giữ lần khám đang mở khi chụp tiếp vết khác trong cùng lần khám.
 * Không chọn sẵn vết khi có từ 2 vết, để tránh chụp nhầm.
 */
export default function PickCaptureTarget() {
  const { bn, visitId } = useLocalSearchParams<{ bn?: string; visitId?: string }>();
  const { data, me } = useStore();
  const { imagesOf } = useLookups();
  const patients = data.patients.filter((p) => p.doctorId === me?.id && !p.archivedAt);
  const [pid, setPid] = useState(bn && patients.some((p) => p.id === bn) ? bn : '');
  const [wid, setWid] = useState('');
  const [q, setQ] = useState('');
  if (me?.role !== 'doctor') return <NoAccess />;
  const found = patients.filter((x) => matchesCode(x, q));
  const wounds = pid ? data.wounds.filter((w) => w.patientId === pid && w.status !== 'closed') : [];
  const woundId = wounds.some((w) => w.id === wid) ? wid : wounds.length === 1 ? wounds[0].id : '';
  const chosen = patients.find((x) => x.id === pid);
  const visit = visitId && (data.visits ?? []).find((v) => v.id === visitId && v.patientId === pid);
  const keepVisit = visit ? { visitId: visit.id } : {};
  const target = visit ? visitWoundImage(data.images, woundId, visit.id) : undefined;
  const openCamera = () => router.push({ pathname: '/guided-capture', params: { woundId, ...keepVisit, ...(target ? { thay: target.id } : {}) } });
  const addNew = () => router.push({ pathname: '/wound-new/[patientId]', params: { patientId: pid, chup: '1', ...keepVisit } });
  return (
    <Screen header={<Header help="select" back title="Chụp ảnh mới" />}
      footer={pid && wounds.length ? <Button label={target ? retakeLabel(target) : 'Chụp vết thương này'} icon="camera" disabled={!woundId} reason="Chọn vết thương, hoặc thêm vết thương mới."
        onPress={() => target && visit ? confirmRetake(target, wounds.find(x => x.id === woundId)!.code, visit.code, openCamera) : openCamera()} /> : undefined}>
      <SectionTitle>1. Bệnh nhân</SectionTitle>
      {chosen ? (
        <Card testID="bn-da-chon" style={{ borderColor: C.primary, borderWidth: 1.5, paddingVertical: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Ionicons name="checkmark-circle" size={22} color={C.primary} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700', color: C.text }}>{patientTitle(chosen) !== chosen.code ? `${patientTitle(chosen)} · ${chosen.code}` : chosen.code}</Text>
              <Muted>{visit ? `Lần khám ${visit.code} đang mở` : `${wounds.length} vết thương đang theo dõi`}</Muted>
            </View>
            <TextLink label="Đổi" accessibilityLabel="Đổi bệnh nhân" onPress={() => { setPid(''); setWid(''); }} />
          </View>
        </Card>
      ) : <>
        <Button label="Quét mã bệnh nhân" icon="barcode-outline" onPress={() => router.push({ pathname: '/patients/new', params: { from: 'capture' } })} />
        <SearchField label="Tìm bệnh nhân theo mã" value={q} onChangeText={setQ} placeholder="Ví dụ BN001 hoặc BN-010" />
        <View accessibilityRole="radiogroup">
          <ListCard>
            {found.map((x) => {
              const n = data.wounds.filter((w) => w.patientId === x.id && w.status !== 'closed').length;
              return <Pressable key={x.id} accessibilityRole="radio" accessibilityState={{ checked: false, selected: false }} accessibilityLabel={x.code}
                onPress={() => { setPid(x.id); setWid(''); }}
                style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}>
                <Ionicons name="radio-button-off" size={22} color={C.textSoft} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontWeight: '700', color: C.text }}>{x.code}</Text>
                  <Muted>{`${n} vết thương đang theo dõi`}</Muted>
                </View>
              </Pressable>;
            })}
          </ListCard>
        </View>
        {found.length === 0 && <Muted>{patients.length ? 'Không có hồ sơ phù hợp.' : 'Chưa có hồ sơ được phân công.'}</Muted>}
      </>}
      {pid ? <>
        <SectionTitle>2. Vết thương</SectionTitle>
        {wounds.length === 0 ? <Muted>Hồ sơ chưa có vết thương đang theo dõi.</Muted> : (
          <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
            {wounds.map((w) => {
              const on = w.id === woundId;
              const last = coverImage(imagesOf(w.id), w.id, data.visits);
              const name = woundDisplayName(w, data.wounds);
              return <Pressable key={w.id} testID={`vet-${w.code}`} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${w.code}, ${name}`}
                onPress={() => setWid(w.id)}
                style={({ pressed }) => ({ borderRadius: 16, padding: 12, backgroundColor: on ? C.primarySoft : C.card, ...(on ? { borderWidth: 2, borderColor: C.primary } : doctorOption), opacity: pressed ? 0.85 : 1 })}>
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  {last ? <WoundPhoto image={last} style={{ width: 64, height: 64, borderRadius: 12 }} />
                    : <View style={{ width: 64, height: 64, borderRadius: 12, backgroundColor: C.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="image-outline" size={24} color={C.textSoft} /></View>}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: C.text, fontWeight: '700', fontSize: T.cardTitle }}>{name}</Text>
                    <Text style={{ color: C.textBody }}>{w.code}</Text>
                    <Muted>{last ? `Ghi nhận gần nhất ${fmtDate(last.captureDate)}` : 'Chưa có ảnh'}</Muted>
                  </View>
                  {on ? <Ionicons name="checkmark-circle" size={22} color={C.primary} /> : null}
                </View>
              </Pressable>;
            })}
          </View>
        )}
        <Pressable testID="them-vet-moi" accessibilityRole="button" accessibilityLabel="Thêm vết thương mới" onPress={addNew}
          style={({ pressed }) => ({ minHeight: 56, borderRadius: 16, borderWidth: 1.5, borderColor: C.primary, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: pressed ? C.primarySoft : C.card })}>
          <Ionicons name="add" size={22} color={C.primary} />
          <Text style={{ color: C.primary, fontWeight: '700', fontSize: T.cardTitle }}>Thêm vết thương mới</Text>
        </Pressable>
      </> : null}
    </Screen>
  );
}

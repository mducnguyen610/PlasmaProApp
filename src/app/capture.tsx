import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { FLOW_B_STEPS, FlowProgress } from '@/components/capture/FlowProgress';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, ListCard, Muted, Screen, SearchField, SectionTitle, WoundPhoto } from '@/components/ui';
import { VERIFICATION_LABEL } from '@/lib/captureRecord';
import { causeText, labelOf, SEVERITY_LEVELS } from '@/lib/clinicalCatalog';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { matchesCode } from '@/lib/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import { C, T } from '@/theme';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, luồng B, bước B1, B2): chọn bệnh nhân theo mã (chỉ hồ sơ bác sĩ đang phụ trách, chưa lưu trữ),
 * rồi chọn đúng woundId. Mỗi vết hiện mã, vị trí, nguyên nhân, ngày bắt đầu, ảnh gần nhất, diện tích gần nhất, đánh giá gần nhất.
 * Không chọn sẵn khi có từ 2 hồ sơ hoặc 2 vết, để tránh chụp nhầm. Vết thương mới đi theo luồng A.
 */
export default function PickExistingWound() {
  const { data, me } = useStore();
  const { imagesOf } = useLookups();
  const patients = data.patients.filter((p) => p.doctorId === me?.id && !p.archivedAt);
  const [pid, setPid] = useState(patients.length === 1 ? patients[0].id : '');
  const [wid, setWid] = useState('');
  const [q, setQ] = useState('');
  if (me?.role !== 'doctor') return <NoAccess />;
  const found = patients.filter((x) => matchesCode(x, q));
  const wounds = pid ? data.wounds.filter((w) => w.patientId === pid && w.status !== 'closed') : [];
  const woundId = wounds.some((w) => w.id === wid) ? wid : wounds.length === 1 ? wounds[0].id : '';
  const chosen = patients.find((x) => x.id === pid);
  const step = !pid ? 0 : 1;
  return (
    <Screen header={<Header back title="Theo dõi vết thương cũ" />}
      footer={<Button label="Tiếp: chụp ảnh" icon="camera" disabled={!woundId} reason={pid ? 'Chọn vết thương trước.' : 'Chọn bệnh nhân và vết thương trước.'}
        onPress={() => router.push({ pathname: '/guided-capture', params: { woundId } })} />}>
      <FlowProgress steps={FLOW_B_STEPS} current={step} flow="B" />
      <SectionTitle right={chosen ? <Text style={{ color: C.primary, fontWeight: '700', fontSize: T.small }}>{chosen.code}</Text> : null}>1. Bệnh nhân</SectionTitle>
      <SearchField label="Tìm bệnh nhân theo mã" value={q} onChangeText={setQ} placeholder="Ví dụ BN001 hoặc BN-010" />
      <View accessibilityRole="radiogroup">
        <ListCard>
          {found.map((x) => {
            const on = x.id === pid;
            const n = data.wounds.filter((w) => w.patientId === x.id && w.status !== 'closed').length;
            return <Pressable key={x.id} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={x.code}
              onPress={() => { setPid(x.id); setWid(''); }}
              style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? C.primary : C.textSoft} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '700', color: C.text }}>{x.code}</Text>
                <Muted>{`${n} vết thương đang theo dõi`}</Muted>
              </View>
            </Pressable>;
          })}
        </ListCard>
      </View>
      {found.length === 0 && <Muted>{patients.length ? 'Không có hồ sơ phù hợp.' : 'Chưa có hồ sơ được phân công.'}</Muted>}
      <SectionTitle>2. Vết thương</SectionTitle>
      {!pid ? <Muted>Chọn bệnh nhân trước.</Muted> : wounds.length === 0 ? <Muted>Hồ sơ chưa có vết thương đang theo dõi. Dùng luồng “Vết thương mới”.</Muted> : (
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {wounds.map((w) => {
            const on = w.id === woundId;
            const imgs = imagesOf(w.id);
            const last = imgs.at(-1);
            const lastArea = [...imgs].reverse().find((i) => (i.verification?.referenceAreaCm2 ?? i.areaCm2) !== null);
            const ev = data.evaluations.filter((e) => e.woundId === w.id).sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date))[0];
            const sev = ev?.labels ? labelOf(SEVERITY_LEVELS, ev.labels.severity) : ev?.severity ? labelOf(SEVERITY_LEVELS, ev.severity) : null;
            return <Card key={w.id} onPress={() => setWid(w.id)} accessibilityLabel={`${w.code}, ${w.location}`} testID={`vet-${w.code}`}
              style={on ? { borderColor: C.primary, borderWidth: 2 } : undefined}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? C.primary : C.textSoft} />
                {last ? <WoundPhoto image={last} style={{ width: 72, height: 56, borderRadius: 8 }} /> : null}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: C.text, fontWeight: '700' }}>{`${w.code} · ${w.location}`}</Text>
                  <Muted>{`Nguyên nhân: ${causeText(w.cause)}`}</Muted>
                  <Muted>{`Bắt đầu ${fmtDate(w.startDate)} · Ảnh gần nhất ${last ? fmtDate(last.captureDate) : 'chưa có'}`}</Muted>
                  <Muted>{`Diện tích gần nhất: ${lastArea ? formatAreaDisplay((lastArea.verification?.referenceAreaCm2 ?? lastArea.areaCm2)!) + ' (bác sĩ đo)' : 'chưa có'}`}</Muted>
                  <Muted>{`Đánh giá gần nhất: ${ev ? `${fmtDate(ev.date)}${sev ? ` · ${sev}` : ''}` : 'chưa có'}${last?.verification ? ` · Kiểm chứng: ${VERIFICATION_LABEL[last.verification.status]}` : ''}`}</Muted>
                </View>
              </View>
            </Card>;
          })}
        </View>
      )}
    </Screen>
  );
}

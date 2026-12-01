import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button, Card, Disclosure, Empty, Header, ListCard, LinkRow, Muted, Screen, SearchField } from '@/components/ui';
import { FOLLOW_UP_PLANS, labelOf, PROGRESS_LEVELS, SEVERITY_LEVELS } from '@/lib/clinicalCatalog';
import { fmtDate, TREND } from '@/lib/format';
import { matchesCode } from '@/lib/patientIdentity';
import { useStore } from '@/lib/store';
import { C, T } from '@/theme';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 12.3): Đánh giá. Lịch sử đánh giá theo vết thương, tạo đánh giá mới (biểu mẫu chọn cố định),
 * mở một đánh giá để xem nhãn, ảnh tham chiếu và tiến triển theo thời gian. Danh sách ảnh nằm ở màn Hình ảnh, không lặp ở đây.
 */
export default function DoctorEvaluations() {
  const { data, me } = useStore();
  const [q, setQ] = useState('');
  const mine = data.patients.filter((p) => p.doctorId === me?.id && !p.archivedAt).filter((p) => matchesCode(p, q));
  const ids = new Set(mine.map((p) => p.id));
  const wounds = data.wounds.filter((w) => ids.has(w.patientId));
  const list = data.evaluations
    .filter((e) => wounds.some((w) => w.id === e.woundId))
    .sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date));
  const codeOf = (woundId: string) => {
    const w = data.wounds.find((x) => x.id === woundId);
    return `${data.patients.find((p) => p.id === w?.patientId)?.code ?? ''} · ${w?.code ?? ''}`;
  };
  return (
    <Screen header={<Header home="/doctor" title="Đánh giá" subtitle={`${list.length} lần đánh giá`} />}>
      <SearchField label="Lọc theo mã bệnh nhân" value={q} onChangeText={setQ} placeholder="Ví dụ BN001" />
      <Card style={{ paddingVertical: 4 }}>
        <Disclosure title="Đánh giá mới" icon="add-circle-outline" summary="Chọn vết thương cần đánh giá">
          <View style={{ gap: 6, paddingBottom: 10 }} testID="chon-vet-danh-gia">
            {wounds.filter((w) => w.status !== 'closed').map((w) => (
              <Button key={w.id} variant="secondary" icon="clipboard-outline" label={`${codeOf(w.id)} · ${w.location}`}
                onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id } })} />
            ))}
            {wounds.length === 0 ? <Muted>Không có vết thương phù hợp.</Muted> : null}
          </View>
        </Disclosure>
      </Card>
      {list.length === 0 ? <Card><Empty icon="clipboard-outline" text="Chưa có đánh giá phù hợp." /></Card> : (
        <ListCard>
          {list.map((e) => {
            const sev = e.labels ? labelOf(SEVERITY_LEVELS, e.labels.severity) : e.severity ? labelOf(SEVERITY_LEVELS, e.severity) : 'Chưa phân loại';
            const prog = e.labels ? labelOf(PROGRESS_LEVELS, e.labels.progress) : TREND[e.trend].label;
            const follow = e.labels ? ` · ${labelOf(FOLLOW_UP_PLANS, e.labels.followUp)}` : '';
            return <LinkRow key={e.id} testID={`danh-gia-${e.id}`} icon={e.labels ? 'clipboard-outline' : 'document-text-outline'} tone={e.labels ? 'blue' : 'gray'}
              title={`${codeOf(e.woundId)} · ${fmtDate(e.date)}`}
              sub={`${sev} · ${prog}${follow}${e.imageId ? ` · ảnh ${e.imageId}` : ''}${e.labels ? '' : ' · đánh giá cũ'}`}
              onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })} />;
          })}
        </ListCard>
      )}
      <Pressable accessibilityRole="link" onPress={() => router.navigate('/doctor/images')}>
        <Text style={{ color: C.primary, fontSize: T.small, fontWeight: '600' }}>Xem ảnh ở màn Hình ảnh</Text>
      </Pressable>
    </Screen>
  );
}

import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, Choices, Disclosure, Empty, Header, Muted, Screen, SearchField, WoundPhoto } from '@/components/ui';
import { fmtDateTime } from '@/lib/format';
import { imageRow, inRange, type RangeKey } from '@/lib/imageRows';
import { formatAreaDisplay } from '@/lib/naming';
import { matchesCode } from '@/lib/patientIdentity';
import { todayIso, useStore } from '@/lib/store';
import { C, T } from '@/theme';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 12.2): Hình ảnh. Mỗi ảnh: thời điểm chụp, mã bệnh nhân, mã vết thương, kết quả nhận diện,
 * diện tích AI/AR, diện tích tham chiếu, trạng thái kiểm chứng. Lọc theo hồ sơ (mã), vết thương và thời gian. Không lặp nội dung màn Đánh giá.
 */
export default function DoctorImages() {
  const { data, me } = useStore();
  const [q, setQ] = useState('');
  const [wf, setWf] = useState('all');
  const [range, setRange] = useState<RangeKey>('all');
  const mine = data.patients.filter((p) => p.doctorId === me?.id && !p.archivedAt);
  const matched = mine.filter((p) => matchesCode(p, q));
  const single = q.trim() && matched.length === 1 ? matched[0] : undefined;
  const woundOpts = single ? data.wounds.filter((w) => w.patientId === single.id) : [];
  const today = todayIso();
  const rows = data.images
    .filter((im) => matched.some((p) => p.id === im.patientId))
    .filter((im) => wf === 'all' || !single || im.woundId === wf)
    .map((im) => ({ im, row: imageRow(im, data.patients, data.wounds, formatAreaDisplay) }))
    .filter(({ row }) => inRange(row, range, today))
    .sort((a, b) => b.row.capturedAt.localeCompare(a.row.capturedAt) || b.im.id.localeCompare(a.im.id));
  return (
    <Screen header={<Header home="/doctor" title="Hình ảnh" subtitle={`${rows.length} ảnh`} />}>
      <SearchField label="Lọc theo mã bệnh nhân" value={q} onChangeText={(v) => { setQ(v); setWf('all'); }} placeholder="Ví dụ BN001" />
      <Card style={{ paddingVertical: 4 }}>
        <Disclosure title="Bộ lọc" icon="funnel-outline" summary={`${range === 'all' ? 'Mọi thời gian' : `${range} ngày`}${single && wf !== 'all' ? ` · ${woundOpts.find((w) => w.id === wf)?.code}` : ''}`}>
          <View style={{ gap: 10, paddingBottom: 10 }}>
            <Choices<RangeKey> value={range} onChange={setRange} options={[{ value: 'all', label: 'Mọi thời gian' }, { value: '7', label: '7 ngày' }, { value: '30', label: '30 ngày' }, { value: '90', label: '90 ngày' }]} />
            {single ? <Choices value={wf} onChange={setWf} options={[{ value: 'all', label: 'Mọi vết thương' }, ...woundOpts.map((w) => ({ value: w.id, label: w.code }))]} />
              : <Muted>Nhập đúng một mã bệnh nhân để lọc theo vết thương.</Muted>}
          </View>
        </Disclosure>
      </Card>
      {rows.length === 0 ? <Card><Empty icon="images-outline" text="Không có ảnh phù hợp bộ lọc." /></Card> : null}
      <View style={{ gap: 10 }} testID="danh-sach-anh">
        {rows.map(({ im, row }) => (
          <Pressable key={im.id} testID={`anh-${im.id}`} accessibilityRole="button" accessibilityLabel={`Ảnh ${im.id}, ${row.patientCode} ${row.woundCode}`}
            onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })}
            style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 12, borderRadius: 16, backgroundColor: pressed ? C.primarySoft : C.card, borderWidth: 1, borderColor: C.border })}>
            <WoundPhoto image={im} style={{ width: 84, height: 84, borderRadius: 10 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: C.text, fontWeight: '700' }}>{`${row.patientCode} · ${row.woundCode} · ${im.id}`}</Text>
              <Text style={{ color: C.textSoft, fontSize: T.small }}>{`${row.capturedAt.length > 10 ? fmtDateTime(row.capturedAt) : row.capturedAt.split('-').reverse().join('/')} · ${row.source}`}</Text>
              <Text style={{ color: C.textBody, fontSize: T.small }}>{`Nhận diện: ${row.detection}`}</Text>
              <Text style={{ color: C.textBody, fontSize: T.small }}>{`AI/AR: ${row.aiAreaText} · Tham chiếu: ${row.referenceArea !== null ? formatAreaDisplay(row.referenceArea) : 'chưa đo'}`}</Text>
              <Text style={{ color: row.verification === 'Chưa kiểm chứng' ? C.amber : C.textBody, fontSize: T.small, fontWeight: '600' }}>{`Kiểm chứng: ${row.verification}`}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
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
import { C, numeric, T } from '@/theme';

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
  const evaluated = (imageId: string) => data.evaluations.some((e) => e.imageId === imageId);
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
          <Pressable key={im.id} testID={`anh-${im.id}`} accessibilityRole="button" accessibilityLabel={`Ảnh ${im.id}, ${row.patientCode} ${row.woundCode}, ${row.referenceArea !== null ? formatAreaDisplay(row.referenceArea) : 'chưa đo'}, ${row.verification}${evaluated(im.id) ? '' : ', chưa đánh giá'}`}
            onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: pressed ? C.primarySoft : C.card, borderWidth: 1, borderColor: C.border })}>
            <WoundPhoto image={im} style={{ width: 64, height: 64, borderRadius: 8 }} />
            {/* 02/12/2026 (tối ưu 22 màn, màn 14): bốn dòng ngắn: mã (bệnh nhân, vết, ảnh); thời điểm; nhận diện và số AI/AR (chữ mờ, cấp 3);
                số tham chiếu bác sĩ và trạng thái. AI/AR và tham chiếu tách dòng, không gộp. Ba trạng thái ghi bằng chữ: chưa đo, chưa kiểm chứng, chưa đánh giá. */}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`${row.patientCode} · ${row.woundCode}`}</Text>
              <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${im.id} · ${row.capturedAt.length > 10 ? fmtDateTime(row.capturedAt) : row.capturedAt.split('-').reverse().join('/')}`}</Text>
              <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`Nhận diện: ${row.detection === 'Không có dữ liệu nhận diện' ? 'chưa có' : row.detection.toLowerCase()} · AI/AR: ${row.aiAreaText.toLowerCase()}`}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 }}>
                <Text style={[{ color: row.referenceArea !== null ? C.text : C.amber, fontSize: T.small, fontWeight: '700' }, numeric]}>{row.referenceArea !== null ? `Tham chiếu ${formatAreaDisplay(row.referenceArea)}` : 'Chưa đo tham chiếu'}</Text>
                <Text style={{ color: row.verification === 'Chưa kiểm chứng' ? C.amber : C.textBody, fontSize: T.small, fontWeight: '600' }}>{`Kiểm chứng: ${row.verification === 'Chưa kiểm chứng' ? 'chưa' : row.verification.toLowerCase()}`}</Text>
                {!evaluated(im.id) ? <Text style={{ color: C.amber, fontSize: T.small, fontWeight: '600' }}>Chưa đánh giá</Text> : null}
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

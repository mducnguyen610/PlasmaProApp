import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, Chip, Choices, Disclosure, Empty, Header, Muted, Screen, SearchField, SectionTitle, WoundPhoto } from '@/components/ui';
import { DATA_STATUS_LABEL, dataStatus, datasetCounts, type DataStatus } from '@/lib/captureRecord';
import { CAUSE_GROUPS, causeText, type CauseGroupCode } from '@/lib/clinicalCatalog';
import { fmtDate } from '@/lib/format';
import { inRange, type RangeKey } from '@/lib/imageRows';
import { matchesCode } from '@/lib/patientIdentity';
import { todayIso, useStore } from '@/lib/store';
import { C, T } from '@/theme';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 12.4): Dữ liệu. Số liệu tổng hợp và bộ lọc theo mã bệnh nhân, mã vết thương, nhóm nguyên nhân,
 * ngày chụp, trạng thái dữ liệu (captureRecord.dataStatus, tiêu chí đề xuất). Chỉ ảnh của hồ sơ bác sĩ đang phụ trách.
 * Không có nút xuất ở đây: quyền xuất giữ nguyên như trước (tài khoản có quyền nghiên cứu, màn Dữ liệu của quản trị); không tự xuất.
 */
export default function DoctorData() {
  const { data, me } = useStore();
  const [q, setQ] = useState('');
  const [wf, setWf] = useState('all');
  const [cause, setCause] = useState<CauseGroupCode | 'all' | 'none'>('all');
  const [range, setRange] = useState<RangeKey>('all');
  const [status, setStatus] = useState<DataStatus | 'all'>('all');
  const mine = data.patients.filter((p) => p.doctorId === me?.id && !p.archivedAt);
  const all = data.images.filter((im) => mine.some((p) => p.id === im.patientId));
  const counts = datasetCounts(data, all);
  const matched = mine.filter((p) => matchesCode(p, q));
  const single = q.trim() && matched.length === 1 ? matched[0] : undefined;
  const woundOpts = single ? data.wounds.filter((w) => w.patientId === single.id) : [];
  const today = todayIso();
  const shown = all
    .filter((im) => matched.some((p) => p.id === im.patientId))
    .filter((im) => wf === 'all' || !single || im.woundId === wf)
    .filter((im) => {
      if (cause === 'all') return true;
      const w = data.wounds.find((x) => x.id === im.woundId);
      return cause === 'none' ? !w?.cause : w?.cause?.group === cause;
    })
    .filter((im) => inRange({ capturedAt: im.capture?.capturedAt ?? im.captureDate }, range, today))
    .filter((im) => status === 'all' || dataStatus(data, im) === status)
    .sort((a, b) => b.captureDate.localeCompare(a.captureDate) || b.id.localeCompare(a.id));
  const stat = (label: string, n: number, testID: string) => (
    <View testID={testID} style={{ flexGrow: 1, flexBasis: '30%', minWidth: 100, padding: 12, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, gap: 4 }}>
      <Text style={{ color: C.text, fontSize: 24, fontWeight: '700' }}>{String(n)}</Text>
      <Text style={{ color: C.textSoft, fontSize: T.small }}>{label}</Text>
    </View>
  );
  return (
    <Screen header={<Header home="/doctor" title="Dữ liệu" />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }} testID="so-lieu">
        {stat('Tổng số ảnh', counts.total, 'so-tong')}
        {stat('Có diện tích tham chiếu', counts.withReference, 'so-tham-chieu')}
        {stat('Có đánh giá lâm sàng', counts.withEvaluation, 'so-danh-gia')}
        {stat('Đánh giá chưa đầy đủ', counts.incomplete, 'so-chua-du')}
        {stat('Đã loại', counts.excluded, 'so-loai')}
        {stat('Đủ điều kiện nghiên cứu', counts.eligible, 'so-du-dieu-kien')}
      </View>
      <Muted>Tiêu chí “đủ điều kiện” là đề xuất của bản demo: có đánh giá theo danh mục, đã kiểm chứng, ảnh qua điều kiện chụp, bệnh nhân đồng ý nghiên cứu, ảnh không bị loại.</Muted>
      <SearchField label="Lọc theo mã bệnh nhân" value={q} onChangeText={(v) => { setQ(v); setWf('all'); }} placeholder="Ví dụ BN001" />
      <Card style={{ paddingVertical: 4 }}>
        <Disclosure title="Bộ lọc" icon="funnel-outline" summary={`${shown.length} ảnh khớp`}>
          <View style={{ gap: 10, paddingBottom: 10 }}>
            {single ? <Choices value={wf} onChange={setWf} options={[{ value: 'all', label: 'Mọi vết thương' }, ...woundOpts.map((w) => ({ value: w.id, label: w.code }))]} /> : <Muted>Nhập đúng một mã bệnh nhân để lọc theo mã vết thương.</Muted>}
            <Text style={{ color: C.textSoft, fontSize: T.caption, fontWeight: '600' }}>Nhóm nguyên nhân</Text>
            <Choices value={cause} onChange={setCause} options={[{ value: 'all' as const, label: 'Tất cả' }, ...CAUSE_GROUPS.map((g) => ({ value: g.code, label: g.label })), { value: 'none' as const, label: 'Chưa ghi nguyên nhân' }]} />
            <Text style={{ color: C.textSoft, fontSize: T.caption, fontWeight: '600' }}>Ngày chụp</Text>
            <Choices<RangeKey> value={range} onChange={setRange} options={[{ value: 'all', label: 'Mọi ngày' }, { value: '7', label: '7 ngày' }, { value: '30', label: '30 ngày' }, { value: '90', label: '90 ngày' }]} />
            <Text style={{ color: C.textSoft, fontSize: T.caption, fontWeight: '600' }}>Trạng thái dữ liệu</Text>
            <Choices value={status} onChange={setStatus} options={[{ value: 'all' as const, label: 'Tất cả' }, ...(Object.keys(DATA_STATUS_LABEL) as DataStatus[]).map((k) => ({ value: k, label: DATA_STATUS_LABEL[k] }))]} />
          </View>
        </Disclosure>
      </Card>
      <SectionTitle>{`Ảnh (${shown.length})`}</SectionTitle>
      {shown.length === 0 ? <Card><Empty icon="server-outline" text="Không có ảnh phù hợp bộ lọc." /></Card> : null}
      <View style={{ gap: 8 }} testID="danh-sach-du-lieu">
        {shown.map((im) => {
          const st = dataStatus(data, im);
          const w = data.wounds.find((x) => x.id === im.woundId);
          return <Pressable key={im.id} accessibilityRole="button" accessibilityLabel={`${im.id}, ${DATA_STATUS_LABEL[st]}`} onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })}
            style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 10, borderRadius: 14, backgroundColor: pressed ? C.primarySoft : C.card, borderWidth: 1, borderColor: C.border })}>
            <WoundPhoto image={im} style={{ width: 56, height: 56, borderRadius: 8 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: C.text, fontWeight: '700' }}>{`${data.patients.find((p) => p.id === im.patientId)?.code} · ${w?.code} · ${im.id}`}</Text>
              <Text style={{ color: C.textSoft, fontSize: T.small }}>{`${fmtDate(im.captureDate)} · ${causeText(w?.cause)}`}</Text>
              <View style={{ flexDirection: 'row', marginTop: 2 }}><Chip label={DATA_STATUS_LABEL[st]} tone={st === 'eligible' ? 'green' : st === 'excluded' ? 'gray' : 'amber'} /></View>
            </View>
          </Pressable>;
        })}
      </View>
      <Card>
        <SectionTitle>Xuất dữ liệu</SectionTitle>
        <Muted>{`Màn này không xuất dữ liệu. Quyền xuất giữ như trước: chỉ tài khoản được quản trị cấp quyền nghiên cứu, ở màn Dữ liệu của quản trị. Quyền của tài khoản này: ${me?.researchAccess ? 'được cấp' : 'chưa cấp'}.`}</Muted>
      </Card>
    </Screen>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, Chip, Choices, Disclosure, Divider, Empty, Header, Muted, Screen, SearchField, WoundPhoto } from '@/components/ui';
import { DATA_STATUS_LABEL, dataStatus, datasetCounts, type DataStatus } from '@/lib/captureRecord';
import { CAUSE_GROUPS, causeText, type CauseGroupCode } from '@/lib/clinicalCatalog';
import { fmtDate } from '@/lib/format';
import { inRange, type RangeKey } from '@/lib/imageRows';
import { matchesCode } from '@/lib/patientIdentity';
import { todayIso, useStore } from '@/lib/store';
import { C, numeric, T } from '@/theme';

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
  // 02/12/2026 (tối ưu 22 màn, màn 18): sáu số liệu trong một khối lưới 3 × 2 (không còn sáu thẻ viền riêng); số cần xử lý tô màu cảnh báo.
  // Tiêu chí "đủ điều kiện" thu vào mục "Tiêu chí" (mặc định đóng). Số liệu, tiêu chí và danh sách đầy đủ giữ nguyên.
  const stat = (label: string, n: number, testID: string, tone?: 'amber' | 'green') => (
    <View testID={testID} accessible accessibilityLabel={`${label}: ${n}`} style={{ flexGrow: 1, flexBasis: '30%', minWidth: 96, paddingVertical: 8, gap: 2 }}>
      <Text style={[{ color: tone === 'amber' && n > 0 ? C.amber : tone === 'green' && n > 0 ? C.green : C.text, fontSize: 24, lineHeight: 30, fontWeight: '700' }, numeric]}>{String(n)}</Text>
      <Text style={{ color: C.textSoft, fontSize: T.small, lineHeight: 19 }}>{label}</Text>
    </View>
  );
  return (
    <Screen header={<Header home="/doctor" title="Dữ liệu" subtitle={`${counts.total} ảnh · ${counts.eligible} đủ điều kiện`} />}>
      <Card style={{ paddingVertical: 8, gap: 0 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 }} testID="so-lieu">
          {stat('Tổng số ảnh', counts.total, 'so-tong')}
          {stat('Có diện tích tham chiếu', counts.withReference, 'so-tham-chieu')}
          {stat('Có đánh giá lâm sàng', counts.withEvaluation, 'so-danh-gia')}
          {stat('Đánh giá chưa đầy đủ', counts.incomplete, 'so-chua-du', 'amber')}
          {stat('Đã loại', counts.excluded, 'so-loai')}
          {stat('Đủ điều kiện nghiên cứu', counts.eligible, 'so-du-dieu-kien', 'green')}
        </View>
        <Divider />
        <Disclosure icon="information-circle-outline" title="Tiêu chí đủ điều kiện" summary="Đề xuất của bản demo">
          <Muted style={{ paddingBottom: 8 }}>Có đánh giá theo danh mục, đã kiểm chứng, ảnh qua điều kiện chụp, bệnh nhân đồng ý nghiên cứu, ảnh không bị loại.</Muted>
        </Disclosure>
      </Card>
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
      <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>{`${shown.length} ảnh${status === 'all' ? ', mọi trạng thái' : `, ${DATA_STATUS_LABEL[status].toLowerCase()}`}`}</Text>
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
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <Ionicons name="lock-closed-outline" size={16} color={C.textSoft} style={{ marginTop: 3 }} />
        <Muted style={{ flex: 1 }}>{`Xuất dữ liệu chỉ ở màn Dữ liệu của quản trị, với tài khoản được cấp quyền nghiên cứu. Tài khoản này: ${me?.researchAccess ? 'được cấp' : 'chưa cấp'}.`}</Muted>
      </View>
    </Screen>
  );
}

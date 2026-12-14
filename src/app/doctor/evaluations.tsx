import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Disclosure, Empty, Header, HeaderButton, ListCard, LinkRow, Muted, Screen, SearchField } from '@/components/ui';
import { criteriaSummary } from '@/lib/criteriaAssessment';
import { evaluationBadge, labelOf, PROGRESS_LEVELS } from '@/lib/clinicalCatalog';
import { customSummary } from '@/lib/deptTemplate';
import { fmtDate, TREND } from '@/lib/format';
import { matchesCode } from '@/lib/patientIdentity';
import { useStore } from '@/lib/store';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 12.3): Đánh giá. Lịch sử đánh giá theo vết thương, tạo đánh giá mới (biểu mẫu chọn cố định),
 * mở một đánh giá để xem nhãn, ảnh tham chiếu và tiến triển theo thời gian. Danh sách ảnh nằm ở màn Hình ảnh, không lặp ở đây.
 */
export default function DoctorEvaluations() {
  const { data, me } = useStore();
  const [q, setQ] = useState('');
  const [pickOpen, setPickOpen] = useState(false);
  // 14/12/2026: bỏ bước chọn thang. "Thêm đánh giá mới" chọn vết thương rồi mở phiếu 6 bước theo danh mục chung.
  const openWound = (woundId: string) => router.push({ pathname: '/evaluate/[woundId]', params: { woundId } });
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
    // 02/12/2026 (tối ưu 22 màn, màn 16): "Đánh giá mới" là nút ở thanh tiêu đề (hành động chính); bấm mở danh sách chọn vết ngay dưới ô tìm.
    // Mỗi dòng: bệnh nhân · vết · ngày, rồi kết luận (mức độ · tiến triển). Hướng theo dõi, ảnh gắn xem ở chi tiết đánh giá.
    <Screen header={<Header home="/doctor" title="Đánh giá" subtitle={`${list.length} lần đánh giá`}
      right={<HeaderButton icon={pickOpen ? 'close' : 'add'} label="Đánh giá mới" onPress={() => setPickOpen(!pickOpen)} />} />}>
      <SearchField label="Lọc theo mã bệnh nhân" value={q} onChangeText={setQ} placeholder="Ví dụ BN-001" />
      <Card testID="them-danh-gia-moi" style={{ paddingVertical: 4 }}>
        <Disclosure title="Thêm đánh giá mới" summary="Chọn vết thương · danh mục chung" icon="add-circle-outline" open={pickOpen} onToggle={setPickOpen}>
          {(
            <View style={{ gap: 6, paddingBottom: 10 }} testID="chon-vet-danh-gia">
              {wounds.filter((w) => w.status !== 'closed').map((w) => (
                <Button key={w.id} variant="secondary" icon="clipboard-outline" label={`${codeOf(w.id)} · ${w.location}`}
                  onPress={() => openWound(w.id)} />
              ))}
              {wounds.length === 0 ? <Muted>Không có vết thương phù hợp.</Muted> : null}
            </View>
          )}
        </Disclosure>
      </Card>
      {list.length === 0 ? <Card><Empty icon="clipboard-outline" text="Chưa có đánh giá phù hợp." /></Card> : (
        <ListCard>
          {list.map((e) => {
            if (e.criteria) {
              return <LinkRow key={e.id} testID={`danh-gia-${e.id}`} icon="clipboard-outline" tone="blue"
                title={`${codeOf(e.woundId)} · ${fmtDate(e.date)}`} sub={criteriaSummary(e.criteria)}
                onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })} />;
            }
            if (e.custom) {
              return <LinkRow key={e.id} testID={`danh-gia-${e.id}`} icon="list-outline" tone="blue"
                title={`${codeOf(e.woundId)} · ${fmtDate(e.date)}`} sub={customSummary(e.custom)}
                onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })} />;
            }
            const sev = evaluationBadge(e.labels, e.severity);
            const prog = e.labels ? labelOf(PROGRESS_LEVELS, e.labels.progress) : TREND[e.trend].label;
            return <LinkRow key={e.id} testID={`danh-gia-${e.id}`} icon={e.labels ? 'clipboard-outline' : 'document-text-outline'} tone={e.labels ? 'blue' : 'gray'}
              title={`${codeOf(e.woundId)} · ${fmtDate(e.date)}`}
              sub={`${sev} · ${prog}${e.labels?.pwat ? '' : ' · Danh mục cũ'}`}
              onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })} />;
          })}
        </ListCard>
      )}
    </Screen>
  );
}

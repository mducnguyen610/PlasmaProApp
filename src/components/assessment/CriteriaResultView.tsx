/**
 * 14/12/2026: đọc một phiếu theo danh mục chung đã lưu. Tên và lựa chọn lấy theo đúng phiên bản danh mục của phiếu
 * (và tên lưu cùng kết quả), nên danh mục đổi sau đó không làm đổi nghĩa phiếu cũ. Mỗi dòng ghi giá trị, nguồn, trạng thái.
 */
import { View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, InfoRow, Muted } from '@/components/ui';
import { FOLLOW_UP_PLANS, SYMPTOM_SOURCES } from '@/lib/clinicalCatalog';
import { resultText, savedGroups, SOURCE_LABEL, type CriteriaAssessment } from '@/lib/criteriaAssessment';
import { fmtDate } from '@/lib/format';
import type { AppData } from '@/lib/types';
import { C, numeric, T } from '@/theme';

export function CriteriaResultView({ data, a, confirmer }: { data: Pick<AppData, 'criteriaCatalogs'>; a: CriteriaAssessment; confirmer: string }) {
  const groups = savedGroups(data, a);
  return <View testID="ket-qua-danh-muc" style={{ gap: 10 }}>
    <Card style={{ gap: 4 }}>
      <Text style={{ color: C.text, fontWeight: '700' }}>{`Danh mục chung · phiên bản ${a.catalogVersion}`}</Text>
      <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`Xác nhận: ${confirmer}`}</Text>
      {a.tissueCoverage !== null ? <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`Vùng mô đã gán lúc lưu: ${String(a.tissueCoverage).replace('.', ',')}% diện tích vết${a.tissueVersion ? ` (phiên bản vùng mô ${a.tissueVersion})` : ''}`}</Text> : null}
    </Card>
    {groups.map(({ group, rows }, gi) => <Card key={group.code} testID={`nhom-ket-qua-${gi + 1}`} style={{ gap: 0, paddingVertical: 6 }}>
      <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.label, paddingVertical: 6 }}>{`${gi + 1}. ${group.title}`}</Text>
      {rows.map(({ r, c }) => <View key={r.criterionId} style={{ flexDirection: 'row', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.divider }}>
        <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>{c?.name ?? r.name}</Text>
        <View style={{ flex: 1.3 }}>
          <Text style={[{ color: C.text, fontWeight: '600', fontSize: T.small }, numeric]}>{resultText(r, c)}</Text>
          {r.source && (r.status === 'assessed' || r.status === 'no_sign') ? <Text style={{ color: C.textBody, fontSize: T.caption }}>{SOURCE_LABEL[r.source]}</Text> : null}
        </View>
      </View>)}
      {!rows.length ? <Muted>Không có tiêu chí.</Muted> : null}
    </Card>)}
    <Card style={{ gap: 0 }}>
      <InfoRow label="Nguồn triệu chứng" value={a.symptomSource ? SYMPTOM_SOURCES.find((s) => s.code === a.symptomSource)?.label ?? a.symptomSource : 'Không ghi'} />
      <InfoRow label="Hướng theo dõi" value={FOLLOW_UP_PLANS.find((f) => f.code === a.followUp)?.label ?? a.followUp} />
      <InfoRow label="Ngày tái đánh giá" value={a.reviewDate === 'undetermined' ? 'Chưa xác định' : fmtDate(a.reviewDate)} />
      <InfoRow label="Bệnh nhân xem" value={a.visibleToPatient ? 'Có' : 'Không'} />
    </Card>
    <Muted>Không tính tổng điểm, không phân loại mức độ. Tiến triển và các dấu hiệu do bác sĩ chọn.</Muted>
  </View>;
}

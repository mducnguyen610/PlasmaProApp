import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { SavedAssessment } from '@/components/assessment/AssessmentForm';
import { CustomResultView } from '@/components/assessment/DeptTemplate';
import { CriteriaResultView } from '@/components/assessment/CriteriaResultView';
import { catalogAt } from '@/lib/criteriaCatalog';
import { criteriaSummary } from '@/lib/criteriaAssessment';
import { customSummary } from '@/lib/deptTemplate';
import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Card, Header, InfoRow, Muted, Screen, SectionTitle, WoundPhoto } from '@/components/ui';
import { VERIFICATION_LABEL } from '@/lib/captureRecord';
import { CAPTURE_PROFILE_LABEL } from '@/lib/capture/gate';
import { CATALOG_DISCLAIMER, causeText, evaluationBadge, labelOf, PROGRESS_LEVELS, SEVERITY_LEVELS } from '@/lib/clinicalCatalog';
import { PWAT_NOTE } from '@/lib/pwat';
import { fmtDate, fmtDateTime, TREND } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, T } from '@/theme';
import { evaluationHeadline, evaluationWhen, latestEvaluation } from '@/lib/evaluationView';

/** 01/12/2026 (mục 12.3): chi tiết một lần đánh giá: nhãn, ảnh tham chiếu, dữ liệu lúc đánh giá, tiến triển của vết theo thời gian. */
export default function EvaluationDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me } = useStore();
  const { wound, patient, account } = useLookups();
  const e = data.evaluations.find((x) => x.id === id);
  const w = wound(e?.woundId);
  const p = patient(w?.patientId);
  if (!e || !w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor') return <NoAccess />;
  const img = e.imageId ? data.images.find((i) => i.id === e.imageId) : undefined;
  const s = e.snapshot;
  const newer = latestEvaluation(data, w.id);
  const timeline = data.evaluations.filter((x) => x.woundId === w.id).sort((a, b) => (a.evaluatedAt ?? a.date).localeCompare(b.evaluatedAt ?? b.date));
  return (
    <Screen header={<Header back title="Phiếu đánh giá" />}>
      {/* 08/12/2026: giữ rõ lượt khám và thang của phiếu đang xem, kể cả khi đã có phiếu mới hơn. */}
      <Card testID="phieu-dang-xem" style={{ gap: 4 }}>
        <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{evaluationWhen(data, e)}</Text>
        <Text style={{ color: C.textBody }}>{evaluationHeadline(e)}</Text>
        {newer && newer.id !== e.id ? <Text testID="co-phieu-moi-hon" style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`Đã có phiếu mới hơn: ${evaluationWhen(data, newer)}`}</Text> : null}
      </Card>
      <ClinicalContext patient={p} wound={w} />
      <Card>
        <SectionTitle>Thông tin</SectionTitle>
        <InfoRow label="Bác sĩ" value={account(e.doctorId)?.name ?? e.doctorId} />
        <InfoRow label="Thời điểm đánh giá" value={e.evaluatedAt ? fmtDateTime(e.evaluatedAt) : fmtDate(e.date)} />
        <InfoRow label="Thời điểm chụp" value={e.capturedAt ? fmtDateTime(e.capturedAt) : img ? fmtDate(img.captureDate) : 'Không gắn ảnh'} />
        {/* 10/12/2026: vị trí lúc đánh giá chỉ hiện khi khác vị trí hiện tại (đã có ở dòng ngữ cảnh phía trên). */}
        {s?.location && s.location !== w.location ? <InfoRow label="Vị trí lúc đánh giá" value={s.location} /> : null}
        <InfoRow label="Nguyên nhân lúc đánh giá" value={causeText(s?.cause)} />
      </Card>
      {img ? <Card onPress={() => router.push({ pathname: '/images/[id]', params: { id: img.id } })} accessibilityLabel={`Ảnh tham chiếu ${img.id}`}>
        <SectionTitle>{`Ảnh tham chiếu ${img.id}`}</SectionTitle>
        <WoundPhoto image={img} style={{ width: '100%', height: 200, borderRadius: 12 }} fit="contain" />
        {s ? <>
          <InfoRow label="Nguồn ảnh" value={s.captureProfile ? CAPTURE_PROFILE_LABEL[s.captureProfile] : 'Ảnh cũ'} />
          <InfoRow label="Nhận diện" value={s.detection ? (s.detection.found ? `Có vùng khoanh (${s.detection.detector})` : 'Không có kết quả') : 'Không có dữ liệu'} />
          <InfoRow label="Diện tích AI/AR" value={s.aiAreaCm2 !== null ? `${formatAreaDisplay(s.aiAreaCm2)} (chưa kiểm chứng)` : 'Không có'} />
          <InfoRow label="Diện tích tham chiếu" value={s.referenceAreaCm2 !== null ? `${formatAreaDisplay(s.referenceAreaCm2)}${s.referenceMethod ? ` · ${s.referenceMethod}` : ''}` : 'Không đo'} />
          <InfoRow label="Kiểm chứng" value={s.verification ? VERIFICATION_LABEL[s.verification] : 'Chưa kiểm chứng'} />
        </> : null}
      </Card> : null}
      {/* 02/12/2026 (revPWAT): kết quả dùng chung thành phần với màn Xem lại và Chi tiết ảnh (chỉ xem). Bản ghi cũ giữ bảng nhãn cũ. */}
      {e.criteria ? <CriteriaResultView data={data} a={e.criteria} confirmer={`${account(e.criteria.confirmedBy)?.name ?? e.criteria.confirmedBy} · ${fmtDateTime(e.criteria.confirmedAt)}`} />
      : e.custom ? <CustomResultView custom={e.custom} recorder={`${account(e.custom.recordedBy)?.name ?? e.custom.recordedBy} · ${fmtDateTime(e.custom.recordedAt)}`} />
      : e.labels ? <View style={{ gap: 6 }} testID="nhan-danh-gia">
        <SavedAssessment labels={e.labels} testID="chi-tiet-danh-gia" />
        <Muted>{e.labels.pwat ? PWAT_NOTE : CATALOG_DISCLAIMER}</Muted>
      </View> : <Card>
        <SectionTitle>Nhãn đánh giá</SectionTitle>
        <>
          <Muted>Đánh giá cũ trước bản danh mục, giữ nguyên nội dung đã ghi (không ánh xạ sang nhãn mới).</Muted>
          <InfoRow label="Mức độ" value={e.severity ? labelOf(SEVERITY_LEVELS, e.severity) : 'Chưa ghi'} />
          <InfoRow label="Diễn biến" value={TREND[e.trend].label} />
          {e.characteristics ? <InfoRow label="Đặc điểm" value={e.characteristics} /> : null}
          {e.instructions ? <InfoRow label="Hướng dẫn" value={e.instructions} /> : null}
        </>
      </Card>}
      <Card testID="tien-trien">
        <SectionTitle>{`Tiến triển của ${w.code} theo thời gian`}</SectionTitle>
        {timeline.map((x) => {
          const im = x.imageId ? data.images.find((i) => i.id === x.imageId) : undefined;
          const ref = x.snapshot ? x.snapshot.referenceAreaCm2 : im?.areaCm2 ?? x.areaCm2;
          return <View key={x.id} style={{ flexDirection: 'row', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.divider }}>
            <Text style={{ width: 92, color: x.id === e.id ? C.primary : C.textSoft, fontWeight: x.id === e.id ? '700' : '500', fontSize: T.small }}>{fmtDate(x.date)}</Text>
            <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>
              {x.criteria ? `${criteriaSummary(x.criteria, catalogAt(data, x.criteria.catalogVersion)?.label)} · ${x.areaCm2 != null ? formatAreaDisplay(x.areaCm2) : 'chưa đo'}` : x.custom ? customSummary(x.custom) : `${evaluationBadge(x.labels, x.severity)} · ${x.labels ? labelOf(PROGRESS_LEVELS, x.labels.progress) : TREND[x.trend].label} · ${ref != null ? formatAreaDisplay(ref) : 'chưa đo'}`}
            </Text>
          </View>;
        })}
        <Muted>Tiến triển do bác sĩ chọn.</Muted>
      </Card>
    </Screen>
  );
}

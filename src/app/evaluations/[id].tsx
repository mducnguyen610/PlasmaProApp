import { PhotoPreview, photoSource } from '@/components/PhotoViewer';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useActivityDay } from '@/components/ActivityHeading';
import { Sheet } from '@/components/Sheet';
import { doctorSurveyState } from '@/lib/criteriaSurvey';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { SavedAssessment } from '@/components/assessment/AssessmentForm';
import { CustomResultView } from '@/components/assessment/DeptTemplate';
import { AssessmentReport, ReportPhoto } from '@/components/assessment/AssessmentReport';
import { MoreMenu } from '@/components/MoreMenu';
import { catalogAt } from '@/lib/criteriaCatalog';
import { criteriaSummary, revisionsOf } from '@/lib/criteriaAssessment';
import { customSummary } from '@/lib/deptTemplate';
import { woundShortName } from '@/lib/woundLocation';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, InfoRow, Muted, Screen, SectionTitle } from '@/components/ui';
import { canManagePatient } from '@/lib/access';
import { reconfirmReasons, setOf } from '@/lib/captureSet';
import { VERIFICATION_LABEL } from '@/lib/captureRecord';
import { CAPTURE_PROFILE_LABEL } from '@/lib/capture/gate';
import { CATALOG_DISCLAIMER, causeText, SYMPTOM_SOURCES, evaluationBadge, labelOf, PROGRESS_LEVELS, SEVERITY_LEVELS } from '@/lib/clinicalCatalog';
import { PWAT_NOTE } from '@/lib/pwat';
import { fmtDate, fmtDateTime, TREND } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, T } from '@/theme';
import { evaluationHeadline, evaluationWhen, latestEvaluation } from '@/lib/evaluationView';

/** 01/12/2026 (mục 12.3): chi tiết một lần đánh giá: nhãn, ảnh tham chiếu, dữ liệu lúc đánh giá, tiến triển của vết theo thời gian. */
export default function EvaluationDetail() {
  const { id, saved } = useLocalSearchParams<{ id: string; saved?: string }>();
  const [justSaved] = useState(saved === '1');
  const [prompt, setPrompt] = useState(saved === '1');
  const dismiss = () => { setPrompt(false); router.setParams({saved: undefined}); };
  const { data, me } = useStore();
  const today = useActivityDay();
  const { wound, patient, account } = useLookups();
  const e = data.evaluations.find((x) => x.id === id);
  const w = wound(e?.woundId);
  const p = patient(w?.patientId);
  if (!e || !w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor') return <NoAccess />;
  const survey = doctorSurveyState(data, me.id);
  const a = e.criteria;
  const photoId = a?.imageId ?? e.imageId;
  const img = photoId ? data.images.find(i => i.id === photoId && i.woundId === w.id) : undefined;
  const s = e.snapshot;
  const newer = latestEvaluation(data, w.id);
  // 16/12/2026 (review PR 101, P0-03): phiếu của bộ ảnh có một bản hiệu lực; các bản đã chỉnh sửa giữ trong lịch sử.
  const versions = revisionsOf(data, e.id);
  const set = setOf(data, e.criteria?.captureSetId);
  const canEdit = !!set && set.status === 'complete' && set.assessmentId === e.id && canManagePatient(me, p);
  const timeline = data.evaluations.filter((x) => x.woundId === w.id).sort((a, b) => (a.evaluatedAt ?? a.date).localeCompare(b.evaluatedAt ?? b.date));
  const warning = newer && newer.id !== e.id ? <Text testID="co-phieu-moi-hon" style={{ color: C.amber }}>Đã có phiếu mới hơn · {evaluationWhen(data, newer, today)}</Text> : null;
  const details = (close?: () => void) => <>
      <Card>
        {!a && <>
          <SectionTitle>Thông tin</SectionTitle>
        <InfoRow label="Bác sĩ" value={account(e.doctorId)?.name ?? e.doctorId} />
        <InfoRow label="Thời điểm đánh giá" value={e.evaluatedAt ? fmtDateTime(e.evaluatedAt) : fmtDate(e.date)} />
        </>}
        {a && <>
          <InfoRow label="Thời điểm đánh giá" value={e.evaluatedAt ? fmtDateTime(e.evaluatedAt) : fmtDate(e.date)} />
          <InfoRow label="Nguồn triệu chứng" value={SYMPTOM_SOURCES.find(x => x.code === a.symptomSource)?.label ?? 'Không ghi'} />
          <InfoRow label="Bệnh nhân xem" value={a.visibleToPatient ? 'Có' : 'Không'} />
          {a.tissueCoverage != null && <InfoRow label="Vùng mô đã gán" value={String(a.tissueCoverage).replace('.', ',') + '%'} />}
          {a.tissueVersion != null && <InfoRow label="Phiên bản vùng mô" value={a.tissueVersion} />}
          {(a.confirmedBy !== e.doctorId || a.confirmedAt !== e.evaluatedAt) &&
            <InfoRow label="Xác nhận" value={fmtDateTime(a.confirmedAt) + ' · ' + (account(a.confirmedBy)?.name ?? a.confirmedBy)} />}
        </>}
        <InfoRow label="Thời điểm chụp" value={e.capturedAt ? fmtDateTime(e.capturedAt) : img ? fmtDate(img.captureDate) : 'Không gắn ảnh'} />
        {/* 10/12/2026: vị trí lúc đánh giá chỉ hiện khi khác vị trí hiện tại (đã có ở dòng ngữ cảnh phía trên). */}
        {s?.location && s.location !== w.location ? <InfoRow label="Vị trí lúc đánh giá" value={s.location} /> : null}
        <InfoRow label="Nguyên nhân lúc đánh giá" value={causeText(s?.cause)} />
      </Card>
      {img ? <Card onPress={() => { close?.(); router.push({ pathname: '/images/[id]', params: { id: img.id } }); }} accessibilityLabel={`Ảnh tham chiếu ${img.id}`}>
        <SectionTitle>{`Ảnh tham chiếu ${img.id}`}</SectionTitle>
        {!a && <PhotoPreview source={photoSource(img)} title="Ảnh đánh giá" label="Phóng to ảnh đánh giá" />}
        {s ? <>
          <InfoRow label="Nguồn ảnh" value={s.captureProfile ? CAPTURE_PROFILE_LABEL[s.captureProfile] : 'Ảnh cũ'} />
          <InfoRow label="Nhận diện" value={s.detection ? (s.detection.found ? `Có vùng khoanh (${s.detection.detector})` : 'Không có kết quả') : 'Không có dữ liệu'} />
          <InfoRow label="Diện tích AI/AR" value={s.aiAreaCm2 !== null ? `${formatAreaDisplay(s.aiAreaCm2)} (chưa kiểm chứng)` : 'Không có'} />
          <InfoRow label="Diện tích tham chiếu" value={s.referenceAreaCm2 !== null ? `${formatAreaDisplay(s.referenceAreaCm2)}${s.referenceMethod ? ` · ${s.referenceMethod}` : ''}` : 'Không đo'} />
          <InfoRow label="Kiểm chứng" value={s.verification ? VERIFICATION_LABEL[s.verification] : 'Chưa kiểm chứng'} />
        </> : null}
      </Card> : null}
  </>;
  const actions = <>
      {canEdit && set?.needsReconfirm && reconfirmReasons(data, set).includes('measure')
        ? <Button label="Đo lại ảnh đại diện" icon="create-outline" onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: set.representativeImageId } })} />
        : canEdit ? <View testID="sua-danh-gia"><Button label={set!.needsReconfirm ? 'Xác nhận lại đánh giá' : 'Chỉnh sửa đánh giá'} icon="create-outline" variant={set!.needsReconfirm ? 'primary' : 'secondary'}
        onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, sua: e.id, imageId: set!.representativeImageId, visitId: set!.visitId } })} /></View> : null}
      {versions.length > 1 ? <Card testID="lich-su-phien-ban" style={{ gap: 2 }}>
        <SectionTitle>{`Lịch sử phiên bản · ${versions.length} phiên bản`}</SectionTitle>
        {versions.slice().reverse().map((v, i) => <View key={`${v.id}-${v.revision ?? 1}`} testID={`phien-ban-${v.revision ?? 1}`} style={{ paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider, gap: 2 }}>
          <Text style={[{ color: i === 0 ? C.primary : C.text, fontWeight: '700' }, numeric]}>{`Phiên bản ${v.revision ?? 1}${i === 0 ? ' · đang hiệu lực' : ''}`}</Text>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${fmtDateTime(v.updatedAt ?? v.evaluatedAt ?? v.date)} · ${account(v.updatedBy ?? v.doctorId)?.name ?? v.updatedBy ?? v.doctorId} · ảnh ${v.imageId ?? 'không gắn'} · ${v.areaCm2 != null ? formatAreaDisplay(v.areaCm2) : 'chưa có số đo'}`}</Text>
        </View>)}
        <Muted>Bản cũ chỉ dùng để tra cứu. Ứng dụng không tính bản này là lần khám mới và không đưa vào thống kê.</Muted>
      </Card> : null}
  </>;
  const when = evaluationWhen(data, e, today);
  return (
    <Screen header={<Header back title="Phiếu đánh giá" identity={{ patient: p.code, wound: w.code, location: woundShortName(w) }}
      rightInline right={a && <MoreMenu title="Thông tin phiếu" label="Thông tin phiếu" items={[]}>{details}</MoreMenu>} />}>
      {a ? <>
        <View testID="phieu-dang-xem" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 }}>
          <Text style={[numeric, { color: C.textBody, fontSize: T.small }]}>{when}</Text>
          <Text style={{ color: C.textBody, fontSize: T.small }}>{account(e.doctorId)?.name ?? e.doctorId}</Text>
        </View>
        {warning}
        {justSaved && canEdit && <>
          <Button label="Chụp vết thương khác" onPress={() => router.replace({ pathname: '/capture', params: { bn: p.id, visitId: set.visitId } })} />
          <Button variant="secondary" label="Về hồ sơ bệnh nhân" onPress={() => router.replace({ pathname: '/patients/[id]', params: { id: p.id } })} />
        </>}
        {img && (img.uri || img.demoAsset != null) ? <ReportPhoto image={img} /> : photoId ? <Muted>Ảnh đại diện không khả dụng.</Muted> : null}
        <AssessmentReport key={e.id} data={data} a={a} />
        <Button label="Xem lịch sử vết thương" icon="time-outline" variant="secondary"
          onPress={() => router.push({ pathname: '/wound-history/[woundId]', params: { woundId: w.id } })} />
        {actions}
      </> : <>
      {/* 08/12/2026: giữ rõ lượt khám và thang của phiếu đang xem, kể cả khi đã có phiếu mới hơn. */}
      <Card testID="phieu-dang-xem" style={{ gap: 4 }}>
        <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{when}</Text>
        <Text style={{ color: C.textBody }}>{evaluationHeadline(e, data)}</Text>
        {warning}
      </Card>
      {actions}
      {details()}
      {e.custom ? <CustomResultView custom={e.custom} recorder={`${account(e.custom.recordedBy)?.name ?? e.custom.recordedBy} · ${fmtDateTime(e.custom.recordedAt)}`} />
      : e.labels ? <View style={{ gap: 6 }} testID="nhan-danh-gia">
        <SavedAssessment labels={e.labels} testID="chi-tiet-danh-gia" />
        <Muted>{e.labels.pwat ? PWAT_NOTE : CATALOG_DISCLAIMER}</Muted>
      </View> : <Card>
        <SectionTitle>Nhãn đánh giá</SectionTitle>
        <>
          <Muted>Phiếu này có trước danh mục hiện tại. Nội dung gốc được giữ nguyên, không chuyển sang nhãn mới.</Muted>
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
            <Text style={{ width: 92, color: x.id === e.id ? C.primary : C.textSoft, fontWeight: x.id === e.id ? '700' : '500', fontSize: T.small }}>{evaluationWhen(data, x, today)}</Text>
            <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>
              {x.criteria ? `${criteriaSummary(x.criteria, catalogAt(data, x.criteria.catalogVersion)?.label)} · ${x.areaCm2 != null ? formatAreaDisplay(x.areaCm2) : 'chưa đo'}` : x.custom ? customSummary(x.custom) : `${evaluationBadge(x.labels, x.severity)} · ${x.labels ? labelOf(PROGRESS_LEVELS, x.labels.progress) : TREND[x.trend].label} · ${ref != null ? formatAreaDisplay(ref) : 'chưa đo'}`}
            </Text>
          </View>;
        })}
        <Muted>Tiến triển do bác sĩ chọn.</Muted>
      </Card>
      </>}
      {prompt && survey.campaign?.status === 'open' && e.criteria?.catalogVersion === survey.campaign.catalogVersion && survey.completed >= survey.needed &&
        <Sheet centered leading={<Ionicons name="checkmark-circle" size={24} color={C.green} />} testID="survey-after-save" visible title="Đã lưu đánh giá" onClose={dismiss}>
          <Muted>Bác sĩ có muốn góp ý về bộ tiêu chí vừa sử dụng không?</Muted>
          <Button label="Thực hiện khảo sát" onPress={() => { dismiss(); router.push('/criteria-survey'); }} />
          <Button label="Để sau" variant="secondary" onPress={dismiss} />
        </Sheet>}
    </Screen>
  );
}

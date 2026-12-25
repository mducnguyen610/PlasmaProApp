import { areaMethodText, withAreaStatus } from '@/lib/areaLabel';
import { features } from '@/lib/variant';
import { PhotoPreview, photoSource } from '@/components/PhotoViewer';
import { VisitAreaChart } from '@/components/WoundVisits';
import { adjacentPair, compareText, photoVisits, visitSummary, woundVisits } from '@/lib/visits';
import { visitMoment } from '@/lib/activityGroups';
import { useState } from 'react';
import { useActivityDay } from '@/components/ActivityHeading';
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
import { doctorWoundName } from '@/lib/woundIdentity';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, InfoRow, Muted, Screen, SectionTitle } from '@/components/ui';
import { canManagePatient } from '@/lib/access';
import { reconfirmReasons, setOf } from '@/lib/captureSet';
import { VERIFICATION_LABEL } from '@/lib/captureRecord';
import { CAPTURE_PROFILE_LABEL } from '@/lib/capture/gate';
import { CATALOG_DISCLAIMER, causeText, SYMPTOM_SOURCES, evaluationBadge, labelOf, PROGRESS_LEVELS, SEVERITY_LEVELS } from '@/lib/clinicalCatalog';
import { PWAT_NOTE } from '@/lib/pwat';
import { fmtDate, fmtDateTime, TREND, imageCode } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, T } from '@/theme';
import { evaluationHeadline, evaluationWhen, latestEvaluation } from '@/lib/evaluationView';

/** 01/12/2026 (mục 12.3): chi tiết một lần đánh giá: nhãn, ảnh tham chiếu, dữ liệu lúc đánh giá, tiến triển của vết theo thời gian. */
export default function EvaluationDetail() {
  const { id, saved, summary } = useLocalSearchParams<{ id: string; saved?: string; summary?: string }>();
  const [justSaved] = useState(saved === '1');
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
      {img ? <Card onPress={() => { close?.(); router.push({ pathname: '/images/[id]', params: { id: img.id } }); }} accessibilityLabel={`Ảnh tham chiếu ${imageCode(img.id)}`}>
        <SectionTitle>{`Ảnh tham chiếu ${imageCode(img.id)}`}</SectionTitle>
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
        ? <Button label="Đo lại ảnh nguồn đánh giá" icon="create-outline" onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: set.representativeImageId } })} />
        : canEdit ? <View testID="sua-danh-gia"><Button label={set!.needsReconfirm ? 'Xác nhận lại đánh giá' : 'Chỉnh sửa đánh giá'} icon="create-outline" variant={set!.needsReconfirm ? 'primary' : 'secondary'}
        onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, sua: e.id, imageId: set!.representativeImageId, visitId: set!.visitId } })} /></View> : null}
      {versions.length > 1 ? <Card testID="lich-su-phien-ban" style={{ gap: 2 }}>
        <SectionTitle>{`Lịch sử phiên bản · ${versions.length} phiên bản`}</SectionTitle>
        {versions.slice().reverse().map((v, i) => <View key={`${v.id}-${v.revision ?? 1}`} testID={`phien-ban-${v.revision ?? 1}`} style={{ paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider, gap: 2 }}>
          <Text style={[{ color: i === 0 ? C.primary : C.text, fontWeight: '700' }, numeric]}>{`Phiên bản ${v.revision ?? 1}${i === 0 ? ' · đang hiệu lực' : ''}`}</Text>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${fmtDateTime(v.updatedAt ?? v.evaluatedAt ?? v.date)} · ${account(v.updatedBy ?? v.doctorId)?.name ?? v.updatedBy ?? v.doctorId} · ảnh ${v.imageId ?? 'không gắn'} · ${v.areaCm2 != null ? formatAreaDisplay(v.areaCm2) : 'chưa có số đo'}`}</Text>
        </View>)}
        <Muted>Bản cũ chỉ dùng để tra cứu. Bản này không được đưa vào thống kê.</Muted>
      </Card> : null}
  </>;
  const when = evaluationWhen(data, e, today);
  const identity = {patient:p,location:doctorWoundName(w, data)};
  // Mốc cuối là bộ ảnh của phiếu này, kể cả khi bổ sung một phiếu cũ.
  const follow = <View style={{gap:8}}>
    {features.plan && <Button label="Xem phác đồ" variant="secondary" onPress={()=>router.push({pathname:'/wounds/[id]',params:{id:w.id,the:'phac-do'}})} />}
    {canEdit && <Button variant="secondary" label="Chụp vết thương khác" onPress={()=>router.replace({pathname:'/capture',params:{bn:p.id}})} />}
    <Button label="Về hồ sơ bệnh nhân" variant="ghost" onPress={()=>router.replace({pathname:'/patients/[id]',params:{id:p.id}})} />
    <Button label="Khám bệnh nhân tiếp theo" icon="people-outline" onPress={()=>router.navigate('/doctor/patients')} />
  </View>;
  if (summary === '1' && a) {
    const images = data.images.filter(i=>i.woundId===w.id && i.patientId===p.id);
    const all = woundVisits(w.id, images, data.evaluations, data.visits ?? []);
    const at = all.findIndex(v=>v.evaluationIds.includes(e.id));
    const history = at < 0 ? [] : all.slice(0,at+1);
    const stats = visitSummary(history);
    const current = stats.latest;
    const previous = history.at(-2);
    const pair = adjacentPair(photoVisits(history.slice(-2),images),current?.key);
    return <Screen header={<Header back title="Tóm tắt diễn biến" identity={identity}/>}>
      {warning}
      {current ? <>
        <Card>
          <SectionTitle>{'Đến lần ghi nhận ' + visitMoment(current,today)}</SectionTitle>
          <InfoRow label="Lần này" value={current.areaCm2 == null ? 'Chưa có số đo' : formatAreaDisplay(current.areaCm2)}/>
          {!!current.areaMethod && <Muted>{areaMethodText(current.areaMethod)}</Muted>}
          {previous && <InfoRow label={visitMoment(previous,today)} value={previous.areaCm2 == null ? 'Chưa có số đo' : formatAreaDisplay(previous.areaCm2)}/>}
          {!!previous?.areaMethod && <Muted>{areaMethodText(previous.areaMethod)}</Muted>}
          <InfoRow label="So với lần trước" value={compareText(stats.previous)}/>
          {history.length>2 && <InfoRow label="So với lần đầu" value={compareText(stats.first)}/>}
          {pair && <Button variant="secondary" label="So sánh hai bộ ảnh" onPress={()=>router.push({pathname:'/compare/[woundId]',params:{woundId:w.id,kieu:'lan-kham',...pair}})}/>}
        </Card>
        <Card>
          <SectionTitle>Diễn biến diện tích (cm²)</SectionTitle>
          <VisitAreaChart visits={history} selectedKey={current.key} patientId={p.id}/>
          <Muted>Chỉ hiển thị số đo đã xác nhận. Mức thay đổi diện tích không thay thế nhận định của bác sĩ.</Muted>
        </Card>
      </> : <Muted>Chưa xác định được lần ghi nhận của phiếu này.</Muted>}
      {follow}
    </Screen>;
  }
  return (
    <Screen header={<Header back title={justSaved && a ? 'Kết quả lần khám' : 'Phiếu đánh giá'} identity={identity}
      rightInline right={a && <MoreMenu title="Thông tin phiếu" label="Thông tin phiếu" items={[]}>{details}</MoreMenu>} />}
      footer={justSaved && a ? <Button label="Tóm tắt diễn biến" icon="analytics-outline"
        onPress={()=>router.push({pathname:'/evaluations/[id]',params:{id:e.id,summary:'1'}})} /> : undefined}>
      {a ? <>
        <View testID="phieu-dang-xem" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 }}>
          <Text style={[numeric, { color: C.textBody, fontSize: T.small }]}>{when}</Text>
          <Text style={{ color: C.textBody, fontSize: T.small }}>{account(e.doctorId)?.name ?? e.doctorId}</Text>
        </View>
        {warning}
        {justSaved && <Text testID="da-luu-phieu" accessibilityLiveRegion="polite" style={{color:C.green,fontWeight:'700'}}>
          {set?'Đã lưu ảnh và phiếu đánh giá':'Đã lưu phiếu đánh giá'}
        </Text>}
        {img && (img.uri || img.demoAsset != null) ? <ReportPhoto image={img} /> : photoId ? <Muted>Ảnh nguồn đánh giá không khả dụng.</Muted> : null}
        <AssessmentReport key={e.id} data={data} a={a} />
        {justSaved && canEdit && <Button variant="secondary" label="Chụp vết thương khác" onPress={()=>router.replace({pathname:'/capture',params:{bn:p.id}})} />}
        {justSaved && <Button variant="ghost" label="Về hồ sơ bệnh nhân" onPress={()=>router.replace({pathname:'/patients/[id]',params:{id:p.id}})} />}
        <Button label="Xem lịch sử vết thương"  icon="time-outline" variant="secondary"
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
        <SectionTitle>Tiến triển theo thời gian</SectionTitle>
        {timeline.map((x) => {
          const im = x.imageId ? data.images.find((i) => i.id === x.imageId) : undefined;
          const ref = x.snapshot ? x.snapshot.referenceAreaCm2 : im?.areaCm2 ?? x.areaCm2;
          return <View key={x.id} style={{ flexDirection: 'row', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.divider }}>
            <Text style={{ width: 92, color: x.id === e.id ? C.primary : C.textSoft, fontWeight: x.id === e.id ? '700' : '500', fontSize: T.small }}>{evaluationWhen(data, x, today)}</Text>
            <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>
              {x.criteria ? `${criteriaSummary(x.criteria, catalogAt(data, x.criteria.catalogVersion)?.label)} · ${x.areaCm2 != null ? withAreaStatus(formatAreaDisplay(x.areaCm2), x.criteria.areaMethod) : 'chưa đo'}` : x.custom ? customSummary(x.custom) : `${evaluationBadge(x.labels, x.severity)} · ${x.labels ? labelOf(PROGRESS_LEVELS, x.labels.progress) : TREND[x.trend].label} · ${ref != null ? formatAreaDisplay(ref) : 'chưa đo'}`}
            </Text>
          </View>;
        })}
        <Muted>Tiến triển do bác sĩ chọn.</Muted>
      </Card>
      </>}
      {justSaved && survey.campaign?.status === 'open' && e.criteria?.catalogVersion === survey.campaign.catalogVersion && survey.completed >= survey.needed &&
        <View testID="gop-y-phieu">
          <Button variant="ghost" label="Góp ý về bộ tiêu chí" onPress={()=>router.push('/criteria-survey')}/>
        </View>}
    </Screen>
  );
}

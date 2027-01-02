import { withAreaStatus } from '@/lib/wound/areaLabel';
import { WoundPhotoPreview } from '@/components/images/PhotoViewer';
import { useState } from 'react';
import { useActivityDay } from '@/components/base/ActivityHeading';
import { doctorSurveyState } from '@/lib/research/criteriaSurvey';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { SavedResult } from '@/components/assessment/SavedResult';
import { SavedAssessment } from '@/components/assessment/AssessmentForm';
import { CustomResultView } from '@/components/assessment/DeptTemplate';
import { AssessmentReport } from '@/components/assessment/AssessmentReport';
import { MoreMenu } from '@/components/base/MoreMenu';
import { catalogAt } from '@/lib/assessment/criteriaCatalog';
import { criteriaSummary, revisionsOf } from '@/lib/assessment/criteriaAssessment';
import { customSummary } from '@/lib/assessment/deptTemplate';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { NoAccess } from '@/components/roles/Guard';
import { Text } from '@/components/base/Text';
import { Button, Card, FoldCard, Header, InfoRow, Muted, Screen, SectionTitle } from '@/components/base/ui';
import { canManagePatient } from '@/lib/access';
import { reconfirmReasons, setOf } from '@/lib/capture/captureSet';
import { VERIFICATION_LABEL } from '@/lib/capture/captureRecord';
import { CAPTURE_PROFILE_LABEL } from '@/lib/capture/gate';
import {
  CATALOG_DISCLAIMER,
  causeText,
  SYMPTOM_SOURCES,
  evaluationBadge,
  labelOf,
  PROGRESS_LEVELS,
  SEVERITY_LEVELS,
} from '@/lib/assessment/clinicalCatalog';
import { PWAT_NOTE } from '@/lib/assessment/pwat';
import { fmtDate, fmtDateTime, TREND } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import { VisitAreaChart } from '@/components/wound/WoundVisits';
import { woundVisits } from '@/lib/wound/visits';
import { C, numeric, size, T, space } from '@/theme';
import { evaluationHeadline, evaluationWhen, latestEvaluation } from '@/lib/assessment/evaluationView';

/** Chi tiết một lần đánh giá: nhãn, ảnh tham chiếu, dữ liệu lúc đánh giá, tiến triển của vết theo thời gian. */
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
  const img = photoId ? data.images.find((i) => i.id === photoId && i.woundId === w.id) : undefined;
  const s = e.snapshot;
  const newer = latestEvaluation(data, w.id);
  // Phiếu của bộ ảnh có một bản hiệu lực; các bản đã chỉnh sửa giữ trong lịch sử.
  const versions = revisionsOf(data, e.id);
  const set = setOf(data, e.criteria?.captureSetId);
  const canEdit = !!set && set.status === 'complete' && set.assessmentId === e.id && canManagePatient(me, p);
  const timeline = data.evaluations
    .filter((x) => x.woundId === w.id)
    .sort((a, b) => (a.evaluatedAt ?? a.date).localeCompare(b.evaluatedAt ?? b.date));
  const all = woundVisits(
    w.id,
    data.images.filter((i) => i.woundId === w.id && i.patientId === p.id),
    data.evaluations,
    data.visits ?? [],
  );
  const history = all.slice(0, all.findIndex((v) => v.evaluationIds.includes(e.id)) + 1);
  const current = history.at(-1);
  const warning =
    newer && newer.id !== e.id ? (
      <Text testID="co-phieu-moi-hon" style={{ color: C.amber }}>
        Đã có phiếu mới hơn · {evaluationWhen(data, newer, today)}
      </Text>
    ) : null;
  const details = (close?: () => void) => (
    <>
      <Card flat>
        {!a && (
          <>
            <SectionTitle>Thông tin</SectionTitle>
            <InfoRow label="Bác sĩ" value={account(e.doctorId)?.name ?? e.doctorId} />
            <InfoRow label="Thời điểm đánh giá" value={e.evaluatedAt ? fmtDateTime(e.evaluatedAt) : fmtDate(e.date)} />
          </>
        )}
        {a && (
          <>
            <InfoRow label="Thời điểm đánh giá" value={e.evaluatedAt ? fmtDateTime(e.evaluatedAt) : fmtDate(e.date)} />
            <InfoRow
              label="Nguồn triệu chứng, mức đau"
              value={SYMPTOM_SOURCES.find((x) => x.code === a.symptomSource)?.label ?? 'Không ghi'}
            />
            <InfoRow label="Bệnh nhân xem" value={a.visibleToPatient ? 'Có' : 'Không'} />
            {a.tissueCoverage != null && (
              <InfoRow label="Vùng mô đã gán" value={String(a.tissueCoverage).replace('.', ',') + '%'} />
            )}
            {a.tissueVersion != null && <InfoRow label="Phiên bản vùng mô" value={a.tissueVersion} />}
            {(a.confirmedBy !== e.doctorId || a.confirmedAt !== e.evaluatedAt) && (
              <InfoRow
                label="Xác nhận"
                value={fmtDateTime(a.confirmedAt) + ' · ' + (account(a.confirmedBy)?.name ?? a.confirmedBy)}
              />
            )}
          </>
        )}
        <InfoRow
          label="Thời điểm chụp"
          value={e.capturedAt ? fmtDateTime(e.capturedAt) : img ? fmtDate(img.captureDate) : 'Không gắn ảnh'}
        />
        {/* Vị trí lúc đánh giá chỉ hiện khi khác vị trí hiện tại (đã có ở dòng ngữ cảnh phía trên). */}
        {s?.location && s.location !== w.location ? <InfoRow label="Vị trí lúc đánh giá" value={s.location} /> : null}
        <InfoRow label="Nguyên nhân lúc đánh giá" value={causeText(s?.cause)} />
      </Card>
      {img ? (
        <Card
          flat
          onPress={() => {
            close?.();
            router.push({ pathname: '/images/[id]', params: { id: img.id } });
          }}
          accessibilityLabel="Ảnh tham chiếu"
        >
          <SectionTitle>Ảnh tham chiếu</SectionTitle>
          {!a && <WoundPhotoPreview image={img} title="Ảnh đánh giá" label="Phóng to ảnh đánh giá" />}
          {s ? (
            <>
              <InfoRow
                label="Nguồn ảnh"
                value={s.captureProfile ? CAPTURE_PROFILE_LABEL[s.captureProfile] : 'Ảnh cũ'}
              />
              <InfoRow
                label="Nhận diện"
                value={
                  s.detection
                    ? s.detection.found
                      ? `Có vùng khoanh (${s.detection.detector})`
                      : 'Không có kết quả'
                    : 'Không có dữ liệu'
                }
              />
              <InfoRow
                label="Diện tích AI/AR"
                value={s.aiAreaCm2 !== null ? `${formatAreaDisplay(s.aiAreaCm2)} (chưa kiểm chứng)` : 'Không có'}
              />
              <InfoRow
                label="Diện tích tham chiếu"
                value={
                  s.referenceAreaCm2 !== null
                    ? `${formatAreaDisplay(s.referenceAreaCm2)}${s.referenceMethod ? ` · ${s.referenceMethod}` : ''}`
                    : 'Không đo'
                }
              />
              <InfoRow
                label="Kiểm chứng"
                value={s.verification ? VERIFICATION_LABEL[s.verification] : 'Chưa kiểm chứng'}
              />
            </>
          ) : null}
        </Card>
      ) : null}
    </>
  );
  const actions = (
    <>
      {canEdit && set?.needsReconfirm && reconfirmReasons(data, set).includes('measure') ? (
        <Button
          label="Đo lại ảnh đại diện"
          icon="create-outline"
          onPress={() =>
            router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: set.representativeImageId } })
          }
        />
      ) : canEdit ? (
        <View testID="sua-danh-gia">
          <Button
            label={set!.needsReconfirm ? 'Xác nhận lại đánh giá' : 'Chỉnh sửa đánh giá'}
            icon="create-outline"
            variant={set!.needsReconfirm ? 'primary' : 'secondary'}
            onPress={() =>
              router.push({
                pathname: '/evaluate/[woundId]',
                params: { woundId: w.id, sua: e.id, imageId: set!.representativeImageId, visitId: set!.visitId },
              })
            }
          />
        </View>
      ) : null}
      {versions.length > 1 ? (
        <Card flat testID="lich-su-phien-ban" style={{ gap: space.xxs }}>
          <SectionTitle>{`Lịch sử phiên bản · ${versions.length} phiên bản`}</SectionTitle>
          {versions
            .slice()
            .reverse()
            .map((v, i) => (
              <View
                key={`${v.id}-${v.revision ?? 1}`}
                testID={`phien-ban-${v.revision ?? 1}`}
                style={{
                  paddingVertical: space.s,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: C.divider,
                  gap: space.xxs,
                }}
              >
                <Text
                  style={[{ color: i === 0 ? C.primary : C.text, fontWeight: '700' }, numeric]}
                >{`Phiên bản ${v.revision ?? 1}${i === 0 ? ' · đang hiệu lực' : ''}`}</Text>
                <Text
                  style={[{ color: C.textBody, fontSize: T.small }, numeric]}
                >{`${fmtDateTime(v.updatedAt ?? v.evaluatedAt ?? v.date)} · ${account(v.updatedBy ?? v.doctorId)?.name ?? v.updatedBy ?? v.doctorId} · ảnh ${v.imageId ?? 'không gắn'} · ${v.areaCm2 != null ? formatAreaDisplay(v.areaCm2) : 'chưa có số đo'}`}</Text>
              </View>
            ))}
          <Muted>Bản cũ chỉ để xem lại, không tính vào thống kê.</Muted>
        </Card>
      ) : null}
    </>
  );
  const when = evaluationWhen(data, e, today);
  const identity = { patient: p, location: doctorWoundName(w, data) };
  const feedback =
    survey.campaign?.status === 'open' &&
    a?.catalogVersion === survey.campaign.catalogVersion &&
    survey.completed >= survey.needed ? (
      <View testID="gop-y-phieu">
        <Button variant="ghost" label="Góp ý về bộ tiêu chí" onPress={() => router.push('/criteria-survey')} />
      </View>
    ) : null;
  if ((justSaved || summary === '1') && a)
    return (
      <SavedResult
        evaluation={e}
        assessment={a}
        patient={p}
        wound={w}
        canCapture={canEdit}
        warning={warning}
        survey={justSaved ? feedback : null}
      />
    );
  return (
    <Screen
      header={
        <Header
          back
          title="Phiếu đánh giá"
          identity={identity}
          rightInline
          right={
            a && (
              <MoreMenu title="Thông tin phiếu" label="Thông tin phiếu" items={[]}>
                {details}
              </MoreMenu>
            )
          }
        />
      }
    >
      {a ? (
        <>
          <View
            testID="phieu-dang-xem"
            style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.s }}
          >
            <Text style={[numeric, { color: C.textBody, fontSize: T.small }]}>{when}</Text>
            <Text style={{ color: C.textBody, fontSize: T.small }}>{account(e.doctorId)?.name ?? e.doctorId}</Text>
          </View>
          {warning}
          {photoId && !(img && (img.uri || img.demoAsset != null)) ? <Muted>Không còn ảnh của phiếu này.</Muted> : null}
          <AssessmentReport
            key={e.id}
            data={data}
            a={a}
            preview={img && (img.uri || img.demoAsset != null) ? img : undefined}
            chart={
              current ? (
                <FoldCard title="Biểu đồ diện tích" note={`${history.length} lần khám`} testID="the-bieu-do">
                  <VisitAreaChart visits={history} selectedKey={current.key} patientId={p.id} />
                </FoldCard>
              ) : null
            }
          />
          <Button
            label="Xem lịch sử vết thương"
            icon="time-outline"
            variant="secondary"
            onPress={() => router.push({ pathname: '/wound-history/[woundId]', params: { woundId: w.id } })}
          />
          {actions}
        </>
      ) : (
        <>
          {/* Giữ rõ lượt khám và thang của phiếu đang xem, kể cả khi đã có phiếu mới hơn. */}
          <Card flat testID="phieu-dang-xem" style={{ gap: space.xs }}>
            <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{when}</Text>
            <Text style={{ color: C.textBody }}>{evaluationHeadline(e, data)}</Text>
            {warning}
          </Card>
          {actions}
          {details()}
          {e.custom ? (
            <CustomResultView
              custom={e.custom}
              recorder={`${account(e.custom.recordedBy)?.name ?? e.custom.recordedBy} · ${fmtDateTime(e.custom.recordedAt)}`}
            />
          ) : e.labels ? (
            <View style={{ gap: space.s }} testID="nhan-danh-gia">
              <SavedAssessment labels={e.labels} testID="chi-tiet-danh-gia" />
              <Muted>{e.labels.pwat ? PWAT_NOTE : CATALOG_DISCLAIMER}</Muted>
            </View>
          ) : (
            <Card>
              <SectionTitle>Nhãn đánh giá</SectionTitle>
              <>
                <Muted>Phiếu này lập trước danh mục hiện tại. Nội dung gốc được giữ nguyên.</Muted>
                <InfoRow label="Mức độ" value={e.severity ? labelOf(SEVERITY_LEVELS, e.severity) : 'Chưa ghi'} />
                <InfoRow label="Diễn biến" value={TREND[e.trend].label} />
                {e.characteristics ? <InfoRow label="Đặc điểm" value={e.characteristics} /> : null}
                {e.instructions ? <InfoRow label="Hướng dẫn" value={e.instructions} /> : null}
              </>
            </Card>
          )}
          <Card flat testID="tien-trien">
            <SectionTitle>Tiến triển theo thời gian</SectionTitle>
            {timeline.map((x) => {
              const im = x.imageId ? data.images.find((i) => i.id === x.imageId) : undefined;
              const ref = x.snapshot ? x.snapshot.referenceAreaCm2 : (im?.areaCm2 ?? x.areaCm2);
              return (
                <View
                  key={x.id}
                  style={{
                    flexDirection: 'row',
                    gap: space.s,
                    paddingVertical: space.s,
                    borderTopWidth: 1,
                    borderTopColor: C.divider,
                  }}
                >
                  <Text
                    style={{
                      minWidth: size.timeColumn,
                      color: x.id === e.id ? C.primary : C.textSoft,
                      fontWeight: x.id === e.id ? '700' : '500',
                      fontSize: T.small,
                    }}
                  >
                    {evaluationWhen(data, x, today)}
                  </Text>
                  <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>
                    {x.criteria
                      ? `${criteriaSummary(x.criteria, catalogAt(data, x.criteria.catalogVersion)?.label)} · ${x.areaCm2 != null ? withAreaStatus(formatAreaDisplay(x.areaCm2), x.criteria.areaMethod) : 'chưa đo'}`
                      : x.custom
                        ? customSummary(x.custom)
                        : `${evaluationBadge(x.labels, x.severity)} · ${x.labels ? labelOf(PROGRESS_LEVELS, x.labels.progress) : TREND[x.trend].label} · ${ref != null ? formatAreaDisplay(ref) : 'chưa đo'}`}
                  </Text>
                </View>
              );
            })}
            <Muted>Tiến triển do bác sĩ chọn.</Muted>
          </Card>
        </>
      )}
    </Screen>
  );
}

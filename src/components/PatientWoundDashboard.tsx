import Ionicons from '@expo/vector-icons/Ionicons';
import { PlanCard } from '@/components/PlanCard';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { AreaLineChart } from '@/components/AreaLineChart';
import { Text } from '@/components/Text';
import { Button, Card, Chip, LinkRow, Muted, SectionTitle, Segmented, SimBadge, StatusChip, TextLink, WoundPhoto } from '@/components/ui';
import { SEVERITY } from '@/lib/access';
import { noPointsText, progressInput, progressSummary, splitByMethod, summaryText } from '@/lib/areaProgress';
import { courseProgress, localDay, phasesOf, sessionsForWound } from '@/lib/course';
import { reconciledThrough, sessionResultLabel, syncText, unlinkedSessions } from '@/lib/patientSessions';
import { NO_DOCTOR_EVALUATION } from '@/lib/patientView';
import { fmtDate, fmtDateTime, PLAN_STATUS, TREND, WOUND_STATUS } from '@/lib/format';
import { measurementSource } from '@/lib/measurementSource';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound } from '@/lib/types';
import { WoundTimeline, woundTimelineItems } from '@/components/WoundTimeline';
import { C, radius, T } from '@/theme';
import { SEVERITY_ROLE, TREND_ROLE, WOUND } from '@/theme.status';
import { ownName } from '@/lib/patientIdentity';

const CAVEAT = 'Số đo cho biết kích thước vết thương. Việc vết thương hồi phục ra sao do bác sĩ đánh giá.';

/**
 * N05, trang tổng quan vết thương phía bệnh nhân (giao diện theo tác vụ). Chỉ đọc, không ghi dữ liệu.
 * Mỗi khối là bản tóm tắt; phần chuyên sâu mở màn riêng, luôn mang woundId (bệnh nhân lấy từ Wound.patientId):
 * - Lịch sử đo: /wound-history/[woundId]?tab=dien-tich (biểu đồ đầy đủ, dải ảnh, danh sách lần đo).
 * - So sánh ảnh: /compare/[woundId]. Mở ảnh: /wound-history/[woundId]/anh/[imageId].
 * - Đợt điều trị: /wound-history/[woundId]/dot-dieu-tri. Nhận xét: /wound-history/[woundId]?tab=lich-su&loc=danh-gia.
 * - Ảnh và lịch sử: ngay trên N05, hai thẻ (?the=anh|lich-su). Lịch sử là dòng thời gian P2-07a; nhận xét mở ban-ghi, ảnh mở trình xem ảnh.
 * Số đo, phần trăm và câu chữ lấy nguyên từ areaProgress (cùng quy tắc biểu đồ N05 trước đây), không tính lại theo cách khác.
 */
export function PatientWoundDashboard({ patient: p, wound: w }: { patient: Patient; wound: Wound }) {
  const { data } = useStore();
  const { imagesOf, account, coursePlan, sessionsOfPatient } = useLookups();
  const today = localDay();
  const images = imagesOf(w.id);
  const evals = data.evaluations
    .filter((e) => e.woundId === w.id && e.visibleToPatient)
    .sort((a, b) => b.date.localeCompare(a.date) || data.evaluations.indexOf(b) - data.evaluations.indexOf(a));
  const sev = evals[0]?.severity;

  // C. Tiến triển: điểm hợp lệ (đã đo, rõ ngày chụp, không bị loại); nhóm chính là phương pháp của lần đo gần nhất (QĐ-P2-1 C).
  const input = progressInput(images, w.id, today, data.evaluations, measurementSource);
  const split = splitByMethod(input.points);
  const latest = split.main[split.main.length - 1];
  const first = split.main[0];
  const summary = progressSummary(input.points);
  const text = summaryText(summary);
  const demo = input.points.some((x) => x.source === 'demo');
  const openMeasure = () => router.push({ pathname: '/wound-history/[woundId]', params: { woundId: w.id, tab: 'dien-tich' } });

  // D. Ảnh: mới trước. Trạng thái đo là của chính ảnh đó.
  const photos = [...images].sort((a, b) => b.captureDate.localeCompare(a.captureDate) || a.id.localeCompare(b.id));

  // E. Đợt điều trị: cùng nguồn với thẻ đợt trước đây (coursePlan bản bệnh nhân, sessionsForWound).
  const plan = coursePlan(w.id, { patientView: true });
  // 27/11/2026 (FR10, FR11): phiên theo bệnh nhân (đổi máy vẫn giữ lịch sử), chỉ phiên gắn đúng vết; chưa đối soát thì không tính bỏ lỡ.
  const mine = sessionsOfPatient(p.id);
  const pr = plan ? courseProgress(plan, sessionsForWound(mine, w.id), today, reconciledThrough()) : null;

  // G. Lịch sử: cùng danh sách mục với dòng thời gian P2-07a (ảnh, nhận xét đã công bố, buổi gắn đúng vết).
  const woundSessions = sessionsForWound(mine, w.id);
  const doctorName = (id: string) => account(id)?.name;
  const unlinked = unlinkedSessions(mine).length;
  const timeline = woundTimelineItems({ images, evaluations: evals, sessions: woundSessions, doctorName });
  const view: 'anh' | 'lich-su' = useLocalSearchParams<{ the?: string }>().the === 'lich-su' ? 'lich-su' : 'anh';

  return (
    <>
      {/* B. Tóm tắt bệnh nhân và vết thương: một thẻ, mỗi thông tin một lần. Giữ hai định danh bệnh nhân (P0 G1). */}
      <Card>
        <View accessible accessibilityRole="summary" accessibilityLabel={`Bệnh nhân ${ownName(p)}, ${p.code}. Vết thương ${w.code}, ${w.location}${w.group ? `, ${w.group}` : ''}. ${WOUND_STATUS[w.status].label}. ${sev ? `Mức độ ${SEVERITY[sev].label.toLowerCase()}` : 'Chưa đánh giá mức độ'}`} style={{ gap: 8 }}>
          <Text style={{ color: C.textSoft, fontSize: T.small }}>{`${ownName(p)} · ${p.code}`}</Text>
          <View style={{ gap: 2 }}>
            <Text style={{ fontWeight: '700', fontSize: T.cardTitle, color: C.text }}>{w.location}</Text>
            {w.group ? <Text style={{ color: C.textSoft }}>{w.group}</Text> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <StatusChip status={WOUND[w.status]} label={WOUND_STATUS[w.status].label} />
            {sev ? <StatusChip status={SEVERITY_ROLE[sev]} label={`Mức độ ${SEVERITY[sev].label.toLowerCase()}`} /> : <Chip label="Chưa đánh giá mức độ" tone="gray" />}
          </View>
        </View>
        {/* Stage 9A (bố cục riêng N05): đợt điều trị nằm ngay trong thẻ tóm tắt (trước đây là thẻ riêng ở dưới ảnh), để bệnh nhân thấy
            vết thương nào, đang điều trị tới đâu trong cùng một chỗ. Nhận xét của bác sĩ (lời dặn) đưa lên trước Ảnh và lịch sử;
            "Lần đo gần nhất" vẫn trong màn đầu như yêu cầu N05-12. */}
        <View style={{ height: 1, backgroundColor: C.divider }} />
        <LinkRow testID="dong-dot-dieu-tri" icon="flash-outline" tone="violet" title="Đợt điều trị"
          sub={plan ? [pr && pr.phaseIndex >= 0 ? `Giai đoạn ${pr.phaseIndex + 1} trên ${pr.phaseCount}` : `${phasesOf(plan).length} giai đoạn`, pr ? `${pr.done}/${pr.total} buổi` : null, PLAN_STATUS[plan.status].label.toLowerCase()].filter(Boolean).join(' · ') : 'Chưa có đợt điều trị cho vết thương này'}
          accessibilityLabel={`Đợt điều trị. ${plan ? `${pr ? `Đã xong ${pr.done} trên ${pr.total} buổi, ` : ''}${PLAN_STATUS[plan.status].label}` : 'Chưa có đợt'}. Mở chi tiết`}
          onPress={() => router.push({ pathname: '/wound-history/[woundId]/dot-dieu-tri', params: { woundId: w.id } })} />
      </Card>
      {/* 09/12/2026: thẻ phác đồ cùng cách trình bày với bác sĩ; bệnh nhân chỉ thấy phiên bản đã gửi, xác nhận đã đọc ở màn phác đồ. */}
      <PlanCard patient={p} wound={w} />

      {/* C. Tiến triển diện tích (tóm tắt). Biểu đồ đầy đủ ở màn Lịch sử đo. */}
      <Card>
        <SectionTitle right={<TextLink label="Lịch sử đo" accessibilityLabel={`Lịch sử đo, ${input.points.length} lần đo`} onPress={openMeasure} />}>Tiến triển diện tích</SectionTitle>
        {demo && <View style={{ flexDirection: 'row' }}><SimBadge /></View>}
        {latest ? (
          <>
            <View style={{ gap: 2 }}>
              <Text style={{ color: C.textSoft, fontWeight: '600' }}>Lần đo gần nhất</Text>
              <Text style={{ fontSize: 32, fontWeight: '800', color: C.text }}>{formatAreaDisplay(latest.areaCm2)}</Text>
              {/* Ngày chụp ảnh và ngày bác sĩ nhập số là hai mốc khác nhau; chỉ ghi ngày nhập khi dữ liệu có lưu. */}
              <Muted>{`Ảnh chụp ngày ${fmtDate(latest.date)}${latest.enteredAt ? ` · bác sĩ nhập số ${fmtDateTime(latest.enteredAt)}` : ''}`}</Muted>
            </View>
            {first && first.imageId !== latest.imageId && (
              <Text style={{ color: C.text }}>{`Lần đo đầu: ${formatAreaDisplay(first.areaCm2)}, ảnh chụp ngày ${fmtDate(first.date)}`}</Text>
            )}
            {text.headline && <Text style={{ color: C.primary, fontWeight: '700', fontSize: T.cardTitle }}>{text.headline}</Text>}
            {!text.headline && text.detail && <Muted>{text.detail}</Muted>}
            {split.main.length >= 2 && (
              // Biểu đồ thu gọn: chỉ nhóm phương pháp chính, chạm vào biểu đồ mở Lịch sử đo (không chọn điểm tại đây).
              <View testID="bieu-do-thu-gon" style={{ gap: 4 }}>
                <AreaLineChart code={w.code} groups={[{ key: split.mainKey!, label: split.mainLabel!, shape: 'circle', points: split.main }]} from={split.main[0].date} to={today} unmeasuredDates={input.unmeasuredDates} selectedId={null} onSelect={openMeasure} maxLabels={3} height={140} />
                {split.others.length > 0 && <Muted>{`Biểu đồ chỉ vẽ ${split.main.length} lần đo bằng ${split.mainLabel}. Xem các phương pháp khác ở Lịch sử đo.`}</Muted>}
              </View>
            )}
            <Muted>{CAVEAT}</Muted>
          </>
        ) : (
          <Muted>{images.length ? noPointsText(input.excluded, images.length) : 'Chưa có ảnh vết thương.'}</Muted>
        )}
      </Card>

      {/* F. Nhận xét của bác sĩ: nhận xét mới nhất đã công bố, xem trước 3 dòng. */}
      <Card>
        <SectionTitle right={evals.length > 0 ? <TextLink label={`Tất cả (${evals.length})`} accessibilityLabel={`Xem tất cả ${evals.length} nhận xét`} onPress={() => router.push({ pathname: '/wound-history/[woundId]', params: { woundId: w.id, tab: 'lich-su', loc: 'danh-gia' } })} /> : null}>Nhận xét của bác sĩ</SectionTitle>
        {evals[0] ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Nhận xét ngày ${fmtDate(evals[0].date)} của ${account(evals[0].doctorId)?.name ?? 'bác sĩ'}. Chạm để đọc đầy đủ`}
            onPress={() => router.push({ pathname: '/wound-history/[woundId]/ban-ghi/[recordId]', params: { woundId: w.id, recordId: evals[0].id, loai: 'danh-gia' } })}
            style={({ pressed }) => ({ gap: 8, opacity: pressed ? 0.7 : 1 })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={{ fontWeight: '700', color: C.text, flexShrink: 1 }}>{`${fmtDate(evals[0].date)} · ${account(evals[0].doctorId)?.name ?? 'Bác sĩ'}`}</Text>
              <StatusChip status={TREND_ROLE[evals[0].trend]} label={TREND[evals[0].trend].label} />
            </View>
            {(evals[0].instructions || evals[0].characteristics) ? <Text numberOfLines={3} style={{ color: C.text, lineHeight: 24 }}>{evals[0].instructions || evals[0].characteristics}</Text> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ color: C.primary, fontWeight: '700' }}>Xem đầy đủ</Text>
              <Ionicons name="chevron-forward" size={16} color={C.primary} />
            </View>
          </Pressable>
        ) : <Muted>{NO_DOCTOR_EVALUATION}</Muted>}
        {/* 30/11/2026: các lần đánh giá đã công bố kèm ngày, mới trước; chạm để đọc. */}
        {evals.length > 1 && (
          <View testID="ds-danh-gia" style={{ gap: 2 }}>
            <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>Các lần đánh giá đã công bố</Text>
            {evals.slice(0, 5).map((e) => (
              <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`Đánh giá ngày ${fmtDate(e.date)}, ${TREND[e.trend].label}`}
                onPress={() => router.push({ pathname: '/wound-history/[woundId]/ban-ghi/[recordId]', params: { woundId: w.id, recordId: e.id, loai: 'danh-gia' } })}
                style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
                <Text style={{ flex: 1, color: C.text }}>{`${fmtDate(e.date)} · ${account(e.doctorId)?.name ?? 'Bác sĩ'}`}</Text>
                <StatusChip status={TREND_ROLE[e.trend]} label={TREND[e.trend].label} />
              </Pressable>
            ))}
          </View>
        )}
      </Card>

      {/* 30/11/2026 (FR10, FR11): kết quả các phiên của riêng vết này. Kết quả phiên (theo điều máy báo) tách khỏi trạng thái đồng bộ. */}
      <Card testID="ket-qua-phien-vet">
        <SectionTitle>Kết quả các phiên của vết này</SectionTitle>
        {woundSessions.length === 0 ? <Muted>Chưa có phiên nào được ghi cho vết này.</Muted> : (
          [...woundSessions].sort((a, b) => b.start.localeCompare(a.start)).slice(0, 5).map((s) => (
            <View key={s.sessionId} accessible accessibilityLabel={`Phiên ${fmtDateTime(s.start)}, ${s.durationMin} phút, ${sessionResultLabel(s)}. ${syncText(s, 'patient')}`}
              style={{ gap: 2, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.divider }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{`${fmtDateTime(s.start)} · ${s.durationMin} phút`}</Text>
                <Chip label={sessionResultLabel(s).replace(/ \(.*\)$/, '')} tone={s.status === 'completed' ? 'green' : s.status === 'unknown' || s.status === 'over_limit' ? 'gray' : 'amber'} />
              </View>
              <Text style={{ color: C.textSoft, fontSize: T.small }}>{`${s.planVersion ? `Phác đồ phiên bản ${s.planVersion} · ` : ''}${syncText(s, 'patient')}`}</Text>
            </View>
          ))
        )}
        {unlinked > 0 && <Muted>{`${unlinked} phiên chưa xác định được vết, đang chờ bác sĩ đối soát; không tính cho vết này.`}</Muted>}
      </Card>
      {/* D + G. Ảnh và lịch sử vết thương: một mục, hai thẻ. Thẻ đang chọn nằm trong tham số "the" của đường dẫn (setParams),
          nên mở chi tiết rồi quay lại vẫn đúng thẻ. Mặc định thẻ Ảnh. */}
      <Card>
        <SectionTitle right={view === 'anh' && images.length >= 2 ? <TextLink label="So sánh" accessibilityLabel="So sánh hai ảnh" onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id } })} /> : null}>Ảnh và lịch sử vết thương</SectionTitle>
        <Segmented value={view} options={[{ value: 'anh' as const, label: `Ảnh (${images.length})` }, { value: 'lich-su' as const, label: `Lịch sử (${timeline.length})` }]} onChange={(v) => router.setParams({ the: v })} />
        {view === 'anh' && (photos.length === 0 ? <Muted>Chưa có ảnh do bác sĩ chụp.</Muted> : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {photos.map((im) => {
              const date = im.capture?.sourceDateKnown === false ? 'Ngày chụp chưa rõ' : fmtDate(im.captureDate);
              const measured = im.status === 'labeled' && im.areaCm2 !== null;
              const tag = measured ? `Có số đo: ${formatAreaDisplay(im.areaCm2)}` : im.status === 'excluded' ? 'Bác sĩ không dùng' : 'Chưa đo';
              return (
                <Pressable key={im.id} testID="o-anh" accessibilityRole="button" accessibilityLabel={`Ảnh chụp ${date}, ${tag}. Chạm để mở ảnh`}
                  onPress={() => router.push({ pathname: '/wound-history/[woundId]/anh/[imageId]', params: { woundId: w.id, imageId: im.id } })}
                  style={({ pressed }) => ({ width: 124, gap: 4, opacity: pressed ? 0.7 : 1 })}>
                  <WoundPhoto image={im} fit="contain" style={{ width: 124, height: 93, borderRadius: radius.m, backgroundColor: C.surfaceMuted }} />
                  <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>{date}</Text>
                  <Text style={{ color: measured ? C.text : C.textSoft, fontSize: T.small }}>{tag}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ))}
        {view === 'lich-su' && (
          <View testID="the-lich-su">
            <WoundTimeline expanded limit={5} images={images} evaluations={evals} sessions={woundSessions} doctorName={doctorName} />
          </View>
        )}
      </Card>

      {/* 30/11/2026 (FR10): báo bất thường của vết này; cùng biểu mẫu với báo sự cố thiết bị, loại báo cáo là triệu chứng, gắn mã vết. */}
      <Button label="Báo bất thường vết thương" icon="medkit-outline" variant="secondary" onPress={() => router.push({ pathname: '/report', params: { kind: 'symptom', woundId: w.id } })} />
    </>
  );
}

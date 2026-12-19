import { confirmDanger, notify } from '@/lib/dialog';
/**
 * 08/12/2026 (chỉnh UI ba nhóm): màn "Xem đánh giá" của một vết. Trả lời "Kết quả gần nhất là gì và đã thay đổi ra sao?".
 * Mở màn này không tạo phiếu nào. Từ trên xuống: đánh giá gần nhất (lượt khám, thang, tổng điểm nếu thang có tính điểm; chạm đọc phiếu),
 * phiếu nháp của chính bác sĩ (nổi bật, ghi giờ lưu),
 * "Thêm đánh giá mới", rồi lịch sử phiếu. Biểu đồ diện tích vẫn ở hồ sơ vết.
 * Quyền: bác sĩ phụ trách thêm phiếu và mở nháp; bác sĩ khác chỉ xem; bệnh nhân chỉ thấy phiếu được phép xem, không thấy nháp.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';

import { NoAccess, useCanView } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, Muted, Screen, TextLink } from '@/components/ui';
import { customSummary } from '@/lib/deptTemplate';
import { assessmentPages, catalogAt, currentCatalog } from '@/lib/criteriaCatalog';
import { criteriaSummary } from '@/lib/criteriaAssessment';
import { isHistoricalSource } from '@/lib/captureSet';
import { draftsOf } from '@/lib/evaluationDraft';
import { evaluationsOf, evaluationWhen, scaleName, scaleOf, totalOf } from '@/lib/evaluationView';
import { recordMoment } from '@/lib/activityGroups';
import { useActivityDay } from '@/components/ActivityHeading';
import { PWAT_MAX } from '@/lib/pwat';
import { useLookups, useStore } from '@/lib/store';
import { woundShortName } from '@/lib/woundLocation';
import { C, numeric, radius, T } from '@/theme';

export default function WoundAssessments() {
  const { woundId } = useLocalSearchParams<{ woundId: string }>();
  const { data, me, discardEvaluationDraft } = useStore();
  const { wound, patient, account } = useLookups();
  const today = useActivityDay();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canView = useCanView(p);
  if (!w || !p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;
  const isDoctor = me?.role === 'doctor';
  const isOwner = isDoctor && p.doctorId === me?.id;
  const canEdit = isOwner && !p.archivedAt && w.status !== 'closed';
  const all = evaluationsOf(data, w.id).filter((e) => isDoctor || e.visibleToPatient);
  const last = all[0];
  const drafts = isOwner ? draftsOf(data, w.id, me?.id) : [];
  const draft = drafts.find(d => !isHistoricalSource(data, d));
  const draftCaption = (item: typeof drafts[number]) => {
    const visit = item.visitId && data.visits?.find(v => v.id === item.visitId && v.patientId === item.patientId);
    const form = item.criteria;
    const count = form ? assessmentPages(catalogAt(data, form.version) ?? currentCatalog(data)).length : 0;
    const step = form ? form.step >= count ? 'Xem lại' : `Bước ${form.step + 1}/${count}` : '';
    return [`Lưu ${recordMoment(item.updatedAt, today)}`, visit && visit.code, step].filter(Boolean).join(' · ');
  };
  const openEval = (id: string) => router.push({ pathname: '/evaluations/[id]', params: { id } });
  const blocked = p.archivedAt ? 'Hồ sơ đã lưu trữ, chỉ xem.' : w.status === 'closed' ? 'Vết đã kết thúc theo dõi. Mở lại theo dõi trước.' : 'Chỉ bác sĩ phụ trách thêm được đánh giá.';
  const lastTotal = last ? totalOf(last) : null;
  const dropDraft = (draft: NonNullable<typeof drafts[number]>) => confirmDanger('Bỏ phiếu nháp?', `Phiếu đánh giá nháp của ${w.code} sẽ bị xóa. Không hoàn tác được.`, async () => {
    try { await discardEvaluationDraft(draft.id); } catch (e) { notify('Chưa bỏ được nháp', e instanceof Error ? e.message : String(e)); }
  }, 'Bỏ nháp', 'Giữ nháp');

  return (
    <Screen header={<Header back title="Xem đánh giá" identity={{ patient: p.code, wound: w.code, location: woundShortName(w) }} />}>
      {/* Đánh giá gần nhất: chạm để đọc phiếu đã hoàn tất. */}
      {last ? (
        <Pressable testID="danh-gia-gan-nhat" accessibilityRole="button" onPress={() => isDoctor ? openEval(last.id) : router.push({ pathname: '/wound-history/[woundId]/ban-ghi/[recordId]', params: { woundId: w.id, recordId: last.id, loai: 'danh-gia' } })}
          accessibilityLabel={`Đánh giá gần nhất ${evaluationWhen(data, last, today)}, ${scaleName(last, data)}${lastTotal !== null ? `, ${lastTotal} điểm` : ''}. Xem phiếu đã hoàn tất`}
          style={({ pressed }) => ({ borderRadius: radius.m, borderWidth: 1, borderColor: C.sectionBorder, backgroundColor: pressed ? C.primarySoft : C.sectionHeaderBg, padding: 16, gap: 6 })}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Đánh giá gần nhất</Text>
          <Text style={[{ color: C.textBody }, numeric]}>{evaluationWhen(data, last, today)}</Text>
          <View style={{ height: 1, backgroundColor: C.sectionBorder, marginVertical: 4 }} />
          {scaleOf(last) === 'pwat' ? <View style={{ alignItems: 'center', gap: 2 }}>
            <Text testID="tong-diem-gan-nhat" style={[{ color: C.primary, fontWeight: '700', fontSize: lastTotal !== null ? T.stat : T.titleM }, numeric]}>{lastTotal !== null ? `${lastTotal}/${PWAT_MAX} điểm` : 'Chưa đủ tiêu chí để tính tổng'}</Text>
            <Text style={{ color: C.textSoft }}>{scaleName(last, data)}</Text>
          </View> : <View style={{ gap: 2 }}>
            {!last.criteria && <Text style={{ color: C.navy, fontWeight: '700' }}>{scaleName(last, data)}</Text>}
            {last.criteria ? <Muted>{criteriaSummary(last.criteria, catalogAt(data, last.criteria.catalogVersion)?.label)}</Muted> : last.custom ? <Muted>{customSummary(last.custom)}</Muted> : <Muted>Phiếu theo danh mục cũ, không có tổng điểm.</Muted>}
          </View>}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 32 }}>
            <Text style={{ color: C.primary, fontWeight: '700' }}>Xem phiếu đã hoàn tất</Text>
            <Ionicons name="chevron-forward" size={16} color={C.primary} />
          </View>
        </Pressable>
      ) : <Card><Muted>Chưa có phiếu đánh giá đã hoàn tất.</Muted></Card>}

      {/* Phiếu nháp của chính bác sĩ cho vết này: nổi bật, có thời điểm lưu. */}
      {drafts.map((draft) => isHistoricalSource(data, draft) ? (
        <Card key={draft.id} testID="the-nhap-cu" style={{ gap: 8 }}>
          <Muted>{`Ảnh cũ · Chỉ xem · ${draftCaption(draft)}`}</Muted>
          <Button label="Xem phiếu nháp cũ" icon="document-text-outline" variant="secondary"
            onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draft.id } })} />
        </Card>
      ) : (
        <Card key={draft.id} testID="the-phieu-nhap" style={{ gap: 8, borderColor: C.amber, backgroundColor: C.amberSoft }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>{`Phiếu đánh giá nháp${draft.imageId ? ` · ${draft.imageId}` : ''}`}</Text>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{draftCaption(draft)}</Text>
          {!draft.criteria ? <Muted>Bản nháp vẫn giữ dữ liệu theo mẫu revPWAT cũ. Khi tiếp tục, bạn sẽ mở phiếu theo danh mục chung.</Muted> : null}
          {canEdit ? <Button label="Tiếp tục phiếu đánh giá nháp" icon="create-outline" onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draft.id } })} /> : null}
          {canEdit ? <View style={{ flexDirection: 'row' }}><TextLink label="Bỏ phiếu nháp" tone={C.red} onPress={() => dropDraft(draft)} /></View> : null}
        </Card>
      ))}

      {isDoctor ? <Button label="Thêm đánh giá mới" icon="add" variant={draft ? 'secondary' : 'primary'} disabled={!canEdit} reason={canEdit ? undefined : blocked}
        onPress={() => router.push({ pathname: '/new-evaluation/[woundId]', params: { woundId: w.id } })} /> : null}

      {all.length > 0 ? (
        <Card testID="lich-su-danh-gia" style={{ gap: 0 }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM, paddingBottom: 4 }}>{`Lịch sử đánh giá (${all.length})`}</Text>
          {all.map((e, i) => {
            const t = totalOf(e);
            return (
              <Pressable key={e.id} testID={`dong-danh-gia-${e.id}`} accessibilityRole="button" onPress={() => isDoctor ? openEval(e.id) : router.push({ pathname: '/wound-history/[woundId]/ban-ghi/[recordId]', params: { woundId: w.id, recordId: e.id, loai: 'danh-gia' } })}
                accessibilityLabel={`${evaluationWhen(data, e, today)}, ${scaleName(e, data)}${t !== null ? `, ${t} điểm` : ''}. Mở phiếu`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
                <Ionicons name="document-text-outline" size={20} color={C.primary} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{evaluationWhen(data, e, today)}</Text>
                  <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${scaleName(e, data)}${t !== null ? ` · ${t}/${PWAT_MAX}` : e.custom ? '' : scaleOf(e) === 'pwat' ? ' · chưa đủ tiêu chí' : ''} · ${account(e.doctorId)?.name ?? 'Bác sĩ'}`}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
              </Pressable>
            );
          })}
        </Card>
      ) : null}
    </Screen>
  );
}
